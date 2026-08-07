// @ts-nocheck
/**
 * CloudWatch Metrics Integration for AWS AI Services
 * 
 * Sends performance metrics to AWS CloudWatch for monitoring and alerting.
 * Integrates with CloudWatch Dashboards and Alarms.
 * 
 * Note: Requires @aws-sdk/client-cloudwatch package
 * Install with: npm install @aws-sdk/client-cloudwatch
 */

import { getAWSConfig, getAWSCredentials, getAWSRegion } from '../../config/aws-config';

// Type definitions for CloudWatch SDK (will be replaced when SDK is installed)
type MetricDatum = any;
type CloudWatchClient = any;
type PutMetricDataCommand = any;

interface CloudWatchMetric {
  metricName: string;
  value: number;
  unit: 'Seconds' | 'Milliseconds' | 'Count' | 'Percent' | 'None';
  dimensions?: Record<string, string>;
  timestamp?: Date;
}

interface AIServiceMetric {
  service: string;
  operation: string;
  latency: number;
  cost: number;
  success: boolean;
  errorType?: string;
  modelVersion?: string;
  cacheHit?: boolean;
}

class CloudWatchMetricsService {
  private client: CloudWatchClient;
  private namespace: string;
  private batchSize = 20; // CloudWatch allows max 20 metrics per request
  private metricBuffer: MetricDatum[] = [];
  private flushInterval: NodeJS.Timeout | null = null;
  private enabled: boolean;
  
  constructor(namespace = 'ERP/AI') {
    this.namespace = namespace;
    this.enabled = false;
    
    try {
      // Check if CloudWatch SDK is available
      const CloudWatchClientModule = require('@aws-sdk/client-cloudwatch');
      const CloudWatchClientClass = CloudWatchClientModule.CloudWatchClient;
      const PutMetricDataCommandClass = CloudWatchClientModule.PutMetricDataCommand;
      
      const region = getAWSRegion();
      const credentials = getAWSCredentials();
      
      this.client = new CloudWatchClientClass({
        region,
        credentials,
      });
      this.enabled = true;
      
      // Auto-flush every 60 seconds
      this.startAutoFlush();
    } catch (error) {
      console.warn('CloudWatch metrics disabled (SDK not installed or configuration error):', (error as Error).message);
      console.warn('To enable CloudWatch metrics, install: npm install @aws-sdk/client-cloudwatch');
    }
  }
  
  /**
   * Track AI service call metrics
   */
  async trackAIServiceCall(metric: AIServiceMetric): Promise<void> {
    if (!this.enabled) {
      return;
    }
    
    const timestamp = new Date();
    
    // Latency metric
    this.addMetric({
      metricName: 'Latency',
      value: metric.latency,
      unit: 'Milliseconds',
      dimensions: {
        Service: metric.service,
        Operation: metric.operation,
      },
      timestamp,
    });
    
    // Cost metric
    this.addMetric({
      metricName: 'Cost',
      value: metric.cost,
      unit: 'None',
      dimensions: {
        Service: metric.service,
        Operation: metric.operation,
      },
      timestamp,
    });
    
    // Success/failure metric
    this.addMetric({
      metricName: 'CallCount',
      value: 1,
      unit: 'Count',
      dimensions: {
        Service: metric.service,
        Operation: metric.operation,
        Status: metric.success ? 'Success' : 'Failure',
      },
      timestamp,
    });
    
    // Error type metric (if failed)
    if (!metric.success && metric.errorType) {
      this.addMetric({
        metricName: 'ErrorCount',
        value: 1,
        unit: 'Count',
        dimensions: {
          Service: metric.service,
          Operation: metric.operation,
          ErrorType: metric.errorType,
        },
        timestamp,
      });
    }
    
    // Cache hit metric
    if (metric.cacheHit !== undefined) {
      this.addMetric({
        metricName: 'CacheHit',
        value: metric.cacheHit ? 1 : 0,
        unit: 'Count',
        dimensions: {
          Service: metric.service,
          Operation: metric.operation,
        },
        timestamp,
      });
    }
    
    // Model version metric
    if (metric.modelVersion) {
      this.addMetric({
        metricName: 'ModelUsage',
        value: 1,
        unit: 'Count',
        dimensions: {
          Service: metric.service,
          ModelVersion: metric.modelVersion,
        },
        timestamp,
      });
    }
    
    // Flush if buffer is full
    if (this.metricBuffer.length >= this.batchSize) {
      await this.flush();
    }
  }
  
  /**
   * Track cache performance
   */
  async trackCachePerformance(
    service: string,
    hitRate: number,
    totalRequests: number,
    costSavings: number
  ): Promise<void> {
    if (!this.enabled) {
      return;
    }
    
    const timestamp = new Date();
    
    this.addMetric({
      metricName: 'CacheHitRate',
      value: hitRate * 100,
      unit: 'Percent',
      dimensions: {
        Service: service,
      },
      timestamp,
    });
    
    this.addMetric({
      metricName: 'CacheRequests',
      value: totalRequests,
      unit: 'Count',
      dimensions: {
        Service: service,
      },
      timestamp,
    });
    
    this.addMetric({
      metricName: 'CacheCostSavings',
      value: costSavings,
      unit: 'None',
      dimensions: {
        Service: service,
      },
      timestamp,
    });
  }
  
  /**
   * Track model accuracy
   */
  async trackModelAccuracy(
    modelName: string,
    accuracy: number,
    precision?: number,
    recall?: number,
    f1Score?: number
  ): Promise<void> {
    if (!this.enabled) {
      return;
    }
    
    const timestamp = new Date();
    
    this.addMetric({
      metricName: 'ModelAccuracy',
      value: accuracy * 100,
      unit: 'Percent',
      dimensions: {
        Model: modelName,
      },
      timestamp,
    });
    
    if (precision !== undefined) {
      this.addMetric({
        metricName: 'ModelPrecision',
        value: precision * 100,
        unit: 'Percent',
        dimensions: {
          Model: modelName,
        },
        timestamp,
      });
    }
    
    if (recall !== undefined) {
      this.addMetric({
        metricName: 'ModelRecall',
        value: recall * 100,
        unit: 'Percent',
        dimensions: {
          Model: modelName,
        },
        timestamp,
      });
    }
    
    if (f1Score !== undefined) {
      this.addMetric({
        metricName: 'ModelF1Score',
        value: f1Score * 100,
        unit: 'Percent',
        dimensions: {
          Model: modelName,
        },
        timestamp,
      });
    }
  }
  
  /**
   * Track budget and cost metrics
   */
  async trackBudgetMetrics(
    dailySpend: number,
    monthlySpend: number,
    dailyBudget: number,
    monthlyBudget: number
  ): Promise<void> {
    if (!this.enabled) {
      return;
    }
    
    const timestamp = new Date();
    
    this.addMetric({
      metricName: 'DailySpend',
      value: dailySpend,
      unit: 'None',
      timestamp,
    });
    
    this.addMetric({
      metricName: 'MonthlySpend',
      value: monthlySpend,
      unit: 'None',
      timestamp,
    });
    
    this.addMetric({
      metricName: 'DailyBudgetUtilization',
      value: (dailySpend / dailyBudget) * 100,
      unit: 'Percent',
      timestamp,
    });
    
    this.addMetric({
      metricName: 'MonthlyBudgetUtilization',
      value: (monthlySpend / monthlyBudget) * 100,
      unit: 'Percent',
      timestamp,
    });
  }
  
  /**
   * Add a metric to the buffer
   */
  private addMetric(metric: CloudWatchMetric): void {
    const dimensions = metric.dimensions
      ? Object.entries(metric.dimensions).map(([name, value]) => ({
          Name: name,
          Value: value,
        }))
      : [];
    
    this.metricBuffer.push({
      MetricName: metric.metricName,
      Value: metric.value,
      Unit: metric.unit,
      Timestamp: metric.timestamp || new Date(),
      Dimensions: dimensions,
    });
  }
  
  /**
   * Flush metrics to CloudWatch
   */
  async flush(): Promise<void> {
    if (!this.enabled || this.metricBuffer.length === 0) {
      return;
    }
    
    try {
      const PutMetricDataCommandModule = require('@aws-sdk/client-cloudwatch');
      const PutMetricDataCommandClass = PutMetricDataCommandModule.PutMetricDataCommand;
      
      // Send metrics in batches of 20
      while (this.metricBuffer.length > 0) {
        const batch = this.metricBuffer.splice(0, this.batchSize);
        
        const command = new PutMetricDataCommandClass({
          Namespace: this.namespace,
          MetricData: batch,
        });
        
        await this.client.send(command);
      }
    } catch (error) {
      console.error('Failed to send metrics to CloudWatch:', error);
      // Clear buffer to prevent memory leak
      this.metricBuffer = [];
    }
  }
  
  /**
   * Start auto-flush timer
   */
  private startAutoFlush(): void {
    if (this.flushInterval) {
      return;
    }
    
    this.flushInterval = setInterval(() => {
      this.flush().catch(error => {
        console.error('Auto-flush failed:', error);
      });
    }, 60000); // Flush every 60 seconds
  }
  
  /**
   * Stop auto-flush timer
   */
  stopAutoFlush(): void {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
  }
  
  /**
   * Create custom metric
   */
  async putCustomMetric(
    metricName: string,
    value: number,
    unit: CloudWatchMetric['unit'],
    dimensions?: Record<string, string>
  ): Promise<void> {
    if (!this.enabled) {
      return;
    }
    
    this.addMetric({
      metricName,
      value,
      unit,
      dimensions,
      timestamp: new Date(),
    });
    
    // Flush immediately for custom metrics
    await this.flush();
  }
  
  /**
   * Get CloudWatch dashboard URL
   */
  getDashboardUrl(region: string): string {
    return `https://console.aws.amazon.com/cloudwatch/home?region=${region}#dashboards:name=${this.namespace.replace('/', '-')}`;
  }
  
  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    this.stopAutoFlush();
    await this.flush();
  }
}

// Singleton instance
let cloudWatchMetricsInstance: CloudWatchMetricsService | null = null;

export function getCloudWatchMetrics(): CloudWatchMetricsService {
  if (!cloudWatchMetricsInstance) {
    cloudWatchMetricsInstance = new CloudWatchMetricsService();
  }
  return cloudWatchMetricsInstance;
}

export { CloudWatchMetricsService, type CloudWatchMetric, type AIServiceMetric };
