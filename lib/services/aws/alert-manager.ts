// @ts-nocheck
/**
 * Alert Manager for AWS AI Services
 * 
 * Manages alerts for degraded performance, SLA violations, and system issues.
 * Integrates with notification systems and escalation procedures.
 */

import { getPerformanceMonitor, PerformanceAlert } from './performance-monitor';
import { getCloudWatchMetrics } from './cloudwatch-metrics';

interface AlertRule {
  id: string;
  name: string;
  type: 'latency' | 'error_rate' | 'throughput' | 'cost' | 'cache_hit_rate' | 'model_accuracy';
  service?: string;
  operation?: string;
  threshold: number;
  comparison: 'greater_than' | 'less_than' | 'equals';
  severity: 'info' | 'warning' | 'critical';
  enabled: boolean;
  cooldownMinutes: number; // Minimum time between alerts
}

interface Alert {
  id: string;
  ruleId: string;
  ruleName: string;
  type: string;
  severity: 'info' | 'warning' | 'critical';
  service?: string;
  operation?: string;
  message: string;
  threshold: number;
  actualValue: number;
  timestamp: Date;
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: Date;
  resolved: boolean;
  resolvedAt?: Date;
}

interface SLAConfig {
  name: string;
  service: string;
  operation?: string;
  latencyTarget: number; // ms
  availabilityTarget: number; // percentage
  errorRateTarget: number; // percentage
}

interface SLAStatus {
  config: SLAConfig;
  currentLatency: number;
  currentAvailability: number;
  currentErrorRate: number;
  isViolated: boolean;
  violationDetails?: string[];
}

class AlertManager {
  private rules: Map<string, AlertRule>;
  private alerts: Alert[];
  private lastAlertTime: Map<string, number>;
  private slaConfigs: Map<string, SLAConfig>;
  private performanceMonitor = getPerformanceMonitor();
  private cloudWatchMetrics = getCloudWatchMetrics();
  
  constructor() {
    this.rules = new Map();
    this.alerts = [];
    this.lastAlertTime = new Map();
    this.slaConfigs = new Map();
    
    this.initializeDefaultRules();
    this.initializeDefaultSLAs();
    this.startMonitoring();
  }
  
  /**
   * Initialize default alert rules
   */
  private initializeDefaultRules(): void {
    // Latency rules
    this.addRule({
      id: 'latency-warning',
      name: 'High Latency Warning',
      type: 'latency',
      threshold: 500,
      comparison: 'greater_than',
      severity: 'warning',
      enabled: true,
      cooldownMinutes: 5,
    });
    
    this.addRule({
      id: 'latency-critical',
      name: 'High Latency Critical',
      type: 'latency',
      threshold: 1000,
      comparison: 'greater_than',
      severity: 'critical',
      enabled: true,
      cooldownMinutes: 5,
    });
    
    // Error rate rules
    this.addRule({
      id: 'error-rate-warning',
      name: 'High Error Rate Warning',
      type: 'error_rate',
      threshold: 5,
      comparison: 'greater_than',
      severity: 'warning',
      enabled: true,
      cooldownMinutes: 5,
    });
    
    this.addRule({
      id: 'error-rate-critical',
      name: 'High Error Rate Critical',
      type: 'error_rate',
      threshold: 10,
      comparison: 'greater_than',
      severity: 'critical',
      enabled: true,
      cooldownMinutes: 5,
    });
    
    // Cache hit rate rules
    this.addRule({
      id: 'cache-hit-rate-warning',
      name: 'Low Cache Hit Rate',
      type: 'cache_hit_rate',
      threshold: 70,
      comparison: 'less_than',
      severity: 'warning',
      enabled: true,
      cooldownMinutes: 15,
    });
    
    // Model accuracy rules
    this.addRule({
      id: 'model-accuracy-warning',
      name: 'Low Model Accuracy',
      type: 'model_accuracy',
      threshold: 80,
      comparison: 'less_than',
      severity: 'warning',
      enabled: true,
      cooldownMinutes: 60,
    });
  }
  
  /**
   * Initialize default SLA configurations
   */
  private initializeDefaultSLAs(): void {
    // Bedrock NLP SLA
    this.addSLA({
      name: 'Bedrock NLP SLA',
      service: 'bedrock',
      operation: 'invoke',
      latencyTarget: 500,
      availabilityTarget: 99.9,
      errorRateTarget: 1,
    });
    
    // Translation SLA
    this.addSLA({
      name: 'Translation SLA',
      service: 'translate',
      latencyTarget: 300,
      availabilityTarget: 99.5,
      errorRateTarget: 2,
    });
    
    // Voice Services SLA
    this.addSLA({
      name: 'Voice Services SLA',
      service: 'transcribe',
      latencyTarget: 1000,
      availabilityTarget: 99.0,
      errorRateTarget: 5,
    });
  }
  
  /**
   * Start monitoring and checking alerts
   */
  private startMonitoring(): void {
    // Check alerts every 60 seconds
    setInterval(() => {
      this.checkAllRules();
      this.checkSLAs();
    }, 60000);
  }
  
  /**
   * Add an alert rule
   */
  addRule(rule: AlertRule): void {
    this.rules.set(rule.id, rule);
  }
  
  /**
   * Remove an alert rule
   */
  removeRule(ruleId: string): void {
    this.rules.delete(ruleId);
  }
  
  /**
   * Update an alert rule
   */
  updateRule(ruleId: string, updates: Partial<AlertRule>): void {
    const rule = this.rules.get(ruleId);
    if (rule) {
      this.rules.set(ruleId, { ...rule, ...updates });
    }
  }
  
  /**
   * Get all alert rules
   */
  getRules(): AlertRule[] {
    return Array.from(this.rules.values());
  }
  
  /**
   * Add SLA configuration
   */
  addSLA(config: SLAConfig): void {
    const key = config.operation
      ? `${config.service}:${config.operation}`
      : config.service;
    this.slaConfigs.set(key, config);
  }
  
  /**
   * Check all alert rules
   */
  private checkAllRules(): void {
    const stats = this.performanceMonitor.getAllStats();
    
    for (const stat of stats) {
      this.rules.forEach(rule => {
        if (!rule.enabled) {
          return;
        }
        
        // Check if rule applies to this service/operation
        if (rule.service && rule.service !== stat.service) {
          return;
        }
        if (rule.operation && rule.operation !== stat.operation) {
          return;
        }
        
        // Check cooldown
        const ruleKey = `${rule.id}:${stat.service}:${stat.operation}`;
        const lastAlert = this.lastAlertTime.get(ruleKey) || 0;
        const cooldownMs = rule.cooldownMinutes * 60 * 1000;
        if (Date.now() - lastAlert < cooldownMs) {
          return;
        }
        
        // Evaluate rule
        let actualValue = 0;
        let shouldAlert = false;
        
        switch (rule.type) {
          case 'latency':
            actualValue = stat.p95Latency;
            shouldAlert = this.compareValues(actualValue, rule.threshold, rule.comparison);
            break;
          case 'error_rate':
            actualValue = stat.errorRate * 100;
            shouldAlert = this.compareValues(actualValue, rule.threshold, rule.comparison);
            break;
          case 'throughput':
            actualValue = stat.throughput;
            shouldAlert = this.compareValues(actualValue, rule.threshold, rule.comparison);
            break;
        }
        
        if (shouldAlert) {
          this.createAlert(rule, stat.service, stat.operation, actualValue);
          this.lastAlertTime.set(ruleKey, Date.now());
        }
      });
    }
  }
  
  /**
   * Check SLA compliance
   */
  private checkSLAs(): void {
    const stats = this.performanceMonitor.getAllStats();
    
    this.slaConfigs.forEach((config, key) => {
      const relevantStats = stats.filter(s => {
        if (config.operation) {
          return s.service === config.service && s.operation === config.operation;
        }
        return s.service === config.service;
      });
      
      if (relevantStats.length === 0) {
        return;
      }
      
      // Calculate aggregate metrics
      const totalCalls = relevantStats.reduce((sum, s) => sum + s.totalCalls, 0);
      const totalErrors = relevantStats.reduce((sum, s) => sum + s.failedCalls, 0);
      const weightedLatency = relevantStats.reduce(
        (sum, s) => sum + s.p95Latency * s.totalCalls,
        0
      );
      
      const currentLatency = totalCalls > 0 ? weightedLatency / totalCalls : 0;
      const currentErrorRate = totalCalls > 0 ? (totalErrors / totalCalls) * 100 : 0;
      const currentAvailability = totalCalls > 0 ? ((totalCalls - totalErrors) / totalCalls) * 100 : 100;
      
      const violations: string[] = [];
      
      if (currentLatency > config.latencyTarget) {
        violations.push(
          `Latency ${currentLatency.toFixed(0)}ms exceeds target ${config.latencyTarget}ms`
        );
      }
      
      if (currentErrorRate > config.errorRateTarget) {
        violations.push(
          `Error rate ${currentErrorRate.toFixed(1)}% exceeds target ${config.errorRateTarget}%`
        );
      }
      
      if (currentAvailability < config.availabilityTarget) {
        violations.push(
          `Availability ${currentAvailability.toFixed(2)}% below target ${config.availabilityTarget}%`
        );
      }
      
      if (violations.length > 0) {
        this.createSLAViolationAlert(config, violations, {
          currentLatency,
          currentErrorRate,
          currentAvailability,
        });
      }
    });
  }
  
  /**
   * Compare values based on comparison operator
   */
  private compareValues(
    actual: number,
    threshold: number,
    comparison: AlertRule['comparison']
  ): boolean {
    switch (comparison) {
      case 'greater_than':
        return actual > threshold;
      case 'less_than':
        return actual < threshold;
      case 'equals':
        return actual === threshold;
      default:
        return false;
    }
  }
  
  /**
   * Create an alert
   */
  private createAlert(
    rule: AlertRule,
    service: string,
    operation: string,
    actualValue: number
  ): void {
    const alert: Alert = {
      id: `alert-${Date.now()}-${Math.random()}`,
      ruleId: rule.id,
      ruleName: rule.name,
      type: rule.type,
      severity: rule.severity,
      service,
      operation,
      message: this.formatAlertMessage(rule, service, operation, actualValue),
      threshold: rule.threshold,
      actualValue,
      timestamp: new Date(),
      acknowledged: false,
      resolved: false,
    };
    
    this.alerts.push(alert);
    
    // Log alert
    console.warn(
      `[ALERT] ${alert.severity.toUpperCase()}: ${alert.message}`
    );
    
    // Send to CloudWatch
    this.cloudWatchMetrics.putCustomMetric(
      'AlertTriggered',
      1,
      'Count',
      {
        Severity: alert.severity,
        Type: alert.type,
        Service: service,
      }
    );
    
    // Keep only last 500 alerts
    if (this.alerts.length > 500) {
      this.alerts = this.alerts.slice(-500);
    }
  }
  
  /**
   * Create SLA violation alert
   */
  private createSLAViolationAlert(
    config: SLAConfig,
    violations: string[],
    metrics: { currentLatency: number; currentErrorRate: number; currentAvailability: number }
  ): void {
    const alert: Alert = {
      id: `sla-alert-${Date.now()}-${Math.random()}`,
      ruleId: 'sla-violation',
      ruleName: `${config.name} Violation`,
      type: 'sla_violation',
      severity: 'critical',
      service: config.service,
      operation: config.operation,
      message: `SLA violation for ${config.name}: ${violations.join(', ')}`,
      threshold: 0,
      actualValue: 0,
      timestamp: new Date(),
      acknowledged: false,
      resolved: false,
    };
    
    this.alerts.push(alert);
    
    console.error(`[SLA VIOLATION] ${alert.message}`);
    
    // Send to CloudWatch
    this.cloudWatchMetrics.putCustomMetric(
      'SLAViolation',
      1,
      'Count',
      {
        Service: config.service,
        SLA: config.name,
      }
    );
  }
  
  /**
   * Format alert message
   */
  private formatAlertMessage(
    rule: AlertRule,
    service: string,
    operation: string,
    actualValue: number
  ): string {
    const formattedValue =
      rule.type === 'error_rate' || rule.type === 'cache_hit_rate' || rule.type === 'model_accuracy'
        ? `${actualValue.toFixed(1)}%`
        : rule.type === 'latency'
        ? `${actualValue.toFixed(0)}ms`
        : actualValue.toFixed(2);
    
    const formattedThreshold =
      rule.type === 'error_rate' || rule.type === 'cache_hit_rate' || rule.type === 'model_accuracy'
        ? `${rule.threshold}%`
        : rule.type === 'latency'
        ? `${rule.threshold}ms`
        : rule.threshold.toString();
    
    return `${service}/${operation}: ${rule.name} - ${formattedValue} ${rule.comparison.replace('_', ' ')} ${formattedThreshold}`;
  }
  
  /**
   * Get all alerts
   */
  getAlerts(filters?: {
    severity?: Alert['severity'];
    service?: string;
    acknowledged?: boolean;
    resolved?: boolean;
    limit?: number;
  }): Alert[] {
    let filtered = this.alerts;
    
    if (filters) {
      if (filters.severity) {
        filtered = filtered.filter(a => a.severity === filters.severity);
      }
      if (filters.service) {
        filtered = filtered.filter(a => a.service === filters.service);
      }
      if (filters.acknowledged !== undefined) {
        filtered = filtered.filter(a => a.acknowledged === filters.acknowledged);
      }
      if (filters.resolved !== undefined) {
        filtered = filtered.filter(a => a.resolved === filters.resolved);
      }
    }
    
    // Sort by timestamp (newest first)
    filtered.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    
    if (filters?.limit) {
      filtered = filtered.slice(0, filters.limit);
    }
    
    return filtered;
  }
  
  /**
   * Acknowledge an alert
   */
  acknowledgeAlert(alertId: string, acknowledgedBy: string): void {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert) {
      alert.acknowledged = true;
      alert.acknowledgedBy = acknowledgedBy;
      alert.acknowledgedAt = new Date();
    }
  }
  
  /**
   * Resolve an alert
   */
  resolveAlert(alertId: string): void {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert) {
      alert.resolved = true;
      alert.resolvedAt = new Date();
    }
  }
  
  /**
   * Get SLA status
   */
  getSLAStatus(): SLAStatus[] {
    const stats = this.performanceMonitor.getAllStats();
    const statuses: SLAStatus[] = [];
    
    this.slaConfigs.forEach((config, key) => {
      const relevantStats = stats.filter(s => {
        if (config.operation) {
          return s.service === config.service && s.operation === config.operation;
        }
        return s.service === config.service;
      });
      
      if (relevantStats.length === 0) {
        return;
      }
      
      const totalCalls = relevantStats.reduce((sum, s) => sum + s.totalCalls, 0);
      const totalErrors = relevantStats.reduce((sum, s) => sum + s.failedCalls, 0);
      const weightedLatency = relevantStats.reduce(
        (sum, s) => sum + s.p95Latency * s.totalCalls,
        0
      );
      
      const currentLatency = totalCalls > 0 ? weightedLatency / totalCalls : 0;
      const currentErrorRate = totalCalls > 0 ? (totalErrors / totalCalls) * 100 : 0;
      const currentAvailability = totalCalls > 0 ? ((totalCalls - totalErrors) / totalCalls) * 100 : 100;
      
      const violations: string[] = [];
      
      if (currentLatency > config.latencyTarget) {
        violations.push(`Latency: ${currentLatency.toFixed(0)}ms > ${config.latencyTarget}ms`);
      }
      
      if (currentErrorRate > config.errorRateTarget) {
        violations.push(`Error rate: ${currentErrorRate.toFixed(1)}% > ${config.errorRateTarget}%`);
      }
      
      if (currentAvailability < config.availabilityTarget) {
        violations.push(`Availability: ${currentAvailability.toFixed(2)}% < ${config.availabilityTarget}%`);
      }
      
      statuses.push({
        config,
        currentLatency,
        currentAvailability,
        currentErrorRate,
        isViolated: violations.length > 0,
        violationDetails: violations.length > 0 ? violations : undefined,
      });
    });
    
    return statuses;
  }
  
  /**
   * Get alert summary
   */
  getSummary(): {
    totalAlerts: number;
    criticalAlerts: number;
    warningAlerts: number;
    unacknowledgedAlerts: number;
    unresolvedAlerts: number;
    slaViolations: number;
  } {
    const unresolved = this.alerts.filter(a => !a.resolved);
    
    return {
      totalAlerts: this.alerts.length,
      criticalAlerts: unresolved.filter(a => a.severity === 'critical').length,
      warningAlerts: unresolved.filter(a => a.severity === 'warning').length,
      unacknowledgedAlerts: unresolved.filter(a => !a.acknowledged).length,
      unresolvedAlerts: unresolved.length,
      slaViolations: this.getSLAStatus().filter(s => s.isViolated).length,
    };
  }
}

// Singleton instance
let alertManagerInstance: AlertManager | null = null;

export function getAlertManager(): AlertManager {
  if (!alertManagerInstance) {
    alertManagerInstance = new AlertManager();
  }
  return alertManagerInstance;
}

export { AlertManager, type AlertRule, type Alert, type SLAConfig, type SLAStatus };
