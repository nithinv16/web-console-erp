// @ts-nocheck
/**
 * AI Error Handler
 * 
 * Provides robust error handling and retry logic for AWS AI services
 * Implements fallback mechanisms and circuit breaker pattern
 */

export interface RetryConfig {
  maxRetries: number;
  initialDelay: number;
  backoffMultiplier: number;
  maxDelay: number;
  retryableErrors: string[];
  retryableStatusCodes: number[];
}

export interface FallbackConfig {
  enableFallback: boolean;
  fallbackService?: any;
  fallbackTimeout?: number;
}

export interface CircuitBreakerConfig {
  enabled: boolean;
  failureThreshold: number;
  resetTimeout: number;
  monitoringPeriod: number;
}

export interface ErrorContext {
  service: string;
  operation: string;
  attempt: number;
  timestamp: number;
  userId?: string;
  tenantId?: string;
}

export interface AIError extends Error {
  code?: string;
  statusCode?: number;
  retryable: boolean;
  context?: ErrorContext;
}

/**
 * Circuit breaker state
 */
enum CircuitState {
  CLOSED = 'CLOSED',     // Normal operation
  OPEN = 'OPEN',         // Failing, reject requests
  HALF_OPEN = 'HALF_OPEN' // Testing if service recovered
}

/**
 * Circuit breaker for preventing cascading failures
 */
class CircuitBreaker {
  private state: CircuitState = CircuitState.CLOSED;
  private failureCount: number = 0;
  private lastFailureTime: number = 0;
  private successCount: number = 0;
  private config: Required<CircuitBreakerConfig>;

  constructor(config: CircuitBreakerConfig) {
    this.config = {
      enabled: config.enabled,
      failureThreshold: config.failureThreshold || 5,
      resetTimeout: config.resetTimeout || 60000, // 1 minute
      monitoringPeriod: config.monitoringPeriod || 300000, // 5 minutes
    };
  }

  /**
   * Check if request should be allowed
   */
  allowRequest(): boolean {
    if (!this.config.enabled) return true;

    const now = Date.now();

    switch (this.state) {
      case CircuitState.CLOSED:
        return true;

      case CircuitState.OPEN:
        // Check if enough time has passed to try again
        if (now - this.lastFailureTime >= this.config.resetTimeout) {
          this.state = CircuitState.HALF_OPEN;
          this.successCount = 0;
          return true;
        }
        return false;

      case CircuitState.HALF_OPEN:
        // Allow limited requests to test if service recovered
        return true;

      default:
        return true;
    }
  }

  /**
   * Record successful request
   */
  recordSuccess(): void {
    if (!this.config.enabled) return;

    this.failureCount = 0;

    if (this.state === CircuitState.HALF_OPEN) {
      this.successCount++;
      // If we get enough successes, close the circuit
      if (this.successCount >= 3) {
        this.state = CircuitState.CLOSED;
        console.log('[CircuitBreaker] Circuit closed - service recovered');
      }
    }
  }

  /**
   * Record failed request
   */
  recordFailure(): void {
    if (!this.config.enabled) return;

    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.state === CircuitState.HALF_OPEN) {
      // If we fail in half-open state, go back to open
      this.state = CircuitState.OPEN;
      console.warn('[CircuitBreaker] Circuit opened - service still failing');
    } else if (this.failureCount >= this.config.failureThreshold) {
      // If we exceed threshold, open the circuit
      this.state = CircuitState.OPEN;
      console.warn(
        `[CircuitBreaker] Circuit opened - ${this.failureCount} failures exceeded threshold`
      );
    }
  }

  /**
   * Get current state
   */
  getState(): CircuitState {
    return this.state;
  }

  /**
   * Reset circuit breaker
   */
  reset(): void {
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = 0;
  }
}

/**
 * AI Error Handler with retry logic and fallback
 */
export class AIErrorHandler {
  private retryConfig: Required<RetryConfig>;
  private fallbackConfig: Required<FallbackConfig>;
  private circuitBreakers: Map<string, CircuitBreaker>;

  constructor(
    retryConfig: Partial<RetryConfig> = {},
    fallbackConfig: Partial<FallbackConfig> = {},
    circuitBreakerConfig: CircuitBreakerConfig = { enabled: true, failureThreshold: 5, resetTimeout: 60000, monitoringPeriod: 300000 }
  ) {
    this.retryConfig = {
      maxRetries: retryConfig.maxRetries || 3,
      initialDelay: retryConfig.initialDelay || 1000,
      backoffMultiplier: retryConfig.backoffMultiplier || 2,
      maxDelay: retryConfig.maxDelay || 30000,
      retryableErrors: retryConfig.retryableErrors || [
        'ThrottlingException',
        'TooManyRequestsException',
        'ServiceUnavailable',
        'InternalServerError',
        'RequestTimeout',
        'NetworkingError',
        'ECONNRESET',
        'ETIMEDOUT',
        'ENOTFOUND',
      ],
      retryableStatusCodes: retryConfig.retryableStatusCodes || [
        408, // Request Timeout
        429, // Too Many Requests
        500, // Internal Server Error
        502, // Bad Gateway
        503, // Service Unavailable
        504, // Gateway Timeout
      ],
    };

    this.fallbackConfig = {
      enableFallback: fallbackConfig.enableFallback ?? true,
      fallbackService: fallbackConfig.fallbackService,
      fallbackTimeout: fallbackConfig.fallbackTimeout || 5000,
    };

    this.circuitBreakers = new Map();
  }

  /**
   * Execute operation with retry logic and fallback
   */
  async executeWithRetry<T>(
    primaryFn: () => Promise<T>,
    context: ErrorContext,
    fallbackFn?: () => Promise<T>
  ): Promise<T> {
    const serviceKey = `${context.service}:${context.operation}`;
    
    // Get or create circuit breaker for this service
    let circuitBreaker = this.circuitBreakers.get(serviceKey);
    if (!circuitBreaker) {
      circuitBreaker = new CircuitBreaker({
        enabled: true,
        failureThreshold: 5,
        resetTimeout: 60000,
        monitoringPeriod: 300000,
      });
      this.circuitBreakers.set(serviceKey, circuitBreaker);
    }

    // Check circuit breaker
    if (!circuitBreaker.allowRequest()) {
      console.warn(
        `[AIErrorHandler] Circuit breaker is OPEN for ${serviceKey}, using fallback`
      );
      
      if (fallbackFn && this.fallbackConfig.enableFallback) {
        return await this.executeFallback(fallbackFn, context);
      }
      
      throw this.createError(
        'Service temporarily unavailable due to repeated failures',
        'CircuitBreakerOpen',
        503,
        false,
        context
      );
    }

    // Try primary function with retries
    let lastError: AIError | undefined;

    for (let attempt = 1; attempt <= this.retryConfig.maxRetries; attempt++) {
      try {
        const result = await primaryFn();
        circuitBreaker.recordSuccess();
        return result;
      } catch (error) {
        lastError = this.normalizeError(error, context);
        lastError.context = { ...context, attempt };

        // Check if error is retryable
        if (!this.isRetryable(lastError)) {
          circuitBreaker.recordFailure();
          throw lastError;
        }

        // Don't retry if we've exhausted attempts
        if (attempt >= this.retryConfig.maxRetries) {
          circuitBreaker.recordFailure();
          break;
        }

        // Calculate backoff delay
        const delay = this.calculateBackoff(attempt);
        
        console.warn(
          `[AIErrorHandler] ${context.service}.${context.operation} failed ` +
          `(attempt ${attempt}/${this.retryConfig.maxRetries}). ` +
          `Retrying in ${delay}ms...`,
          { error: lastError.message, code: lastError.code }
        );

        await this.sleep(delay);
      }
    }

    // All retries exhausted, try fallback
    if (fallbackFn && this.fallbackConfig.enableFallback) {
      console.log(
        `[AIErrorHandler] Primary service failed after ${this.retryConfig.maxRetries} attempts, ` +
        `using fallback for ${context.service}.${context.operation}`
      );
      
      try {
        return await this.executeFallback(fallbackFn, context);
      } catch (fallbackError) {
        console.error(
          `[AIErrorHandler] Fallback also failed for ${context.service}.${context.operation}`,
          fallbackError
        );
        throw lastError; // Throw original error, not fallback error
      }
    }

    // No fallback available
    throw lastError;
  }

  /**
   * Execute fallback function with timeout
   */
  private async executeFallback<T>(
    fallbackFn: () => Promise<T>,
    context: ErrorContext
  ): Promise<T> {
    const timeout = this.fallbackConfig.fallbackTimeout!;
    
    return Promise.race([
      fallbackFn(),
      this.createTimeoutPromise<T>(timeout, context),
    ]);
  }

  /**
   * Create a timeout promise
   */
  private createTimeoutPromise<T>(ms: number, context: ErrorContext): Promise<T> {
    return new Promise((_, reject) => {
      setTimeout(() => {
        reject(
          this.createError(
            `Fallback timeout after ${ms}ms`,
            'FallbackTimeout',
            504,
            false,
            context
          )
        );
      }, ms);
    });
  }

  /**
   * Check if error is retryable
   */
  private isRetryable(error: AIError): boolean {
    // Check if explicitly marked as non-retryable
    if (error.retryable === false) {
      return false;
    }

    // Check error code
    if (error.code && this.retryConfig.retryableErrors.includes(error.code)) {
      return true;
    }

    // Check status code
    if (error.statusCode && this.retryConfig.retryableStatusCodes.includes(error.statusCode)) {
      return true;
    }

    // Check error message for retryable patterns
    const message = error.message.toLowerCase();
    const retryablePatterns = [
      'throttl',
      'rate limit',
      'too many requests',
      'timeout',
      'unavailable',
      'internal error',
      'network',
      'connection',
      'econnreset',
      'etimedout',
    ];

    return retryablePatterns.some(pattern => message.includes(pattern));
  }

  /**
   * Calculate exponential backoff delay with jitter
   */
  private calculateBackoff(attempt: number): number {
    const baseDelay = this.retryConfig.initialDelay;
    const multiplier = this.retryConfig.backoffMultiplier;
    const maxDelay = this.retryConfig.maxDelay;
    
    // Exponential backoff
    const exponentialDelay = baseDelay * Math.pow(multiplier, attempt - 1);
    
    // Add jitter (random 0-30% of delay)
    const jitter = exponentialDelay * Math.random() * 0.3;
    
    // Cap at max delay
    return Math.min(exponentialDelay + jitter, maxDelay);
  }

  /**
   * Normalize error to AIError format
   */
  private normalizeError(error: any, context: ErrorContext): AIError {
    if (this.isAIError(error)) {
      return error;
    }

    const aiError = new Error(error.message || 'Unknown error') as AIError;
    aiError.name = error.name || 'AIServiceError';
    aiError.code = error.code || error.name;
    aiError.statusCode = error.statusCode || error.$metadata?.httpStatusCode;
    aiError.retryable = this.isRetryable(error);
    aiError.context = context;
    aiError.stack = error.stack;

    return aiError;
  }

  /**
   * Check if error is already an AIError
   */
  private isAIError(error: any): error is AIError {
    return error && typeof error.retryable === 'boolean';
  }

  /**
   * Create a new AIError
   */
  private createError(
    message: string,
    code: string,
    statusCode: number,
    retryable: boolean,
    context: ErrorContext
  ): AIError {
    const error = new Error(message) as AIError;
    error.name = 'AIServiceError';
    error.code = code;
    error.statusCode = statusCode;
    error.retryable = retryable;
    error.context = context;
    return error;
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get circuit breaker state for a service
   */
  getCircuitBreakerState(service: string, operation: string): CircuitState {
    const key = `${service}:${operation}`;
    const breaker = this.circuitBreakers.get(key);
    return breaker ? breaker.getState() : CircuitState.CLOSED;
  }

  /**
   * Reset circuit breaker for a service
   */
  resetCircuitBreaker(service: string, operation: string): void {
    const key = `${service}:${operation}`;
    const breaker = this.circuitBreakers.get(key);
    if (breaker) {
      breaker.reset();
    }
  }

  /**
   * Reset all circuit breakers
   */
  resetAllCircuitBreakers(): void {
    this.circuitBreakers.forEach(breaker => breaker.reset());
  }
}

/**
 * Singleton instance of error handler
 */
let errorHandlerInstance: AIErrorHandler | null = null;

/**
 * Get singleton error handler instance
 */
export function getErrorHandler(): AIErrorHandler {
  if (!errorHandlerInstance) {
    errorHandlerInstance = new AIErrorHandler();
  }
  return errorHandlerInstance;
}

/**
 * Reset error handler (useful for testing)
 */
export function resetErrorHandler(): void {
  errorHandlerInstance = null;
}

/**
 * Helper function to execute with error handling
 */
export async function executeWithErrorHandling<T>(
  primaryFn: () => Promise<T>,
  context: ErrorContext,
  fallbackFn?: () => Promise<T>
): Promise<T> {
  const handler = getErrorHandler();
  return handler.executeWithRetry(primaryFn, context, fallbackFn);
}
