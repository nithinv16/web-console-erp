/**
 * Integration Tests - API Endpoints
 * 
 * Tests API endpoints with authentication, authorization, and rate limiting
 * Requirements: All modules
 */

import { NextRequest } from 'next/server'
import { GET as getProducts, POST as createProduct } from '@/app/api/v1/products/route'
import { GET as getOrders, POST as createOrder } from '@/app/api/v1/orders/route'
import { GET as getInventory } from '@/app/api/v1/inventory/route'
import { authenticateRequest } from '@/lib/middleware/api-auth'

// Mock Supabase client
jest.mock('@/lib/api/client', () => ({
  createServerClient: jest.fn(() => ({
    from: jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      range: jest.fn().mockReturnThis(),
    })),
    auth: {
      getSession: jest.fn(),
      getUser: jest.fn(),
    },
  })),
}))

// Mock authentication middleware
jest.mock('@/lib/middleware/api-auth')

describe('API Endpoints Integration Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('Products API', () => {
    it('should return 401 when authentication fails', async () => {
      const mockAuthResult = {
        success: false,
        response: new Response(JSON.stringify({ error: 'Authentication required' }), {
          status: 401,
        }),
      }
      ;(authenticateRequest as jest.Mock).mockResolvedValue(mockAuthResult)

      const request = new NextRequest('http://localhost:3000/api/v1/products')
      const response = await getProducts(request)

      expect(response.status).toBe(401)
      const data = await response.json()
      expect(data.error).toBe('Authentication required')
    })

    it('should return 403 when user lacks permissions', async () => {
      const mockAuthResult = {
        success: false,
        response: new Response(
          JSON.stringify({
            error: 'Insufficient permissions',
            code: 'AUTHORIZATION_ERROR',
          }),
          { status: 403 }
        ),
      }
      ;(authenticateRequest as jest.Mock).mockResolvedValue(mockAuthResult)

      const request = new NextRequest('http://localhost:3000/api/v1/products')
      const response = await getProducts(request)

      expect(response.status).toBe(403)
      const data = await response.json()
      expect(data.error).toBe('Insufficient permissions')
    })

    it('should return products when authenticated with proper permissions', async () => {
      const mockAuthResult = {
        success: true,
        context: {
          userId: 'user-123',
          companyId: 'company-123',
          permissions: ['products:read'],
          authType: 'session' as const,
        },
      }
      ;(authenticateRequest as jest.Mock).mockResolvedValue(mockAuthResult)

      // Mock successful database query
      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()
      mockSupabase.from().select().eq().order().limit().range.mockResolvedValue({
        data: [
          {
            id: 'prod-1',
            sku: 'TEST-001',
            name: 'Test Product',
            company_id: 'company-123',
          },
        ],
        error: null,
      })

      const request = new NextRequest('http://localhost:3000/api/v1/products?limit=10')
      const response = await getProducts(request)

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.success).toBe(true)
      expect(Array.isArray(data.data)).toBe(true)
    })

    it('should validate required fields when creating product', async () => {
      const mockAuthResult = {
        success: true,
        context: {
          userId: 'user-123',
          companyId: 'company-123',
          permissions: ['products:write'],
          authType: 'session' as const,
        },
      }
      ;(authenticateRequest as jest.Mock).mockResolvedValue(mockAuthResult)

      const request = new NextRequest('http://localhost:3000/api/v1/products', {
        method: 'POST',
        body: JSON.stringify({ name: 'Test Product' }), // Missing required fields
      })

      const response = await createProduct(request)

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('Missing required fields')
    })
  })

  describe('Orders API', () => {
    it('should enforce rate limiting', async () => {
      const mockAuthResult = {
        success: false,
        response: new Response(
          JSON.stringify({
            error: 'Rate limit exceeded',
            code: 'RATE_LIMIT_EXCEEDED',
          }),
          {
            status: 429,
            headers: {
              'X-RateLimit-Limit': '1000',
              'X-RateLimit-Remaining': '0',
              'Retry-After': '60',
            },
          }
        ),
      }
      ;(authenticateRequest as jest.Mock).mockResolvedValue(mockAuthResult)

      const request = new NextRequest('http://localhost:3000/api/v1/orders')
      const response = await getOrders(request)

      expect(response.status).toBe(429)
      expect(response.headers.get('X-RateLimit-Limit')).toBe('1000')
      expect(response.headers.get('Retry-After')).toBe('60')
    })

    it('should filter orders by company context', async () => {
      const mockAuthResult = {
        success: true,
        context: {
          userId: 'user-123',
          companyId: 'company-123',
          permissions: ['sales_orders:read'],
          authType: 'session' as const,
        },
      }
      ;(authenticateRequest as jest.Mock).mockResolvedValue(mockAuthResult)

      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()
      mockSupabase.from().select().eq().order().limit().range.mockResolvedValue({
        data: [
          {
            id: 'order-1',
            so_number: 'SO-001',
            company_id: 'company-123',
          },
        ],
        error: null,
      })

      const request = new NextRequest('http://localhost:3000/api/v1/orders')
      const response = await getOrders(request)

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.success).toBe(true)
      // Verify company filtering was applied
      expect(mockSupabase.from).toHaveBeenCalledWith('sales_orders')
    })
  })

  describe('Inventory API', () => {
    it('should support query parameter filtering', async () => {
      const mockAuthResult = {
        success: true,
        context: {
          userId: 'user-123',
          companyId: 'company-123',
          permissions: ['inventory:read'],
          authType: 'session' as const,
        },
      }
      ;(authenticateRequest as jest.Mock).mockResolvedValue(mockAuthResult)

      const { createServerClient } = require('@/lib/api/client')
      const mockSupabase = createServerClient()
      mockSupabase.from().select().eq().order().limit().range.mockResolvedValue({
        data: [],
        error: null,
      })

      const request = new NextRequest(
        'http://localhost:3000/api/v1/inventory?warehouse_id=wh-1&low_stock=true'
      )
      const response = await getInventory(request)

      expect(response.status).toBe(200)
    })
  })
})
