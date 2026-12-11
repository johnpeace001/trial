import { useMemo } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity, BarChart3, Droplet, Moon, Sparkles } from 'lucide-react'
import { ScreenHeader } from '@/components/ui/SheetHeader'
import { Empty } from '@/components/ui/Empty'
import { SectionTitle, Disclaimer } from '@/components/ui/Misc'
import { useApp } from '@/state/AppContext'
import {
  cycleStats,
  cycleTrend,
  moodSpread,
  numericAverages,
  phaseLoads,
  symptomFrequency,
} from '@shared/insights'
import { PHASES, confidenceCopy, confidenceLabel } from '@shared/cycle'
import { MOODS } from '@shared/journal'
import { SLEEP_LABELS, STRESS_LABELS, lifestyleAverages } from '@shared/lifestyle'
import { formatShortDate } from '@shared/dates'

const CHART = {
  green: '#455B49',
  sage: '#A7B49B',
  sageDeep: '#8C9C80',
  sand: '#CBBDA8',
  terracotta: '#C48E7B',
  grid: 'rgba(69,91,73,0.08)',
  ink: '#5A655C',
}

export function InsightsScreen() {
  const { cycleEntries, dailyLogs, prediction } = useApp()
  const trend = useMemo(() => cycleTrend(cycleEntries), [cycleEntries])
  const stats = useMemo(() => cycleStats(cycleEntries, dailyLogs), [cycleEntries, dailyLogs])
  const symptoms = useMemo(() => symptomFrequency(dailyLogs), [dailyLogs])
  const moods = useMemo(() => moodSpread(dailyLogs), [dailyLogs])
  const averages = useMemo(() => numericAverages(dailyLogs), [dailyLogs])
  const phases = useMemo(() => phaseLoads(dailyLogs, prediction), [dailyLogs, prediction])

  const lengthData = trend.filter((t) => t.length !== null).map((t) => ({
    label: t.label,
    length: t.length as number,
  }))
  const periodData = trend
    .filter((t) => t.periodLength !== null)
    .map((t) => ({ label: t.label, days: t.periodLength as number }))

  const energySeries = useMemo(
    () =>
      [...dailyLogs]
        .sort((a, b) => (a.log_date > b.log_date ? 1 : -1))
        .filter((l) => typeof l.energy === 'number' || typeof l.pain === 'number')
        .slice(-21)
        .map((l) => ({
          label: formatShortDate(l.log_date),
          energy: l.energy ?? null,
          pain: l.pain ?? null,
        })),
    [dailyLogs],
  )

  const hasCycles = stats.periodsTracked > 0
  const hasLogs = dailyLogs.length > 0

  const lifestyle = lifestyleAverages(dailyLogs)

  return (
    <div className="screen screen-pad-bottom">
      <ScreenHeader
        eyebrow="Patterns, not verdicts"
        title="Insights"
        subtitle="What your own records reveal over time."
      />

      {!hasCycles && !hasLogs ? (
        <div className="card mt-2">
          <Empty
            glyph="moon"
            title="Your patterns are waiting"
            body="Log a period and a few daily check-ins, and EVORA will begin to show your rhythm here."
          />
        </div>
      ) : (
        <>
          {/* Overview tiles */}
          <section className="grid animate-card-in grid-cols-3 gap-2.5">
            <Tile
              icon={<Activity size={13} />}
              label="Median cycle"
              value={stats.medianLength ? `${stats.medianLength}` : '—'}
              unit="days"
            />
            <Tile
              icon={<Droplet size={13} />}
              label="Periods"
              value={`${stats.periodsTracked}`}
              unit="logged"
            />
            <Tile
              icon={<BarChart3 size={13} />}
              label="Check-ins"
              value={`${stats.logsWritten}`}
              unit="entries"
            />
          </section>

          {/* Cycle length */}
          <section className="mt-6 animate-card-in [animation-delay:120ms]">
            <SectionTitle
              eyebrow="Cycle length over time"
              title="Your rhythm"
              action={
                <span className="text-[10.5px] uppercase tracking-[0.08em] text-ink-muted">
                  {stats.variability === 'unknown'
                    ? 'learning'
                    : stats.variability === 'steady'
                      ? 'steady'
                      : stats.variability === 'variable'
                        ? 'variable'
                        : 'wide range'}
                </span>
              }
            />
            <div className="card p-4">
              {lengthData.length < 2 ? (
                <p className="py-8 text-center text-[12px] leading-relaxed text-ink-soft">
                  Two recorded periods are needed before a cycle length appears.
                  <br />
                  <span className="text-ink-muted">
                    Currently {stats.periodsTracked} recorded.
                  </span>
                </p>
              ) : (
                <>
                  <div style={{ height: 168 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={lengthData} margin={{ top: 8, right: 8, bottom: 0, left: -22 }}>
                        <CartesianGrid stroke={CHART.grid} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 9.5, fill: CHART.ink }}
                          axisLine={false}
                          tickLine={false}
                          interval="preserveStartEnd"
                        />
                        <YAxis
                          domain={['dataMin - 3', 'dataMax + 3']}
                          tick={{ fontSize: 9.5, fill: CHART.ink }}
                          axisLine={false}
                          tickLine={false}
                          width={40}
                        />
                        <Tooltip content={<ChartTip unit="days" />} />
                        <Line
                          type="monotone"
                          dataKey="length"
                          stroke={CHART.green}
                          strokeWidth={2}
                          dot={{ r: 3.5, fill: '#FFFDFB', stroke: CHART.green, strokeWidth: 2 }}
                          activeDot={{ r: 5 }}
                          name="Cycle length"
                          unit=" days"
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-botanical/[0.06] pt-3 text-center">
                    <SmallStat label="Shortest" value={stats.shortest ? `${stats.shortest}d` : '—'} />
                    <SmallStat label="Average" value={stats.average ? `${stats.average}d` : '—'} />
                    <SmallStat label="Longest" value={stats.longest ? `${stats.longest}d` : '—'} />
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Energy & pain */}
          {energySeries.length >= 2 && (
            <section className="mt-6">
              <SectionTitle eyebrow="Last 21 check-ins" title="Energy & pain" />
              <div className="card p-4">
                <div style={{ height: 160 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={energySeries} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
                      <defs>
                        <linearGradient id="energyFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={CHART.sage} stopOpacity={0.5} />
                          <stop offset="100%" stopColor={CHART.sage} stopOpacity={0.04} />
                        </linearGradient>
                        <linearGradient id="painFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={CHART.terracotta} stopOpacity={0.28} />
                          <stop offset="100%" stopColor={CHART.terracotta} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 9, fill: CHART.ink }}
                        axisLine={false}
                        tickLine={false}
                        interval="preserveStartEnd"
                        minTickGap={26}
                      />
                      <YAxis
                        domain={[0, 5]}
                        ticks={[1, 3, 5]}
                        tick={{ fontSize: 9, fill: CHART.ink }}
                        axisLine={false}
                        tickLine={false}
                        width={36}
                      />
                      <Tooltip content={<ChartTip />} />
                      <Area
                        type="monotone"
                        dataKey="energy"
                        name="Energy"
                        stroke={CHART.sageDeep}
                        strokeWidth={1.8}
                        fill="url(#energyFill)"
                        connectNulls
                      />
                      <Area
                        type="monotone"
                        dataKey="pain"
                        name="Pain"
                        stroke={CHART.terracotta}
                        strokeWidth={1.5}
                        fill="url(#painFill)"
                        connectNulls
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 flex items-center justify-center gap-5">
                  <LegendDot color={CHART.sageDeep} label={`Energy avg ${averages.energy ?? '—'}/5`} />
                  <LegendDot color={CHART.terracotta} label={`Pain avg ${averages.pain ?? '—'}/5`} />
                </div>
              </div>
            </section>
          )}

          {/* Symptoms */}
          {symptoms.length > 0 && (
            <section className="mt-6">
              <SectionTitle eyebrow={`Across ${dailyLogs.length} check-ins`} title="Most frequent symptoms" />
              <div className="card p-4">
                <div style={{ height: Math.max(120, symptoms.slice(0, 6).length * 34) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={symptoms.slice(0, 6)}
                      margin={{ top: 0, right: 12, bottom: 0, left: 4 }}
                      barCategoryGap={10}
                    >
                      <XAxis type="number" hide domain={[0, Math.max(...symptoms.map((s) => s.count))]} />
                      <YAxis
                        type="category"
                        dataKey="label"
                        tick={{ fontSize: 10.5, fill: CHART.ink }}
                        axisLine={false}
                        tickLine={false}
                        width={104}
                      />
                      <Tooltip content={<ChartTip unit="entries" />} cursor={{ fill: 'rgba(69,91,73,0.04)' }} />
                      <Bar dataKey="count" name="Days noticed" radius={[6, 6, 6, 6]} barSize={13}>
                        {symptoms.slice(0, 6).map((_, i) => (
                          <Cell key={i} fill={i === 0 ? CHART.green : i === 1 ? CHART.sageDeep : CHART.sage} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>
          )}

          {/* Mood */}
          {moods.length > 0 && (
            <section className="mt-6">
              <SectionTitle eyebrow="Emotional weather" title="Mood spread" />
              <div className="card p-4">
                <div className="space-y-2.5">
                  {moods
                    .sort((a, b) => b.count - a.count)
                    .map((m) => {
                      const pct = Math.round((m.count / dailyLogs.length) * 100)
                      const glyph = MOODS.find((o) => o.key === m.key)?.glyph
                      return (
                        <div key={m.key} className="flex items-center gap-3">
                          <span className="w-[4.6rem] shrink-0 text-[11.5px] text-ink-soft">
                            <span className="mr-1 text-sage-deep">{glyph}</span>
                            {m.label}
                          </span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-botanical/[0.07]">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-sage to-sage-deep transition-[width] duration-700 ease-gentle"
                              style={{ width: `${Math.max(pct, 4)}%` }}
                            />
                          </div>
                          <span className="w-9 text-right text-[10.5px] tabular text-ink-muted">{pct}%</span>
                        </div>
                      )
                    })}
                </div>
              </div>
            </section>
          )}

          {/* Period length */}
          {periodData.length >= 2 && (
            <section className="mt-6">
              <SectionTitle eyebrow="Flow duration" title="Period length" />
              <div className="card p-4">
                <div style={{ height: 132 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={periodData} margin={{ top: 4, right: 8, bottom: 0, left: -26 }}>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 9.5, fill: CHART.ink }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 9.5, fill: CHART.ink }}
                        axisLine={false}
                        tickLine={false}
                        width={34}
                        allowDecimals={false}
                      />
                      <Tooltip content={<ChartTip unit="days" />} cursor={{ fill: 'rgba(196,142,123,0.06)' }} />
                      <Bar dataKey="days" name="Bleeding days" fill={CHART.sand} radius={[7, 7, 0, 0]} barSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>
          )}

          {/* Daily life */}
          {lifestyle.days > 0 && (
            <section className="mt-6 animate-card-in">
              <SectionTitle
                eyebrow={`Averaged over ${lifestyle.days} ${lifestyle.days === 1 ? 'day' : 'days'}`}
                title="Daily life"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <LifeStat
                  icon={<Droplet size={12} />}
                  label="Water"
                  value={lifestyle.water != null ? `${lifestyle.water}` : '—'}
                  unit="glasses/day"
                  fill={lifestyle.water != null ? Math.min(1, lifestyle.water / 8) : 0}
                />
                <LifeStat
                  icon={<Moon size={12} />}
                  label="Sleep"
                  value={lifestyle.sleep != null ? `${lifestyle.sleep}` : '—'}
                  unit={
                    lifestyle.topSleepQuality
                      ? `${SLEEP_LABELS[lifestyle.topSleepQuality.quality].toLowerCase()}`
                      : 'hours/night'
                  }
                  fill={lifestyle.sleep != null ? Math.min(1, lifestyle.sleep / 9) : 0}
                />
                <LifeStat
                  icon={<Activity size={12} />}
                  label="Movement"
                  value={lifestyle.movement != null ? `${lifestyle.movement}` : '—'}
                  unit="min/day"
                  fill={lifestyle.movement != null ? Math.min(1, lifestyle.movement / 60) : 0}
                />
                <LifeStat
                  icon={<Sparkles size={12} />}
                  label="Stress"
                  value={lifestyle.stress != null ? `${lifestyle.stress}` : '—'}
                  unit={lifestyle.stress != null ? STRESS_LABELS[Math.round(lifestyle.stress) - 1] : '/5'}
                  fill={lifestyle.stress != null ? lifestyle.stress / 5 : 0}
                  invert
                />
              </div>

              {lifestyle.supplements.length > 0 && (
                <div className="card mt-2.5 p-4">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                    Most taken
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {lifestyle.supplements.map((s) => (
                      <span
                        key={s.name}
                        className="rounded-full bg-sage-mist/70 px-2.5 py-1 text-[11px] text-botanical"
                      >
                        {s.name} · {s.count}×
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {lifestyle.weight.latest != null && (
                <div className="card mt-2.5 flex items-center justify-between p-4">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.12em] text-ink-muted">Latest weight</p>
                    <p className="mt-1 font-display text-[1.3rem] leading-none tabular text-botanical">
                      {lifestyle.weight.latest} <span className="text-[11px] text-ink-muted">kg</span>
                    </p>
                  </div>
                  {lifestyle.weight.change != null && (
                    <span className="text-[11px] text-ink-muted">
                      {lifestyle.weight.change > 0 ? '+' : ''}
                      {lifestyle.weight.change} kg since first entry
                    </span>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Phase load */}
          {phases.length > 1 && (
            <section className="mt-6">
              <SectionTitle eyebrow="Where symptoms cluster" title="By phase" />
              <div className="grid grid-cols-2 gap-2.5">
                {phases.map((p) => (
                  <div key={p.phase} className="rounded-2xl border border-botanical/[0.07] bg-porcelain p-3.5">
                    <p className="text-[10px] uppercase tracking-[0.1em] text-ink-muted">{p.phase}</p>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="font-display text-[1.35rem] leading-none tabular text-botanical">
                        {p.energy}
                      </span>
                      <span className="text-[10px] text-ink-muted">/5 energy</span>
                    </div>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-botanical/[0.07]">
                      <div
                        className="h-full rounded-full bg-terracotta/70"
                        style={{ width: `${(p.pain / 5) * 100}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[10px] text-ink-muted">{p.pain}/5 pain · {p.entries} entries</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Prediction trust */}
          <section className="mt-6">
            <SectionTitle eyebrow="How much to rely on this" title="Estimates, not certainty" />
            <div className="rounded-3xl border border-botanical/[0.08] bg-gradient-to-br from-sage-veil to-porcelain p-4">
              <div className="flex items-center gap-2">
                <Sparkles size={14} className="text-sage-deep" />
                <p className="text-[12.5px] font-medium text-botanical">{confidenceLabel(prediction.confidence)}</p>
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-soft">{confidenceCopy(prediction)}</p>
              <div className="mt-3 flex items-center gap-2 rounded-2xl bg-porcelain/70 px-3 py-2.5">
                <Moon size={13} className="shrink-0 text-sage-deep" />
                <p className="text-[11px] leading-relaxed text-ink-soft">
                  Currently estimated in your{' '}
                  <span className="text-botanical">{PHASES[prediction.currentPhase].label.toLowerCase()}</span>.
                </p>
              </div>
            </div>
          </section>

          <div className="mt-6">
            <Disclaimer>
              Insights describe correlations in your own entries. They are not medical findings, and
              no feature here diagnoses a condition. Speak with a clinician about anything that
              concerns you.
            </Disclaimer>
          </div>
        </>
      )}
    </div>
  )
}

function Tile({
  icon,
  label,
  value,
  unit,
}: {
  icon: React.ReactNode
  label: string
  value: string
  unit: string
}) {
  return (
    <div className="rounded-2xl border border-botanical/[0.07] bg-porcelain p-3">
      <span className="flex items-center gap-1 text-sage-deep">{icon}</span>
      <p className="mt-1.5 font-display text-[1.4rem] leading-none tabular text-botanical">{value}</p>
      <p className="mt-0.5 text-[9px] uppercase tracking-[0.08em] text-ink-muted">{unit}</p>
      <p className="mt-1 text-[10px] text-ink-soft">{label}</p>
    </div>
  )
}

function SmallStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="font-display text-[1.05rem] leading-none tabular text-botanical">{value}</p>
      <p className="mt-0.5 text-[9px] uppercase tracking-[0.08em] text-ink-muted">{label}</p>
    </div>
  )
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      <span className="text-[10px] text-ink-muted">{label}</span>
    </span>
  )
}

interface TipPayload {
  name?: string
  value?: number | string
  color?: string
  dataKey?: string
}

function ChartTip({
  active,
  payload,
  label,
  unit,
}: {
  active?: boolean
  payload?: TipPayload[]
  label?: string
  unit?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-botanical/10 bg-porcelain/97 px-3 py-2 shadow-lift backdrop-blur">
      {label && <p className="mb-1 text-[10px] uppercase tracking-[0.08em] text-ink-muted">{label}</p>}
      {payload
        .filter((p) => p.value !== null && p.value !== undefined)
        .map((p, i) => (
          <p key={i} className="flex items-center gap-1.5 text-[11px] text-ink">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color ?? CHART.green }} />
            <span className="text-ink-soft">{p.name}</span>
            <span className="ml-auto font-medium tabular">
              {p.value}
              {unit ? ` ${unit}` : ''}
            </span>
          </p>
        ))}
    </div>
  )
}

/** Compact lifestyle figure with a soft progress bar underneath. */
function LifeStat({
  icon,
  label,
  value,
  unit,
  fill,
  invert = false,
}: {
  icon: React.ReactNode
  label: string
  value: string
  unit: string
  fill: number
  invert?: boolean
}) {
  return (
    <div className="rounded-2xl border border-botanical/[0.07] bg-porcelain p-3.5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.1em] text-ink-muted">
        <span className="text-botanical/70">{icon}</span>
        {label}
      </div>
      <p className="mt-1.5 font-display text-[1.35rem] leading-none tabular text-botanical">{value}</p>
      <p className="mt-1 text-[10px] text-ink-muted">{unit}</p>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-botanical/[0.07]">
        <div
          className={`h-full rounded-full transition-[width] duration-700 ease-gentle ${
            invert ? 'bg-terracotta/60' : 'bg-botanical/50'
          }`}
          style={{ width: `${Math.round(fill * 100)}%` }}
        />
      </div>
    </div>
  )
}
