// @ts-nocheck
/**
 * Dashboard Performance Monitor
 * 
 * Tracks and logs performance metrics for dashboard operations.
 * Measures async operations and provides insights into performance bottlenecks.
 */

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface DashboardMetrics {
  initialLoadTime: number;
  statsQueryTime: number;
  ordersQueryTime: number;
  quickAddFirstPageTime: number;
  cacheHitRate: number;
}

interface PerformanceMetric {
  name: string;
  duration: number;
  timestamp: number;
}

interface CacheMetrics {
  hits: number;
  misses: number;
}

// ============================================================================
// Dashboard Performance Monitor Class
// ============================================================================

export class DashboardPerformanceMonitor {
  private static metrics: PerformanceMetric[] = [];
  private static cacheMetrics: CacheMetrics = { hits: 0, misses: 0 };
  private static readonly MAX_METRICS = 100; // Keep last 100 metrics

  /**
   * Track a performance metric
   * Logs the metric to console and stores it for analysis
   */
  static trackMetric(name: string, duration: number): void {
    const metric: PerformanceMetric = {
      name,
      duration,
      timestamp: Date.now()
    };

    // Add to metrics array
    this.metrics.push(metric);

    // Keep only last MAX_METRICS entries
    if (this.metrics.length > this.MAX_METRICS) {
      this.metrics.shift();
    }

    // Log to console
    console.log(`[Performance] ${name}: ${duration.toFixed(2)}ms`);

    // Log warning if metric exceeds threshold
    this.checkThreshold(name, duration);
  }

  /**
   * Measure async operation and track its performance
   * Wraps an async function and automatically tracks its execution time
   */
  static async measureAsync<T>(
    name: string,
    fn: () => Promise<T>
  ): Promise<T> {
    const start = performance.now();
    
    try {
      const result = await fn();
      const duration = performance.now() - start;
      this.trackMetric(name, duration);
      return result;
    } catch (error) {
      const duration = performance.now() - start;
      this.trackMetric(`${name} (error)`, duration);
      throw error;
    }
  }

  /**
   * Track cache hit
   */
  static trackCacheHit(): void {
    this.cacheMetrics.hits++;
  }

  /**
   * Track cache miss
   */
  static trackCacheMiss(): void {
    this.cacheMetrics.misses++;
  }

  /**
   * Get cache hit rate as a percentage
   */
  static getCacheHitRate(): number {
    const total = this.cacheMetrics.hits + this.cacheMetrics.misses;
    if (total === 0) return 0;
    return (this.cacheMetrics.hits / total) * 100;
  }

  /**
   * Get all tracked metrics
   */
  static getMetrics(): PerformanceMetric[] {
    return [...this.metrics];
  }

  /**
   * Get average duration for a specific metric name
   */
  static getAverageMetric(name: string): number {
    const filtered = this.metrics.filter(m => m.name === name);
    if (filtered.length === 0) return 0;
    
    const sum = filtered.reduce((acc, m) => acc + m.duration, 0);
    return sum / filtered.length;
  }

  /**
   * Get performance summary
   */
  static getSummary(): DashboardMetrics {
    return {
      initialLoadTime: this.getAverageMetric('fetchEssentialData'),
      statsQueryTime: this.getAverageMetric('fetchBusinessStats'),
      ordersQueryTime: this.getAverageMetric('fetchRecentOrders'),
      quickAddFirstPageTime: this.getAverageMetric('fetchQuickAddProducts'),
      cacheHitRate: this.getCacheHitRate()
    };
  }

  /**
   * Log performance summary to console
   */
  static logSummary(): void {
    const summary = this.getSummary();
    console.log('=== Dashboard Performance Summary ===');
    console.log(`Initial Load Time: ${summary.initialLoadTime.toFixed(2)}ms`);
    console.log(`Stats Query Time: ${summary.statsQueryTime.toFixed(2)}ms`);
    console.log(`Orders Query Time: ${summary.ordersQueryTime.toFixed(2)}ms`);
    console.log(`Quick Add First Page: ${summary.quickAddFirstPageTime.toFixed(2)}ms`);
    console.log(`Cache Hit Rate: ${summary.cacheHitRate.toFixed(2)}%`);
    console.log('====================================');
  }

  /**
   * Reset all metrics
   */
  static reset(): void {
    this.metrics = [];
    this.cacheMetrics = { hits: 0, misses: 0 };
  }

  /**
   * Check if metric exceeds performance threshold and log warning
   */
  private static checkThreshold(name: string, duration: number): void {
    const thresholds: Record<string, number> = {
      'fetchEssentialData': 2000, // 2 seconds
      'fetchQuickAddProducts': 500, // 500ms
      'fetchBusinessStats': 1000, // 1 second
      'fetchRecentOrders': 1000 // 1 second
    };

    const threshold = thresholds[name];
    if (threshold && duration > threshold) {
      console.warn(
        `[Performance Warning] ${name} took ${duration.toFixed(2)}ms (threshold: ${threshold}ms)`
      );
    }
  }
}
