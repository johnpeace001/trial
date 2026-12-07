/**
 * Sends a real test web push to every active subscription on the caller's
 * account, and writes a history row. Token-authenticated via Supabase JWT.
 */
import type { Handler, HandlerEvent } from '@netlify/functions'
import { corsHeaders, fail, json } from './_lib/http'
import { isConfigured, requireUser, serviceClient } from './_lib/supabase'
import { TABLES } from './_lib/reminders'
import { isPushConfigured, sendPush } from './_lib/push'

export const handler: Handler = async (event: HandlerEvent) => {
  const headers = corsHeaders(event.headers.origin ?? null)
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' }
  if (event.httpMethod !== 'POST') return fail(405, 'Method not allowed')

  if (!isConfigured()) {
    return fail(503, 'Notification service is not configured on this deployment.', 'not_configured')
  }
  if (!isPushConfigured()) {
    return fail(
      503,
      'VAPID keys are missing. Add VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT in Netlify.',
      'missing_vapid',
    )
  }

  const { user, error } = await requireUser(event.headers.authorization ?? null)
  if (!user) return fail(401, error ?? 'Unauthorized')

  const client = serviceClient()

  try {
    const { data: subs } = await client
      .from(TABLES.subs)
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', user.id)
      .eq('is_active', true)

    if (!subs?.length) {
      return fail(
        400,
        'No active device is registered for notifications yet. Enable notifications first.',
        'no_subscription',
      )
    }

    const { data: prefs } = await client
      .from(TABLES.prefs)
      .select('privacy_level')
      .eq('user_id', user.id)
      .maybeSingle()

    const detailed = prefs?.privacy_level === 'detailed'
    const title = 'EVORA · test notification'
    const body = detailed
      ? 'Your real reminders will look like this: a gentle note before your estimated period date.'
      : 'This is how your gentle reminders will appear. You are in control — turn them off any time.'

    let delivered = 0
    const expired: string[] = []

    for (const sub of subs) {
      const outcome = await sendPush(
        { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
        { title, body, url: '/profile?section=notifications', tag: 'evora-test', kind: 'test' },
      )
      if (outcome.ok) {
        delivered += 1
        await client
          .from(TABLES.subs)
          .update({ last_success_at: new Date().toISOString(), failure_count: 0 })
          .eq('id', sub.id)
      } else if (outcome.expired) {
        expired.push(sub.endpoint)
        await client.from(TABLES.subs).update({ is_active: false }).eq('id', sub.id)
      }
    }

    await client.from(TABLES.scheduled).insert({
      user_id: user.id,
      kind: 'test',
      target_date: null,
      send_at: new Date().toISOString(),
      status: delivered > 0 ? 'sent' : 'failed',
      dedupe_key: `test:${user.id}:${Date.now()}`,
      title,
      body,
      sent_at: delivered > 0 ? new Date().toISOString() : null,
      error: delivered > 0 ? null : 'All subscriptions rejected the message',
      attempts: 1,
    })

    if (delivered === 0) {
      return fail(502, 'The test could not be delivered. Try re-enabling notifications.', 'delivery_failed')
    }

    return json(200, { ok: true, delivered, expired: expired.length })
  } catch (error_) {
    console.error('[EVORA] send-test-notification failed', error_)
    return json(500, {
      error: error_ instanceof Error ? error_.message : 'Could not send the test notification',
    })
  }
}
