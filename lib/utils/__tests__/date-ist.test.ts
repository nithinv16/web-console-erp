import { todayIST, toISTDateString, financialYearOf, formatYMD, daysBetweenYMD } from '../date-ist'

describe('IST dates', () => {
  it('uses the IST calendar day just after midnight IST (UTC is still the previous day)', () => {
    // 2026-04-01 00:30 IST == 2026-03-31 19:00 UTC
    const instant = new Date('2026-03-31T19:00:00.000Z')
    expect(instant.toISOString().slice(0, 10)).toBe('2026-03-31')
    expect(toISTDateString(instant)).toBe('2026-04-01')
    expect(todayIST(instant)).toBe('2026-04-01')
  })

  it('uses the same day late evening IST', () => {
    // 2026-03-31 23:59 IST == 2026-03-31 18:29 UTC
    expect(todayIST(new Date('2026-03-31T18:29:00.000Z'))).toBe('2026-03-31')
  })

  it('throws on invalid dates', () => {
    expect(() => toISTDateString('not a date')).toThrow(RangeError)
  })
})

describe('financialYearOf', () => {
  it('starts the FY on 1 April in IST', () => {
    expect(financialYearOf(new Date('2026-03-31T18:29:00.000Z')).label).toBe('2025-26')
    expect(financialYearOf(new Date('2026-03-31T19:00:00.000Z')).label).toBe('2026-27')
  })

  it('returns boundaries', () => {
    expect(financialYearOf('2026-07-15')).toEqual({
      label: '2026-27',
      startYear: 2026,
      startDate: '2026-04-01',
      endDate: '2027-03-31',
    })
  })

  it('handles January-March and century rollover', () => {
    expect(financialYearOf('2027-01-10').label).toBe('2026-27')
    expect(financialYearOf('2099-12-31').label).toBe('2099-00')
    expect(financialYearOf('2000-03-31').label).toBe('1999-00')
  })
})

describe('calendar helpers', () => {
  it('formatYMD rolls over months and days', () => {
    expect(formatYMD(2026, 13, 1)).toBe('2027-01-01')
    expect(formatYMD(2026, 4, 0)).toBe('2026-03-31')
    expect(formatYMD(2024, 3, 0)).toBe('2024-02-29')
  })

  it('daysBetweenYMD counts calendar days', () => {
    expect(daysBetweenYMD('2026-03-31', '2026-04-11')).toBe(11)
    expect(daysBetweenYMD('2026-04-11', '2026-04-11')).toBe(0)
    expect(daysBetweenYMD('2026-04-12', '2026-04-11')).toBe(-1)
  })
})
