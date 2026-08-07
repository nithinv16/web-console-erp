/**
 * API Interceptors
 * 
 * Provides request and response interceptors for API calls
 * Handles logging, error transformation, and common processing
 */

import { ApiError, ErrorCode } from '@/types/api'
import { PostgrestError } from '@supabase/supabase-js'

/**
 * Request interceptor configuration
 */
export interface RequestInterceptorConfig {
  enableLogging?: boolean
  enableTiming?: boolean
  customHeaders?: Record<string, string>
}

/**
 * Response interceptor configuration
 */
export interface ResponseInterceptorConfig {
  enableLogging?: boolean
  transformErrors?: boolean
}

/**
 * Request context for tracking
 */
export interface RequestContext {
  id: string
  method: string
  resource: string
  startTime: number
  metadata?: Record<string, any>
}

/**
 * Request Interceptor
 * Processes outgoing requests before they are sent
 */
export class RequestInterceptor {
  private config: RequestInterceptorConfig
  private activeRequests: Map<string, RequestContext>

  constructor(config: RequestInterceptorConfig = {}) {
    this.config = {
      enableLogging: true,
      enableTiming: true,
      ...config
    }
    this.activeRequests = new Map()
  }

  /**
   * Process a request before it's sent
   */
  async process(
    method: string,
    resource: string,
    params?: any
  ): Promise<RequestContext> {
    const requestId = this.generateRequestId()
    const context: RequestContext = {
      id: requestId,
      method,
      resource,
      startTime: Date.now(),
      metadata: params
    }

    this.activeRequests.set(requestId, context)

    if (this.config.enableLogging) {
      console.log(`[API Request] ${method} ${resource}`, {
        requestId,
        params: this.sanitizeParams(params)
      })
    }

    return context
  }

  /**
   * Complete a request and get timing information
   */
  complete(requestId: string): { duration: number } | null {
    const context = this.activeRequests.get(requestId)
    if (!context) return null

    const duration = Date.now() - context.startTime
    this.activeRequests.delete(requestId)

    if (this.config.enableTiming) {
      console.log(`[API Timing] ${context.method} ${context.resource}: ${duration}ms`)
    }

    return { duration }
  }

  /**
   * Generate a unique request ID
   */
  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  /**
   * Sanitize parameters for logging (remove sensitive data)
   */
  private sanitizeParams(params: any): any {
    if (!params) return params

    const sensitiveKeys = ['password', 'token', 'secret', 'apiKey', 'api_key']
    const sanitized = { ...params }

    for (const key of sensitiveKeys) {
      if (key in sanitized) {
        sanitized[key] = '***REDACTED***'
      }
    }

    return sanitized
  }
}

/**
 * Response Interceptor
 * Processes responses before they are returned to the caller
 */
export class ResponseInterceptor {
  private config: ResponseInterceptorConfig

  constructor(config: ResponseInterceptorConfig = {}) {
    this.config = {
      enableLogging: true,
      transformErrors: true,
      ...config
    }
  }

  /**
   * Process a successful response
   */
  async processSuccess<T>(
    data: T,
    context?: RequestContext
  ): Promise<T> {
    if (this.config.enableLogging && context) {
      console.log(`[API Success] ${context.method} ${context.resource}`, {
        requestId: context.id,
        dataSize: this.getDataSize(data)
      })
    }

    return data
  }

  /**
   * Process an error response
   */
  async processError(
    error: any,
    context?: RequestContext
  ): Promise<never> {
    const apiError = this.config.transformErrors
      ? this.transformError(error)
      : error

    if (this.config.enableLogging && context) {
      console.error(`[API Error] ${context.method} ${context.resource}`, {
        requestId: context.id,
        error: apiError
      })
    }

    throw apiError
  }

  /**
   * Transform various error types into standardized ApiError
   */
  private transformError(error: any): ApiError {
    // Already an ApiError
    if (this.isApiError(error)) {
      return error
    }

    // Supabase PostgrestError
    if (this.isPostgrestError(error)) {
      return this.transformPostgrestError(error)
    }

    // Standard Error
    if (error instanceof Error) {
      return {
        code: ErrorCode.INTERNAL_ERROR,
        message: error.message,
        details: { stack: error.stack },
        timestamp: new Date().toISOString()
      }
    }

    // Unknown error
    return {
      code: ErrorCode.INTERNAL_ERROR,
      message: 'An unknown error occurred',
      details: { original: error },
      timestamp: new Date().toISOString()
    }
  }

  /**
   * Transform Supabase PostgrestError to ApiError
   */
  private transformPostgrestError(error: PostgrestError): ApiError {
    const errorCodeMap: Record<string, ErrorCode> = {
      '23505': ErrorCode.CONFLICT, // Unique violation
      '23503': ErrorCode.VALIDATION_ERROR, // Foreign key violation
      '42P01': ErrorCode.NOT_FOUND, // Table not found
      '42501': ErrorCode.AUTHORIZATION_ERROR, // Insufficient privilege
      'PGRST116': ErrorCode.NOT_FOUND, // Row not found
      'PGRST301': ErrorCode.VALIDATION_ERROR, // Invalid request
    }

    const code = errorCodeMap[error.code] || ErrorCode.DATABASE_ERROR

    return {
      code,
      message: error.message,
      details: {
        code: error.code,
        hint: error.hint,
        details: error.details
      },
      timestamp: new Date().toISOString()
    }
  }

  /**
   * Check if error is already an ApiError
   */
  private isApiError(error: any): error is ApiError {
    return (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      'message' in error &&
      'timestamp' in error
    )
  }

  /**
   * Check if error is a PostgrestError
   */
  private isPostgrestError(error: any): error is PostgrestError {
    return (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      'message' in error &&
      'details' in error
    )
  }

  /**
   * Get approximate size of data for logging
   */
  private getDataSize(data: any): string {
    try {
      const json = JSON.stringify(data)
      const bytes = new Blob([json]).size
      if (bytes < 1024) return `${bytes}B`
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)}KB`
      return `${(bytes / (1024 * 1024)).toFixed(2)}MB`
    } catch {
      return 'unknown'
    }
  }
}

/**
 * Singleton instances
 */
let requestInterceptor: RequestInterceptor | null = null
let responseInterceptor: ResponseInterceptor | null = null

/**
 * Get or create request interceptor instance
 */
export const getRequestInterceptor = (
  config?: RequestInterceptorConfig
): RequestInterceptor => {
  if (!requestInterceptor) {
    requestInterceptor = new RequestInterceptor(config)
  }
  return requestInterceptor
}

/**
 * Get or create response interceptor instance
 */
export const getResponseInterceptor = (
  config?: ResponseInterceptorConfig
): ResponseInterceptor => {
  if (!responseInterceptor) {
    responseInterceptor = new ResponseInterceptor(config)
  }
  return responseInterceptor
}

/**
 * Wrapper function to execute a request with interceptors
 */
export async function withInterceptors<T>(
  method: string,
  resource: string,
  requestFn: () => Promise<T>,
  params?: any
): Promise<T> {
  const reqInterceptor = getRequestInterceptor()
  const resInterceptor = getResponseInterceptor()

  const context = await reqInterceptor.process(method, resource, params)

  try {
    const result = await requestFn()
    reqInterceptor.complete(context.id)
    return await resInterceptor.processSuccess(result, context)
  } catch (error) {
    reqInterceptor.complete(context.id)
    return await resInterceptor.processError(error, context)
  }
}
