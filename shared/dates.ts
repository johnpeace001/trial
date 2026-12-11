/**
 * Calendar + date helpers. Everything works on *local calendar days* expressed
 * as `YYYY-MM-DD` strings so that a period that began at 11pm does not drift
 * into the next day when the app runs in another time zone.
 */

export const MS_DAY = 86_400_000

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

/** Local calendar day → ISO date key (never uses UTC conversion). */
export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function todayISO(now: Date = new Date()): string {
  return toISODate(now)
}

/** Whole days from `a` to `b` (b − a). DST-safe: compares UTC midnights. */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round(
    (Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / MS_DAY,
  )
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

export function addMonths(iso: string, months: number): string {
  const d = parseISODate(iso)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + months)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, lastDay))
  return toISODate(d)
}

export function isBetween(iso: string, start: string, end: string): boolean {
  return iso >= start && iso <= end
}

export function isWeekend(iso: string): boolean {
  const day = parseISODate(iso).getDay()
  return day === 0 || day === 6
}

export function startOfMonth(iso: string): string {
  const d = parseISODate(iso)
  return toISODate(new Date(d.getFullYear(), d.getMonth(), 1))
}

export function endOfMonth(iso: string): string {
  const d = parseISODate(iso)
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

export function daysInMonth(iso: string): number {
  const d = parseISODate(iso)
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
}

/** Monday-first grid offset (0 = Monday). */
export function mondayOffset(iso: string): number {
  const day = parseISODate(iso).getDay()
  return (day + 6) % 7
}

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const WEEKDAYS_INITIAL = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

export function formatMonthYear(iso: string): string {
  const d = parseISODate(iso)
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export function formatLongDate(iso: string): string {
  const d = parseISODate(iso)
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
}

export function formatShortDate(iso: string): string {
  const d = parseISODate(iso)
  return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`
}

export function formatOrdinalDay(iso: string): string {
  const d = parseISODate(iso)
  const n = d.getDate()
  const suffix =
    n % 10 === 1 && n !== 11
      ? 'st'
      : n % 10 === 2 && n !== 12
        ? 'nd'
        : n % 10 === 3 && n !== 13
          ? 'rd'
          : 'th'
  return `${n}${suffix}`
}

export function relativeDayLabel(iso: string, today: string): string {
  const diff = daysBetween(today, iso)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  if (diff > 1 && diff <= 6) return `In ${diff} days`
  if (diff < -1 && diff >= -6) return `${Math.abs(diff)} days ago`
  return formatShortDate(iso)
}

/** Local hour (0–23) in a specific IANA zone. */
export function hourInZone(date: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      hour12: false,
    }).formatToParts(date)
    const hour = parts.find((p) => p.type === 'hour')?.value ?? '0'
    return Number(hour) % 24
  } catch {
    return date.getHours()
  }
}

/** Calendar day in a specific IANA zone. */
export function dateInZone(date: Date, timeZone: string): string {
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
    return toISODate(date)
  }
}

export function zoneOffsetLabel(timeZone: string, date: Date = new Date()): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    })
    const part = fmt.formatToParts(date).find((p) => p.type === 'timeZoneName')
    return part?.value?.replace('GMT', 'UTC') || timeZone
  } catch {
    return timeZone
  }
}

export function guessTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/**
 * Convert a local wall-clock time in `timeZone` to a UTC Date.
 * Used by the scheduler so a 9am reminder lands at 9am in *her* day.
 */
export function zonedTimeToUtc(
  iso: string,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const [y, m, d] = iso.split('-').map(Number)
  // First approximation: treat the wall clock as UTC.
  const guess = Date.UTC(y, m - 1, d, hour, minute, 0)
  const offset = zoneOffsetMs(new Date(guess), timeZone)
  // Subtract the zone offset (east of UTC is negative in JS Date#getTimezoneOffset terms).
  return new Date(guess - offset)
}

function zoneOffsetMs(date: Date, timeZone: string): number {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    const parts = dtf.formatToParts(date)
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0)
    const asUTC = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      get('hour') % 24,
      get('minute'),
      get('second'),
    )
    return asUTC - date.getTime()
  } catch {
    return 0
  }
}

export function humanDuration(ms: number): string {
  const abs = Math.abs(ms)
  const hours = Math.round(abs / 3_600_000)
  if (hours < 1) return 'moments'
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'}`
  const days = Math.round(hours / 24)
  return `${days} day${days === 1 ? '' : 's'}`
}
