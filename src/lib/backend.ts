/**
 * EVORA data access layer.
 *
 * One interface, two implementations:
 *  • SupabaseBackend — real auth, Postgres + RLS, private storage, sync.
 *  • DeviceBackend   — real accounts and real data, held in this browser only.
 *                      Everything a person enters is their own record; there is
 *                      no seeded or fictional content anywhere in this file.
 *
 * Every UI component talks to this interface, so switching to the real backend
 * is a configuration change, never a rewrite.
 */
import type {
  CycleEntry,
  DailyLog,
  NotificationPreferences,
  Profile,
  PushSubscriptionRecord,
  ScheduledNotification,
} from '@shared/types'
import type { User } from '@supabase/supabase-js'
import { getSupabase } from './supabase'
import { isBackendConfigured } from './env'
import { ApiError, api } from './http'
import { deleteMeta } from './idb'
import { createDefaultPreferences, createEmptyProfile } from '@shared/defaults'
import { todayISO } from '@shared/dates'
import { assertInviteAvailable, assertInviteCode, markInviteAccepted } from '@shared/invite'
import { predictCycle } from '@shared/cycle'
import { computeReminderTime, reminderCopy, reminderDedupeKey } from '@shared/notifications'
import { createShareToken, type ShareLink } from '@shared/share'

export interface AuthUser {
  id: string
  email: string | null
}

export interface SessionState {
  user: AuthUser | null
  accessToken: string | null
}

export interface SignUpInput {
  email: string
  password: string
  preferredName: string
  /** Required on every deployment: EVORA is invite-only. */
  inviteCode: string
}

export interface AuthResult {
  session: SessionState
  needsEmailConfirmation: boolean
}

/**
 *  • `supabase` — hosted: real server auth, Postgres, cross-device sync.
 *  • `device`   — local: real accounts and data, stored in this browser only.
 *
 * There is no third "demo" mode. Whatever a person types is their record.
 */
export type BackendKind = 'supabase' | 'device'

export interface Backend {
  kind: BackendKind
  getSession(): Promise<SessionState>
  onAuthChange(cb: (session: SessionState) => void): () => void
  signIn(email: string, password: string): Promise<AuthResult>
  signUp(input: SignUpInput): Promise<AuthResult>
  signOut(): Promise<void>
  requestPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<void>

  getProfile(userId: string): Promise<Profile | null>
  saveProfile(userId: string, profile: Profile): Promise<Profile>

  listCycleEntries(userId: string): Promise<CycleEntry[]>
  saveCycleEntry(userId: string, entry: CycleEntry): Promise<CycleEntry>
  deleteCycleEntry(userId: string, id: string): Promise<void>

  listDailyLogs(userId: string): Promise<DailyLog[]>
  saveDailyLog(userId: string, log: DailyLog): Promise<DailyLog>
  deleteDailyLog(userId: string, id: string): Promise<void>

  getNotificationPreferences(userId: string): Promise<NotificationPreferences | null>
  saveNotificationPreferences(
    userId: string,
    prefs: NotificationPreferences,
  ): Promise<NotificationPreferences>

  listScheduledNotifications(userId: string): Promise<ScheduledNotification[]>
  syncScheduledReminders(userId: string, profile: Profile, entries: CycleEntry[]): Promise<void>
  cancelScheduledReminders(userId: string): Promise<void>
  recordTestNotification(userId: string, title: string, body: string): Promise<void>
  sendTestNotification(userId: string, token: string | null): Promise<void>

  listPushSubscriptions(userId: string): Promise<PushSubscriptionRecord[]>
  savePushSubscription(
    userId: string,
    record: Omit<PushSubscriptionRecord, 'id' | 'user_id' | 'created_at'>,
  ): Promise<void>
  removePushSubscription(userId: string, endpoint: string): Promise<void>

  /** Erase all health records but keep the login (used by "delete everything"). */
  deleteAllData(userId: string): Promise<void>

  /* Companion links — read-only, revocable, subset-only. */
  listShareLinks(userId: string): Promise<ShareLink[]>
  createShareLink(
    userId: string,
    input: Pick<ShareLink, 'recipient_label' | 'permissions' | 'expires_at'>,
  ): Promise<ShareLink>
  revokeShareLink(userId: string, id: string): Promise<void>
  deleteShareLink(userId: string, id: string): Promise<void>

  uploadAvatar(userId: string, file: File): Promise<{ path: string; url: string | null }>
  removeAvatar(userId: string, path: string | null): Promise<void>
  resolveAvatarUrl(path: string | null): Promise<string | null>

  registerDeviceWake(): void
}

/* ══════════════════════════════════════════════════════════════════════ */
/*  Device backend — real accounts, real data, this browser only         */
/* ══════════════════════════════════════════════════════════════════════ */

/**
 * Used when Supabase is not configured.
 *
 * This is a genuine, working account system — not a demonstration. Passwords are
 * salted and stretched with PBKDF2 before storage, data is written on every
 * change, and sign-ups are gated by the same invite code as the hosted build.
 *
 * The honest limitation is scope, not realism: records live in this browser's
 * local storage. They survive reloads and offline use, they are never uploaded,
 * and they do not follow her to another device. The interface says exactly that
 * wherever it matters, and moving to Supabase later requires no rewrite.
 */

const DEVICE_SESSION_KEY = 'evora.device.session'
const DEVICE_DATA_KEY = 'evora.device.data'
const DEVICE_ACCOUNTS_KEY = 'evora.device.accounts'

/** Keys written by the previous demonstration build. Removed on first run. */
const LEGACY_KEYS = [
  'evora.demo.session',
  'evora.demo.data',
  'evora.demo.accounts',
  'evora.demo.invite',
  'demo.lastUser',
]

function purgeLegacyDemoData() {
  try {
    LEGACY_KEYS.forEach((key) => localStorage.removeItem(key))
    // The old build also cached an avatar under a demo path in IndexedDB meta.
    void deleteMeta('demo.lastUser')
  } catch {
    // Storage can be unavailable (private mode, quota). Nothing to purge then.
  }
}

interface DeviceAccount {
  id: string
  email: string
  /** PBKDF2-SHA256 output, base64. The plaintext is never stored. */
  passwordHash: string
  passwordSalt: string
  iterations: number
  preferredName: string
  createdAt: string
}

interface DeviceData {
  profile: Profile
  cycles: CycleEntry[]
  logs: DailyLog[]
  prefs: NotificationPreferences
  subscriptions: PushSubscriptionRecord[]
  notifications: ScheduledNotification[]
  shares: ShareLink[]
}

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.warn('[EVORA] local storage is full or unavailable', error)
  }
}

const PBKDF2_ITERATIONS = 210_000

const toBase64 = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))

const fromBase64 = (value: string): Uint8Array =>
  Uint8Array.from(atob(value), (c) => c.charCodeAt(0))

/** Salt material for PBKDF2, copied into a plain ArrayBuffer for WebCrypto. */
const newSalt = (): Uint8Array => crypto.getRandomValues(new Uint8Array(16))

const asBuffer = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

/**
 * PBKDF2-SHA256. Deliberately slow: 210k iterations costs a few hundred
 * milliseconds on a phone, which is unnoticeable at sign-in and expensive for
 * anyone who walks off with the stored record.
 */
async function hashPassword(password: string, salt: BufferSource, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256,
  )
  return toBase64(new Uint8Array(bits))
}

/** Length-independent comparison, so timing reveals nothing about the hash. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read that image.'))
    reader.readAsDataURL(file)
  })
}

class DeviceBackend implements Backend {
  kind = 'device' as const
  private listeners = new Set<(s: SessionState) => void>()

  constructor() {
    purgeLegacyDemoData()
  }

  private accounts(): DeviceAccount[] {
    return readJson<DeviceAccount[]>(DEVICE_ACCOUNTS_KEY, [])
  }

  private saveAccounts(accounts: DeviceAccount[]) {
    writeJson(DEVICE_ACCOUNTS_KEY, accounts)
  }

  private currentAccount(): DeviceAccount | null {
    const id = readJson<string | null>(DEVICE_SESSION_KEY, null)
    if (!id) return null
    return this.accounts().find((a) => a.id === id) ?? null
  }

  private data(account: DeviceAccount): DeviceData {
    const all = readJson<Record<string, DeviceData>>(DEVICE_DATA_KEY, {})
    if (!all[account.id]) {
      // A brand-new account starts empty. No inherited history, ever.
      all[account.id] = {
        profile: createEmptyProfile(account.id, account.email, account.preferredName),
        cycles: [],
        logs: [],
        prefs: createDefaultPreferences(account.id),
        subscriptions: [],
        notifications: [],
        shares: [],
      }
      writeJson(DEVICE_DATA_KEY, all)
    }
    return all[account.id]
  }

  private writeData(account: DeviceAccount, data: DeviceData) {
    const all = readJson<Record<string, DeviceData>>(DEVICE_DATA_KEY, {})
    all[account.id] = data
    writeJson(DEVICE_DATA_KEY, all)
  }

  private sessionFor(account: DeviceAccount | null): SessionState {
    return account
      ? { user: { id: account.id, email: account.email }, accessToken: `device.${account.id}` }
      : { user: null, accessToken: null }
  }

  private emit() {
    const session = this.sessionFor(this.currentAccount())
    this.listeners.forEach((fn) => fn(session))
  }

  private start(account: DeviceAccount): AuthResult {
    writeJson(DEVICE_SESSION_KEY, account.id)
    this.data(account)
    this.emit()
    return { session: this.sessionFor(account), needsEmailConfirmation: false }
  }

  private require(): { account: DeviceAccount; data: DeviceData } {
    const account = this.currentAccount()
    if (!account) throw new ApiError('Please sign in again.', 401, 'signed_out')
    return { account, data: this.data(account) }
  }

  async getSession(): Promise<SessionState> {
    return this.sessionFor(this.currentAccount())
  }

  onAuthChange(cb: (session: SessionState) => void) {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  async signIn(email: string, password: string): Promise<AuthResult> {
    const normalised = email.trim().toLowerCase()
    const account = this.accounts().find((a) => a.email === normalised)
    // One message for both cases: never confirm which emails have accounts.
    const failure = new ApiError('That email and password do not match.', 401, 'invalid_credentials')
    if (!account) {
      // Spend comparable time so the response does not reveal a missing account.
      await hashPassword(password, asBuffer(newSalt()), PBKDF2_ITERATIONS)
      throw failure
    }
    const hash = await hashPassword(password, asBuffer(fromBase64(account.passwordSalt)), account.iterations)
    if (!safeEqual(hash, account.passwordHash)) throw failure
    return this.start(account)
  }

  async signUp({ email, password, preferredName, inviteCode }: SignUpInput): Promise<AuthResult> {
    const normalised = email.trim().toLowerCase()

    assertInviteCode(inviteCode)
    assertInviteAvailable()

    if (this.accounts().some((a) => a.email === normalised)) {
      throw new ApiError('An EVORA account already exists with this email.', 409, 'email_exists')
    }

    const salt = newSalt()
    const account: DeviceAccount = {
      id: uid(),
      email: normalised,
      passwordHash: await hashPassword(password, asBuffer(salt), PBKDF2_ITERATIONS),
      passwordSalt: toBase64(salt),
      iterations: PBKDF2_ITERATIONS,
      preferredName: preferredName.trim().slice(0, 40) || 'Friend',
      createdAt: new Date().toISOString(),
    }
    this.saveAccounts([...this.accounts(), account])
    markInviteAccepted()
    return this.start(account)
  }

  async signOut(): Promise<void> {
    localStorage.removeItem(DEVICE_SESSION_KEY)
    await deleteMeta('device.lastUser')
    this.emit()
  }

  async requestPasswordReset(email: string): Promise<void> {
    const normalised = email.trim().toLowerCase()
    const exists = this.accounts().some((a) => a.email === normalised)
    // Without a server there is no safe way to reset a password. Saying so is
    // better than pretending an email went out.
    if (!exists) return
    throw new ApiError(
      'This device cannot send reset emails. Sign in with your password, or use the backup you exported.',
      400,
      'reset_unavailable',
    )
  }

  async updatePassword(password: string): Promise<void> {
    const account = this.currentAccount()
    if (!account) throw new ApiError('Please sign in again.', 401, 'signed_out')
    const salt = newSalt()
    const updated: DeviceAccount = {
      ...account,
      passwordHash: await hashPassword(password, asBuffer(salt), PBKDF2_ITERATIONS),
      passwordSalt: toBase64(salt),
      iterations: PBKDF2_ITERATIONS,
    }
    this.saveAccounts(this.accounts().map((a) => (a.id === account.id ? updated : a)))
  }

  async getProfile(_userId: string): Promise<Profile | null> {
    try {
      return this.require().data.profile
    } catch {
      return null
    }
  }

  async saveProfile(_userId: string, profile: Profile): Promise<Profile> {
    const { account, data } = this.require()
    data.profile = { ...profile, id: account.id, updated_at: new Date().toISOString() }
    this.writeData(account, data)
    // Keep the sign-in record's display name in step with the profile.
    this.saveAccounts(
      this.accounts().map((a) =>
        a.id === account.id ? { ...a, preferredName: data.profile.preferred_name } : a,
      ),
    )
    return data.profile
  }

  async listCycleEntries(): Promise<CycleEntry[]> {
    try {
      return [...this.require().data.cycles].sort((a, b) => (a.start_date < b.start_date ? 1 : -1))
    } catch {
      return []
    }
  }

  async saveCycleEntry(_userId: string, entry: CycleEntry): Promise<CycleEntry> {
    const { account, data } = this.require()
    const now = new Date().toISOString()
    const saved: CycleEntry = {
      ...entry,
      id: entry.id || uid(),
      user_id: account.id,
      created_at: entry.created_at || now,
      updated_at: now,
    }
    data.cycles = [saved, ...data.cycles.filter((c) => c.id !== saved.id)]
    if (!saved.is_spotting && (!data.profile.last_period_start || saved.start_date > data.profile.last_period_start)) {
      data.profile.last_period_start = saved.start_date
    }
    this.writeData(account, data)
    return saved
  }

  async deleteCycleEntry(_userId: string, id: string): Promise<void> {
    const { account, data } = this.require()
    data.cycles = data.cycles.filter((c) => c.id !== id)
    const latest = data.cycles
      .filter((c) => !c.is_spotting)
      .map((c) => c.start_date)
      .sort()
      .pop()
    data.profile.last_period_start = latest ?? null
    this.writeData(account, data)
  }

  async listDailyLogs(): Promise<DailyLog[]> {
    try {
      return [...this.require().data.logs].sort((a, b) => (a.log_date < b.log_date ? 1 : -1))
    } catch {
      return []
    }
  }

  async saveDailyLog(_userId: string, log: DailyLog): Promise<DailyLog> {
    const { account, data } = this.require()
    const now = new Date().toISOString()
    const existing = data.logs.find((l) => l.id === log.id || l.log_date === log.log_date)
    const saved: DailyLog = {
      ...log,
      id: existing?.id ?? log.id ?? uid(),
      user_id: account.id,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    }
    data.logs = [saved, ...data.logs.filter((l) => l.id !== saved.id && l.log_date !== saved.log_date)]
    this.writeData(account, data)
    return saved
  }

  async deleteDailyLog(_userId: string, id: string): Promise<void> {
    const { account, data } = this.require()
    data.logs = data.logs.filter((l) => l.id !== id)
    this.writeData(account, data)
  }

  async getNotificationPreferences(): Promise<NotificationPreferences | null> {
    try {
      return this.require().data.prefs
    } catch {
      return null
    }
  }

  async saveNotificationPreferences(
    _userId: string,
    prefs: NotificationPreferences,
  ): Promise<NotificationPreferences> {
    const { account, data } = this.require()
    data.prefs = { ...prefs, user_id: account.id }
    this.writeData(account, data)
    return data.prefs
  }

  async listScheduledNotifications(): Promise<ScheduledNotification[]> {
    try {
      return [...this.require().data.notifications].sort((a, b) => (a.send_at < b.send_at ? 1 : -1))
    } catch {
      return []
    }
  }

  async syncScheduledReminders(_userId: string, profile: Profile, entries: CycleEntry[]): Promise<void> {
    const { account, data } = this.require()
    const prediction = predictCycle({
      entries,
      typicalCycleLength: profile.typical_cycle_length,
      typicalPeriodLength: profile.typical_period_length,
      regularity: profile.regularity,
      today: todayISO(),
    })
    const pending = data.notifications.filter((n) => n.status === 'scheduled')
    const target = prediction.nextPeriodStart
    if (!data.prefs.reminders_enabled || !target) {
      data.notifications = data.notifications.map((n) =>
        n.status === 'scheduled' ? { ...n, status: 'cancelled' } : n,
      )
      this.writeData(account, data)
      return
    }
    const schedule = computeReminderTime({
      estimatedStart: target,
      leadTimeHours: data.prefs.lead_time_hours,
      timezone: profile.timezone,
      reminderHour: data.prefs.reminder_hour,
      now: new Date(),
    })
    const key = reminderDedupeKey(account.id, target)
    const existing = data.notifications.find((n) => n.dedupe_key === key && n.status !== 'cancelled')
    if (existing) {
      if (schedule) {
        existing.send_at = schedule.sendAt.toISOString()
        existing.target_date = target
      }
      this.writeData(account, data)
      return
    }
    const copy = reminderCopy(data.prefs.privacy_level, target, todayISO())
    const sendAt = schedule?.sendAt ?? new Date(Date.now() + 86_400_000)
    const record: ScheduledNotification = {
      id: uid(),
      user_id: account.id,
      kind: 'period_reminder',
      target_date: target,
      send_at: sendAt.toISOString(),
      status: 'scheduled',
      dedupe_key: key,
      title: copy.title,
      body: copy.body,
      sent_at: null,
      error: null,
      attempts: 0,
      created_at: new Date().toISOString(),
    }
    data.notifications = [
      record,
      ...pending.map((n) => ({ ...n, status: 'cancelled' as const })),
      ...data.notifications.filter((n) => n.status !== 'scheduled'),
    ]
    this.writeData(account, data)
  }

  async cancelScheduledReminders(): Promise<void> {
    const { account, data } = this.require()
    data.notifications = data.notifications.map((n) =>
      n.status === 'scheduled' ? { ...n, status: 'cancelled' } : n,
    )
    data.prefs = { ...data.prefs, reminders_enabled: false }
    this.writeData(account, data)
  }

  async recordTestNotification(_userId: string, title: string, body: string): Promise<void> {
    const { account, data } = this.require()
    data.notifications = [
      {
        id: uid(),
        user_id: account.id,
        kind: 'test',
        target_date: null,
        send_at: new Date().toISOString(),
        status: 'sent',
        dedupe_key: `test:${account.id}:${Date.now()}`,
        title,
        body,
        sent_at: new Date().toISOString(),
        error: null,
        attempts: 1,
        created_at: new Date().toISOString(),
      },
      ...data.notifications,
    ]
    this.writeData(account, data)
  }

  async sendTestNotification(_userId: string, token: string | null): Promise<void> {
    const { account } = this.require()
    if (isBackendConfigured && token && !token.startsWith('device.')) {
      await api('/api/send-test-notification', { method: 'POST', token, body: JSON.stringify({}) })
      return
    }
    // No server to deliver through: show it locally via the service worker so
    // the user can confirm permissions actually work on this device.
    const registration = await navigator.serviceWorker?.getRegistration()
    const copy = {
      title: 'EVORA · test notification',
      body: 'This is how your gentle reminders arrive. You can change or turn them off any time.',
    }
    if (registration?.active) {
      registration.active.postMessage({ type: 'EVORA_LOCAL_NOTIFICATION', ...copy })
    } else if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(copy.title, { body: copy.body, icon: '/icons/pwa-192x192.png' })
    } else {
      throw new ApiError(
        'Notifications are not enabled on this device yet. Allow notifications first.',
        400,
        'notifications_blocked',
      )
    }
    await this.recordTestNotification(account.id, copy.title, copy.body)
  }

  async listPushSubscriptions(): Promise<PushSubscriptionRecord[]> {
    try {
      return this.require().data.subscriptions
    } catch {
      return []
    }
  }

  async savePushSubscription(
    _userId: string,
    record: Omit<PushSubscriptionRecord, 'id' | 'user_id' | 'created_at'>,
  ): Promise<void> {
    const { account, data } = this.require()
    data.subscriptions = [
      { ...record, id: uid(), user_id: account.id, created_at: new Date().toISOString() },
      ...data.subscriptions.filter((s) => s.endpoint !== record.endpoint),
    ]
    data.prefs = { ...data.prefs, push_enabled: true }
    this.writeData(account, data)
  }

  async removePushSubscription(_userId: string, endpoint: string): Promise<void> {
    const { account, data } = this.require()
    data.subscriptions = data.subscriptions.filter((s) => s.endpoint !== endpoint)
    data.prefs = { ...data.prefs, push_enabled: data.subscriptions.length > 0 }
    this.writeData(account, data)
  }

  async deleteAllData(_userId: string): Promise<void> {
    const { account, data } = this.require()
    const today = todayISO()
    this.writeData(account, {
      profile: {
        ...data.profile,
        avatar_url: null,
        avatar_path: null,
        last_period_start: null,
        typical_cycle_length: null,
        typical_period_length: null,
        regularity: 'unknown',
        updated_at: new Date().toISOString(),
      },
      cycles: [],
      logs: [],
      prefs: { ...data.prefs, push_enabled: false, reminders_enabled: false },
      subscriptions: [],
      shares: [],
      notifications: [
        {
          id: uid(),
          user_id: account.id,
          kind: 'welcome',
          target_date: null,
          send_at: new Date().toISOString(),
          status: 'cancelled',
          dedupe_key: `wipe:${account.id}:${today}`,
          title: 'All records erased',
          body: 'Your EVORA history was cleared at your request.',
          sent_at: null,
          error: null,
          attempts: 0,
          created_at: new Date().toISOString(),
        },
      ],
    })
  }

  async uploadAvatar(_userId: string, file: File): Promise<{ path: string; url: string | null }> {
    const { account, data } = this.require()
    // A data URL survives reloads; an object URL would break on the next launch.
    const url = await readAsDataUrl(file)
    const path = `device/${account.id}/portrait-${Date.now()}`
    data.profile = { ...data.profile, avatar_url: url, avatar_path: path }
    this.writeData(account, data)
    return { path, url }
  }

  async removeAvatar(_userId: string, path: string | null): Promise<void> {
    const { account, data } = this.require()
    data.profile = { ...data.profile, avatar_url: null, avatar_path: null }
    this.writeData(account, data)
    if (path?.startsWith('blob:')) URL.revokeObjectURL(path)
  }

  async resolveAvatarUrl(path: string | null): Promise<string | null> {
    const { data } = this.require()
    if (!data.profile.avatar_path && !path) return data.profile.avatar_url ?? null
    return data.profile.avatar_url ?? null
  }

  registerDeviceWake(): void {
    // Local reminders are materialised in the history the next time the app
    // opens. Delivery to other devices requires the hosted build.
  }

  /* ── Companion links (this device) ──────────────────────────────────── */

  async listShareLinks(): Promise<ShareLink[]> {
    const { data } = this.require()
    return [...data.shares].sort((a, b) => b.created_at.localeCompare(a.created_at))
  }

  async createShareLink(
    _userId: string,
    input: Pick<ShareLink, 'recipient_label' | 'permissions' | 'expires_at'>,
  ): Promise<ShareLink> {
    const { account, data } = this.require()
    const link: ShareLink = {
      id: uid(),
      token: createShareToken(),
      user_id: account.id,
      recipient_label: input.recipient_label.trim().slice(0, 40) || 'Companion',
      permissions: { ...input.permissions, notes: false },
      expires_at: input.expires_at,
      revoked_at: null,
      created_at: new Date().toISOString(),
      last_viewed_at: null,
    }
    data.shares = [link, ...data.shares]
    this.writeData(account, data)
    return link
  }

  async revokeShareLink(_userId: string, id: string): Promise<void> {
    const { account, data } = this.require()
    data.shares = data.shares.map((s) =>
      s.id === id ? { ...s, revoked_at: new Date().toISOString() } : s,
    )
    this.writeData(account, data)
  }

  async deleteShareLink(_userId: string, id: string): Promise<void> {
    const { account, data } = this.require()
    data.shares = data.shares.filter((s) => s.id !== id)
    this.writeData(account, data)
  }
}


/* ══════════════════════════════════════════════════════════════════════ */
/*  Supabase backend                                                     */
/* ══════════════════════════════════════════════════════════════════════ */

class SupabaseBackend implements Backend {
  kind = 'supabase' as const
  private listeners = new Set<(s: SessionState) => void>()
  private bound = false

  private get client() {
    const c = getSupabase()
    if (!c) throw new ApiError('Supabase is not configured.', 503, 'no_backend')
    if (!this.bound) {
      this.bound = true
      c.auth.onAuthStateChange((_event, session) => {
        const state: SessionState = session?.user
          ? { user: { id: session.user.id, email: session.user.email ?? null }, accessToken: session.access_token }
          : { user: null, accessToken: null }
        this.listeners.forEach((fn) => fn(state))
      })
    }
    return c
  }

  private toAuthUser(user: User): AuthUser {
    return { id: user.id, email: user.email ?? null }
  }

  async getSession(): Promise<SessionState> {
    const { data, error } = await this.client.auth.getSession()
    if (error) throw new ApiError(error.message, 401)
    if (!data.session?.user) return { user: null, accessToken: null }
    return {
      user: this.toAuthUser(data.session.user),
      accessToken: data.session.access_token,
    }
  }

  onAuthChange(cb: (session: SessionState) => void) {
    // Touch the client so the listener is bound.
    void this.client
    this.listeners.add(cb)
    const sub = getSupabase()!.auth.onAuthStateChange((_event, session) => {
      cb(
        session?.user
          ? { user: this.toAuthUser(session.user), accessToken: session.access_token }
          : { user: null, accessToken: null },
      )
    })
    return () => {
      this.listeners.delete(cb)
      sub.data.subscription.unsubscribe()
    }
  }

  async signIn(email: string, password: string): Promise<AuthResult> {
    const { data, error } = await this.client.auth.signInWithPassword({ email, password })
    if (error) throw new ApiError(error.message, 401, error.name)
    return {
      session: {
        user: data.user ? this.toAuthUser(data.user) : null,
        accessToken: data.session?.access_token ?? null,
      },
      needsEmailConfirmation: false,
    }
  }

  async signUp({ email, password, preferredName, inviteCode }: SignUpInput): Promise<AuthResult> {
    // Check here too: the hosted function is the real gate, but a client-side
    // check keeps the failure message clear and avoids creating a user blindly.
    assertInviteCode(inviteCode)

    // The invite gate lives on the server: Supabase's public sign-up endpoint
    // could otherwise be called directly, bypassing any client-side check.
    await api('/api/invite-signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, preferredName, inviteCode }),
    })

    // The account now exists, created by the server. Sign in for a session.
    const { data, error } = await this.client.auth.signInWithPassword({ email, password })
    if (error) {
      // Typically the project requires email confirmation before a session.
      return { session: { user: null, accessToken: null }, needsEmailConfirmation: true }
    }
    return {
      session: {
        user: data.user ? this.toAuthUser(data.user) : null,
        accessToken: data.session?.access_token ?? null,
      },
      needsEmailConfirmation: false,
    }
  }


  async signOut(): Promise<void> {
    await this.client.auth.signOut()
  }

  async requestPasswordReset(email: string): Promise<void> {
    const { error } = await this.client.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth?mode=reset`,
    })
    if (error) throw new ApiError(error.message, 400)
  }

  async updatePassword(password: string): Promise<void> {
    const { error } = await this.client.auth.updateUser({ password })
    if (error) throw new ApiError(error.message, 400)
  }

  async getProfile(userId: string): Promise<Profile | null> {
    const { data, error } = await this.client
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
    if (error) throw new ApiError(error.message, 500)
    return (data as Profile) ?? null
  }

  async saveProfile(_userId: string, profile: Profile): Promise<Profile> {
    const { data, error } = await this.client
      .from('profiles')
      .upsert({ ...profile, updated_at: new Date().toISOString() }, { onConflict: 'id' })
      .select()
      .single()
    if (error) throw new ApiError(error.message, 400)
    return data as Profile
  }

  async listCycleEntries(userId: string): Promise<CycleEntry[]> {
    const { data, error } = await this.client
      .from('cycle_entries')
      .select('*')
      .eq('user_id', userId)
      .order('start_date', { ascending: false })
    if (error) throw new ApiError(error.message, 500)
    return (data ?? []) as CycleEntry[]
  }

  async saveCycleEntry(userId: string, entry: CycleEntry): Promise<CycleEntry> {
    const payload = {
      user_id: userId,
      start_date: entry.start_date,
      end_date: entry.end_date,
      flow: entry.flow,
      is_spotting: entry.is_spotting,
      notes: entry.notes,
    }
    const isNew = !entry.id || entry.id.startsWith('new-')
    const query = isNew
      ? this.client.from('cycle_entries').insert(payload)
      : this.client.from('cycle_entries').update(payload).eq('id', entry.id)
    const { data, error } = await query.select().single()
    if (error) throw new ApiError(error.message, 400)
    return data as CycleEntry
  }

  async deleteCycleEntry(_userId: string, id: string): Promise<void> {
    const { error } = await this.client.from('cycle_entries').delete().eq('id', id)
    if (error) throw new ApiError(error.message, 400)
  }

  async listDailyLogs(userId: string): Promise<DailyLog[]> {
    const { data, error } = await this.client
      .from('daily_logs')
      .select('*')
      .eq('user_id', userId)
      .order('log_date', { ascending: false })
    if (error) throw new ApiError(error.message, 500)
    return (data ?? []) as DailyLog[]
  }

  async saveDailyLog(userId: string, log: DailyLog): Promise<DailyLog> {
    const payload = {
      user_id: userId,
      log_date: log.log_date,
      mood: log.mood,
      energy: log.energy,
      cramps: log.cramps,
      pain: log.pain,
      headache: log.headache,
      bloating: log.bloating,
      acne: log.acne,
      breast_tenderness: log.breast_tenderness,
      symptoms: log.symptoms,
      flow: log.flow,
      notes: log.notes,
    }
    const { data, error } = await this.client
      .from('daily_logs')
      .upsert(payload, { onConflict: 'user_id,log_date' })
      .select()
      .single()
    if (error) throw new ApiError(error.message, 400)
    return data as DailyLog
  }

  async deleteDailyLog(_userId: string, id: string): Promise<void> {
    const { error } = await this.client.from('daily_logs').delete().eq('id', id)
    if (error) throw new ApiError(error.message, 400)
  }

  async getNotificationPreferences(userId: string): Promise<NotificationPreferences | null> {
    const { data, error } = await this.client
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) return null
    return (data as NotificationPreferences) ?? null
  }

  async saveNotificationPreferences(
    userId: string,
    prefs: NotificationPreferences,
  ): Promise<NotificationPreferences> {
    const { data, error } = await this.client
      .from('notification_preferences')
      .upsert({ ...prefs, user_id: userId, updated_at: new Date().toISOString() }, {
        onConflict: 'user_id',
      })
      .select()
      .single()
    if (error) throw new ApiError(error.message, 400)
    return data as NotificationPreferences
  }

  async listScheduledNotifications(userId: string): Promise<ScheduledNotification[]> {
    const { data, error } = await this.client
      .from('scheduled_notifications')
      .select('*')
      .eq('user_id', userId)
      .order('send_at', { ascending: false })
      .limit(60)
    if (error) return []
    return (data ?? []) as ScheduledNotification[]
  }

  /** Ask the server to rebuild reminders for this account (authoritative). */
  async syncScheduledReminders(
    _userId: string,
    profile: Profile,
    entries: CycleEntry[],
  ): Promise<void> {
    const { data } = await this.client.auth.getSession()
    const token = data.session?.access_token
    if (!token) return
    await api('/api/schedule-reminders', {
      method: 'POST',
      token,
      body: JSON.stringify({ profileUpdatedAt: profile.updated_at, entries: entries.length }),
    }).catch((error) => {
      console.warn('[EVORA] reminder sync deferred to the scheduled function', error)
    })
  }

  async cancelScheduledReminders(): Promise<void> {
    const { data } = await this.client.auth.getSession()
    const token = data.session?.access_token
    if (!token) return
    await api('/api/schedule-reminders', {
      method: 'POST',
      token,
      body: JSON.stringify({ cancelAll: true }),
    }).catch(() => undefined)
  }

  async recordTestNotification(): Promise<void> {
    // Server writes the history row when it actually sends.
  }

  async sendTestNotification(_userId: string, token: string | null): Promise<void> {
    if (!token) throw new ApiError('Please sign in again.', 401)
    await api('/api/send-test-notification', { method: 'POST', token, body: '{}' })
  }

  async listPushSubscriptions(userId: string): Promise<PushSubscriptionRecord[]> {
    const { data, error } = await this.client
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
    if (error) return []
    return (data ?? []) as PushSubscriptionRecord[]
  }

  async savePushSubscription(
    userId: string,
    record: Omit<PushSubscriptionRecord, 'id' | 'user_id' | 'created_at'>,
  ): Promise<void> {
    const { error } = await this.client.from('push_subscriptions').upsert(
      {
        user_id: userId,
        endpoint: record.endpoint,
        p256dh: record.p256dh,
        auth: record.auth,
        user_agent: record.user_agent,
        device_label: record.device_label,
        is_active: true,
      },
      { onConflict: 'endpoint' },
    )
    if (error) throw new ApiError(error.message, 400)
  }

  async removePushSubscription(_userId: string, endpoint: string): Promise<void> {
    await this.client
      .from('push_subscriptions')
      .update({ is_active: false })
      .eq('endpoint', endpoint)
  }

  async deleteAllData(userId: string): Promise<void> {
    // RLS guarantees each delete can only touch her own rows.
    const client = this.client
    const [cycles, logs, scheduled] = await Promise.all([
      client.from('cycle_entries').delete().eq('user_id', userId),
      client.from('daily_logs').delete().eq('user_id', userId),
      client.from('scheduled_notifications').delete().eq('user_id', userId),
    ])
    const failure = cycles.error || logs.error || scheduled.error
    if (failure) throw new ApiError(failure.message, 400)

    await client.from('push_subscriptions').update({ is_active: false }).eq('user_id', userId)
    const { data: profile } = await client.from('profiles').select('*').eq('id', userId).single()
    if (profile) {
      if (profile.avatar_path) {
        await client.storage.from('avatars').remove([profile.avatar_path]).catch(() => undefined)
      }
      await client
        .from('profiles')
        .update({
          avatar_path: null,
          avatar_url: null,
          last_period_start: null,
          typical_cycle_length: null,
          typical_period_length: null,
          regularity: 'unknown',
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId)
    }
    await client
      .from('notification_preferences')
      .update({ push_enabled: false, reminders_enabled: false })
      .eq('user_id', userId)
  }

  async uploadAvatar(userId: string, file: File): Promise<{ path: string; url: string | null }> {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const path = `${userId}/launch-photo-${Date.now()}.${ext}`
    const { error } = await this.client.storage
      .from('avatars')
      .upload(path, file, { cacheControl: '3600', upsert: true, contentType: file.type })
    if (error) throw new ApiError(error.message, 400)
    const { data: signed } = await this.client.storage
      .from('avatars')
      .createSignedUrl(path, 60 * 60 * 24 * 7)
    return { path, url: signed?.signedUrl ?? null }
  }

  async removeAvatar(userId: string, path: string | null): Promise<void> {
    if (path) await this.client.storage.from('avatars').remove([path])
    await this.client.from('profiles').update({ avatar_path: null, avatar_url: null }).eq('id', userId)
  }

  async resolveAvatarUrl(path: string | null): Promise<string | null> {
    if (!path) return null
    const { data } = await this.client.storage.from('avatars').createSignedUrl(path, 60 * 60 * 24 * 7)
    return data?.signedUrl ?? null
  }

  registerDeviceWake(): void {
    // The Netlify scheduled function is the reliable delivery path.
  }

  /* ── Companion links (Supabase) ─────────────────────────────────────── */

  async listShareLinks(userId: string): Promise<ShareLink[]> {
    const { data, error } = await this.client
      .from('share_links')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
    if (error) throw new ApiError(error.message, 400, error.code)
    return (data ?? []) as ShareLink[]
  }

  async createShareLink(
    userId: string,
    input: Pick<ShareLink, 'recipient_label' | 'permissions' | 'expires_at'>,
  ): Promise<ShareLink> {
    const { data, error } = await this.client
      .from('share_links')
      .insert({
        user_id: userId,
        token: createShareToken(),
        recipient_label: input.recipient_label.trim().slice(0, 40) || 'Companion',
        // notes is pinned false server-side too; see migration 0003.
        permissions: { ...input.permissions, notes: false },
        expires_at: input.expires_at,
      })
      .select('*')
      .single()
    if (error || !data) throw new ApiError(error?.message ?? 'Could not create the link.', 400)
    return data as ShareLink
  }

  async revokeShareLink(userId: string, id: string): Promise<void> {
    const { error } = await this.client
      .from('share_links')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId)
    if (error) throw new ApiError(error.message, 400, error.code)
  }

  async deleteShareLink(userId: string, id: string): Promise<void> {
    const { error } = await this.client.from('share_links').delete().eq('id', id).eq('user_id', userId)
    if (error) throw new ApiError(error.message, 400, error.code)
  }
}

export function createBackend(): Backend {
  return isBackendConfigured ? new SupabaseBackend() : new DeviceBackend()
}
