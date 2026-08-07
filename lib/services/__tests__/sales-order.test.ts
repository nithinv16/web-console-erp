// @ts-nocheck
/**
 * Unit tests for Sales Order Service
 * Tests pricing calculation, credit limit validation, and stock reservation logic
 * Requirements: 5.3, 5.4, 5.5, 5.6
 */

import { SalesOrderService } from '../sales-order'
import { InventoryService } from '../inventory'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { SalesOrderStatus } from '@/types/erp'

// Mock Supabase client
const mockSupabase = {
  from: jest.fn(),
  auth: {
    getUser: jest.fn(),
  },
} as any

// Mock InventoryService
jest.mock('../inventory', () => ({
  InventoryService: jest.fn().mockImplementation(() => ({
    getAvailableQuantity: jest.fn(),
    reserveInventory: jest.fn(),
    releaseReservedInventory: jest.fn(),
  })),
}))

describe('SalesOrderService', () => {
  let salesOrderService: SalesOrderService
  let mockInventoryService: jest.Mocked<InventoryService>

  beforeEach(() => {
    jest.clearAllMocks()
    salesOrderService = new SalesOrderService(mockSupabase)
    mockInventoryService = (salesOrderService as any).inventoryService
  })

  describe('calculateOrderTotals', () => {
    it('should calculate totals correctly with no discounts', () => {
      const items = [
        {
          quantity: 10,
          unit_price: 100,
          tax_rate: 18,
        },
        {
          quantity: 5,
          unit_price: 200,
          tax_rate: 18,
        },
      ]

      const result = (salesOrderService as any).calculateOrderTotals(items)

      // Subtotal: (10 * 100) + (5 * 200) = 2000
      // Tax: 2000 * 0.18 = 360
      // Total: 2000 + 360 = 2360
      expect(result.subtotal).toBe(2000)
      expect(result.discount_amount).toBe(0)
      expect(result.tax_amount).toBe(360)
      expect(result.total_amount).toBe(2360)
    })

    it('should calculate totals correctly with discounts', () => {
      const items = [
        {
          quantity: 10,
          unit_price: 100,
          discount_percentage: 10,
          tax_rate: 18,
        },
        {
          quantity: 5,
          unit_price: 200,
          discount_percentage: 5,
          tax_rate: 18,
        },
      ]

      const result = (salesOrderService as any).calculateOrderTotals(items)

      // Item 1: subtotal = 1000, discount = 100, taxable = 900, tax = 162
      // Item 2: subtotal = 1000, discount = 50, taxable = 950, tax = 171
      // Totals: subtotal = 2000, discount = 150, tax = 333, total = 2183
      expect(result.subtotal).toBe(2000)
      expect(result.discount_amount).toBe(150)
      expect(result.tax_amount).toBe(333)
      expect(result.total_amount).toBe(2183)
    })

    it('should handle zero quantity items', () => {
      const items = [
        {
          quantity: 0,
          unit_price: 100,
          tax_rate: 18,
        },
      ]

      const result = (salesOrderService as any).calculateOrderTotals(items)

      expect(result.subtotal).toBe(0)
      expect(result.discount_amount).toBe(0)
      expect(result.tax_amount).toBe(0)
      expect(result.total_amount).toBe(0)
    })


    it('should handle multiple items with different tax rates', () => {
      const items = [
        {
          quantity: 10,
          unit_price: 100,
          tax_rate: 18,
        },
        {
          quantity: 5,
          unit_price: 200,
          tax_rate: 12,
        },
      ]

      const result = (salesOrderService as any).calculateOrderTotals(items)

      // Item 1: subtotal = 1000, tax = 180
      // Item 2: subtotal = 1000, tax = 120
      // Totals: subtotal = 2000, tax = 300, total = 2300
      expect(result.subtotal).toBe(2000)
      expect(result.tax_amount).toBe(300)
      expect(result.total_amount).toBe(2300)
    })
  })

  describe('checkCreditLimit', () => {
    it('should pass when customer has no credit limit', async () => {
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            credit_limit: null,
            status: 'active',
          },
          error: null,
        }),
      })

      await expect(
        (salesOrderService as any).checkCreditLimit('company-1', 'customer-1', 10000)
      ).resolves.not.toThrow()
    })

    it('should pass when order is within credit limit', async () => {
      // Mock customer fetch
      const mockCustomerQuery = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            credit_limit: 50000,
            status: 'active',
          },
          error: null,
        }),
      }

      // Mock orders fetch
      const mockOrdersQuery = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        in: jest.fn().mockResolvedValue({
          data: [
            { total_amount: 10000 },
            { total_amount: 15000 },
          ],
          error: null,
        }),
      }

      mockSupabase.from
        .mockReturnValueOnce(mockCustomerQuery)
        .mockReturnValueOnce(mockOrdersQuery)

      // Outstanding: 25000, New order: 10000, Total: 35000 < 50000
      await expect(
        (salesOrderService as any).checkCreditLimit('company-1', 'customer-1', 10000)
      ).resolves.not.toThrow()
    })


    it('should throw error when order exceeds credit limit', async () => {
      // Mock customer fetch
      const mockCustomerQuery = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            credit_limit: 50000,
            status: 'active',
          },
          error: null,
        }),
      }

      // Mock orders fetch
      const mockOrdersQuery = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        in: jest.fn().mockResolvedValue({
          data: [
            { total_amount: 30000 },
            { total_amount: 15000 },
          ],
          error: null,
        }),
      }

      mockSupabase.from
        .mockReturnValueOnce(mockCustomerQuery)
        .mockReturnValueOnce(mockOrdersQuery)

      // Outstanding: 45000, New order: 10000, Total: 55000 > 50000
      await expect(
        (salesOrderService as any).checkCreditLimit('company-1', 'customer-1', 10000)
      ).rejects.toThrow(ApiError)

      await expect(
        (salesOrderService as any).checkCreditLimit('company-1', 'customer-1', 10000)
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Order exceeds customer credit limit',
      })
    })

    it('should throw error when customer is blocked', async () => {
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            credit_limit: 50000,
            status: 'blocked',
          },
          error: null,
        }),
      })

      await expect(
        (salesOrderService as any).checkCreditLimit('company-1', 'customer-1', 10000)
      ).rejects.toThrow(ApiError)

      await expect(
        (salesOrderService as any).checkCreditLimit('company-1', 'customer-1', 10000)
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Customer account is blocked',
      })
    })
  })


  describe('checkInventoryAvailability', () => {
    it('should pass when sufficient inventory is available', async () => {
      mockInventoryService.getAvailableQuantity.mockResolvedValue(100)

      const items = [
        { product_id: 'product-1', quantity: 50 },
        { product_id: 'product-2', quantity: 30 },
      ]

      await expect(
        (salesOrderService as any).checkInventoryAvailability(
          'company-1',
          'warehouse-1',
          items
        )
      ).resolves.not.toThrow()

      expect(mockInventoryService.getAvailableQuantity).toHaveBeenCalledTimes(2)
    })

    it('should throw error when insufficient inventory', async () => {
      mockInventoryService.getAvailableQuantity.mockResolvedValue(20)

      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            name: 'Test Product',
            sku: 'TEST-001',
          },
          error: null,
        }),
      })

      const items = [{ product_id: 'product-1', quantity: 50 }]

      await expect(
        (salesOrderService as any).checkInventoryAvailability(
          'company-1',
          'warehouse-1',
          items
        )
      ).rejects.toThrow(ApiError)

      await expect(
        (salesOrderService as any).checkInventoryAvailability(
          'company-1',
          'warehouse-1',
          items
        )
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: expect.stringContaining('Insufficient inventory'),
      })
    })

    it('should check all items before throwing error', async () => {
      mockInventoryService.getAvailableQuantity
        .mockResolvedValueOnce(100) // First item has enough
        .mockResolvedValueOnce(10) // Second item insufficient

      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            name: 'Test Product 2',
            sku: 'TEST-002',
          },
          error: null,
        }),
      })

      const items = [
        { product_id: 'product-1', quantity: 50 },
        { product_id: 'product-2', quantity: 30 },
      ]

      await expect(
        (salesOrderService as any).checkInventoryAvailability(
          'company-1',
          'warehouse-1',
          items
        )
      ).rejects.toThrow(ApiError)
    })
  })


  describe('reserveInventoryForOrder', () => {
    it('should reserve inventory for all items', async () => {
      mockInventoryService.reserveInventory.mockResolvedValue(undefined)

      const items = [
        { product_id: 'product-1', quantity: 50 },
        { product_id: 'product-2', quantity: 30 },
      ]

      await (salesOrderService as any).reserveInventoryForOrder(
        'company-1',
        'warehouse-1',
        items
      )

      expect(mockInventoryService.reserveInventory).toHaveBeenCalledTimes(2)
      expect(mockInventoryService.reserveInventory).toHaveBeenCalledWith(
        'company-1',
        'product-1',
        'warehouse-1',
        50
      )
      expect(mockInventoryService.reserveInventory).toHaveBeenCalledWith(
        'company-1',
        'product-2',
        'warehouse-1',
        30
      )
    })

    it('should throw error if reservation fails', async () => {
      mockInventoryService.reserveInventory.mockRejectedValue(
        new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to reserve inventory')
      )

      const items = [{ product_id: 'product-1', quantity: 50 }]

      await expect(
        (salesOrderService as any).reserveInventoryForOrder(
          'company-1',
          'warehouse-1',
          items
        )
      ).rejects.toThrow(ApiError)
    })
  })

  describe('releaseInventoryReservation', () => {
    it('should release inventory for all items', async () => {
      mockInventoryService.releaseReservedInventory.mockResolvedValue(undefined)

      const items = [
        { product_id: 'product-1', quantity: 50 },
        { product_id: 'product-2', quantity: 30 },
      ]

      await (salesOrderService as any).releaseInventoryReservation(
        'company-1',
        'warehouse-1',
        items
      )

      expect(mockInventoryService.releaseReservedInventory).toHaveBeenCalledTimes(2)
      expect(mockInventoryService.releaseReservedInventory).toHaveBeenCalledWith(
        'company-1',
        'product-1',
        'warehouse-1',
        50
      )
      expect(mockInventoryService.releaseReservedInventory).toHaveBeenCalledWith(
        'company-1',
        'product-2',
        'warehouse-1',
        30
      )
    })

    it('should not throw error if release fails (cleanup operation)', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation()
      
      mockInventoryService.releaseReservedInventory.mockRejectedValue(
        new Error('Failed to release')
      )

      const items = [{ product_id: 'product-1', quantity: 50 }]

      await expect(
        (salesOrderService as any).releaseInventoryReservation(
          'company-1',
          'warehouse-1',
          items
        )
      ).resolves.not.toThrow()

      expect(consoleErrorSpy).toHaveBeenCalled()
      consoleErrorSpy.mockRestore()
    })
  })


  describe('createSalesOrder', () => {
    it('should create sales order successfully', async () => {
      const orderData = {
        customer_id: 'customer-1',
        warehouse_id: 'warehouse-1',
        order_date: '2024-01-15',
        shipping_address: {
          street: '123 Main St',
          city: 'Mumbai',
          state: 'Maharashtra',
          postal_code: '400001',
          country: 'India',
        },
        items: [
          {
            product_id: 'product-1',
            quantity: 10,
            unit_price: 100,
            tax_rate: 18,
          },
        ],
      }

      // Mock customer credit check
      const mockCustomerQuery = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { credit_limit: null, status: 'active' },
          error: null,
        }),
      }

      // Mock inventory check
      mockInventoryService.getAvailableQuantity.mockResolvedValue(100)

      // Mock SO number generation
      const mockSOQuery = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: null,
          error: { code: 'PGRST116' },
        }),
      }

      // Mock sales order insert
      const mockOrderInsert = {
        insert: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: 'order-1',
            so_number: 'SO-20240115-0001',
            company_id: 'company-1',
            customer_id: 'customer-1',
            warehouse_id: 'warehouse-1',
            status: 'draft',
            subtotal: 1000,
            discount_amount: 0,
            tax_amount: 180,
            total_amount: 1180,
          },
          error: null,
        }),
      }

      // Mock order items insert
      const mockItemsInsert = {
        insert: jest.fn().mockReturnThis(),
        select: jest.fn().mockResolvedValue({
          data: [
            {
              id: 'item-1',
              sales_order_id: 'order-1',
              product_id: 'product-1',
              quantity: 10,
              unit_price: 100,
              tax_rate: 18,
              total_amount: 1180,
            },
          ],
          error: null,
        }),
      }

      mockSupabase.from
        .mockReturnValueOnce(mockCustomerQuery)
        .mockReturnValueOnce(mockSOQuery)
        .mockReturnValueOnce(mockOrderInsert)
        .mockReturnValueOnce(mockItemsInsert)

      const result = await salesOrderService.createSalesOrder(
        'company-1',
        orderData,
        'user-1'
      )

      expect(result).toBeDefined()
      expect(result.so_number).toBe('SO-20240115-0001')
      expect(result.status).toBe('draft')
      expect(result.total_amount).toBe(1180)
      expect(result.items).toHaveLength(1)
    })


    it('should throw error when no items provided', async () => {
      const orderData = {
        customer_id: 'customer-1',
        warehouse_id: 'warehouse-1',
        order_date: '2024-01-15',
        shipping_address: {
          street: '123 Main St',
          city: 'Mumbai',
          state: 'Maharashtra',
          postal_code: '400001',
          country: 'India',
        },
        items: [],
      }

      await expect(
        salesOrderService.createSalesOrder('company-1', orderData, 'user-1')
      ).rejects.toThrow(ApiError)

      await expect(
        salesOrderService.createSalesOrder('company-1', orderData, 'user-1')
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Sales order must have at least one item',
      })
    })

    it('should rollback order creation if items insert fails', async () => {
      const orderData = {
        customer_id: 'customer-1',
        warehouse_id: 'warehouse-1',
        order_date: '2024-01-15',
        shipping_address: {
          street: '123 Main St',
          city: 'Mumbai',
          state: 'Maharashtra',
          postal_code: '400001',
          country: 'India',
        },
        items: [
          {
            product_id: 'product-1',
            quantity: 10,
            unit_price: 100,
            tax_rate: 18,
          },
        ],
      }

      // Mock successful order creation
      const mockCustomerQuery = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { credit_limit: null, status: 'active' },
          error: null,
        }),
      }

      mockInventoryService.getAvailableQuantity.mockResolvedValue(100)

      const mockSOQuery = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: null,
          error: { code: 'PGRST116' },
        }),
      }

      const mockOrderInsert = {
        insert: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { id: 'order-1', so_number: 'SO-20240115-0001' },
          error: null,
        }),
      }

      // Mock failed items insert
      const mockItemsInsert = {
        insert: jest.fn().mockReturnThis(),
        select: jest.fn().mockResolvedValue({
          data: null,
          error: { message: 'Insert failed' },
        }),
      }

      // Mock order deletion (rollback)
      const mockOrderDelete = {
        delete: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({
          data: null,
          error: null,
        }),
      }

      mockSupabase.from
        .mockReturnValueOnce(mockCustomerQuery)
        .mockReturnValueOnce(mockSOQuery)
        .mockReturnValueOnce(mockOrderInsert)
        .mockReturnValueOnce(mockItemsInsert)
        .mockReturnValueOnce(mockOrderDelete)

      await expect(
        salesOrderService.createSalesOrder('company-1', orderData, 'user-1')
      ).rejects.toThrow(ApiError)
    })
  })


  describe('confirmSalesOrder', () => {
    it('should confirm order and reserve inventory', async () => {
      // Mock get sales order
      const mockGetOrder = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: 'order-1',
            status: 'draft',
            warehouse_id: 'warehouse-1',
          },
          error: null,
        }),
      }

      const mockGetItems = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({
          data: [
            {
              product_id: 'product-1',
              quantity: 10,
            },
          ],
          error: null,
        }),
      }

      // Mock inventory check and reservation
      mockInventoryService.getAvailableQuantity.mockResolvedValue(100)
      mockInventoryService.reserveInventory.mockResolvedValue(undefined)

      // Mock order update
      const mockOrderUpdate = {
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: 'order-1',
            status: 'confirmed',
          },
          error: null,
        }),
      }

      mockSupabase.from
        .mockReturnValueOnce(mockGetOrder)
        .mockReturnValueOnce(mockGetItems)
        .mockReturnValueOnce(mockOrderUpdate)

      const result = await salesOrderService.confirmSalesOrder(
        'company-1',
        'order-1',
        'user-1'
      )

      expect(result.status).toBe('confirmed')
      expect(mockInventoryService.reserveInventory).toHaveBeenCalled()
    })

    it('should throw error when order is not in draft status', async () => {
      const mockGetOrder = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: 'order-1',
            status: 'confirmed',
            warehouse_id: 'warehouse-1',
          },
          error: null,
        }),
      }

      const mockGetItems = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({
          data: [],
          error: null,
        }),
      }

      mockSupabase.from
        .mockReturnValueOnce(mockGetOrder)
        .mockReturnValueOnce(mockGetItems)

      await expect(
        salesOrderService.confirmSalesOrder('company-1', 'order-1', 'user-1')
      ).rejects.toThrow(ApiError)

      await expect(
        salesOrderService.confirmSalesOrder('company-1', 'order-1', 'user-1')
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Only draft orders can be confirmed',
      })
    })
  })


  describe('cancelSalesOrder', () => {
    it('should cancel order and release inventory', async () => {
      // Mock get sales order
      const mockGetOrder = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: 'order-1',
            status: 'confirmed',
            warehouse_id: 'warehouse-1',
          },
          error: null,
        }),
      }

      const mockGetItems = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({
          data: [
            {
              product_id: 'product-1',
              quantity: 10,
            },
          ],
          error: null,
        }),
      }

      // Mock inventory release
      mockInventoryService.releaseReservedInventory.mockResolvedValue(undefined)

      // Mock order update
      const mockOrderUpdate = {
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: 'order-1',
            status: 'cancelled',
          },
          error: null,
        }),
      }

      mockSupabase.from
        .mockReturnValueOnce(mockGetOrder)
        .mockReturnValueOnce(mockGetItems)
        .mockReturnValueOnce(mockOrderUpdate)

      const result = await salesOrderService.cancelSalesOrder(
        'company-1',
        'order-1',
        'user-1'
      )

      expect(result.status).toBe('cancelled')
      expect(mockInventoryService.releaseReservedInventory).toHaveBeenCalled()
    })

    it('should not release inventory for draft orders', async () => {
      const mockGetOrder = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: 'order-1',
            status: 'draft',
            warehouse_id: 'warehouse-1',
          },
          error: null,
        }),
      }

      const mockGetItems = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({
          data: [
            {
              product_id: 'product-1',
              quantity: 10,
            },
          ],
          error: null,
        }),
      }

      const mockOrderUpdate = {
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: 'order-1',
            status: 'cancelled',
          },
          error: null,
        }),
      }

      mockSupabase.from
        .mockReturnValueOnce(mockGetOrder)
        .mockReturnValueOnce(mockGetItems)
        .mockReturnValueOnce(mockOrderUpdate)

      await salesOrderService.cancelSalesOrder('company-1', 'order-1', 'user-1')

      expect(mockInventoryService.releaseReservedInventory).not.toHaveBeenCalled()
    })

    it('should throw error when trying to cancel shipped order', async () => {
      const mockGetOrder = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: 'order-1',
            status: 'shipped',
            warehouse_id: 'warehouse-1',
          },
          error: null,
        }),
      }

      const mockGetItems = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({
          data: [],
          error: null,
        }),
      }

      mockSupabase.from
        .mockReturnValueOnce(mockGetOrder)
        .mockReturnValueOnce(mockGetItems)

      await expect(
        salesOrderService.cancelSalesOrder('company-1', 'order-1', 'user-1')
      ).rejects.toThrow(ApiError)

      await expect(
        salesOrderService.cancelSalesOrder('company-1', 'order-1', 'user-1')
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Cannot cancel shipped or delivered orders',
      })
    })
  })

  describe('Integration: Pricing with Sales Order', () => {
    it('should apply discounts correctly in order totals', () => {
      const items = [
        {
          quantity: 100,
          unit_price: 50,
          discount_percentage: 15,
          tax_rate: 18,
        },
      ]

      const result = (salesOrderService as any).calculateOrderTotals(items)

      // Subtotal: 5000
      // Discount: 750 (15%)
      // Taxable: 4250
      // Tax: 765 (18%)
      // Total: 5015
      expect(result.subtotal).toBe(5000)
      expect(result.discount_amount).toBe(750)
      expect(result.tax_amount).toBe(765)
      expect(result.total_amount).toBe(5015)
    })
  })
})
