/**
 * Unit tests for Sales Order Service
 * Tests pricing calculation, credit limit validation, and stock reservation logic
 * Requirements: 5.3, 5.4, 5.5, 5.6
 */

import { SalesOrderService } from '../sales-order'
import { InventoryService } from '../inventory'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { createSupabaseMock, filterValue, queue, type SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'

// Mock InventoryService (reservation primitives are tested in inventory.test.ts)
jest.mock('../inventory', () => ({
  InventoryService: jest.fn().mockImplementation(() => ({
    getAvailableQuantity: jest.fn(),
    reserveInventory: jest.fn(),
    releaseReservedInventory: jest.fn(),
  })),
}))

/** PostgREST error for a function that is not installed: services fall back to the legacy path. */
const RPC_MISSING = { error: { code: 'PGRST202', message: 'Could not find the function in the schema cache' } }

const address = {
  street: '123 Main St',
  city: 'Mumbai',
  state: 'Maharashtra',
  postal_code: '400001',
  country: 'India',
}

const orderData = (overrides: Record<string, any> = {}) => ({
  customer_id: 'customer-1',
  warehouse_id: 'warehouse-1',
  order_date: '2024-01-15',
  shipping_address: address,
  items: [{ product_id: 'product-1', quantity: 10, unit_price: 100, tax_rate: 18 }],
  ...overrides,
})

describe('SalesOrderService', () => {
  let db: SupabaseMock
  let salesOrderService: SalesOrderService
  let mockInventoryService: jest.Mocked<InventoryService>

  beforeEach(() => {
    jest.clearAllMocks()
    db = createSupabaseMock()
    salesOrderService = new SalesOrderService(db as any)
    mockInventoryService = (salesOrderService as any).inventoryService
  })

  describe('calculateOrderTotals', () => {
    const totals = (items: any[]) => (salesOrderService as any).calculateOrderTotals(items)

    it('should calculate totals correctly with no discounts', () => {
      const result = totals([
        { quantity: 10, unit_price: 100, tax_rate: 18 },
        { quantity: 5, unit_price: 200, tax_rate: 18 },
      ])

      expect(result).toEqual({ subtotal: 2000, discount_amount: 0, tax_amount: 360, total_amount: 2360 })
    })

    it('should calculate totals correctly with discounts', () => {
      const result = totals([
        { quantity: 10, unit_price: 100, discount_percentage: 10, tax_rate: 18 },
        { quantity: 5, unit_price: 200, discount_percentage: 5, tax_rate: 18 },
      ])

      // Item 1: 1000 - 100 = 900, tax 162; Item 2: 1000 - 50 = 950, tax 171
      expect(result.subtotal).toBe(2000)
      expect(result.discount_amount).toBe(150)
      expect(result.tax_amount).toBe(333)
      expect(result.total_amount).toBe(2183)
    })

    it('should handle zero quantity items', () => {
      expect(totals([{ quantity: 0, unit_price: 100, tax_rate: 18 }])).toEqual({
        subtotal: 0,
        discount_amount: 0,
        tax_amount: 0,
        total_amount: 0,
      })
    })

    it('should handle multiple items with different tax rates', () => {
      const result = totals([
        { quantity: 10, unit_price: 100, tax_rate: 18 },
        { quantity: 5, unit_price: 200, tax_rate: 12 },
      ])

      expect(result.subtotal).toBe(2000)
      expect(result.tax_amount).toBe(300)
      expect(result.total_amount).toBe(2300)
    })

    it('should apply discounts before tax', () => {
      const result = totals([{ quantity: 100, unit_price: 50, discount_percentage: 15, tax_rate: 18 }])

      expect(result).toEqual({ subtotal: 5000, discount_amount: 750, tax_amount: 765, total_amount: 5015 })
    })
  })

  describe('checkCreditLimit', () => {
    const check = (amount: number) =>
      (salesOrderService as any).checkCreditLimit('company-1', 'customer-1', amount)

    it('should pass when customer has no credit limit', async () => {
      db.setTable('customers', { data: { credit_limit: null, status: 'active' } })

      await expect(check(10000)).resolves.toBeUndefined()
      expect(db.queriesFor('sales_orders')).toHaveLength(0)
    })

    it('should pass when order is within credit limit', async () => {
      db.setTable('customers', { data: { credit_limit: 50000, status: 'active' } })
      db.setTable('sales_orders', { data: [{ total_amount: 10000 }, { total_amount: 15000 }] })

      // Outstanding 25000 + new 10000 = 35000 <= 50000
      await expect(check(10000)).resolves.toBeUndefined()

      const customerQuery = db.queriesFor('customers')[0]
      expect(filterValue(customerQuery, 'eq', 'id')).toBe('customer-1')
      expect(filterValue(customerQuery, 'eq', 'company_id')).toBe('company-1')
      const outstanding = db.queriesFor('sales_orders')[0]
      expect(filterValue(outstanding, 'in', 'payment_status')).toEqual(['pending', 'partial'])
    })

    it('should throw error when order exceeds credit limit', async () => {
      db.setTable('customers', { data: { credit_limit: 50000, status: 'active' } })
      db.setTable('sales_orders', { data: [{ total_amount: 30000 }, { total_amount: 15000 }] })

      // Outstanding 45000 + new 10000 = 55000 > 50000
      await expect(check(10000)).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Order exceeds customer credit limit',
        details: { credit_limit: 50000, outstanding: 45000, order_amount: 10000, total_exposure: 55000 },
      })
    })

    it('should throw error when customer is blocked', async () => {
      db.setTable('customers', { data: { credit_limit: 50000, status: 'blocked' } })

      await expect(check(10000)).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Customer account is blocked',
      })
    })

    it('should fail when the customer cannot be loaded', async () => {
      db.setTable('customers', { data: [] })

      await expect(check(1)).rejects.toMatchObject({ code: ErrorCode.DATABASE_ERROR })
    })
  })

  describe('checkInventoryAvailability', () => {
    const check = (items: any[]) =>
      (salesOrderService as any).checkInventoryAvailability('company-1', 'warehouse-1', items)

    it('should pass when sufficient inventory is available, with one batched query', async () => {
      db.setTable('current_inventory', {
        data: [
          { product_id: 'product-1', available_quantity: 100 },
          { product_id: 'product-2', available_quantity: 100 },
        ],
      })

      await expect(
        check([
          { product_id: 'product-1', quantity: 50 },
          { product_id: 'product-2', quantity: 30 },
        ])
      ).resolves.toBeUndefined()

      const queries = db.queriesFor('current_inventory')
      expect(queries).toHaveLength(1)
      expect(filterValue(queries[0], 'in', 'product_id')).toEqual(['product-1', 'product-2'])
      expect(filterValue(queries[0], 'eq', 'warehouse_id')).toBe('warehouse-1')
    })

    it('should throw error when insufficient inventory', async () => {
      db.setTable('current_inventory', { data: [{ product_id: 'product-1', available_quantity: 20 }] })
      db.setTable('erp_products', { data: [{ id: 'product-1', name: 'Test Product', sku: 'TEST-001' }] })

      await expect(check([{ product_id: 'product-1', quantity: 50 }])).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Insufficient inventory for product Test Product',
      })
    })

    it('should check all items before throwing and report every shortage', async () => {
      db.setTable('current_inventory', {
        data: [
          { product_id: 'product-1', available_quantity: 100 },
          { product_id: 'product-2', available_quantity: 10 },
        ],
      })
      db.setTable('erp_products', { data: [{ id: 'product-2', name: 'Test Product 2', sku: 'TEST-002' }] })

      const error = await check([
        { product_id: 'product-1', quantity: 50 },
        { product_id: 'product-2', quantity: 30 },
        { product_id: 'product-3', quantity: 1 },
      ]).catch((e: any) => e)

      expect(error).toBeInstanceOf(ApiError)
      expect(error.details.shortages).toEqual([
        { product_id: 'product-2', available: 10, requested: 30, product_name: 'Test Product 2', sku: 'TEST-002' },
        { product_id: 'product-3', available: 0, requested: 1, product_name: undefined, sku: undefined },
      ])
    })

    it('should validate the total of repeated products, not each line', async () => {
      db.setTable('current_inventory', { data: [{ product_id: 'product-1', available_quantity: 15 }] })

      await expect(
        check([
          { product_id: 'product-1', quantity: 10 },
          { product_id: 'product-1', quantity: 10 },
        ])
      ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR })
    })
  })

  describe('reserveInventoryForOrder', () => {
    it('should reserve inventory for all items', async () => {
      mockInventoryService.reserveInventory.mockResolvedValue(undefined as any)

      await (salesOrderService as any).reserveInventoryForOrder('company-1', 'warehouse-1', [
        { product_id: 'product-1', quantity: 50 },
        { product_id: 'product-2', quantity: 30 },
      ])

      expect(mockInventoryService.reserveInventory).toHaveBeenCalledTimes(2)
      expect(mockInventoryService.reserveInventory).toHaveBeenCalledWith('company-1', 'product-1', 'warehouse-1', 50)
      expect(mockInventoryService.reserveInventory).toHaveBeenCalledWith('company-1', 'product-2', 'warehouse-1', 30)
    })

    it('should throw error if reservation fails', async () => {
      mockInventoryService.reserveInventory.mockRejectedValue(
        new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to reserve inventory')
      )

      await expect(
        (salesOrderService as any).reserveInventoryForOrder('company-1', 'warehouse-1', [
          { product_id: 'product-1', quantity: 50 },
        ])
      ).rejects.toThrow(ApiError)
    })
  })

  describe('releaseInventoryReservation', () => {
    it('should release inventory for all items', async () => {
      mockInventoryService.releaseReservedInventory.mockResolvedValue(undefined as any)

      await (salesOrderService as any).releaseInventoryReservation('company-1', 'warehouse-1', [
        { product_id: 'product-1', quantity: 50 },
        { product_id: 'product-2', quantity: 30 },
      ])

      expect(mockInventoryService.releaseReservedInventory).toHaveBeenCalledTimes(2)
      expect(mockInventoryService.releaseReservedInventory).toHaveBeenCalledWith('company-1', 'product-1', 'warehouse-1', 50)
      expect(mockInventoryService.releaseReservedInventory).toHaveBeenCalledWith('company-1', 'product-2', 'warehouse-1', 30)
    })

    it('should not throw error if release fails (cleanup operation)', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation()
      mockInventoryService.releaseReservedInventory.mockRejectedValue(new Error('Failed to release'))

      await expect(
        (salesOrderService as any).releaseInventoryReservation('company-1', 'warehouse-1', [
          { product_id: 'product-1', quantity: 50 },
        ])
      ).resolves.toBeUndefined()

      expect(consoleErrorSpy).toHaveBeenCalled()
      consoleErrorSpy.mockRestore()
    })
  })

  describe('createSalesOrder', () => {
    const givenCreatable = () => {
      db.setTable('customers', { data: { credit_limit: null, status: 'active' } })
      db.setTable('current_inventory', { data: [{ product_id: 'product-1', available_quantity: 100 }] })
      db.setRpc('erp_next_document_number', { data: 'SO-2023-24-0001' })
      db.setTable('sales_orders:insert', ({ payload }) => ({ data: [{ id: 'order-1', ...payload }] }))
      db.setTable('sales_order_items:insert', ({ payload }) =>
        ({ data: payload.map((item: any, i: number) => ({ id: `item-${i + 1}`, ...item })) }))
    }

    it('should create sales order successfully', async () => {
      givenCreatable()

      const result = await salesOrderService.createSalesOrder('company-1', orderData() as any, 'user-1')

      expect(result.so_number).toBe('SO-2023-24-0001')
      expect(result.status).toBe('draft')
      expect(result.total_amount).toBe(1180)
      expect(result.items).toHaveLength(1)
      expect(db.rpcCalls('erp_next_document_number')[0].args).toMatchObject({
        p_seller_id: 'company-1',
        p_doc_type: 'sales_order',
        p_prefix: 'SO',
        // the financial year of "now" (the service does not pass the order date)
        p_period: expect.stringMatching(/^\d{4}-\d{2}$/),
      })
      expect(db.queriesFor('sales_orders', 'insert')[0].payload).toMatchObject({
        company_id: 'company-1',
        payment_status: 'pending',
        created_by: 'user-1',
        subtotal: 1000,
        tax_amount: 180,
      })
      expect(db.queriesFor('sales_order_items', 'insert')[0].payload[0]).toMatchObject({
        sales_order_id: 'order-1',
        discount_amount: 0,
        tax_amount: 180,
        total_amount: 1180,
        shipped_quantity: 0,
      })
    })

    it('should throw error when no items provided', async () => {
      await expect(
        salesOrderService.createSalesOrder('company-1', orderData({ items: [] }) as any, 'user-1')
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Sales order must have at least one item',
      })
    })

    it.each([
      [{ quantity: 0 }, 'Each order line must have a positive quantity'],
      [{ quantity: NaN }, 'Each order line must have a positive quantity'],
      [{ unit_price: -1 }, 'Each order line must have a valid unit price'],
    ])('should reject invalid line %p', async (override, message) => {
      const items = [{ product_id: 'product-1', quantity: 1, unit_price: 1, tax_rate: 0, ...override }]

      await expect(
        salesOrderService.createSalesOrder('company-1', orderData({ items }) as any, 'user-1')
      ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR, message })
      expect(db.from).not.toHaveBeenCalled()
    })

    it('should not allocate a number or insert when stock is short', async () => {
      givenCreatable()
      db.setTable('current_inventory', { data: [{ product_id: 'product-1', available_quantity: 1 }] })

      await expect(
        salesOrderService.createSalesOrder('company-1', orderData() as any, 'user-1')
      ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR })
      expect(db.rpcCalls('erp_next_document_number')).toHaveLength(0)
      expect(db.queriesFor('sales_orders', 'insert')).toHaveLength(0)
    })

    it('should rollback order creation if items insert fails', async () => {
      givenCreatable()
      db.setTable('sales_order_items:insert', { error: { message: 'Insert failed' } })

      await expect(
        salesOrderService.createSalesOrder('company-1', orderData() as any, 'user-1')
      ).rejects.toMatchObject({ code: ErrorCode.DATABASE_ERROR, message: 'Failed to create sales order items' })

      const rollback = db.queriesFor('sales_orders', 'delete')
      expect(rollback).toHaveLength(1)
      expect(filterValue(rollback[0], 'eq', 'id')).toBe('order-1')
    })
  })

  describe('confirmSalesOrder', () => {
    it('uses the transactional erp_reserve_order command when installed', async () => {
      db.setRpc('erp_reserve_order', { data: { ok: true } })
      db.setTable('sales_orders', { data: { id: 'order-1', status: 'confirmed', warehouse_id: 'warehouse-1' } })
      db.setTable('sales_order_items', { data: [{ product_id: 'product-1', quantity: 10 }] })

      const result = await salesOrderService.confirmSalesOrder('company-1', 'order-1', 'user-1')

      expect(result.status).toBe('confirmed')
      expect(db.rpcCalls('erp_reserve_order')[0].args).toEqual({
        p_seller_id: 'company-1',
        p_order_id: 'order-1',
        p_user_id: 'user-1',
      })
      expect(mockInventoryService.reserveInventory).not.toHaveBeenCalled()
      expect(db.queriesFor('sales_orders', 'update')).toHaveLength(0)
    })

    it('maps business rejections from the command (no fallback)', async () => {
      db.setRpc('erp_reserve_order', { error: { code: '23514', message: 'insufficient stock for product X' } })

      await expect(salesOrderService.confirmSalesOrder('company-1', 'order-1', 'user-1')).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'insufficient stock for product X',
      })
      expect(mockInventoryService.reserveInventory).not.toHaveBeenCalled()
    })

    it('should confirm order and reserve inventory (legacy fallback)', async () => {
      db.setRpc('erp_reserve_order', RPC_MISSING)
      db.setTable('sales_orders:select', { data: { id: 'order-1', status: 'draft', warehouse_id: 'warehouse-1' } })
      db.setTable('sales_order_items', { data: [{ product_id: 'product-1', quantity: 10 }] })
      db.setTable('current_inventory', { data: [{ product_id: 'product-1', available_quantity: 100 }] })
      db.setTable('sales_orders:update', ({ payload }) => ({ data: { id: 'order-1', ...payload } }))
      mockInventoryService.reserveInventory.mockResolvedValue(undefined as any)

      const result = await salesOrderService.confirmSalesOrder('company-1', 'order-1', 'user-1')

      expect(result.status).toBe('confirmed')
      expect(mockInventoryService.reserveInventory).toHaveBeenCalledWith('company-1', 'product-1', 'warehouse-1', 10)
      const update = db.queriesFor('sales_orders', 'update')[0]
      expect(filterValue(update, 'eq', 'company_id')).toBe('company-1')
    })

    it('should release the reservation if the status update fails (legacy fallback)', async () => {
      db.setRpc('erp_reserve_order', RPC_MISSING)
      db.setTable('sales_orders:select', { data: { id: 'order-1', status: 'draft', warehouse_id: 'warehouse-1' } })
      db.setTable('sales_order_items', { data: [{ product_id: 'product-1', quantity: 10 }] })
      db.setTable('current_inventory', { data: [{ product_id: 'product-1', available_quantity: 100 }] })
      db.setTable('sales_orders:update', { error: { message: 'conflict' } })
      mockInventoryService.reserveInventory.mockResolvedValue(undefined as any)
      mockInventoryService.releaseReservedInventory.mockResolvedValue(undefined as any)

      await expect(salesOrderService.confirmSalesOrder('company-1', 'order-1', 'user-1')).rejects.toMatchObject({
        message: 'Failed to confirm sales order',
      })
      expect(mockInventoryService.releaseReservedInventory).toHaveBeenCalledWith('company-1', 'product-1', 'warehouse-1', 10)
    })

    it('should throw error when order is not in draft status', async () => {
      db.setRpc('erp_reserve_order', RPC_MISSING)
      db.setTable('sales_orders', { data: { id: 'order-1', status: 'confirmed', warehouse_id: 'warehouse-1' } })
      db.setTable('sales_order_items', { data: [] })

      await expect(salesOrderService.confirmSalesOrder('company-1', 'order-1', 'user-1')).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Only draft orders can be confirmed',
      })
    })

    it('should throw NOT_FOUND for an unknown order', async () => {
      db.setRpc('erp_reserve_order', RPC_MISSING)
      db.setTable('sales_orders', { data: [] })

      await expect(salesOrderService.confirmSalesOrder('company-1', 'nope', 'user-1')).rejects.toMatchObject({
        code: ErrorCode.NOT_FOUND,
      })
    })
  })

  describe('cancelSalesOrder', () => {
    const givenOrder = (status: string) => {
      db.setRpc('erp_cancel_order_fulfillment', RPC_MISSING)
      db.setTable('sales_orders:select', { data: { id: 'order-1', status, warehouse_id: 'warehouse-1' } })
      db.setTable('sales_order_items', { data: [{ product_id: 'product-1', quantity: 10 }] })
      db.setTable('sales_orders:update', ({ payload }) => ({ data: { id: 'order-1', ...payload } }))
      mockInventoryService.releaseReservedInventory.mockResolvedValue(undefined as any)
    }

    it('uses the transactional erp_cancel_order_fulfillment command when installed', async () => {
      db.setRpc('erp_cancel_order_fulfillment', { data: { ok: true } })
      db.setTable('sales_orders', { data: { id: 'order-1', status: 'cancelled' } })
      db.setTable('sales_order_items', { data: [] })

      const result = await salesOrderService.cancelSalesOrder('company-1', 'order-1', 'user-1')

      expect(result.status).toBe('cancelled')
      expect(mockInventoryService.releaseReservedInventory).not.toHaveBeenCalled()
      expect(db.queriesFor('sales_orders', 'update')).toHaveLength(0)
    })

    it('should cancel order and release inventory', async () => {
      givenOrder('confirmed')

      const result = await salesOrderService.cancelSalesOrder('company-1', 'order-1', 'user-1')

      expect(result.status).toBe('cancelled')
      expect(mockInventoryService.releaseReservedInventory).toHaveBeenCalledWith('company-1', 'product-1', 'warehouse-1', 10)
    })

    it('should not release inventory for draft orders', async () => {
      givenOrder('draft')

      await salesOrderService.cancelSalesOrder('company-1', 'order-1', 'user-1')

      expect(mockInventoryService.releaseReservedInventory).not.toHaveBeenCalled()
      expect(db.queriesFor('sales_orders', 'update')[0].payload).toMatchObject({ status: 'cancelled' })
    })

    it.each(['shipped', 'delivered'])('should throw error when trying to cancel a %s order', async (status) => {
      givenOrder(status)

      await expect(salesOrderService.cancelSalesOrder('company-1', 'order-1', 'user-1')).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Cannot cancel shipped or delivered orders',
      })
      expect(db.queriesFor('sales_orders', 'update')).toHaveLength(0)
    })

    it('should refuse to cancel twice', async () => {
      givenOrder('cancelled')

      await expect(salesOrderService.cancelSalesOrder('company-1', 'order-1', 'user-1')).rejects.toMatchObject({
        message: 'Order is already cancelled',
      })
    })
  })

  describe('getSalesOrders', () => {
    it('loads items for the whole page in one query and clamps the page size', async () => {
      db.setTable('sales_orders', queue({ data: [{ id: 'o1' }, { id: 'o2' }], count: 2 }))
      db.setTable('sales_order_items', {
        data: [
          { id: 'i1', sales_order_id: 'o1' },
          { id: 'i2', sales_order_id: 'o1' },
          { id: 'i3', sales_order_id: 'o2' },
        ],
      })

      const result = await salesOrderService.getSalesOrders('company-1', { status: 'draft' as any }, { limit: 100000 })

      expect(result.total).toBe(2)
      expect(result.orders.map(o => o.items.length)).toEqual([2, 1])
      expect(db.queriesFor('sales_order_items')).toHaveLength(1)
      expect(filterValue(db.queriesFor('sales_order_items')[0], 'in', 'sales_order_id')).toEqual(['o1', 'o2'])
      const range = db.queriesFor('sales_orders')[0].modifiers.find(m => m.method === 'range')
      expect(range?.args[0]).toBe(0)
      expect(range?.args[1]).toBeLessThan(100000 - 1)
    })
  })
})
