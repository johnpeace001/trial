import { daysBetween, formatShortDate } from './dates'
import { cycleIntervals, mean, median, periodStarts } from './cycle'
import { MOODS, SYMPTOMS } from './journal'
import type { CycleEntry, CyclePrediction, DailyLog, MoodKey, SymptomKey } from './types'

export interface CycleTrendPoint {
  label: string
  start: string
  length: number | null
  periodLength: number | null
}

export function cycleTrend(entries: CycleEntry[]): CycleTrendPoint[] {
  const starts = periodStarts(entries).sort()
  return starts.map((start, i) => {
    const next = starts[i + 1]
    const entry = entries.find((e) => e.start_date === start && !e.is_spotting)
    const periodLength =
      entry?.end_date ? daysBetween(start, entry.end_date) + 1 : null
    return {
      label: formatShortDate(start),
      start,
      length: next ? daysBetween(start, next) : null,
      periodLength,
    }
  })
}

export interface SymptomFrequency {
  key: SymptomKey | 'mood'
  label: string
  count: number
  share: number
}

export function symptomFrequency(logs: DailyLog[]): SymptomFrequency[] {
  if (!logs.length) return []
  const counts = new Map<SymptomKey, number>()
  for (const log of logs) {
    for (const s of log.symptoms ?? []) counts.set(s, (counts.get(s) ?? 0) + 1)
    if (log.headache) counts.set('headache', Math.max(counts.get('headache') ?? 0, 1))
    if (log.bloating) counts.set('bloating', Math.max(counts.get('bloating') ?? 0, 1))
    if (log.acne) counts.set('acne', Math.max(counts.get('acne') ?? 0, 1))
    if (log.breast_tenderness)
      counts.set('breastTenderness', Math.max(counts.get('breastTenderness') ?? 0, 1))
  }
  return [...counts.entries()]
    .map(([key, count]) => ({
      key,
      label: SYMPTOMS.find((s) => s.key === key)?.label ?? key,
      count,
      share: count / logs.length,
    }))
    .sort((a, b) => b.count - a.count)
}

export interface MoodSlice {
  key: MoodKey
  label: string
  count: number
}

export function moodSpread(logs: DailyLog[]): MoodSlice[] {
  const counts = new Map<MoodKey, number>()
  for (const log of logs) if (log.mood) counts.set(log.mood, (counts.get(log.mood) ?? 0) + 1)
  return MOODS.filter((m) => counts.get(m.key)).map((m) => ({
    key: m.key,
    label: m.label,
    count: counts.get(m.key) ?? 0,
  }))
}

export interface NumericAverages {
  energy: number | null
  pain: number | null
  cramps: number | null
  entries: number
}

export function numericAverages(logs: DailyLog[]): NumericAverages {
  const pick = (fn: (l: DailyLog) => number | null | undefined) =>
    mean(
      logs
        .map(fn)
        .filter((n): n is number => typeof n === 'number' && Number.isFinite(n)),
    )
  return {
    energy: pick((l) => l.energy),
    pain: pick((l) => l.pain),
    cramps: pick((l) => l.cramps),
    entries: logs.length,
  }
}

export interface CycleStats {
  shortest: number | null
  longest: number | null
  average: number | null
  medianLength: number | null
  variability: 'steady' | 'variable' | 'wide' | 'unknown'
  cyclesTracked: number
  periodsTracked: number
  logsWritten: number
}

export function cycleStats(entries: CycleEntry[], logs: DailyLog[]): CycleStats {
  const intervals = cycleIntervals(periodStarts(entries))
  const periods = periodStarts(entries).length
  let variability: CycleStats['variability'] = 'unknown'
  if (intervals.length >= 2) {
    const spread = Math.max(...intervals) - Math.min(...intervals)
    variability = spread <= 4 ? 'steady' : spread <= 8 ? 'variable' : 'wide'
  } else if (intervals.length === 1) {
    variability = 'variable'
  }
  return {
    shortest: intervals.length ? Math.min(...intervals) : null,
    longest: intervals.length ? Math.max(...intervals) : null,
    average: mean(intervals),
    medianLength: median(intervals),
    variability,
    cyclesTracked: intervals.length,
    periodsTracked: periods,
    logsWritten: logs.length,
  }
}

/** Average symptom load by cycle phase — only with enough entries. */
export function phaseLoads(logs: DailyLog[], prediction: CyclePrediction) {
  const buckets: Record<string, { n: number; pain: number; energy: number }> = {}
  const cycleLen = prediction.effectiveCycleLength ?? 28
  const periodLen = prediction.periodLength
  const ovulationOffset = Math.max(periodLen + 2, cycleLen - 14)

  for (const log of logs) {
    const anchor = prediction.lastPeriodStart
    if (!anchor) continue
    const start = latestStartBefore(log.log_date, prediction.history)
    if (!start) continue
    const day = daysBetween(start, log.log_date) + 1
    let phase: string
    if (day <= periodLen) phase = 'Menstrual'
    else if (day < ovulationOffset - 1) phase = 'Follicular'
    else if (day <= ovulationOffset + 1) phase = 'Ovulation'
    else phase = 'Luteal'
    const b = (buckets[phase] ??= { n: 0, pain: 0, energy: 0 })
    b.n += 1
    b.pain += log.pain ?? 0
    b.energy += log.energy ?? 0
  }

  return ['Menstrual', 'Follicular', 'Ovulation', 'Luteal']
    .filter((p) => buckets[p]?.n)
    .map((phase) => {
      const b = buckets[phase]
      return {
        phase,
        entries: b.n,
        pain: Number((b.pain / b.n).toFixed(1)),
        energy: Number((b.energy / b.n).toFixed(1)),
      }
    })
}

function latestStartBefore(iso: string, starts: string[]): string | null {
  const candidates = starts.filter((s) => s <= iso).sort()
  return candidates.length ? candidates[candidates.length - 1] : null
}
