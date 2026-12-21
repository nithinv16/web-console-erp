/**
 * Error handling utilities for the ERP system
 * Provides structured error types and handling mechanisms
 */

export enum ErrorCode {
  // Validation errors
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  INVALID_INPUT = 'INVALID_INPUT',
  REQUIRED_FIELD_MISSING = 'REQUIRED_FIELD_MISSING',
  
  // Authentication errors
  AUTHENTICATION_ERROR = 'AUTHENTICATION_ERROR',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  SESSION_EXPIRED = 'SESSION_EXPIRED',
  TOKEN_INVALID = 'TOKEN_INVALID',
  
  // Authorization errors
  AUTHORIZATION_ERROR = 'AUTHORIZATION_ERROR',
  INSUFFICIENT_PERMISSIONS = 'INSUFFICIENT_PERMISSIONS',
  ACCESS_DENIED = 'ACCESS_DENIED',
  
  // Resource errors
  NOT_FOUND = 'NOT_FOUND',
  ALREADY_EXISTS = 'ALREADY_EXISTS',
  CONFLICT = 'CONFLICT',
  
  // Database errors
  DATABASE_ERROR = 'DATABASE_ERROR',
  QUERY_FAILED = 'QUERY_FAILED',
  TRANSACTION_FAILED = 'TRANSACTION_FAILED',
  CONSTRAINT_VIOLATION = 'CONSTRAINT_VIOLATION',
  
  // External service errors
  EXTERNAL_SERVICE_ERROR = 'EXTERNAL_SERVICE_ERROR',
  API_ERROR = 'API_ERROR',
  NETWORK_ERROR = 'NETWORK_ERROR',
  
  // Business logic errors
  BUSINESS_RULE_VIOLATION = 'BUSINESS_RULE_VIOLATION',
  INSUFFICIENT_STOCK = 'INSUFFICIENT_STOCK',
  CREDIT_LIMIT_EXCEEDED = 'CREDIT_LIMIT_EXCEEDED',
  INVALID_STATUS_TRANSITION = 'INVALID_STATUS_TRANSITION',
  
  // System errors
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
  TIMEOUT = 'TIMEOUT',
  // Integration errors
  /** A feature needs an external integration (credentials/config) that is not set up. */
  NOT_CONFIGURED = 'NOT_CONFIGURED',
  /** A feature is declared but has no real implementation yet. */
  NOT_IMPLEMENTED = 'NOT_IMPLEMENTED',
}

/**
 * Custom API Error class with structured error information
 */
export class ApiError extends Error {
  public readonly code: ErrorCode
  public readonly statusCode: number
  public readonly details?: Record<string, any>
  public readonly timestamp: string
  public readonly isOperational: boolean

  constructor(
    code: ErrorCode,
    message: string,
    details?: Record<string, any>,
    statusCode?: number,
    isOperational: boolean = true
  ) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.details = details
    this.timestamp = new Date().toISOString()
    this.isOperational = isOperational
    this.statusCode = statusCode || this.getDefaultStatusCode(code)

    // Maintains proper stack trace for where error was thrown
    Error.captureStackTrace(this, this.constructor)
  }

  private getDefaultStatusCode(code: ErrorCode): number {
    switch (code) {
      case ErrorCode.VALIDATION_ERROR:
      case ErrorCode.INVALID_INPUT:
      case ErrorCode.REQUIRED_FIELD_MISSING:
      case ErrorCode.BUSINESS_RULE_VIOLATION:
      case ErrorCode.INSUFFICIENT_STOCK:
      case ErrorCode.CREDIT_LIMIT_EXCEEDED:
      case ErrorCode.INVALID_STATUS_TRANSITION:
        return 400

      case ErrorCode.AUTHENTICATION_ERROR:
      case ErrorCode.INVALID_CREDENTIALS:
      case ErrorCode.SESSION_EXPIRED:
      case ErrorCode.TOKEN_INVALID:
        return 401

      case ErrorCode.AUTHORIZATION_ERROR:
      case ErrorCode.INSUFFICIENT_PERMISSIONS:
      case ErrorCode.ACCESS_DENIED:
        return 403

      case ErrorCode.NOT_FOUND:
        return 404

      case ErrorCode.ALREADY_EXISTS:
      case ErrorCode.CONFLICT:
      case ErrorCode.CONSTRAINT_VIOLATION:
        return 409

      case ErrorCode.TIMEOUT:
        return 408

      case ErrorCode.EXTERNAL_SERVICE_ERROR:
      case ErrorCode.API_ERROR:
      case ErrorCode.NETWORK_ERROR:
        return 502

      case ErrorCode.SERVICE_UNAVAILABLE:
      case ErrorCode.NOT_CONFIGURED:
        return 503
      case ErrorCode.NOT_IMPLEMENTED:
        return 501

      case ErrorCode.DATABASE_ERROR:
      case ErrorCode.QUERY_FAILED:
      case ErrorCode.TRANSACTION_FAILED:
      case ErrorCode.INTERNAL_ERROR:
      default:
        return 500
    }
  }

  toJSON() {
    return {
      code: this.code,
      message: this.message,
      details: this.details,
      timestamp: this.timestamp,
      statusCode: this.statusCode,
    }
  }
}

/**
 * Validation Error - for input validation failures
 */
export class ValidationError extends ApiError {
  constructor(message: string, details?: Record<string, any>) {
    super(ErrorCode.VALIDATION_ERROR, message, details, 400)
    this.name = 'ValidationError'
  }
}

/**
 * Authentication Error - for authentication failures
 */
export class AuthenticationError extends ApiError {
  constructor(message: string = 'Authentication failed', details?: Record<string, any>) {
    super(ErrorCode.AUTHENTICATION_ERROR, message, details, 401)
    this.name = 'AuthenticationError'
  }
}

/**
 * Authorization Error - for permission/access failures
 */
export class AuthorizationError extends ApiError {
  constructor(message: string = 'Access denied', details?: Record<string, any>) {
    super(ErrorCode.AUTHORIZATION_ERROR, message, details, 403)
    this.name = 'AuthorizationError'
  }
}

/**
 * Not Found Error - for missing resources
 */
export class NotFoundError extends ApiError {
  constructor(resource: string, identifier?: string) {
    const message = identifier
      ? `${resource} with identifier '${identifier}' not found`
      : `${resource} not found`
    super(ErrorCode.NOT_FOUND, message, { resource, identifier }, 404)
    this.name = 'NotFoundError'
  }
}

/**
 * Conflict Error - for resource conflicts
 */
export class ConflictError extends ApiError {
  constructor(message: string, details?: Record<string, any>) {
    super(ErrorCode.CONFLICT, message, details, 409)
    this.name = 'ConflictError'
  }
}

/**
 * Business Rule Violation Error - for business logic violations
 */
export class BusinessRuleError extends ApiError {
  constructor(message: string, details?: Record<string, any>) {
    super(ErrorCode.BUSINESS_RULE_VIOLATION, message, details, 400)
    this.name = 'BusinessRuleError'
  }
}

/**
 * Not Configured Error - an external integration (gateway, portal, email
 * provider, ...) required by this feature has not been configured. Thrown
 * instead of returning fabricated success/data.
 */
export class NotConfiguredError extends ApiError {
  constructor(message: string, details?: Record<string, any>) {
    super(ErrorCode.NOT_CONFIGURED, message, details, 503)
    this.name = 'NotConfiguredError'
  }
}
/**
 * Not Implemented Error - the operation has no real implementation.
 */
export class NotImplementedError extends ApiError {
  constructor(message: string, details?: Record<string, any>) {
    super(ErrorCode.NOT_IMPLEMENTED, message, details, 501)
    this.name = 'NotImplementedError'
  }
}
/**
 * Error handler utility function
 */
export function handleError(error: unknown): ApiError {
  // If it's already an ApiError, return it
  if (error instanceof ApiError) {
    return error
  }

  // If it's a standard Error, wrap it
  if (error instanceof Error) {
    return new ApiError(
      ErrorCode.INTERNAL_ERROR,
      error.message,
      { originalError: error.stack },
      500,
      false
    )
  }

  // For unknown error types
  return new ApiError(
    ErrorCode.INTERNAL_ERROR,
    'An unexpected error occurred',
    { error: String(error) },
    500,
    false
  )
}

/**
 * Check if error is operational (expected) or programming error
 */
export function isOperationalError(error: Error): boolean {
  if (error instanceof ApiError) {
    return error.isOperational
  }
  return false
}

/**
 * Format error for logging
 */
export function formatErrorForLogging(error: unknown): Record<string, any> {
  if (error instanceof ApiError) {
    return {
      code: error.code,
      message: error.message,
      details: error.details,
      timestamp: error.timestamp,
      statusCode: error.statusCode,
      stack: error.stack,
    }
  }

  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
    }
  }

  return {
    error: String(error),
  }
}

/**
 * Format error for client response
 */
export function formatErrorForClient(error: unknown): {
  code: string
  message: string
  details?: Record<string, any>
  timestamp: string
} {
  if (error instanceof ApiError) {
    return {
      code: error.code,
      message: error.message,
      details: error.details,
      timestamp: error.timestamp,
    }
  }

  // Don't expose internal error details to client
  return {
    code: ErrorCode.INTERNAL_ERROR,
    message: 'An unexpected error occurred',
    timestamp: new Date().toISOString(),
  }
}

/**
 * Retry utility for operations that might fail temporarily
 */
export async function retryOperation<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  delayMs: number = 1000
): Promise<T> {
  let lastError: Error | undefined

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation()
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error))

      // Don't retry operational errors
      if (error instanceof ApiError && error.isOperational) {
        throw error
      }

      // If this was the last attempt, throw the error
      if (attempt === maxRetries) {
        throw lastError
      }

      // Wait before retrying
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt))
    }
  }

  throw lastError || new Error('Operation failed after retries')
}
