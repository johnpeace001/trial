/**
 * Fictional demonstration data. No real person, no real health record.
 * Everything is generated relative to "today" so the prototype always looks
 * alive. The demo user's id is a fixed, clearly fake UUID.
 */
import { addDays, todayISO } from './dates'
import type {
  SleepQuality,
  CycleEntry,
  DailyLog,
  NotificationPreferences,
  Profile,
  ScheduledNotification,
} from './types'

export const DEMO_USER_ID = 'd3m0-0000-4000-8000-3v0radem000'
export const DEMO_EMAIL = 'amara@evora.demo'
export const DEMO_PASSWORD = 'evora-demo-2026'
export const DEMO_AVATAR = '/icons/demo-avatar.jpg'

const iso = (daysAgo: number) => addDays(todayISO(), -daysAgo)

export function createDemoProfile(): Profile {
  const now = new Date().toISOString()
  return {
    id: DEMO_USER_ID,
    email: DEMO_EMAIL,
    preferred_name: 'Amara',
    // Fictional demonstration portrait bundled with the demo build only.
    avatar_url: DEMO_AVATAR,
    avatar_path: null,
    timezone: 'Africa/Lagos',
    regularity: 'regular',
    typical_cycle_length: 28,
    typical_period_length: 5,
    last_period_start: iso(12),
    onboarded: true,
    created_at: now,
    updated_at: now,
  }
}

/** Seven months of a gently varying, believable rhythm. */
export function createDemoCycleEntries(): CycleEntry[] {
  const now = new Date().toISOString()
  const startsAgo = [12, 41, 68, 96, 126, 152, 181] // intervals: 29, 27, 28, 30, 26, 29
  const lengths = [5, 4, 5, 6, 4, 5, 5]
  return startsAgo.map((ago, i) => {
    const start = iso(ago)
    return {
      id: `demo-cycle-${i + 1}`,
      user_id: DEMO_USER_ID,
      start_date: start,
      end_date: addDays(start, lengths[i] - 1),
      flow: i === 0 ? 'medium' : i % 3 === 0 ? 'heavy' : 'medium',
      is_spotting: false,
      notes:
        i === 0
          ? 'Gentle start. Warm water bottle and an early night.'
          : i === 2
            ? 'Travelled this week — slightly heavier than usual.'
            : null,
      created_at: now,
      updated_at: now,
    }
  })
}

export function createDemoSpotting(): CycleEntry {
  const now = new Date().toISOString()
  return {
    id: 'demo-spotting-1',
    user_id: DEMO_USER_ID,
    start_date: iso(24),
    end_date: iso(23),
    flow: 'light',
    is_spotting: true,
    notes: 'Light spotting mid-cycle. Noted, not worried.',
    created_at: now,
    updated_at: now,
  }
}

interface DemoLogSeed {
  ago: number
  mood: DailyLog['mood']
  energy: number
  cramps: number
  pain: number
  headache?: boolean
  bloating?: boolean
  acne?: boolean
  breast_tenderness?: boolean
  symptoms?: DailyLog['symptoms']
  flow: DailyLog['flow']
  notes?: string
}

const LOG_SEEDS: DemoLogSeed[] = [
  {
    ago: 0,
    mood: 'calm',
    energy: 3,
    cramps: 1,
    pain: 1,
    bloating: true,
    symptoms: ['bloating', 'fatigue'],
    flow: 'none',
    notes: 'Slow morning. Mint tea, a long walk at dusk, and a good book.',
  },
  {
    ago: 1,
    mood: 'tender',
    energy: 2,
    cramps: 2,
    pain: 2,
    headache: true,
    bloating: true,
    symptoms: ['bloating', 'fatigue', 'headache'],
    flow: 'none',
    notes: 'A little more sensitive than usual. Kept the day quiet.',
  },
  {
    ago: 2,
    mood: 'irritable',
    energy: 2,
    cramps: 2,
    pain: 2,
    bloating: true,
    acne: true,
    symptoms: ['bloating', 'fatigue'],
    flow: 'none',
    notes: 'Snapped at nothing this morning. Forgiven myself by lunch.',
  },
  {
    ago: 3,
    mood: 'calm',
    energy: 3,
    cramps: 1,
    pain: 1,
    symptoms: ['fatigue'],
    flow: 'none',
  },
  {
    ago: 4,
    mood: 'radiant',
    energy: 4,
    cramps: 0,
    pain: 0,
    flow: 'none',
    notes: 'Strength session felt easy. Best energy in weeks.',
  },
  {
    ago: 10,
    mood: 'low',
    energy: 2,
    cramps: 3,
    pain: 3,
    breast_tenderness: true,
    symptoms: ['cramps', 'breastTenderness', 'fatigue'],
    flow: 'light',
    notes: 'First day. Low and heavy. Heating pad and an early night.',
  },
  {
    ago: 11,
    mood: 'tender',
    energy: 1,
    cramps: 3,
    pain: 3,
    headache: true,
    bloating: true,
    symptoms: ['cramps', 'bloating', 'headache'],
    flow: 'heavy',
    notes: 'Heaviest day. Cancelled evening plans, which felt kind.',
  },
  {
    ago: 12,
    mood: 'low',
    energy: 2,
    cramps: 2,
    pain: 2,
    symptoms: ['cramps', 'backache'],
    flow: 'medium',
  },
  {
    ago: 13,
    mood: 'calm',
    energy: 3,
    cramps: 1,
    pain: 1,
    flow: 'light',
  },
  {
    ago: 17,
    mood: 'anxious',
    energy: 3,
    cramps: 0,
    pain: 1,
    acne: true,
    symptoms: ['acne'],
    flow: 'none',
    notes: 'Mind busy. Wrote everything down before bed and slept better.',
  },
  {
    ago: 21,
    mood: 'radiant',
    energy: 5,
    cramps: 0,
    pain: 0,
    flow: 'none',
    notes: 'Swim, sunlight, dinner with Yemi. Felt entirely myself.',
  },
  {
    ago: 25,
    mood: 'calm',
    energy: 4,
    cramps: 0,
    pain: 0,
    symptoms: ['fatigue'],
    flow: 'light',
    notes: 'Light spotting — noted, no other symptoms.',
  },
]

/**
 * Deterministic lifestyle values for the demonstration account. Varying them by
 * day keeps averages believable and makes the charts look like a real month
 * rather than a flat line.
 */
function demoLifestyle(i: number) {
  const water = [5, 6, 4, 7, 6, 8, 5, 3, 6, 7, 4, 5][i % 12]
  const sleepHours = [6.5, 7, 5.5, 8, 7.5, 6, 8, 5, 6.5, 7, 6, 7.5][i % 12]
  const qualities: SleepQuality[] = ['fair', 'good', 'restless', 'deep', 'good', 'fair', 'deep', 'broken']
  const stress = [2, 2, 4, 1, 2, 3, 1, 4, 3, 2, 3, 2][i % 12]
  const movement = [0, 35, 0, 45, 20, 0, 60, 0, 25, 0, 40, 30][i % 12]
  return {
    water_glasses: water,
    sleep_hours: sleepHours,
    sleep_quality: qualities[i % qualities.length],
    stress,
    movement_minutes: movement,
    supplements: i % 3 === 0 ? ['Magnesium'] : i % 5 === 0 ? ['Iron'] : [],
    digestion: i % 6 === 0 ? ('bloated' as const) : i % 4 === 0 ? ('sluggish' as const) : null,
    libido: i % 5 === 0 ? ('low' as const) : i % 3 === 0 ? ('high' as const) : ('steady' as const),
    weight_kg: null,
  }
}

export function createDemoDailyLogs(): DailyLog[] {
  const now = new Date().toISOString()
  return LOG_SEEDS.map((seed, i) => ({
    id: `demo-log-${i + 1}`,
    user_id: DEMO_USER_ID,
    log_date: iso(seed.ago),
    mood: seed.mood,
    energy: seed.energy,
    cramps: seed.cramps,
    pain: seed.pain,
    headache: Boolean(seed.headache),
    bloating: Boolean(seed.bloating),
    acne: Boolean(seed.acne),
    breast_tenderness: Boolean(seed.breast_tenderness),
    symptoms: seed.symptoms ?? [],
    flow: seed.flow,
    notes: seed.notes ?? null,
    ...demoLifestyle(i),
    created_at: now,
    updated_at: now,
  }))
}

export function createDemoNotificationPreferences(): NotificationPreferences {
  const now = new Date().toISOString()
  return {
    user_id: DEMO_USER_ID,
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
  }
}

export function createDemoScheduledNotifications(
  estimatedStart: string,
  sendAt: Date,
): ScheduledNotification[] {
  const now = new Date().toISOString()
  return [
    {
      id: 'demo-notif-next',
      user_id: DEMO_USER_ID,
      kind: 'period_reminder',
      target_date: estimatedStart,
      send_at: sendAt.toISOString(),
      status: 'scheduled',
      dedupe_key: `period_reminder:${DEMO_USER_ID}:${estimatedStart}`,
      title: 'A gentle reminder from EVORA',
      body: 'Take a little time for yourself today. Your body is worth listening to.',
      sent_at: null,
      error: null,
      attempts: 0,
      created_at: now,
    },
    {
      id: 'demo-notif-previous',
      user_id: DEMO_USER_ID,
      kind: 'period_reminder',
      target_date: addDays(estimatedStart, -29),
      send_at: new Date(Date.now() - 30 * 86_400_000).toISOString(),
      status: 'sent',
      dedupe_key: `period_reminder:${DEMO_USER_ID}:${addDays(estimatedStart, -29)}`,
      title: 'A gentle reminder from EVORA',
      body: 'Take a little time for yourself today. Your body is worth listening to.',
      sent_at: new Date(Date.now() - 30 * 86_400_000).toISOString(),
      error: null,
      attempts: 1,
      created_at: now,
    },
    {
      id: 'demo-notif-older',
      user_id: DEMO_USER_ID,
      kind: 'period_reminder',
      target_date: addDays(estimatedStart, -57),
      send_at: new Date(Date.now() - 58 * 86_400_000).toISOString(),
      status: 'sent',
      dedupe_key: `period_reminder:${DEMO_USER_ID}:${addDays(estimatedStart, -57)}`,
      title: 'A gentle reminder from EVORA',
      body: 'Take a little time for yourself today. Your body is worth listening to.',
      sent_at: new Date(Date.now() - 58 * 86_400_000).toISOString(),
      error: null,
      attempts: 1,
      created_at: now,
    },
  ]
}


export const WELLNESS_MESSAGES = [
  'Your body keeps a rhythm even when your week refuses to.',
  'Small, kind observations become a pattern you can trust.',
  'Rest is part of the cycle, not a break from it.',
  'You do not have to feel the same every day. That is the design.',
  'A note to yourself today is a gift to next month’s you.',
  'Attention, not control. That is the whole practice.',
  'Your energy has seasons. Let them be.',
]

export function dailyWellnessMessage(seed: string): string {
  const n = [...seed].reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
  return WELLNESS_MESSAGES[n % WELLNESS_MESSAGES.length]
}
