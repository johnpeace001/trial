import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  Droplet,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { ScreenHeader } from '@/components/ui/SheetHeader'
import { JournalSheet } from '@/components/app/JournalSheet'
import { Empty } from '@/components/ui/Empty'
import { SectionTitle, Disclaimer } from '@/components/ui/Misc'
import { useApp } from '@/state/AppContext'
import {
  CRAMP_LABELS,
  ENERGY_LABELS,
  FLOW_LABELS,
  PAIN_LABELS,
  SYMPTOMS,
  moodOption,
  summariseLog,
} from '@shared/journal'
import {
  DIGESTION_OPTIONS,
  LIBIDO_OPTIONS,
  SLEEP_LABELS,
  STRESS_LABELS,
  summariseLifestyle,
} from '@shared/lifestyle'
import {
  addDays,
  addMonths,
  formatLongDate,
  formatMonthYear,
  formatShortDate,
  relativeDayLabel,
  startOfMonth,
} from '@shared/dates'
import type { DailyLog } from '@shared/types'

export function JournalScreen() {
  const { dailyLogs, today, prediction, deleteDailyLog } = useApp()
  const params = useSearchParams()[0]
  const [month, setMonth] = useState(() => startOfMonth(today))
  const [open, setOpen] = useState(params.get('new') === '1')
  const [editing, setEditing] = useState<DailyLog | null>(null)
  const [target, setTarget] = useState(today)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)

  const logsByDate = useMemo(() => {
    const map = new Map<string, DailyLog>()
    dailyLogs.forEach((l) => map.set(l.log_date, l))
    return map
  }, [dailyLogs])

  const monthLogs = useMemo(
    () => dailyLogs.filter((l) => l.log_date.slice(0, 7) === month.slice(0, 7)),
    [dailyLogs, month],
  )

  const visibleLogs = monthLogs.length ? monthLogs : dailyLogs.slice(0, 8)
  const todayLog = logsByDate.get(today) ?? null

  const openNew = (date: string) => {
    setTarget(date)
    setEditing(logsByDate.get(date) ?? null)
    setOpen(true)
  }

  return (
    <>
      <div className="screen screen-pad-bottom">
        <ScreenHeader
          eyebrow="Daily journal"
          title="How are you today?"
          subtitle="Small observations, honestly kept. Everything here is editable."
        />

        {/* Today's invitation */}
        <button
          type="button"
          onClick={() => openNew(today)}
          className="relative w-full overflow-hidden rounded-[1.75rem] border border-botanical/[0.09] bg-gradient-to-br from-botanical to-botanical-900 p-5 text-left text-cream shadow-soft transition active:scale-[0.995]"
        >
          <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-sage/25 blur-2xl" />
          <div className="relative flex items-start justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-cream/50">
                {formatLongDate(today)}
              </p>
              <p className="mt-1.5 font-display text-[1.5rem] leading-tight">
                {todayLog ? 'Adjust today’s note' : 'A quiet check-in'}
              </p>
              <p className="mt-1 max-w-[15rem] text-[11.5px] leading-relaxed text-cream/60">
                {todayLog
                  ? summariseLog(todayLog)
                  : 'Mood, energy, cramps, flow — or simply a sentence about how the day felt.'}
              </p>
            </div>
            <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-cream/15">
              {todayLog ? <Pencil size={15} /> : <Plus size={17} />}
            </span>
          </div>
        </button>

        {/* Month strip */}
        <div className="mt-6 flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMonth((m) => addMonths(m, -1))}
              className="grid h-8 w-8 place-items-center rounded-full text-botanical transition hover:bg-sage-mist"
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <p className="min-w-[7.5rem] text-center font-display text-[1.05rem] text-botanical">
              {formatMonthYear(month)}
            </p>
            <button
              type="button"
              onClick={() => setMonth((m) => addMonths(m, 1))}
              className="grid h-8 w-8 place-items-center rounded-full text-botanical transition hover:bg-sage-mist"
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <p className="text-[10.5px] uppercase tracking-[0.1em] text-ink-muted">
            {monthLogs.length} {monthLogs.length === 1 ? 'entry' : 'entries'}
          </p>
        </div>

        {/* Day strip */}
        <div className="no-scrollbar -mx-5 mt-2 flex gap-1.5 overflow-x-auto px-5 pb-1">
          {Array.from({ length: 21 }).map((_, i) => {
            const iso = addDays(today, i - 14)
            const log = logsByDate.get(iso)
            const isToday = iso === today
            return (
              <button
                key={iso}
                type="button"
                onClick={() => openNew(iso)}
                className={`flex w-11 shrink-0 flex-col items-center gap-1 rounded-2xl border py-2 transition ${
                  isToday
                    ? 'border-botanical bg-botanical text-cream'
                    : log
                      ? 'border-sage/40 bg-sage-mist/70 text-botanical'
                      : 'border-botanical/[0.08] bg-porcelain text-ink-muted'
                }`}
                aria-label={`${formatLongDate(iso)}${log ? ', entry saved' : ''}`}
              >
                <span className="text-[8.5px] uppercase tracking-[0.06em] opacity-70">
                  {formatShortDate(iso).split(' ')[0]}
                </span>
                <span className="font-display text-[14px] leading-none tabular">
                  {Number(iso.slice(8, 10))}
                </span>
                <span
                  className={`h-1 w-1 rounded-full ${
                    log ? (isToday ? 'bg-cream' : 'bg-botanical/60') : 'bg-transparent'
                  }`}
                />
              </button>
            )
          })}
        </div>

        {/* Entries */}
        <section className="mt-5">
          <SectionTitle eyebrow={monthLogs.length ? 'This month' : 'Recent'} title="Entries" />

          {dailyLogs.length === 0 ? (
            <div className="card">
              <Empty
                glyph="pen"
                title="Nothing written yet"
                body="Your journal can be as brief as one word. Start with today."
                action={
                  <button type="button" onClick={() => openNew(today)} className="btn-primary py-2.5 text-[12.5px]">
                    <Plus size={14} /> Write my first entry
                  </button>
                }
              />
            </div>
          ) : (
            <ul className="space-y-2.5">
              {visibleLogs.map((log, index) => {
                const isOpen = expanded === log.id
                const lifestyleLine = summariseLifestyle(log)
                const mood = moodOption(log.mood)
                const symptomList = (log.symptoms ?? [])
                  .map((s) => SYMPTOMS.find((o) => o.key === s))
                  .filter(Boolean)
                return (
                  <li
                    key={log.id}
                    className="animate-card-in overflow-hidden rounded-3xl border border-botanical/[0.07] bg-porcelain shadow-[0_1px_2px_rgba(69,91,73,0.03)]"
                    style={{ animationDelay: `${Math.min(index, 6) * 70}ms` }}
                  >
                    <button
                      type="button"
                      onClick={() => setExpanded(isOpen ? null : log.id)}
                      className="flex w-full items-start gap-3 p-4 text-left"
                      aria-expanded={isOpen}
                    >
                      <span className="grid w-12 shrink-0 place-items-center rounded-2xl bg-sage-mist/70 py-1.5">
                        <span className="text-[8.5px] uppercase tracking-[0.08em] text-botanical/60">
                          {formatShortDate(log.log_date).split(' ')[0]}
                        </span>
                        <span className="font-display text-[1.15rem] leading-none tabular text-botanical">
                          {Number(log.log_date.slice(8, 10))}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          {mood && <span className="text-[14px] text-sage-deep">{mood.glyph}</span>}
                          <span className="text-[12.5px] font-medium text-ink">
                            {mood?.label ?? 'Quiet day'}
                          </span>
                          {log.flow && log.flow !== 'none' && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-terracotta/10 px-1.5 py-0.5 text-[9px] text-terracotta-deep">
                              <Droplet size={8} /> {FLOW_LABELS[log.flow]}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-ink-muted">
                          {relativeDayLabel(log.log_date, today)} · {summariseLog(log)}
                        </span>
                        {lifestyleLine && (
                          <span className="mt-0.5 block text-[10.5px] text-botanical/70">{lifestyleLine}</span>
                        )}
                        <span
                          className={`mt-1 block text-[11.5px] leading-relaxed text-ink-soft ${
                            isOpen ? '' : 'line-clamp-2'
                          }`}
                        >
                          {log.notes?.trim() || 'No note written.'}
                        </span>
                      </span>
                    </button>

                    {isOpen && (
                      <div className="border-t border-botanical/[0.06] px-4 pb-4 pt-3">
                        <div className="grid grid-cols-2 gap-2">
                          <Detail label="Energy" value={log.energy ? `${log.energy}/5 · ${ENERGY_LABELS[log.energy - 1]}` : '—'} />
                          <Detail label="Pain" value={typeof log.pain === 'number' ? `${log.pain}/5 · ${PAIN_LABELS[log.pain]}` : '—'} />
                          <Detail label="Cramps" value={typeof log.cramps === 'number' ? CRAMP_LABELS[log.cramps] : '—'} />
                          <Detail label="Flow" value={FLOW_LABELS[(log.flow ?? 'none') as keyof typeof FLOW_LABELS]} />
                          {log.sleep_hours != null && (
                            <Detail
                              label="Sleep"
                              value={`${log.sleep_hours}h${log.sleep_quality ? ` · ${SLEEP_LABELS[log.sleep_quality]}` : ''}`}
                            />
                          )}
                          {log.water_glasses != null && (
                            <Detail label="Water" value={`${log.water_glasses} glasses`} />
                          )}
                          {log.stress != null && (
                            <Detail label="Stress" value={`${log.stress}/5 · ${STRESS_LABELS[log.stress - 1]}`} />
                          )}
                          {log.movement_minutes != null && (
                            <Detail label="Movement" value={`${log.movement_minutes} minutes`} />
                          )}
                          {log.digestion && (
                            <Detail
                              label="Digestion"
                              value={DIGESTION_OPTIONS.find((d) => d.key === log.digestion)?.label ?? '—'}
                            />
                          )}
                          {log.libido && (
                            <Detail
                              label="Libido"
                              value={LIBIDO_OPTIONS.find((d) => d.key === log.libido)?.label ?? '—'}
                            />
                          )}
                          {log.weight_kg != null && <Detail label="Weight" value={`${log.weight_kg} kg`} />}
                        </div>
                        {(log.supplements ?? []).length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {(log.supplements ?? []).map((name) => (
                              <span
                                key={name}
                                className="rounded-full bg-sage-mist/70 px-2 py-0.5 text-[10px] text-botanical"
                              >
                                {name}
                              </span>
                            ))}
                          </div>
                        )}
                        {symptomList.length > 0 && (
                          <div className="mt-3">
                            <p className="eyebrow mb-1.5">Symptoms</p>
                            <div className="flex flex-wrap gap-1.5">
                              {symptomList.map((s) => (
                                <span
                                  key={s!.key}
                                  className="rounded-full bg-sand-light/40 px-2 py-0.5 text-[10px] text-ink-soft"
                                >
                                  {s!.label}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="mt-4 flex gap-2">
                          <button
                            type="button"
                            onClick={() => openNew(log.log_date)}
                            className="btn-secondary flex-1 py-2.5 text-[12px]"
                          >
                            <Pencil size={13} /> Edit entry
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(log.id)}
                            className="btn-ghost px-3 py-2.5 text-[12px] text-ink-muted hover:text-terracotta-deep"
                            aria-label="Remove entry"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        {pendingDelete === log.id && (
                          <div className="mt-2.5 rounded-2xl border border-terracotta/25 bg-terracotta/[0.06] p-3">
                            <p className="text-[11.5px] leading-relaxed text-terracotta-deep">
                              Remove {formatLongDate(log.log_date)} permanently?
                            </p>
                            <div className="mt-2.5 flex gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteDailyLog(log.id)
                                  setPendingDelete(null)
                                  setExpanded(null)
                                }}
                                className="btn-terracotta flex-1 py-2 text-[11.5px]"
                              >
                                Remove
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDelete(null)}
                                className="btn-ghost flex-1 py-2 text-[11.5px]"
                              >
                                Keep
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Phase note */}
        {prediction.currentPhase !== 'unknown' && (
          <div className="mt-5 flex items-start gap-2.5 rounded-3xl bg-sage-mist/60 p-4">
            <Sparkles size={14} className="mt-0.5 shrink-0 text-botanical/70" />
            <p className="text-[11.5px] leading-relaxed text-botanical/80">
              You are estimated to be in your{' '}
              <span className="font-medium">{prediction.currentPhase}</span> phase. Patterns often
              shift with phase — what you notice today may become useful context later.
            </p>
          </div>
        )}

        <div className="mt-5">
          <Disclaimer>
            This journal is a personal record, not a clinical tool. Share it with a doctor if you
            wish, but EVORA does not interpret symptoms or offer diagnoses.
          </Disclaimer>
        </div>
      </div>

      <JournalSheet
        open={open}
        onClose={() => {
          setOpen(false)
          setEditing(null)
        }}
        date={target}
        existing={editing}
      />
    </>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-sage-mist/40 px-2.5 py-1.5">
      <p className="text-[9px] uppercase tracking-[0.08em] text-ink-muted">{label}</p>
      <p className="mt-0.5 text-[11px] text-ink">{value}</p>
    </div>
  )
}
