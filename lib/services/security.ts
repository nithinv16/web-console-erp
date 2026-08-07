// @ts-nocheck
/**
 * Security Service
 * 
 * Comprehensive security service that provides:
 * - Input validation and sanitization
 * - XSS protection
 * - SQL injection prevention
 * - CSRF protection
 * - Security headers management
 */

import { sanitizeString, sanitizeObject, sanitizeEmail, sanitizeUrl } from '@/lib/utils/sanitization'
import { sanitizeHtml, detectXss, sanitizeForDisplay } from '@/lib/utils/xss-protection'
import { detectSqlInjection, validateTableName, validateColumnName } from '@/lib/utils/sql-injection-prevention'
import { createCsrfTokenManager, CsrfTokenManager } from '@/lib/utils/csrf-protection'

export class SecurityService {
  private csrfManager: CsrfTokenManager

  constructor(csrfSecret?: string) {
    this.csrfManager = createCsrfTokenManager(csrfSecret)
  }

  /**
   * Sanitize user input
   */
  sanitizeInput(input: string, options?: {
    allowHtml?: boolean
    maxLength?: number
  }): string {
    return sanitizeString(input, options)
  }

  /**
   * Sanitize object recursively
   */
  sanitizeData<T extends Record<string, any>>(data: T): T {
    return sanitizeObject(data)
  }

  /**
   * Sanitize HTML content
   */
  sanitizeHtmlContent(html: string): string {
    return sanitizeHtml(html)
  }

  /**
   * Sanitize for display
   */
  sanitizeForDisplay(input: string): string {
    return sanitizeForDisplay(input)
  }

  /**
   * Validate email
   */
  validateEmail(email: string): string {
    return sanitizeEmail(email)
  }

  /**
   * Validate URL
   */
  validateUrl(url: string): string {
    return sanitizeUrl(url)
  }

  /**
   * Detect XSS attempts
   */
  detectXssAttempt(input: string): boolean {
    return detectXss(input)
  }

  /**
   * Detect SQL injection attempts
   */
  detectSqlInjectionAttempt(input: string): boolean {
    return detectSqlInjection(input)
  }

  /**
   * Validate database identifier
   */
  validateDatabaseIdentifier(identifier: string, type: 'table' | 'column'): boolean {
    if (type === 'table') {
      return validateTableName(identifier)
    }
    return validateColumnName(identifier)
  }

  /**
   * Generate CSRF token
   */
  generateCsrfToken(): string {
    return this.csrfManager.generateToken()
  }

  /**
   * Verify CSRF token
   */
  verifyCsrfToken(token: string): boolean {
    return this.csrfManager.verifyToken(token)
  }

  /**
   * Get CSRF cookie name
   */
  getCsrfCookieName(): string {
    return this.csrfManager.getCookieName()
  }

  /**
   * Get CSRF header name
   */
  getCsrfHeaderName(): string {
    return this.csrfManager.getHeaderName()
  }

  /**
   * Validate request for security threats
   */
  validateRequest(data: {
    body?: any
    query?: any
    headers?: Record<string, string>
  }): {
    valid: boolean
    threats: string[]
  } {
    const threats: string[] = []

    // Check body for XSS
    if (data.body) {
      const bodyStr = JSON.stringify(data.body)
      if (this.detectXssAttempt(bodyStr)) {
        threats.push('XSS attempt detected in request body')
      }
      if (this.detectSqlInjectionAttempt(bodyStr)) {
        threats.push('SQL injection attempt detected in request body')
      }
    }

    // Check query parameters for XSS and SQL injection
    if (data.query) {
      const queryStr = JSON.stringify(data.query)
      if (this.detectXssAttempt(queryStr)) {
        threats.push('XSS attempt detected in query parameters')
      }
      if (this.detectSqlInjectionAttempt(queryStr)) {
        threats.push('SQL injection attempt detected in query parameters')
      }
    }

    return {
      valid: threats.length === 0,
      threats,
    }
  }

  /**
   * Sanitize API request data
   */
  sanitizeApiRequest<T extends Record<string, any>>(data: T): T {
    return this.sanitizeData(data)
  }

  /**
   * Sanitize API response data
   */
  sanitizeApiResponse<T extends Record<string, any>>(data: T): T {
    return this.sanitizeData(data)
  }

  /**
   * Generate secure random string
   */
  generateSecureRandom(length: number = 32): string {
    const crypto = require('crypto')
    return crypto.randomBytes(length).toString('hex')
  }

  /**
   * Hash sensitive data
   */
  hashData(data: string): string {
    const crypto = require('crypto')
    return crypto.createHash('sha256').update(data).digest('hex')
  }

  /**
   * Validate password strength
   */
  validatePasswordStrength(password: string): {
    valid: boolean
    score: number
    feedback: string[]
  } {
    const feedback: string[] = []
    let score = 0

    // Check length
    if (password.length < 8) {
      feedback.push('Password must be at least 8 characters long')
    } else if (password.length >= 12) {
      score += 2
    } else {
      score += 1
    }

    // Check for uppercase
    if (/[A-Z]/.test(password)) {
      score += 1
    } else {
      feedback.push('Password should contain at least one uppercase letter')
    }

    // Check for lowercase
    if (/[a-z]/.test(password)) {
      score += 1
    } else {
      feedback.push('Password should contain at least one lowercase letter')
    }

    // Check for numbers
    if (/\d/.test(password)) {
      score += 1
    } else {
      feedback.push('Password should contain at least one number')
    }

    // Check for special characters
    if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      score += 1
    } else {
      feedback.push('Password should contain at least one special character')
    }

    // Check for common patterns
    const commonPatterns = ['password', '123456', 'qwerty', 'abc123']
    if (commonPatterns.some(pattern => password.toLowerCase().includes(pattern))) {
      score -= 2
      feedback.push('Password contains common patterns')
    }

    return {
      valid: score >= 4 && password.length >= 8,
      score: Math.max(0, Math.min(5, score)),
      feedback,
    }
  }

  /**
   * Rate limit check (simple in-memory implementation)
   */
  private rateLimitStore = new Map<string, { count: number; resetAt: number }>()

  checkRateLimit(identifier: string, maxRequests: number, windowMs: number): {
    allowed: boolean
    remaining: number
    resetAt: Date
  } {
    const now = Date.now()
    const record = this.rateLimitStore.get(identifier)

    if (!record || record.resetAt < now) {
      // Create new record
      this.rateLimitStore.set(identifier, {
        count: 1,
        resetAt: now + windowMs,
      })

      return {
        allowed: true,
        remaining: maxRequests - 1,
        resetAt: new Date(now + windowMs),
      }
    }

    if (record.count >= maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: new Date(record.resetAt),
      }
    }

    record.count++

    return {
      allowed: true,
      remaining: maxRequests - record.count,
      resetAt: new Date(record.resetAt),
    }
  }

  /**
   * Clean up expired rate limit records
   */
  cleanupRateLimits(): void {
    const now = Date.now()
    const keysToDelete: string[] = []
    
    this.rateLimitStore.forEach((record, key) => {
      if (record.resetAt < now) {
        keysToDelete.push(key)
      }
    })
    
    keysToDelete.forEach(key => this.rateLimitStore.delete(key))
  }
}

/**
 * Create singleton instance
 */
let securityServiceInstance: SecurityService | null = null

export function getSecurityService(): SecurityService {
  if (!securityServiceInstance) {
    securityServiceInstance = new SecurityService(
      process.env.CSRF_SECRET || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    )
  }
  return securityServiceInstance
}

/**
 * Security middleware helper for API routes
 */
export async function validateApiSecurity(request: Request): Promise<{
  valid: boolean
  errors: string[]
}> {
  const security = getSecurityService()
  const errors: string[] = []

  try {
    // Parse request body if present
    let body: any = null
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      try {
        body = await request.clone().json()
      } catch {
        // Body might not be JSON
      }
    }

    // Validate request
    const validation = security.validateRequest({
      body,
      headers: Object.fromEntries(request.headers.entries()),
    })

    if (!validation.valid) {
      errors.push(...validation.threats)
    }

    // Check CSRF for state-changing methods
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
      const csrfToken = request.headers.get(security.getCsrfHeaderName())
      if (!csrfToken || !security.verifyCsrfToken(csrfToken)) {
        errors.push('Invalid or missing CSRF token')
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    }
  } catch (error) {
    console.error('Security validation error:', error)
    return {
      valid: false,
      errors: ['Security validation failed'],
    }
  }
}
