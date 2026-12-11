import type { DailyLog, FlowIntensity, MoodKey, SymptomKey } from './types'

export interface MoodOption {
  key: MoodKey
  label: string
  glyph: string
  tone: string
}

export const MOODS: MoodOption[] = [
  { key: 'radiant', label: 'Radiant', glyph: '☀', tone: 'terracotta' },
  { key: 'calm', label: 'Calm', glyph: '◍', tone: 'sage' },
  { key: 'tender', label: 'Tender', glyph: '❋', tone: 'sand' },
  { key: 'low', label: 'Low', glyph: '◡', tone: 'botanical' },
  { key: 'irritable', label: 'Irritable', glyph: '⌁', tone: 'terracotta' },
  { key: 'anxious', label: 'Anxious', glyph: '≈', tone: 'botanical' },
]

export interface SymptomOption {
  key: SymptomKey
  label: string
  icon:
    | 'cramps'
    | 'headache'
    | 'bloating'
    | 'acne'
    | 'breast'
    | 'fatigue'
    | 'back'
    | 'nausea'
  /** Which scalar field on daily_logs mirrors this symptom, if any. */
  field?: 'headache' | 'bloating' | 'acne' | 'breast_tenderness'
}

export const SYMPTOMS: SymptomOption[] = [
  { key: 'cramps', label: 'Cramps', icon: 'cramps' },
  { key: 'headache', label: 'Headache', icon: 'headache', field: 'headache' },
  { key: 'bloating', label: 'Bloating', icon: 'bloating', field: 'bloating' },
  { key: 'acne', label: 'Acne', icon: 'acne', field: 'acne' },
  {
    key: 'breastTenderness',
    label: 'Breast tenderness',
    icon: 'breast',
    field: 'breast_tenderness',
  },
  { key: 'fatigue', label: 'Fatigue', icon: 'fatigue' },
  { key: 'backache', label: 'Backache', icon: 'back' },
  { key: 'nausea', label: 'Nausea', icon: 'nausea' },
]

export const ENERGY_LABELS = ['Drained', 'Low', 'Steady', 'Good', 'Bright']
export const PAIN_LABELS = ['None', 'Barely there', 'Noticeable', 'Uncomfortable', 'Strong', 'Severe']
export const CRAMP_LABELS = ['None', 'Mild', 'Moderate', 'Cramping', 'Intense']

export const FLOW_OPTIONS: { key: FlowIntensity | 'none'; label: string; dots: number }[] = [
  { key: 'none', label: 'None', dots: 0 },
  { key: 'light', label: 'Light', dots: 1 },
  { key: 'medium', label: 'Medium', dots: 2 },
  { key: 'heavy', label: 'Heavy', dots: 3 },
]

export const FLOW_LABELS: Record<FlowIntensity | 'none', string> = {
  none: 'No flow',
  light: 'Light flow',
  medium: 'Medium flow',
  heavy: 'Heavy flow',
}

export function moodOption(key: MoodKey | null): MoodOption | null {
  return MOODS.find((m) => m.key === key) ?? null
}

/** Human summary of a log — used in cards and calendar day sheets. */
export function summariseLog(log: Partial<DailyLog>): string {
  const bits: string[] = []
  const mood = moodOption(log.mood ?? null)
  if (mood) bits.push(mood.label)
  if (typeof log.energy === 'number') bits.push(`Energy ${ENERGY_LABELS[log.energy - 1] ?? ''}`)
  if (log.flow && log.flow !== 'none') bits.push(FLOW_LABELS[log.flow])
  if (log.symptoms?.length) {
    bits.push(
      log.symptoms
        .map((s) => SYMPTOMS.find((o) => o.key === s)?.label ?? s)
        .slice(0, 2)
        .join(' · '),
    )
  }
  return bits.join(' · ') || 'A quiet entry'
}

export function hasContent(log: Partial<DailyLog> | null | undefined): boolean {
  if (!log) return false
  return Boolean(
    log.mood ||
      log.energy ||
      log.cramps ||
      log.pain ||
      log.flow ||
      log.headache ||
      log.bloating ||
      log.acne ||
      log.breast_tenderness ||
      log.symptoms?.length ||
      log.notes?.trim() ||
      log.water_glasses ||
      log.sleep_hours ||
      log.sleep_quality ||
      log.stress ||
      log.movement_minutes ||
      log.supplements?.length ||
      log.digestion ||
      log.libido ||
      log.weight_kg,
  )
}

export const EMPTY_LOG: Omit<DailyLog, 'id' | 'user_id' | 'created_at' | 'updated_at'> = {
  log_date: '',
  mood: null,
  energy: null,
  cramps: null,
  pain: null,
  headache: false,
  bloating: false,
  acne: false,
  breast_tenderness: false,
  symptoms: [],
  flow: 'none',
  notes: null,
  water_glasses: null,
  sleep_hours: null,
  sleep_quality: null,
  stress: null,
  movement_minutes: null,
  supplements: [],
  digestion: null,
  libido: null,
  weight_kg: null,
}
