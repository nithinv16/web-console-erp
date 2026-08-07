// @ts-nocheck
/**
 * Production Monitoring and Alerting for AWS AI Services
 * 
 * Comprehensive monitoring, alerting, and escalation procedures
 */

import { CloudWatchClient, PutMetricDataCommand, PutMetricAlarmCommand } from '@aws-sdk/client-cloudwatch';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';

interface MonitoringConfig {
  cloudwatch: {
    region: string;
    namespace: string;
    logGroup: string;
  };
  sns: {
    region: string;
    topicArn: string;
  };
  thresholds: {
    errorRate: number;
    latencyP95: number;
    costPerHour: number;
    cacheHitRate: number;
  };
  escalation: {
    email: string;
    slackWebhook?: string;
    pagerDutyKey?: string;
  };
}

interface Alert {
  severity: 'info' | 'warning' | 'critical';
  service: string;
  metric: string;
  value: number;
  threshold: number;
  message: string;
  timestamp: Date;
}

export class ProductionMonitoringService {
  private cloudwatch: CloudWatchClient;
  private sns: SNSClient;
  private config: MonitoringConfig;
  private alertHistory: Alert[] = [];

  constructor(config: MonitoringConfig) {
    this.config = config;
    this.cloudwatch = new CloudWatchClient({ region: config.cloudwatch.region });
    this.sns = new SNSClient({ region: config.sns.region });
  }

  /**
   * Track AI service metrics
   */
  async trackMetric(
    metricName: string,
    value: number,
    unit: string,
    dimensions: Record<string, string>
  ): Promise<void> {
    const command = new PutMetricDataCommand({
      Namespace: this.config.cloudwatch.namespace,
      MetricData: [
        {
          MetricName: metricName,
          Value: value,
          Unit: unit,
          Timestamp: new Date(),
          Dimensions: Object.entries(dimensions).map(([Name, Value]) => ({ Name, Value })),
        },
      ],
    });

    try {
      await this.cloudwatch.send(command);
    } catch (error) {
      console.error('Failed to send metric to CloudWatch:', error);
    }
  }

  /**
   * Track service latency
   */
  async trackLatency(service: string, operation: string, latency: number): Promise<void> {
    await this.trackMetric('Latency', latency, 'Milliseconds', {
      Service: service,
      Operation: operation,
    });

    // Check if latency exceeds threshold
    if (latency > this.config.thresholds.latencyP95) {
      await this.sendAlert({
        severity: 'warning',
        service,
        metric: 'Latency',
        value: latency,
        threshold: this.config.thresholds.latencyP95,
        message: `High latency detected for ${service}.${operation}: ${latency}ms`,
        timestamp: new Date(),
      });
    }
  }

  /**
   * Track error rate
   */
  async trackError(service: string, operation: string, error: Error): Promise<void> {
    await this.trackMetric('Errors', 1, 'Count', {
      Service: service,
      Operation: operation,
      ErrorType: error.name,
    });

    // Calculate recent error rate
    const errorRate = await this.calculateErrorRate(service);
    
    if (errorRate > this.config.thresholds.errorRate) {
      await this.sendAlert({
        severity: 'critical',
        service,
        metric: 'ErrorRate',
        value: errorRate,
        threshold: this.config.thresholds.errorRate,
        message: `High error rate detected for ${service}: ${(errorRate * 100).toFixed(2)}%`,
        timestamp: new Date(),
      });
    }
  }

  /**
   * Track cost metrics
   */
  async trackCost(service: string, cost: number): Promise<void> {
    await this.trackMetric('Cost', cost, 'None', {
      Service: service,
    });

    // Check hourly cost
    const hourlyCost = await this.calculateHourlyCost();
    
    if (hourlyCost > this.config.thresholds.costPerHour) {
      await this.sendAlert({
        severity: 'warning',
        service: 'CostMonitoring',
        metric: 'HourlyCost',
        value: hourlyCost,
        threshold: this.config.thresholds.costPerHour,
        message: `High AI service costs: $${hourlyCost.toFixed(2)}/hour`,
        timestamp: new Date(),
      });
    }
  }

  /**
   * Track cache performance
   */
  async trackCacheHit(service: string, hit: boolean): Promise<void> {
    await this.trackMetric('CacheHit', hit ? 1 : 0, 'Count', {
      Service: service,
    });

    // Calculate cache hit rate
    const hitRate = await this.calculateCacheHitRate(service);
    
    if (hitRate < this.config.thresholds.cacheHitRate) {
      await this.sendAlert({
        severity: 'info',
        service,
        metric: 'CacheHitRate',
        value: hitRate,
        threshold: this.config.thresholds.cacheHitRate,
        message: `Low cache hit rate for ${service}: ${(hitRate * 100).toFixed(2)}%`,
        timestamp: new Date(),
      });
    }
  }

  /**
   * Send alert through multiple channels
   */
  private async sendAlert(alert: Alert): Promise<void> {
    // Store in history
    this.alertHistory.push(alert);
    if (this.alertHistory.length > 1000) {
      this.alertHistory = this.alertHistory.slice(-1000);
    }

    // Check if we should suppress duplicate alerts
    if (this.isDuplicateAlert(alert)) {
      return;
    }

    const message = this.formatAlertMessage(alert);

    // Send to SNS
    try {
      await this.sns.send(new PublishCommand({
        TopicArn: this.config.sns.topicArn,
        Subject: `[${alert.severity.toUpperCase()}] ${alert.service} Alert`,
        Message: message,
      }));
    } catch (error) {
      console.error('Failed to send SNS alert:', error);
    }

    // Send to Slack if configured
    if (this.config.escalation.slackWebhook) {
      await this.sendSlackAlert(alert, message);
    }

    // Send to PagerDuty for critical alerts
    if (alert.severity === 'critical' && this.config.escalation.pagerDutyKey) {
      await this.sendPagerDutyAlert(alert, message);
    }

    // Log alert
    console.error(`[ALERT] ${alert.severity.toUpperCase()}: ${message}`);
  }

  /**
   * Format alert message
   */
  private formatAlertMessage(alert: Alert): string {
    return `
🚨 AI Service Alert

Severity: ${alert.severity.toUpperCase()}
Service: ${alert.service}
Metric: ${alert.metric}
Current Value: ${alert.value}
Threshold: ${alert.threshold}
Message: ${alert.message}
Timestamp: ${alert.timestamp.toISOString()}

Action Required:
${this.getActionRecommendation(alert)}
    `.trim();
  }

  /**
   * Get action recommendation based on alert
   */
  private getActionRecommendation(alert: Alert): string {
    switch (alert.metric) {
      case 'Latency':
        return '- Check endpoint health\n- Review load balancer distribution\n- Consider scaling resources';
      
      case 'ErrorRate':
        return '- Check service logs\n- Verify AWS service status\n- Review recent deployments';
      
      case 'HourlyCost':
        return '- Review cache hit rates\n- Check for runaway processes\n- Consider throttling non-critical features';
      
      case 'CacheHitRate':
        return '- Review cache configuration\n- Check cache TTL settings\n- Monitor cache memory usage';
      
      default:
        return '- Investigate service logs\n- Check AWS console for issues';
    }
  }

  /**
   * Check if alert is duplicate (within last 5 minutes)
   */
  private isDuplicateAlert(alert: Alert): boolean {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    
    return this.alertHistory.some(
      h =>
        h.service === alert.service &&
        h.metric === alert.metric &&
        h.severity === alert.severity &&
        h.timestamp > fiveMinutesAgo
    );
  }

  /**
   * Send Slack alert
   */
  private async sendSlackAlert(alert: Alert, message: string): Promise<void> {
    if (!this.config.escalation.slackWebhook) return;

    const color = {
      info: '#36a64f',
      warning: '#ff9900',
      critical: '#ff0000',
    }[alert.severity];

    const payload = {
      attachments: [
        {
          color,
          title: `${alert.severity.toUpperCase()}: ${alert.service} Alert`,
          text: message,
          footer: 'ERP AI Monitoring',
          ts: Math.floor(alert.timestamp.getTime() / 1000),
        },
      ],
    };

    try {
      await fetch(this.config.escalation.slackWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (error) {
      console.error('Failed to send Slack alert:', error);
    }
  }

  /**
   * Send PagerDuty alert
   */
  private async sendPagerDutyAlert(alert: Alert, message: string): Promise<void> {
    if (!this.config.escalation.pagerDutyKey) return;

    const payload = {
      routing_key: this.config.escalation.pagerDutyKey,
      event_action: 'trigger',
      payload: {
        summary: `${alert.service}: ${alert.message}`,
        severity: alert.severity,
        source: 'ERP AI Monitoring',
        timestamp: alert.timestamp.toISOString(),
        custom_details: {
          metric: alert.metric,
          value: alert.value,
          threshold: alert.threshold,
        },
      },
    };

    try {
      await fetch('https://events.pagerduty.com/v2/enqueue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (error) {
      console.error('Failed to send PagerDuty alert:', error);
    }
  }

  /**
   * Calculate error rate for service
   */
  private async calculateErrorRate(service: string): Promise<number> {
    // This would query CloudWatch for recent error metrics
    // Simplified implementation
    const recentAlerts = this.alertHistory
      .filter(a => a.service === service && a.metric === 'Errors')
      .slice(-100);
    
    if (recentAlerts.length === 0) return 0;
    
    return recentAlerts.length / 100;
  }

  /**
   * Calculate hourly cost
   */
  private async calculateHourlyCost(): Promise<number> {
    // This would query CloudWatch for cost metrics
    // Simplified implementation
    const recentCosts = this.alertHistory
      .filter(a => a.metric === 'Cost')
      .slice(-60); // Last hour (assuming 1 metric per minute)
    
    if (recentCosts.length === 0) return 0;
    
    return recentCosts.reduce((sum, a) => sum + a.value, 0);
  }

  /**
   * Calculate cache hit rate
   */
  private async calculateCacheHitRate(service: string): Promise<number> {
    // This would query CloudWatch for cache metrics
    // Simplified implementation
    const recentCacheMetrics = this.alertHistory
      .filter(a => a.service === service && a.metric === 'CacheHit')
      .slice(-100);
    
    if (recentCacheMetrics.length === 0) return 1;
    
    const hits = recentCacheMetrics.filter(a => a.value === 1).length;
    return hits / recentCacheMetrics.length;
  }

  /**
   * Get monitoring dashboard data
   */
  getDashboardData(): {
    recentAlerts: Alert[];
    alertsByService: Record<string, number>;
    alertsBySeverity: Record<string, number>;
  } {
    const recentAlerts = this.alertHistory.slice(-50);
    
    const alertsByService: Record<string, number> = {};
    const alertsBySeverity: Record<string, number> = {
      info: 0,
      warning: 0,
      critical: 0,
    };

    this.alertHistory.forEach(alert => {
      alertsByService[alert.service] = (alertsByService[alert.service] || 0) + 1;
      alertsBySeverity[alert.severity]++;
    });

    return {
      recentAlerts,
      alertsByService,
      alertsBySeverity,
    };
  }
}

/**
 * Create production monitoring service
 */
export function createProductionMonitoring(): ProductionMonitoringService {
  const config: MonitoringConfig = {
    cloudwatch: {
      region: process.env.AWS_REGION || 'ap-south-1',
      namespace: process.env.CLOUDWATCH_NAMESPACE || 'ERP-AI-Production',
      logGroup: process.env.CLOUDWATCH_LOG_GROUP || '/aws/erp/ai-services',
    },
    sns: {
      region: process.env.AWS_REGION || 'ap-south-1',
      topicArn: process.env.SNS_TOPIC_ARN || '',
    },
    thresholds: {
      errorRate: 0.05, // 5%
      latencyP95: 2000, // 2 seconds
      costPerHour: 10, // $10/hour
      cacheHitRate: 0.7, // 70%
    },
    escalation: {
      email: process.env.ALERT_EMAIL || '',
      slackWebhook: process.env.ALERT_SLACK_WEBHOOK,
      pagerDutyKey: process.env.PAGERDUTY_INTEGRATION_KEY,
    },
  };

  return new ProductionMonitoringService(config);
}
