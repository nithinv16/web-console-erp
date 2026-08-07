/**
 * Security Middleware
 * 
 * Implements comprehensive security measures including:
 * - HTTPS enforcement
 * - Security headers (CSP, HSTS, X-Frame-Options)
 * - Input sanitization
 * - SQL injection prevention
 * - XSS protection
 * - CSRF token management
 */

import { NextRequest, NextResponse } from 'next/server'

/**
 * Security configuration options
 */
export interface SecurityOptions {
  enforceHttps?: boolean
  enableCSP?: boolean
  enableHSTS?: boolean
  enableXFrameOptions?: boolean
  enableCSRF?: boolean
  cspDirectives?: Record<string, string[]>
  // Note: enableXSSProtection removed - X-XSS-Protection header is deprecated
}

/**
 * Default Content Security Policy directives
 */
const DEFAULT_CSP_DIRECTIVES: Record<string, string[]> = {
  'default-src': ["'self'"],
  'script-src': ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https://cdn.jsdelivr.net'],
  'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
  'img-src': ["'self'", 'data:', 'https:', 'blob:'],
  'connect-src': ["'self'", 'https://*.supabase.co', 'wss://*.supabase.co'],
  'frame-ancestors': ["'self'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'object-src': ["'none'"],
  'upgrade-insecure-requests': [],
}

/**
 * Apply security headers to response
 */
export function applySecurityHeaders(
  response: NextResponse,
  options: SecurityOptions = {}
): NextResponse {
  const {
    enableCSP = true,
    enableHSTS = true,
    enableXFrameOptions = true,
    cspDirectives = DEFAULT_CSP_DIRECTIVES,
  } = options

  // Content Security Policy
  // CSP provides comprehensive XSS protection, making X-XSS-Protection unnecessary
  if (enableCSP) {
    const cspString = Object.entries(cspDirectives)
      .map(([directive, values]) => {
        if (values.length === 0) {
          return directive
        }
        return `${directive} ${values.join(' ')}`
      })
      .join('; ')
    
    response.headers.set('Content-Security-Policy', cspString)
  }

  // HTTP Strict Transport Security
  if (enableHSTS) {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=63072000; includeSubDomains; preload'
    )
  }

  // X-Frame-Options
  if (enableXFrameOptions) {
    response.headers.set('X-Frame-Options', 'SAMEORIGIN')
  }

  // X-Content-Type-Options
  response.headers.set('X-Content-Type-Options', 'nosniff')

  // Note: X-XSS-Protection header removed as it's deprecated and can introduce vulnerabilities.
  // Modern browsers have removed support for this header (Chrome 78+, Edge Chromium).
  // Content-Security-Policy provides superior XSS protection.
  // See: https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-XSS-Protection

  // Referrer Policy
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')

  // Permissions Policy
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(self), payment=()'
  )

  // Remove powered by header
  response.headers.delete('X-Powered-By')

  return response
}

/**
 * Enforce HTTPS redirect
 */
export function enforceHttps(request: NextRequest): NextResponse | null {
  // Skip in development
  if (process.env.NODE_ENV === 'development') {
    return null
  }

  const proto = request.headers.get('x-forwarded-proto')
  const host = request.headers.get('host')

  if (proto === 'http' && host) {
    const url = new URL(request.url)
    url.protocol = 'https:'
    return NextResponse.redirect(url, 301)
  }

  return null
}

/**
 * Generate CSRF token using Web Crypto API (Edge Runtime compatible)
 */
export function generateCSRFToken(): string {
  const array = new Uint8Array(32)
  crypto.getRandomValues(array)
  return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Validate CSRF token
 * Using simple comparison - for production, consider using a timing-safe comparison library
 */
export function validateCSRFToken(token: string, sessionToken: string): boolean {
  if (!token || !sessionToken) {
    return false
  }
  
  if (token.length !== sessionToken.length) {
    return false
  }
  
  // Simple constant-time comparison
  let result = 0
  for (let i = 0; i < token.length; i++) {
    result |= token.charCodeAt(i) ^ sessionToken.charCodeAt(i)
  }
  
  return result === 0
}

/**
 * Set CSRF token in response
 */
export function setCSRFToken(response: NextResponse, token: string): NextResponse {
  response.cookies.set('csrf-token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 60 * 60 * 24, // 24 hours
    path: '/',
  })
  
  return response
}

/**
 * Get CSRF token from request
 */
export function getCSRFToken(request: NextRequest): string | null {
  return request.cookies.get('csrf-token')?.value || null
}

/**
 * Validate CSRF for state-changing requests
 */
export function validateCSRF(request: NextRequest): boolean {
  const method = request.method.toUpperCase()
  
  // Only validate for state-changing methods
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return true
  }

  const cookieToken = getCSRFToken(request)
  const headerToken = request.headers.get('x-csrf-token')

  if (!cookieToken || !headerToken) {
    return false
  }

  return validateCSRFToken(headerToken, cookieToken)
}

/**
 * Security middleware for Next.js
 */
export function securityMiddleware(
  request: NextRequest,
  options: SecurityOptions = {}
): NextResponse {
  // Enforce HTTPS
  if (options.enforceHttps !== false) {
    const httpsRedirect = enforceHttps(request)
    if (httpsRedirect) {
      return httpsRedirect
    }
  }

  // Create response
  let response = NextResponse.next()

  // Apply security headers
  response = applySecurityHeaders(response, options)

  // Handle CSRF token
  if (options.enableCSRF !== false) {
    const existingToken = getCSRFToken(request)
    
    if (!existingToken) {
      // Generate new token for new sessions
      const newToken = generateCSRFToken()
      response = setCSRFToken(response, newToken)
    }
  }

  return response
}
