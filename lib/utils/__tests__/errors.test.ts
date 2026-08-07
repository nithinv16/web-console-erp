/**
 * Unit tests for error handling utilities
 * Tests custom error classes and error handling functions
 */

import {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  handleError,
  formatErrorMessage,
} from '../errors'

describe('Error Utilities', () => {
  describe('AppError', () => {
    it('should create error with message and code', () => {
      const error = new AppError('Test error', 'TEST_ERROR')
      expect(error.message).toBe('Test error')
      expect(error.code).toBe('TEST_ERROR')
      expect(error.name).toBe('AppError')
    })

    it('should include details if provided', () => {
      const details = { field: 'email', value: 'invalid' }
      const error = new AppError('Test error', 'TEST_ERROR', details)
      expect(error.details).toEqual(details)
    })
  })

  describe('ValidationError', () => {
    it('should create validation error', () => {
      const error = new ValidationError('Invalid input')
      expect(error.message).toBe('Invalid input')
      expect(error.code).toBe('VALIDATION_ERROR')
      expect(error.name).toBe('ValidationError')
    })

    it('should include field details', () => {
      const details = { field: 'email', constraint: 'format' }
      const error = new ValidationError('Invalid email', details)
      expect(error.details).toEqual(details)
    })
  })

  describe('AuthenticationError', () => {
    it('should create authentication error', () => {
      const error = new AuthenticationError('Invalid credentials')
      expect(error.message).toBe('Invalid credentials')
      expect(error.code).toBe('AUTHENTICATION_ERROR')
      expect(error.name).toBe('AuthenticationError')
    })
  })

  describe('AuthorizationError', () => {
    it('should create authorization error', () => {
      const error = new AuthorizationError('Access denied')
      expect(error.message).toBe('Access denied')
      expect(error.code).toBe('AUTHORIZATION_ERROR')
      expect(error.name).toBe('AuthorizationError')
    })
  })

  describe('NotFoundError', () => {
    it('should create not found error', () => {
      const error = new NotFoundError('Resource not found')
      expect(error.message).toBe('Resource not found')
      expect(error.code).toBe('NOT_FOUND')
      expect(error.name).toBe('NotFoundError')
    })

    it('should include resource details', () => {
      const details = { resource: 'Product', id: '123' }
      const error = new NotFoundError('Product not found', details)
      expect(error.details).toEqual(details)
    })
  })

  describe('ConflictError', () => {
    it('should create conflict error', () => {
      const error = new ConflictError('Resource already exists')
      expect(error.message).toBe('Resource already exists')
      expect(error.code).toBe('CONFLICT')
      expect(error.name).toBe('ConflictError')
    })
  })

  describe('handleError', () => {
    it('should handle AppError instances', () => {
      const error = new ValidationError('Invalid input')
      const result = handleError(error)
      expect(result.code).toBe('VALIDATION_ERROR')
      expect(result.message).toBe('Invalid input')
    })

    it('should handle generic errors', () => {
      const error = new Error('Something went wrong')
      const result = handleError(error)
      expect(result.code).toBe('INTERNAL_ERROR')
      expect(result.message).toBe('Something went wrong')
    })

    it('should handle unknown errors', () => {
      const result = handleError('String error')
      expect(result.code).toBe('INTERNAL_ERROR')
      expect(result.message).toContain('error')
    })
  })

  describe('formatErrorMessage', () => {
    it('should format error message for display', () => {
      const error = new ValidationError('Invalid email format')
      const message = formatErrorMessage(error)
      expect(message).toContain('Invalid email format')
    })

    it('should include field information if available', () => {
      const error = new ValidationError('Required field', { field: 'email' })
      const message = formatErrorMessage(error)
      expect(message).toContain('email')
    })

    it('should handle generic errors', () => {
      const error = new Error('Generic error')
      const message = formatErrorMessage(error)
      expect(message).toBe('Generic error')
    })
  })
})
