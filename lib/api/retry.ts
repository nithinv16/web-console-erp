/**
 * API Retry Logic
 * 
 * Provides automatic retry logic for failed API requests
 * Implements exponential backoff and configurable retry strategies
 */

import { ApiError, ErrorCode } from '@/types/api'

/**
 * Retry configuration
 */
export interface RetryConfig {
  maxRetries?: number
  initialDelay?: number
  maxDelay?: number
  backoffMultiplier?: number
  retryableErrors?: ErrorCode[]
  retryableStatusCodes?: number[]
  onRetry?: (attempt: number, error: any) => void
  enableLogging?: boolean
}

/**
 * Retry context for tracking attempts
 */
export interface RetryContext {
  attempt: number
  maxRetries: number
  lastError?: any
  totalDelay: number
}

/**
 * Default retryable error codes
 */
const DEFAULT_RETRYABLE_ERRORS: ErrorCode[] = [
  ErrorCode.INTERNAL_ERROR,
  ErrorCode.DATABASE_ERROR,
  ErrorCode.EXTERNAL_SERVICE_ERROR
]

/**
 * Default retryable HTTP status codes
 */
const DEFAULT_RETRYABLE_STATUS_CODES = [
  408, // Request Timeout
  429, // Too Many Requests
  500, // Internal Server Error
  502, // Bad Gateway
  503, // Service Unavailable
  504  // Gateway Timeout
]

/**
 * Retry Manager
 */
export class RetryManager {
  private config: Required<RetryConfig>

  constructor(config: RetryConfig = {}) {
    this.config = {
      maxRetries: config.maxRetries ?? 3,
      initialDelay: config.initialDelay ?? 1000, // 1 second
      maxDelay: config.maxDelay ?? 30000, // 30 seconds
      backoffMultiplier: config.backoffMultiplier ?? 2,
      retryableErrors: config.retryableErrors ?? DEFAULT_RETRYABLE_ERRORS,
      retryableStatusCodes: config.retryableStatusCodes ?? DEFAULT_RETRYABLE_STATUS_CODES,
      onRetry: config.onRetry ?? (() => {}),
      enableLogging: config.enableLogging ?? true
    }
  }

  /**
   * Execute a function with retry logic
   */
  async execute<T>(
    fn: () => Promise<T>,
    context?: Partial<RetryConfig>
  ): Promise<T> {
    const config = { ...this.config, ...context }
    const retryContext: RetryContext = {
      attempt: 0,
      maxRetries: config.maxRetries,
      totalDelay: 0
    }

    while (retryContext.attempt <= config.maxRetries) {
      try {
        if (retryContext.attempt > 0) {
          this.log('retry-attempt', retryContext)
        }

        const result = await fn()
        
        if (retryContext.attempt > 0) {
          this.log('retry-success', retryContext)
        }

        return result
      } catch (error) {
        retryContext.lastError = error
        retryContext.attempt++

        // Check if we should retry
        if (!this.shouldRetry(error, retryContext, config)) {
          this.log('retry-exhausted', retryContext)
          throw error
        }

        // Calculate delay with exponential backoff
        const delay = this.calculateDelay(retryContext.attempt, config)
        retryContext.totalDelay += delay

        this.log('retry-scheduled', { ...retryContext, delay })

        // Call retry callback
        config.onRetry(retryContext.attempt, error)

        // Wait before retrying
        await this.sleep(delay)
      }
    }

    // Should never reach here, but TypeScript needs it
    throw retryContext.lastError
  }

  /**
   * Determine if an error should be retried
   */
  private shouldRetry(
    error: any,
    context: RetryContext,
    config: Required<RetryConfig>
  ): boolean {
    // No more retries left
    if (context.attempt > config.maxRetries) {
      return false
    }

    // Check if it's an ApiError with retryable code
    if (this.isApiError(error)) {
      return config.retryableErrors.includes(error.code)
    }

    // Check if it's an HTTP error with retryable status
    if (this.hasStatusCode(error)) {
      return config.retryableStatusCodes.includes(error.status)
    }

    // Check for network errors
    if (this.isNetworkError(error)) {
      return true
    }

    // Default: don't retry unknown errors
    return false
  }

  /**
   * Calculate delay for next retry using exponential backoff
   */
  private calculateDelay(attempt: number, config: Required<RetryConfig>): number {
    const exponentialDelay = config.initialDelay * Math.pow(config.backoffMultiplier, attempt - 1)
    
    // Add jitter (random variation) to prevent thundering herd
    const jitter = Math.random() * 0.3 * exponentialDelay
    
    const delay = exponentialDelay + jitter
    
    // Cap at max delay
    return Math.min(delay, config.maxDelay)
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * Check if error is an ApiError
   */
  private isApiError(error: any): error is ApiError {
    return (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      'message' in error
    )
  }

  /**
   * Check if error has HTTP status code
   */
  private hasStatusCode(error: any): error is { status: number } {
    return error && typeof error === 'object' && 'status' in error
  }

  /**
   * Check if error is a network error
   */
  private isNetworkError(error: any): boolean {
    if (error instanceof Error) {
      const message = error.message.toLowerCase()
      return (
        message.includes('network') ||
        message.includes('fetch') ||
        message.includes('timeout') ||
        message.includes('connection')
      )
    }
    return false
  }

  /**
   * Log retry operations
   */
  private log(operation: string, context: any): void {
    if (this.config.enableLogging) {
      console.log(`[Retry ${operation}]`, context)
    }
  }
}

/**
 * Retry with exponential backoff (convenience function)
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  config?: RetryConfig
): Promise<T> {
  const manager = new RetryManager(config)
  return manager.execute(fn)
}

/**
 * Retry decorator for class methods
 */
export function Retry(config?: RetryConfig) {
  return function (
    target: any,
    propertyKey: string,
    descriptor: PropertyDescriptor
  ) {
    const originalMethod = descriptor.value

    descriptor.value = async function (...args: any[]) {
      return withRetry(() => originalMethod.apply(this, args), config)
    }

    return descriptor
  }
}

/**
 * Circuit breaker pattern for preventing cascading failures
 */
export class CircuitBreaker {
  private failures: number = 0
  private lastFailureTime: number = 0
  private state: 'closed' | 'open' | 'half-open' = 'closed'
  
  constructor(
    private threshold: number = 5,
    private timeout: number = 60000, // 1 minute
    private enableLogging: boolean = true
  ) {}

  /**
   * Execute function with circuit breaker protection
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    // Check if circuit is open
    if (this.state === 'open') {
      const timeSinceFailure = Date.now() - this.lastFailureTime
      
      if (timeSinceFailure < this.timeout) {
        this.log('circuit-open', { failures: this.failures })
        throw new Error('Circuit breaker is open')
      }
      
      // Try half-open state
      this.state = 'half-open'
      this.log('circuit-half-open')
    }

    try {
      const result = await fn()
      
      // Success - reset circuit
      if (this.state === 'half-open') {
        this.state = 'closed'
        this.failures = 0
        this.log('circuit-closed')
      }
      
      return result
    } catch (error) {
      this.failures++
      this.lastFailureTime = Date.now()
      
      // Open circuit if threshold exceeded
      if (this.failures >= this.threshold) {
        this.state = 'open'
        this.log('circuit-opened', { failures: this.failures })
      }
      
      throw error
    }
  }

  /**
   * Get current circuit state
   */
  getState(): { state: string; failures: number } {
    return {
      state: this.state,
      failures: this.failures
    }
  }

  /**
   * Reset circuit breaker
   */
  reset(): void {
    this.state = 'closed'
    this.failures = 0
    this.lastFailureTime = 0
    this.log('circuit-reset')
  }

  /**
   * Log circuit breaker operations
   */
  private log(operation: string, context?: any): void {
    if (this.enableLogging) {
      console.log(`[CircuitBreaker ${operation}]`, context || '')
    }
  }
}

/**
 * Singleton instances
 */
let retryManager: RetryManager | null = null
let circuitBreaker: CircuitBreaker | null = null

/**
 * Get or create retry manager instance
 */
export const getRetryManager = (config?: RetryConfig): RetryManager => {
  if (!retryManager) {
    retryManager = new RetryManager(config)
  }
  return retryManager
}

/**
 * Get or create circuit breaker instance
 */
export const getCircuitBreaker = (
  threshold?: number,
  timeout?: number
): CircuitBreaker => {
  if (!circuitBreaker) {
    circuitBreaker = new CircuitBreaker(threshold, timeout)
  }
  return circuitBreaker
}
