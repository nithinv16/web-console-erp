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
  parseNumber,
  parseCurrency,
} from '../formatting'

describe('Formatting Utilities', () => {
  describe('formatCurrency', () => {
    it('should format currency with default settings', () => {
      expect(formatCurrency(1234.56)).toBe('₹1,234.56')
      expect(formatCurrency(0)).toBe('₹0.00')
      expect(formatCurrency(1000000)).toBe('₹10,00,000.00')
    })

    it('should format currency with custom currency code', () => {
      expect(formatCurrency(1234.56, 'USD')).toContain('1,234.56')
      expect(formatCurrency(1234.56, 'EUR')).toContain('1,234.56')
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
      expect(formatNumber(1234.56)).toBe('1,234.56')
      expect(formatNumber(1000000)).toBe('10,00,000.00')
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

  describe('formatPercentage', () => {
    it('should format percentages correctly', () => {
      expect(formatPercentage(0.5)).toBe('50.00%')
      expect(formatPercentage(0.1234)).toBe('12.34%')
      expect(formatPercentage(1)).toBe('100.00%')
    })

    it('should handle custom decimal places', () => {
      expect(formatPercentage(0.12345, 0)).toBe('12%')
      expect(formatPercentage(0.12345, 3)).toBe('12.345%')
    })

    it('should handle zero and negative values', () => {
      expect(formatPercentage(0)).toBe('0.00%')
      expect(formatPercentage(-0.5)).toBe('-50.00%')
    })
  })

  describe('parseNumber', () => {
    it('should parse formatted numbers', () => {
      expect(parseNumber('1,234.56')).toBe(1234.56)
      expect(parseNumber('10,00,000')).toBe(1000000)
      expect(parseNumber('1234')).toBe(1234)
    })

    it('should handle negative numbers', () => {
      expect(parseNumber('-1,234.56')).toBe(-1234.56)
    })

    it('should return 0 for invalid input', () => {
      expect(parseNumber('abc')).toBe(0)
      expect(parseNumber('')).toBe(0)
      expect(parseNumber(null)).toBe(0)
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
