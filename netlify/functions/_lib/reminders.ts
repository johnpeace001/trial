/**
 * Shared reminder machinery for the scheduled job and the on-demand endpoints.
 * Predictions and scheduling rules come from `shared/` so the browser and the
 * server always agree.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  CycleEntry,
  NotificationPreferences,
  Profile,
} from '../../../shared/types'
import { predictCycle } from '../../../shared/cycle'
import { dateInZone, zonedTimeToUtc } from '../../../shared/dates'
import {
  MIN_LEAD_HOURS,
  inQuietHours,
  reminderCopy,
  reminderDedupeKey,
} from '../../../shared/notifications'

export interface ReminderPlan {
  userId: string
  targetDate: string
  sendAt: Date
  title: string
  body: string
  dedupeKey: string
  estimatedStart: string
  timezone: string
  reminderHour: number
}

export const TABLES = {
  profiles: 'profiles',
  cycles: 'cycle_entries',
  prefs: 'notification_preferences',
  subs: 'push_subscriptions',
  scheduled: 'scheduled_notifications',
} as const

export async function loadUserContext(client: SupabaseClient, userId: string) {
  const [{ data: profile }, { data: prefs }, { data: entries }, { data: subs }] = await Promise.all([
    client.from(TABLES.profiles).select('*').eq('id', userId).maybeSingle(),
    client.from(TABLES.prefs).select('*').eq('user_id', userId).maybeSingle(),
    client.from(TABLES.cycles).select('*').eq('user_id', userId),
    client.from(TABLES.subs).select('endpoint').eq('user_id', userId).eq('is_active', true),
  ])
  return {
    profile: (profile as Profile) ?? null,
    preferences: (prefs as NotificationPreferences) ?? null,
    entries: (entries as CycleEntry[]) ?? [],
    activeSubscriptions: (subs ?? []).length,
  }
}

/**
 * Work out when the reminder for this user's current estimate should be sent.
 * Returns null when reminders are off, there is no estimate, or the window has
 * already closed for this cycle.
 */
export function planReminder(opts: {
  userId: string
  profile: Profile
  preferences: NotificationPreferences
  entries: CycleEntry[]
  now?: Date
}): ReminderPlan | null {
  const { userId, profile, preferences, entries } = opts
  const now = opts.now ?? new Date()

  if (!preferences.reminders_enabled) return null
  if (!profile.onboarded) return null

  const timezone = preferences.timezone || profile.timezone || 'UTC'
  const today = dateInZone(now, timezone)

  const prediction = predictCycle({
    entries,
    typicalCycleLength: profile.typical_cycle_length,
    typicalPeriodLength: profile.typical_period_length,
    regularity: profile.regularity,
    today,
  })

  const estimatedStart = prediction.nextPeriodStart
  if (!estimatedStart) return null

  const leadMs = Math.max(MIN_LEAD_HOURS, preferences.lead_time_hours || MIN_LEAD_HOURS) * 3_600_000
  const startOfPeriodDay = zonedTimeToUtc(estimatedStart, 0, 0, timezone)
  const sendAt = new Date(startOfPeriodDay.getTime() - leadMs)

  // Never send for a date that has already begun.
  if (now.getTime() >= startOfPeriodDay.getTime()) return null

  let finalSendAt = sendAt
  const quietEndHour = inQuietHoursAt(finalSendAt, timezone, preferences)
  if (quietEndHour !== null) {
    // Moving the reminder to the end of her quiet window must never eat into
    // the promised notice period — if it would, keep the original instant.
    const shifted = zonedTimeToUtc(
      dateInZone(finalSendAt, timezone),
      quietEndHour,
      0,
      timezone,
    )
    const shiftedLead = startOfPeriodDay.getTime() - shifted.getTime()
    if (shiftedLead >= leadMs) finalSendAt = shifted
  }

  const copy = reminderCopy(preferences.privacy_level, estimatedStart, today)

  return {
    userId,
    targetDate: estimatedStart,
    sendAt: finalSendAt,
    title: copy.title,
    body: copy.body,
    dedupeKey: reminderDedupeKey(userId, estimatedStart),
    estimatedStart,
    timezone,
    reminderHour: preferences.reminder_hour ?? 9,
  }
}

function inQuietHoursAt(
  date: Date,
  timeZone: string,
  prefs: NotificationPreferences,
): number | null {
  if (prefs.quiet_hours_start === null || prefs.quiet_hours_end === null) return null
  let hour: number
  try {
    hour = Number(
      new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hour12: false })
        .format(date)
        .replace(/\D/g, ''),
    )
  } catch {
    hour = date.getUTCHours()
  }
  if (!inQuietHours(hour, prefs.quiet_hours_start, prefs.quiet_hours_end)) return null
  return prefs.quiet_hours_end
}

/**
 * Upsert the plan as a `scheduled` row, superseding any stale pending rows for
 * the same user. The unique dedupe_key makes duplicate sends impossible at the
 * database level.
 */
export async function persistPlan(client: SupabaseClient, plan: ReminderPlan): Promise<void> {
  await client
    .from(TABLES.scheduled)
    .update({ status: 'cancelled' })
    .eq('user_id', plan.userId)
    .eq('status', 'scheduled')
    .neq('target_date', plan.targetDate)

  const { data: existing } = await client
    .from(TABLES.scheduled)
    .select('id, status')
    .eq('dedupe_key', plan.dedupeKey)
    .maybeSingle()

  if (existing) {
    if (existing.status === 'sent') return // already delivered — never resend
    await client
      .from(TABLES.scheduled)
      .update({
        send_at: plan.sendAt.toISOString(),
        title: plan.title,
        body: plan.body,
        status: 'scheduled',
      })
      .eq('id', existing.id)
    return
  }

  await client.from(TABLES.scheduled).insert({
    user_id: plan.userId,
    kind: 'period_reminder',
    target_date: plan.targetDate,
    send_at: plan.sendAt.toISOString(),
    status: 'scheduled',
    dedupe_key: plan.dedupeKey,
    title: plan.title,
    body: plan.body,
    attempts: 0,
  })
}

/**
 * Re-check that the stored target date is still the user's current estimate
 * before sending. Guards against a stale row after she logs a new period.
 */
export async function isTargetStillCurrent(
  client: SupabaseClient,
  plan: { userId: string; targetDate: string },
  now = new Date(),
): Promise<boolean> {
  const ctx = await loadUserContext(client, plan.userId)
  if (!ctx.profile || !ctx.preferences?.reminders_enabled) return false
  const timezone = ctx.preferences.timezone || ctx.profile.timezone || 'UTC'
  const today = dateInZone(now, timezone)
  const prediction = predictCycle({
    entries: ctx.entries,
    typicalCycleLength: ctx.profile.typical_cycle_length,
    typicalPeriodLength: ctx.profile.typical_period_length,
    regularity: ctx.profile.regularity,
    today,
  })
  return prediction.nextPeriodStart === plan.targetDate
}
