/**
 * EVORA — shared domain model.
 * Imported by the browser app AND by Netlify Functions, so it must stay
 * dependency-free and free of browser-only globals.
 */

export type ISODate = string // YYYY-MM-DD in the user's local calendar

export type FlowIntensity = 'light' | 'medium' | 'heavy'
export type Regularity = 'regular' | 'irregular' | 'unknown'
export type PrivacyLevel = 'gentle' | 'detailed'
export type Confidence = 'none' | 'low' | 'medium' | 'high'
export type CyclePhase =
  | 'menstrual'
  | 'follicular'
  | 'ovulation'
  | 'luteal'
  | 'unknown'

export type MoodKey =
  | 'radiant'
  | 'calm'
  | 'tender'
  | 'low'
  | 'irritable'
  | 'anxious'

export type SymptomKey =
  | 'cramps'
  | 'headache'
  | 'bloating'
  | 'acne'
  | 'breastTenderness'
  | 'fatigue'
  | 'backache'
  | 'nausea'

export interface Profile {
  id: string
  email: string | null
  preferred_name: string
  avatar_url: string | null
  avatar_path: string | null
  timezone: string
  regularity: Regularity
  typical_cycle_length: number | null
  typical_period_length: number | null
  last_period_start: ISODate | null
  onboarded: boolean
  created_at: string
  updated_at: string
}

/** A recorded menstrual flow — one row per period, not per day. */
export interface CycleEntry {
  id: string
  user_id: string
  start_date: ISODate
  end_date: ISODate | null
  flow: FlowIntensity
  is_spotting: boolean
  notes: string | null
  created_at: string
  updated_at: string
}

export type SleepQuality = 'restless' | 'broken' | 'fair' | 'good' | 'deep'
export type DigestionKey = 'normal' | 'sluggish' | 'bloated' | 'loose' | 'nauseous'
export type LibidoLevel = 'low' | 'steady' | 'high'

export interface DailyLog {
  id: string
  user_id: string
  log_date: ISODate
  mood: MoodKey | null
  energy: number | null // 1–5
  cramps: number | null // 0–4
  pain: number | null // 0–5
  headache: boolean
  bloating: boolean
  acne: boolean
  breast_tenderness: boolean
  symptoms: SymptomKey[]
  flow: FlowIntensity | 'none' | null
  notes: string | null

  /* Lifestyle observations — all optional, all nullable. */
  /** Glasses of water, 0–16. */
  water_glasses: number | null
  /** Hours slept, 0–14, halves allowed. */
  sleep_hours: number | null
  sleep_quality: SleepQuality | null
  /** Perceived stress, 1–5 where 5 is most stressed. */
  stress: number | null
  /** Movement in minutes, 0–300. */
  movement_minutes: number | null
  /** Free-form tags, e.g. "magnesium", "iron tablet". */
  supplements: string[]
  digestion: DigestionKey | null
  libido: LibidoLevel | null
  /** Weight in kilograms, 30–250. Optional and always private. */
  weight_kg: number | null

  created_at: string
  updated_at: string
}

export interface NotificationPreferences {
  user_id: string
  reminders_enabled: boolean
  lead_time_hours: number // >= 24
  privacy_level: PrivacyLevel
  quiet_hours_start: number | null // hour 0–23 local
  quiet_hours_end: number | null
  timezone: string
  push_enabled: boolean
  reminder_hour: number // local hour of day to deliver
  created_at: string
  updated_at: string
}

export interface PushSubscriptionRecord {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
  user_agent: string | null
  device_label: string | null
  is_active: boolean
  created_at: string
  last_success_at: string | null
  failure_count: number
}

export type NotificationKind = 'period_reminder' | 'test' | 'welcome'
export type NotificationStatus =
  | 'scheduled'
  | 'sent'
  | 'failed'
  | 'cancelled'
  | 'skipped'

export interface ScheduledNotification {
  id: string
  user_id: string
  kind: NotificationKind
  /** The estimated period start this reminder refers to (ISO date). */
  target_date: ISODate | null
  /** The instant at which this reminder should be delivered. */
  send_at: string
  status: NotificationStatus
  /** Idempotency guard: one row per (user, kind, target_date). */
  dedupe_key: string
  title: string | null
  body: string | null
  sent_at: string | null
  error: string | null
  attempts: number
  created_at: string
}

/* ──────────────────────────────────────────────────────────── */

export interface CyclePrediction {
  /** Most recent recorded period start. */
  lastPeriodStart: ISODate | null
  /** Median observed interval, or null when history is insufficient. */
  averageCycleLength: number | null
  medianCycleLength: number | null
  /** Number of complete cycle intervals observed. */
  intervalsObserved: number
  typicalCycleLength: number | null
  /** Length used for the projection (observed median, else reported, else null). */
  effectiveCycleLength: number | null
  cycleLengthSource: 'history' | 'profile' | 'none'
  periodLength: number
  /** Next estimated start. Always an estimate. */
  nextPeriodStart: ISODate | null
  nextPeriodEnd: ISODate | null
  ovulationDate: ISODate | null
  fertileWindowStart: ISODate | null
  fertileWindowEnd: ISODate | null
  /** Day 1 = first day of the current cycle. */
  currentCycleDay: number | null
  currentPhase: CyclePhase
  daysUntilNextPeriod: number | null
  confidence: Confidence
  isIrregular: boolean
  intervalSpreadDays: number | null
  /** True when fewer than two recorded starts exist. */
  insufficientHistory: boolean
  /** True when the latest cycle has run longer than expected. */
  isOverdue: boolean
  overdueDays: number
  /** Recorded starts, newest first. */
  history: ISODate[]
}

export interface PhaseInfo {
  key: CyclePhase
  label: string
  blurb: string
  hint: string
}
