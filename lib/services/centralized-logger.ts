// @ts-nocheck
/**
 * Centralized Logging Service
 * 
 * Provides comprehensive logging with error categorization, grouping, and alerting
 * Requirements: 12.1, 12.2, 12.3, 12.5
 */

import { createClient } from '@/lib/supabase';

export type ErrorSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type LogLevel = 'ERROR' | 'WARN' | 'INFO' | 'DEBUG';

export interface LogEntry {
  id?: string;
  timestamp: Date;
  level: LogLevel;
  severity?: ErrorSeverity;
  message: string;
  error_message?: string;
  stack_trace?: string;
  user_id?: string;
  page_url?: string;
  user_agent?: string;
  ip_address?: string;
  request_id?: string;
  context?: Record<string, any>;
  error_hash?: string; // For grouping similar errors
  occurrence_count?: number;
  first_occurred?: Date;
  last_occurred?: Date;
}

export interface ErrorGroup {
  error_hash: string;
  message: string;
  severity: ErrorSeverity;
  occurrence_count: number;
  first_occurred: Date;
  last_occurred: Date;
  affected_users: string[];
  resolution_status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'IGNORED';
}

export class CentralizedLogger {
  private static instance: CentralizedLogger;
  private supabase = createClient();
  private logBuffer: LogEntry[] = [];
  private flushInterval: NodeJS.Timeout | null = null;
  private readonly BUFFER_SIZE = 10;
  private readonly FLUSH_INTERVAL = 5000; // 5 seconds

  private constructor() {
    // Start auto-flush
    this.startAutoFlush();
    
    // Flush on page unload (browser only)
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => this.flush());
    }
  }

  static getInstance(): CentralizedLogger {
    if (!CentralizedLogger.instance) {
      CentralizedLogger.instance = new CentralizedLogger();
    }
    return CentralizedLogger.instance;
  }

  /**
   * Log an error with full context
   */
  async logError(
    error: Error | string,
    context?: {
      userId?: string;
      pageUrl?: string;
      severity?: ErrorSeverity;
      additionalContext?: Record<string, any>;
    }
  ): Promise<void> {
    const errorMessage = typeof error === 'string' ? error : error.message;
    const stackTrace = typeof error === 'string' ? undefined : error.stack;
    
    const logEntry: LogEntry = {
      timestamp: new Date(),
      level: 'ERROR',
      severity: context?.severity || this.categorizeSeverity(errorMessage),
      message: errorMessage,
      error_message: errorMessage,
      stack_trace: stackTrace,
      user_id: context?.userId || this.getCurrentUserId(),
      page_url: context?.pageUrl || this.getCurrentPageUrl(),
      user_agent: this.getUserAgent(),
      ip_address: await this.getClientIP(),
      request_id: this.generateRequestId(),
      context: context?.additionalContext,
      error_hash: this.generateErrorHash(errorMessage, stackTrace),
    };

    await this.addToBuffer(logEntry);
    
    // Send critical alerts immediately
    if (logEntry.severity === 'CRITICAL') {
      await this.flush();
      await this.sendCriticalAlert(logEntry);
    }
  }

  /**
   * Log a warning
   */
  async logWarning(
    message: string,
    context?: {
      userId?: string;
      pageUrl?: string;
      additionalContext?: Record<string, any>;
    }
  ): Promise<void> {
    const logEntry: LogEntry = {
      timestamp: new Date(),
      level: 'WARN',
      severity: 'MEDIUM',
      message,
      user_id: context?.userId || this.getCurrentUserId(),
      page_url: context?.pageUrl || this.getCurrentPageUrl(),
      user_agent: this.getUserAgent(),
      context: context?.additionalContext,
    };

    await this.addToBuffer(logEntry);
  }

  /**
   * Log an info message
   */
  async logInfo(
    message: string,
    context?: {
      userId?: string;
      additionalContext?: Record<string, any>;
    }
  ): Promise<void> {
    const logEntry: LogEntry = {
      timestamp: new Date(),
      level: 'INFO',
      message,
      user_id: context?.userId || this.getCurrentUserId(),
      context: context?.additionalContext,
    };

    await this.addToBuffer(logEntry);
  }

  /**
   * Log a debug message
   */
  async logDebug(
    message: string,
    context?: Record<string, any>
  ): Promise<void> {
    // Only log debug in development
    if (process.env.NODE_ENV !== 'production') {
      const logEntry: LogEntry = {
        timestamp: new Date(),
        level: 'DEBUG',
        message,
        context,
      };

      console.debug('[DEBUG]', message, context);
      await this.addToBuffer(logEntry);
    }
  }

  /**
   * Add log entry to buffer
   */
  private async addToBuffer(entry: LogEntry): Promise<void> {
    this.logBuffer.push(entry);
    
    // Flush if buffer is full
    if (this.logBuffer.length >= this.BUFFER_SIZE) {
      await this.flush();
    }
  }

  /**
   * Flush buffer to database
   */
  async flush(): Promise<void> {
    if (this.logBuffer.length === 0) return;

    const entries = [...this.logBuffer];
    this.logBuffer = [];

    try {
      const { error } = await this.supabase
        .from('system_logs')
        .insert(entries);

      if (error) {
        console.error('Failed to flush logs:', error);
        // Re-add to buffer on failure
        this.logBuffer.unshift(...entries);
      }
    } catch (err) {
      console.error('Error flushing logs:', err);
      // Re-add to buffer on failure
      this.logBuffer.unshift(...entries);
    }
  }

  /**
   * Start auto-flush interval
   */
  private startAutoFlush(): void {
    this.flushInterval = setInterval(() => {
      this.flush();
    }, this.FLUSH_INTERVAL);
  }

  /**
   * Stop auto-flush interval
   */
  stopAutoFlush(): void {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
  }

  /**
   * Categorize error severity based on message
   */
  private categorizeSeverity(message: string): ErrorSeverity {
    const lowerMessage = message.toLowerCase();
    
    // Critical: System down, database errors, authentication failures
    if (
      lowerMessage.includes('database') ||
      lowerMessage.includes('connection') ||
      lowerMessage.includes('authentication') ||
      lowerMessage.includes('unauthorized') ||
      lowerMessage.includes('system down') ||
      lowerMessage.includes('fatal')
    ) {
      return 'CRITICAL';
    }
    
    // High: Feature broken, API failures
    if (
      lowerMessage.includes('api') ||
      lowerMessage.includes('failed to') ||
      lowerMessage.includes('cannot') ||
      lowerMessage.includes('unable to') ||
      lowerMessage.includes('error')
    ) {
      return 'HIGH';
    }
    
    // Medium: Degraded performance, warnings
    if (
      lowerMessage.includes('slow') ||
      lowerMessage.includes('timeout') ||
      lowerMessage.includes('warning') ||
      lowerMessage.includes('deprecated')
    ) {
      return 'MEDIUM';
    }
    
    // Low: Cosmetic issues
    return 'LOW';
  }

  /**
   * Generate error hash for grouping
   */
  private generateErrorHash(message: string, stackTrace?: string): string {
    // Use first line of stack trace or message for grouping
    const key = stackTrace 
      ? stackTrace.split('\n')[0] 
      : message;
    
    // Simple hash function
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      const char = key.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash).toString(36);
  }

  /**
   * Send critical alert
   */
  private async sendCriticalAlert(logEntry: LogEntry): Promise<void> {
    try {
      // Send alert via API
      await fetch('/api/alerts/critical', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          severity: logEntry.severity,
          message: logEntry.message,
          error_message: logEntry.error_message,
          stack_trace: logEntry.stack_trace,
          user_id: logEntry.user_id,
          page_url: logEntry.page_url,
          timestamp: logEntry.timestamp,
        }),
      });
    } catch (err) {
      console.error('Failed to send critical alert:', err);
    }
  }

  /**
   * Get current user ID
   */
  private getCurrentUserId(): string | undefined {
    if (typeof window === 'undefined') return undefined;
    
    try {
      // Try to get from session storage or auth context
      const userId = sessionStorage.getItem('userId');
      return userId || undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Get current page URL
   */
  private getCurrentPageUrl(): string | undefined {
    if (typeof window === 'undefined') return undefined;
    return window.location.href;
  }

  /**
   * Get user agent
   */
  private getUserAgent(): string | undefined {
    if (typeof window === 'undefined') return undefined;
    return navigator.userAgent;
  }

  /**
   * Get client IP address
   */
  private async getClientIP(): Promise<string | undefined> {
    try {
      const response = await fetch('https://api.ipify.org?format=json');
      const data = await response.json();
      return data.ip;
    } catch {
      return undefined;
    }
  }

  /**
   * Generate unique request ID
   */
  private generateRequestId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get error groups (for dashboard)
   */
  async getErrorGroups(
    filters?: {
      severity?: ErrorSeverity;
      startDate?: Date;
      endDate?: Date;
      status?: string;
    }
  ): Promise<ErrorGroup[]> {
    let query = this.supabase
      .from('error_groups')
      .select('*')
      .order('last_occurred', { ascending: false });

    if (filters?.severity) {
      query = query.eq('severity', filters.severity);
    }

    if (filters?.startDate) {
      query = query.gte('first_occurred', filters.startDate.toISOString());
    }

    if (filters?.endDate) {
      query = query.lte('last_occurred', filters.endDate.toISOString());
    }

    if (filters?.status) {
      query = query.eq('resolution_status', filters.status);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Failed to fetch error groups:', error);
      return [];
    }

    return data || [];
  }

  /**
   * Update error group resolution status
   */
  async updateErrorGroupStatus(
    errorHash: string,
    status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'IGNORED'
  ): Promise<void> {
    const { error } = await this.supabase
      .from('error_groups')
      .update({ resolution_status: status })
      .eq('error_hash', errorHash);

    if (error) {
      console.error('Failed to update error group status:', error);
    }
  }
}

// Export singleton instance
export const logger = CentralizedLogger.getInstance();

// Export convenience functions
export const logError = (error: Error | string, context?: any) => 
  logger.logError(error, context);

export const logWarning = (message: string, context?: any) => 
  logger.logWarning(message, context);

export const logInfo = (message: string, context?: any) => 
  logger.logInfo(message, context);

export const logDebug = (message: string, context?: any) => 
  logger.logDebug(message, context);
