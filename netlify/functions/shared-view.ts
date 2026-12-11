/**
 * Public read-only companion view.
 *
 * GET /api/shared-view?token=<token>
 *
 * Security notes, because this endpoint is unauthenticated by design:
 *  • The token is the only credential. It is 128 bits of CSPRNG output, so it
 *    cannot be guessed or enumerated.
 *  • The response is *built* from an allow-list; we never return a row directly.
 *    Notes, weight, severity scores, journal text and account details have no
 *    code path that could include them.
 *  • Revoked and expired links return 404, not 403 — a stranger probing tokens
 *    learns nothing about whether a token ever existed.
 *  • No caching, no cookies, and `X-Robots-Tag: noindex` so the page can never be
 *    indexed by a search engine.
 *  • Rate limiting is left to the platform; the token space makes brute force
 *    pointless, and `last_viewed_at` gives her an audit trail.
 */
import type { Handler, HandlerEvent } from '@netlify/functions'
import { corsHeaders, json } from './_lib/http'
import { isConfigured, serviceClient } from './_lib/supabase'

/** Mirrors shared/share.ts — kept duplicated so the function has no app imports. */
interface Permissions {
  cycleDay?: boolean
  phase?: boolean
  nextPeriod?: boolean
  moodTrend?: boolean
  energyTrend?: boolean
  symptoms?: boolean
  notes?: boolean
}

const SYMPTOM_LABELS: Record<string, string> = {
  cramps: 'Cramps',
  headache: 'Headache',
  bloating: 'Bloating',
  acne: 'Skin changes',
  breastTenderness: 'Breast tenderness',
  fatigue: 'Fatigue',
  backache: 'Backache',
  nausea: 'Nausea',
}

const MOOD_LABELS: Record<string, string> = {
  radiant: 'Radiant',
  calm: 'Calm',
  tender: 'Tender',
  low: 'Low',
  irritable: 'Irritable',
  anxious: 'Anxious',
}

const PHASE_LABELS: Record<string, string> = {
  menstrual: 'Menstrual',
  follicular: 'Follicular',
  ovulation: 'Ovulation',
  luteal: 'Luteal',
  unknown: 'Uncertain',
}

const PHASE_HINTS: Record<string, string> = {
  menstrual: 'Rest is reasonable this week. Warmth, water, and lower expectations.',
  follicular: 'Energy usually returns. A good window for things that need momentum.',
  ovulation: 'Often the steadiest, most social part of the cycle.',
  luteal: 'Patience may run thinner. Gentleness goes a long way.',
  unknown: 'Not enough history to place the phase confidently yet.',
}

const DAY_MS = 86_400_000
const iso = (d: Date) => d.toISOString().slice(0, 10)

export const handler: Handler = async (event: HandlerEvent) => {
  const headers = {
    ...corsHeaders(event.headers.origin ?? null),
    'Cache-Control': 'no-store, max-age=0',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
  }

  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' }
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) }
  }
  if (!isConfigured()) {
    return {
      statusCode: 503,
      headers,
      body: JSON.stringify({ error: 'Sharing is not configured on this deployment.' }),
    }
  }

  const token = (event.queryStringParameters?.token ?? '').trim()
  // Shape check before touching the database: wrong length, no lookup.
  if (!/^[a-z2-9]{16,64}$/.test(token)) {
    return { statusCode: 404, headers, body: JSON.stringify({ error: 'Not found' }) }
  }

  const client = serviceClient()

  const { data: link } = await client
    .from('share_links')
    .select('id, user_id, recipient_label, permissions, expires_at, revoked_at')
    .eq('token', token)
    .maybeSingle()

  if (!link) {
    return { statusCode: 404, headers, body: JSON.stringify({ error: 'Not found' }) }
  }
  if (link.revoked_at) {
    return { statusCode: 404, headers, body: JSON.stringify({ error: 'Not found' }) }
  }
  if (link.expires_at && new Date(link.expires_at).getTime() <= Date.now()) {
    return { statusCode: 404, headers, body: JSON.stringify({ error: 'Not found' }) }
  }

  const permissions = (link.permissions ?? {}) as Permissions

  const [{ data: profile }, { data: cycles }, { data: logs }] = await Promise.all([
    client
      .from('profiles')
      .select('preferred_name, typical_cycle_length, typical_period_length, regularity')
      .eq('id', link.user_id)
      .maybeSingle(),
    client
      .from('cycle_entries')
      .select('start_date, end_date, is_spotting')
      .eq('user_id', link.user_id)
      .order('start_date', { ascending: false })
      .limit(13),
    // Only the columns the allow-list can emit. Notes and weight are not
    // selected, so they cannot be leaked by a later mistake.
    client
      .from('daily_logs')
      .select('log_date, mood, energy, symptoms, headache, bloating, acne, breast_tenderness')
      .eq('user_id', link.user_id)
      .gte('log_date', iso(new Date(Date.now() - 21 * DAY_MS)))
      .order('log_date', { ascending: false }),
  ])

  // ── Derive the same prediction the app shows, without importing app code.
  const starts = (cycles ?? [])
    .filter((c) => !c.is_spotting && c.start_date)
    .map((c) => c.start_date as string)
    .sort()
    .reverse()

  const intervals: number[] = []
  for (let i = 0; i < starts.length - 1; i += 1) {
    const days = Math.round(
      (new Date(`${starts[i]}T00:00:00Z`).getTime() - new Date(`${starts[i + 1]}T00:00:00Z`).getTime()) /
        DAY_MS,
    )
    if (days >= 15 && days <= 90) intervals.push(days)
  }
  intervals.sort((a, b) => a - b)
  const median = intervals.length
    ? intervals[Math.floor(intervals.length / 2)]
    : null

  const cycleLength = median ?? profile?.typical_cycle_length ?? null
  const lastStart = starts[0] ?? null
  const today = iso(new Date())
  const currentCycleDay = lastStart
    ? Math.floor(
        (new Date(`${today}T00:00:00Z`).getTime() - new Date(`${lastStart}T00:00:00Z`).getTime()) /
          DAY_MS,
      ) + 1
    : null
  const nextPeriodStart =
    lastStart && cycleLength
      ? iso(new Date(new Date(`${lastStart}T00:00:00Z`).getTime() + cycleLength * DAY_MS))
      : null
  const daysUntilNextPeriod = nextPeriodStart
    ? Math.max(
        0,
        Math.round(
          (new Date(`${nextPeriodStart}T00:00:00Z`).getTime() -
            new Date(`${today}T00:00:00Z`).getTime()) /
            DAY_MS,
        ),
      )
    : null

  const phase =
    currentCycleDay && cycleLength
      ? currentCycleDay <= (profile?.typical_period_length ?? 5)
        ? 'menstrual'
        : currentCycleDay >= cycleLength - 15 && currentCycleDay <= cycleLength - 13
          ? 'ovulation'
          : currentCycleDay < cycleLength - 15
            ? 'follicular'
            : 'luteal'
      : 'unknown'

  const week = (logs ?? []).filter(
    (l) => typeof l.log_date === 'string' && l.log_date >= iso(new Date(Date.now() - 7 * DAY_MS)),
  )

  let moodTrend: string | null = null
  if (permissions.moodTrend) {
    const counts = new Map<string, number>()
    week.forEach((l) => {
      if (l.mood) counts.set(l.mood as string, (counts.get(l.mood as string) ?? 0) + 1)
    })
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
    moodTrend = top ? MOOD_LABELS[top[0]] ?? null : null
  }

  let energyTrend: number | null = null
  if (permissions.energyTrend) {
    const values = week
      .map((l) => l.energy)
      .filter((v): v is number => typeof v === 'number')
    energyTrend = values.length
      ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
      : null
  }

  let symptoms: string[] = []
  if (permissions.symptoms) {
    const counts = new Map<string, number>()
    ;(logs ?? []).forEach((l) => {
      const keys = new Set<string>([...(l.symptoms ?? [])] as string[])
      if (l.headache) keys.add('headache')
      if (l.bloating) keys.add('bloating')
      if (l.acne) keys.add('acne')
      if (l.breast_tenderness) keys.add('breastTenderness')
      keys.forEach((k) => counts.set(k, (counts.get(k) ?? 0) + 1))
    })
    symptoms = [...counts.entries()]
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([key]) => SYMPTOM_LABELS[key] ?? key)
  }

  const payload = {
    recipientLabel: link.recipient_label,
    ownerName: (profile?.preferred_name ?? 'She').split(' ')[0].slice(0, 24),
    cycleDay: permissions.cycleDay ? currentCycleDay : null,
    phaseLabel: permissions.phase ? PHASE_LABELS[phase] ?? null : null,
    phaseBlurb: permissions.phase ? PHASE_HINTS[phase] ?? null : null,
    nextPeriodStart: permissions.nextPeriod ? nextPeriodStart : null,
    daysUntilNextPeriod: permissions.nextPeriod ? daysUntilNextPeriod : null,
    confidence: permissions.nextPeriod
      ? intervals.length >= 4
        ? 'good'
        : intervals.length >= 2
          ? 'fair'
          : 'low'
      : null,
    moodTrend,
    energyTrend,
    symptoms,
    sharedAt: new Date().toISOString(),
    expiresAt: link.expires_at,
  }

  // Audit trail: she can see the link was opened, without knowing who by.
  await client
    .from('share_links')
    .update({ last_viewed_at: new Date().toISOString() })
    .eq('id', link.id)

  return { statusCode: 200, headers, body: JSON.stringify(payload) }
}
