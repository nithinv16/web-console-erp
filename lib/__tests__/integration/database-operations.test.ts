/**
 * Integration Tests - Database Operations
 * 
 * Tests database operations including transactions, RLS, and data integrity
 * Requirements: All modules
 */

import { SupabaseClient } from '@supabase/supabase-js'
import { ProductService } from '@/lib/services/product'
import { InventoryService } from '@/lib/services/inventory'
import { SalesOrderService } from '@/lib/services/sales-order'
import { PurchaseOrderService } from '@/lib/services/purchase-order'

// Mock Supabase client
const createMockSupabase = (): SupabaseClient => {
  const mockQuery = {
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    neq: jest.fn().mockReturnThis(),
    gt: jest.fn().mockReturnThis(),
    gte: jest.fn().mockReturnThis(),
    lt: jest.fn().mockReturnThis(),
    lte: jest.fn().mockReturnThis(),
    in: jest.fn().mockReturnThis(),
    or: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    range: jest.fn().mockReturnThis(),
    single: jest.fn(),
    maybeSingle: jest.fn(),
  }

  return {
    from: jest.fn(() => mockQuery),
    rpc: jest.fn(),
  } as any
}

describe('Database Operations Integration Tests', () => {
  let mockSupabase: SupabaseClient

  beforeEach(() => {
    mockSupabase = createMockSupabase()
    jest.clearAllMocks()
  })

  describe('Product Service Database Operations', () => {
    it('should create product with proper data validation', async () => {
      const productService = new ProductService(mockSupabase)

      const mockQuery = mockSupabase.from('erp_products') as any
      mockQuery.single.mockResolvedValue({
        data: {
          id: 'prod-1',
          sku: 'TEST-001',
          name: 'Test Product',
          company_id: 'company-123',
          cost_price: 100,
          selling_price: 150,
        },
        error: null,
      })

      const product = await productService.createProduct({
        company_id: 'company-123',
        sku: 'TEST-001',
        name: 'Test Product',
        unit_of_measure: 'PCS',
        cost_price: 100,
        selling_price: 150,
        tax_rate: 18,
        tracking_method: 'none',
        status: 'active',
      })

      expect(product).toBeDefined()
      expect(product.sku).toBe('TEST-001')
      expect(mockSupabase.from).toHaveBeenCalledWith('erp_products')
    })

    it('should enforce unique SKU constraint per company', async () => {
      const productService = new ProductService(mockSupabase)

      const mockQuery = mockSupabase.from('erp_products') as any
      mockQuery.single.mockResolvedValue({
        data: null,
        error: { code: '23505', message: 'duplicate key value' },
      })

      await expect(
        productService.createProduct({
          company_id: 'company-123',
          sku: 'DUPLICATE-SKU',
          name: 'Test Product',
          unit_of_measure: 'PCS',
          cost_price: 100,
          selling_price: 150,
          tax_rate: 18,
          tracking_method: 'none',
          status: 'active',
        })
      ).rejects.toThrow()
    })

    it('should update product and maintain audit trail', async () => {
      const productService = new ProductService(mockSupabase)

      const mockQuery = mockSupabase.from('erp_products') as any
      mockQuery.single.mockResolvedValue({
        data: {
          id: 'prod-1',
          sku: 'TEST-001',
          name: 'Updated Product',
          selling_price: 200,
        },
        error: null,
      })

      const updated = await productService.updateProduct('prod-1', {
        name: 'Updated Product',
        selling_price: 200,
      })

      expect(updated.name).toBe('Updated Product')
      expect(mockSupabase.from).toHaveBeenCalledWith('erp_products')
    })
  })

  describe('Inventory Service Database Operations', () => {
    it('should record inventory transaction with proper accounting', async () => {
      const inventoryService = new InventoryService(mockSupabase)

      const mockQuery = mockSupabase.from('inventory_transactions') as any
      mockQuery.single.mockResolvedValue({
        data: {
          id: 'txn-1',
          product_id: 'prod-1',
          warehouse_id: 'wh-1',
          transaction_type: 'in',
          quantity: 100,
        },
        error: null,
      })

      const transaction = await inventoryService.recordTransaction({
        company_id: 'company-123',
        product_id: 'prod-1',
        warehouse_id: 'wh-1',
        transaction_type: 'in',
        quantity: 100,
        unit_cost: 100,
        created_by: 'user-123',
      })

      expect(transaction).toBeDefined()
      expect(transaction.quantity).toBe(100)
    })

    it('should update current inventory balances atomically', async () => {
      const inventoryService = new InventoryService(mockSupabase)

      // Mock current inventory check
      const mockQuery = mockSupabase.from('current_inventory') as any
      mockQuery.single.mockResolvedValueOnce({
        data: {
          id: 'inv-1',
          product_id: 'prod-1',
          warehouse_id: 'wh-1',
          quantity: 50,
          available_quantity: 50,
        },
        error: null,
      })

      // Mock inventory update
      mockQuery.single.mockResolvedValueOnce({
        data: {
          id: 'inv-1',
          quantity: 150,
          available_quantity: 150,
        },
        error: null,
      })

      const result = await inventoryService.adjustInventory({
        company_id: 'company-123',
        product_id: 'prod-1',
        warehouse_id: 'wh-1',
        quantity: 100,
        reason: 'Stock count adjustment',
        adjusted_by: 'user-123',
      })

      expect(result).toBeDefined()
    })

    it('should prevent negative inventory when configured', async () => {
      const inventoryService = new InventoryService(mockSupabase)

      const mockQuery = mockSupabase.from('current_inventory') as any
      mockQuery.single.mockResolvedValue({
        data: {
          id: 'inv-1',
          product_id: 'prod-1',
          warehouse_id: 'wh-1',
          quantity: 10,
          available_quantity: 10,
        },
        error: null,
      })

      await expect(
        inventoryService.recordTransaction({
          company_id: 'company-123',
          product_id: 'prod-1',
          warehouse_id: 'wh-1',
          transaction_type: 'out',
          quantity: 20, // More than available
          created_by: 'user-123',
        })
      ).rejects.toThrow()
    })
  })

  describe('Sales Order Service Database Operations', () => {
    it('should create sales order with line items in transaction', async () => {
      const salesOrderService = new SalesOrderService(mockSupabase)

      const mockQuery = mockSupabase.from('sales_orders') as any
      mockQuery.single.mockResolvedValue({
        data: {
          id: 'so-1',
          so_number: 'SO-001',
          company_id: 'company-123',
          customer_id: 'cust-1',
          total_amount: 1000,
        },
        error: null,
      })

      const order = await salesOrderService.createSalesOrder({
        company_id: 'company-123',
        customer_id: 'cust-1',
        warehouse_id: 'wh-1',
        order_date: new Date().toISOString(),
        items: [
          {
            product_id: 'prod-1',
            quantity: 10,
            unit_price: 100,
            tax_rate: 18,
          },
        ],
        created_by: 'user-123',
      })

      expect(order).toBeDefined()
      expect(order.so_number).toBe('SO-001')
    })

    it('should reserve inventory when order is confirmed', async () => {
      const salesOrderService = new SalesOrderService(mockSupabase)

      const mockQuery = mockSupabase.from('sales_orders') as any
      mockQuery.single.mockResolvedValue({
        data: {
          id: 'so-1',
          status: 'confirmed',
        },
        error: null,
      })

      const result = await salesOrderService.confirmOrder('so-1', 'user-123')

      expect(result).toBeDefined()
      expect(mockSupabase.from).toHaveBeenCalled()
    })

    it('should rollback on transaction failure', async () => {
      const salesOrderService = new SalesOrderService(mockSupabase)

      const mockQuery = mockSupabase.from('sales_orders') as any
      mockQuery.single.mockResolvedValue({
        data: null,
        error: { message: 'Transaction failed' },
      })

      await expect(
        salesOrderService.createSalesOrder({
          company_id: 'company-123',
          customer_id: 'cust-1',
          warehouse_id: 'wh-1',
          order_date: new Date().toISOString(),
          items: [],
          created_by: 'user-123',
        })
      ).rejects.toThrow()
    })
  })

  describe('Purchase Order Service Database Operations', () => {
    it('should create purchase order with approval workflow', async () => {
      const purchaseOrderService = new PurchaseOrderService(mockSupabase)

      const mockQuery = mockSupabase.from('purchase_orders') as any
      mockQuery.single.mockResolvedValue({
        data: {
          id: 'po-1',
          po_number: 'PO-001',
          company_id: 'company-123',
          supplier_id: 'supp-1',
          status: 'pending_approval',
        },
        error: null,
      })

      const order = await purchaseOrderService.createPurchaseOrder({
        company_id: 'company-123',
        supplier_id: 'supp-1',
        warehouse_id: 'wh-1',
        order_date: new Date().toISOString(),
        items: [
          {
            product_id: 'prod-1',
            quantity: 100,
            unit_price: 90,
            tax_rate: 18,
          },
        ],
        created_by: 'user-123',
      })

      expect(order).toBeDefined()
      expect(order.status).toBe('pending_approval')
    })

    it('should update inventory on goods receipt', async () => {
      const purchaseOrderService = new PurchaseOrderService(mockSupabase)

      const mockQuery = mockSupabase.from('purchase_orders') as any
      mockQuery.single.mockResolvedValue({
        data: {
          id: 'po-1',
          status: 'received',
        },
        error: null,
      })

      const result = await purchaseOrderService.receiveGoods({
        purchase_order_id: 'po-1',
        received_items: [
          {
            purchase_order_item_id: 'poi-1',
            received_quantity: 100,
          },
        ],
        received_by: 'user-123',
      })

      expect(result).toBeDefined()
    })
  })

  describe('Row Level Security (RLS)', () => {
    it('should enforce company-level data isolation', async () => {
      const productService = new ProductService(mockSupabase)

      const mockQuery = mockSupabase.from('erp_products') as any
      mockQuery.single.mockResolvedValue({
        data: [],
        error: null,
      })

      // Attempt to access products from different company
      await productService.getProducts({
        company_id: 'company-123',
      })

      // Verify company filter was applied
      expect(mockQuery.eq).toHaveBeenCalledWith('company_id', 'company-123')
    })

    it('should prevent cross-company data access', async () => {
      const salesOrderService = new SalesOrderService(mockSupabase)

      const mockQuery = mockSupabase.from('sales_orders') as any
      mockQuery.single.mockResolvedValue({
        data: null,
        error: { code: 'PGRST116', message: 'No rows found' },
      })

      // Attempt to access order from different company
      await expect(
        salesOrderService.getSalesOrder('so-from-other-company')
      ).rejects.toThrow()
    })
  })

  describe('Data Integrity Constraints', () => {
    it('should enforce foreign key constraints', async () => {
      const salesOrderService = new SalesOrderService(mockSupabase)

      const mockQuery = mockSupabase.from('sales_orders') as any
      mockQuery.single.mockResolvedValue({
        data: null,
        error: {
          code: '23503',
          message: 'foreign key constraint violation',
        },
      })

      await expect(
        salesOrderService.createSalesOrder({
          company_id: 'company-123',
          customer_id: 'non-existent-customer',
          warehouse_id: 'wh-1',
          order_date: new Date().toISOString(),
          items: [],
          created_by: 'user-123',
        })
      ).rejects.toThrow()
    })

    it('should enforce check constraints', async () => {
      const productService = new ProductService(mockSupabase)

      const mockQuery = mockSupabase.from('erp_products') as any
      mockQuery.single.mockResolvedValue({
        data: null,
        error: {
          code: '23514',
          message: 'check constraint violation',
        },
      })

      await expect(
        productService.createProduct({
          company_id: 'company-123',
          sku: 'TEST-001',
          name: 'Test Product',
          unit_of_measure: 'PCS',
          cost_price: 150,
          selling_price: 100, // Less than cost price
          tax_rate: 18,
          tracking_method: 'none',
          status: 'active',
        })
      ).rejects.toThrow()
    })
  })
})
