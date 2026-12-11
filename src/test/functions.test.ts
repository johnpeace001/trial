/**
 * Exercises the Netlify scheduled reminder sweep against an in-memory fake of
 * the Supabase query-builder API. This checks the *behaviour* that matters most:
 * a reminder is sent once, at least 24h early, and never after the prediction
 * changes.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addDays, dateInZone, todayISO, zonedTimeToUtc } from '@shared/dates'

type Row = Record<string, unknown>

class FakeQuery {
  private filters: Array<(row: Row) => boolean> = []
  private updatePayload: Row | null = null
  private orderKey: string | null = null
  private limitN: number | null = null
  private mode: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private inserted: Row | null = null

  constructor(
    private rows: Row[],
    private table: string,
    private state: { sent: string[] },
  ) {}

  select() {
    return this
  }
  eq(key: string, value: unknown) {
    this.filters.push((row) => row[key] === value)
    return this
  }
  neq(key: string, value: unknown) {
    this.filters.push((row) => row[key] !== value)
    return this
  }
  lte(key: string, value: string) {
    this.filters.push((row) => String(row[key]) <= value)
    return this
  }
  order(key: string) {
    this.orderKey = key
    return this
  }
  limit(n: number) {
    this.limitN = n
    return this
  }
  update(payload: Row) {
    this.mode = 'update'
    this.updatePayload = payload
    return this
  }
  insert(payload: Row) {
    this.mode = 'insert'
    this.inserted = payload
    return this
  }
  delete() {
    this.mode = 'delete'
    return this
  }

  private matched() {
    let out = this.rows.filter((row) => this.filters.every((f) => f(row)))
    if (this.orderKey) {
      const key = this.orderKey
      out = [...out].sort((a, b) => String(a[key]).localeCompare(String(b[key])))
    }
    if (this.limitN !== null) out = out.slice(0, this.limitN)
    return out
  }

  private run(): { data: Row | Row[] | null; error: null } {
    if (this.mode === 'update') {
      const hit = this.matched()
      hit.forEach((row) => Object.assign(row, this.updatePayload))
      return { data: hit, error: null }
    }
    if (this.mode === 'insert') {
      if (this.table === 'scheduled_notifications') {
        const existing = this.rows.find((r) => r.dedupe_key === this.inserted?.dedupe_key)
        if (existing) return { data: null, error: null as never }
      }
      const row = { id: `id-${this.rows.length + 1}`, ...this.inserted }
      this.rows.push(row)
      return { data: row, error: null }
    }
    if (this.mode === 'delete') {
      const hit = new Set(this.matched())
      this.rows.splice(0, this.rows.length, ...this.rows.filter((r) => !hit.has(r)))
      return { data: null, error: null }
    }
    return { data: this.matched(), error: null }
  }

  maybeSingle() {
    const out = this.run()
    const data = Array.isArray(out.data) ? (out.data[0] ?? null) : out.data
    return Promise.resolve({ data, error: null })
  }

  single() {
    const out = this.run()
    const data = Array.isArray(out.data) ? (out.data[0] ?? null) : out.data
    return Promise.resolve({ data, error: null })
  }

  then(resolve: (value: { data: Row[] | null; error: null }) => unknown) {
    const out = this.run()
    const data = Array.isArray(out.data) ? out.data : out.data ? [out.data] : []
    return Promise.resolve(resolve({ data, error: null }))
  }
}

function createFakeClient(tables: Record<string, Row[]>, sentLog: string[]) {
  return {
    from: (table: string) => {
      tables[table] ??= []
      return new FakeQuery(tables[table], table, { sent: sentLog })
    },
    auth: { getUser: async () => ({ data: { user: null }, error: new Error('not needed') }) },
    rpc: async () => ({ data: null, error: null }),
  }
}

const USER = '11111111-1111-4111-8111-111111111111'

function seed(estimatedStart: string, sentLog: string[]) {
  const today = todayISO()
  // Two recorded starts giving a 28-day rhythm, with the next start in the future.
  const lastStart = addDays(estimatedStart, -28)
  const prevStart = addDays(estimatedStart, -56)
  return {
    tables: {
      profiles: [
        {
          id: USER,
          email: 'a@example.com',
          preferred_name: 'Ada',
          avatar_url: null,
          avatar_path: null,
          timezone: 'Africa/Lagos',
          regularity: 'regular',
          typical_cycle_length: 28,
          typical_period_length: 5,
          last_period_start: lastStart,
          onboarded: true,
          created_at: today,
          updated_at: today,
        },
      ],
      cycle_entries: [
        {
          id: 'c1',
          user_id: USER,
          start_date: lastStart,
          end_date: addDays(lastStart, 4),
          flow: 'medium',
          is_spotting: false,
          notes: null,
          created_at: today,
          updated_at: today,
        },
        {
          id: 'c2',
          user_id: USER,
          start_date: prevStart,
          end_date: addDays(prevStart, 4),
          flow: 'medium',
          is_spotting: false,
          notes: null,
          created_at: today,
          updated_at: today,
        },
      ],
      notification_preferences: [
        {
          user_id: USER,
          reminders_enabled: true,
          lead_time_hours: 24,
          privacy_level: 'gentle',
          quiet_hours_start: 22,
          quiet_hours_end: 7,
          timezone: 'Africa/Lagos',
          push_enabled: true,
          reminder_hour: 9,
          created_at: today,
          updated_at: today,
        },
      ],
      push_subscriptions: [
        {
          id: 's1',
          user_id: USER,
          endpoint: 'https://push.example/abc',
          p256dh: 'p',
          auth: 'a',
          user_agent: 'test',
          device_label: 'test',
          is_active: true,
          failure_count: 0,
          last_success_at: null,
          created_at: today,
        },
      ],
      scheduled_notifications: [] as Row[],
    } as Record<string, Row[]>,
    sentLog,
  }
}

async function loadHandler(
  tables: Record<string, Row[]>,
  sentLog: string[],
  opts: { failPush?: boolean } = {},
) {
  vi.resetModules()

  vi.doMock('../../netlify/functions/_lib/supabase', () => ({
    isConfigured: () => true,
    serviceClient: () => createFakeClient(tables, sentLog),
    requireUser: async () => ({ user: null, error: 'not needed' }),
  }))

  vi.doMock('../../netlify/functions/_lib/push', () => ({
    isPushConfigured: () => true,
    configureWebPush: () => undefined,
    sendPush: async (
      sub: { endpoint: string },
      payload: { title: string; body: string; targetDate?: string },
    ) => {
      if (opts.failPush) return { ok: false, expired: false, message: 'boom' }
      sentLog.push(`${sub.endpoint}|${payload.title}|${payload.targetDate}`)
      void sub
      void payload
      return { ok: true }
    },
  }))

  const mod = await import('../../netlify/functions/check-cycle-reminders')
  return mod.handler
}

/** Mimics the event Netlify passes to a scheduled function. */
const CRON_EVENT = {
  httpMethod: 'POST',
  headers: { 'x-netlify-event': 'schedule' },
}

describe('scheduled reminder sweep', () => {
  beforeEach(() => {
    process.env.EVORA_PUSH_TEST_TOKEN = 'test-sweep-token'
    process.env.SUPABASE_URL = 'https://example.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role'
    process.env.VAPID_PUBLIC_KEY = 'pub'
    process.env.VAPID_PRIVATE_KEY = 'priv'
    process.env.VAPID_SUBJECT = 'mailto:test@example.com'
  })

  it('plans a reminder for the current estimate without sending early', async () => {
    const sentLog: string[] = []
    const { tables } = seed(addDays(todayISO(), 12), sentLog)
    const handler = await loadHandler(tables, sentLog)

    const response = await handler(CRON_EVENT as never, {} as never)
    const body = JSON.parse((response as { body: string }).body)

    expect(body.ok).toBe(true)
    expect(body.usersConsidered).toBe(1)
    expect(body.plansPersisted).toBe(1)
    expect(tables.scheduled_notifications).toHaveLength(1)
    const row = tables.scheduled_notifications[0]
    expect(row.status).toBe('scheduled')
    expect(row.target_date).toBe(addDays(todayISO(), 12))
    // 12 days out is outside the 25-hour window, so nothing is delivered yet.
    expect(body.sent).toBe(0)
    expect(sentLog).toHaveLength(0)
  })

  it('sends once inside the 25-hour window, then never again', async () => {
    const start = addDays(todayISO(), 2)
    const sentLog: string[] = []
    const { tables } = seed(start, sentLog)
    const handler = await loadHandler(tables, sentLog)

    const first = await handler(CRON_EVENT as never, {} as never)
    const firstBody = JSON.parse((first as { body: string }).body)
    expect(firstBody.sent).toBe(1)
    expect(sentLog).toHaveLength(1)
    expect(tables.scheduled_notifications[0].status).toBe('sent')

    // Second sweep — the duplicate guard must hold.
    const second = await handler(CRON_EVENT as never, {} as never)
    const secondBody = JSON.parse((second as { body: string }).body)
    expect(secondBody.sent).toBe(0)
    expect(sentLog).toHaveLength(1)
  })

  it('duplicates the row guard at the database level (unique dedupe key)', async () => {
    const start = addDays(todayISO(), 15)
    const sentLog: string[] = []
    const { tables } = seed(start, sentLog)
    const handler = await loadHandler(tables, sentLog)
    await handler(CRON_EVENT as never, {} as never)
    await handler(CRON_EVENT as never, {} as never)
    await handler(CRON_EVENT as never, {} as never)
    expect(tables.scheduled_notifications).toHaveLength(1)
  })

  it('cancels a pending reminder when the prediction changes', async () => {
    const sentLog: string[] = []
    const { tables } = seed(addDays(todayISO(), 12), sentLog)
    const handler = await loadHandler(tables, sentLog)
    await handler(CRON_EVENT as never, {} as never)
    const original = tables.scheduled_notifications[0].target_date

    // She logs a new period today, so the estimate moves.
    tables.cycle_entries.push({
      id: 'c3',
      user_id: USER,
      start_date: todayISO(),
      end_date: null,
      flow: 'medium',
      is_spotting: false,
      notes: null,
      created_at: todayISO(),
      updated_at: todayISO(),
    })

    await handler(CRON_EVENT as never, {} as never)
    const superseded = tables.scheduled_notifications.find((r) => r.target_date === original)
    expect(superseded?.status).toBe('cancelled')
    const active = tables.scheduled_notifications.filter((r) => r.status === 'scheduled')
    expect(active).toHaveLength(1)
    expect(active[0].target_date).not.toBe(original)
  })

  it('records a failure instead of retrying forever', async () => {
    const sentLog: string[] = []
    const { tables } = seed(addDays(todayISO(), 2), sentLog)
    const handler = await loadHandler(tables, sentLog, { failPush: true })
    const response = await handler(CRON_EVENT as never, {} as never)
    const body = JSON.parse((response as { body: string }).body)
    expect(body.sent).toBe(0)
    expect(body.failed).toBe(1)
    expect(tables.scheduled_notifications[0].status).toBe('failed')
  })

  it('does nothing for a user whose reminders are switched off', async () => {
    const sentLog: string[] = []
    const { tables } = seed(addDays(todayISO(), 2), sentLog)
    ;(tables.notification_preferences[0] as Row).reminders_enabled = false
    const handler = await loadHandler(tables, sentLog)
    const response = await handler(CRON_EVENT as never, {} as never)
    const body = JSON.parse((response as { body: string }).body)
    expect(body.usersConsidered).toBe(0)
    expect(sentLog).toHaveLength(0)
  })

  it('rejects an unauthenticated manual invocation', async () => {
    const sentLog: string[] = []
    const { tables } = seed(addDays(todayISO(), 2), sentLog)
    const handler = await loadHandler(tables, sentLog)
    const response = await handler({ httpMethod: 'POST', headers: {} } as never, {} as never)
    expect((response as { statusCode: number }).statusCode).toBe(401)
  })

  it('also refuses a bare GET from the open internet', async () => {
    const sentLog: string[] = []
    const { tables } = seed(addDays(todayISO(), 2), sentLog)
    const handler = await loadHandler(tables, sentLog)
    const response = await handler({ httpMethod: 'GET', headers: {} } as never, {} as never)
    expect((response as { statusCode: number }).statusCode).toBe(401)
    expect(sentLog).toHaveLength(0)
  })

  it('accepts a token-authenticated manual run', async () => {
    const sentLog: string[] = []
    const { tables } = seed(addDays(todayISO(), 2), sentLog)
    const handler = await loadHandler(tables, sentLog)
    const response = await handler({
      httpMethod: 'POST',
      headers: { 'x-evora-cron': 'test-sweep-token' },
    } as never, {} as never)
    expect((response as { statusCode: number }).statusCode).toBe(200)
    expect(sentLog).toHaveLength(1)
  })

  it('keeps the delivery instant at least a day before the estimate', async () => {
    const start = addDays(todayISO(), 2)
    const sentLog: string[] = []
    const { tables } = seed(start, sentLog)
    const handler = await loadHandler(tables, sentLog)
    await handler(CRON_EVENT as never, {} as never)
    const row = tables.scheduled_notifications[0]
    const localStartDay = zonedTimeToUtc(String(row.target_date), 0, 0, 'Africa/Lagos')
    const leadHours =
      (localStartDay.getTime() - new Date(String(row.send_at)).getTime()) / 3_600_000
    expect(leadHours).toBeGreaterThanOrEqual(24)
    // And the date the row targets is the user's local calendar day.
    expect(row.target_date).toBe(dateInZone(new Date(`${start}T12:00:00Z`), 'Africa/Lagos'))
  })
})

describe('quiet hours never reduce notice', () => {
  it('keeps at least the promised lead even when the slot sits inside quiet hours', async () => {
    const sentLog: string[] = []
    const start = addDays(todayISO(), 2)
    const { tables } = seed(start, sentLog)
    // 9am delivery would land in a 7am-10am quiet window for many zones.
    ;(tables.notification_preferences[0] as Row).quiet_hours_start = 7
    ;(tables.notification_preferences[0] as Row).quiet_hours_end = 10
    ;(tables.notification_preferences[0] as Row).lead_time_hours = 36

    const handler = await loadHandler(tables, sentLog)
    await handler(CRON_EVENT as never, {} as never)

    const row = tables.scheduled_notifications[0]
    const localStartDay = zonedTimeToUtc(String(row.target_date), 0, 0, 'Africa/Lagos')
    const leadHours =
      (localStartDay.getTime() - new Date(String(row.send_at)).getTime()) / 3_600_000
    expect(leadHours).toBeGreaterThanOrEqual(36)
  })
})

describe('invite-signup function', () => {
  const makeEvent = (body: unknown, method = 'POST') =>
    ({
      httpMethod: method,
      headers: { origin: 'https://evora.app' },
      body: JSON.stringify(body),
    }) as never

  it('refuses every sign-up when no invite code is configured', async () => {
    delete process.env.EVORA_INVITE_CODE
    vi.resetModules()
    process.env.SUPABASE_URL = 'https://example.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key'
    const { handler } = await import('../../netlify/functions/invite-signup')
    const res = await handler(
      makeEvent({ email: 'a@b.co', password: 'longenough', inviteCode: 'anything' }),
      {} as never,
      () => undefined,
    )
    expect(res?.statusCode).toBe(503)
    expect(String(res?.body)).toMatch(/closed/i)
  })

  it('rejects a wrong code without creating a user', async () => {
    vi.resetModules()
    process.env.SUPABASE_URL = 'https://example.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key'
    process.env.EVORA_INVITE_CODE = 'the-real-code-123'

    const createUser = vi.fn()
    vi.doMock('@supabase/supabase-js', () => ({
      createClient: () => ({ auth: { admin: { createUser } }, from: vi.fn() }),
    }))

    const { handler } = await import('../../netlify/functions/invite-signup')
    const res = await handler(
      makeEvent({ email: 'a@b.co', password: 'longenough', inviteCode: 'wrong-code-999' }),
      {} as never,
      () => undefined,
    )
    expect(res?.statusCode).toBe(403)
    expect(createUser).not.toHaveBeenCalled()
    vi.doUnmock('@supabase/supabase-js')
  })
})
