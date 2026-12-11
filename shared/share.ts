/**
 * EVORA — the shared (companion) view.
 *
 * Design rule: a companion link is a *lens*, never an account. It is read-only,
 * it exposes an explicitly chosen subset of fields, and it can be revoked at any
 * moment. Nothing here is ever writable through a token.
 *
 * Two independent switches must both allow a field before it is sent:
 *   1. the link's own `permissions` (what she chose to share)
 *   2. ALLOWED_SHARE_FIELDS below (what the server will ever emit)
 * That way a bug in one layer cannot leak through the other.
 */

export type ShareField =
  | 'cycleDay'
  | 'phase'
  | 'nextPeriod'
  | 'moodTrend'
  | 'energyTrend'
  | 'symptoms'
  | 'notes'

export interface SharePermissions {
  cycleDay: boolean
  phase: boolean
  nextPeriod: boolean
  moodTrend: boolean
  energyTrend: boolean
  symptoms: boolean
  /** Free-text notes are never shareable. Kept in the type to make that explicit. */
  notes: false
}

/** Fields the server is willing to emit at all. Weight and notes are absent. */
export const ALLOWED_SHARE_FIELDS: ShareField[] = [
  'cycleDay',
  'phase',
  'nextPeriod',
  'moodTrend',
  'energyTrend',
  'symptoms',
]

export const DEFAULT_SHARE_PERMISSIONS: SharePermissions = {
  cycleDay: true,
  phase: true,
  nextPeriod: true,
  moodTrend: false,
  energyTrend: false,
  symptoms: false,
  notes: false,
}

export interface ShareLink {
  id: string
  /** Unguessable token; the only thing the companion needs. */
  token: string
  user_id: string
  /** What she calls this person, e.g. "Yemi". */
  recipient_label: string
  permissions: SharePermissions
  /** ISO instant, or null for no expiry. */
  expires_at: string | null
  revoked_at: string | null
  created_at: string
  last_viewed_at: string | null
}

export interface ShareOption {
  key: keyof Omit<SharePermissions, 'notes'>
  label: string
  description: string
}

export const SHARE_OPTIONS: ShareOption[] = [
  { key: 'cycleDay', label: 'Cycle day', description: 'Where she is in the current cycle.' },
  { key: 'phase', label: 'Phase', description: 'Menstrual, follicular, ovulation or luteal.' },
  {
    key: 'nextPeriod',
    label: 'Predicted next period',
    description: 'The estimate, with its confidence, clearly labelled as a prediction.',
  },
  { key: 'moodTrend', label: 'Mood trend', description: 'Her recent dominant mood — not day-by-day detail.' },
  { key: 'energyTrend', label: 'Energy trend', description: 'Average energy over the last week.' },
  {
    key: 'symptoms',
    label: 'Common symptoms',
    description: 'Which symptoms recur, so you can be gentle about them.',
  },
]

/** Sanitised payload the public endpoint may return. */
export interface SharedView {
  recipientLabel: string
  /** Only ever a first name or nickname. */
  ownerName: string
  cycleDay: number | null
  phaseLabel: string | null
  phaseBlurb: string | null
  nextPeriodStart: string | null
  daysUntilNextPeriod: number | null
  confidence: string | null
  moodTrend: string | null
  energyTrend: number | null
  symptoms: string[]
  sharedAt: string
  expiresAt: string | null
}

export type ShareState = 'active' | 'expired' | 'revoked'

export function shareState(link: ShareLink, now: Date = new Date()): ShareState {
  if (link.revoked_at) return 'revoked'
  if (link.expires_at && new Date(link.expires_at).getTime() <= now.getTime()) return 'expired'
  return 'active'
}

/** Days the link has left, or null when it never expires. */
export function daysRemaining(link: ShareLink, now: Date = new Date()): number | null {
  if (!link.expires_at) return null
  const ms = new Date(link.expires_at).getTime() - now.getTime()
  return Math.max(0, Math.ceil(ms / 86_400_000))
}

export const EXPIRY_CHOICES: { key: string; label: string; days: number | null }[] = [
  { key: '7d', label: '7 days', days: 7 },
  { key: '30d', label: '30 days', days: 30 },
  { key: '90d', label: '90 days', days: 90 },
  { key: 'never', label: 'Until I revoke it', days: null },
]

/** How many chosen fields a link exposes — used to warn before sharing nothing. */
export function enabledCount(permissions: SharePermissions): number {
  return SHARE_OPTIONS.filter((option) => permissions[option.key]).length
}

/**
 * 128 bits of randomness, base32-ish and URL-safe.
 * Uses the platform CSPRNG; never Math.random, since a guessable token would
 * expose a private health record.
 */
export function createShareToken(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789'
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')
}

export const SHARE_PATH_PREFIX = '/s'

/* ── Projection ────────────────────────────────────────────────────────
   One function decides what leaves the device. Everything absent here is
   absent from the payload, so a missing permission can never be "undefined
   but still serialised". */

import type { CyclePrediction, DailyLog, PhaseInfo } from './types'

export interface ShareSource {
  ownerName: string
  prediction: CyclePrediction
  logs: DailyLog[]
  phase: PhaseInfo | null
  now?: Date
}

const recent = (logs: DailyLog[], days: number, now: Date): DailyLog[] => {
  const cutoff = new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10)
  return logs.filter((l) => l.log_date >= cutoff)
}

const meanRounded = (values: number[]): number | null =>
  values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null

export function projectSharedView(link: ShareLink, source: ShareSource): SharedView {
  const now = source.now ?? new Date()
  const permissions = link.permissions
  const week = recent(source.logs, 7, now)
  const fortnight = recent(source.logs, 14, now)

  // Symptoms are only ever *which* recurs, never severity or dated entries.
  let symptoms: string[] = []
  if (permissions.symptoms) {
    const counts = new Map<string, number>()
    fortnight.forEach((log) =>
      (log.symptoms ?? []).forEach((key) => counts.set(key, (counts.get(key) ?? 0) + 1)),
    )
    symptoms = [...counts.entries()]
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([key]) => key)
  }

  // Mood becomes the dominant mood of the week, not a daily diary.
  let moodTrend: string | null = null
  if (permissions.moodTrend) {
    const counts = new Map<string, number>()
    week.forEach((log) => {
      if (log.mood) counts.set(log.mood, (counts.get(log.mood) ?? 0) + 1)
    })
    moodTrend = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  }

  const energyTrend = permissions.energyTrend
    ? meanRounded(week.map((l) => l.energy).filter((v): v is number => typeof v === 'number'))
    : null

  return {
    recipientLabel: link.recipient_label,
    // First name only — a companion does not need a surname or an email.
    ownerName: source.ownerName.split(' ')[0]?.slice(0, 24) || 'She',
    cycleDay: permissions.cycleDay ? source.prediction.currentCycleDay : null,
    phaseLabel: permissions.phase ? source.phase?.label ?? null : null,
    phaseBlurb: permissions.phase ? source.phase?.hint ?? null : null,
    nextPeriodStart: permissions.nextPeriod ? source.prediction.nextPeriodStart : null,
    daysUntilNextPeriod: permissions.nextPeriod ? source.prediction.daysUntilNextPeriod : null,
    confidence: permissions.nextPeriod ? source.prediction.confidence : null,
    moodTrend,
    energyTrend,
    symptoms,
    sharedAt: now.toISOString(),
    expiresAt: link.expires_at,
  }
}

/** Human label for a symptom key, kept free of the UI layer. */
export function symptomLabel(key: string): string {
  const map: Record<string, string> = {
    cramps: 'Cramps',
    headache: 'Headache',
    bloating: 'Bloating',
    acne: 'Skin changes',
    breastTenderness: 'Breast tenderness',
    fatigue: 'Fatigue',
    backache: 'Backache',
    nausea: 'Nausea',
  }
  return map[key] ?? key
}

export function moodLabel(key: string | null): string | null {
  if (!key) return null
  const map: Record<string, string> = {
    radiant: 'Radiant',
    calm: 'Calm',
    tender: 'Tender',
    low: 'Low',
    irritable: 'Irritable',
    anxious: 'Anxious',
  }
  return map[key] ?? key
}
