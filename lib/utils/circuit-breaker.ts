/**
 * Circuit Breaker Pattern Implementation
 * 
 * Prevents cascading failures for external API calls (GST portal, payment gateways)
 * Requirements: 12.8
 */

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerConfig {
  failureThreshold: number; // Number of failures before opening circuit
  successThreshold: number; // Number of successes to close circuit from half-open
  timeout: number; // Time in ms before attempting to close circuit
  monitoringPeriod: number; // Time window for counting failures
}

export interface CircuitBreakerStats {
  state: CircuitState;
  failures: number;
  successes: number;
  lastFailureTime?: Date;
  lastSuccessTime?: Date;
  nextAttemptTime?: Date;
}

export class CircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private failures: number = 0;
  private successes: number = 0;
  private lastFailureTime?: Date;
  private lastSuccessTime?: Date;
  private nextAttemptTime?: Date;
  private failureTimestamps: Date[] = [];

  constructor(
    private name: string,
    private config: CircuitBreakerConfig = {
      failureThreshold: 5,
      successThreshold: 2,
      timeout: 60000, // 1 minute
      monitoringPeriod: 120000, // 2 minutes
    }
  ) {}

  /**
   * Execute function with circuit breaker protection
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    // Check if circuit is open
    if (this.state === 'OPEN') {
      if (this.shouldAttemptReset()) {
        this.state = 'HALF_OPEN';
        console.log(`[CircuitBreaker:${this.name}] Attempting to close circuit (HALF_OPEN)`);
      } else {
        const waitTime = this.nextAttemptTime 
          ? Math.ceil((this.nextAttemptTime.getTime() - Date.now()) / 1000)
          : 0;
        throw new Error(
          `Circuit breaker is OPEN for ${this.name}. Retry in ${waitTime} seconds.`
        );
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  /**
   * Handle successful execution
   */
  private onSuccess(): void {
    this.lastSuccessTime = new Date();
    this.failures = 0;
    this.failureTimestamps = [];

    if (this.state === 'HALF_OPEN') {
      this.successes++;
      if (this.successes >= this.config.successThreshold) {
        this.state = 'CLOSED';
        this.successes = 0;
        console.log(`[CircuitBreaker:${this.name}] Circuit closed after successful recovery`);
      }
    }
  }

  /**
   * Handle failed execution
   */
  private onFailure(): void {
    this.lastFailureTime = new Date();
    this.failures++;
    this.failureTimestamps.push(new Date());

    // Clean old failure timestamps outside monitoring period
    const cutoffTime = Date.now() - this.config.monitoringPeriod;
    this.failureTimestamps = this.failureTimestamps.filter(
      timestamp => timestamp.getTime() > cutoffTime
    );

    if (this.state === 'HALF_OPEN') {
      // If failure in half-open state, reopen circuit
      this.openCircuit();
    } else if (this.failureTimestamps.length >= this.config.failureThreshold) {
      // If too many failures in monitoring period, open circuit
      this.openCircuit();
    }
  }

  /**
   * Open the circuit
   */
  private openCircuit(): void {
    this.state = 'OPEN';
    this.successes = 0;
    this.nextAttemptTime = new Date(Date.now() + this.config.timeout);
    console.error(
      `[CircuitBreaker:${this.name}] Circuit opened due to ${this.failures} failures. ` +
      `Will retry at ${this.nextAttemptTime.toISOString()}`
    );
  }

  /**
   * Check if should attempt to reset circuit
   */
  private shouldAttemptReset(): boolean {
    return (
      this.nextAttemptTime !== undefined &&
      Date.now() >= this.nextAttemptTime.getTime()
    );
  }

  /**
   * Get current stats
   */
  getStats(): CircuitBreakerStats {
    return {
      state: this.state,
      failures: this.failures,
      successes: this.successes,
      lastFailureTime: this.lastFailureTime,
      lastSuccessTime: this.lastSuccessTime,
      nextAttemptTime: this.nextAttemptTime,
    };
  }

  /**
   * Manually reset circuit
   */
  reset(): void {
    this.state = 'CLOSED';
    this.failures = 0;
    this.successes = 0;
    this.failureTimestamps = [];
    this.lastFailureTime = undefined;
    this.nextAttemptTime = undefined;
    console.log(`[CircuitBreaker:${this.name}] Circuit manually reset`);
  }

  /**
   * Get circuit state
   */
  getState(): CircuitState {
    return this.state;
  }

  /**
   * Check if circuit is open
   */
  isOpen(): boolean {
    return this.state === 'OPEN';
  }
}

/**
 * Circuit Breaker Manager
 * Manages multiple circuit breakers for different services
 */
export class CircuitBreakerManager {
  private static instance: CircuitBreakerManager;
  private breakers: Map<string, CircuitBreaker> = new Map();

  private constructor() {}

  static getInstance(): CircuitBreakerManager {
    if (!CircuitBreakerManager.instance) {
      CircuitBreakerManager.instance = new CircuitBreakerManager();
    }
    return CircuitBreakerManager.instance;
  }

  /**
   * Get or create circuit breaker for service
   */
  getBreaker(serviceName: string, config?: CircuitBreakerConfig): CircuitBreaker {
    if (!this.breakers.has(serviceName)) {
      this.breakers.set(serviceName, new CircuitBreaker(serviceName, config));
    }
    return this.breakers.get(serviceName)!;
  }

  /**
   * Execute function with circuit breaker
   */
  async execute<T>(
    serviceName: string,
    fn: () => Promise<T>,
    config?: CircuitBreakerConfig
  ): Promise<T> {
    const breaker = this.getBreaker(serviceName, config);
    return breaker.execute(fn);
  }

  /**
   * Get stats for all breakers
   */
  getAllStats(): Record<string, CircuitBreakerStats> {
    const stats: Record<string, CircuitBreakerStats> = {};
    this.breakers.forEach((breaker, name) => {
      stats[name] = breaker.getStats();
    });
    return stats;
  }

  /**
   * Reset all breakers
   */
  resetAll(): void {
    this.breakers.forEach(breaker => breaker.reset());
  }

  /**
   * Reset specific breaker
   */
  reset(serviceName: string): void {
    const breaker = this.breakers.get(serviceName);
    if (breaker) {
      breaker.reset();
    }
  }
}

// Export singleton instance
export const circuitBreakerManager = CircuitBreakerManager.getInstance();

// Pre-configured circuit breakers for common services
export const gstPortalBreaker = circuitBreakerManager.getBreaker('GST_PORTAL', {
  failureThreshold: 3,
  successThreshold: 2,
  timeout: 300000, // 5 minutes
  monitoringPeriod: 600000, // 10 minutes
});

export const paymentGatewayBreaker = circuitBreakerManager.getBreaker('PAYMENT_GATEWAY', {
  failureThreshold: 5,
  successThreshold: 2,
  timeout: 60000, // 1 minute
  monitoringPeriod: 120000, // 2 minutes
});

export const eInvoiceBreaker = circuitBreakerManager.getBreaker('E_INVOICE', {
  failureThreshold: 3,
  successThreshold: 2,
  timeout: 180000, // 3 minutes
  monitoringPeriod: 360000, // 6 minutes
});

export const whatsappBreaker = circuitBreakerManager.getBreaker('WHATSAPP', {
  failureThreshold: 5,
  successThreshold: 2,
  timeout: 60000, // 1 minute
  monitoringPeriod: 120000, // 2 minutes
});

// Export convenience function
export const withCircuitBreaker = <T>(
  serviceName: string,
  fn: () => Promise<T>,
  config?: CircuitBreakerConfig
): Promise<T> => {
  return circuitBreakerManager.execute(serviceName, fn, config);
};
