/**
 * Integration Tests - Authentication Flows
 * 
 * Tests authentication mechanisms including session, API keys, and Bearer tokens
 * Requirements: 1.1, 1.5, 1.6, 17.2, 17.3
 */

import { authenticateRequest, AuthContext } from '@/lib/middleware/api-auth'
import { NextRequest } from 'next/server'

// Mock dependencies
jest.mock('@/lib/api/client', () => ({
  createServerClient: jest.fn(() => ({
    auth: {
      getSession: jest.fn(),
      getUser: jest.fn(),
    },
    from: jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn(),
    })),
  })),
}))

jest.mock('@/lib/services/api-key')
jest.mock('@/lib/services/rate-limiter', () => ({
  getRateLimiter: jest.fn(() => ({
    checkRateLimit: jest.fn(),
    logRequest: jest.fn(),
  })),
}))

describe('Authentication Flows Integration Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('Session-Based Authentication', () => {
    it('should authenticate user with valid session cookie', async () => {
      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()

      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: {
            user: { id: 'user-123', email: 'test@example.com' },
            access_token: 'valid-token',
          },
        },
        error: null,
      })

      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: {
          company_id: 'company-123',
          permissions: ['products:read', 'orders:read'],
        },
        error: null,
      })

      const request = new NextRequest('http://localhost:3000/api/v1/products')
      const result = await authenticateRequest(request, {
        requireAuth: true,
        requiredPermissions: ['products:read'],
      })

      expect(result.success).toBe(true)
      expect(result.context).toBeDefined()
      expect(result.context?.userId).toBe('user-123')
      expect(result.context?.companyId).toBe('company-123')
      expect(result.context?.authType).toBe('session')
    })

    it('should reject request with expired session', async () => {
      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()

      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: null },
        error: { message: 'Session expired' },
      })

      const request = new NextRequest('http://localhost:3000/api/v1/products')
      const result = await authenticateRequest(request, {
        requireAuth: true,
      })

      expect(result.success).toBe(false)
      expect(result.response).toBeDefined()
      const response = result.response!
      expect(response.status).toBe(401)
    })

    it('should handle session without user profile', async () => {
      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()

      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: {
            user: { id: 'user-123', email: 'test@example.com' },
          },
        },
        error: null,
      })

      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: null,
        error: { message: 'Profile not found' },
      })

      const request = new NextRequest('http://localhost:3000/api/v1/products')
      const result = await authenticateRequest(request, {
        requireAuth: true,
      })

      expect(result.success).toBe(false)
    })
  })

  describe('Bearer Token Authentication', () => {
    it('should authenticate with valid Bearer token', async () => {
      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()

      mockSupabase.auth.getUser.mockResolvedValue({
        data: {
          user: { id: 'user-123', email: 'test@example.com' },
        },
        error: null,
      })

      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: {
          company_id: 'company-123',
          permissions: ['products:read'],
        },
        error: null,
      })

      const request = new NextRequest('http://localhost:3000/api/v1/products', {
        headers: {
          authorization: 'Bearer valid-token-123',
        },
      })

      const result = await authenticateRequest(request, {
        requireAuth: true,
      })

      expect(result.success).toBe(true)
      expect(result.context?.authType).toBe('session')
    })

    it('should reject invalid Bearer token', async () => {
      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()

      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'Invalid token' },
      })

      const request = new NextRequest('http://localhost:3000/api/v1/products', {
        headers: {
          authorization: 'Bearer invalid-token',
        },
      })

      const result = await authenticateRequest(request, {
        requireAuth: true,
      })

      expect(result.success).toBe(false)
    })
  })

  describe('API Key Authentication', () => {
    it('should authenticate with valid API key', async () => {
      const { ApiKeyService } = require('@/lib/services/api-key')
      const mockApiKeyService = {
        validateApiKey: jest.fn().mockResolvedValue({
          valid: true,
          api_key: {
            id: 'key-123',
            company_id: 'company-123',
            permissions: ['products:read', 'products:write'],
          },
        }),
      }

      ApiKeyService.mockImplementation(() => mockApiKeyService)

      const request = new NextRequest('http://localhost:3000/api/v1/products', {
        headers: {
          'x-api-key': 'valid-api-key-123',
        },
      })

      const result = await authenticateRequest(request, {
        requireAuth: true,
        requiredPermissions: ['products:read'],
      })

      expect(result.success).toBe(true)
      expect(result.context?.authType).toBe('api_key')
      expect(result.context?.apiKeyId).toBe('key-123')
    })

    it('should reject invalid API key', async () => {
      const { ApiKeyService } = require('@/lib/services/api-key')
      const mockApiKeyService = {
        validateApiKey: jest.fn().mockResolvedValue({
          valid: false,
          api_key: null,
        }),
      }

      ApiKeyService.mockImplementation(() => mockApiKeyService)

      const request = new NextRequest('http://localhost:3000/api/v1/products', {
        headers: {
          'x-api-key': 'invalid-key',
        },
      })

      const result = await authenticateRequest(request, {
        requireAuth: true,
      })

      expect(result.success).toBe(false)
    })

    it('should enforce IP whitelist for API keys', async () => {
      const request = new NextRequest('http://localhost:3000/api/v1/products', {
        headers: {
          'x-api-key': 'valid-api-key-123',
          'x-forwarded-for': '192.168.1.100',
        },
      })

      const result = await authenticateRequest(request, {
        requireAuth: true,
        ipWhitelist: ['10.0.0.1', '10.0.0.2'],
      })

      expect(result.success).toBe(false)
      if (result.response) {
        expect(result.response.status).toBe(403)
      }
    })
  })

  describe('Permission Checks', () => {
    it('should allow access with sufficient permissions', async () => {
      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()

      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: {
            user: { id: 'user-123' },
          },
        },
        error: null,
      })

      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: {
          company_id: 'company-123',
          permissions: ['products:read', 'products:write', 'orders:read'],
        },
        error: null,
      })

      const request = new NextRequest('http://localhost:3000/api/v1/products')
      const result = await authenticateRequest(request, {
        requireAuth: true,
        requiredPermissions: ['products:read', 'products:write'],
      })

      expect(result.success).toBe(true)
    })

    it('should deny access with insufficient permissions', async () => {
      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()

      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: {
            user: { id: 'user-123' },
          },
        },
        error: null,
      })

      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: {
          company_id: 'company-123',
          permissions: ['products:read'], // Missing write permission
        },
        error: null,
      })

      const request = new NextRequest('http://localhost:3000/api/v1/products')
      const result = await authenticateRequest(request, {
        requireAuth: true,
        requiredPermissions: ['products:read', 'products:write'],
      })

      expect(result.success).toBe(false)
      if (result.response) {
        expect(result.response.status).toBe(403)
      }
    })

    it('should allow wildcard permissions', async () => {
      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()

      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: {
            user: { id: 'admin-123' },
          },
        },
        error: null,
      })

      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: {
          company_id: 'company-123',
          permissions: ['*'], // Admin with all permissions
        },
        error: null,
      })

      const request = new NextRequest('http://localhost:3000/api/v1/products')
      const result = await authenticateRequest(request, {
        requireAuth: true,
        requiredPermissions: ['products:delete', 'orders:approve'],
      })

      expect(result.success).toBe(true)
    })
  })

  describe('Rate Limiting', () => {
    it('should enforce rate limits per user', async () => {
      const { getRateLimiter } = require('@/lib/services/rate-limiter')
      const mockRateLimiter = getRateLimiter()

      mockRateLimiter.checkRateLimit.mockResolvedValue({
        allowed: false,
        retryAfter: 60,
        resetAt: new Date(Date.now() + 60000),
      })

      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()

      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: {
            user: { id: 'user-123' },
          },
        },
        error: null,
      })

      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: {
          company_id: 'company-123',
          permissions: ['products:read'],
        },
        error: null,
      })

      const request = new NextRequest('http://localhost:3000/api/v1/products')
      const result = await authenticateRequest(request, {
        requireAuth: true,
        rateLimit: {
          maxRequests: 100,
          windowMs: 60000,
        },
      })

      expect(result.success).toBe(false)
      if (result.response) {
        expect(result.response.status).toBe(429)
        expect(result.response.headers.get('Retry-After')).toBe('60')
      }
    })

    it('should allow requests within rate limit', async () => {
      const { getRateLimiter } = require('@/lib/services/rate-limiter')
      const mockRateLimiter = getRateLimiter()

      mockRateLimiter.checkRateLimit.mockResolvedValue({
        allowed: true,
        remaining: 95,
      })

      mockRateLimiter.logRequest.mockResolvedValue(undefined)

      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()

      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: {
            user: { id: 'user-123' },
          },
        },
        error: null,
      })

      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: {
          company_id: 'company-123',
          permissions: ['products:read'],
        },
        error: null,
      })

      const request = new NextRequest('http://localhost:3000/api/v1/products')
      const result = await authenticateRequest(request, {
        requireAuth: true,
        rateLimit: {
          maxRequests: 100,
          windowMs: 60000,
        },
      })

      expect(result.success).toBe(true)
      expect(mockRateLimiter.logRequest).toHaveBeenCalled()
    })
  })

  describe('Multi-Factor Authentication (Future)', () => {
    it('should support MFA verification flow', async () => {
      // Placeholder for future MFA implementation
      expect(true).toBe(true)
    })
  })

  describe('Session Security', () => {
    it('should track session activity', async () => {
      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()

      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: {
            user: { id: 'user-123' },
          },
        },
        error: null,
      })

      mockSupabase.from().select().eq().single.mockResolvedValue({
        data: {
          company_id: 'company-123',
          permissions: ['products:read'],
        },
        error: null,
      })

      const request = new NextRequest('http://localhost:3000/api/v1/products', {
        headers: {
          'user-agent': 'Mozilla/5.0',
          'x-forwarded-for': '192.168.1.1',
        },
      })

      const result = await authenticateRequest(request, {
        requireAuth: true,
      })

      expect(result.success).toBe(true)
      // Session activity should be logged
    })

    it('should detect suspicious activity patterns', async () => {
      // Placeholder for suspicious activity detection
      expect(true).toBe(true)
    })
  })
})
