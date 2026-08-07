// @ts-nocheck
/**
 * API Call Logging Middleware
 * 
 * Logs all API calls with request/response payloads, response times, and status codes
 * Requirements: 12.6
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';

export interface APILogEntry {
  timestamp: Date;
  method: string;
  endpoint: string;
  status_code?: number;
  response_time_ms?: number;
  request_payload?: any;
  response_payload?: any;
  user_id?: string;
  ip_address?: string;
  user_agent?: string;
  error_message?: string;
}

export class APILogger {
  private static instance: APILogger;
  private supabase = createClient();
  private logBuffer: APILogEntry[] = [];
  private readonly BUFFER_SIZE = 20;

  private constructor() {}

  static getInstance(): APILogger {
    if (!APILogger.instance) {
      APILogger.instance = new APILogger();
    }
    return APILogger.instance;
  }

  /**
   * Log API call
   */
  async logAPICall(entry: APILogEntry): Promise<void> {
    this.logBuffer.push(entry);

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
        .from('api_call_logs')
        .insert(entries);

      if (error) {
        console.error('Failed to flush API logs:', error);
        // Re-add to buffer on failure
        this.logBuffer.unshift(...entries);
      }
    } catch (err) {
      console.error('Error flushing API logs:', err);
      // Re-add to buffer on failure
      this.logBuffer.unshift(...entries);
    }
  }

  /**
   * Create middleware function
   */
  createMiddleware() {
    return async (request: NextRequest, handler: () => Promise<NextResponse>) => {
      const startTime = Date.now();
      const endpoint = request.nextUrl.pathname;
      const method = request.method;

      // Skip logging for certain endpoints
      if (this.shouldSkipLogging(endpoint)) {
        return handler();
      }

      let requestPayload: any = null;
      let responsePayload: any = null;
      let statusCode: number | undefined;
      let errorMessage: string | undefined;

      try {
        // Capture request payload for POST/PUT/PATCH
        if (['POST', 'PUT', 'PATCH'].includes(method)) {
          try {
            const clonedRequest = request.clone();
            requestPayload = await clonedRequest.json();
            // Sanitize sensitive data
            requestPayload = this.sanitizePayload(requestPayload);
          } catch {
            // Ignore if body is not JSON
          }
        }

        // Execute handler
        const response = await handler();
        statusCode = response.status;

        // Capture response payload
        try {
          const clonedResponse = response.clone();
          responsePayload = await clonedResponse.json();
          // Sanitize sensitive data
          responsePayload = this.sanitizePayload(responsePayload);
        } catch {
          // Ignore if response is not JSON
        }

        return response;
      } catch (error) {
        errorMessage = error instanceof Error ? error.message : 'Unknown error';
        statusCode = 500;
        throw error;
      } finally {
        // Log the API call
        const responseTime = Date.now() - startTime;

        await this.logAPICall({
          timestamp: new Date(),
          method,
          endpoint,
          status_code: statusCode,
          response_time_ms: responseTime,
          request_payload: requestPayload,
          response_payload: responsePayload,
          user_id: await this.getUserId(request),
          ip_address: this.getClientIP(request),
          user_agent: request.headers.get('user-agent') || undefined,
          error_message: errorMessage,
        });
      }
    };
  }

  /**
   * Check if endpoint should skip logging
   */
  private shouldSkipLogging(endpoint: string): boolean {
    const skipPatterns = [
      '/api/monitoring/errors', // Avoid recursive logging
      '/api/alerts',
      '/_next',
      '/static',
      '/favicon.ico',
    ];

    return skipPatterns.some(pattern => endpoint.startsWith(pattern));
  }

  /**
   * Sanitize payload to remove sensitive data
   */
  private sanitizePayload(payload: any): any {
    if (!payload || typeof payload !== 'object') {
      return payload;
    }

    const sensitiveFields = [
      'password',
      'token',
      'secret',
      'apiKey',
      'api_key',
      'authorization',
      'credit_card',
      'cvv',
      'ssn',
      'pan',
    ];

    const sanitized = { ...payload };

    for (const key in sanitized) {
      const lowerKey = key.toLowerCase();
      
      if (sensitiveFields.some(field => lowerKey.includes(field))) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof sanitized[key] === 'object') {
        sanitized[key] = this.sanitizePayload(sanitized[key]);
      }
    }

    return sanitized;
  }

  /**
   * Get user ID from request
   */
  private async getUserId(request: NextRequest): Promise<string | undefined> {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      return user?.id;
    } catch {
      return undefined;
    }
  }

  /**
   * Get client IP address
   */
  private getClientIP(request: NextRequest): string | undefined {
    return (
      request.headers.get('x-forwarded-for')?.split(',')[0] ||
      request.headers.get('x-real-ip') ||
      undefined
    );
  }

  /**
   * Get API call statistics
   */
  async getStatistics(
    filters?: {
      endpoint?: string;
      startDate?: Date;
      endDate?: Date;
      minResponseTime?: number;
    }
  ): Promise<{
    totalCalls: number;
    averageResponseTime: number;
    errorRate: number;
    slowestEndpoints: Array<{ endpoint: string; avgResponseTime: number }>;
  }> {
    let query = this.supabase
      .from('api_call_logs')
      .select('*');

    if (filters?.endpoint) {
      query = query.eq('endpoint', filters.endpoint);
    }

    if (filters?.startDate) {
      query = query.gte('timestamp', filters.startDate.toISOString());
    }

    if (filters?.endDate) {
      query = query.lte('timestamp', filters.endDate.toISOString());
    }

    if (filters?.minResponseTime) {
      query = query.gte('response_time_ms', filters.minResponseTime);
    }

    const { data, error } = await query;

    if (error || !data) {
      console.error('Failed to fetch API statistics:', error);
      return {
        totalCalls: 0,
        averageResponseTime: 0,
        errorRate: 0,
        slowestEndpoints: [],
      };
    }

    const totalCalls = data.length;
    const errorCalls = data.filter(log => log.status_code && log.status_code >= 400).length;
    const totalResponseTime = data.reduce((sum, log) => sum + (log.response_time_ms || 0), 0);
    const averageResponseTime = totalCalls > 0 ? totalResponseTime / totalCalls : 0;
    const errorRate = totalCalls > 0 ? (errorCalls / totalCalls) * 100 : 0;

    // Calculate slowest endpoints
    const endpointStats = new Map<string, { total: number; count: number }>();
    data.forEach(log => {
      const stats = endpointStats.get(log.endpoint) || { total: 0, count: 0 };
      stats.total += log.response_time_ms || 0;
      stats.count += 1;
      endpointStats.set(log.endpoint, stats);
    });

    const slowestEndpoints = Array.from(endpointStats.entries())
      .map(([endpoint, stats]) => ({
        endpoint,
        avgResponseTime: stats.count > 0 ? stats.total / stats.count : 0,
      }))
      .sort((a, b) => b.avgResponseTime - a.avgResponseTime)
      .slice(0, 10);

    return {
      totalCalls,
      averageResponseTime,
      errorRate,
      slowestEndpoints,
    };
  }
}

// Export singleton instance
export const apiLogger = APILogger.getInstance();

// Export convenience function
export const logAPICall = (entry: APILogEntry) => apiLogger.logAPICall(entry);
