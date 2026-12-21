/**
 * Unit tests for formatting utilities
 * Tests currency, number, and date formatting functions
 */

import {
  formatCurrency,
  formatNumber,
  formatDate,
  formatDateTime,
  formatPercentage,
  formatIndianNumber,
  parseCurrency,
  parseDate,
} from '../formatting'

describe('Formatting Utilities', () => {
  describe('formatCurrency', () => {
    it('should format currency with default settings', () => {
      expect(formatCurrency(1234.56)).toBe('₹1,234.56')
      expect(formatCurrency(0)).toBe('₹0.00')
      expect(formatCurrency(1000000)).toBe('₹10,00,000.00')
    })

    it('should format currency with custom currency code', () => {
      expect(formatCurrency(1234.56, { currency: 'USD' })).toContain('1,234.56')
      expect(formatCurrency(1234.56, { currency: 'USD' })).not.toContain('₹')
      expect(formatCurrency(1234.56, { currency: 'EUR' })).toContain('1,234.56')
    })
    it('should omit the symbol and honour decimals when asked', () => {
      expect(formatCurrency(1234.5, { showSymbol: false })).toBe('1,234.50')
      expect(formatCurrency(1234.5, { decimals: 0 })).toBe('₹1,235')
      expect(formatCurrency(NaN)).toBe('₹0.00')
    })

    it('should handle negative amounts', () => {
      const result = formatCurrency(-1234.56)
      expect(result).toContain('1,234.56')
      expect(result).toContain('-')
    })

    it('should handle zero and small amounts', () => {
      expect(formatCurrency(0)).toBe('₹0.00')
      expect(formatCurrency(0.01)).toBe('₹0.01')
    })
  })

  describe('formatNumber', () => {
    it('should format numbers with default decimals', () => {
      // No decimals argument: Intl default (up to 3 fraction digits, none forced)
      expect(formatNumber(1234.56)).toBe('1,234.56')
      expect(formatNumber(1000000)).toBe('10,00,000')
      expect(formatNumber(NaN)).toBe('0')
    })

    it('should format numbers with custom decimals', () => {
      expect(formatNumber(1234.5678, 0)).toBe('1,235')
      expect(formatNumber(1234.5678, 3)).toBe('1,234.568')
    })

    it('should handle negative numbers', () => {
      expect(formatNumber(-1234.56)).toContain('1,234.56')
      expect(formatNumber(-1234.56)).toContain('-')
    })
  })

  describe('formatDate', () => {
    it('should format dates correctly', () => {
      const date = new Date('2024-03-15')
      const formatted = formatDate(date)
      expect(formatted).toMatch(/15.*03.*2024|03.*15.*2024/)
    })

    it('should handle string dates', () => {
      const formatted = formatDate('2024-03-15')
      expect(formatted).toMatch(/15.*03.*2024|03.*15.*2024/)
    })

    it('should return empty string for invalid dates', () => {
      expect(formatDate(null)).toBe('')
      expect(formatDate(undefined)).toBe('')
      expect(formatDate('')).toBe('')
    })
  })

  describe('formatDateTime', () => {
    it('should format date and time correctly', () => {
      const date = new Date('2024-03-15T14:30:00')
      const formatted = formatDateTime(date)
      expect(formatted).toMatch(/15.*03.*2024/)
      expect(formatted).toMatch(/14:30|2:30/)
    })

    it('should handle string dates', () => {
      const formatted = formatDateTime('2024-03-15T14:30:00')
      expect(formatted).toMatch(/15.*03.*2024/)
    })
  })

  // formatPercentage takes a value that is already a percentage (callers pass
  // e.g. roi_percentage / profitMargin); it does not multiply by 100.
  describe('formatPercentage', () => {
    it('should format percentages correctly', () => {
      expect(formatPercentage(50)).toBe('50.00%')
      expect(formatPercentage(12.34)).toBe('12.34%')
      expect(formatPercentage(100)).toBe('100.00%')
    })

    it('should handle custom decimal places', () => {
      expect(formatPercentage(12.345, 0)).toBe('12%')
      expect(formatPercentage(12.3456, 3)).toBe('12.346%')
    })

    it('should handle zero, negative and invalid values', () => {
      expect(formatPercentage(0)).toBe('0.00%')
      expect(formatPercentage(-50)).toBe('-50.00%')
      expect(formatPercentage(NaN)).toBe('0%')
    })

    it('should omit the % sign when showSign is false', () => {
      expect(formatPercentage(12.5, 1, false)).toBe('12.5')
    })
  })

  describe('formatIndianNumber', () => {
    it('groups digits in lakhs and crores', () => {
      expect(formatIndianNumber(1234)).toBe('1,234')
      expect(formatIndianNumber(1000000)).toBe('10,00,000')
      expect(formatIndianNumber(123456789.5)).toBe('12,34,56,789.5')
      expect(formatIndianNumber(-123456)).toBe('-1,23,456')
      expect(formatIndianNumber(NaN)).toBe('0')
    })
  })
  describe('parseDate', () => {
    it('parses valid dates and rejects invalid ones', () => {
      expect(parseDate('2024-03-15')?.toISOString()).toBe('2024-03-15T00:00:00.000Z')
      expect(parseDate('not a date')).toBeNull()
      expect(parseDate('')).toBeNull()
    })
  })
  describe('parseCurrency', () => {
    it('should parse currency strings', () => {
      expect(parseCurrency('₹1,234.56')).toBe(1234.56)
      expect(parseCurrency('$1,234.56')).toBe(1234.56)
      expect(parseCurrency('1,234.56')).toBe(1234.56)
    })

    it('should handle negative amounts', () => {
      expect(parseCurrency('-₹1,234.56')).toBe(-1234.56)
      expect(parseCurrency('₹-1,234.56')).toBe(-1234.56)
    })

    it('should return 0 for invalid input', () => {
      expect(parseCurrency('abc')).toBe(0)
      expect(parseCurrency('')).toBe(0)
    })
  })
})
