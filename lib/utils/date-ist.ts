/**
 * India Standard Time (Asia/Kolkata) date helpers.
 *
 * `Date.prototype.toISOString()` formats in UTC, so between 00:00 and 05:30 IST
 * it yields the previous calendar day. Use these helpers wherever a business
 * date (invoice date, period boundary, financial year, filing deadline) is
 * derived from "now" or from a Date instance.
 */

export const IST_TIME_ZONE = 'Asia/Kolkata'

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function assertValidDate(date: Date): void {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid date')
  }
}

/**
 * Calendar date (YYYY-MM-DD) of the given instant as seen in Asia/Kolkata.
 */
export function toISTDateString(date: Date | string | number): string {
  const d = date instanceof Date ? date : new Date(date)
  assertValidDate(d)
  // en-CA renders as YYYY-MM-DD; build from parts so the output does not
  // depend on the runtime's locale data formatting.
  const parts = istDateFormatter.formatToParts(d)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/**
 * Today's calendar date (YYYY-MM-DD) in Asia/Kolkata.
 */
export function todayIST(now: Date = new Date()): string {
  return toISTDateString(now)
}

/**
 * Year/month/day of the given instant in Asia/Kolkata.
 */
export function istDateParts(date: Date = new Date()): { year: number; month: number; day: number } {
  const [year, month, day] = toISTDateString(date).split('-').map(Number)
  return { year, month, day }
}

/**
 * Format a plain calendar date (no time zone conversion) as YYYY-MM-DD.
 * `month` is 1-based. Overflowing values roll over like `Date.UTC` does.
 */
export function formatYMD(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day))
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

/**
 * Whole calendar days from `fromYMD` to `toYMD` (both YYYY-MM-DD).
 */
export function daysBetweenYMD(fromYMD: string, toYMD: string): number {
  const [fy, fm, fd] = fromYMD.split('-').map(Number)
  const [ty, tm, td] = toYMD.split('-').map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000)
}

export interface FinancialYear {
  /** e.g. '2026-27' */
  label: string
  /** Calendar year the FY starts in, e.g. 2026 */
  startYear: number
  /** First day of the FY, e.g. '2026-04-01' */
  startDate: string
  /** Last day of the FY, e.g. '2027-03-31' */
  endDate: string
}

/**
 * Indian financial year (1 April - 31 March) containing the given instant,
 * evaluated in Asia/Kolkata.
 *
 * A bare 'YYYY-MM-DD' string is treated as a calendar date (no time zone
 * shift).
 */
export function financialYearOf(date: Date | string | number = new Date()): FinancialYear {
  let year: number
  let month: number
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    ;[year, month] = date.split('-').map(Number)
  } else {
    ;({ year, month } = istDateParts(date instanceof Date ? date : new Date(date)))
  }
  const startYear = month >= 4 ? year : year - 1
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0')
  return {
    label: `${startYear}-${endYearShort}`,
    startYear,
    startDate: `${startYear}-04-01`,
    endDate: `${startYear + 1}-03-31`,
  }
}
