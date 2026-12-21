/**
 * API endpoint tests (/api/v1) - authentication, authorization, rate limiting, scoping.
 *
 * These run the real route handlers against a mocked Supabase client
 * (lib/__tests__/helpers/supabase-mock); no server or database is needed.
 * Requirements: All modules
 */

import fs from 'fs'
import path from 'path'
import { NextRequest } from 'next/server'
import type { SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'
import { filterValue } from '@/lib/__tests__/helpers/supabase-mock'
import { GET as getProducts, POST as createProduct } from '@/app/api/v1/products/route'
import { GET as getOrders } from '@/app/api/v1/orders/route'
import { GET as getInventory } from '@/app/api/v1/inventory/route'
import { authenticateRequest } from '@/lib/middleware/api-auth'

// The v1 routes authenticate with authenticateRequest() and query through
// createApiClient(request) (the caller's Bearer token or cookie session). Both come from
// lib/middleware/api-auth; here the client is the shared mock.
jest.mock('@/lib/middleware/api-auth', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = createSupabaseMock()
  return {
    authenticateRequest: jest.fn(),
    createApiClient: jest.fn(async () => client),
    createAuthenticatedResponse: jest.fn(),
    __client: client,
  }
})

const db: SupabaseMock = (jest.requireMock('@/lib/middleware/api-auth') as any).__client
const mockAuth = authenticateRequest as jest.Mock

const authenticatedAs = (permissions: string[]) =>
  mockAuth.mockResolvedValue({
    success: true,
    context: { userId: 'user-123', companyId: 'company-123', permissions, authType: 'session' as const },
  })

describe('API Endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    db.reset({ user: { id: 'user-123', email: 'seller@example.com' } })
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => jest.restoreAllMocks())

  describe('Products API', () => {
    it('should return 401 when authentication fails', async () => {
      mockAuth.mockResolvedValue({
        success: false,
        response: new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401 }),
      })

      const response = await getProducts(new NextRequest('http://localhost:3000/api/v1/products'))

      expect(response.status).toBe(401)
      expect((await response.json()).error).toBe('Authentication required')
      expect(db.from).not.toHaveBeenCalled()
    })

    it('should return 403 when user lacks permissions', async () => {
      mockAuth.mockResolvedValue({
        success: false,
        response: new Response(JSON.stringify({ error: 'Insufficient permissions', code: 'AUTHORIZATION_ERROR' }), {
          status: 403,
        }),
      })

      const response = await getProducts(new NextRequest('http://localhost:3000/api/v1/products'))

      expect(response.status).toBe(403)
      expect((await response.json()).error).toBe('Insufficient permissions')
    })

    it('should require products:read with a rate limit', async () => {
      authenticatedAs(['products:read'])
      db.setTable('erp_products', { data: [], count: 0 })

      await getProducts(new NextRequest('http://localhost:3000/api/v1/products'))

      expect(mockAuth).toHaveBeenCalledWith(
        expect.any(NextRequest),
        expect.objectContaining({
          requireAuth: true,
          requiredPermissions: ['products:read'],
          rateLimit: { maxRequests: 1000, windowMs: 3600000 },
        })
      )
    })

    it('should return the company\'s products when authenticated with proper permissions', async () => {
      authenticatedAs(['products:read'])
      db.setTable('erp_products', {
        data: [{ id: 'prod-1', sku: 'TEST-001', name: 'Test Product', company_id: 'company-123' }],
        count: 1,
      })

      const response = await getProducts(new NextRequest('http://localhost:3000/api/v1/products?limit=10'))

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.data).toHaveLength(1)
      const q = db.queriesFor('erp_products')[0]
      expect(filterValue(q, 'eq', 'company_id')).toBe('company-123')
      expect(q.modifiers).toContainEqual({ method: 'limit', args: [10] })
    })

    it('should validate required fields when creating product', async () => {
      authenticatedAs(['products:write'])

      const response = await createProduct(
        new NextRequest('http://localhost:3000/api/v1/products', {
          method: 'POST',
          body: JSON.stringify({ name: 'Test Product' }),
        })
      )

      expect(response.status).toBe(400)
      expect((await response.json()).error).toContain('Missing required fields')
      expect(db.queriesFor('erp_products', 'insert')).toHaveLength(0)
    })
  })

  describe('Orders API', () => {
    it('should return 401 without a session', async () => {
      mockAuth.mockResolvedValue({
        success: false,
        response: new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401 }),
      })
      const response = await getOrders(new NextRequest('http://localhost:3000/api/v1/orders'))
      expect(response.status).toBe(401)
      expect(db.queriesFor('sales_orders')).toHaveLength(0)
    })

    it('should filter orders by company context', async () => {
      authenticatedAs(['*'])
      db.setTable('sales_orders', { data: [{ id: 'order-1', so_number: 'SO-001', company_id: 'company-123' }], count: 1 })
      db.setTable('sales_order_items', { data: [] })

      const response = await getOrders(new NextRequest('http://localhost:3000/api/v1/orders?status=draft'))

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.data).toHaveLength(1)
      const q = db.queriesFor('sales_orders')[0]
      expect(filterValue(q, 'eq', 'company_id')).toBe('company-123')
      expect(filterValue(q, 'eq', 'status')).toBe('draft')
    })

    it('should fail closed (401) when the caller has no resolvable tenant', async () => {
      // authenticateRequest answers 401 for a profile with no company and no seller role.
      mockAuth.mockResolvedValue({
        success: false,
        response: new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401 }),
      })
      const response = await getOrders(new NextRequest('http://localhost:3000/api/v1/orders'))
      expect(response.status).toBe(401)
      expect(db.queriesFor('sales_orders')).toHaveLength(0)
    })

    // /api/v1/orders authenticates through authenticateRequest(): shared rate limit,
    // permission checks and Bearer / API-key support, like /api/v1/products.
    it('should enforce rate limiting', async () => {
      mockAuth.mockResolvedValue({
        success: false,
        response: new Response(JSON.stringify({ error: 'Rate limit exceeded', code: 'RATE_LIMIT_EXCEEDED' }), {
          status: 429,
          headers: { 'X-RateLimit-Limit': '1000', 'X-RateLimit-Remaining': '0', 'Retry-After': '60' },
        }),
      })
      const response = await getOrders(new NextRequest('http://localhost:3000/api/v1/orders'))
      expect(response.status).toBe(429)
      expect(response.headers.get('Retry-After')).toBe('60')
    })
  })

  describe('Inventory API', () => {
    it('should require a warehouse_id or product_id filter', async () => {
      authenticatedAs(['*'])

      const response = await getInventory(new NextRequest('http://localhost:3000/api/v1/inventory'))

      expect(response.status).toBe(400)
    })

    it('should support query parameter filtering', async () => {
      authenticatedAs(['*'])
      db.setTable('current_inventory', { data: [] })

      const response = await getInventory(
        new NextRequest('http://localhost:3000/api/v1/inventory?warehouse_id=wh-1&low_stock=true')
      )

      expect(response.status).toBe(200)
      const q = db.queriesFor('current_inventory')[0]
      expect(filterValue(q, 'eq', 'company_id')).toBe('company-123')
      expect(filterValue(q, 'eq', 'warehouse_id')).toBe('wh-1')
    })
  })

  describe('Route wiring', () => {
    const v1Routes = ['products', 'orders', 'inventory', 'customers', 'suppliers'].map(name =>
      path.join(process.cwd(), 'app/api/v1', name, 'route.ts')
    )

    it('lib/api/client createServerClient throws on purpose (server code must use route-guard)', () => {
      const real = jest.requireActual('@/lib/api/client')
      expect(() => real.createServerClient()).toThrow('createServerClient cannot be used from @/lib/api/client')
    })

    // Every /api/v1 route uses the shared authenticator and the request-scoped client; none
    // imports the throwing createServerClient or reads profiles.company_id.
    it('v1 routes use the request-scoped route client', () => {
      for (const file of v1Routes) {
        const source = fs.readFileSync(file, 'utf8')
        expect(source).not.toMatch(/import\s*\{[^}]*createServerClient[^}]*\}\s*from\s*'@\/lib\/api\/client'/)
        expect(source).not.toMatch(/select\('company_id'\)/)
        expect(source).toMatch(/authenticateRequest/)
        expect(source).toMatch(/createApiClient\(request\)/)
      }
    })
  })
})
