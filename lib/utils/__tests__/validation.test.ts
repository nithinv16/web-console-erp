/**
 * Unit tests for validation utilities
 * Tests core validation functions used across the application
 */
import {
  isValidEmail,
  isValidPhone,
  isValidGST,
  isValidPAN,
  isValidUUID,
  isValidURL,
  isValidBarcode,
  isValidSKU,
  isValidPercentage,
  isValidCreditCard,
  isValidIFSC,
  isPositiveNumber,
  isNonNegativeNumber,
  validateRequired,
  validateStringLength,
  validateNumberRange,
  validateDateRange,
  sanitizeString,
  validateAndSanitizeEmail,
  validateProduct,
  validateOrder,
  validatePayment,
  combineValidationResults,
  assertValid,
} from '../validation'
import { ValidationError } from '../errors'

describe('Validation Utilities', () => {
  describe('isValidEmail', () => {
    it('should validate correct email addresses', () => {
      expect(isValidEmail('test@example.com')).toBe(true)
      expect(isValidEmail('user.name@domain.co.in')).toBe(true)
      expect(isValidEmail('test+tag@example.com')).toBe(true)
    })

    it('should reject invalid email addresses', () => {
      expect(isValidEmail('invalid')).toBe(false)
      expect(isValidEmail('test@')).toBe(false)
      expect(isValidEmail('@example.com')).toBe(false)
      expect(isValidEmail('')).toBe(false)
    })
  })

  describe('isValidPhone', () => {
    it('should validate correct phone numbers', () => {
      expect(isValidPhone('+919876543210')).toBe(true)
      expect(isValidPhone('9876543210')).toBe(true)
      expect(isValidPhone('+91 98765 43210')).toBe(true)
      expect(isValidPhone('98765-43210')).toBe(true)
    })

    it('should reject invalid phone numbers', () => {
      expect(isValidPhone('123')).toBe(false)
      expect(isValidPhone('abcdefghij')).toBe(false)
      expect(isValidPhone('')).toBe(false)
      // Indian mobile numbers start with 6-9
      expect(isValidPhone('5876543210')).toBe(false)
    })
  })

  describe('isValidGST', () => {
    it('should validate correct GST numbers', () => {
      expect(isValidGST('27AAPFU0939F1ZV')).toBe(true)
      expect(isValidGST('29ABCDE1234F1Z5')).toBe(true)
    })

    it('should reject invalid GST numbers', () => {
      expect(isValidGST('INVALID')).toBe(false)
      expect(isValidGST('27AAPFU0939F1Z')).toBe(false) // Too short
      expect(isValidGST('27AAPFU0939F1XV')).toBe(false) // 14th char must be Z
      expect(isValidGST('')).toBe(false)
    })
  })

  describe('isValidPAN', () => {
    it('should validate correct PAN numbers', () => {
      expect(isValidPAN('ABCDE1234F')).toBe(true)
      expect(isValidPAN('AAAAA9999A')).toBe(true)
    })

    it('should reject invalid PAN numbers', () => {
      expect(isValidPAN('INVALID')).toBe(false)
      expect(isValidPAN('ABCDE1234')).toBe(false) // Too short
      expect(isValidPAN('12345ABCDE')).toBe(false) // Wrong format
      expect(isValidPAN('')).toBe(false)
    })
  })

  describe('format validators', () => {
    it('validates UUIDs', () => {
      expect(isValidUUID('123e4567-e89b-12d3-a456-426614174000')).toBe(true)
      expect(isValidUUID('not-a-uuid')).toBe(false)
    })

    it('validates URLs', () => {
      expect(isValidURL('https://example.com/path')).toBe(true)
      expect(isValidURL('not a url')).toBe(false)
    })

    it('validates barcodes and SKUs', () => {
      expect(isValidBarcode('8901234567890')).toBe(true)
      expect(isValidBarcode('1234567')).toBe(false)
      expect(isValidBarcode('ABC12345')).toBe(false)
      expect(isValidSKU('SKU-001_a')).toBe(true)
      expect(isValidSKU('SKU 001')).toBe(false)
    })

    it('validates credit card numbers with the Luhn checksum', () => {
      expect(isValidCreditCard('4111 1111 1111 1111')).toBe(true)
      expect(isValidCreditCard('4111 1111 1111 1112')).toBe(false)
      expect(isValidCreditCard('4111-abcd')).toBe(false)
    })

    it('validates IFSC codes', () => {
      expect(isValidIFSC('SBIN0001234')).toBe(true)
      expect(isValidIFSC('SBIN1001234')).toBe(false) // 5th char must be 0
    })
  })

  describe('validateRequired', () => {
    it('should accept present values (including 0 and false)', () => {
      const result = validateRequired({ name: 'test', qty: 0, active: false, code: '0' }, ['name', 'qty', 'active', 'code'])
      expect(result).toEqual({ isValid: true, errors: [] })
    })

    it('should reject missing, null and empty-string values', () => {
      const result = validateRequired({ a: '', b: null, c: undefined }, ['a', 'b', 'c', 'd'])
      expect(result.isValid).toBe(false)
      expect(result.errors).toEqual(['a is required', 'b is required', 'c is required', 'd is required'])
    })
  })

  describe('validateStringLength', () => {
    it('checks min and max lengths', () => {
      expect(validateStringLength('abc', 'Name', 2, 5).isValid).toBe(true)
      expect(validateStringLength('a', 'Name', 2).errors).toEqual(['Name must be at least 2 characters'])
      expect(validateStringLength('abcdef', 'Name', undefined, 5).errors).toEqual(['Name must not exceed 5 characters'])
    })
  })

  describe('validateNumberRange', () => {
    it('checks min and max values', () => {
      expect(validateNumberRange(5, 'Qty', 1, 10).isValid).toBe(true)
      expect(validateNumberRange(0, 'Qty', 1).errors).toEqual(['Qty must be at least 1'])
      expect(validateNumberRange(11, 'Qty', 1, 10).errors).toEqual(['Qty must not exceed 10'])
    })
  })

  describe('isPositiveNumber / isNonNegativeNumber', () => {
    it('should validate positive numbers', () => {
      expect(isPositiveNumber(123)).toBe(true)
      expect(isPositiveNumber(0.01)).toBe(true)
    })

    it('should reject zero, negative, NaN and non-numbers', () => {
      expect(isPositiveNumber(0)).toBe(false)
      expect(isPositiveNumber(-123)).toBe(false)
      expect(isPositiveNumber(NaN)).toBe(false)
      expect(isPositiveNumber('123' as unknown as number)).toBe(false)
    })

    it('treats zero as non-negative', () => {
      expect(isNonNegativeNumber(0)).toBe(true)
      expect(isNonNegativeNumber(-0.01)).toBe(false)
    })
  })

  describe('validateDateRange', () => {
    it('should accept dates inside the range', () => {
      const result = validateDateRange(new Date('2024-06-01'), 'Invoice date', new Date('2024-01-01'), new Date('2024-12-31'))
      expect(result).toEqual({ isValid: true, errors: [] })
    })

    it('should reject dates outside the range', () => {
      const before = validateDateRange('2023-12-31', 'Invoice date', '2024-01-01')
      expect(before.isValid).toBe(false)
      expect(before.errors).toEqual(['Invoice date must be on or after 2024-01-01'])
      const after = validateDateRange('2025-01-01', 'Invoice date', undefined, '2024-12-31')
      expect(after.errors).toEqual(['Invoice date must be on or before 2024-12-31'])
    })

    it('should accept the boundary dates', () => {
      const date = new Date('2024-01-01')
      expect(validateDateRange(date, 'Date', date, date).isValid).toBe(true)
    })

    it('should reject invalid dates', () => {
      expect(validateDateRange('nope', 'Date').errors).toEqual(['Date is not a valid date'])
    })
  })

  describe('isValidPercentage', () => {
    it('should validate percentages within 0-100', () => {
      expect(isValidPercentage(0)).toBe(true)
      expect(isValidPercentage(50)).toBe(true)
      expect(isValidPercentage(100)).toBe(true)
      expect(isValidPercentage(25.5)).toBe(true)
    })

    it('should reject percentages outside 0-100', () => {
      expect(isValidPercentage(-1)).toBe(false)
      expect(isValidPercentage(101)).toBe(false)
      expect(isValidPercentage(150)).toBe(false)
      expect(isValidPercentage(NaN)).toBe(false)
    })
  })

  describe('sanitisation', () => {
    it('collapses whitespace', () => {
      expect(sanitizeString('  a   b \n c  ')).toBe('a b c')
    })

    it('lower-cases valid emails and throws ValidationError for invalid ones', () => {
      expect(validateAndSanitizeEmail('  Test@Example.COM ')).toBe('test@example.com')
      expect(() => validateAndSanitizeEmail('bad')).toThrow(ValidationError)
    })
  })

  describe('validateProduct', () => {
    it('accepts a valid product', () => {
      expect(validateProduct({ sku: 'SKU-1', name: 'Rice', cost_price: 10, selling_price: 12, min_stock_level: 1, max_stock_level: 10 }).isValid).toBe(true)
    })

    it('reports every invalid field', () => {
      const result = validateProduct({ sku: 'bad sku', name: '   ', cost_price: 10, selling_price: 5, min_stock_level: 20, max_stock_level: 10 })
      expect(result.isValid).toBe(false)
      expect(result.errors).toEqual(expect.arrayContaining([
        'Invalid SKU format',
        'Product name cannot be empty',
        'Selling price should not be less than cost price',
        'Minimum stock level cannot exceed maximum stock level',
      ]))
    })
  })

  describe('validateOrder', () => {
    it('rejects delivery before order date, empty and bad items', () => {
      expect(validateOrder({ order_date: '2024-02-01', delivery_date: '2024-01-01' }).errors).toContain('Delivery date cannot be before order date')
      expect(validateOrder({ items: [] }).errors).toContain('Order must have at least one item')
      expect(validateOrder({ items: [{ quantity: 0, unit_price: -1 }] }).errors).toEqual([
        'Item 1: Quantity must be a positive number',
        'Item 1: Unit price must be a non-negative number',
      ])
    })

    it('accepts a valid order', () => {
      expect(validateOrder({ order_date: '2024-01-01', delivery_date: '2024-01-05', items: [{ quantity: 1, unit_price: 0 }] }).isValid).toBe(true)
    })
  })

  describe('validatePayment', () => {
    it('validates amount, date and method', () => {
      expect(validatePayment({ amount: 100, payment_date: '2024-01-01', payment_method: 'upi' }).isValid).toBe(true)
      const result = validatePayment({ amount: 0, payment_date: 'nope', payment_method: '  ' })
      expect(result.errors).toEqual(['Payment amount must be a positive number', 'Invalid payment date', 'Payment method cannot be empty'])
    })
  })

  describe('combineValidationResults / assertValid', () => {
    it('combines errors from several results', () => {
      const combined = combineValidationResults({ isValid: true, errors: [] }, { isValid: false, errors: ['a'] }, { isValid: false, errors: ['b'] })
      expect(combined).toEqual({ isValid: false, errors: ['a', 'b'] })
    })

    it('throws a ValidationError with context for invalid results', () => {
      expect(() => assertValid({ isValid: true, errors: [] })).not.toThrow()
      expect(() => assertValid({ isValid: false, errors: ['a', 'b'] }, 'Order')).toThrow('Order: a, b')
      try {
        assertValid({ isValid: false, errors: ['a'] })
      } catch (e: any) {
        expect(e).toBeInstanceOf(ValidationError)
        expect(e.details).toEqual({ errors: ['a'] })
      }
    })
  })
})
