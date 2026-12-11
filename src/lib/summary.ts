import type { CyclePrediction, DailyLog, CycleEntry, Profile } from '@shared/types'
import { CRAMP_LABELS, ENERGY_LABELS, FLOW_LABELS, PAIN_LABELS, SYMPTOMS, moodOption } from '@shared/journal'
import { SLEEP_LABELS, STRESS_LABELS } from '@shared/lifestyle'
import { formatLongDate, formatShortDate } from '@shared/dates'

/**
 * A printable summary for a doctor's appointment.
 *
 * Choice of technology: the app already bundles a service worker and has no
 * server-side rendering, so pulling in a PDF library would add ~300 KB to a
 * bundle that currently sits near 1.5 MB. Opening a styled, print-ready window
 * and calling print() produces the same artefact — the user picks "Save as PDF"
 * in the system dialog — works offline, and adds nothing to the precache.
 *
 * Privacy: the summary is generated entirely in the browser. Nothing is
 * uploaded, and the print window is closed as soon as the user is done.
 */

export interface SummaryInput {
  profile: Profile | null
  prediction: CyclePrediction
  logs: DailyLog[]
  cycles: CycleEntry[]
  today: string
}

interface Stats {
  cyclesRecorded: number
  avgCycle: number | null
  spread: number | null
  avgPeriod: number | null
  avgEnergy: number | null
  avgPain: number | null
  topSymptoms: { label: string; count: number }[]
  topMoods: { label: string; count: number }[]
  avgSleep: number | null
  avgStress: number | null
  cycleLengths: { start: string; length: number | null }[]
}

const mean = (values: number[]): number | null =>
  values.length
    ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
    : null

function buildStats(logs: DailyLog[], prediction: CyclePrediction, cycles: CycleEntry[]): Stats {
  const energies = logs.map((l) => l.energy).filter((v): v is number => typeof v === 'number')
  const pains = logs.map((l) => l.pain).filter((v): v is number => typeof v === 'number')
  const sleeps = logs.map((l) => l.sleep_hours).filter((v): v is number => v != null && v > 0)
  const stresses = logs.map((l) => l.stress).filter((v): v is number => typeof v === 'number')

  const symptomCounts = new Map<string, number>()
  logs.forEach((log) => {
    const keys = new Set(log.symptoms ?? [])
    if (log.headache) keys.add('headache')
    if (log.bloating) keys.add('bloating')
    if (log.acne) keys.add('acne')
    if (log.breast_tenderness) keys.add('breastTenderness')
    keys.forEach((key) => {
      const label = SYMPTOMS.find((s) => s.key === key)?.label ?? key
      symptomCounts.set(label, (symptomCounts.get(label) ?? 0) + 1)
    })
  })

  const moodCounts = new Map<string, number>()
  logs.forEach((log) => {
    const mood = moodOption(log.mood)
    if (mood) moodCounts.set(mood.label, (moodCounts.get(mood.label) ?? 0) + 1)
  })

  const sorted = [...prediction.history].sort()
  const cycleLengths = sorted.map((start, i) => {
    const next = sorted[i + 1]
    if (!next) return { start, length: null }
    return {
      start,
      length: Math.round(
        (new Date(`${next}T00:00:00`).getTime() - new Date(`${start}T00:00:00`).getTime()) /
          86_400_000,
      ),
    }
  })

  const periodLengths = cycles
    .filter((c) => c.end_date && !c.is_spotting)
    .map((c) =>
      Math.round(
        (new Date(`${c.end_date}T00:00:00`).getTime() - new Date(`${c.start_date}T00:00:00`).getTime()) /
          86_400_000,
      ) + 1,
    )
    .filter((n) => n > 0 && n < 15)

  return {
    cyclesRecorded: cycles.filter((c) => !c.is_spotting).length,
    avgCycle: prediction.medianCycleLength ?? prediction.averageCycleLength,
    spread: prediction.intervalSpreadDays,
    avgPeriod: mean(periodLengths),
    avgEnergy: mean(energies),
    avgPain: mean(pains),
    topSymptoms: [...symptomCounts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    topMoods: [...moodCounts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4),
    avgSleep: mean(sleeps),
    avgStress: mean(stresses),
    cycleLengths: cycleLengths.slice(-8),
  }
}

const esc = (value: string): string =>
  value.replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return map[ch]
  })

const range = (log: DailyLog): string => {
  const bits: string[] = []
  const mood = moodOption(log.mood)
  if (mood) bits.push(mood.label)
  if (typeof log.energy === 'number') bits.push(`Energy ${ENERGY_LABELS[log.energy - 1] ?? log.energy}`)
  if (typeof log.pain === 'number') bits.push(`Pain ${PAIN_LABELS[log.pain] ?? log.pain}`)
  if (typeof log.cramps === 'number') bits.push(`Cramps ${CRAMP_LABELS[log.cramps] ?? log.cramps}`)
  if (log.flow && log.flow !== 'none') bits.push(FLOW_LABELS[log.flow])
  if (log.sleep_hours != null) {
    bits.push(
      `${log.sleep_hours}h sleep${log.sleep_quality ? ` (${SLEEP_LABELS[log.sleep_quality].toLowerCase()})` : ''}`,
    )
  }
  if (log.stress != null) bits.push(`Stress ${STRESS_LABELS[log.stress - 1]}`)
  if (log.symptoms?.length) {
    bits.push(log.symptoms.map((s) => SYMPTOMS.find((o) => o.key === s)?.label ?? s).join(', '))
  }
  return bits.join(' · ') || '—'
}

function buildHtml(input: SummaryInput, stats: Stats): string {
  const { profile, prediction, logs, today } = input
  const name = profile?.preferred_name || 'Patient'
  const recent = [...logs].sort((a, b) => b.log_date.localeCompare(a.log_date)).slice(0, 14)

  const row = (label: string, value: string) =>
    `<tr><th>${esc(label)}</th><td>${esc(value)}</td></tr>`

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>EVORA summary — ${esc(name)}</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0; color: #2f3a32;
    font: 11px/1.55 ui-sans-serif, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  h1 { font: 600 22px/1.2 Georgia, "Times New Roman", serif; margin: 0 0 2px; color: #455B49; }
  h2 {
    font: 600 11px/1.3 ui-sans-serif, Arial, sans-serif; letter-spacing: .12em; text-transform: uppercase;
    color: #455B49; margin: 22px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #E8EBDD;
  }
  .sub { color: #7b857c; font-size: 10px; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px;
          border-bottom: 2px solid #455B49; padding-bottom: 10px; }
  .brand { text-align: right; font-size: 9px; color: #7b857c; letter-spacing: .18em; text-transform: uppercase; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 10px; }
  .stat { border: 1px solid #E8EBDD; border-radius: 8px; padding: 8px 10px; background: #FBFAF5; }
  .stat b { display: block; font: 600 17px/1.1 Georgia, serif; color: #455B49; }
  .stat span { font-size: 8.5px; letter-spacing: .08em; text-transform: uppercase; color: #7b857c; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 4px 6px; vertical-align: top; }
  tr:nth-child(even) td, tr:nth-child(even) th { background: #FBFAF5; }
  th { font-weight: 500; color: #7b857c; width: 34%; }
  .logtable th { color: #7b857c; font-size: 9px; text-transform: uppercase; letter-spacing: .06em; width: auto; }
  .logtable td { font-size: 9.5px; }
  .pill { display: inline-block; border: 1px solid #E8EBDD; border-radius: 999px;
          padding: 1px 7px; margin: 0 4px 4px 0; font-size: 9.5px; background: #F4F6EE; }
  .note { margin-top: 18px; padding: 9px 11px; border-left: 2px solid #C48E7B;
          background: #FDF6F2; font-size: 9px; color: #7a5a4d; }
  .foot { margin-top: 14px; font-size: 8.5px; color: #9aa29b; }
  @media print { .noprint { display: none !important; } }
  .noprint { position: fixed; right: 16px; bottom: 16px; }
  .noprint button {
    font: 500 11px/1 ui-sans-serif, Arial, sans-serif; padding: 9px 14px; border-radius: 999px;
    border: 0; background: #455B49; color: #F8F5EC; cursor: pointer;
  }
</style>
</head>
<body>
  <div class="head">
    <div>
      <h1>Cycle summary</h1>
      <p class="sub">${esc(name)} · prepared ${esc(formatLongDate(today))}</p>
    </div>
    <div class="brand">EVORA · self-reported</div>
  </div>

  <div class="grid">
    <div class="stat"><b>${prediction.effectiveCycleLength ?? '—'}</b><span>days / cycle</span></div>
    <div class="stat"><b>${stats.avgPeriod ?? '—'}</b><span>days bleeding</span></div>
    <div class="stat"><b>${stats.cyclesRecorded}</b><span>periods recorded</span></div>
    <div class="stat"><b>${logs.length}</b><span>daily check-ins</span></div>
  </div>

  <h2>Prediction</h2>
  <table>
    ${row('Last period began', prediction.lastPeriodStart ? formatLongDate(prediction.lastPeriodStart) : 'Not recorded')}
    ${row('Estimated next period', prediction.nextPeriodStart ? formatLongDate(prediction.nextPeriodStart) : 'Not available')}
    ${row('Estimated ovulation', prediction.ovulationDate ? formatLongDate(prediction.ovulationDate) : 'Not available')}
    ${row('Fertile window (estimated)', prediction.fertileWindowStart && prediction.fertileWindowEnd ? `${formatShortDate(prediction.fertileWindowStart)} – ${formatShortDate(prediction.fertileWindowEnd)}` : 'Not available')}
    ${row('Cycle length used', prediction.effectiveCycleLength ? `${prediction.effectiveCycleLength} days (${prediction.cycleLengthSource === 'history' ? 'observed median' : 'self-reported'})` : 'Not available')}
    ${row('Regularity', prediction.isIrregular ? `Irregular — ${stats.spread ?? '?'} day spread between starts` : prediction.insufficientHistory ? 'Not enough history yet' : 'Regular')}
    ${row('Confidence in estimate', prediction.confidence)}
  </table>

  <h2>Averages across ${logs.length} check-ins</h2>
  <table>
    ${row('Energy', stats.avgEnergy ? `${stats.avgEnergy} / 5` : 'No data')}
    ${row('Pain', stats.avgPain ? `${stats.avgPain} / 5` : 'No data')}
    ${row('Sleep', stats.avgSleep ? `${stats.avgSleep} hours` : 'No data')}
    ${row('Stress', stats.avgStress ? `${stats.avgStress} / 5` : 'No data')}
  </table>

  ${
    stats.topSymptoms.length
      ? `<h2>Most reported symptoms</h2>
  <div>${stats.topSymptoms.map((s) => `<span class="pill">${esc(s.label)} · ${s.count}×</span>`).join('')}</div>`
      : ''
  }

  ${
    stats.topMoods.length
      ? `<h2>Mood pattern</h2>
  <div>${stats.topMoods.map((m) => `<span class="pill">${esc(m.label)} · ${m.count}×</span>`).join('')}</div>`
      : ''
  }

  <h2>Cycle history</h2>
  <table>
    ${stats.cycleLengths.length ? stats.cycleLengths.map((c) => row(formatLongDate(c.start), c.length ? `${c.length} days` : 'current cycle')).join('') : '<tr><td>Not enough recorded periods yet.</td></tr>'}
  </table>

  <h2>Recent check-ins</h2>
  <table class="logtable">
    <thead><tr><th>Date</th><th>Observations</th></tr></thead>
    <tbody>
      ${recent.map((log) => `<tr><td>${esc(formatShortDate(log.log_date))}</td><td>${esc(range(log))}</td></tr>`).join('')}
    </tbody>
  </table>

  <div class="note">
    Self-reported observations from a wellness journal. Predicted dates are estimates,
    not clinical measurements, and nothing here is a diagnosis or medical advice.
  </div>

  <p class="foot">Generated by EVORA on ${esc(formatLongDate(today))}. Data never left the device that produced this summary.</p>

  <div class="noprint"><button onclick="window.print()">Save as PDF</button></div>
</body>
</html>`
}

/**
 * Open the summary in a print-ready window.
 * Returns false when the popup was blocked, so the caller can offer a fallback.
 */
export function openSummary(input: SummaryInput): boolean {
  const stats = buildStats(input.logs, input.prediction, input.cycles)
  const html = buildHtml(input, stats)

  const win = window.open('', '_blank', 'width=880,height=1000')
  if (!win) return false

  win.document.write(html)
  win.document.close()
  // Give layout a beat before asking the browser to print.
  win.setTimeout(() => {
    win.focus()
  }, 80)
  return true
}

export { buildStats, buildHtml }
