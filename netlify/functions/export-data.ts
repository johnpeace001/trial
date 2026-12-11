/**
 * A complete, machine-readable export of the caller's own health data —
 * part of keeping her in control of sensitive records.
 * GET /api/export-data  (Authorization: Bearer <supabase access token>)
 */
import type { Handler, HandlerEvent } from '@netlify/functions'
import { corsHeaders, fail, json } from './_lib/http'
import { isConfigured, requireUser, serviceClient } from './_lib/supabase'
import { TABLES } from './_lib/reminders'

export const handler: Handler = async (event: HandlerEvent) => {
  const headers = corsHeaders(event.headers.origin ?? null)
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' }
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') {
    return fail(405, 'Method not allowed')
  }
  if (!isConfigured()) return fail(503, 'Export is not configured on this deployment.')

  const { user, error } = await requireUser(event.headers.authorization ?? null)
  if (!user) return fail(401, error ?? 'Unauthorized')

  const client = serviceClient()
  const [profile, cycles, logs, prefs, subscriptions, notifications] = await Promise.all([
    client.from(TABLES.profiles).select('*').eq('id', user.id).maybeSingle(),
    client.from(TABLES.cycles).select('*').eq('user_id', user.id).order('start_date', { ascending: false }),
    client.from('daily_logs').select('*').eq('user_id', user.id).order('log_date', { ascending: false }),
    client.from(TABLES.prefs).select('*').eq('user_id', user.id).maybeSingle(),
    client
      .from(TABLES.subs)
      .select('id, device_label, is_active, created_at, last_success_at')
      .eq('user_id', user.id),
    client
      .from(TABLES.scheduled)
      .select('kind, target_date, send_at, status, sent_at, title, body')
      .eq('user_id', user.id)
      .order('send_at', { ascending: false })
      .limit(200),
  ])

  const payload = {
    application: 'EVORA',
    exportedAt: new Date().toISOString(),
    note: 'Personal wellness record. Predictions inside this export are estimates, never medical advice.',
    profile: profile.data ?? null,
    cycle_entries: cycles.data ?? [],
    daily_logs: logs.data ?? [],
    notification_preferences: prefs.data ?? null,
    devices: subscriptions.data ?? [],
    notifications: notifications.data ?? [],
  }

  return {
    statusCode: 200,
    headers: {
      ...headers,
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="evora-export-${new Date().toISOString().slice(0, 10)}.json"`,
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(payload, null, 2),
  }
}
