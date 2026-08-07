// @ts-nocheck
/**
 * Performance Monitor for AWS AI Services
 * 
 * Tracks latency, throughput, and performance metrics for all AI service calls.
 * Provides real-time monitoring and historical analysis capabilities.
 */

interface PerformanceMetric {
  service: string;
  operation: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  success: boolean;
  errorType?: string;
  metadata?: Record<string, any>;
}

interface PerformanceStats {
  service: string;
  operation: string;
  totalCalls: number;
  successfulCalls: number;
  failedCalls: number;
  averageLatency: number;
  p50Latency: number;
  p95Latency: number;
  p99Latency: number;
  minLatency: number;
  maxLatency: number;
  errorRate: number;
  throughput: number; // calls per second
  lastUpdated: Date;
}

interface PerformanceAlert {
  type: 'latency' | 'error_rate' | 'throughput';
  severity: 'warning' | 'critical';
  service: string;
  operation: string;
  message: string;
  threshold: number;
  actualValue: number;
  timestamp: Date;
}

class PerformanceMonitor {
  private metrics: Map<string, PerformanceMetric[]>;
  private stats: Map<string, PerformanceStats>;
  private alerts: PerformanceAlert[];
  private maxMetricsPerService = 1000; // Keep last 1000 metrics per service
  
  // Performance thresholds
  private thresholds = {
    latency: {
      warning: 500, // 500ms
      critical: 1000, // 1000ms
    },
    errorRate: {
      warning: 0.05, // 5%
      critical: 0.10, // 10%
    },
    throughput: {
      warning: 10, // 10 calls/sec minimum
      critical: 5, // 5 calls/sec minimum
    },
  };
  
  constructor() {
    this.metrics = new Map();
    this.stats = new Map();
    this.alerts = [];
  }
  
  /**
   * Start tracking a performance metric
   */
  startTracking(service: string, operation: string, metadata?: Record<string, any>): string {
    const metricId = `${service}-${operation}-${Date.now()}-${Math.random()}`;
    const metric: PerformanceMetric = {
      service,
      operation,
      startTime: Date.now(),
      success: false,
      metadata,
    };
    
    const key = `${service}:${operation}`;
    if (!this.metrics.has(key)) {
      this.metrics.set(key, []);
    }
    
    const serviceMetrics = this.metrics.get(key)!;
    serviceMetrics.push(metric);
    
    // Keep only last N metrics
    if (serviceMetrics.length > this.maxMetricsPerService) {
      serviceMetrics.shift();
    }
    
    return metricId;
  }
  
  /**
   * End tracking and record the result
   */
  endTracking(
    service: string,
    operation: string,
    success: boolean,
    errorType?: string
  ): void {
    const key = `${service}:${operation}`;
    const serviceMetrics = this.metrics.get(key);
    
    if (!serviceMetrics || serviceMetrics.length === 0) {
      console.warn(`No metrics found for ${key}`);
      return;
    }
    
    // Find the most recent unfinished metric
    const metric = serviceMetrics
      .slice()
      .reverse()
      .find(m => !m.endTime);
    
    if (metric) {
      metric.endTime = Date.now();
      metric.duration = metric.endTime - metric.startTime;
      metric.success = success;
      metric.errorType = errorType;
      
      // Update stats
      this.updateStats(service, operation);
      
      // Check for alerts
      this.checkAlerts(service, operation);
    }
  }
  
  /**
   * Track a complete operation (convenience method)
   */
  async track<T>(
    service: string,
    operation: string,
    fn: () => Promise<T>,
    metadata?: Record<string, any>
  ): Promise<T> {
    this.startTracking(service, operation, metadata);
    
    try {
      const result = await fn();
      this.endTracking(service, operation, true);
      return result;
    } catch (error) {
      this.endTracking(service, operation, false, (error as Error).name);
      throw error;
    }
  }
  
  /**
   * Update statistics for a service/operation
   */
  private updateStats(service: string, operation: string): void {
    const key = `${service}:${operation}`;
    const serviceMetrics = this.metrics.get(key) || [];
    
    // Filter completed metrics
    const completedMetrics = serviceMetrics.filter(m => m.duration !== undefined);
    
    if (completedMetrics.length === 0) {
      return;
    }
    
    const durations = completedMetrics.map(m => m.duration!).sort((a, b) => a - b);
    const successfulCalls = completedMetrics.filter(m => m.success).length;
    const failedCalls = completedMetrics.length - successfulCalls;
    
    // Calculate percentiles
    const p50Index = Math.floor(durations.length * 0.5);
    const p95Index = Math.floor(durations.length * 0.95);
    const p99Index = Math.floor(durations.length * 0.99);
    
    // Calculate throughput (calls per second over last minute)
    const oneMinuteAgo = Date.now() - 60000;
    const recentMetrics = completedMetrics.filter(m => m.startTime >= oneMinuteAgo);
    const throughput = recentMetrics.length / 60;
    
    const stats: PerformanceStats = {
      service,
      operation,
      totalCalls: completedMetrics.length,
      successfulCalls,
      failedCalls,
      averageLatency: durations.reduce((a, b) => a + b, 0) / durations.length,
      p50Latency: durations[p50Index] || 0,
      p95Latency: durations[p95Index] || 0,
      p99Latency: durations[p99Index] || 0,
      minLatency: durations[0] || 0,
      maxLatency: durations[durations.length - 1] || 0,
      errorRate: failedCalls / completedMetrics.length,
      throughput,
      lastUpdated: new Date(),
    };
    
    this.stats.set(key, stats);
  }
  
  /**
   * Check if any thresholds are exceeded and create alerts
   */
  private checkAlerts(service: string, operation: string): void {
    const key = `${service}:${operation}`;
    const stats = this.stats.get(key);
    
    if (!stats) {
      return;
    }
    
    // Check latency
    if (stats.p95Latency > this.thresholds.latency.critical) {
      this.createAlert({
        type: 'latency',
        severity: 'critical',
        service,
        operation,
        message: `P95 latency (${stats.p95Latency.toFixed(0)}ms) exceeds critical threshold`,
        threshold: this.thresholds.latency.critical,
        actualValue: stats.p95Latency,
        timestamp: new Date(),
      });
    } else if (stats.p95Latency > this.thresholds.latency.warning) {
      this.createAlert({
        type: 'latency',
        severity: 'warning',
        service,
        operation,
        message: `P95 latency (${stats.p95Latency.toFixed(0)}ms) exceeds warning threshold`,
        threshold: this.thresholds.latency.warning,
        actualValue: stats.p95Latency,
        timestamp: new Date(),
      });
    }
    
    // Check error rate
    if (stats.errorRate > this.thresholds.errorRate.critical) {
      this.createAlert({
        type: 'error_rate',
        severity: 'critical',
        service,
        operation,
        message: `Error rate (${(stats.errorRate * 100).toFixed(1)}%) exceeds critical threshold`,
        threshold: this.thresholds.errorRate.critical,
        actualValue: stats.errorRate,
        timestamp: new Date(),
      });
    } else if (stats.errorRate > this.thresholds.errorRate.warning) {
      this.createAlert({
        type: 'error_rate',
        severity: 'warning',
        service,
        operation,
        message: `Error rate (${(stats.errorRate * 100).toFixed(1)}%) exceeds warning threshold`,
        threshold: this.thresholds.errorRate.warning,
        actualValue: stats.errorRate,
        timestamp: new Date(),
      });
    }
    
    // Check throughput (low throughput might indicate issues)
    if (stats.totalCalls > 10) { // Only check if we have enough data
      if (stats.throughput < this.thresholds.throughput.critical) {
        this.createAlert({
          type: 'throughput',
          severity: 'critical',
          service,
          operation,
          message: `Throughput (${stats.throughput.toFixed(2)} calls/sec) below critical threshold`,
          threshold: this.thresholds.throughput.critical,
          actualValue: stats.throughput,
          timestamp: new Date(),
        });
      } else if (stats.throughput < this.thresholds.throughput.warning) {
        this.createAlert({
          type: 'throughput',
          severity: 'warning',
          service,
          operation,
          message: `Throughput (${stats.throughput.toFixed(2)} calls/sec) below warning threshold`,
          threshold: this.thresholds.throughput.warning,
          actualValue: stats.throughput,
          timestamp: new Date(),
        });
      }
    }
  }
  
  /**
   * Create an alert (with deduplication)
   */
  private createAlert(alert: PerformanceAlert): void {
    // Check if similar alert exists in last 5 minutes
    const fiveMinutesAgo = Date.now() - 300000;
    const existingAlert = this.alerts.find(
      a =>
        a.type === alert.type &&
        a.service === alert.service &&
        a.operation === alert.operation &&
        a.severity === alert.severity &&
        a.timestamp.getTime() >= fiveMinutesAgo
    );
    
    if (!existingAlert) {
      this.alerts.push(alert);
      console.warn(`[PERFORMANCE ALERT] ${alert.severity.toUpperCase()}: ${alert.message}`);
      
      // Keep only last 100 alerts
      if (this.alerts.length > 100) {
        this.alerts.shift();
      }
    }
  }
  
  /**
   * Get statistics for a specific service/operation
   */
  getStats(service: string, operation: string): PerformanceStats | undefined {
    const key = `${service}:${operation}`;
    return this.stats.get(key);
  }
  
  /**
   * Get all statistics
   */
  getAllStats(): PerformanceStats[] {
    return Array.from(this.stats.values());
  }
  
  /**
   * Get recent alerts
   */
  getAlerts(limit = 50): PerformanceAlert[] {
    return this.alerts.slice(-limit);
  }
  
  /**
   * Get alerts by severity
   */
  getAlertsBySeverity(severity: 'warning' | 'critical'): PerformanceAlert[] {
    return this.alerts.filter(a => a.severity === severity);
  }
  
  /**
   * Clear old metrics (for memory management)
   */
  clearOldMetrics(olderThanMs = 3600000): void {
    const cutoff = Date.now() - olderThanMs;
    
    this.metrics.forEach((serviceMetrics, key) => {
      const filtered = serviceMetrics.filter(m => m.startTime >= cutoff);
      this.metrics.set(key, filtered);
    });
  }
  
  /**
   * Update performance thresholds
   */
  updateThresholds(thresholds: Partial<typeof this.thresholds>): void {
    this.thresholds = {
      ...this.thresholds,
      ...thresholds,
    };
  }
  
  /**
   * Get performance summary
   */
  getSummary(): {
    totalServices: number;
    totalCalls: number;
    averageLatency: number;
    overallErrorRate: number;
    activeAlerts: number;
  } {
    const allStats = this.getAllStats();
    
    const totalCalls = allStats.reduce((sum, s) => sum + s.totalCalls, 0);
    const totalErrors = allStats.reduce((sum, s) => sum + s.failedCalls, 0);
    const weightedLatency = allStats.reduce(
      (sum, s) => sum + s.averageLatency * s.totalCalls,
      0
    );
    
    return {
      totalServices: allStats.length,
      totalCalls,
      averageLatency: totalCalls > 0 ? weightedLatency / totalCalls : 0,
      overallErrorRate: totalCalls > 0 ? totalErrors / totalCalls : 0,
      activeAlerts: this.getAlerts().filter(
        a => a.timestamp.getTime() > Date.now() - 300000
      ).length,
    };
  }
}

// Singleton instance
let performanceMonitorInstance: PerformanceMonitor | null = null;

export function getPerformanceMonitor(): PerformanceMonitor {
  if (!performanceMonitorInstance) {
    performanceMonitorInstance = new PerformanceMonitor();
  }
  return performanceMonitorInstance;
}

export { PerformanceMonitor, type PerformanceMetric, type PerformanceStats, type PerformanceAlert };
