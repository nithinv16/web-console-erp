// @ts-nocheck
/**
 * Rate Limiting Service
 * 
 * Implements token bucket algorithm for API rate limiting
 */

import { createServerClient } from '@/lib/api/client'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

export interface RateLimitConfig {
  maxRequests: number
  windowMs: number
  identifier: string // API key or user ID
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  resetAt: Date
  retryAfter?: number
}

export class RateLimiterService {
  private supabase: ReturnType<typeof createServerClient>
  private memoryStore: Map<string, { count: number; resetAt: number }>

  constructor(supabase: ReturnType<typeof createServerClient>) {
    this.supabase = supabase
    this.memoryStore = new Map()
    
    // Clean up expired entries every minute
    setInterval(() => this.cleanup(), 60000)
  }

  /**
   * Check if request is allowed under rate limit
   */
  async checkRateLimit(config: RateLimitConfig): Promise<RateLimitResult> {
    const key = `ratelimit:${config.identifier}`
    const now = Date.now()
    const windowStart = now - config.windowMs

    try {
      // Try database-backed rate limiting first
      const dbResult = await this.checkDatabaseRateLimit(
        config.identifier,
        config.maxRequests,
        config.windowMs
      )
      
      if (dbResult) {
        return dbResult
      }

      // Fallback to memory-based rate limiting
      return this.checkMemoryRateLimit(config, now)
    } catch (error) {
      // If database fails, use memory fallback
      return this.checkMemoryRateLimit(config, now)
    }
  }

  /**
   * Database-backed rate limiting
   */
  private async checkDatabaseRateLimit(
    identifier: string,
    maxRequests: number,
    windowMs: number
  ): Promise<RateLimitResult | null> {
    try {
      const windowStart = new Date(Date.now() - windowMs).toISOString()

      // Count requests in current window
      const { count, error: countError } = await this.supabase
        .from('api_request_logs')
        .select('*', { count: 'exact', head: true })
        .eq('identifier', identifier)
        .gte('created_at', windowStart)

      if (countError) {
        return null
      }

      const requestCount = count || 0
      const remaining = Math.max(0, maxRequests - requestCount)
      const resetAt = new Date(Date.now() + windowMs)

      if (requestCount >= maxRequests) {
        return {
          allowed: false,
          remaining: 0,
          resetAt,
          retryAfter: Math.ceil(windowMs / 1000),
        }
      }

      return {
        allowed: true,
        remaining,
        resetAt,
      }
    } catch (error) {
      return null
    }
  }

  /**
   * Memory-based rate limiting (fallback)
   */
  private checkMemoryRateLimit(
    config: RateLimitConfig,
    now: number
  ): RateLimitResult {
    const key = config.identifier
    const entry = this.memoryStore.get(key)

    // If no entry or window expired, create new entry
    if (!entry || entry.resetAt <= now) {
      const resetAt = now + config.windowMs
      this.memoryStore.set(key, { count: 1, resetAt })
      
      return {
        allowed: true,
        remaining: config.maxRequests - 1,
        resetAt: new Date(resetAt),
      }
    }

    // Check if limit exceeded
    if (entry.count >= config.maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: new Date(entry.resetAt),
        retryAfter: Math.ceil((entry.resetAt - now) / 1000),
      }
    }

    // Increment count
    entry.count++
    this.memoryStore.set(key, entry)

    return {
      allowed: true,
      remaining: config.maxRequests - entry.count,
      resetAt: new Date(entry.resetAt),
    }
  }

  /**
   * Log API request for rate limiting and analytics
   */
  async logRequest(
    identifier: string,
    endpoint: string,
    method: string,
    statusCode: number,
    responseTime: number,
    ipAddress?: string,
    userAgent?: string
  ): Promise<void> {
    try {
      await this.supabase.from('api_request_logs').insert({
        identifier,
        endpoint,
        method,
        status_code: statusCode,
        response_time_ms: responseTime,
        ip_address: ipAddress,
        user_agent: userAgent,
      })
    } catch (error) {
      // Log error but don't throw - logging shouldn't break the request
      console.error('Failed to log API request:', error)
    }
  }

  /**
   * Get rate limit statistics
   */
  async getRateLimitStats(
    identifier: string,
    windowMs: number = 3600000 // 1 hour default
  ): Promise<{
    totalRequests: number
    averageResponseTime: number
    errorRate: number
  }> {
    try {
      const windowStart = new Date(Date.now() - windowMs).toISOString()

      const { data, error } = await this.supabase
        .from('api_request_logs')
        .select('status_code, response_time_ms')
        .eq('identifier', identifier)
        .gte('created_at', windowStart)

      if (error || !data) {
        return {
          totalRequests: 0,
          averageResponseTime: 0,
          errorRate: 0,
        }
      }

      const totalRequests = data.length
      const errorCount = data.filter(r => r.status_code >= 400).length
      const avgResponseTime = data.reduce((sum, r) => sum + r.response_time_ms, 0) / totalRequests

      return {
        totalRequests,
        averageResponseTime: Math.round(avgResponseTime),
        errorRate: totalRequests > 0 ? (errorCount / totalRequests) * 100 : 0,
      }
    } catch (error) {
      return {
        totalRequests: 0,
        averageResponseTime: 0,
        errorRate: 0,
      }
    }
  }

  /**
   * Clean up expired entries from memory store
   */
  private cleanup(): void {
    const now = Date.now()
    for (const [key, entry] of this.memoryStore.entries()) {
      if (entry.resetAt <= now) {
        this.memoryStore.delete(key)
      }
    }
  }

  /**
   * Reset rate limit for an identifier
   */
  resetRateLimit(identifier: string): void {
    this.memoryStore.delete(identifier)
  }
}

/**
 * Singleton instance
 */
let rateLimiterInstance: RateLimiterService | null = null

export const getRateLimiter = (
  supabase: ReturnType<typeof createServerClient>
): RateLimiterService => {
  if (!rateLimiterInstance) {
    rateLimiterInstance = new RateLimiterService(supabase)
  }
  return rateLimiterInstance
}
