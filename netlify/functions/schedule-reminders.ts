/**
 * Recalculate this authenticated user's reminders on demand.
 * Called whenever she logs/corrects a period, changes reminder preferences, or
 * opens the app. Keeps the scheduled table authoritative without waiting for
 * the next cron sweep.
 */
import type { Handler, HandlerEvent } from '@netlify/functions'
import { corsHeaders, fail, json, parseBody } from './_lib/http'
import { isConfigured, requireUser, serviceClient } from './_lib/supabase'
import { TABLES, loadUserContext, persistPlan, planReminder } from './_lib/reminders'

export const handler: Handler = async (event: HandlerEvent) => {
  const headers = corsHeaders(event.headers.origin ?? null)
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' }
  if (event.httpMethod !== 'POST') return fail(405, 'Method not allowed')

  if (!isConfigured()) {
    return fail(503, 'Reminder service is not configured on this deployment.', 'not_configured')
  }

  const { user, error } = await requireUser(event.headers.authorization ?? null)
  if (!user) return fail(401, error ?? 'Unauthorized')

  const body = parseBody<{ cancelAll?: boolean }>(event.body) ?? {}
  const client = serviceClient()

  try {
    if (body.cancelAll) {
      await client
        .from(TABLES.scheduled)
        .update({ status: 'cancelled' })
        .eq('user_id', user.id)
        .eq('status', 'scheduled')
      return {
        statusCode: 200,
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok: true, cancelled: true }),
      }
    }

    const ctx = await loadUserContext(client, user.id)
    if (!ctx.profile || !ctx.preferences) {
      return fail(400, 'Onboarding is not complete yet.', 'incomplete')
    }

    const plan = planReminder({
      userId: user.id,
      profile: ctx.profile,
      preferences: ctx.preferences,
      entries: ctx.entries,
    })

    if (!plan) {
      await client
        .from(TABLES.scheduled)
        .update({ status: 'cancelled' })
        .eq('user_id', user.id)
        .eq('status', 'scheduled')
      return {
        statusCode: 200,
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok: true, scheduled: null, reason: 'No upcoming estimate' }),
      }
    }

    await persistPlan(client, plan)
    return {
      statusCode: 200,
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ok: true,
        scheduled: {
          targetDate: plan.targetDate,
          sendAt: plan.sendAt.toISOString(),
          timezone: plan.timezone,
          hasActiveSubscription: ctx.activeSubscriptions > 0,
        },
      }),
    }
  } catch (error_) {
    console.error('[EVORA] schedule-reminders failed', error_)
    return json(500, {
      error: error_ instanceof Error ? error_.message : 'Could not schedule reminders',
    })
  }
}
