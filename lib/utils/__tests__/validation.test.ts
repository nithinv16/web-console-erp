/**
 * Unit tests for validation utilities
 * Tests core validation functions used across the application
 */

import {
  validateEmail,
  validatePhone,
  validateGST,
  validatePAN,
  validateRequired,
  validateNumber,
  validatePositiveNumber,
  validateDateRange,
  validatePercentage,
} from '../validation'

describe('Validation Utilities', () => {
  describe('validateEmail', () => {
    it('should validate correct email addresses', () => {
      expect(validateEmail('test@example.com')).toBe(true)
      expect(validateEmail('user.name@domain.co.in')).toBe(true)
      expect(validateEmail('test+tag@example.com')).toBe(true)
    })

    it('should reject invalid email addresses', () => {
      expect(validateEmail('invalid')).toBe(false)
      expect(validateEmail('test@')).toBe(false)
      expect(validateEmail('@example.com')).toBe(false)
      expect(validateEmail('')).toBe(false)
    })
  })

  describe('validatePhone', () => {
    it('should validate correct phone numbers', () => {
      expect(validatePhone('+919876543210')).toBe(true)
      expect(validatePhone('9876543210')).toBe(true)
      expect(validatePhone('+91 98765 43210')).toBe(true)
    })

    it('should reject invalid phone numbers', () => {
      expect(validatePhone('123')).toBe(false)
      expect(validatePhone('abcdefghij')).toBe(false)
      expect(validatePhone('')).toBe(false)
    })
  })

  describe('validateGST', () => {
    it('should validate correct GST numbers', () => {
      expect(validateGST('27AAPFU0939F1ZV')).toBe(true)
      expect(validateGST('29ABCDE1234F1Z5')).toBe(true)
    })

    it('should reject invalid GST numbers', () => {
      expect(validateGST('INVALID')).toBe(false)
      expect(validateGST('27AAPFU0939F1Z')).toBe(false) // Too short
      expect(validateGST('')).toBe(false)
    })
  })

  describe('validatePAN', () => {
    it('should validate correct PAN numbers', () => {
      expect(validatePAN('ABCDE1234F')).toBe(true)
      expect(validatePAN('AAAAA9999A')).toBe(true)
    })

    it('should reject invalid PAN numbers', () => {
      expect(validatePAN('INVALID')).toBe(false)
      expect(validatePAN('ABCDE1234')).toBe(false) // Too short
      expect(validatePAN('12345ABCDE')).toBe(false) // Wrong format
      expect(validatePAN('')).toBe(false)
    })
  })

  describe('validateRequired', () => {
    it('should validate non-empty values', () => {
      expect(validateRequired('test')).toBe(true)
      expect(validateRequired('0')).toBe(true)
      expect(validateRequired(0)).toBe(true)
      expect(validateRequired(false)).toBe(true)
    })

    it('should reject empty values', () => {
      expect(validateRequired('')).toBe(false)
      expect(validateRequired(null)).toBe(false)
      expect(validateRequired(undefined)).toBe(false)
      expect(validateRequired('   ')).toBe(false)
    })
  })

  describe('validateNumber', () => {
    it('should validate numeric values', () => {
      expect(validateNumber(123)).toBe(true)
      expect(validateNumber(0)).toBe(true)
      expect(validateNumber(-123)).toBe(true)
      expect(validateNumber(123.45)).toBe(true)
      expect(validateNumber('123')).toBe(true)
    })

    it('should reject non-numeric values', () => {
      expect(validateNumber('abc')).toBe(false)
      expect(validateNumber('')).toBe(false)
      expect(validateNumber(NaN)).toBe(false)
      expect(validateNumber(null)).toBe(false)
    })
  })

  describe('validatePositiveNumber', () => {
    it('should validate positive numbers', () => {
      expect(validatePositiveNumber(123)).toBe(true)
      expect(validatePositiveNumber(0.01)).toBe(true)
      expect(validatePositiveNumber('123')).toBe(true)
    })

    it('should reject zero and negative numbers', () => {
      expect(validatePositiveNumber(0)).toBe(false)
      expect(validatePositiveNumber(-123)).toBe(false)
      expect(validatePositiveNumber('-123')).toBe(false)
    })
  })

  describe('validateDateRange', () => {
    it('should validate correct date ranges', () => {
      const startDate = new Date('2024-01-01')
      const endDate = new Date('2024-12-31')
      expect(validateDateRange(startDate, endDate)).toBe(true)
    })

    it('should reject invalid date ranges', () => {
      const startDate = new Date('2024-12-31')
      const endDate = new Date('2024-01-01')
      expect(validateDateRange(startDate, endDate)).toBe(false)
    })

    it('should accept same start and end dates', () => {
      const date = new Date('2024-01-01')
      expect(validateDateRange(date, date)).toBe(true)
    })
  })

  describe('validatePercentage', () => {
    it('should validate percentages within 0-100', () => {
      expect(validatePercentage(0)).toBe(true)
      expect(validatePercentage(50)).toBe(true)
      expect(validatePercentage(100)).toBe(true)
      expect(validatePercentage(25.5)).toBe(true)
    })

    it('should reject percentages outside 0-100', () => {
      expect(validatePercentage(-1)).toBe(false)
      expect(validatePercentage(101)).toBe(false)
      expect(validatePercentage(150)).toBe(false)
    })
  })
})
