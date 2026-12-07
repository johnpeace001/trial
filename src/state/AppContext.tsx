import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import type {
  CycleEntry,
  CyclePrediction,
  DailyLog,
  NotificationPreferences,
  Profile,
  PushSubscriptionRecord,
  ScheduledNotification,
} from '@shared/types'
import { predictCycle } from '@shared/cycle'
import { todayISO } from '@shared/dates'
import { createBackend, type AuthUser, type Backend, type SignUpInput } from '@/lib/backend'
import { cacheLaunchPhoto, deleteMeta, setMeta } from '@/lib/idb'
import { isBackendConfigured } from '@/lib/env'
import { syncExistingSubscription } from '@/lib/push'
import { useToast } from './toast'

export type AppStatus = 'booting' | 'signedOut' | 'onboarding' | 'ready' | 'error'

interface AppContextValue {
  status: AppStatus
  errorMessage: string | null
  backend: Backend
  backendKind: 'supabase' | 'demo'
  user: AuthUser | null
  accessToken: string | null
  profile: Profile | null
  cycleEntries: CycleEntry[]
  dailyLogs: DailyLog[]
  preferences: NotificationPreferences | null
  notifications: ScheduledNotification[]
  subscriptions: PushSubscriptionRecord[]
  prediction: CyclePrediction
  today: string
  avatarUrl: string | null
  signIn(email: string, password: string): Promise<void>
  signUp(input: SignUpInput): Promise<{ needsEmailConfirmation: boolean }>
  signInDemo(): Promise<void>
  signOut(): Promise<void>
  requestPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<void>
  refresh(): Promise<void>
  saveProfile(patch: Partial<Profile>): Promise<Profile>
  completeOnboarding(data: OnboardingPayload): Promise<void>
  saveCycleEntry(entry: CycleEntry): Promise<CycleEntry>
  deleteCycleEntry(id: string): Promise<void>
  saveDailyLog(log: DailyLog): Promise<DailyLog>
  deleteDailyLog(id: string): Promise<void>
  savePreferences(patch: Partial<NotificationPreferences>): Promise<void>
  uploadPortrait(file: File): Promise<void>
  removePortrait(): Promise<void>
  setAvatarUrl(url: string | null): void
  notify(pushActive: boolean): void
}

export interface OnboardingPayload {
  preferredName: string
  timezone: string
  lastPeriodStart: string | null
  previousStarts: string[]
  typicalCycleLength: number | null
  typicalPeriodLength: number | null
  regularity: 'regular' | 'irregular' | 'unknown'
  remindersEnabled: boolean
  privacyLevel: 'gentle' | 'detailed'
  reminderHour: number
  photo?: { blob: Blob; file: File } | null
  subscription?: {
    endpoint: string
    keys: { p256dh: string; auth: string }
    deviceLabel: string
    userAgent: string
  } | null
}

const AppContext = createContext<AppContextValue | null>(null)

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>')
  return ctx
}

/** Convenience: the live cycle prediction. */
export function usePrediction(): CyclePrediction {
  return useApp().prediction
}

const DEFAULT_PREFS = (userId: string, timezone: string): NotificationPreferences => ({
  user_id: userId,
  reminders_enabled: true,
  lead_time_hours: 24,
  privacy_level: 'gentle',
  quiet_hours_start: 22,
  quiet_hours_end: 7,
  timezone,
  push_enabled: false,
  reminder_hour: 9,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
})

export function AppProvider({ children }: { children: ReactNode }) {
  const toast = useToast()
  const backendRef = useRef<Backend>(createBackend())
  const backend = backendRef.current

  const [status, setStatus] = useState<AppStatus>('booting')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [cycleEntries, setCycleEntries] = useState<CycleEntry[]>([])
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([])
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null)
  const [notifications, setNotifications] = useState<ScheduledNotification[]>([])
  const [subscriptions, setSubscriptions] = useState<PushSubscriptionRecord[]>([])
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [today] = useState(() => todayISO())

  const profileRef = useRef<Profile | null>(null)
  profileRef.current = profile

  const loadData = useCallback(
    async (authUser: AuthUser) => {
      let nextProfile = await backend.getProfile(authUser.id)

      if (!nextProfile) {
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
        const fallbackName =
          (authUser.email?.split('@')[0] ?? 'Friend').replace(/[._-]+/g, ' ').slice(0, 40)
        nextProfile = await backend.saveProfile(authUser.id, {
          id: authUser.id,
          email: authUser.email,
          preferred_name: fallbackName.charAt(0).toUpperCase() + fallbackName.slice(1),
          avatar_url: null,
          avatar_path: null,
          timezone,
          regularity: 'unknown',
          typical_cycle_length: null,
          typical_period_length: null,
          last_period_start: null,
          onboarded: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
      }

      const [entries, logs, prefs, scheduled, subs] = await Promise.all([
        backend.listCycleEntries(authUser.id),
        backend.listDailyLogs(authUser.id),
        backend.getNotificationPreferences(authUser.id),
        backend.listScheduledNotifications(authUser.id),
        backend.listPushSubscriptions(authUser.id),
      ])

      let resolvedPrefs = prefs
      if (!resolvedPrefs) {
        resolvedPrefs = await backend.saveNotificationPreferences(
          authUser.id,
          DEFAULT_PREFS(authUser.id, nextProfile.timezone),
        )
      }

      setProfile(nextProfile)
      setCycleEntries(entries)
      setDailyLogs(logs)
      setPreferences(resolvedPrefs)
      setNotifications(scheduled)
      setSubscriptions(subs)
      setUser(authUser)
      setErrorMessage(null)

      if (nextProfile.avatar_path && backend.kind === 'supabase') {
        // Signed URLs expire; re-sign on every load and fall back to the stored
        // value only if signing somehow fails.
        const signed = await backend.resolveAvatarUrl(nextProfile.avatar_path).catch(() => null)
        setAvatarUrl(signed ?? nextProfile.avatar_url ?? null)
      } else {
        setAvatarUrl(nextProfile.avatar_url ?? null)
      }

      await setMeta('lastUser', { id: authUser.id, name: nextProfile.preferred_name })
      setStatus(nextProfile.onboarded ? 'ready' : 'onboarding')
      return nextProfile
    },
    [backend],
  )

  const handleError = useCallback((error: unknown) => {
    console.error('[EVORA]', error)
    const message = error instanceof Error ? error.message : 'Something went wrong.'
    setErrorMessage(message)
  }, [])

  /* ── Session bootstrap ─────────────────────────────────────────── */
  useEffect(() => {
    let cancelled = false
    const boot = async () => {
      try {
        const session = await backend.getSession()
        if (cancelled) return
        if (!session.user) {
          setStatus('signedOut')
          return
        }
        setAccessToken(session.accessToken)
        await loadData(session.user)
        if (cancelled) return
        // Re-attach a push subscription that already exists on this device.
        const existing = await syncExistingSubscription().catch(() => null)
        if (existing && backend.kind === 'supabase') {
          await backend
            .savePushSubscription(session.user.id, {
              endpoint: existing.endpoint,
              p256dh: existing.keys.p256dh,
              auth: existing.keys.auth,
              user_agent: navigator.userAgent,
              device_label: 'This device',
              is_active: true,
              last_success_at: null,
              failure_count: 0,
            })
            .catch(() => undefined)
        }
      } catch (error) {
        if (!cancelled) {
          handleError(error)
          setStatus('signedOut')
        }
      }
    }
    void boot()

    const unsubscribe = backend.onAuthChange(async (session) => {
      if (cancelled) return
      if (!session.user) {
        setUser(null)
        setProfile(null)
        setStatus('signedOut')
        return
      }
      setAccessToken(session.accessToken)
      if (session.user.id !== profileRef.current?.id) {
        try {
          await loadData(session.user)
        } catch (error) {
          handleError(error)
        }
      }
    })

    return () => {
      cancelled = true
      unsubscribe()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend])

  const refresh = useCallback(async () => {
    if (!user) return
    await loadData(user)
  }, [loadData, user])

  /* ── Auth ──────────────────────────────────────────────────────── */
  const signIn = useCallback(
    async (email: string, password: string) => {
      const result = await backend.signIn(email.trim().toLowerCase(), password)
      if (result.session.user) {
        setAccessToken(result.session.accessToken)
        await loadData(result.session.user)
      }
    },
    [backend, loadData],
  )

  const signUp = useCallback(
    async (input: SignUpInput) => {
      const result = await backend.signUp(input)
      if (result.session.user) {
        setAccessToken(result.session.accessToken)
        await loadData(result.session.user)
      }
      return { needsEmailConfirmation: result.needsEmailConfirmation }
    },
    [backend, loadData],
  )

  const signInDemo = useCallback(async () => {
    const result = await backend.signInDemo()
    if (result.session.user) {
      setAccessToken(result.session.accessToken)
      await loadData(result.session.user)
    }
  }, [backend, loadData])

  const signOut = useCallback(async () => {
    await backend.signOut()
    await deleteMeta('lastUser')
    setUser(null)
    setProfile(null)
    setAccessToken(null)
    setCycleEntries([])
    setDailyLogs([])
    setPreferences(null)
    setNotifications([])
    setSubscriptions([])
    setAvatarUrl(null)
    setStatus('signedOut')
  }, [backend])

  const requestPasswordReset = useCallback(
    (email: string) => backend.requestPasswordReset(email.trim().toLowerCase()),
    [backend],
  )

  const updatePassword = useCallback(
    (password: string) => backend.updatePassword(password),
    [backend],
  )

  /* ── Profiles ──────────────────────────────────────────────────── */
  const persistProfile = useCallback(
    async (patch: Partial<Profile>) => {
      if (!profile) throw new Error('No profile loaded.')
      const saved = await backend.saveProfile(profile.id, { ...profile, ...patch })
      setProfile(saved)
      return saved
    },
    [backend, profile],
  )

  const saveProfile = useCallback(
    async (patch: Partial<Profile>) => {
      const saved = await persistProfile(patch)
      toast.push('Profile updated')
      return saved
    },
    [persistProfile, toast],
  )

  const uploadPortrait = useCallback(
    async (file: File) => {
      if (!profile) throw new Error('No profile loaded.')
      await cacheLaunchPhoto(profile.id, file)
      const result = await backend.uploadAvatar(profile.id, file)
      const saved = await backend.saveProfile(profile.id, {
        ...profile,
        avatar_path: result.path,
        avatar_url: result.url,
      })
      setProfile(saved)
      if (result.url) setAvatarUrl(result.url)
      toast.push('Your portrait is saved privately')
    },
    [backend, profile, toast],
  )

  const removePortrait = useCallback(async () => {
    if (!profile) return
    await backend.removeAvatar(profile.id, profile.avatar_path)
    const saved = await backend.saveProfile(profile.id, {
      ...profile,
      avatar_path: null,
      avatar_url: null,
    })
    setProfile(saved)
    setAvatarUrl(null)
    toast.push('Portrait removed', 'info')
  }, [backend, profile, toast])

  const notify = useCallback(
    (pushActive: boolean) => {
      setPreferences((prev) => (prev ? { ...prev, push_enabled: pushActive } : prev))
    },
    [],
  )

  /* ── Cycle ─────────────────────────────────────────────────────── */
  const saveCycleEntry = useCallback(
    async (entry: CycleEntry) => {
      if (!user) throw new Error('Not signed in.')
      const saved = await backend.saveCycleEntry(user.id, entry)
      const next = [saved, ...cycleEntries.filter((e) => e.id !== saved.id)].sort((a, b) =>
        a.start_date < b.start_date ? 1 : -1,
      )
      setCycleEntries(next)
      if (profile) {
        const latest = next
          .filter((e) => !e.is_spotting)
          .map((e) => e.start_date)
          .sort()
          .pop()
        if (latest && latest !== profile.last_period_start) {
          const updated = await backend.saveProfile(user.id, {
            ...profile,
            last_period_start: latest,
          })
          setProfile(updated)
        }
      }
      const fresh = profile ? { ...profile } : null
      if (fresh) {
        backend
          .syncScheduledReminders(user.id, fresh, next)
          .then(() => backend.listScheduledNotifications(user.id))
          .then(setNotifications)
          .catch(() => undefined)
      }
      return saved
    },
    [backend, cycleEntries, profile, user],
  )

  const deleteCycleEntry = useCallback(
    async (id: string) => {
      if (!user) throw new Error('Not signed in.')
      await backend.deleteCycleEntry(user.id, id)
      const next = cycleEntries.filter((e) => e.id !== id)
      setCycleEntries(next)
      if (profile) {
        const latest = next
          .filter((e) => !e.is_spotting)
          .map((e) => e.start_date)
          .sort()
          .pop()
        const updated = await backend.saveProfile(user.id, {
          ...profile,
          last_period_start: latest ?? null,
        })
        setProfile(updated)
        backend
          .syncScheduledReminders(user.id, updated, next)
          .then(() => backend.listScheduledNotifications(user.id))
          .then(setNotifications)
          .catch(() => undefined)
      }
    },
    [backend, cycleEntries, profile, user],
  )

  /* ── Journal ───────────────────────────────────────────────────── */
  const saveDailyLog = useCallback(
    async (log: DailyLog) => {
      if (!user) throw new Error('Not signed in.')
      const saved = await backend.saveDailyLog(user.id, log)
      setDailyLogs((prev) =>
        [saved, ...prev.filter((l) => l.id !== saved.id && l.log_date !== saved.log_date)].sort(
          (a, b) => (a.log_date < b.log_date ? 1 : -1),
        ),
      )
      return saved
    },
    [backend, user],
  )

  const deleteDailyLog = useCallback(
    async (id: string) => {
      if (!user) throw new Error('Not signed in.')
      await backend.deleteDailyLog(user.id, id)
      setDailyLogs((prev) => prev.filter((l) => l.id !== id))
    },
    [backend, user],
  )

  /* ── Preferences ───────────────────────────────────────────────── */
  const savePreferences = useCallback(
    async (patch: Partial<NotificationPreferences>) => {
      if (!user) throw new Error('Not signed in.')
      const base = preferences ?? DEFAULT_PREFS(user.id, profile?.timezone ?? 'UTC')
      const next = { ...base, ...patch, user_id: user.id, updated_at: new Date().toISOString() }
      const saved = await backend.saveNotificationPreferences(user.id, next)
      setPreferences(saved)
      if (profile) {
        backend
          .syncScheduledReminders(user.id, profile, cycleEntries)
          .then(() => backend.listScheduledNotifications(user.id))
          .then(setNotifications)
          .catch(() => undefined)
        if (patch.timezone && patch.timezone !== profile.timezone) {
          await backend.saveProfile(user.id, { ...profile, timezone: patch.timezone }).then(setProfile)
        }
      }
    },
    [backend, cycleEntries, preferences, profile, user],
  )

  /* ── Onboarding completion ─────────────────────────────────────── */
  const completeOnboarding = useCallback(
    async (data: OnboardingPayload) => {
      if (!user || !profile) throw new Error('No account loaded.')
      let nextProfile: Profile = { ...profile }
      const created: CycleEntry[] = []

      for (const [index, start] of [
        ...(data.lastPeriodStart ? [data.lastPeriodStart] : []),
        ...data.previousStarts,
      ].entries()) {
        void index
        const end = data.typicalPeriodLength
          ? addDaysLocal(start, Math.max(0, data.typicalPeriodLength - 1))
          : null
        const entry = await backend.saveCycleEntry(user.id, {
          id: `new-${Date.now()}-${index}`,
          user_id: user.id,
          start_date: start,
          end_date: end,
          flow: 'medium',
          is_spotting: false,
          notes: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        created.push(entry)
      }

      if (data.photo) {
        await cacheLaunchPhoto(user.id, data.photo.blob)
        const uploaded = await backend.uploadAvatar(user.id, data.photo.file)
        nextProfile.avatar_path = uploaded.path
        nextProfile.avatar_url = uploaded.url
        if (uploaded.url) setAvatarUrl(uploaded.url)
      }

      nextProfile = await backend.saveProfile(user.id, {
        ...nextProfile,
        preferred_name: data.preferredName.trim() || nextProfile.preferred_name,
        timezone: data.timezone,
        regularity: data.regularity,
        typical_cycle_length: data.typicalCycleLength,
        typical_period_length: data.typicalPeriodLength,
        last_period_start: data.lastPeriodStart ?? data.previousStarts[0] ?? null,
        onboarded: true,
      })

      const prefs: NotificationPreferences = {
        ...(preferences ?? DEFAULT_PREFS(user.id, data.timezone)),
        timezone: data.timezone,
        reminders_enabled: data.remindersEnabled,
        privacy_level: data.privacyLevel,
        reminder_hour: data.reminderHour,
        push_enabled: Boolean(data.subscription),
        user_id: user.id,
      }
      const savedPrefs = await backend.saveNotificationPreferences(user.id, prefs)

      if (data.subscription) {
        await backend.savePushSubscription(user.id, {
          endpoint: data.subscription.endpoint,
          p256dh: data.subscription.keys.p256dh,
          auth: data.subscription.keys.auth,
          device_label: data.subscription.deviceLabel,
          user_agent: data.subscription.userAgent,
          is_active: true,
          last_success_at: null,
          failure_count: 0,
        })
      }

      setProfile(nextProfile)
      setPreferences(savedPrefs)
      setCycleEntries((prev) => [...created, ...prev])
      setStatus('ready')

      await backend.syncScheduledReminders(user.id, nextProfile, [...created, ...cycleEntries])
      const scheduled = await backend.listScheduledNotifications(user.id)
      setNotifications(scheduled)
      const subs = await backend.listPushSubscriptions(user.id)
      setSubscriptions(subs)
    },
    [backend, cycleEntries, preferences, profile, user],
  )

  const prediction = useMemo(
    () =>
      predictCycle({
        entries: cycleEntries,
        typicalCycleLength: profile?.typical_cycle_length ?? null,
        typicalPeriodLength: profile?.typical_period_length ?? null,
        regularity: profile?.regularity ?? 'unknown',
        today,
      }),
    [cycleEntries, profile, today],
  )

  // Keep reminders in step whenever the app comes back to the foreground.
  useEffect(() => {
    if (status !== 'ready' || !user || !profile) return
    const sync = () => {
      backend
        .syncScheduledReminders(user.id, profile, cycleEntries)
        .then(() => backend.listScheduledNotifications(user.id))
        .then(setNotifications)
        .catch(() => undefined)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [backend, cycleEntries, profile, status, user])

  const value: AppContextValue = {
    status,
    errorMessage,
    backend,
    backendKind: backend.kind,
    user,
    accessToken,
    profile,
    cycleEntries,
    dailyLogs,
    preferences,
    notifications,
    subscriptions,
    prediction,
    today,
    avatarUrl,
    signIn,
    signUp,
    signInDemo,
    signOut,
    requestPasswordReset,
    updatePassword,
    refresh,
    saveProfile,
    completeOnboarding,
    saveCycleEntry,
    deleteCycleEntry,
    saveDailyLog,
    deleteDailyLog,
    savePreferences,
    uploadPortrait,
    removePortrait,
    setAvatarUrl,
    notify,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

function addDaysLocal(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d + days)
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n))
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export { isBackendConfigured }
