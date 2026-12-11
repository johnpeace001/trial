import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BellRing,
  BookOpen,
  ChevronRight,
  Droplet,
  Flower2,
  Moon,
  Plus,
  Sparkles,
  Sun,
  TrendingUp,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { CycleRing } from '@/components/app/CycleRing'
import { PeriodSheet } from '@/components/app/PeriodSheet'
import { JournalSheet } from '@/components/app/JournalSheet'
import { SectionTitle, Disclaimer, Pill } from '@/components/ui/Misc'
import { useApp } from '@/state/AppContext'
import { PHASES, confidenceLabel } from '@shared/cycle'
import {
  dateInZone,
  formatLongDate,
  formatShortDate,
  relativeDayLabel,
  zoneOffsetLabel,
} from '@shared/dates'
import { dailyWellnessMessage } from '@shared/wellness'
import { summariseLog, SYMPTOMS, moodOption } from '@shared/journal'
import { greeting } from '@/lib/greeting'
import { usePushNotifications } from '@/hooks/usePushNotifications'
import { useCountUp } from '@/hooks/useCountUp'

export function HomeScreen() {
  const { profile, prediction, dailyLogs, today, avatarUrl, user, notifications, preferences } =
    useApp()
  const navigate = useNavigate()
  const push = usePushNotifications()

  const [periodOpen, setPeriodOpen] = useState(false)
  const [journalOpen, setJournalOpen] = useState(false)

  const name = profile?.preferred_name?.trim() || 'there'
  const todayLog = useMemo(() => dailyLogs.find((l) => l.log_date === today) ?? null, [dailyLogs, today])
  const recentLogs = useMemo(() => dailyLogs.filter((l) => l.log_date !== today).slice(0, 3), [dailyLogs, today])
  const wellness = dailyWellnessMessage(`${today}-${name}`)
  const phase = PHASES[prediction.currentPhase]
  const nextReminder = notifications.find((n) => n.status === 'scheduled')

  const countdown = prediction.daysUntilNextPeriod
  const animatedCycleDay = useCountUp(prediction.currentCycleDay)
  const animatedCountdown = useCountUp(countdown)
  const cyclePct =
    prediction.currentCycleDay && prediction.effectiveCycleLength
      ? Math.min(100, Math.round((prediction.currentCycleDay / prediction.effectiveCycleLength) * 100))
      : null
  const animatedPct = useCountUp(cyclePct)

  return (
    <>
      <div className="screen screen-pad-bottom">
        {/* Greeting */}
        <header className="flex items-start justify-between gap-3 pb-6">
          <div className="min-w-0">
            <p className="eyebrow mb-1.5">{greeting(new Date())}</p>
            <h1 className="font-display text-[2rem] leading-[1.1] text-botanical">
              {name.charAt(0).toUpperCase() + name.slice(1)}
            </h1>
            <p className="mt-1 text-[12px] text-ink-muted">{formatLongDate(today)}</p>
          </div>
          <Link to="/profile" aria-label="Your profile" className="shrink-0 transition active:scale-95">
            <Avatar src={avatarUrl} name={name} size={50} ownerId={user?.id} />
          </Link>
        </header>

        {/* Cycle hero */}
        <section className="relative animate-card-in overflow-hidden rounded-[2rem] border border-botanical/[0.08] bg-gradient-to-b from-sage-veil to-porcelain p-5 shadow-soft [animation-delay:60ms]">
          <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-sage-mist/80 blur-2xl" />

          <div className="relative flex items-center justify-between">
            <div>
              <p className="eyebrow">Cycle day</p>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="font-display text-[2.6rem] leading-none tabular text-botanical">
                  {prediction.currentCycleDay ? animatedCycleDay : '—'}
                </span>
                {prediction.effectiveCycleLength && (
                  <span className="text-[12px] text-ink-muted">of {prediction.effectiveCycleLength}</span>
                )}
              </div>
            </div>
            <div className="text-right">
              <Pill tone={prediction.isOverdue ? 'terracotta' : 'sage'}>
                {prediction.isOverdue ? `${prediction.overdueDays}d late` : phase.short}
              </Pill>
              <p className="mt-1.5 text-[10.5px] text-ink-muted">
                {cyclePct !== null ? `${animatedPct}% through` : 'Rhythm pending'}
              </p>
            </div>
          </div>

          <div className="relative mt-3 flex justify-center">
            <CycleRing prediction={prediction} size={214} stroke={9}>
              <p className="text-[10px] uppercase tracking-[0.16em] text-ink-muted">
                {countdown !== null
                  ? countdown >= 0
                    ? 'Next period in'
                    : 'Estimated start'
                  : prediction.isOverdue
                    ? 'Estimated start passed'
                    : 'Add a period to begin'}
              </p>
              {countdown !== null && countdown > 0 ? (
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-display text-[2.5rem] leading-none tabular text-botanical">
                    {animatedCountdown}
                  </span>
                  <span className="text-[12px] text-ink-soft">days</span>
                </div>
              ) : countdown === 0 ? (
                <p className="mt-1 font-display text-[1.5rem] text-terracotta-deep">today</p>
              ) : (
                <p className="mt-1 max-w-[8.5rem] text-[11px] leading-snug text-ink-soft">
                  {prediction.nextPeriodStart
                    ? formatShortDate(prediction.nextPeriodStart)
                    : 'Log your last period'}
                </p>
              )}
              <p className="mt-1 text-[10.5px] text-ink-muted">
                {prediction.nextPeriodStart
                  ? `est. ${formatShortDate(prediction.nextPeriodStart)}`
                  : 'estimate appears here'}
              </p>
            </CycleRing>
          </div>

          <p className="relative mt-2 text-center text-[12px] leading-relaxed text-ink-soft">
            {phase.blurb}
          </p>

          <div className="relative mt-4 flex items-center justify-between rounded-2xl bg-porcelain/70 px-3.5 py-2.5">
            <span className="flex items-center gap-1.5 text-[11px] text-ink-soft">
              <Sparkles size={12} className="text-sage-deep" />
              {confidenceLabel(prediction.confidence)}
            </span>
            <Link
              to="/cycle"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-botanical"
            >
              View cycle <ChevronRight size={12} />
            </Link>
          </div>
        </section>

        {/* Quick actions */}
        <section className="mt-4 grid animate-card-in grid-cols-2 gap-3 [animation-delay:140ms]">
          <button
            type="button"
            onClick={() => setPeriodOpen(true)}
            className="group flex flex-col items-start gap-2.5 rounded-3xl border border-terracotta/25 bg-terracotta/[0.07] p-4 text-left transition active:scale-[0.98]"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-terracotta text-porcelain">
              <Droplet size={15} strokeWidth={1.9} />
            </span>
            <span>
              <span className="block text-[12.5px] font-medium text-terracotta-deep">
                {todayLog?.flow && todayLog.flow !== 'none' ? 'Update period' : 'Log a period'}
              </span>
              <span className="mt-0.5 block text-[10.5px] leading-snug text-terracotta-deep/70">
                First day, last day, flow
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setJournalOpen(true)}
            className="group flex flex-col items-start gap-2.5 rounded-3xl border border-botanical/12 bg-sage-mist/70 p-4 text-left transition active:scale-[0.98]"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-botanical text-cream">
              <BookOpen size={15} strokeWidth={1.9} />
            </span>
            <span>
              <span className="block text-[12.5px] font-medium text-botanical">
                {todayLog ? 'Edit today’s check-in' : 'Daily check-in'}
              </span>
              <span className="mt-0.5 block text-[10.5px] leading-snug text-botanical/65">
                {todayLog ? summariseLog(todayLog) : 'Mood, energy, symptoms'}
              </span>
            </span>
          </button>
        </section>

        {/* Reminder status */}
        <section className="mt-4 animate-card-in [animation-delay:220ms]">
          <div className="flex items-center gap-3 rounded-3xl border border-botanical/[0.08] bg-porcelain p-4 shadow-soft">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sage-mist text-botanical">
              {push.subscribed ? <BellRing size={15} strokeWidth={1.8} /> : <Moon size={15} strokeWidth={1.8} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-medium text-ink">
                {preferences?.reminders_enabled
                  ? push.subscribed
                    ? 'Reminders are on'
                    : 'Reminders configured'
                  : 'Reminders are off'}
              </p>
              <p className="mt-0.5 truncate text-[10.5px] text-ink-muted">
                {nextReminder?.send_at
                  ? `Next: ${formatShortDate(
                      dateInZone(new Date(nextReminder.send_at), profile?.timezone ?? 'UTC'),
                    )} at ${preferences?.reminder_hour ?? 9}:00 · ${zoneOffsetLabel(profile?.timezone ?? 'UTC')}`
                  : preferences?.reminders_enabled
                    ? 'A gentle nudge 24h before your estimate'
                    : 'Turn them on any time in Profile'}
              </p>
            </div>
            <Link
              to="/profile?section=notifications"
              className="shrink-0 text-[11px] font-medium text-botanical"
            >
              {push.subscribed ? 'Manage' : 'Set up'}
            </Link>
          </div>
        </section>

        {/* Wellness message */}
        <section className="relative mt-4 animate-card-in overflow-hidden rounded-3xl bg-botanical p-5 text-cream [animation-delay:300ms]">
          <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-sage/25 blur-2xl" />
          <Flower2 size={16} className="relative text-sage/90" />
          <p className="relative mt-3 font-display text-[1.2rem] italic leading-snug text-cream/95">
            “{wellness}”
          </p>
          <p className="relative mt-3 text-[10px] uppercase tracking-[0.16em] text-cream/40">
            A note for today
          </p>
        </section>

        {/* Key dates */}
        <section className="mt-6 animate-card-in [animation-delay:380ms]">
          <SectionTitle
            eyebrow="Estimate, not certainty"
            title="Looking ahead"
            action={
              <Link to="/cycle" className="text-[11px] font-medium text-botanical">
                Calendar
              </Link>
            }
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-botanical/[0.07] bg-porcelain p-3.5">
              <div className="flex items-center gap-1.5 text-terracotta-deep">
                <Droplet size={12} />
                <p className="text-[10px] font-medium uppercase tracking-[0.1em]">Next period</p>
              </div>
              <p className="mt-1.5 font-display text-[1.05rem] text-botanical">
                {prediction.nextPeriodStart ? relativeDayLabel(prediction.nextPeriodStart, today) : 'Not yet known'}
              </p>
              <p className="mt-0.5 text-[10.5px] text-ink-muted">
                {prediction.nextPeriodStart ? formatShortDate(prediction.nextPeriodStart) : 'Log a period'}
              </p>
            </div>
            <div className="rounded-2xl border border-botanical/[0.07] bg-porcelain p-3.5">
              <div className="flex items-center gap-1.5 text-sage-deep">
                <Sun size={12} />
                <p className="text-[10px] font-medium uppercase tracking-[0.1em]">Est. ovulation</p>
              </div>
              <p className="mt-1.5 font-display text-[1.05rem] text-botanical">
                {prediction.ovulationDate ? relativeDayLabel(prediction.ovulationDate, today) : 'Not yet known'}
              </p>
              <p className="mt-0.5 text-[10.5px] text-ink-muted">
                {prediction.ovulationDate ? formatShortDate(prediction.ovulationDate) : 'Needs a cycle'}
              </p>
            </div>
          </div>
        </section>

        {/* Recent journal */}
        <section className="mt-6 animate-card-in [animation-delay:460ms]">
          <SectionTitle
            eyebrow="Your own words"
            title="Recent check-ins"
            action={
              <Link to="/journal" className="text-[11px] font-medium text-botanical">
                All entries
              </Link>
            }
          />
          {recentLogs.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-botanical/15 p-5 text-center">
              <p className="text-[12.5px] leading-relaxed text-ink-soft">
                Your journal is a blank page. A single line is enough to begin.
              </p>
              <button
                type="button"
                onClick={() => setJournalOpen(true)}
                className="btn-secondary mt-3 py-2.5 text-[12px]"
              >
                <Plus size={13} /> Write today
              </button>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {recentLogs.map((log) => {
                const mood = moodOption(log.mood)
                const symptomLabels = (log.symptoms ?? [])
                  .map((s) => SYMPTOMS.find((o) => o.key === s)?.label)
                  .filter(Boolean)
                  .slice(0, 2)
                return (
                  <li key={log.id}>
                    <Link
                      to="/journal"
                      className="flex gap-3 rounded-2xl border border-botanical/[0.07] bg-porcelain p-3.5 transition hover:border-botanical/15"
                    >
                      <div className="grid w-11 shrink-0 place-items-center rounded-xl bg-sage-mist/70 py-1">
                        <span className="text-[9px] uppercase tracking-[0.08em] text-botanical/60">
                          {formatShortDate(log.log_date).split(' ')[0]}
                        </span>
                        <span className="font-display text-[1.05rem] leading-none tabular text-botanical">
                          {Number(log.log_date.slice(8, 10))}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {mood && <span className="text-[13px] text-sage-deep">{mood.glyph}</span>}
                          <p className="truncate text-[12px] font-medium text-ink">
                            {mood ? mood.label : 'A quiet day'}
                            {log.energy ? ` · energy ${log.energy}/5` : ''}
                          </p>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-ink-soft">
                          {log.notes?.trim() || summariseLog(log)}
                        </p>
                        {symptomLabels.length > 0 && (
                          <div className="mt-1.5 flex gap-1.5">
                            {symptomLabels.map((label) => (
                              <span
                                key={label}
                                className="rounded-full bg-sand-light/40 px-2 py-0.5 text-[9.5px] text-ink-soft"
                              >
                                {label}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Insight teaser */}
        <section className="mt-6">
          <Link
            to="/insights"
            className="flex items-center gap-3 rounded-3xl border border-botanical/[0.08] bg-porcelain p-4 shadow-soft transition active:scale-[0.99]"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sand-light/50 text-botanical">
              <TrendingUp size={16} strokeWidth={1.8} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-medium text-ink">Your patterns so far</p>
              <p className="mt-0.5 text-[10.5px] text-ink-muted">
                {prediction.intervalsObserved > 0
                  ? `${prediction.intervalsObserved} cycles observed · median ${prediction.medianCycleLength} days`
                  : 'Log two periods to reveal your first pattern'}
              </p>
            </div>
            <ArrowRight size={15} className="shrink-0 text-ink-muted" />
          </Link>
        </section>

        <div className="mt-6">
          <Disclaimer>
            EVORA offers estimates based on the dates you record. It is not a medical device, does
            not diagnose anything, and should never be used as contraception.
          </Disclaimer>
        </div>
      </div>

      <PeriodSheet open={periodOpen} onClose={() => setPeriodOpen(false)} />
      <JournalSheet
        open={journalOpen}
        onClose={() => setJournalOpen(false)}
        date={today}
        existing={todayLog}
      />
    </>
  )
}
