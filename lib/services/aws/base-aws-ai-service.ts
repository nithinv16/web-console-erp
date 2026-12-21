/**
 * Base AWS AI Service
 * 
 * Provides common functionality for all AWS AI services including:
 * - Error handling with retry logic
 * - Cost tracking
 * - Caching
 * - Monitoring
 * - Fallback mechanisms
 */

import { getAWSConfig, getAWSCredentials, getAWSRegion, isNextBuildPhase } from '@/lib/config/aws-config';

export interface AIServiceConfig {
  serviceName: string;
  region?: string;
  enableCache?: boolean;
  enableCostTracking?: boolean;
  enableMonitoring?: boolean;
  maxRetries?: number;
  retryDelay?: number;
}

export interface AIServiceMetrics {
  serviceName: string;
  operation: string;
  startTime: number;
  endTime?: number;
  success: boolean;
  error?: Error;
  cached: boolean;
  cost?: number;
  tokensUsed?: number;
}

export interface RetryConfig {
  maxRetries: number;
  initialDelay: number;
  backoffMultiplier: number;
  retryableErrors: string[];
}

/**
 * Base class for all AWS AI services
 * Provides common functionality like retry logic, error handling, and monitoring
 */
export abstract class BaseAWSAIService {
  protected config: AIServiceConfig;
  protected awsConfig: ReturnType<typeof getAWSConfig>;
  protected credentials: ReturnType<typeof getAWSCredentials>;
  protected region: string;
  protected retryConfig: RetryConfig;

  constructor(config: AIServiceConfig) {
    this.config = {
      enableCache: true,
      enableCostTracking: true,
      enableMonitoring: true,
      maxRetries: 3,
      retryDelay: 1000,
      ...config,
    };

    this.awsConfig = getAWSConfig();
    this.credentials = getAWSCredentials();
    this.region = config.region || getAWSRegion();

    this.retryConfig = {
      maxRetries: this.config.maxRetries || 3,
      initialDelay: this.config.retryDelay || 1000,
      backoffMultiplier: 2,
      retryableErrors: [
        'ThrottlingException',
        'TooManyRequestsException',
        'ServiceUnavailable',
        'InternalServerError',
        'RequestTimeout',
        'NetworkingError',
      ],
    };
  }

  /**
   * Execute an operation with retry logic
   */
  protected async executeWithRetry<T>(
    operation: () => Promise<T>,
    operationName: string
  ): Promise<T> {
    let lastError: Error | undefined;
    let attempt = 0;

    while (attempt < this.retryConfig.maxRetries) {
      try {
        const result = await operation();
        return result;
      } catch (error) {
        lastError = error as Error;
        attempt++;

        // Check if error is retryable
        if (!this.isRetryableError(error as Error)) {
          throw error;
        }

        // Don't retry if we've exhausted attempts
        if (attempt >= this.retryConfig.maxRetries) {
          break;
        }

        // Calculate backoff delay
        const delay = this.calculateBackoffDelay(attempt);
        
        console.warn(
          `[${this.config.serviceName}] ${operationName} failed (attempt ${attempt}/${this.retryConfig.maxRetries}). ` +
          `Retrying in ${delay}ms...`,
          error
        );

        await this.sleep(delay);
      }
    }

    // All retries exhausted
    console.error(
      `[${this.config.serviceName}] ${operationName} failed after ${attempt} attempts`,
      lastError
    );
    throw lastError;
  }

  /**
   * Check if an error is retryable
   */
  protected isRetryableError(error: Error): boolean {
    const errorName = error.name;
    const errorMessage = error.message.toLowerCase();

    // Check if error name matches retryable errors
    if (this.retryConfig.retryableErrors.includes(errorName)) {
      return true;
    }

    // Check for common retryable error patterns in message
    const retryablePatterns = [
      'throttl',
      'rate limit',
      'too many requests',
      'timeout',
      'unavailable',
      'internal error',
      'network',
      'connection',
    ];

    return retryablePatterns.some(pattern => errorMessage.includes(pattern));
  }

  /**
   * Calculate exponential backoff delay
   */
  protected calculateBackoffDelay(attempt: number): number {
    const baseDelay = this.retryConfig.initialDelay;
    const multiplier = this.retryConfig.backoffMultiplier;
    
    // Add jitter to prevent thundering herd
    const jitter = Math.random() * 0.3 * baseDelay;
    
    return Math.min(
      baseDelay * Math.pow(multiplier, attempt - 1) + jitter,
      30000 // Max 30 seconds
    );
  }

  /**
   * Sleep for specified milliseconds
   */
  protected sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Create metrics object for tracking
   */
  protected createMetrics(operation: string): AIServiceMetrics {
    return {
      serviceName: this.config.serviceName,
      operation,
      startTime: Date.now(),
      success: false,
      cached: false,
    };
  }

  /**
   * Complete metrics tracking
   */
  protected completeMetrics(
    metrics: AIServiceMetrics,
    success: boolean,
    error?: Error,
    cached: boolean = false,
    cost?: number,
    tokensUsed?: number
  ): AIServiceMetrics {
    return {
      ...metrics,
      endTime: Date.now(),
      success,
      error,
      cached,
      cost,
      tokensUsed,
    };
  }

  /**
   * Get latency from metrics
   */
  protected getLatency(metrics: AIServiceMetrics): number {
    if (!metrics.endTime) return 0;
    return metrics.endTime - metrics.startTime;
  }

  /**
   * Log metrics (can be overridden to send to monitoring service)
   */
  protected logMetrics(metrics: AIServiceMetrics): void {
    if (!this.config.enableMonitoring) return;

    const latency = this.getLatency(metrics);
    const status = metrics.success ? 'SUCCESS' : 'FAILURE';
    const cacheStatus = metrics.cached ? '[CACHED]' : '';

    console.log(
      `[${this.config.serviceName}] ${metrics.operation} ${status} ${cacheStatus} ` +
      `${latency}ms` +
      (metrics.cost ? ` $${metrics.cost.toFixed(4)}` : '') +
      (metrics.tokensUsed ? ` ${metrics.tokensUsed} tokens` : '')
    );

    if (metrics.error) {
      console.error(`[${this.config.serviceName}] Error:`, metrics.error);
    }
  }

  /**
   * Generate cache key for operation
   */
  protected generateCacheKey(operation: string, params: Record<string, any>): string {
    const sortedParams = Object.keys(params)
      .sort()
      .map(key => `${key}:${JSON.stringify(params[key])}`)
      .join('|');
    
    return `ai:${this.config.serviceName}:${operation}:${sortedParams}`;
  }

  /**
   * Validate AWS credentials
   */
  protected validateCredentials(): void {
    // `next build` constructs module-level AI clients while collecting page data, on a
    // machine without AWS keys. Skip the check there; it still runs at request time.
    if (isNextBuildPhase()) return;
    if (!this.credentials.accessKeyId || !this.credentials.secretAccessKey) {
      throw new Error(
        `AWS credentials not configured for ${this.config.serviceName}. ` +
        'Please set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY environment variables.'
      );
    }
  }

  /**
   * Check if service is enabled
   */
  protected isServiceEnabled(): boolean {
    const serviceName = this.config.serviceName.toLowerCase();
    
    // Map service names to config keys
    const serviceMap: Record<string, keyof typeof this.awsConfig.services> = {
      'bedrock': 'bedrock',
      'translate': 'translate',
      'transcribe': 'transcribe',
      'polly': 'polly',
      'comprehend': 'comprehend',
      'forecast': 'forecast',
      'sagemaker': 'sagemaker',
    };

    const configKey = serviceMap[serviceName];
    if (!configKey) {
      console.warn(`Unknown service: ${serviceName}, defaulting to disabled`);
      return false;
    }

    return this.awsConfig.services[configKey];
  }

  /**
   * Get service-specific configuration
   */
  protected getServiceConfig(): any {
    return this.awsConfig;
  }

  /**
   * Abstract method to be implemented by subclasses
   * Should return the service name for logging and monitoring
   */
  abstract getServiceName(): string;
}

/**
 * Helper function to wrap async operations with monitoring
 */
export async function withMonitoring<T>(
  serviceName: string,
  operation: string,
  fn: () => Promise<T>,
  onMetrics?: (metrics: AIServiceMetrics) => void
): Promise<T> {
  const metrics: AIServiceMetrics = {
    serviceName,
    operation,
    startTime: Date.now(),
    success: false,
    cached: false,
  };

  try {
    const result = await fn();
    metrics.success = true;
    metrics.endTime = Date.now();
    
    if (onMetrics) {
      onMetrics(metrics);
    }
    
    return result;
  } catch (error) {
    metrics.success = false;
    metrics.endTime = Date.now();
    metrics.error = error as Error;
    
    if (onMetrics) {
      onMetrics(metrics);
    }
    
    throw error;
  }
}

/**
 * Helper to check if we're in a development environment
 */
export function isDevelopment(): boolean {
  return process.env.NODE_ENV === 'development';
}

/**
 * Helper to check if we're in a production environment
 */
export function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}
