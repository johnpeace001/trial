import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Droplet,
  Info,
  Plus,
  Sparkles,
} from 'lucide-react'
import { ScreenHeader } from '@/components/ui/SheetHeader'
import { CycleCalendar } from '@/components/app/CycleCalendar'
import { PeriodSheet } from '@/components/app/PeriodSheet'
import { JournalSheet } from '@/components/app/JournalSheet'
import { SectionTitle, Disclaimer, ConfidenceMeter } from '@/components/ui/Misc'
import { Empty } from '@/components/ui/Empty'
import { Sheet } from '@/components/ui/Sheet'
import { useApp } from '@/state/AppContext'
import { confidenceCopy, confidenceLabel } from '@shared/cycle'
import {
  addMonths,
  daysBetween,
  formatLongDate,
  formatMonthYear,
  formatShortDate,
  relativeDayLabel,
  startOfMonth,
} from '@shared/dates'
import { FLOW_LABELS, summariseLog } from '@shared/journal'
import type { CycleEntry } from '@shared/types'

export function CycleScreen() {
  const { prediction, cycleEntries, dailyLogs, today, profile } = useApp()
  const [month, setMonth] = useState(() => startOfMonth(today))
  const [selected, setSelected] = useState<string>(today)
  const [daySheetOpen, setDaySheetOpen] = useState(false)
  const [periodOpen, setPeriodOpen] = useState(false)
  const [editing, setEditing] = useState<CycleEntry | null>(null)
  const [journalOpen, setJournalOpen] = useState(false)
  const [spottingMode, setSpottingMode] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)

  const actualPeriods = useMemo(
    () => cycleEntries.filter((e) => !e.is_spotting),
    [cycleEntries],
  )
  const spottingEntries = useMemo(
    () => cycleEntries.filter((e) => e.is_spotting),
    [cycleEntries],
  )

  // Horizontal swipes on the grid move between months, like a native calendar.
  useEffect(() => {
    const handler = (event: Event) => {
      const direction = (event as CustomEvent<'next' | 'prev'>).detail
      setMonth((m) => addMonths(m, direction === 'next' ? 1 : -1))
    }
    window.addEventListener('evora:calendar-swipe', handler)
    return () => window.removeEventListener('evora:calendar-swipe', handler)
  }, [])

  const selectedLog = dailyLogs.find((l) => l.log_date === selected) ?? null
  const selectedPeriod = cycleEntries.find(
    (e) => selected >= e.start_date && selected <= (e.end_date ?? e.start_date),
  )

  const openAddFor = (date: string, spotting = false) => {
    setEditing(null)
    setSpottingMode(spotting)
    setSelected(date)
    setPeriodOpen(true)
  }

  return (
    <>
      <div className="screen screen-pad-bottom">
        <ScreenHeader
          eyebrow="Your rhythm"
          title="Cycle"
          subtitle="Recorded days are solid. Estimates are soft."
          right={
            <button
              type="button"
              onClick={() => openAddFor(today)}
              className="grid h-10 w-10 place-items-center rounded-full bg-botanical text-cream shadow-[0_8px_20px_-10px_rgba(69,91,73,0.9)] transition active:scale-95"
              aria-label="Log a period"
            >
              <Plus size={18} />
            </button>
          }
        />

        {/* Month navigation */}
        <div className="mb-3 flex items-center justify-between rounded-2xl border border-botanical/[0.07] bg-porcelain px-2 py-1.5">
          <button
            type="button"
            onClick={() => setMonth((m) => addMonths(m, -1))}
            className="grid h-9 w-9 place-items-center rounded-full text-botanical transition hover:bg-sage-mist"
            aria-label="Previous month"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="text-center">
            <p className="font-display text-[1.15rem] text-botanical">{formatMonthYear(month)}</p>
            {month !== startOfMonth(today) && (
              <button
                type="button"
                onClick={() => {
                  setMonth(startOfMonth(today))
                  setSelected(today)
                }}
                className="text-[10px] uppercase tracking-[0.12em] text-ink-muted underline decoration-dotted underline-offset-2"
              >
                back to today
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMonth((m) => addMonths(m, 1))}
            className="grid h-9 w-9 place-items-center rounded-full text-botanical transition hover:bg-sage-mist"
            aria-label="Next month"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="rounded-3xl border border-botanical/[0.07] bg-porcelain p-3.5 shadow-soft">
          <CycleCalendar
            month={month}
            today={today}
            selected={selected}
            onSelect={(iso) => {
              setSelected(iso)
              setDaySheetOpen(true)
            }}
            entries={cycleEntries}
            prediction={prediction}
            logs={dailyLogs}
          />
          <CalendarLegend />
        </div>

        {/* Prediction card */}
        <section className="mt-4">
          <div className="rounded-3xl border border-botanical/[0.08] bg-gradient-to-br from-sage-veil to-porcelain p-4 shadow-soft">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">Next estimate</p>
                <p className="mt-1 font-display text-[1.5rem] leading-tight text-botanical">
                  {prediction.nextPeriodStart
                    ? formatLongDate(prediction.nextPeriodStart)
                    : 'Not yet available'}
                </p>
                {prediction.nextPeriodStart && (
                  <p className="mt-0.5 text-[11.5px] text-ink-soft">
                    {relativeDayLabel(prediction.nextPeriodStart, today)} ·{' '}
                    {prediction.nextPeriodEnd ? `through ${formatShortDate(prediction.nextPeriodEnd)}` : ''}
                  </p>
                )}
              </div>
              <div className="text-right">
                <ConfidenceMeter level={prediction.confidence} />
                <p className="mt-1 text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                  {confidenceLabel(prediction.confidence)}
                </p>
              </div>
            </div>

            <p className="mt-3 text-[11.5px] leading-relaxed text-ink-soft">
              {confidenceCopy(prediction)}
            </p>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <MiniStat
                label="Median cycle"
                value={prediction.medianCycleLength ? `${prediction.medianCycleLength}d` : '—'}
              />
              <MiniStat
                label="Observed"
                value={`${prediction.intervalsObserved}`}
                suffix="cycles"
              />
              <MiniStat
                label="Period length"
                value={`${prediction.periodLength}d`}
                suffix="avg"
              />
            </div>

            {prediction.fertileWindowStart && prediction.fertileWindowEnd && (
              <div className="mt-3 flex items-start gap-2 rounded-2xl bg-porcelain/70 px-3 py-2.5">
                <Sparkles size={13} className="mt-0.5 shrink-0 text-sage-deep" />
                <p className="text-[11px] leading-relaxed text-ink-soft">
                  Estimated fertile window{' '}
                  <span className="text-botanical">
                    {formatShortDate(prediction.fertileWindowStart)} –{' '}
                    {formatShortDate(prediction.fertileWindowEnd)}
                  </span>
                  . An estimate for awareness only — never a contraception method.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* History */}
        <section className="mt-6">
          <SectionTitle
            eyebrow={`${actualPeriods.length} recorded`}
            title="Your periods"
            action={
              actualPeriods.length > 3 ? (
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="text-[11px] font-medium text-botanical"
                >
                  See all
                </button>
              ) : undefined
            }
          />

          {actualPeriods.length === 0 ? (
            <div className="card">
              <Empty
                title="No periods recorded yet"
                body="When you log your first day of flow, your cycle begins to take shape here."
                action={
                  <button type="button" onClick={() => openAddFor(today)} className="btn-primary py-2.5 text-[12.5px]">
                    <Plus size={14} /> Log my last period
                  </button>
                }
              />
            </div>
          ) : (
            <ul className="space-y-2.5">
              {actualPeriods.slice(0, 3).map((entry, index) => {
                const duration = entry.end_date
                  ? daysBetween(entry.start_date, entry.end_date) + 1
                  : null
                const next = actualPeriods[index + 1]
                const gap = next ? daysBetween(next.start_date, entry.start_date) : null
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(entry)
                        setPeriodOpen(true)
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl border border-botanical/[0.07] bg-porcelain p-3.5 text-left transition hover:border-botanical/15 active:scale-[0.995]"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-terracotta/12 text-terracotta-deep">
                        <Droplet size={15} strokeWidth={1.9} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className="text-[12.5px] font-medium text-ink">
                            {formatLongDate(entry.start_date)}
                          </span>
                          {index === 0 && (
                            <span className="rounded-full bg-sage-mist px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-botanical">
                              latest
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-ink-muted">
                          {entry.end_date
                            ? `${formatShortDate(entry.start_date)} – ${formatShortDate(entry.end_date)} · ${duration} day${duration === 1 ? '' : 's'}`
                            : 'Ongoing'}
                          {' · '}
                          {FLOW_LABELS[entry.flow]}
                          {gap ? ` · ${gap}d cycle` : ''}
                        </span>
                      </span>
                      <ChevronRight size={15} className="shrink-0 text-ink-muted" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          {spottingEntries.length > 0 && (
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-sand-light/30 px-3.5 py-2.5">
              <Info size={12} className="shrink-0 text-ink-muted" />
              <p className="text-[11px] text-ink-soft">
                {spottingEntries.length} spotting day{spottingEntries.length === 1 ? '' : 's'} recorded
                separately — these never trigger a new cycle.
              </p>
            </div>
          )}
        </section>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => openAddFor(today, false)}
            className="btn-secondary flex-1 py-2.5 text-[12px]"
          >
            <Plus size={13} /> Log period
          </button>
          <button
            type="button"
            onClick={() => openAddFor(today, true)}
            className="btn-secondary flex-1 py-2.5 text-[12px]"
          >
            <Droplet size={13} /> Spotting
          </button>
        </div>

        <div className="mt-6">
          <Disclaimer>
            Predictions are averages of the dates you record. Bodies are not schedules — EVORA
            never guarantees a start date.
          </Disclaimer>
        </div>
      </div>

      {/* Day detail */}
      <Sheet
        open={daySheetOpen}
        onClose={() => setDaySheetOpen(false)}
        title={formatLongDate(selected)}
        description={relativeDayLabel(selected, today)}
      >
        <div className="space-y-3 pb-4">
          {selectedPeriod ? (
            <div className="rounded-2xl border border-terracotta/20 bg-terracotta/[0.06] p-3.5">
              <div className="flex items-center gap-2">
                <Droplet size={13} className="text-terracotta-deep" />
                <p className="text-[12px] font-medium text-terracotta-deep">
                  {selectedPeriod.is_spotting ? 'Spotting recorded' : 'Period day'} ·{' '}
                  {FLOW_LABELS[selectedPeriod.flow]}
                </p>
              </div>
              <p className="mt-1 text-[11px] text-terracotta-deep/80">
                {formatShortDate(selectedPeriod.start_date)}
                {selectedPeriod.end_date ? ` – ${formatShortDate(selectedPeriod.end_date)}` : ' · ongoing'}
              </p>
              {selectedPeriod.notes && (
                <p className="mt-2 text-[11.5px] leading-relaxed text-ink-soft">{selectedPeriod.notes}</p>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditing(selectedPeriod)
                  setDaySheetOpen(false)
                  setPeriodOpen(true)
                }}
                className="mt-3 text-[11.5px] font-medium text-botanical underline decoration-botanical/25 underline-offset-4"
              >
                Correct these dates
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-botanical/15 p-3.5">
              <p className="text-[12px] text-ink-soft">No period recorded on this day.</p>
              <button
                type="button"
                onClick={() => {
                  setDaySheetOpen(false)
                  openAddFor(selected)
                }}
                className="mt-2 text-[11.5px] font-medium text-botanical underline decoration-botanical/25 underline-offset-4"
              >
                Record a period here
              </button>
            </div>
          )}

          {selected > today && (
            <p className="rounded-2xl bg-sand-light/30 px-3.5 py-2.5 text-[11px] leading-relaxed text-ink-soft">
              This day is in the future. Predicted period and fertile days appear as soft dashed
              marks, not records.
            </p>
          )}

          <div className="divider" />

          <div>
            <p className="eyebrow mb-2">Check-in</p>
            {selectedLog ? (
              <button
                type="button"
                onClick={() => {
                  setDaySheetOpen(false)
                  setJournalOpen(true)
                }}
                className="w-full rounded-2xl border border-botanical/10 bg-porcelain p-3.5 text-left"
              >
                <p className="text-[12px] font-medium text-ink">
                  {summariseLog(selectedLog)}
                </p>
                {selectedLog.notes && (
                  <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-ink-soft">
                    {selectedLog.notes}
                  </p>
                )}
                <span className="mt-2 inline-block text-[11px] font-medium text-botanical">
                  Edit this entry
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDaySheetOpen(false)
                  setJournalOpen(true)
                }}
                className="w-full rounded-2xl border border-dashed border-botanical/15 p-3.5 text-left text-[12px] text-ink-soft transition hover:border-botanical/30"
              >
                Nothing written for this day. Add a check-in →
              </button>
            )}
          </div>
        </div>
      </Sheet>

      {/* Full history */}
      <Sheet open={historyOpen} onClose={() => setHistoryOpen(false)} title="All periods" description="Tap any entry to correct or remove it.">
        <ul className="space-y-2 pb-4">
          {actualPeriods.map((entry, i) => {
            const next = actualPeriods[i + 1]
            const gap = next ? daysBetween(next.start_date, entry.start_date) : null
            const duration = entry.end_date
              ? daysBetween(entry.start_date, entry.end_date) + 1
              : null
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryOpen(false)
                    setEditing(entry)
                    setPeriodOpen(true)
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-botanical/[0.07] bg-porcelain px-3.5 py-3 text-left"
                >
                  <span>
                    <span className="block text-[12.5px] text-ink">{formatLongDate(entry.start_date)}</span>
                    <span className="block text-[10.5px] text-ink-muted">
                      {duration ?? '?'} day period · {FLOW_LABELS[entry.flow]}
                      {gap ? ` · ${gap} day cycle` : ''}
                    </span>
                  </span>
                  <ChevronRight size={14} className="text-ink-muted" />
                </button>
              </li>
            )
          })}
        </ul>
      </Sheet>

      <PeriodSheet
        open={periodOpen}
        onClose={() => {
          setPeriodOpen(false)
          setEditing(null)
          setSpottingMode(false)
        }}
        entry={editing}
        defaultDate={selected}
        startAsSpotting={spottingMode}
      />
      <JournalSheet
        open={journalOpen}
        onClose={() => setJournalOpen(false)}
        date={selected}
        existing={dailyLogs.find((l) => l.log_date === selected) ?? null}
      />
    </>
  )
}

function MiniStat({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
  return (
    <div className="rounded-xl bg-porcelain/70 px-2.5 py-2">
      <p className="text-[9px] uppercase tracking-[0.1em] text-ink-muted">{label}</p>
      <p className="mt-0.5 font-display text-[1rem] leading-none tabular text-botanical">
        {value}
        {suffix && <span className="ml-1 text-[9px] uppercase tracking-wide text-ink-muted">{suffix}</span>}
      </p>
    </div>
  )
}

function CalendarLegend() {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-botanical/[0.06] pt-3">
      <LegendItem swatch={<span className="h-2.5 w-2.5 rounded-full bg-terracotta" />} label="Period" />
      <LegendItem
        swatch={<span className="h-2.5 w-2.5 rounded-full border border-dashed border-terracotta/70 bg-terracotta/15" />}
        label="Predicted"
      />
      <LegendItem swatch={<span className="h-2.5 w-2.5 rounded-full bg-sage/60" />} label="Fertile est." />
      <LegendItem swatch={<span className="h-2.5 w-2.5 rounded-full bg-botanical" />} label="Today" />
      <LegendItem swatch={<span className="h-2.5 w-2.5 rounded-full bg-sand" />} label="Spotting" />
      <LegendItem
        swatch={<CalendarDays size={10} className="text-sage-deep" />}
        label="Has notes"
      />
    </div>
  )
}

function LegendItem({ swatch, label }: { swatch: React.ReactNode; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      {swatch}
      <span className="text-[10px] text-ink-muted">{label}</span>
    </span>
  )
}
