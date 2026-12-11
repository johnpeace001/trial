/**
 * EVORA · scheduled period reminder sweep
 * Schedule: every 30 minutes (see netlify.toml).
 *
 * The engine:
 *  1. Identifies active reminder subscriptions.
 *  2. Recomputes every user's upcoming predicted period date.
 *  3. Keeps one scheduled row per (user, target date) — the dedupe key.
 *  4. Finds rows that fall inside the 25-hour look-ahead window.
 *  5. Re-checks that the predicted start is still current.
 *  6. Sends the web push notification.
 *  7. Marks the row sent (or failed) before the next sweep can see it again.
 */
import type { Handler, HandlerEvent } from '@netlify/functions'
import { json } from './_lib/http'
import { isConfigured, serviceClient } from './_lib/supabase'
import { TABLES, isTargetStillCurrent, persistPlan, planReminder } from './_lib/reminders'
import { isPushConfigured, sendPush } from './_lib/push'
import type { CycleEntry, NotificationPreferences, Profile } from '../../shared/types'

/** 25 hours: a 24h reminder window plus an hour of scheduling slack. */
const LOOK_AHEAD_HOURS = 25

export const handler: Handler = async (event: HandlerEvent) => {
  const startedAt = Date.now()
  const now = new Date()

  // Only Netlify's own scheduler — or a caller presenting the shared secret —
  // may run a sweep. An ordinary HTTP request must never trigger deliveries.
  const isScheduledInvocation = event.headers['x-netlify-event'] === 'schedule'
  const token = process.env.EVORA_PUSH_TEST_TOKEN
  const provided =
    event.headers['x-evora-cron'] ||
    event.headers.authorization?.replace(/^Bearer\s+/i, '') ||
    ''
  const tokenMatches = Boolean(token) && provided.length > 0 && provided === token

  if (!isScheduledInvocation && !tokenMatches) {
    return json(401, {
      error: 'Unauthorized sweep invocation',
      code: 'unauthorized',
      hint: 'Trigger this from the Netlify scheduled event, or send x-evora-cron with EVORA_PUSH_TEST_TOKEN.',
    })
  }

  if (!isConfigured()) {
    return json(503, {
      error: 'Supabase service credentials are not configured.',
      code: 'not_configured',
      hint: 'Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Netlify environment variables.',
    })
  }

  const client = serviceClient()
  const stats = {
    usersConsidered: 0,
    plansPersisted: 0,
    due: 0,
    sent: 0,
    dupeSkipped: 0,
    stale: 0,
    failed: 0,
    expiredSubscriptions: 0,
    pushConfigured: isPushConfigured(),
  }

  try {
    // 1 — users with reminders on AND at least one active subscription
    const { data: preferences, error: prefError } = await client
      .from(TABLES.prefs)
      .select('*')
      .eq('reminders_enabled', true)
      .limit(500)

    if (prefError) throw new Error(prefError.message)

    const { data: activeSubs } = await client
      .from(TABLES.subs)
      .select('user_id')
      .eq('is_active', true)
      .limit(5000)

    const usersWithPush = new Set((activeSubs ?? []).map((s) => s.user_id as string))

    const rows = (preferences ?? []) as NotificationPreferences[]

    // 2/3 — recompute and persist plans for everyone (cheap, keeps rows fresh)
    for (const prefs of rows) {
      const { data: profile } = await client
        .from(TABLES.profiles)
        .select('*')
        .eq('id', prefs.user_id)
        .maybeSingle()

      if (!profile) continue
      stats.usersConsidered += 1

      const { data: entries } = await client
        .from(TABLES.cycles)
        .select('*')
        .eq('user_id', prefs.user_id)

      const plan = planReminder({
        userId: prefs.user_id,
        profile: profile as Profile,
        preferences: prefs,
        entries: (entries ?? []) as CycleEntry[],
        now,
      })

      if (!plan) {
        // No viable estimate: retire anything pending so nothing goes stale.
        await client
          .from(TABLES.scheduled)
          .update({ status: 'cancelled' })
          .eq('user_id', prefs.user_id)
          .eq('status', 'scheduled')
        continue
      }

      await persistPlan(client, plan)
      stats.plansPersisted += 1
    }

    // 4 — rows due inside the look-ahead window
    const horizon = new Date(now.getTime() + LOOK_AHEAD_HOURS * 3_600_000)
    const { data: dueRows, error: dueError } = await client
      .from(TABLES.scheduled)
      .select('*')
      .eq('status', 'scheduled')
      .lte('send_at', horizon.toISOString())
      .order('send_at', { ascending: true })
      .limit(200)

    if (dueError) throw new Error(dueError.message)

    for (const row of dueRows ?? []) {
      stats.due += 1

      // Claim the row atomically — the only writer that flips scheduled → sending
      // is allowed to send. This is the duplicate guard.
      const { data: claimed } = await client
        .from(TABLES.scheduled)
        .update({ status: 'sending', attempts: (row.attempts ?? 0) + 1 })
        .eq('id', row.id)
        .eq('status', 'scheduled')
        .select()
        .maybeSingle()

      if (!claimed) {
        stats.dupeSkipped += 1
        continue
      }

      // 5 — is the prediction this row was built on still current?
      const stillCurrent = row.target_date
        ? await isTargetStillCurrent(
            client,
            { userId: row.user_id, targetDate: row.target_date as string },
            now,
          )
        : false

      if (!stillCurrent) {
        await client
          .from(TABLES.scheduled)
          .update({ status: 'cancelled', error: 'Prediction changed before delivery' })
          .eq('id', row.id)
        stats.stale += 1
        continue
      }

      if (!usersWithPush.has(row.user_id)) {
        await client
          .from(TABLES.scheduled)
          .update({ status: 'failed', error: 'No active push subscription' })
          .eq('id', row.id)
        stats.failed += 1
        continue
      }

      const { data: subs } = await client
        .from(TABLES.subs)
        .select('id, endpoint, p256dh, auth')
        .eq('user_id', row.user_id)
        .eq('is_active', true)

      let delivered = 0
      let lastError: string | null = null

      for (const sub of subs ?? []) {
        const outcome = await sendPush(
          { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
          {
            title: row.title || 'A gentle reminder from EVORA',
            body:
              row.body ||
              'Take a little time for yourself today. Your body is worth listening to.',
            url: '/cycle',
            tag: `evora-period-${row.target_date ?? row.id}`,
            kind: row.kind,
            targetDate: row.target_date,
          },
        )

        if (outcome.ok) {
          delivered += 1
          await client
            .from(TABLES.subs)
            .update({ last_success_at: new Date().toISOString(), failure_count: 0 })
            .eq('id', sub.id)
        } else {
          lastError = outcome.message
          if (outcome.expired) {
            stats.expiredSubscriptions += 1
            await client
              .from(TABLES.subs)
              .update({ is_active: false, failure_count: (sub as { failure_count?: number }).failure_count ?? 1 })
              .eq('id', sub.id)
          } else {
            await client.rpc('increment_subscription_failure', { sub_id: sub.id }).then(
              () => undefined,
              () => undefined,
            )
          }
        }
      }

      // 6/7 — record the outcome. 'sent' rows are never re-processed.
      await client
        .from(TABLES.scheduled)
        .update(
          delivered > 0
            ? { status: 'sent', sent_at: new Date().toISOString(), error: null }
            : { status: 'failed', error: lastError ?? 'No subscription accepted the message' },
        )
        .eq('id', row.id)

      if (delivered > 0) stats.sent += 1
      else stats.failed += 1
    }

    return json(200, {
      ok: true,
      ranAt: now.toISOString(),
      durationMs: Date.now() - startedAt,
      lookAheadHours: LOOK_AHEAD_HOURS,
      ...stats,
    })
  } catch (error) {
    console.error('[EVORA] reminder sweep failed', error)
    return json(500, {
      error: error instanceof Error ? error.message : 'Reminder sweep failed',
      ...stats,
    })
  }
}
