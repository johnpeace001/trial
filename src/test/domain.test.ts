import { describe, expect, it } from 'vitest'
import {
  addDays,
  daysBetween,
  formatShortDate,
  mondayOffset,
  toISODate,
  todayISO,
  zoneOffsetLabel,
  zonedTimeToUtc,
} from '@shared/dates'
import {
  confidenceLabel,
  cycleIntervals,
  median,
  periodStarts,
  predictCycle,
} from '@shared/cycle'
import { computeReminderTime, isDue, reminderCopy } from '@shared/notifications'
import type { CycleEntry, DailyLog } from '@shared/types'
import { EMPTY_LOG } from '@shared/journal'
import { predictCycle as predict } from '@shared/cycle'
import {
  DEFAULT_SHARE_PERMISSIONS,
  createShareToken,
  enabledCount,
  projectSharedView,
  shareState,
  type ShareLink,
} from '@shared/share'

/** A prediction with nothing known — tests override only what they care about. */
const EMPTY_PREDICTION = predict({
  entries: [],
  typicalCycleLength: null,
  typicalPeriodLength: null,
  today: '2026-01-01',
})

const entry = (start: string, end: string | null, spotting = false): CycleEntry => ({
  id: start,
  user_id: 'u1',
  start_date: start,
  end_date: end,
  flow: 'medium',
  is_spotting: spotting,
  notes: null,
  created_at: '',
  updated_at: '',
})

describe('dates', () => {
  it('treats ISO dates as local calendar days (no UTC drift)', () => {
    expect(toISODate(new Date(2026, 0, 1))).toBe('2026-01-01')
    expect(toISODate(new Date(2026, 11, 31))).toBe('2026-12-31')
  })

  it('counts whole days across a DST boundary', () => {
    // Europe/London DST starts 2026-03-29 — a naive ms diff would be 0.958 days.
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2)
  })

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('builds a Monday-first grid', () => {
    expect(mondayOffset('2026-12-07')).toBe(0) // a Monday
    expect(mondayOffset('2026-12-06')).toBe(6) // a Sunday
  })

  it('formats dates without a timezone library', () => {
    expect(formatShortDate('2026-12-07')).toBe('Dec 7')
    expect(zoneOffsetLabel('Africa/Lagos')).toMatch(/UTC\+1|GMT\+1|WAT/)
  })

  it('converts a local wall-clock time in a zone to the correct instant', () => {
    const nineAmLagos = zonedTimeToUtc('2026-12-07', 9, 0, 'Africa/Lagos')
    expect(nineAmLagos.toISOString()).toBe('2026-12-07T08:00:00.000Z')
  })
})

describe('cycle prediction', () => {
  it('ignores spotting when finding period starts', () => {
    const starts = periodStarts([
      entry('2026-10-01', '2026-10-05'),
      entry('2026-10-20', '2026-10-20', true),
      entry('2026-11-01', '2026-11-05'),
    ])
    expect(starts).toEqual(['2026-11-01', '2026-10-01'])
  })

  it('filters implausible intervals', () => {
    expect(cycleIntervals(['2026-01-01', '2026-01-03', '2026-02-01', '2026-03-01'])).toEqual([
      29, 28,
    ])
  })

  it('uses the median so one outlier does not drag the estimate', () => {
    expect(median([26, 28, 45, 29, 27])).toBe(28)
  })

  it('never assumes 28 days when she reports her own length', () => {
    const p = predictCycle({
      entries: [entry('2026-11-15', '2026-11-19')],
      typicalCycleLength: 33,
      typicalPeriodLength: 5,
      regularity: 'regular',
      today: '2026-12-07',
    })
    expect(p.effectiveCycleLength).toBe(33)
    expect(p.cycleLengthSource).toBe('profile')
    expect(p.nextPeriodStart).toBe('2026-12-18')
    expect(p.currentCycleDay).toBe(23)
    expect(p.daysUntilNextPeriod).toBe(11)
  })

  it('flags insufficient history honestly', () => {
    const p = predictCycle({
      entries: [entry('2026-11-15', '2026-11-19')],
      typicalCycleLength: null,
      typicalPeriodLength: null,
      regularity: 'unknown',
      today: '2026-12-07',
    })
    expect(p.insufficientHistory).toBe(true)
    expect(p.confidence).toBe('low')
    expect(confidenceLabel(p.confidence)).toBe('Low confidence')
    // Still projects something using the conservative default, labelled as such.
    expect(p.nextPeriodStart).toBe('2026-12-13')
    expect(p.cycleLengthSource).toBe('none')
  })

  it('derives a high-confidence rhythm from several consistent cycles', () => {
    const p = predictCycle({
      entries: [
        entry('2026-07-01', '2026-07-05'),
        entry('2026-07-29', '2026-08-02'),
        entry('2026-08-26', '2026-08-30'),
        entry('2026-09-23', '2026-09-27'),
        entry('2026-10-21', '2026-10-25'),
        entry('2026-11-18', '2026-11-22'),
      ],
      typicalCycleLength: 28,
      typicalPeriodLength: 5,
      regularity: 'regular',
      today: '2026-12-07',
    })
    expect(p.intervalsObserved).toBe(5)
    expect(p.medianCycleLength).toBe(28)
    expect(p.confidence).toBe('high')
    expect(p.insufficientHistory).toBe(false)
    expect(p.nextPeriodStart).toBe('2026-12-16')
    expect(p.currentPhase).toBe('luteal')
  })

  it('does not claim high confidence for irregular cycles', () => {
    const p = predictCycle({
      entries: [
        entry('2026-07-01', null),
        entry('2026-07-24', null),
        entry('2026-08-25', null),
        entry('2026-09-20', null),
        entry('2026-10-25', null),
      ],
      typicalCycleLength: null,
      typicalPeriodLength: null,
      regularity: 'irregular',
      today: '2026-11-01',
    })
    expect(p.isIrregular).toBe(true)
    expect(p.confidence).not.toBe('high')
  })

  it('recognises an overdue cycle without inventing a new date', () => {
    const p = predictCycle({
      entries: [entry('2026-10-01', '2026-10-05'), entry('2026-11-01', '2026-11-05')],
      typicalCycleLength: 28,
      typicalPeriodLength: 5,
      regularity: 'regular',
      today: '2026-12-10',
    })
    expect(p.isOverdue).toBe(true)
    expect(p.overdueDays).toBeGreaterThan(0)
    expect(p.daysUntilNextPeriod).toBeNull()
  })

  it('estimates ovulation roughly two weeks before the next period', () => {
    const p = predictCycle({
      entries: [entry('2026-11-01', '2026-11-05')],
      typicalCycleLength: 28,
      typicalPeriodLength: 5,
      regularity: 'regular',
      today: '2026-11-10',
    })
    expect(p.nextPeriodStart).toBe('2026-11-29')
    expect(p.ovulationDate).toBe('2026-11-15')
    expect(p.fertileWindowStart).toBe('2026-11-10')
    expect(p.fertileWindowEnd).toBe('2026-11-16')
  })
})

describe('reminder scheduling', () => {
  it('schedules at least 24 hours before the estimated start', () => {
    const result = computeReminderTime({
      estimatedStart: '2026-12-20',
      leadTimeHours: 24,
      timezone: 'Africa/Lagos',
      reminderHour: 9,
      now: new Date('2026-12-07T00:00:00Z'),
    })
    expect(result).not.toBeNull()
    const leadHours = (new Date('2026-12-20T00:00:00+01:00').getTime() - result!.sendAt.getTime()) / 3_600_000
    expect(leadHours).toBeGreaterThanOrEqual(24)
  })

  it('falls inside the 25-hour look-ahead so a 30-minute cron never misses it', () => {
    const sendAt = new Date(Date.now() + 20 * 3_600_000)
    expect(isDue(sendAt, new Date())).toBe(true)
    expect(isDue(new Date(Date.now() + 40 * 3_600_000), new Date())).toBe(false)
  })

  it('returns null once the estimated start has passed', () => {
    const result = computeReminderTime({
      estimatedStart: '2026-12-01',
      leadTimeHours: 24,
      timezone: 'UTC',
      reminderHour: 9,
      now: new Date('2026-12-07T12:00:00Z'),
    })
    expect(result).toBeNull()
  })

  it('uses privacy-friendly wording by default', () => {
    const copy = reminderCopy('gentle', '2026-12-20', '2026-12-19')
    expect(copy.title).toBe('A gentle reminder from EVORA')
    expect(copy.body.toLowerCase()).not.toContain('period')
  })

  it('only mentions the period when she opts in, and never promises it', () => {
    const copy = reminderCopy('detailed', '2026-12-20', '2026-12-19')
    expect(copy.body.toLowerCase()).toContain('estimated')
    expect(copy.body.toLowerCase()).toContain('never a promise')
  })
})

describe('a new account starts empty', () => {
  it('creates a blank profile with nothing inherited', async () => {
    const { createEmptyProfile, createDefaultPreferences } = await import('@shared/defaults')
    const profile = createEmptyProfile('user-1', 'someone@example.com', 'Ada')

    expect(profile.preferred_name).toBe('Ada')
    expect(profile.avatar_url).toBeNull()
    expect(profile.avatar_path).toBeNull()
    expect(profile.last_period_start).toBeNull()
    expect(profile.typical_cycle_length).toBeNull()
    expect(profile.typical_period_length).toBeNull()
    expect(profile.regularity).toBe('unknown')
    expect(profile.onboarded).toBe(false)

    const prefs = createDefaultPreferences('user-1')
    expect(prefs.user_id).toBe('user-1')
    expect(prefs.push_enabled).toBe(false)

    // With nothing recorded, the prediction must refuse to invent a date.
    const prediction = predictCycle({
      entries: [],
      typicalCycleLength: profile.typical_cycle_length,
      typicalPeriodLength: profile.typical_period_length,
      regularity: profile.regularity,
      today: todayISO(),
    })
    expect(prediction.nextPeriodStart).toBeNull()
    expect(prediction.confidence).toBe('none')
    expect(prediction.intervalsObserved).toBe(0)
  })
})

/* ── Companion sharing ────────────────────────────────────────────────────
   These encode the promise made in the UI: a link is read-only, it exposes
   only what was chosen, and nothing sensitive can leak through it. */

describe('companion sharing', () => {
  const link = (over: Partial<ShareLink> = {}): ShareLink => ({
    id: 'l1',
    token: 'abcdefghijkmnpqrst',
    user_id: 'u1',
    recipient_label: 'Yemi',
    permissions: {
      ...DEFAULT_SHARE_PERMISSIONS,
      moodTrend: false,
      energyTrend: false,
      symptoms: false,
      notes: false,
    },
    expires_at: null,
    revoked_at: null,
    created_at: '2026-01-01T00:00:00.000Z',
    last_viewed_at: null,
    ...over,
  })

  it('generates tokens from the CSPRNG with enough entropy', () => {
    const token = createShareToken()
    expect(token).toHaveLength(16)
    // 32-symbol alphabet: 5 bits/char × 16 = 80 bits minimum, and the characters
    // are URL-safe and free of look-alikes (l, o, 0, 1).
    expect(token).toMatch(/^[a-z2-9]{16}$/)
    expect(new Set([createShareToken(), createShareToken(), createShareToken()]).size).toBe(3)
  })

  it('never exposes notes, weight or free text, whatever the permissions say', () => {
    const view = projectSharedView(
      // A malicious or stale row that tries to enable notes.
      link({ permissions: { ...DEFAULT_SHARE_PERMISSIONS, notes: true as never } }),
      {
        ownerName: 'Ada Okafor',
        prediction: {
          ...EMPTY_PREDICTION,
          currentCycleDay: 12,
          daysUntilNextPeriod: 16,
          nextPeriodStart: '2026-02-01',
          confidence: 'high',
        },
        logs: [
          { ...EMPTY_LOG, log_date: '2026-01-20', weight_kg: 68, notes: 'private thought' } as DailyLog,
        ],
        phase: null,
      },
    )
    const serialised = JSON.stringify(view)
    expect(serialised).not.toContain('private thought')
    expect(serialised).not.toContain('68')
    // Only a first name survives.
    expect(view.ownerName).toBe('Ada')
  })

  it('respects each permission independently', () => {
    const source = {
      ownerName: 'Ada Okafor',
      prediction: { ...EMPTY_PREDICTION, currentCycleDay: 12, daysUntilNextPeriod: 16, nextPeriodStart: '2026-02-01' },
      logs: [],
      phase: null,
    }
    const off = projectSharedView(
      link({ permissions: { ...DEFAULT_SHARE_PERMISSIONS, cycleDay: false, phase: false, nextPeriod: false } }),
      source,
    )
    expect(off.cycleDay).toBeNull()
    expect(off.phaseLabel).toBeNull()
    expect(off.nextPeriodStart).toBeNull()
    expect(off.daysUntilNextPeriod).toBeNull()
  })

  it('reports expired and revoked links as inactive', () => {
    const now = new Date('2026-03-01T12:00:00.000Z')
    expect(shareState(link(), now)).toBe('active')
    expect(shareState(link({ expires_at: '2026-02-01T00:00:00.000Z' }), now)).toBe('expired')
    expect(shareState(link({ revoked_at: '2026-02-01T00:00:00.000Z' }), now)).toBe('revoked')
    // A revoked link stays revoked even if it was also expiring.
    expect(
      shareState(link({ revoked_at: '2026-02-01T00:00:00.000Z', expires_at: '2026-02-01T00:00:00.000Z' }), now),
    ).toBe('revoked')
  })

  it('counts chosen details so an empty link can be blocked', () => {
    expect(enabledCount(DEFAULT_SHARE_PERMISSIONS)).toBe(3)
    expect(
      enabledCount({ ...DEFAULT_SHARE_PERMISSIONS, cycleDay: false, phase: false, nextPeriod: false }),
    ).toBe(0)
  })
})
