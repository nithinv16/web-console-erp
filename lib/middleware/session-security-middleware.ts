/**
 * Session Security Middleware
 * 
 * Validates session security on each request:
 * - Checks session timeout
 * - Validates device fingerprint
 * - Validates IP address
 * - Enforces concurrent session limits
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSessionSecurityService } from '@/lib/services/session-security'

export interface SessionSecurityContext {
  userId: string
  companyId: string
  sessionId: string
  ipAddress: string
  userAgent: string
}

/**
 * Extract IP address from request
 */
function getIpAddress(request: NextRequest): string {
  // Try various headers that might contain the real IP
  const forwardedFor = request.headers.get('x-forwarded-for')
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim()
  }

  const realIp = request.headers.get('x-real-ip')
  if (realIp) {
    return realIp
  }

  // Fallback to a default (this shouldn't happen in production)
  return '0.0.0.0'
}

/**
 * Extract session ID from request
 * This should match how your auth system stores session IDs
 */
function getSessionId(request: NextRequest): string | null {
  // Try to get from cookie or header
  const sessionCookie = request.cookies.get('sb-access-token')
  if (sessionCookie) {
    return sessionCookie.value
  }

  // Try authorization header
  const authHeader = request.headers.get('authorization')
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.substring(7)
  }

  return null
}

/**
 * Validate session security
 */
export async function validateSessionSecurity(
  request: NextRequest,
  context: SessionSecurityContext
): Promise<{
  valid: boolean
  reason?: string
  response?: NextResponse
}> {
  const sessionService = getSessionSecurityService()

  try {
    // Validate the session
    const validation = await sessionService.validateSession(
      context.sessionId,
      context.userId,
      context.companyId,
      context.ipAddress,
      context.userAgent
    )

    if (!validation.valid) {
      // Log security event
      await sessionService.logSecurityEvent(
        context.userId,
        context.sessionId,
        'validation_failed',
        {
          reason: validation.reason,
          ip_address: context.ipAddress,
          user_agent: context.userAgent,
        }
      )

      // Return unauthorized response
      return {
        valid: false,
        reason: validation.reason,
        response: NextResponse.json(
          {
            error: 'Session validation failed',
            reason: validation.reason,
            code: 'SESSION_INVALID',
          },
          { status: 401 }
        ),
      }
    }

    return { valid: true }
  } catch (error) {
    console.error('Session security validation error:', error)
    return {
      valid: false,
      reason: 'Internal validation error',
      response: NextResponse.json(
        {
          error: 'Session validation error',
          code: 'SESSION_ERROR',
        },
        { status: 500 }
      ),
    }
  }
}

/**
 * Track new session on login
 */
export async function trackNewSession(
  userId: string,
  sessionId: string,
  userAgent: string,
  ipAddress: string
): Promise<void> {
  const sessionService = getSessionSecurityService()

  try {
    await sessionService.trackSessionDevice(userId, sessionId, userAgent, ipAddress)
    
    await sessionService.logSecurityEvent(userId, sessionId, 'created', {
      ip_address: ipAddress,
      user_agent: userAgent,
    })
  } catch (error) {
    console.error('Error tracking new session:', error)
  }
}

/**
 * Enforce concurrent session limit
 */
export async function enforceSessionLimit(
  userId: string,
  companyId: string
): Promise<void> {
  const sessionService = getSessionSecurityService()

  try {
    const limitCheck = await sessionService.checkConcurrentSessionLimit(userId, companyId)

    if (!limitCheck.allowed) {
      await sessionService.enforceSessionLimit(userId, companyId)
      
      await sessionService.logSecurityEvent(userId, 'system', 'limit_enforced', {
        active_count: limitCheck.activeCount,
        max_allowed: limitCheck.maxAllowed,
      })
    }
  } catch (error) {
    console.error('Error enforcing session limit:', error)
  }
}

/**
 * Update session activity
 */
export async function updateSessionActivity(sessionId: string): Promise<void> {
  const sessionService = getSessionSecurityService()

  try {
    await sessionService.updateSessionActivity(sessionId)
  } catch (error) {
    console.error('Error updating session activity:', error)
  }
}

/**
 * Middleware wrapper for API routes
 */
export async function withSessionSecurity(
  request: NextRequest,
  handler: (request: NextRequest) => Promise<NextResponse>
): Promise<NextResponse> {
  // Extract session information
  const sessionId = getSessionId(request)
  const ipAddress = getIpAddress(request)
  const userAgent = request.headers.get('user-agent') || 'unknown'

  // If no session ID, let the auth middleware handle it
  if (!sessionId) {
    return handler(request)
  }

  // Get user info from request (this should be set by auth middleware)
  const userId = request.headers.get('x-user-id')
  const companyId = request.headers.get('x-company-id')

  if (!userId || !companyId) {
    // No user context, skip session validation
    return handler(request)
  }

  // Validate session security
  const validation = await validateSessionSecurity(request, {
    userId,
    companyId,
    sessionId,
    ipAddress,
    userAgent,
  })

  if (!validation.valid && validation.response) {
    return validation.response
  }

  // Update session activity
  await updateSessionActivity(sessionId)

  // Continue with the request
  return handler(request)
}

/**
 * Session security check for client-side
 */
export interface ClientSessionCheck {
  isValid: boolean
  reason?: string
  shouldLogout: boolean
}

export async function checkClientSession(
  userId: string,
  sessionId: string,
  companyId: string
): Promise<ClientSessionCheck> {
  const sessionService = getSessionSecurityService()

  try {
    // Get current session info from browser
    const userAgent = navigator.userAgent
    const ipAddress = 'client' // IP will be validated server-side

    const validation = await sessionService.validateSession(
      sessionId,
      userId,
      companyId,
      ipAddress,
      userAgent
    )

    return {
      isValid: validation.valid,
      reason: validation.reason,
      shouldLogout: validation.action === 'terminate',
    }
  } catch (error) {
    console.error('Client session check error:', error)
    return {
      isValid: false,
      reason: 'Session check failed',
      shouldLogout: false,
    }
  }
}
