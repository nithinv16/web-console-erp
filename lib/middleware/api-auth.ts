// @ts-nocheck
/**
 * API Authentication Middleware
 * 
 * Handles authentication for API endpoints using Bearer tokens or API keys
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/api/client'
import { ApiKeyService } from '@/lib/services/api-key'
import { getRateLimiter } from '@/lib/services/rate-limiter'
import { ErrorCode } from '@/lib/utils/errors'

export interface AuthContext {
  userId?: string
  companyId: string
  apiKeyId?: string
  permissions: string[]
  authType: 'session' | 'api_key'
}

export interface ApiAuthOptions {
  requireAuth?: boolean
  requiredPermissions?: string[]
  rateLimit?: {
    maxRequests: number
    windowMs: number
  }
  ipWhitelist?: string[]
}

/**
 * Extract IP address from request
 */
function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for')
  const realIp = request.headers.get('x-real-ip')
  
  if (forwarded) {
    return forwarded.split(',')[0].trim()
  }
  
  if (realIp) {
    return realIp
  }
  
  return 'unknown'
}

/**
 * Authenticate API request
 */
export async function authenticateRequest(
  request: NextRequest,
  options: ApiAuthOptions = {}
): Promise<{ success: boolean; context?: AuthContext; response?: NextResponse }> {
  const supabase = createServerClient()
  const startTime = Date.now()
  
  try {
    // Extract authentication credentials
    const authHeader = request.headers.get('authorization')
    const apiKey = request.headers.get('x-api-key')
    const clientIp = getClientIp(request)

    let authContext: AuthContext | null = null

    // Try API Key authentication first
    if (apiKey) {
      authContext = await authenticateWithApiKey(apiKey, clientIp, options)
    }
    // Try Bearer token authentication
    else if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.substring(7)
      authContext = await authenticateWithBearerToken(token, supabase)
    }
    // Try session authentication (cookie-based)
    else {
      authContext = await authenticateWithSession(supabase)
    }

    // Check if authentication is required
    if (options.requireAuth !== false && !authContext) {
      return {
        success: false,
        response: NextResponse.json(
          {
            error: 'Authentication required',
            code: ErrorCode.AUTHENTICATION_ERROR,
          },
          { status: 401 }
        ),
      }
    }

    // If no auth context but auth not required, allow request
    if (!authContext) {
      return { success: true }
    }

    // Check permissions
    if (options.requiredPermissions && options.requiredPermissions.length > 0) {
      const hasPermission = options.requiredPermissions.every(perm =>
        authContext!.permissions.includes(perm) || authContext!.permissions.includes('*')
      )

      if (!hasPermission) {
        return {
          success: false,
          response: NextResponse.json(
            {
              error: 'Insufficient permissions',
              code: ErrorCode.AUTHORIZATION_ERROR,
              details: {
                required: options.requiredPermissions,
                provided: authContext.permissions,
              },
            },
            { status: 403 }
          ),
        }
      }
    }

    // Check rate limit
    if (options.rateLimit) {
      const rateLimiter = getRateLimiter(supabase)
      const identifier = authContext.apiKeyId || authContext.userId || clientIp
      
      const rateLimitResult = await rateLimiter.checkRateLimit({
        identifier,
        maxRequests: options.rateLimit.maxRequests,
        windowMs: options.rateLimit.windowMs,
      })

      if (!rateLimitResult.allowed) {
        const response = NextResponse.json(
          {
            error: 'Rate limit exceeded',
            code: 'RATE_LIMIT_EXCEEDED',
            details: {
              retryAfter: rateLimitResult.retryAfter,
              resetAt: rateLimitResult.resetAt,
            },
          },
          { status: 429 }
        )
        
        response.headers.set('X-RateLimit-Limit', options.rateLimit.maxRequests.toString())
        response.headers.set('X-RateLimit-Remaining', '0')
        response.headers.set('X-RateLimit-Reset', rateLimitResult.resetAt.toISOString())
        response.headers.set('Retry-After', rateLimitResult.retryAfter?.toString() || '60')
        
        return {
          success: false,
          response,
        }
      }

      // Log the request
      const responseTime = Date.now() - startTime
      await rateLimiter.logRequest(
        identifier,
        request.nextUrl.pathname,
        request.method,
        200, // Will be updated by the actual response
        responseTime,
        clientIp,
        request.headers.get('user-agent') || undefined
      )
    }

    // Check IP whitelist
    if (options.ipWhitelist && options.ipWhitelist.length > 0) {
      if (!options.ipWhitelist.includes(clientIp)) {
        return {
          success: false,
          response: NextResponse.json(
            {
              error: 'IP address not whitelisted',
              code: ErrorCode.AUTHORIZATION_ERROR,
            },
            { status: 403 }
          ),
        }
      }
    }

    return {
      success: true,
      context: authContext,
    }
  } catch (error) {
    console.error('Authentication error:', error)
    return {
      success: false,
      response: NextResponse.json(
        {
          error: 'Authentication failed',
          code: ErrorCode.INTERNAL_ERROR,
        },
        { status: 500 }
      ),
    }
  }
}

/**
 * Authenticate with API key
 */
async function authenticateWithApiKey(
  apiKey: string,
  clientIp: string,
  options: ApiAuthOptions
): Promise<AuthContext | null> {
  const supabase = createServerClient()
  const apiKeyService = new ApiKeyService(supabase)

  const validation = await apiKeyService.validateApiKey(apiKey, clientIp)

  if (!validation.valid || !validation.api_key) {
    return null
  }

  return {
    companyId: validation.api_key.company_id,
    apiKeyId: validation.api_key.id,
    permissions: validation.api_key.permissions,
    authType: 'api_key',
  }
}

/**
 * Authenticate with Bearer token (Supabase session)
 */
async function authenticateWithBearerToken(
  token: string,
  supabase: ReturnType<typeof createServerClient>
): Promise<AuthContext | null> {
  try {
    const { data: { user }, error } = await supabase.auth.getUser(token)

    if (error || !user) {
      return null
    }

    // Get user profile with company and permissions
    const { data: profile } = await supabase
      .from('profiles')
      .select('company_id, permissions')
      .eq('id', user.id)
      .single()

    if (!profile) {
      return null
    }

    return {
      userId: user.id,
      companyId: profile.company_id,
      permissions: profile.permissions || [],
      authType: 'session',
    }
  } catch (error) {
    return null
  }
}

/**
 * Authenticate with session (cookie-based)
 */
async function authenticateWithSession(
  supabase: ReturnType<typeof createServerClient>
): Promise<AuthContext | null> {
  try {
    const { data: { session }, error } = await supabase.auth.getSession()

    if (error || !session) {
      return null
    }

    // Get user profile with company and permissions
    const { data: profile } = await supabase
      .from('profiles')
      .select('company_id, permissions')
      .eq('id', session.user.id)
      .single()

    if (!profile) {
      return null
    }

    return {
      userId: session.user.id,
      companyId: profile.company_id,
      permissions: profile.permissions || [],
      authType: 'session',
    }
  } catch (error) {
    return null
  }
}

/**
 * Create authenticated response with rate limit headers
 */
export function createAuthenticatedResponse(
  data: any,
  status: number = 200,
  rateLimitInfo?: {
    limit: number
    remaining: number
    resetAt: Date
  }
): NextResponse {
  const response = NextResponse.json(data, { status })

  if (rateLimitInfo) {
    response.headers.set('X-RateLimit-Limit', rateLimitInfo.limit.toString())
    response.headers.set('X-RateLimit-Remaining', rateLimitInfo.remaining.toString())
    response.headers.set('X-RateLimit-Reset', rateLimitInfo.resetAt.toISOString())
  }

  return response
}
