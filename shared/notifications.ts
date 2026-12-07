import { addDays, daysBetween, zonedTimeToUtc } from './dates'
import type { PrivacyLevel } from './types'

/** The scheduler looks 25 hours ahead so a 30-minute cron never misses a window. */
export const SCHEDULE_BUFFER_HOURS = 25
export const MIN_LEAD_HOURS = 24
export const DEFAULT_REMINDER_HOUR = 9

export interface ReminderCopy {
  title: string
  body: string
}

/**
 * Privacy-first wording. Unless she has explicitly opted into period-specific
 * text, a lock screen should never reveal anything about menstruation.
 */
export function reminderCopy(
  privacy: PrivacyLevel,
  estimatedStart: string | null,
  today: string,
): ReminderCopy {
  const days = estimatedStart ? daysBetween(today, estimatedStart) : null

  if (privacy === 'gentle') {
    return {
      title: 'A gentle reminder from EVORA',
      body: 'Take a little time for yourself today. Your body is worth listening to.',
    }
  }

  if (days === null) {
    return {
      title: 'EVORA · cycle check-in',
      body: 'Open EVORA to review your estimated cycle and log how you feel.',
    }
  }
  if (days <= 0) {
    return {
      title: 'EVORA · estimated start today',
      body: 'Your period was estimated to begin today. Plans shift — this is only an estimate.',
    }
  }
  const plural = days === 1 ? 'day' : 'days'
  return {
    title: 'EVORA · period approaching',
    body: `Your period is estimated in about ${days} ${plural}. A rough estimate, never a promise.`,
  }
}

export function testNotificationCopy(): ReminderCopy {
  return {
    title: 'EVORA · test notification',
    body: 'This is how your gentle reminders will appear. You are in control — turn them off any time.',
  }
}

/** Idempotency key — one reminder per user, kind and estimated start date. */
export function reminderDedupeKey(userId: string, targetDate: string): string {
  return `period_reminder:${userId}:${targetDate}`
}

export interface ScheduleResult {
  sendAt: Date
  targetDate: string
  /** True when the ideal 24h+ window has already begun. */
  withinLeadWindow: boolean
}

/**
 * Decide when the reminder for an estimated start should be delivered.
 *
 * Goal: at least 24 hours of notice. We honour her preferred local hour, and
 * then pull the time back to `start − leadTime` if that hour would deliver too
 * late. Returns null when there is not enough runway (e.g. the estimate is
 * already inside the lead window and the day is gone).
 */
export function computeReminderTime(opts: {
  estimatedStart: string
  leadTimeHours: number
  timezone: string
  reminderHour: number
  now: Date
}): ScheduleResult | null {
  const { estimatedStart, timezone, reminderHour, now } = opts
  const lead = Math.max(MIN_LEAD_HOURS, Math.min(opts.leadTimeHours || MIN_LEAD_HOURS, 72))

  const startOfStartDay = zonedTimeToUtc(estimatedStart, 0, 0, timezone)
  const idealCutoff = new Date(startOfStartDay.getTime() - lead * 3_600_000)

  // Preferred slot: `reminderHour` local, on the day before (or earlier) the cutoff.
  let preferredDay = addDays(estimatedStart, -1)
  let preferred = zonedTimeToUtc(preferredDay, reminderHour, 0, timezone)
  if (preferred.getTime() > idealCutoff.getTime()) {
    preferred = idealCutoff
    preferredDay = isoInZone(preferred, timezone)
  }
  if (preferred.getTime() < now.getTime()) {
    // The ideal slot has passed. If we are still before the estimated start,
    // send as soon as the next scheduler pass runs.
    if (now.getTime() < startOfStartDay.getTime()) {
      const immediate = new Date(now.getTime())
      return {
        sendAt: immediate,
        targetDate: estimatedStart,
        withinLeadWindow: true,
      }
    }
    return null
  }
  return {
    sendAt: preferred,
    targetDate: estimatedStart,
    withinLeadWindow: false,
  }
}

function isoInZone(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date)
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
    return `${get('year')}-${get('month')}-${get('day')}`
  } catch {
    return date.toISOString().slice(0, 10)
  }
}

/** True when `sendAt` falls inside the scheduler's 25-hour look-ahead. */
export function isDue(sendAt: Date, now: Date, bufferHours = SCHEDULE_BUFFER_HOURS): boolean {
  const horizon = now.getTime() + bufferHours * 3_600_000
  return sendAt.getTime() <= horizon
}

export function inQuietHours(hour: number, start: number | null, end: number | null): boolean {
  if (start === null || end === null || start === end) return false
  if (start < end) return hour >= start && hour < end
  return hour >= start || hour < end
}
