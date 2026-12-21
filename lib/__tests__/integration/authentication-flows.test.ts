/**
 * Authentication flow tests for the API auth middleware (lib/middleware/api-auth.ts):
 * session (cookie), Bearer token and API key authentication, permissions, rate limits
 * and IP allow-lists.
 *
 * The middleware's request-scoped Supabase client (createRouteClient) is replaced by
 * the shared mock from lib/__tests__/helpers/supabase-mock; no server is needed.
 * Requirements: 1.1, 1.5, 1.6, 17.2, 17.3
 */

import { NextRequest } from 'next/server'
import type { SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'
import { authenticateRequest } from '@/lib/middleware/api-auth'
import { ApiKeyService } from '@/lib/services/api-key'

jest.mock('@/lib/api/route-guard', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = createSupabaseMock()
  return { createRouteClient: async () => client, __client: client }
})

jest.mock('@/lib/services/api-key')

jest.mock('@/lib/services/rate-limiter', () => {
  const limiter = { checkRateLimit: jest.fn(), logRequest: jest.fn() }
  return { getRateLimiter: jest.fn(() => limiter), __limiter: limiter }
})

const db: SupabaseMock = (jest.requireMock('@/lib/api/route-guard') as any).__client
const limiter = (jest.requireMock('@/lib/services/rate-limiter') as any).__limiter as {
  checkRateLimit: jest.Mock
  logRequest: jest.Mock
}
const MockApiKeyService = ApiKeyService as unknown as jest.Mock

const request = (headers: Record<string, string> = {}) =>
  new NextRequest('http://localhost:3000/api/v1/products', { headers })

const givenProfile = (profile: Record<string, any> | null) =>
  db.setTable('profiles', { data: profile ? [profile] : [] })

const givenApiKey = (result: Record<string, any>) => {
  const validateApiKey = jest.fn().mockResolvedValue(result)
  MockApiKeyService.mockImplementation(() => ({ validateApiKey }))
  return validateApiKey
}

describe('Authentication Flows', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    MockApiKeyService.mockReset()
    db.reset({ user: { id: 'user-123', email: 'test@example.com' } })
    limiter.checkRateLimit.mockResolvedValue({ allowed: true, remaining: 99, resetAt: new Date() })
    limiter.logRequest.mockResolvedValue(undefined)
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => jest.restoreAllMocks())

  describe('Session-Based Authentication', () => {
    it('should authenticate user with a valid session cookie', async () => {
      givenProfile({ company_id: 'company-123', permissions: ['products:read', 'orders:read'] })

      const result = await authenticateRequest(request(), { requireAuth: true, requiredPermissions: ['products:read'] })

      expect(result.success).toBe(true)
      expect(result.context).toEqual({
        userId: 'user-123',
        companyId: 'company-123',
        permissions: ['products:read', 'orders:read'],
        authType: 'session',
      })
      // the user is revalidated with the auth server, not decoded from the cookie
      expect(db.auth.getUser).toHaveBeenCalledWith()
      expect(db.auth.getSession).not.toHaveBeenCalled()
      expect(db.queriesFor('profiles')[0].filters).toEqual([{ method: 'eq', args: ['id', 'user-123'] }])
    })

    it('should reject a request without a valid session', async () => {
      db.setUser(null)

      const result = await authenticateRequest(request(), { requireAuth: true })

      expect(result.success).toBe(false)
      expect(result.response?.status).toBe(401)
      expect(await result.response?.json()).toEqual({ error: 'Authentication required', code: 'AUTHENTICATION_ERROR' })
    })

    it('should fail closed for a session without a resolvable company', async () => {
      givenProfile(null)

      const result = await authenticateRequest(request(), { requireAuth: true })

      expect(result.success).toBe(false)
      expect(result.response?.status).toBe(401)
    })

    it('should let anonymous requests through only when auth is optional', async () => {
      db.setUser(null)

      await expect(authenticateRequest(request(), { requireAuth: false })).resolves.toEqual({ success: true })
    })

    // Seller-scoped tenancy: profiles has no company_id; the seller's own id is the tenant.
    it('should scope a seller session to the seller id when profiles has no company_id', async () => {
      givenProfile({ id: 'user-123', role: 'seller' })

      const result = await authenticateRequest(request(), { requireAuth: true })

      expect(result.success).toBe(true)
      expect(result.context?.companyId).toBe('user-123')
    })
  })

  describe('Bearer Token Authentication', () => {
    it('should authenticate with a valid Bearer token', async () => {
      givenProfile({ company_id: 'company-123', permissions: ['products:read'] })

      const result = await authenticateRequest(request({ authorization: 'Bearer valid-token-123' }), { requireAuth: true })

      expect(result.success).toBe(true)
      expect(result.context?.authType).toBe('session')
      expect(db.auth.getUser).toHaveBeenCalledWith('valid-token-123')
    })

    it('should reject an invalid Bearer token', async () => {
      db.auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'Invalid token' } })

      const result = await authenticateRequest(request({ authorization: 'Bearer invalid-token' }), { requireAuth: true })

      expect(result.success).toBe(false)
      expect(result.response?.status).toBe(401)
      expect(db.queriesFor('profiles')).toHaveLength(0)
    })
  })

  describe('API Key Authentication', () => {
    it('should authenticate with a valid API key', async () => {
      const validateApiKey = givenApiKey({
        valid: true,
        api_key: { id: 'key-123', company_id: 'company-123', permissions: ['products:read', 'products:write'] },
      })

      const result = await authenticateRequest(
        request({ 'x-api-key': 'valid-api-key-123', 'x-forwarded-for': '10.0.0.1, 172.16.0.1' }),
        { requireAuth: true, requiredPermissions: ['products:read'] }
      )

      expect(result.success).toBe(true)
      expect(result.context).toEqual({
        companyId: 'company-123',
        apiKeyId: 'key-123',
        permissions: ['products:read', 'products:write'],
        authType: 'api_key',
      })
      // first hop of x-forwarded-for is the client IP
      expect(validateApiKey).toHaveBeenCalledWith('valid-api-key-123', '10.0.0.1')
      // API keys take precedence over cookies
      expect(db.auth.getUser).not.toHaveBeenCalled()
    })

    it('should reject an invalid API key', async () => {
      givenApiKey({ valid: false, api_key: null })

      const result = await authenticateRequest(request({ 'x-api-key': 'invalid-key' }), { requireAuth: true })

      expect(result.success).toBe(false)
      expect(result.response?.status).toBe(401)
    })

    it('should enforce the IP allow-list', async () => {
      givenApiKey({ valid: true, api_key: { id: 'key-123', company_id: 'company-123', permissions: [] } })

      const result = await authenticateRequest(
        request({ 'x-api-key': 'valid-api-key-123', 'x-forwarded-for': '192.168.1.100' }),
        { requireAuth: true, ipWhitelist: ['10.0.0.1', '10.0.0.2'] }
      )

      expect(result.success).toBe(false)
      expect(result.response?.status).toBe(403)
      expect((await result.response!.json()).error).toBe('IP address not whitelisted')
    })

    it('should allow an allow-listed IP', async () => {
      givenApiKey({ valid: true, api_key: { id: 'key-123', company_id: 'company-123', permissions: [] } })

      const result = await authenticateRequest(request({ 'x-api-key': 'k', 'x-real-ip': '10.0.0.2' }), {
        requireAuth: true,
        ipWhitelist: ['10.0.0.1', '10.0.0.2'],
      })

      expect(result.success).toBe(true)
    })
  })

  describe('Permission Checks', () => {
    it('should allow access with sufficient permissions', async () => {
      givenProfile({ company_id: 'company-123', permissions: ['products:read', 'products:write', 'orders:read'] })

      const result = await authenticateRequest(request(), {
        requireAuth: true,
        requiredPermissions: ['products:read', 'products:write'],
      })

      expect(result.success).toBe(true)
    })

    it('should deny access with insufficient permissions', async () => {
      givenProfile({ company_id: 'company-123', permissions: ['products:read'] })

      const result = await authenticateRequest(request(), {
        requireAuth: true,
        requiredPermissions: ['products:read', 'products:write'],
      })

      expect(result.success).toBe(false)
      expect(result.response?.status).toBe(403)
      // The caller's own permission list is no longer echoed back (it disclosed their grants).
      expect((await result.response!.json()).details).toEqual({
        required: ['products:read', 'products:write'],
      })
    })

    it('should allow wildcard permissions', async () => {
      givenProfile({ company_id: 'company-123', permissions: ['*'] })

      const result = await authenticateRequest(request(), {
        requireAuth: true,
        requiredPermissions: ['products:delete', 'orders:approve'],
      })

      expect(result.success).toBe(true)
    })

    it('should treat a profile without permissions as having none', async () => {
      givenProfile({ company_id: 'company-123' })

      const result = await authenticateRequest(request(), { requireAuth: true, requiredPermissions: ['products:read'] })

      expect(result.response?.status).toBe(403)
    })
  })

  describe('Rate Limiting', () => {
    beforeEach(() => givenProfile({ company_id: 'company-123', permissions: ['products:read'] }))

    it('should enforce rate limits per user', async () => {
      limiter.checkRateLimit.mockResolvedValue({ allowed: false, retryAfter: 60, resetAt: new Date(Date.now() + 60000) })

      const result = await authenticateRequest(request(), {
        requireAuth: true,
        rateLimit: { maxRequests: 100, windowMs: 60000 },
      })

      expect(result.success).toBe(false)
      expect(result.response?.status).toBe(429)
      expect(result.response?.headers.get('Retry-After')).toBe('60')
      expect(result.response?.headers.get('X-RateLimit-Limit')).toBe('100')
      expect(result.response?.headers.get('X-RateLimit-Remaining')).toBe('0')
      expect(limiter.checkRateLimit).toHaveBeenCalledWith({ identifier: 'user-123', maxRequests: 100, windowMs: 60000 })
      expect(limiter.logRequest).not.toHaveBeenCalled()
    })

    it('should allow and log requests within the rate limit', async () => {
      const result = await authenticateRequest(request({ 'user-agent': 'Mozilla/5.0', 'x-forwarded-for': '192.168.1.1' }), {
        requireAuth: true,
        rateLimit: { maxRequests: 100, windowMs: 60000 },
      })

      expect(result.success).toBe(true)
      expect(limiter.logRequest).toHaveBeenCalledWith(
        'user-123',
        '/api/v1/products',
        'GET',
        200,
        expect.any(Number),
        '192.168.1.1',
        'Mozilla/5.0'
      )
    })

    it('should rate limit API keys by key id', async () => {
      givenApiKey({ valid: true, api_key: { id: 'key-9', company_id: 'company-123', permissions: [] } })

      await authenticateRequest(request({ 'x-api-key': 'k' }), {
        requireAuth: true,
        rateLimit: { maxRequests: 10, windowMs: 1000 },
      })

      expect(limiter.checkRateLimit).toHaveBeenCalledWith(expect.objectContaining({ identifier: 'key-9' }))
    })
  })

  describe('Failure handling', () => {
    it('should fail closed with 500 when the auth backend throws', async () => {
      givenProfile({ company_id: 'company-123', permissions: [] })
      limiter.checkRateLimit.mockRejectedValue(new Error('limiter down'))

      const result = await authenticateRequest(request(), {
        requireAuth: true,
        rateLimit: { maxRequests: 1, windowMs: 1 },
      })

      expect(result.success).toBe(false)
      expect(result.response?.status).toBe(500)
    })
  })
})
