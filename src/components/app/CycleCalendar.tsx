import { useMemo, useState } from 'react'
import type { CycleEntry, CyclePrediction, DailyLog } from '@shared/types'
import {
  WEEKDAYS_INITIAL,
  addDays,
  addMonths,
  daysInMonth,
  formatShortDate,
  mondayOffset,
  parseISODate,
  startOfMonth,
} from '@shared/dates'

interface CalendarProps {
  month: string
  today: string
  selected: string
  onSelect(iso: string): void
  entries: CycleEntry[]
  prediction: CyclePrediction
  logs: DailyLog[]
}

type DayState = {
  inMonth: boolean
  iso: string
  actual: boolean
  spotting: boolean
  predicted: boolean
  fertile: boolean
  ovulation: boolean
  isToday: boolean
  isSelected: boolean
  hasLog: boolean
  isFuture: boolean
}

/** Estimated period days for the visible month, derived from the prediction. */
function predictedPeriodDays(prediction: CyclePrediction, monthStart: string): Set<string> {
  const set = new Set<string>()
  if (!prediction.nextPeriodStart || !prediction.effectiveCycleLength) return set
  const length = prediction.effectiveCycleLength
  const periodLen = prediction.periodLength
  // Walk forward a few cycles so neighbouring months render too.
  for (let cycle = -1; cycle <= 3; cycle += 1) {
    const start = addDays(prediction.nextPeriodStart, cycle * length)
    for (let d = 0; d < periodLen; d += 1) {
      const day = addDays(start, d)
      if (day.slice(0, 7) === monthStart.slice(0, 7)) set.add(day)
    }
  }
  return set
}

function fertileDays(prediction: CyclePrediction, monthStart: string): Set<string> {
  const set = new Set<string>()
  if (!prediction.fertileWindowStart || !prediction.fertileWindowEnd) return set
  const span =
    Math.abs(
      Math.round(
        (new Date(prediction.fertileWindowEnd).getTime() -
          new Date(prediction.fertileWindowStart).getTime()) /
          86_400_000,
      ),
    ) + 1
  const step = prediction.effectiveCycleLength ?? 28
  for (let cycle = -1; cycle <= 3; cycle += 1) {
    const start = addDays(prediction.fertileWindowStart, cycle * step)
    for (let d = 0; d < span; d += 1) {
      const day = addDays(start, d)
      if (day.slice(0, 7) === monthStart.slice(0, 7)) set.add(day)
    }
  }
  return set
}

/** Estimated ovulation for this month and the neighbouring cycles. */
function ovulationDays(prediction: CyclePrediction, monthStart: string): Set<string> {
  const set = new Set<string>()
  if (!prediction.ovulationDate || !prediction.effectiveCycleLength) return set
  for (let cycle = -1; cycle <= 3; cycle += 1) {
    const day = addDays(prediction.ovulationDate, cycle * prediction.effectiveCycleLength)
    if (day.slice(0, 7) === monthStart.slice(0, 7)) set.add(day)
  }
  return set
}

export function CycleCalendar({
  month,
  today,
  selected,
  onSelect,
  entries,
  prediction,
  logs,
}: CalendarProps) {
  const [swipeStart, setSwipeStart] = useState<{ x: number; y: number } | null>(null)

  const { cells } = useMemo(() => {
    const monthStart = startOfMonth(month)
    const offset = mondayOffset(monthStart)
    const total = daysInMonth(monthStart)
    const predicted = predictedPeriodDays(prediction, monthStart)
    const fertile = fertileDays(prediction, monthStart)
    const ovulation = ovulationDays(prediction, monthStart)
    const logDays = new Set(logs.map((l) => l.log_date))

    const list: DayState[] = []
    const gridStart = addDays(monthStart, -offset)
    const cellCount = Math.ceil((offset + total) / 7) * 7

    for (let i = 0; i < cellCount; i += 1) {
      const iso = addDays(gridStart, i)
      const entry = entries.find(
        (e) => iso >= e.start_date && iso <= (e.end_date ?? e.start_date),
      )
      const actual = Boolean(entry && !entry.is_spotting)
      const spotting = Boolean(entry?.is_spotting)
      list.push({
        iso,
        inMonth: iso.slice(0, 7) === monthStart.slice(0, 7),
        actual,
        spotting,
        predicted: !actual && predicted.has(iso),
        fertile: !actual && !predicted.has(iso) && fertile.has(iso),
        ovulation: ovulation.has(iso),
        isToday: iso === today,
        isSelected: iso === selected,
        hasLog: logDays.has(iso),
        isFuture: iso > today,
      })
    }
    return { cells: list }
  }, [month, entries, logs, prediction, selected, today])

  const weeks: DayState[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]
    setSwipeStart({ x: t.clientX, y: t.clientY })
  }

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!swipeStart) return
    const t = e.changedTouches[0]
    const dx = t.clientX - swipeStart.x
    const dy = t.clientY - swipeStart.y
    if (Math.abs(dx) > 56 && Math.abs(dy) < 40) {
      window.dispatchEvent(
        new CustomEvent('evora:calendar-swipe', { detail: dx < 0 ? 'next' : 'prev' }),
      )
    }
    setSwipeStart(null)
  }

  return (
    <div onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
      <div className="mb-1.5 grid grid-cols-7">
        {WEEKDAYS_INITIAL.map((d, i) => (
          <div
            key={`${d}-${i}`}
            className="py-1 text-center text-[10px] font-medium uppercase tracking-[0.08em] text-ink-muted"
          >
            {d}
          </div>
        ))}
      </div>

      <div key={month} className="animate-fade-in space-y-0.5">
        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7 gap-y-0.5">
            {week.map((day) => (
              <DayCell key={day.iso} day={day} onSelect={onSelect} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function DayCell({ day, onSelect }: { day: DayState; onSelect(iso: string): void }) {
  const { iso, inMonth, actual, predicted, spotting, fertile, ovulation, isToday, isSelected, hasLog } = day
  const label = formatShortDate(iso)
  const dayNumber = parseISODate(iso).getDate()

  const base =
    'relative mx-auto flex h-[38px] w-[38px] flex-col items-center justify-center rounded-full text-[12.5px] transition-all duration-200 ease-gentle active:scale-95'

  let surface = 'text-ink-soft hover:bg-botanical/[0.05]'
  if (!inMonth) surface = 'text-ink-muted/40'
  if (fertile) surface = 'bg-sage/18 text-botanical'
  if (predicted) surface = 'border border-dashed border-terracotta/55 bg-terracotta/[0.07] text-terracotta-deep'
  if (actual) surface = 'bg-terracotta text-porcelain shadow-[0_4px_10px_-6px_rgba(196,142,123,0.9)]'
  if (spotting) surface = 'bg-sand/60 text-ink'
  if (isSelected) surface += ' ring-[1.5px] ring-botanical/45 ring-offset-1 ring-offset-porcelain'
  if (!inMonth) surface += ' opacity-45'

  return (
    <button
      type="button"
      onClick={() => onSelect(iso)}
      aria-label={`${label}${actual ? ', period recorded' : predicted ? ', predicted period' : ''}${isToday ? ', today' : ''}`}
      aria-current={isToday ? 'date' : undefined}
      className="group relative flex flex-col items-center py-0.5"
    >
      <span className={`${base} ${surface} ${isToday && !actual && !predicted ? 'font-semibold text-botanical' : ''}`}>
        <span className="relative z-10 tabular">{dayNumber}</span>

        {isToday && (
          <span
            className={`absolute inset-0 rounded-full border ${
              actual ? 'border-porcelain/80' : 'border-botanical/60'
            }`}
            aria-hidden
          />
        )}
        {ovulation && !actual && (
          <span
            className="absolute -bottom-0.5 left-1/2 h-[3px] w-[3px] -translate-x-1/2 rounded-full bg-sage-deep"
            aria-hidden
          />
        )}
      </span>
      {hasLog ? (
        <span
          className={`mt-[3px] h-[3px] w-[3px] rounded-full ${
            actual || predicted ? 'bg-porcelain/0' : 'bg-sage-deep/70'
          } group-hover:bg-botanical`}
          aria-hidden
        />
      ) : (
        <span className="mt-[3px] h-[3px] w-[3px]" aria-hidden />
      )}
    </button>
  )
}

/** Month-bound navigation used by the Cycle tab header. */
export function shiftMonth(month: string, direction: 'next' | 'prev'): string {
  return addMonths(month, direction === 'next' ? 1 : -1)
}
