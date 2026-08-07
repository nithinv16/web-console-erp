// @ts-nocheck
/**
 * AI Audit Logger Service
 * 
 * Comprehensive audit logging for all AI service usage including:
 * - Service invocations and responses
 * - User actions and permissions
 * - Data access and modifications
 * - Security events and violations
 * - Cost tracking and budget alerts
 * - Performance metrics
 * 
 * @requires @aws-sdk/client-dynamodb - Already installed
 * @requires @aws-sdk/client-cloudwatch-logs - Install with: npm install @aws-sdk/client-cloudwatch-logs
 */

import { DynamoDBClient, PutItemCommand, QueryCommand, BatchWriteItemCommand } from '@aws-sdk/client-dynamodb';
// Note: Install @aws-sdk/client-cloudwatch-logs for CloudWatch integration
// npm install @aws-sdk/client-cloudwatch-logs
import type { CloudWatchLogsClient, PutLogEventsCommand, CreateLogStreamCommand } from '@aws-sdk/client-cloudwatch-logs';

export interface AuditLogEntry {
  id: string;
  timestamp: Date;
  userId: string;
  tenantId: string;
  service: string;
  operation: string;
  action: AuditAction;
  status: 'success' | 'failure' | 'partial';
  details: AuditDetails;
  metadata: Record<string, any>;
}

export interface AuditDetails {
  requestId: string;
  ipAddress?: string;
  userAgent?: string;
  inputSize?: number;
  outputSize?: number;
  latency?: number;
  cost?: number;
  errorMessage?: string;
  errorCode?: string;
  dataClassification?: 'public' | 'internal' | 'confidential' | 'restricted';
  piiDetected?: boolean;
  securityViolations?: string[];
}

export type AuditAction =
  | 'ai.bedrock.invoke'
  | 'ai.bedrock.stream'
  | 'ai.translate.translate'
  | 'ai.translate.batch'
  | 'ai.transcribe.transcribe'
  | 'ai.polly.synthesize'
  | 'ai.comprehend.analyze'
  | 'ai.comprehend.detectPii'
  | 'ai.sagemaker.invoke'
  | 'ai.forecast.query'
  | 'ai.security.encrypt'
  | 'ai.security.decrypt'
  | 'ai.security.sanitize'
  | 'ai.cache.hit'
  | 'ai.cache.miss'
  | 'ai.cost.alert'
  | 'ai.permission.denied'
  | 'ai.security.violation';

export interface AuditLoggerConfig {
  region: string;
  dynamoTableName: string;
  cloudWatchLogGroup: string;
  cloudWatchLogStream: string;
  enableCloudWatch: boolean;
  enableDynamoDB: boolean;
  retentionDays: number;
}

export interface AuditQuery {
  tenantId?: string;
  userId?: string;
  service?: string;
  action?: AuditAction;
  startDate?: Date;
  endDate?: Date;
  status?: 'success' | 'failure' | 'partial';
  limit?: number;
}

/**
 * AI Audit Logger Service
 */
export class AIAuditLogger {
  private dynamoClient: DynamoDBClient;
  private cloudWatchClient: any; // CloudWatchLogsClient - requires @aws-sdk/client-cloudwatch-logs
  private config: AuditLoggerConfig;
  private logBuffer: AuditLogEntry[];
  private flushInterval: NodeJS.Timeout | null;
  
  constructor(config: AuditLoggerConfig) {
    this.config = config;
    this.dynamoClient = new DynamoDBClient({ region: config.region });
    
    // Initialize CloudWatch client if enabled
    if (config.enableCloudWatch) {
      try {
        const { CloudWatchLogsClient } = require('@aws-sdk/client-cloudwatch-logs');
        this.cloudWatchClient = new CloudWatchLogsClient({ region: config.region });
      } catch (error) {
        console.warn('CloudWatch client not available. Install @aws-sdk/client-cloudwatch-logs for CloudWatch logging.');
        this.cloudWatchClient = null;
        this.config.enableCloudWatch = false;
      }
    }
    
    this.logBuffer = [];
    this.flushInterval = null;
    
    // Start auto-flush every 30 seconds
    this.startAutoFlush();
  }
  
  /**
   * Log an AI service invocation
   */
  async logAIInvocation(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): Promise<void> {
    const logEntry: AuditLogEntry = {
      id: this.generateLogId(),
      timestamp: new Date(),
      ...entry,
    };
    
    // Add to buffer
    this.logBuffer.push(logEntry);
    
    // Flush if buffer is large
    if (this.logBuffer.length >= 10) {
      await this.flush();
    }
  }
  
  /**
   * Log a security event
   */
  async logSecurityEvent(
    userId: string,
    tenantId: string,
    service: string,
    violation: string,
    details: Partial<AuditDetails>
  ): Promise<void> {
    await this.logAIInvocation({
      userId,
      tenantId,
      service,
      operation: 'security_check',
      action: 'ai.security.violation',
      status: 'failure',
      details: {
        requestId: this.generateRequestId(),
        securityViolations: [violation],
        ...details,
      },
      metadata: {
        severity: 'high',
        requiresReview: true,
      },
    });
    
    // Immediately flush security events
    await this.flush();
  }
  
  /**
   * Log a permission denial
   */
  async logPermissionDenied(
    userId: string,
    tenantId: string,
    service: string,
    operation: string,
    reason: string
  ): Promise<void> {
    await this.logAIInvocation({
      userId,
      tenantId,
      service,
      operation,
      action: 'ai.permission.denied',
      status: 'failure',
      details: {
        requestId: this.generateRequestId(),
        errorMessage: reason,
      },
      metadata: {
        severity: 'medium',
      },
    });
  }
  
  /**
   * Log a cost alert
   */
  async logCostAlert(
    tenantId: string,
    service: string,
    currentCost: number,
    budgetLimit: number,
    alertType: 'warning' | 'critical'
  ): Promise<void> {
    await this.logAIInvocation({
      userId: 'system',
      tenantId,
      service,
      operation: 'cost_monitoring',
      action: 'ai.cost.alert',
      status: 'success',
      details: {
        requestId: this.generateRequestId(),
        cost: currentCost,
      },
      metadata: {
        budgetLimit,
        alertType,
        percentageUsed: (currentCost / budgetLimit) * 100,
      },
    });
    
    // Immediately flush cost alerts
    await this.flush();
  }
  
  /**
   * Log cache hit/miss
   */
  async logCacheEvent(
    userId: string,
    tenantId: string,
    service: string,
    operation: string,
    hit: boolean,
    costSaved?: number
  ): Promise<void> {
    await this.logAIInvocation({
      userId,
      tenantId,
      service,
      operation,
      action: hit ? 'ai.cache.hit' : 'ai.cache.miss',
      status: 'success',
      details: {
        requestId: this.generateRequestId(),
        cost: costSaved,
      },
      metadata: {
        cacheHit: hit,
      },
    });
  }
  
  /**
   * Flush buffered logs to storage
   */
  async flush(): Promise<void> {
    if (this.logBuffer.length === 0) {
      return;
    }
    
    const logsToFlush = [...this.logBuffer];
    this.logBuffer = [];
    
    // Write to DynamoDB
    if (this.config.enableDynamoDB) {
      await this.writeToDynamoDB(logsToFlush);
    }
    
    // Write to CloudWatch
    if (this.config.enableCloudWatch) {
      await this.writeToCloudWatch(logsToFlush);
    }
  }
  
  /**
   * Write logs to DynamoDB
   */
  private async writeToDynamoDB(logs: AuditLogEntry[]): Promise<void> {
    try {
      // Batch write in chunks of 25 (DynamoDB limit)
      const chunks = this.chunkArray(logs, 25);
      
      for (const chunk of chunks) {
        const command = new BatchWriteItemCommand({
          RequestItems: {
            [this.config.dynamoTableName]: chunk.map(log => ({
              PutRequest: {
                Item: {
                  id: { S: log.id },
                  timestamp: { N: log.timestamp.getTime().toString() },
                  userId: { S: log.userId },
                  tenantId: { S: log.tenantId },
                  service: { S: log.service },
                  operation: { S: log.operation },
                  action: { S: log.action },
                  status: { S: log.status },
                  details: { S: JSON.stringify(log.details) },
                  metadata: { S: JSON.stringify(log.metadata) },
                  ttl: { N: this.calculateTTL().toString() },
                },
              },
            })),
          },
        });
        
        await this.dynamoClient.send(command);
      }
    } catch (error) {
      console.error('Failed to write audit logs to DynamoDB:', error);
    }
  }
  
  /**
   * Write logs to CloudWatch
   */
  private async writeToCloudWatch(logs: AuditLogEntry[]): Promise<void> {
    if (!this.cloudWatchClient) {
      return; // CloudWatch not available
    }
    
    try {
      const { PutLogEventsCommand } = require('@aws-sdk/client-cloudwatch-logs');
      const command = new PutLogEventsCommand({
        logGroupName: this.config.cloudWatchLogGroup,
        logStreamName: this.config.cloudWatchLogStream,
        logEvents: logs.map(log => ({
          timestamp: log.timestamp.getTime(),
          message: JSON.stringify(log),
        })),
      });
      
      await this.cloudWatchClient.send(command);
    } catch (error) {
      // If log stream doesn't exist, create it
      if ((error as any).name === 'ResourceNotFoundException') {
        await this.createLogStream();
        await this.writeToCloudWatch(logs);
      } else {
        console.error('Failed to write audit logs to CloudWatch:', error);
      }
    }
  }
  
  /**
   * Create CloudWatch log stream
   */
  private async createLogStream(): Promise<void> {
    if (!this.cloudWatchClient) {
      return;
    }
    
    try {
      const { CreateLogStreamCommand } = require('@aws-sdk/client-cloudwatch-logs');
      const command = new CreateLogStreamCommand({
        logGroupName: this.config.cloudWatchLogGroup,
        logStreamName: this.config.cloudWatchLogStream,
      });
      
      await this.cloudWatchClient.send(command);
    } catch (error) {
      console.error('Failed to create CloudWatch log stream:', error);
    }
  }
  
  /**
   * Query audit logs
   */
  async queryLogs(query: AuditQuery): Promise<AuditLogEntry[]> {
    if (!this.config.enableDynamoDB) {
      throw new Error('DynamoDB is not enabled for audit logging');
    }
    
    const params: any = {
      TableName: this.config.dynamoTableName,
      Limit: query.limit || 100,
    };
    
    // Build query expression
    const expressions: string[] = [];
    const attributeValues: Record<string, any> = {};
    
    if (query.tenantId) {
      expressions.push('tenantId = :tenantId');
      attributeValues[':tenantId'] = { S: query.tenantId };
    }
    
    if (query.userId) {
      expressions.push('userId = :userId');
      attributeValues[':userId'] = { S: query.userId };
    }
    
    if (query.service) {
      expressions.push('service = :service');
      attributeValues[':service'] = { S: query.service };
    }
    
    if (query.action) {
      expressions.push('action = :action');
      attributeValues[':action'] = { S: query.action };
    }
    
    if (query.status) {
      expressions.push('status = :status');
      attributeValues[':status'] = { S: query.status };
    }
    
    if (query.startDate) {
      expressions.push('timestamp >= :startDate');
      attributeValues[':startDate'] = { N: query.startDate.getTime().toString() };
    }
    
    if (query.endDate) {
      expressions.push('timestamp <= :endDate');
      attributeValues[':endDate'] = { N: query.endDate.getTime().toString() };
    }
    
    if (expressions.length > 0) {
      params.FilterExpression = expressions.join(' AND ');
      params.ExpressionAttributeValues = attributeValues;
    }
    
    const command = new QueryCommand(params);
    const response = await this.dynamoClient.send(command);
    
    return (response.Items || []).map(item => this.parseDynamoDBItem(item));
  }
  
  /**
   * Get audit statistics
   */
  async getStatistics(
    tenantId: string,
    startDate: Date,
    endDate: Date
  ): Promise<AuditStatistics> {
    const logs = await this.queryLogs({
      tenantId,
      startDate,
      endDate,
      limit: 10000,
    });
    
    const stats: AuditStatistics = {
      totalInvocations: logs.length,
      successfulInvocations: logs.filter(l => l.status === 'success').length,
      failedInvocations: logs.filter(l => l.status === 'failure').length,
      totalCost: logs.reduce((sum, l) => sum + (l.details.cost || 0), 0),
      averageLatency: this.calculateAverage(logs.map(l => l.details.latency || 0)),
      serviceBreakdown: this.groupByService(logs),
      actionBreakdown: this.groupByAction(logs),
      securityViolations: logs.filter(l => l.action === 'ai.security.violation').length,
      permissionDenials: logs.filter(l => l.action === 'ai.permission.denied').length,
      cacheHitRate: this.calculateCacheHitRate(logs),
    };
    
    return stats;
  }
  
  /**
   * Parse DynamoDB item to AuditLogEntry
   */
  private parseDynamoDBItem(item: Record<string, any>): AuditLogEntry {
    return {
      id: item.id.S,
      timestamp: new Date(parseInt(item.timestamp.N)),
      userId: item.userId.S,
      tenantId: item.tenantId.S,
      service: item.service.S,
      operation: item.operation.S,
      action: item.action.S as AuditAction,
      status: item.status.S as 'success' | 'failure' | 'partial',
      details: JSON.parse(item.details.S),
      metadata: JSON.parse(item.metadata.S),
    };
  }
  
  /**
   * Calculate TTL for log retention
   */
  private calculateTTL(): number {
    const now = Date.now();
    const retentionMs = this.config.retentionDays * 24 * 60 * 60 * 1000;
    return Math.floor((now + retentionMs) / 1000);
  }
  
  /**
   * Generate unique log ID
   */
  private generateLogId(): string {
    return `log_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
  }
  
  /**
   * Generate request ID
   */
  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
  }
  
  /**
   * Chunk array into smaller arrays
   */
  private chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }
  
  /**
   * Calculate average
   */
  private calculateAverage(numbers: number[]): number {
    if (numbers.length === 0) return 0;
    return numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
  }
  
  /**
   * Group logs by service
   */
  private groupByService(logs: AuditLogEntry[]): Record<string, number> {
    const grouped: Record<string, number> = {};
    for (const log of logs) {
      grouped[log.service] = (grouped[log.service] || 0) + 1;
    }
    return grouped;
  }
  
  /**
   * Group logs by action
   */
  private groupByAction(logs: AuditLogEntry[]): Record<string, number> {
    const grouped: Record<string, number> = {};
    for (const log of logs) {
      grouped[log.action] = (grouped[log.action] || 0) + 1;
    }
    return grouped;
  }
  
  /**
   * Calculate cache hit rate
   */
  private calculateCacheHitRate(logs: AuditLogEntry[]): number {
    const cacheEvents = logs.filter(
      l => l.action === 'ai.cache.hit' || l.action === 'ai.cache.miss'
    );
    
    if (cacheEvents.length === 0) return 0;
    
    const hits = cacheEvents.filter(l => l.action === 'ai.cache.hit').length;
    return (hits / cacheEvents.length) * 100;
  }
  
  /**
   * Start auto-flush timer
   */
  private startAutoFlush(): void {
    this.flushInterval = setInterval(() => {
      this.flush().catch(error => {
        console.error('Auto-flush failed:', error);
      });
    }, 30000); // Flush every 30 seconds
  }
  
  /**
   * Stop auto-flush and flush remaining logs
   */
  async shutdown(): Promise<void> {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
    
    await this.flush();
  }
}

export interface AuditStatistics {
  totalInvocations: number;
  successfulInvocations: number;
  failedInvocations: number;
  totalCost: number;
  averageLatency: number;
  serviceBreakdown: Record<string, number>;
  actionBreakdown: Record<string, number>;
  securityViolations: number;
  permissionDenials: number;
  cacheHitRate: number;
}

/**
 * Create default audit logger configuration
 */
export function createDefaultAuditLoggerConfig(region: string = 'ap-south-1'): AuditLoggerConfig {
  return {
    region,
    dynamoTableName: process.env.AWS_AUDIT_TABLE_NAME || 'erp-ai-audit-logs',
    cloudWatchLogGroup: '/aws/erp/ai-audit',
    cloudWatchLogStream: `audit-${new Date().toISOString().split('T')[0]}`,
    enableCloudWatch: true,
    enableDynamoDB: true,
    retentionDays: 90, // 90 days retention
  };
}
