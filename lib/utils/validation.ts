/**
 * Common validation utilities for the ERP system
 * Provides reusable validation functions for various data types
 */

import { ValidationError } from './errors'

/**
 * Validation result type
 */
export interface ValidationResult {
  isValid: boolean
  errors: string[]
}

/**
 * Email validation
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

/**
 * Phone number validation (Indian format)
 */
export function isValidPhone(phone: string): boolean {
  // Supports formats: +91XXXXXXXXXX, 91XXXXXXXXXX, XXXXXXXXXX
  const phoneRegex = /^(\+91|91)?[6-9]\d{9}$/
  return phoneRegex.test(phone.replace(/[\s-]/g, ''))
}

/**
 * GST number validation (Indian)
 */
export function isValidGST(gst: string): boolean {
  // Format: 22AAAAA0000A1Z5
  const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/
  return gstRegex.test(gst)
}

/**
 * PAN number validation (Indian)
 */
export function isValidPAN(pan: string): boolean {
  // Format: AAAAA9999A
  const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/
  return panRegex.test(pan)
}

/**
 * Validate required fields
 */
export function validateRequired(
  data: Record<string, any>,
  requiredFields: string[]
): ValidationResult {
  const errors: string[] = []

  requiredFields.forEach((field) => {
    const value = data[field]
    if (value === undefined || value === null || value === '') {
      errors.push(`${field} is required`)
    }
  })

  return {
    isValid: errors.length === 0,
    errors,
  }
}

/**
 * Validate string length
 */
export function validateStringLength(
  value: string,
  fieldName: string,
  min?: number,
  max?: number
): ValidationResult {
  const errors: string[] = []

  if (min !== undefined && value.length < min) {
    errors.push(`${fieldName} must be at least ${min} characters`)
  }

  if (max !== undefined && value.length > max) {
    errors.push(`${fieldName} must not exceed ${max} characters`)
  }

  return {
    isValid: errors.length === 0,
    errors,
  }
}

/**
 * Validate number range
 */
export function validateNumberRange(
  value: number,
  fieldName: string,
  min?: number,
  max?: number
): ValidationResult {
  const errors: string[] = []

  if (min !== undefined && value < min) {
    errors.push(`${fieldName} must be at least ${min}`)
  }

  if (max !== undefined && value > max) {
    errors.push(`${fieldName} must not exceed ${max}`)
  }

  return {
    isValid: errors.length === 0,
    errors,
  }
}

/**
 * Validate date range
 */
export function validateDateRange(
  date: Date | string,
  fieldName: string,
  minDate?: Date | string,
  maxDate?: Date | string
): ValidationResult {
  const errors: string[] = []
  const dateObj = typeof date === 'string' ? new Date(date) : date

  if (isNaN(dateObj.getTime())) {
    errors.push(`${fieldName} is not a valid date`)
    return { isValid: false, errors }
  }

  if (minDate) {
    const minDateObj = typeof minDate === 'string' ? new Date(minDate) : minDate
    if (dateObj < minDateObj) {
      errors.push(`${fieldName} must be on or after ${minDateObj.toISOString().split('T')[0]}`)
    }
  }

  if (maxDate) {
    const maxDateObj = typeof maxDate === 'string' ? new Date(maxDate) : maxDate
    if (dateObj > maxDateObj) {
      errors.push(`${fieldName} must be on or before ${maxDateObj.toISOString().split('T')[0]}`)
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  }
}

/**
 * Validate positive number
 */
export function isPositiveNumber(value: number): boolean {
  return typeof value === 'number' && !isNaN(value) && value > 0
}

/**
 * Validate non-negative number
 */
export function isNonNegativeNumber(value: number): boolean {
  return typeof value === 'number' && !isNaN(value) && value >= 0
}

/**
 * Validate UUID format
 */
export function isValidUUID(uuid: string): boolean {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  return uuidRegex.test(uuid)
}

/**
 * Validate URL format
 */
export function isValidURL(url: string): boolean {
  try {
    new URL(url)
    return true
  } catch {
    return false
  }
}

/**
 * Validate barcode format
 */
export function isValidBarcode(barcode: string): boolean {
  // Supports EAN-13, UPC-A, Code-128
  const barcodeRegex = /^[0-9]{8,14}$/
  return barcodeRegex.test(barcode)
}

/**
 * Validate SKU format
 */
export function isValidSKU(sku: string): boolean {
  // Alphanumeric with hyphens and underscores
  const skuRegex = /^[A-Z0-9_-]+$/i
  return skuRegex.test(sku)
}

/**
 * Validate percentage (0-100)
 */
export function isValidPercentage(value: number): boolean {
  return typeof value === 'number' && !isNaN(value) && value >= 0 && value <= 100
}

/**
 * Validate credit card number (Luhn algorithm)
 */
export function isValidCreditCard(cardNumber: string): boolean {
  const cleaned = cardNumber.replace(/\s/g, '')
  if (!/^\d+$/.test(cleaned)) return false

  let sum = 0
  let isEven = false

  for (let i = cleaned.length - 1; i >= 0; i--) {
    let digit = parseInt(cleaned[i], 10)

    if (isEven) {
      digit *= 2
      if (digit > 9) digit -= 9
    }

    sum += digit
    isEven = !isEven
  }

  return sum % 10 === 0
}

/**
 * Validate IFSC code (Indian bank code)
 */
export function isValidIFSC(ifsc: string): boolean {
  // Format: ABCD0123456
  const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/
  return ifscRegex.test(ifsc)
}

/**
 * Sanitize string input
 */
export function sanitizeString(input: string): string {
  return input.trim().replace(/\s+/g, ' ')
}

/**
 * Validate and sanitize email
 */
export function validateAndSanitizeEmail(email: string): string {
  const sanitized = email.trim().toLowerCase()
  if (!isValidEmail(sanitized)) {
    throw new ValidationError('Invalid email format', { email })
  }
  return sanitized
}

/**
 * Validate product data
 */
export function validateProduct(product: {
  sku?: string
  name?: string
  cost_price?: number
  selling_price?: number
  min_stock_level?: number
  max_stock_level?: number
}): ValidationResult {
  const errors: string[] = []

  if (product.sku && !isValidSKU(product.sku)) {
    errors.push('Invalid SKU format')
  }

  if (product.name && product.name.trim().length === 0) {
    errors.push('Product name cannot be empty')
  }

  if (product.cost_price !== undefined && !isNonNegativeNumber(product.cost_price)) {
    errors.push('Cost price must be a non-negative number')
  }

  if (product.selling_price !== undefined && !isNonNegativeNumber(product.selling_price)) {
    errors.push('Selling price must be a non-negative number')
  }

  if (
    product.cost_price !== undefined &&
    product.selling_price !== undefined &&
    product.selling_price < product.cost_price
  ) {
    errors.push('Selling price should not be less than cost price')
  }

  if (product.min_stock_level !== undefined && !isNonNegativeNumber(product.min_stock_level)) {
    errors.push('Minimum stock level must be a non-negative number')
  }

  if (product.max_stock_level !== undefined && !isPositiveNumber(product.max_stock_level)) {
    errors.push('Maximum stock level must be a positive number')
  }

  if (
    product.min_stock_level !== undefined &&
    product.max_stock_level !== undefined &&
    product.min_stock_level > product.max_stock_level
  ) {
    errors.push('Minimum stock level cannot exceed maximum stock level')
  }

  return {
    isValid: errors.length === 0,
    errors,
  }
}

/**
 * Validate order data
 */
export function validateOrder(order: {
  order_date?: string | Date
  delivery_date?: string | Date
  items?: Array<{ quantity: number; unit_price: number }>
}): ValidationResult {
  const errors: string[] = []

  if (order.order_date) {
    const orderDate = typeof order.order_date === 'string' ? new Date(order.order_date) : order.order_date
    if (isNaN(orderDate.getTime())) {
      errors.push('Invalid order date')
    }
  }

  if (order.delivery_date && order.order_date) {
    const orderDate = typeof order.order_date === 'string' ? new Date(order.order_date) : order.order_date
    const deliveryDate = typeof order.delivery_date === 'string' ? new Date(order.delivery_date) : order.delivery_date
    
    if (!isNaN(deliveryDate.getTime()) && deliveryDate < orderDate) {
      errors.push('Delivery date cannot be before order date')
    }
  }

  if (order.items) {
    if (order.items.length === 0) {
      errors.push('Order must have at least one item')
    }

    order.items.forEach((item, index) => {
      if (!isPositiveNumber(item.quantity)) {
        errors.push(`Item ${index + 1}: Quantity must be a positive number`)
      }
      if (!isNonNegativeNumber(item.unit_price)) {
        errors.push(`Item ${index + 1}: Unit price must be a non-negative number`)
      }
    })
  }

  return {
    isValid: errors.length === 0,
    errors,
  }
}

/**
 * Validate payment data
 */
export function validatePayment(payment: {
  amount?: number
  payment_date?: string | Date
  payment_method?: string
}): ValidationResult {
  const errors: string[] = []

  if (payment.amount !== undefined && !isPositiveNumber(payment.amount)) {
    errors.push('Payment amount must be a positive number')
  }

  if (payment.payment_date) {
    const paymentDate = typeof payment.payment_date === 'string' ? new Date(payment.payment_date) : payment.payment_date
    if (isNaN(paymentDate.getTime())) {
      errors.push('Invalid payment date')
    }
  }

  if (payment.payment_method && payment.payment_method.trim().length === 0) {
    errors.push('Payment method cannot be empty')
  }

  return {
    isValid: errors.length === 0,
    errors,
  }
}

/**
 * Combine multiple validation results
 */
export function combineValidationResults(...results: ValidationResult[]): ValidationResult {
  const allErrors = results.flatMap((result) => result.errors)
  return {
    isValid: allErrors.length === 0,
    errors: allErrors,
  }
}

/**
 * Throw validation error if validation fails
 */
export function assertValid(result: ValidationResult, context?: string): void {
  if (!result.isValid) {
    throw new ValidationError(
      context ? `${context}: ${result.errors.join(', ')}` : result.errors.join(', '),
      { errors: result.errors }
    )
  }
}
