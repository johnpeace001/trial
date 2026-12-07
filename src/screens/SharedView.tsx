import { useEffect, useState } from 'react'
import { Link2, Lock, RefreshCw } from 'lucide-react'
import { api } from '@/lib/http'
import { isBackendConfigured } from '@/lib/env'
import { createBackend } from '@/lib/backend'
import { useApp } from '@/state/AppContext'
import { PHASES, predictCycle } from '@shared/cycle'
import { shareState, symptomLabel, moodLabel, type SharedView } from '@shared/share'
import { formatLongDate, formatShortDate, todayISO } from '@shared/dates'
import { Disclaimer } from '@/components/ui/Misc'

/**
 * What a companion sees at /s/:token.
 *
 * This screen is public: it never assumes a session and it renders nothing that
 * is not in the payload. On a device-only install the token is resolved against
 * local storage; on a connected deployment it goes through the server function,
 * which is the only party that can read the link row.
 */
export function SharedViewScreen({ token }: { token: string }) {
  const [view, setView] = useState<SharedView | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading')
  const [reason, setReason] = useState<string | null>(null)

  useEffect(() => {
    let alive = true

    const load = async () => {
      setState('loading')
      try {
        if (isBackendConfigured) {
          const payload = await api<SharedView>(`/api/shared-view?token=${encodeURIComponent(token)}`)
          if (!alive) return
          setView(payload)
          setState('ready')
          return
        }

        // Device-only install: resolve locally. The same permission rules apply.
        const backend = createBackend()
        const session = await backend.getSession()
        const owner = session.user ?? null
        if (!owner) {
          if (!alive) return
          setState('missing')
          return
        }
        const links = await backend.listShareLinks(owner.id)
        const link = links.find((l) => l.token === token)
        if (!link || shareState(link) !== 'active') {
          if (!alive) return
          setState('missing')
          return
        }
        const [profile, cycles, logs] = await Promise.all([
          backend.getProfile(owner.id),
          backend.listCycleEntries(owner.id),
          backend.listDailyLogs(owner.id),
        ])
        const prediction = predictCycle({
          entries: cycles,
          typicalCycleLength: profile?.typical_cycle_length ?? null,
          typicalPeriodLength: profile?.typical_period_length ?? null,
          today: todayISO(),
        })
        const today = todayISO()
        const week = logs.filter(
          (l) => l.log_date >= new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10),
        )
        const moodCounts = new Map<string, number>()
        week.forEach((l) => l.mood && moodCounts.set(l.mood, (moodCounts.get(l.mood) ?? 0) + 1))
        const topMood = [...moodCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
        const energies = week.map((l) => l.energy).filter((v): v is number => typeof v === 'number')
        const symptomCounts = new Map<string, number>()
        logs.forEach((l) => (l.symptoms ?? []).forEach((s) => symptomCounts.set(s, (symptomCounts.get(s) ?? 0) + 1)))

        if (!alive) return
        setView({
          recipientLabel: link.recipient_label,
          ownerName: (profile?.preferred_name ?? 'She').split(' ')[0],
          cycleDay: link.permissions.cycleDay ? prediction.currentCycleDay : null,
          phaseLabel: link.permissions.phase ? PHASES[prediction.currentPhase].short : null,
          phaseBlurb: link.permissions.phase ? PHASES[prediction.currentPhase].hint : null,
          nextPeriodStart: link.permissions.nextPeriod ? prediction.nextPeriodStart : null,
          daysUntilNextPeriod: link.permissions.nextPeriod ? prediction.daysUntilNextPeriod : null,
          confidence: link.permissions.nextPeriod ? prediction.confidence : null,
          moodTrend: link.permissions.moodTrend ? moodLabel(topMood) : null,
          energyTrend: link.permissions.energyTrend
            ? energies.length
              ? Math.round((energies.reduce((a, b) => a + b, 0) / energies.length) * 10) / 10
              : null
            : null,
          symptoms: link.permissions.symptoms
            ? [...symptomCounts.entries()]
                .filter(([, count]) => count >= 2)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 4)
                .map(([key]) => symptomLabel(key))
            : [],
          sharedAt: new Date(today).toISOString(),
          expiresAt: link.expires_at,
        })
        setState('ready')
      } catch (err) {
        if (!alive) return
        setReason(err instanceof Error ? err.message : null)
        setState('error')
      }
    }

    void load()
    return () => {
      alive = false
    }
  }, [token])

  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] bg-cream px-5 pb-16 pt-[calc(var(--safe-top)+2.5rem)]">
      <div className="animate-fade-in">
        <p className="text-[10px] uppercase tracking-[0.22em] text-ink-muted">EVORA · shared view</p>
      </div>

      {state === 'loading' && (
        <div className="mt-10 space-y-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-3xl bg-botanical/[0.05]"
              style={{ animationDelay: `${i * 120}ms` }}
            />
          ))}
        </div>
      )}

      {state === 'missing' && (
        <div className="animate-rise mt-16 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-botanical/[0.06]">
            <Link2 size={20} className="text-botanical/50" />
          </div>
          <h1 className="mt-4 font-display text-[1.5rem] leading-tight text-ink">
            This link isn't active
          </h1>
          <p className="mx-auto mt-2 max-w-[19rem] text-[12.5px] leading-relaxed text-ink-soft">
            It may have expired, or the person who shared it may have withdrawn access. Ask them for
            a new link if you still need it.
          </p>
        </div>
      )}

      {state === 'error' && (
        <div className="animate-rise mt-16 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-terracotta/[0.1]">
            <RefreshCw size={19} className="text-terracotta-deep" />
          </div>
          <h1 className="mt-4 font-display text-[1.4rem] leading-tight text-ink">
            Couldn't load this view
          </h1>
          <p className="mx-auto mt-2 max-w-[19rem] text-[12.5px] leading-relaxed text-ink-soft">
            {reason ?? 'Check your connection and try again.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-ghost mt-5 px-5 py-2.5 text-[12.5px]"
          >
            Try again
          </button>
        </div>
      )}

      {state === 'ready' && view && (
        <div className="mt-6 space-y-4">
          <header className="animate-rise">
            <h1 className="font-display text-[1.9rem] leading-[1.15] text-botanical">
              {view.ownerName}'s cycle
            </h1>
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">
              Shared with {view.recipientLabel}. A summary, not a journal — she chose exactly what
              appears here.
            </p>
          </header>

          {(view.cycleDay != null || view.phaseLabel) && (
            <section className="animate-card-in rounded-[1.75rem] bg-botanical p-5 text-cream [animation-delay:80ms]">
              <div className="flex items-end justify-between">
                {view.cycleDay != null && (
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-cream/60">Cycle day</p>
                    <p className="mt-1 font-display text-[2.6rem] leading-none tabular">
                      {view.cycleDay}
                    </p>
                  </div>
                )}
                {view.phaseLabel && (
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-cream/60">Phase</p>
                    <p className="mt-1 font-display text-[1.35rem] leading-none">{view.phaseLabel}</p>
                  </div>
                )}
              </div>
              {view.phaseBlurb && (
                <p className="mt-3 border-t border-cream/15 pt-3 text-[11.5px] leading-relaxed text-cream/75">
                  {view.phaseBlurb}
                </p>
              )}
            </section>
          )}

          {view.nextPeriodStart && (
            <section className="card animate-card-in p-4 [animation-delay:160ms]">
              <p className="text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                Predicted next period
              </p>
              <p className="mt-1.5 font-display text-[1.25rem] leading-tight text-botanical">
                {formatLongDate(view.nextPeriodStart)}
              </p>
              {view.daysUntilNextPeriod != null && (
                <p className="mt-1 text-[11.5px] text-ink-soft">
                  {view.daysUntilNextPeriod === 0
                    ? 'Expected today'
                    : `In about ${view.daysUntilNextPeriod} ${view.daysUntilNextPeriod === 1 ? 'day' : 'days'}`}
                  {view.confidence ? ` · ${view.confidence} confidence` : ''}
                </p>
              )}
              <p className="mt-2 text-[10.5px] leading-relaxed text-ink-muted">
                An estimate from her recorded cycles. Bodies vary — treat this as a hint, not a date.
              </p>
            </section>
          )}

          {(view.moodTrend || view.energyTrend != null || view.symptoms.length > 0) && (
            <section className="card animate-card-in p-4 [animation-delay:240ms]">
              <p className="text-[10px] uppercase tracking-[0.14em] text-ink-muted">This week</p>
              <div className="mt-2.5 space-y-2.5">
                {view.moodTrend && (
                  <Row label="Mood" value={view.moodTrend} />
                )}
                {view.energyTrend != null && (
                  <Row label="Energy" value={`${view.energyTrend} / 5`} />
                )}
                {view.symptoms.length > 0 && (
                  <div>
                    <p className="text-[11px] text-ink-muted">Recurring</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {view.symptoms.map((s) => (
                        <span
                          key={s}
                          className="rounded-full bg-sage-mist/70 px-2.5 py-1 text-[11px] text-botanical"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          <section className="animate-card-in rounded-2xl border border-botanical/[0.08] bg-porcelain/70 p-4 [animation-delay:320ms]">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-botanical">
              <Lock size={11} /> Read-only by design
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink-soft">
              You can't edit anything here, and there is nothing to sign in to. Notes, weight,
              symptom severity and full journal entries were never shared.
              {view.expiresAt ? ` This access ends ${formatShortDate(view.expiresAt.slice(0, 10))}.` : ''}
            </p>
          </section>

          <Disclaimer>
            EVORA is a wellness journal, not a medical device. Cycle dates are estimates derived
            from self-reported data, never a diagnosis or a method of contraception.
          </Disclaimer>
        </div>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <span className="text-[11px] text-ink-muted">{label}</span>
      <span className="text-[12.5px] text-ink">{value}</span>
    </div>
  )
}
