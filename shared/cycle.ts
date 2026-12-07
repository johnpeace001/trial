import { addDays, daysBetween } from './dates'
import type {
  Confidence,
  CycleEntry,
  CyclePhase,
  CyclePrediction,
  FlowIntensity,
  Regularity,
} from './types'

export const MIN_SANE_INTERVAL = 15
export const MAX_SANE_INTERVAL = 90
export const DEFAULT_CYCLE_LENGTH = 28
export const LUTEAL_PHASE_LENGTH = 14

export interface PredictionInput {
  entries: Pick<CycleEntry, 'start_date' | 'end_date' | 'is_spotting'>[]
  typicalCycleLength?: number | null
  typicalPeriodLength?: number | null
  regularity?: Regularity | null
  /** Local "today" for the viewer. */
  today: string
}

export function median(values: number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid]
}

export function mean(values: number[]): number | null {
  if (!values.length) return null
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length)
}

/** Recorded flow starts only — spotting never starts a cycle. */
export function periodStarts(
  entries: Pick<CycleEntry, 'start_date' | 'is_spotting'>[],
): string[] {
  const unique = new Set(
    entries.filter((e) => !e.is_spotting).map((e) => e.start_date),
  )
  return [...unique].sort((a, b) => (a < b ? 1 : -1))
}

/** Observed cycle intervals, oldest → newest, sane values only. */
export function cycleIntervals(starts: string[]): number[] {
  const ascending = [...starts].sort()
  const out: number[] = []
  for (let i = 1; i < ascending.length; i += 1) {
    const interval = daysBetween(ascending[i - 1], ascending[i])
    if (interval >= MIN_SANE_INTERVAL && interval <= MAX_SANE_INTERVAL) out.push(interval)
  }
  return out
}

export function averagePeriodLength(
  entries: Pick<CycleEntry, 'start_date' | 'end_date' | 'is_spotting'>[],
  fallback: number,
): number {
  const lengths = entries
    .filter((e) => !e.is_spotting && e.end_date)
    .map((e) => daysBetween(e.start_date, e.end_date as string) + 1)
    .filter((n) => n >= 1 && n <= 14)
  return median(lengths) ?? fallback
}

export function isPeriodDay(
  entries: Pick<CycleEntry, 'start_date' | 'end_date' | 'flow'>[],
  iso: string,
): { active: boolean; flow: FlowIntensity; starts: boolean } {
  for (const entry of entries) {
    const end = entry.end_date ?? entry.start_date
    if (iso >= entry.start_date && iso <= end) {
      return { active: true, flow: entry.flow, starts: iso === entry.start_date }
    }
  }
  return { active: false, flow: 'medium', starts: false }
}

/**
 * Predict the next period from recorded history.
 *
 * Cycle length = median of observed intervals, because a single unusually long
 * or short cycle should not drag the estimate around. When there is no usable
 * history we fall back to the length she reported, and finally to 28 days —
 * always with an explicit confidence label. Nothing here is presented as a
 * guarantee.
 */
export function predictCycle({
  entries,
  typicalCycleLength,
  typicalPeriodLength,
  regularity,
  today,
}: PredictionInput): CyclePrediction {
  const starts = periodStarts(entries)
  const intervals = cycleIntervals(starts)
  const observedMedian = median(intervals)
  const observedMean = mean(intervals)

  const lastPeriodStart = starts[0] ?? null
  const periodLength = Math.max(
    1,
    typicalPeriodLength ??
      averagePeriodLength(entries, inferPeriodLengthFallback(entries)),
  )

  let effectiveCycleLength: number | null = null
  let cycleLengthSource: CyclePrediction['cycleLengthSource'] = 'none'
  if (observedMedian !== null) {
    effectiveCycleLength = observedMedian
    cycleLengthSource = 'history'
  } else if (typicalCycleLength && typicalCycleLength >= MIN_SANE_INTERVAL) {
    effectiveCycleLength = typicalCycleLength
    cycleLengthSource = 'profile'
  }

  const spread =
    intervals.length >= 2 ? Math.max(...intervals) - Math.min(...intervals) : null
  const isIrregular =
    regularity === 'irregular' || (spread !== null && spread >= 9)

  let confidence: Confidence = 'none'
  if (lastPeriodStart && effectiveCycleLength === null) {
    // We can still project from the 28-day placeholder, but that is a generic
    // default rather than a reading of *her* pattern — say so plainly.
    confidence = 'low'
  }
  if (effectiveCycleLength !== null && lastPeriodStart) {
    if (intervals.length >= 4 && !isIrregular) confidence = 'high'
    else if (intervals.length >= 2 && !isIrregular) confidence = 'medium'
    else confidence = 'low'
    if (regularity === 'unknown' && intervals.length >= 4) confidence = 'medium'
  }

  const projectionLength = effectiveCycleLength ?? DEFAULT_CYCLE_LENGTH
  const nextPeriodStart = lastPeriodStart
    ? addDays(lastPeriodStart, projectionLength)
    : null
  const nextPeriodEnd = nextPeriodStart
    ? addDays(nextPeriodStart, periodLength - 1)
    : null

  let currentCycleDay: number | null = null
  let daysUntilNextPeriod: number | null = null
  let overdueDays = 0
  let isOverdue = false
  let currentPhase: CyclePhase = 'unknown'

  if (lastPeriodStart) {
    const elapsed = daysBetween(lastPeriodStart, today)
    currentCycleDay = elapsed + 1
    daysUntilNextPeriod = projectionLength - elapsed
    if (elapsed >= 0 && elapsed < periodLength) currentPhase = 'menstrual'
    else if (elapsed > projectionLength + 3 && projectionLength > 0) {
      isOverdue = true
      overdueDays = elapsed - projectionLength
      daysUntilNextPeriod = null
      currentPhase = observedMedian !== null ? 'luteal' : 'unknown'
    }
  }

  // Ovulation is estimated as ~14 days before the *next* expected period.
  const ovulationDate =
    nextPeriodStart && effectiveCycleLength !== null
      ? addDays(nextPeriodStart, -LUTEAL_PHASE_LENGTH)
      : null
  const fertileWindowStart = ovulationDate ? addDays(ovulationDate, -5) : null
  const fertileWindowEnd = ovulationDate ? addDays(ovulationDate, 1) : null

  if (currentPhase === 'unknown' && currentCycleDay !== null && ovulationDate) {
    if (today === ovulationDate) currentPhase = 'ovulation'
    else if (today > ovulationDate) currentPhase = 'luteal'
    else currentPhase = 'follicular'
  }

  return {
    lastPeriodStart,
    averageCycleLength: observedMean,
    medianCycleLength: observedMedian,
    intervalsObserved: intervals.length,
    typicalCycleLength: typicalCycleLength ?? null,
    effectiveCycleLength,
    cycleLengthSource,
    periodLength,
    nextPeriodStart,
    nextPeriodEnd,
    ovulationDate,
    fertileWindowStart,
    fertileWindowEnd,
    currentCycleDay,
    currentPhase,
    daysUntilNextPeriod,
    confidence,
    isIrregular,
    intervalSpreadDays: spread,
    insufficientHistory: starts.length < 2,
    isOverdue,
    overdueDays,
    history: starts,
  }
}

function inferPeriodLengthFallback(
  entries: Pick<CycleEntry, 'start_date' | 'end_date' | 'is_spotting'>[],
): number {
  const withEnd = entries.filter((e) => !e.is_spotting && e.end_date)
  if (!withEnd.length) return 5
  const lengths = withEnd
    .map((e) => daysBetween(e.start_date, e.end_date as string) + 1)
    .filter((n) => n >= 1 && n <= 14)
  return median(lengths) ?? 5
}

export interface PhaseDescriptor {
  label: string
  short: string
  blurb: string
  hint: string
  range: string
}

export const PHASES: Record<CyclePhase, PhaseDescriptor> = {
  menstrual: {
    label: 'Menstrual phase',
    short: 'Menstrual',
    blurb: 'A slower, inward season — rest is productive.',
    hint: 'Warmth, iron-rich food and gentleness with yourself.',
    range: 'Days 1–5 (typical)',
  },
  follicular: {
    label: 'Follicular phase',
    short: 'Follicular',
    blurb: 'Energy tends to build as oestrogen rises.',
    hint: 'A good window for plans, movement and fresh starts.',
    range: 'After bleeding until ovulation',
  },
  ovulation: {
    label: 'Ovulation window',
    short: 'Ovulation',
    blurb: 'An estimated peak — your energy may feel most outward.',
    hint: 'Cycle apps estimate this; they cannot confirm it.',
    range: 'Around mid-cycle (estimated)',
  },
  luteal: {
    label: 'Luteal phase',
    short: 'Luteal',
    blurb: 'A wind-down phase. Cravings and tenderness can appear.',
    hint: 'Magnesium-rich food, steady sleep, softer training.',
    range: 'Roughly the 14 days before bleeding',
  },
  unknown: {
    label: 'Getting to know your rhythm',
    short: 'Uncharted',
    blurb: 'Log a period to start seeing your pattern.',
    hint: 'Two recorded starts begin to reveal your rhythm.',
    range: 'Not enough history yet',
  },
}

export function phaseLabel(phase: CyclePhase): string {
  return PHASES[phase]?.label ?? PHASES.unknown.label
}

export function daysUntil(dateISO: string | null, today: string): number | null {
  if (!dateISO) return null
  return daysBetween(today, dateISO)
}

export function confidenceLabel(c: Confidence): string {
  switch (c) {
    case 'high':
      return 'High confidence'
    case 'medium':
      return 'Moderate confidence'
    case 'low':
      return 'Low confidence'
    default:
      return 'Not enough data'
  }
}

export function confidenceCopy(p: CyclePrediction): string {
  if (p.cycleLengthSource === 'none' && p.lastPeriodStart) {
    return 'This date assumes a general 28-day cycle as a placeholder. Log another period start, or tell EVORA your usual cycle length, and the estimate becomes yours.'
  }
  if (p.insufficientHistory) {
    return 'Log at least two period starts and EVORA can begin to estimate your pattern.'
  }
  if (p.isIrregular) {
    return 'Your cycles vary. Estimates are a soft guide, not a fixed schedule.'
  }
  switch (p.confidence) {
    case 'high':
      return `Based on ${p.intervalsObserved} recorded cycles. Still an estimate, never a guarantee.`
    case 'medium':
      return 'Based on a small number of cycles. Accuracy improves with more records.'
    default:
      return 'Early estimate from limited history. Add more periods for a steadier pattern.'
  }
}
