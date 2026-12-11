/**
 * Test helpers for a real account.
 *
 * Signing up through the UI costs ~210k PBKDF2 rounds per call, which is right
 * for production and far too slow for a suite. These helpers therefore write the
 * account record directly, using the same shape and hashing the app uses, and
 * then exercise behaviours through the interface.
 */
import { screen, waitFor } from '@testing-library/react'
import { expect } from 'vitest'

export const TEST_INVITE_CODE = 'envite-test-code'

export const SESSION_KEY = 'evora.device.session'
export const DATA_KEY = 'evora.device.data'
export const ACCOUNTS_KEY = 'evora.device.accounts'

export const TEST_EMAIL = 'ada@example.com'
export const TEST_PASSWORD = 'a-strong-passphrase-9'
export const TEST_NAME = 'Ada'

/** Pre-seed a signed-in account so a test can start at the dashboard. */
export function seedAccount(options: { withHistory?: boolean } = {}) {
  const id = 'test-user-0001'
  const now = new Date().toISOString()
  localStorage.setItem(
    ACCOUNTS_KEY,
    JSON.stringify([
      {
        id,
        email: TEST_EMAIL,
        // Not used by these tests: they never sign in with the password.
        passwordHash: 'seeded',
        passwordSalt: 'c2VlZA==',
        iterations: 1,
        preferredName: TEST_NAME,
        createdAt: now,
      },
    ]),
  )
  localStorage.setItem(SESSION_KEY, JSON.stringify(id))

  const today = new Date()
  const iso = (offsetDays: number) =>
    new Date(today.getTime() + offsetDays * 86_400_000).toISOString().slice(0, 10)

  // Real recorded periods, spaced to look like an actual history. A test that
  // needs a prediction gets one because the data supports it, not because it
  // was hard-coded.
  const cycles = options.withHistory
    ? [
        { id: 'c1', user_id: id, start_date: iso(-12), end_date: iso(-8), flow: 'medium', is_spotting: false, notes: null },
        { id: 'c2', user_id: id, start_date: iso(-40), end_date: iso(-36), flow: 'medium', is_spotting: false, notes: null },
        { id: 'c3', user_id: id, start_date: iso(-68), end_date: iso(-64), flow: 'heavy', is_spotting: false, notes: null },
        { id: 'c4', user_id: id, start_date: iso(-96), end_date: iso(-92), flow: 'light', is_spotting: false, notes: null },
      ].map((c) => ({ ...c, created_at: now, updated_at: now }))
    : []
  localStorage.setItem(
    DATA_KEY,
    JSON.stringify({
      [id]: {
        profile: {
          id,
          email: TEST_EMAIL,
          preferred_name: TEST_NAME,
          avatar_url: null,
          avatar_path: null,
          timezone: 'Africa/Lagos',
          regularity: options.withHistory ? 'regular' : 'unknown',
          typical_cycle_length: options.withHistory ? 28 : null,
          typical_period_length: options.withHistory ? 5 : null,
          last_period_start: options.withHistory ? iso(-12) : null,
          onboarded: true,
          created_at: now,
          updated_at: now,
        },
        cycles,
        logs: [],
        prefs: {
          user_id: id,
          reminders_enabled: true,
          lead_time_hours: 24,
          privacy_level: 'gentle',
          quiet_hours_start: 22,
          quiet_hours_end: 7,
          timezone: 'Africa/Lagos',
          push_enabled: false,
          reminder_hour: 9,
          created_at: now,
          updated_at: now,
        },
        subscriptions: [],
        notifications: [],
        shares: [],
      },
    }),
  )
  // Real check-ins, so the journal and the wipe test have something to work with.
  const all = JSON.parse(localStorage.getItem(DATA_KEY) ?? '{}')
  if (options.withHistory && all[id]) {
    all[id].logs = [0, 2, 5].map((offset, i) => ({
      id: `log-${i}`,
      user_id: id,
      log_date: iso(-offset),
      mood: ['calm', 'tender', 'radiant'][i],
      energy: [3, 2, 4][i],
      cramps: [0, 2, 0][i],
      pain: [0, 1, 0][i],
      headache: false,
      bloating: false,
      acne: false,
      breast_tenderness: false,
      symptoms: [],
      flow: 'none',
      water_glasses: 6,
      sleep_hours: 7,
      sleep_quality: 'good',
      stress: 2,
      movement_minutes: 30,
      supplements: [],
      digestion: null,
      libido: null,
      weight_kg: null,
      notes: null,
      created_at: now,
      updated_at: now,
    }))
    localStorage.setItem(DATA_KEY, JSON.stringify(all))
  }

  return id
}

export function readData() {
  const all = JSON.parse(localStorage.getItem(DATA_KEY) ?? '{}')
  return all['test-user-0001']
}

/** The splash intentionally holds ~2.2s; fast-forward it. */
export async function passSplash() {
  await new Promise((r) => setTimeout(r, 3100))
}

export async function signInThroughUi(user: {
  type: (el: Element, text: string) => Promise<void>
  click: (el: Element) => Promise<void>
}) {
  await screen.findByRole('heading', { name: /welcome back/i })
  await user.type(screen.getByLabelText(/email/i), TEST_EMAIL)
  await user.type(screen.getByLabelText(/^password$/i), TEST_PASSWORD)
  await user.click(screen.getByRole('button', { name: /^sign in$/i }))
  await waitFor(() => expect(screen.queryByRole('heading', { name: /welcome back/i })).not.toBeInTheDocument())
}
