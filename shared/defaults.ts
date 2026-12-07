/**
 * The shape of a brand-new account.
 *
 * Deliberately empty: a real person should never inherit a stranger\u2019s cycle.
 * Everything that used to be seeded for the demonstration account is gone;
 * these functions describe an account that has filled in nothing at all.
 */
import { todayISO } from './dates'
import type { NotificationPreferences, Profile } from './types'

export const DEFAULT_TIMEZONE = 'Africa/Lagos'

export function createEmptyProfile(id: string, email: string | null, preferredName: string): Profile {
  const now = new Date().toISOString()
  return {
    id,
    email,
    preferred_name: preferredName,
    avatar_url: null,
    avatar_path: null,
    timezone: typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : DEFAULT_TIMEZONE,
    regularity: 'unknown',
    typical_cycle_length: null,
    typical_period_length: null,
    last_period_start: null,
    onboarded: false,
    created_at: now,
    updated_at: now,
  }
}

export function createDefaultPreferences(userId: string): NotificationPreferences {
  const now = new Date().toISOString()
  return {
    user_id: userId,
    reminders_enabled: true,
    lead_time_hours: 24,
    privacy_level: 'gentle',
    quiet_hours_start: 22,
    quiet_hours_end: 7,
    timezone:
      typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : DEFAULT_TIMEZONE,
    push_enabled: false,
    reminder_hour: 9,
    created_at: now,
    updated_at: now,
  }
}

/** Stable local date, re-exported so callers need one import. */
export const today = todayISO
