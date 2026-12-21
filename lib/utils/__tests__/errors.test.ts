/**
 * Unit tests for error handling utilities
 * Tests custom error classes and error handling functions
 */
import {
  ApiError,
  ErrorCode,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  BusinessRuleError,
  NotConfiguredError,
  NotImplementedError,
  handleError,
  isOperationalError,
  formatErrorForClient,
  formatErrorForLogging,
  retryOperation,
} from '../errors'

describe('Error Utilities', () => {
  describe('ApiError', () => {
    it('should create error with message and code', () => {
      const error = new ApiError(ErrorCode.INVALID_INPUT, 'Test error')
      expect(error).toBeInstanceOf(Error)
      expect(error.message).toBe('Test error')
      expect(error.code).toBe('INVALID_INPUT')
      expect(error.name).toBe('ApiError')
      expect(error.statusCode).toBe(400)
      expect(error.isOperational).toBe(true)
    })

    it('should include details if provided', () => {
      const details = { field: 'email', value: 'invalid' }
      const error = new ApiError(ErrorCode.VALIDATION_ERROR, 'Test error', details)
      expect(error.details).toEqual(details)
    })

    it('should derive default status codes from the error code', () => {
      expect(new ApiError(ErrorCode.SESSION_EXPIRED, 'x').statusCode).toBe(401)
      expect(new ApiError(ErrorCode.ACCESS_DENIED, 'x').statusCode).toBe(403)
      expect(new ApiError(ErrorCode.NOT_FOUND, 'x').statusCode).toBe(404)
      expect(new ApiError(ErrorCode.CONSTRAINT_VIOLATION, 'x').statusCode).toBe(409)
      expect(new ApiError(ErrorCode.TIMEOUT, 'x').statusCode).toBe(408)
      expect(new ApiError(ErrorCode.NETWORK_ERROR, 'x').statusCode).toBe(502)
      expect(new ApiError(ErrorCode.NOT_CONFIGURED, 'x').statusCode).toBe(503)
      expect(new ApiError(ErrorCode.NOT_IMPLEMENTED, 'x').statusCode).toBe(501)
      expect(new ApiError(ErrorCode.DATABASE_ERROR, 'x').statusCode).toBe(500)
      expect(new ApiError(ErrorCode.DATABASE_ERROR, 'x', undefined, 418).statusCode).toBe(418)
    })

    it('should serialise to JSON without the stack', () => {
      const json = new ApiError(ErrorCode.CONFLICT, 'dup', { id: 1 }).toJSON()
      expect(json).toEqual({
        code: 'CONFLICT',
        message: 'dup',
        details: { id: 1 },
        timestamp: expect.any(String),
        statusCode: 409,
      })
    })
  })

  describe('ValidationError', () => {
    it('should create validation error', () => {
      const error = new ValidationError('Invalid input')
      expect(error).toBeInstanceOf(ApiError)
      expect(error.message).toBe('Invalid input')
      expect(error.code).toBe('VALIDATION_ERROR')
      expect(error.name).toBe('ValidationError')
      expect(error.statusCode).toBe(400)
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
      expect(error.statusCode).toBe(401)
    })

    it('should have a default message', () => {
      expect(new AuthenticationError().message).toBe('Authentication failed')
    })
  })

  describe('AuthorizationError', () => {
    it('should create authorization error', () => {
      const error = new AuthorizationError('Access denied')
      expect(error.message).toBe('Access denied')
      expect(error.code).toBe('AUTHORIZATION_ERROR')
      expect(error.name).toBe('AuthorizationError')
      expect(error.statusCode).toBe(403)
    })
  })

  describe('NotFoundError', () => {
    it('should create not found error', () => {
      const error = new NotFoundError('Resource')
      expect(error.message).toBe('Resource not found')
      expect(error.code).toBe('NOT_FOUND')
      expect(error.name).toBe('NotFoundError')
      expect(error.statusCode).toBe(404)
    })

    it('should include resource details', () => {
      const error = new NotFoundError('Product', '123')
      expect(error.message).toBe("Product with identifier '123' not found")
      expect(error.details).toEqual({ resource: 'Product', identifier: '123' })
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

  describe('BusinessRuleError / NotConfiguredError / NotImplementedError', () => {
    it('should carry their codes and status', () => {
      const b = new BusinessRuleError('rule')
      expect([b.code, b.statusCode, b.name]).toEqual(['BUSINESS_RULE_VIOLATION', 400, 'BusinessRuleError'])
      const c = new NotConfiguredError('gateway missing', { provider: 'x' })
      expect([c.code, c.statusCode, c.name]).toEqual(['NOT_CONFIGURED', 503, 'NotConfiguredError'])
      expect(c.details).toEqual({ provider: 'x' })
      const i = new NotImplementedError('todo')
      expect([i.code, i.statusCode, i.name]).toEqual(['NOT_IMPLEMENTED', 501, 'NotImplementedError'])
    })
  })

  describe('handleError', () => {
    it('should handle ApiError instances', () => {
      const error = new ValidationError('Invalid input')
      const result = handleError(error)
      expect(result).toBe(error)
      expect(result.code).toBe('VALIDATION_ERROR')
      expect(result.message).toBe('Invalid input')
    })

    it('should handle generic errors', () => {
      const error = new Error('Something went wrong')
      const result = handleError(error)
      expect(result.code).toBe('INTERNAL_ERROR')
      expect(result.message).toBe('Something went wrong')
      expect(result.isOperational).toBe(false)
    })

    it('should handle unknown errors', () => {
      const result = handleError('String error')
      expect(result.code).toBe('INTERNAL_ERROR')
      expect(result.message).toContain('error')
      expect(result.details).toEqual({ error: 'String error' })
    })
  })

  describe('isOperationalError', () => {
    it('distinguishes operational ApiErrors from programming errors', () => {
      expect(isOperationalError(new ValidationError('x'))).toBe(true)
      expect(isOperationalError(handleError(new Error('boom')))).toBe(false)
      expect(isOperationalError(new Error('boom'))).toBe(false)
    })
  })

  describe('formatErrorForClient', () => {
    it('should format error message for display', () => {
      const error = new ValidationError('Invalid email format')
      const formatted = formatErrorForClient(error)
      expect(formatted.message).toContain('Invalid email format')
      expect(formatted.code).toBe('VALIDATION_ERROR')
    })

    it('should include field information if available', () => {
      const error = new ValidationError('Required field', { field: 'email' })
      const formatted = formatErrorForClient(error)
      expect(formatted.details).toEqual({ field: 'email' })
    })

    it('should not expose internal details of generic errors', () => {
      const formatted = formatErrorForClient(new Error('db password is hunter2'))
      expect(formatted.code).toBe('INTERNAL_ERROR')
      expect(formatted.message).toBe('An unexpected error occurred')
      expect(JSON.stringify(formatted)).not.toContain('hunter2')
    })
  })

  describe('formatErrorForLogging', () => {
    it('includes code, details and stack for ApiError', () => {
      const logged = formatErrorForLogging(new ConflictError('dup', { id: 1 }))
      expect(logged).toMatchObject({ code: 'CONFLICT', message: 'dup', details: { id: 1 }, statusCode: 409 })
      expect(logged.stack).toEqual(expect.any(String))
    })

    it('handles generic errors and non-errors', () => {
      expect(formatErrorForLogging(new Error('Generic error'))).toMatchObject({ name: 'Error', message: 'Generic error' })
      expect(formatErrorForLogging(42)).toEqual({ error: '42' })
    })
  })

  describe('retryOperation', () => {
    it('retries non-operational failures and returns the eventual result', async () => {
      const op = jest
        .fn()
        .mockRejectedValueOnce(new Error('transient'))
        .mockResolvedValueOnce('ok')
      await expect(retryOperation(op, 3, 0)).resolves.toBe('ok')
      expect(op).toHaveBeenCalledTimes(2)
    })

    it('does not retry operational errors', async () => {
      const op = jest.fn().mockRejectedValue(new ValidationError('bad'))
      await expect(retryOperation(op, 3, 0)).rejects.toThrow('bad')
      expect(op).toHaveBeenCalledTimes(1)
    })

    it('throws the last error after exhausting retries', async () => {
      const op = jest.fn().mockRejectedValue(new Error('down'))
      await expect(retryOperation(op, 2, 0)).rejects.toThrow('down')
      expect(op).toHaveBeenCalledTimes(2)
    })
  })
})
