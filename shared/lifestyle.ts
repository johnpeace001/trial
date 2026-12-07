import type {
  DailyLog,
  DigestionKey,
  LibidoLevel,
  SleepQuality,
} from './types'

/**
 * Lifestyle layer of a daily check-in.
 *
 * Everything here is deliberately optional: the journal must stay answerable in
 * twenty seconds, so nothing is required and nothing is scored. Values are plain
 * observations she can skip, which also keeps every average honest — a missing
 * day is missing, never zero.
 */

export const WATER_MAX = 16
export const SLEEP_MAX = 14
export const MOVEMENT_MAX = 300

export interface SleepOption {
  key: SleepQuality
  label: string
  glyph: string
}

export const SLEEP_QUALITIES: SleepOption[] = [
  { key: 'restless', label: 'Restless', glyph: '◌' },
  { key: 'broken', label: 'Broken', glyph: '◍' },
  { key: 'fair', label: 'Fair', glyph: '◐' },
  { key: 'good', label: 'Good', glyph: '◕' },
  { key: 'deep', label: 'Deep', glyph: '●' },
]

export const SLEEP_LABELS: Record<SleepQuality, string> = {
  restless: 'Restless sleep',
  broken: 'Broken sleep',
  fair: 'Fair sleep',
  good: 'Good sleep',
  deep: 'Deep sleep',
}

export const DIGESTION_OPTIONS: { key: DigestionKey; label: string }[] = [
  { key: 'normal', label: 'Settled' },
  { key: 'sluggish', label: 'Sluggish' },
  { key: 'bloated', label: 'Bloated' },
  { key: 'loose', label: 'Loose' },
  { key: 'nauseous', label: 'Queasy' },
]

export const LIBIDO_OPTIONS: { key: LibidoLevel; label: string }[] = [
  { key: 'low', label: 'Low' },
  { key: 'steady', label: 'Steady' },
  { key: 'high', label: 'High' },
]

export const STRESS_LABELS = ['Serene', 'Settled', 'Tense', 'Stretched', 'Overwhelmed']

/** Suggested supplement tags — a starting point, never a prescription. */
export const SUPPLEMENT_SUGGESTIONS = [
  'Iron',
  'Magnesium',
  'Vitamin D',
  'Folic acid',
  'Omega-3',
  'Probiotic',
  'Pain relief',
]

export function sleepLabel(key: SleepQuality | null): string | null {
  return key ? SLEEP_LABELS[key] : null
}

/** True when any lifestyle field carries a value. */
export function hasLifestyle(log: Partial<DailyLog>): boolean {
  return Boolean(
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

/** Compact one-line summary for entry cards, e.g. "6h sleep · 4 glasses". */
export function summariseLifestyle(log: Partial<DailyLog>): string {
  const bits: string[] = []
  if (typeof log.sleep_hours === 'number' && log.sleep_hours > 0) {
    bits.push(`${log.sleep_hours}h sleep`)
  } else if (log.sleep_quality) {
    bits.push(SLEEP_LABELS[log.sleep_quality])
  }
  if (log.water_glasses) bits.push(`${log.water_glasses} glasses`)
  if (log.movement_minutes) bits.push(`${log.movement_minutes} min movement`)
  if (log.supplements?.length) bits.push(log.supplements.join(', '))
  return bits.join(' · ')
}

export interface LifestyleAverages {
  /** Days that contributed at least one lifestyle value. */
  days: number
  water: number | null
  sleep: number | null
  /** 1–5, higher = more stressed. */
  stress: number | null
  movement: number | null
  supplements: { name: string; count: number }[]
  weight: { latest: number | null; change: number | null }
  topSleepQuality: { quality: SleepQuality; count: number } | null
}

const mean = (values: number[]): number | null => {
  if (!values.length) return null
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
}

/** Averages across the supplied logs. Nulls mean "no data", never "zero". */
export function lifestyleAverages(logs: DailyLog[]): LifestyleAverages {
  const water = mean(logs.map((l) => l.water_glasses).filter((v): v is number => v != null && v > 0))
  const sleep = mean(logs.map((l) => l.sleep_hours).filter((v): v is number => v != null && v > 0))
  const stress = mean(logs.map((l) => l.stress).filter((v): v is number => v != null))
  const movement = mean(
    logs.map((l) => l.movement_minutes).filter((v): v is number => v != null && v > 0),
  )

  const supplementCounts = new Map<string, number>()
  logs.forEach((l) =>
    (l.supplements ?? []).forEach((name) =>
      supplementCounts.set(name, (supplementCounts.get(name) ?? 0) + 1),
    ),
  )
  const supplements = [...supplementCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)

  const qualities = logs.map((l) => l.sleep_quality).filter((q): q is SleepQuality => Boolean(q))
  let topSleepQuality: LifestyleAverages['topSleepQuality'] = null
  if (qualities.length) {
    const counts = new Map<SleepQuality, number>()
    qualities.forEach((q) => counts.set(q, (counts.get(q) ?? 0) + 1))
    const [quality, count] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
    topSleepQuality = { quality, count }
  }

  const weights = logs
    .filter((l) => typeof l.weight_kg === 'number' && l.weight_kg! > 0)
    .sort((a, b) => a.log_date.localeCompare(b.log_date))
  const latest = weights.length ? weights[weights.length - 1].weight_kg : null
  const first = weights.length ? weights[0].weight_kg : null
  const change =
    latest != null && first != null && weights.length > 1
      ? Math.round((latest - first) * 10) / 10
      : null

  return {
    days: logs.filter(hasLifestyle).length,
    water,
    sleep,
    stress,
    movement,
    supplements,
    weight: { latest, change },
    topSleepQuality,
  }
}
