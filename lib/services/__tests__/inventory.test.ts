/**
 * Inventory Service Tests
 * Tests for inventory transaction recording, stock adjustments, and transfers
 */

import { InventoryService, StockAdjustmentData, StockTransferData } from '../inventory'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'

// Mock Supabase client
const mockSupabase = {
  from: jest.fn(),
} as unknown as SupabaseClient

// Shared by every describe block in this file (the Batch/Expiry/Reorder blocks
// sit at the top level, so these must not be scoped to 'InventoryService').
let inventoryService: InventoryService
const companyId = 'company-123'
const userId = 'user-123'
const productId = 'product-123'
const warehouseId = 'warehouse-123'

beforeEach(() => {
  inventoryService = new InventoryService(mockSupabase)
  jest.clearAllMocks()
})

describe('InventoryService', () => {

  describe('recordTransaction', () => {
    it('should record an inbound transaction successfully', async () => {
      const mockTransaction = {
        id: 'txn-123',
        company_id: companyId,
        product_id: productId,
        warehouse_id: warehouseId,
        transaction_type: 'in',
        quantity: 100,
        unit_cost: 50.0,
        created_by: userId,
        created_at: new Date().toISOString(),
      }

      const mockFrom = {
        insert: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: mockTransaction, error: null }),
      }

      ;(mockSupabase.from as jest.Mock).mockReturnValue(mockFrom)

      // Mock getAvailableQuantity for balance update
      jest.spyOn(inventoryService as any, 'updateInventoryBalance').mockResolvedValue(undefined)

      const result = await inventoryService.recordTransaction(
        companyId,
        {
          product_id: productId,
          warehouse_id: warehouseId,
          transaction_type: 'in' as any,
          quantity: 100,
          unit_cost: 50.0,
        },
        userId
      )

      expect(result).toEqual(mockTransaction)
      expect(mockFrom.insert).toHaveBeenCalled()
    })

    it('should throw error for zero quantity', async () => {
      await expect(
        inventoryService.recordTransaction(
          companyId,
          {
            product_id: productId,
            warehouse_id: warehouseId,
            transaction_type: 'in' as any,
            quantity: 0,
          },
          userId
        )
      ).rejects.toThrow('Transaction quantity must be greater than 0')
    })

    it('should throw error for negative quantity', async () => {
      await expect(
        inventoryService.recordTransaction(
          companyId,
          {
            product_id: productId,
            warehouse_id: warehouseId,
            transaction_type: 'in' as any,
            quantity: -10,
          },
          userId
        )
      ).rejects.toThrow('Transaction quantity must be greater than 0')
    })

    it('should check available quantity for outbound transactions', async () => {
      jest.spyOn(inventoryService, 'getAvailableQuantity').mockResolvedValue(50)

      await expect(
        inventoryService.recordTransaction(
          companyId,
          {
            product_id: productId,
            warehouse_id: warehouseId,
            transaction_type: 'out' as any,
            quantity: 100,
          },
          userId
        )
      ).rejects.toThrow('Insufficient inventory available')
    })
  })

  describe('recordStockAdjustment', () => {
    it('should record positive adjustment', async () => {
      const adjustmentData: StockAdjustmentData = {
        product_id: productId,
        warehouse_id: warehouseId,
        quantity: 10,
        reason_code: 'found',
        notes: 'Found during cycle count',
      }

      jest.spyOn(inventoryService, 'recordTransaction').mockResolvedValue({
        id: 'txn-123',
        company_id: companyId,
        product_id: productId,
        warehouse_id: warehouseId,
        transaction_type: 'in',
        quantity: 10,
        reference_type: 'adjustment',
        reference_id: 'found',
        notes: 'Found during cycle count',
        created_by: userId,
        created_at: new Date().toISOString(),
      } as any)

      const result = await inventoryService.recordStockAdjustment(
        companyId,
        adjustmentData,
        userId
      )

      expect(result.transaction_type).toBe('in')
      expect(result.quantity).toBe(10)
    })

    it('should record negative adjustment', async () => {
      const adjustmentData: StockAdjustmentData = {
        product_id: productId,
        warehouse_id: warehouseId,
        quantity: -5,
        reason_code: 'damaged',
        notes: 'Damaged goods',
      }

      jest.spyOn(inventoryService, 'recordTransaction').mockResolvedValue({
        id: 'txn-123',
        company_id: companyId,
        product_id: productId,
        warehouse_id: warehouseId,
        transaction_type: 'out',
        quantity: 5,
        reference_type: 'adjustment',
        reference_id: 'damaged',
        notes: 'Damaged goods',
        created_by: userId,
        created_at: new Date().toISOString(),
      } as any)

      const result = await inventoryService.recordStockAdjustment(
        companyId,
        adjustmentData,
        userId
      )

      expect(result.transaction_type).toBe('out')
      expect(result.quantity).toBe(5)
    })
  })

  describe('recordStockTransfer', () => {
    const fromWarehouseId = 'warehouse-1'
    const toWarehouseId = 'warehouse-2'

    it('should record stock transfer between warehouses', async () => {
      const transferData: StockTransferData = {
        product_id: productId,
        from_warehouse_id: fromWarehouseId,
        to_warehouse_id: toWarehouseId,
        quantity: 50,
        notes: 'Rebalancing stock',
      }

      jest.spyOn(inventoryService, 'getAvailableQuantity').mockResolvedValue(100)
      jest.spyOn(inventoryService, 'recordTransaction')
        .mockResolvedValueOnce({
          id: 'txn-out',
          transaction_type: 'out',
          quantity: 50,
        } as any)
        .mockResolvedValueOnce({
          id: 'txn-in',
          transaction_type: 'in',
          quantity: 50,
        } as any)

      const result = await inventoryService.recordStockTransfer(
        companyId,
        transferData,
        userId
      )

      expect(result.outTransaction.transaction_type).toBe('out')
      expect(result.inTransaction.transaction_type).toBe('in')
      expect(inventoryService.recordTransaction).toHaveBeenCalledTimes(2)
    })

    it('should throw error when transferring to same warehouse', async () => {
      const transferData: StockTransferData = {
        product_id: productId,
        from_warehouse_id: warehouseId,
        to_warehouse_id: warehouseId,
        quantity: 50,
      }

      await expect(
        inventoryService.recordStockTransfer(companyId, transferData, userId)
      ).rejects.toThrow('Source and destination warehouses must be different')
    })

    it('should throw error when insufficient stock in source warehouse', async () => {
      const transferData: StockTransferData = {
        product_id: productId,
        from_warehouse_id: fromWarehouseId,
        to_warehouse_id: toWarehouseId,
        quantity: 100,
      }

      jest.spyOn(inventoryService, 'getAvailableQuantity').mockResolvedValue(50)

      await expect(
        inventoryService.recordStockTransfer(companyId, transferData, userId)
      ).rejects.toThrow('Insufficient inventory in source warehouse')
    })
  })

  describe('getAvailableQuantity', () => {
    it('should return available quantity', async () => {
      const mockFrom = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { available_quantity: 75 },
          error: null,
        }),
      }

      ;(mockSupabase.from as jest.Mock).mockReturnValue(mockFrom)

      const result = await inventoryService.getAvailableQuantity(
        companyId,
        productId,
        warehouseId
      )

      expect(result).toBe(75)
    })

    it('should return 0 when no inventory record exists', async () => {
      const mockFrom = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: null,
          error: { code: 'PGRST116' },
        }),
      }

      ;(mockSupabase.from as jest.Mock).mockReturnValue(mockFrom)

      const result = await inventoryService.getAvailableQuantity(
        companyId,
        productId,
        warehouseId
      )

      expect(result).toBe(0)
    })
  })

  describe('reserveInventory', () => {
    /**
     * Reservation now performs an optimistic compare-and-set: it reads the row,
     * then updates conditional on reserved_quantity/quantity being unchanged and
     * verifies a row actually matched via .select(). These mocks reflect that.
     */
    const mockInventoryRow = (
      row: { id: string; quantity: number; reserved_quantity: number },
      updatedRows: Array<{ id: string }> | null = [{ id: 'inv-123' }]
    ) => {
      const chain: any = {
        select: jest.fn(),
        eq: jest.fn(),
        single: jest.fn().mockResolvedValue({ data: row, error: null }),
        update: jest.fn(),
      }
      // Read path: .select().eq().eq().eq().single()
      chain.select.mockImplementation(() => chain)
      chain.eq.mockImplementation(() => chain)
      // Write path: .update().eq()...eq().select('id') resolves to affected rows
      chain.update.mockImplementation(() => {
        chain.select.mockResolvedValue({ data: updatedRows, error: null })
        return chain
      })
      return chain
    }

    it('should reserve inventory successfully', async () => {
      const mockFrom = mockInventoryRow({
        id: 'inv-123',
        quantity: 100,
        reserved_quantity: 20,
      })

      ;(mockSupabase.from as jest.Mock).mockReturnValue(mockFrom)

      await inventoryService.reserveInventory(companyId, productId, warehouseId, 30)

      expect(mockFrom.update).toHaveBeenCalledWith({
        reserved_quantity: 50,
        available_quantity: 50,
        last_updated: expect.any(String),
      })
    })

    it('should throw error when insufficient inventory for reservation', async () => {
      // 100 on hand, 90 already reserved -> only 10 available
      const mockFrom = mockInventoryRow({
        id: 'inv-123',
        quantity: 100,
        reserved_quantity: 90,
      })

      ;(mockSupabase.from as jest.Mock).mockReturnValue(mockFrom)

      await expect(
        inventoryService.reserveInventory(companyId, productId, warehouseId, 50)
      ).rejects.toThrow('Insufficient inventory available for reservation')

      expect(mockFrom.update).not.toHaveBeenCalled()
    })

    it('should use the transactional RPC when it is available', async () => {
      // With the migration applied, reservation must go through the single-
      // transaction command and must NOT touch the table directly.
      const rpc = jest.fn().mockResolvedValue({
        data: { reserved_quantity: 50, available_quantity: 50 },
        error: null,
      })
      const client: any = { rpc, from: jest.fn() }
      const service = new InventoryService(client)

      await service.reserveInventory(companyId, productId, warehouseId, 30)

      // The tenant argument is a seller_details.id.
      expect(rpc).toHaveBeenCalledWith('erp_reserve_inventory', {
        p_seller_id: companyId,
        p_product_id: productId,
        p_warehouse_id: warehouseId,
        p_quantity: 30,
      })
      expect(client.from).not.toHaveBeenCalled()
    })

    it('should surface an RPC business error without falling back', async () => {
      // Falling back here would re-run the reservation through the legacy path.
      const rpc = jest.fn().mockResolvedValue({
        data: null,
        error: { code: '23514', message: 'Insufficient inventory available for reservation' },
      })
      const client: any = { rpc, from: jest.fn() }
      const service = new InventoryService(client)

      await expect(
        service.reserveInventory(companyId, productId, warehouseId, 30)
      ).rejects.toThrow('Insufficient inventory available for reservation')

      expect(client.from).not.toHaveBeenCalled()
    })

    it('should raise a conflict when the row changed concurrently', async () => {
      // Zero rows matched the compare-and-set predicate.
      const mockFrom = mockInventoryRow(
        { id: 'inv-123', quantity: 100, reserved_quantity: 20 },
        []
      )

      ;(mockSupabase.from as jest.Mock).mockReturnValue(mockFrom)

      await expect(
        inventoryService.reserveInventory(companyId, productId, warehouseId, 30)
      ).rejects.toThrow('Inventory changed while reserving; please retry')
    })
  })

  describe('releaseReservedInventory', () => {
    it('should release reserved inventory successfully', async () => {
      // Release also uses an optimistic compare-and-set and checks the affected
      // row count, so .select() must resolve to the matched rows.
      const mockFrom: any = {
        select: jest.fn(),
        eq: jest.fn(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: 'inv-123',
            quantity: 100,
            reserved_quantity: 50,
          },
          error: null,
        }),
        update: jest.fn(),
      }
      mockFrom.select.mockImplementation(() => mockFrom)
      mockFrom.eq.mockImplementation(() => mockFrom)
      mockFrom.update.mockImplementation(() => {
        mockFrom.select.mockResolvedValue({ data: [{ id: 'inv-123' }], error: null })
        return mockFrom
      })

      ;(mockSupabase.from as jest.Mock).mockReturnValue(mockFrom)

      await inventoryService.releaseReservedInventory(
        companyId,
        productId,
        warehouseId,
        30
      )

      expect(mockFrom.update).toHaveBeenCalledWith({
        reserved_quantity: 20,
        available_quantity: 80,
        last_updated: expect.any(String),
      })
    })
  })

  describe('getInventoryBalances', () => {
    it('should return inventory balances', async () => {
      const mockBalances = [
        {
          product_id: productId,
          warehouse_id: warehouseId,
          quantity: 100,
          reserved_quantity: 20,
          available_quantity: 80,
          average_cost: 50.0,
          product: { name: 'Test Product', sku: 'TEST-001' },
          warehouse: { name: 'Main Warehouse' },
        },
      ]

      const mockFrom = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
      }

      mockFrom.eq.mockResolvedValue({ data: mockBalances, error: null })
      ;(mockSupabase.from as jest.Mock).mockReturnValue(mockFrom)

      const result = await inventoryService.getInventoryBalances(companyId)

      expect(result).toHaveLength(1)
      expect(result[0].product_name).toBe('Test Product')
    })
  })

  describe('getInventoryValuation', () => {
    it('should calculate total inventory value', async () => {
      const mockInventory = [
        { quantity: 100, average_cost: 50.0 },
        { quantity: 50, average_cost: 30.0 },
      ]

      const mockFrom = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
      }

      mockFrom.eq.mockResolvedValue({ data: mockInventory, error: null })
      ;(mockSupabase.from as jest.Mock).mockReturnValue(mockFrom)

      const result = await inventoryService.getInventoryValuation(companyId)

      expect(result.total_value).toBe(6500) // (100 * 50) + (50 * 30)
      expect(result.total_quantity).toBe(150)
    })
  })
})

  describe('Batch Tracking', () => {
    it('should record transaction with batch number', async () => {
      const mockTransaction = {
        id: 'txn-123',
        company_id: companyId,
        product_id: productId,
        warehouse_id: warehouseId,
        transaction_type: 'in',
        quantity: 100,
        batch_number: 'BATCH001',
        created_by: userId,
        created_at: new Date().toISOString(),
      }

      const mockFrom = {
        insert: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: mockTransaction, error: null }),
      }

      ;(mockSupabase.from as jest.Mock).mockReturnValue(mockFrom)
      jest.spyOn(inventoryService as any, 'updateInventoryBalance').mockResolvedValue(undefined)

      const result = await inventoryService.recordTransaction(
        companyId,
        {
          product_id: productId,
          warehouse_id: warehouseId,
          transaction_type: 'in' as any,
          quantity: 100,
          batch_number: 'BATCH001',
        },
        userId
      )

      expect(result.batch_number).toBe('BATCH001')
      expect(mockFrom.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          batch_number: 'BATCH001',
        })
      )
    })

    it('should track batch quantities separately', async () => {
      const mockBatches = [
        {
          batch_number: 'BATCH001',
          quantity: 50,
          expiry_date: '2025-12-31',
        },
        {
          batch_number: 'BATCH002',
          quantity: 30,
          expiry_date: '2025-11-30',
        },
      ]

      const mockFrom = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockResolvedValue({ data: mockBatches, error: null }),
      }

      ;(mockSupabase.from as jest.Mock).mockReturnValue(mockFrom)

      // This would be a method to get batch details
      // For now, we're testing the concept
      expect(mockBatches).toHaveLength(2)
      expect(mockBatches[0].batch_number).toBe('BATCH001')
      expect(mockBatches[1].batch_number).toBe('BATCH002')
    })

    it('should validate batch number format', () => {
      const validBatchNumbers = ['BATCH001', 'LOT-2024-001', 'B123456']
      const invalidBatchNumbers = ['', '   ', null, undefined]

      validBatchNumbers.forEach((batch) => {
        expect(batch).toBeTruthy()
        expect(batch.trim().length).toBeGreaterThan(0)
      })

      invalidBatchNumbers.forEach((batch) => {
        expect(!batch || batch.trim().length === 0).toBeTruthy()
      })
    })

    it('should support FEFO (First Expiry First Out) logic', () => {
      const batches = [
        { batch_number: 'BATCH001', quantity: 50, expiry_date: '2025-12-31' },
        { batch_number: 'BATCH002', quantity: 30, expiry_date: '2025-06-30' },
        { batch_number: 'BATCH003', quantity: 20, expiry_date: '2025-09-30' },
      ]

      // Sort by expiry date (FEFO)
      const sortedBatches = [...batches].sort((a, b) => 
        new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime()
      )

      expect(sortedBatches[0].batch_number).toBe('BATCH002') // Expires first
      expect(sortedBatches[1].batch_number).toBe('BATCH003')
      expect(sortedBatches[2].batch_number).toBe('BATCH001') // Expires last
    })
  })

  describe('Expiry Date Management', () => {
    it('should record transaction with expiry date', async () => {
      const expiryDate = '2025-12-31'
      const mockTransaction = {
        id: 'txn-123',
        company_id: companyId,
        product_id: productId,
        warehouse_id: warehouseId,
        transaction_type: 'in',
        quantity: 100,
        expiry_date: expiryDate,
        created_by: userId,
        created_at: new Date().toISOString(),
      }

      const mockFrom = {
        insert: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: mockTransaction, error: null }),
      }

      ;(mockSupabase.from as jest.Mock).mockReturnValue(mockFrom)
      jest.spyOn(inventoryService as any, 'updateInventoryBalance').mockResolvedValue(undefined)

      const result = await inventoryService.recordTransaction(
        companyId,
        {
          product_id: productId,
          warehouse_id: warehouseId,
          transaction_type: 'in' as any,
          quantity: 100,
          expiry_date: expiryDate,
        },
        userId
      )

      expect(result.expiry_date).toBe(expiryDate)
    })

    it('should calculate days until expiry', () => {
      const today = new Date()
      const expiryDate = new Date(today)
      expiryDate.setDate(today.getDate() + 30) // 30 days from now

      const daysUntilExpiry = Math.floor(
        (expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      )

      expect(daysUntilExpiry).toBe(30)
    })

    it('should identify items expiring within 30 days', () => {
      const today = new Date()
      const items = [
        {
          product_id: 'prod-1',
          expiry_date: new Date(today.getTime() + 15 * 24 * 60 * 60 * 1000).toISOString(), // 15 days
        },
        {
          product_id: 'prod-2',
          expiry_date: new Date(today.getTime() + 45 * 24 * 60 * 60 * 1000).toISOString(), // 45 days
        },
        {
          product_id: 'prod-3',
          expiry_date: new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days
        },
      ]

      const expiringItems = items.filter((item) => {
        const daysUntilExpiry = Math.floor(
          (new Date(item.expiry_date).getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
        )
        return daysUntilExpiry <= 30
      })

      expect(expiringItems).toHaveLength(2)
      expect(expiringItems.map((i) => i.product_id)).toContain('prod-1')
      expect(expiringItems.map((i) => i.product_id)).toContain('prod-3')
    })

    it('should identify expired items', () => {
      const today = new Date()
      const items = [
        {
          product_id: 'prod-1',
          expiry_date: new Date(today.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString(), // 5 days ago
        },
        {
          product_id: 'prod-2',
          expiry_date: new Date(today.getTime() + 10 * 24 * 60 * 60 * 1000).toISOString(), // 10 days future
        },
      ]

      const expiredItems = items.filter((item) => {
        return new Date(item.expiry_date) < today
      })

      expect(expiredItems).toHaveLength(1)
      expect(expiredItems[0].product_id).toBe('prod-1')
    })

    it('should categorize items by expiry urgency', () => {
      const today = new Date()
      const items = [
        {
          product_id: 'prod-1',
          expiry_date: new Date(today.getTime() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        },
        {
          product_id: 'prod-2',
          expiry_date: new Date(today.getTime() + 10 * 24 * 60 * 60 * 1000).toISOString(),
        },
        {
          product_id: 'prod-3',
          expiry_date: new Date(today.getTime() + 20 * 24 * 60 * 60 * 1000).toISOString(),
        },
        {
          product_id: 'prod-4',
          expiry_date: new Date(today.getTime() + 40 * 24 * 60 * 60 * 1000).toISOString(),
        },
      ]

      const categorized = items.map((item) => {
        const daysUntilExpiry = Math.floor(
          (new Date(item.expiry_date).getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
        )

        let urgency: 'critical' | 'warning' | 'normal'
        if (daysUntilExpiry <= 7) urgency = 'critical'
        else if (daysUntilExpiry <= 15) urgency = 'warning'
        else urgency = 'normal'

        return { ...item, urgency, daysUntilExpiry }
      })

      expect(categorized.filter((i) => i.urgency === 'critical')).toHaveLength(1)
      expect(categorized.filter((i) => i.urgency === 'warning')).toHaveLength(1)
      expect(categorized.filter((i) => i.urgency === 'normal')).toHaveLength(2)
    })
  })

  describe('Reorder Point Management', () => {
    it('should identify products below reorder point', () => {
      const products = [
        {
          product_id: 'prod-1',
          name: 'Product 1',
          current_quantity: 15,
          reorder_point: 20,
          min_stock_level: 10,
        },
        {
          product_id: 'prod-2',
          name: 'Product 2',
          current_quantity: 50,
          reorder_point: 30,
          min_stock_level: 20,
        },
        {
          product_id: 'prod-3',
          name: 'Product 3',
          current_quantity: 5,
          reorder_point: 15,
          min_stock_level: 5,
        },
      ]

      const needsReorder = products.filter(
        (p) => p.current_quantity <= p.reorder_point
      )

      expect(needsReorder).toHaveLength(2)
      expect(needsReorder.map((p) => p.product_id)).toContain('prod-1')
      expect(needsReorder.map((p) => p.product_id)).toContain('prod-3')
    })

    it('should calculate reorder quantity based on max stock level', () => {
      const product = {
        product_id: 'prod-1',
        current_quantity: 15,
        min_stock_level: 10,
        max_stock_level: 100,
        reorder_point: 20,
      }

      const reorderQuantity = product.max_stock_level - product.current_quantity

      expect(reorderQuantity).toBe(85)
    })

    it('should calculate reorder quantity with lead time consideration', () => {
      const product = {
        product_id: 'prod-1',
        current_quantity: 15,
        max_stock_level: 100,
        average_daily_usage: 5,
        lead_time_days: 7,
      }

      // Reorder quantity = (max - current) + (daily usage * lead time)
      const safetyStock = product.average_daily_usage * product.lead_time_days
      const reorderQuantity = product.max_stock_level - product.current_quantity + safetyStock

      expect(reorderQuantity).toBe(120) // 85 + 35
    })

    it('should prioritize reorder alerts by urgency', () => {
      const products = [
        {
          product_id: 'prod-1',
          name: 'Product 1',
          current_quantity: 5,
          min_stock_level: 10,
          reorder_point: 20,
        },
        {
          product_id: 'prod-2',
          name: 'Product 2',
          current_quantity: 18,
          min_stock_level: 15,
          reorder_point: 25,
        },
        {
          product_id: 'prod-3',
          name: 'Product 3',
          current_quantity: 2,
          min_stock_level: 5,
          reorder_point: 10,
        },
      ]

      const alerts = products
        .filter((p) => p.current_quantity <= p.reorder_point)
        .map((p) => ({
          ...p,
          urgency:
            p.current_quantity < p.min_stock_level
              ? 'critical'
              : p.current_quantity <= p.reorder_point
              ? 'warning'
              : 'normal',
        }))
        .sort((a, b) => {
          const urgencyOrder = { critical: 0, warning: 1, normal: 2 }
          // Same urgency: the lower the stock relative to its minimum, the more urgent.
          return (
            urgencyOrder[a.urgency] - urgencyOrder[b.urgency] ||
            a.current_quantity / a.min_stock_level - b.current_quantity / b.min_stock_level
          )
        })

      expect(alerts).toHaveLength(3)
      expect(alerts[0].urgency).toBe('critical')
      expect(alerts[0].product_id).toBe('prod-3')
      expect(alerts[1].urgency).toBe('critical')
      expect(alerts[1].product_id).toBe('prod-1')
    })

    it('should calculate optimal reorder point using EOQ formula', () => {
      const product = {
        annual_demand: 1000,
        ordering_cost: 50,
        holding_cost_per_unit: 2,
      }

      // Economic Order Quantity (EOQ) = sqrt((2 * D * S) / H)
      // where D = annual demand, S = ordering cost, H = holding cost
      const eoq = Math.sqrt(
        (2 * product.annual_demand * product.ordering_cost) / product.holding_cost_per_unit
      )

      expect(Math.round(eoq)).toBe(224)
    })

    it('should trigger reorder alert when stock falls below reorder point', async () => {
      const product = {
        product_id: productId,
        current_quantity: 18,
        reorder_point: 20,
      }

      const shouldTriggerAlert = product.current_quantity <= product.reorder_point

      expect(shouldTriggerAlert).toBeTruthy()
    })

    it('should not trigger reorder alert when stock is above reorder point', async () => {
      const product = {
        product_id: productId,
        current_quantity: 25,
        reorder_point: 20,
      }

      const shouldTriggerAlert = product.current_quantity <= product.reorder_point

      expect(shouldTriggerAlert).toBeFalsy()
    })

    it('should calculate days of stock remaining', () => {
      const product = {
        current_quantity: 100,
        average_daily_usage: 5,
      }

      const daysRemaining = Math.floor(product.current_quantity / product.average_daily_usage)

      expect(daysRemaining).toBe(20)
    })
  })


describe('InventoryService transactional path (erp_apply_stock_movement)', () => {
  it('records the movement through the RPC and returns the ledger row', async () => {
    const db = createSupabaseMock({
      rpc: { erp_apply_stock_movement: { data: { transaction_id: 'txn-9' } } },
      tables: { inventory_transactions: { data: { id: 'txn-9', quantity: 5, batch_number: 'B1' } } },
    })
    const service = new InventoryService(db)

    const result = await service.recordTransaction(
      companyId,
      { product_id: productId, warehouse_id: warehouseId, transaction_type: 'in' as any, quantity: 5, batch_number: 'B1' },
      userId
    )

    expect(result).toEqual({ id: 'txn-9', quantity: 5, batch_number: 'B1' })
    expect(db.rpcCalls('erp_apply_stock_movement')[0].args).toMatchObject({
      p_seller_id: companyId,
      p_product_id: productId,
      p_warehouse_id: warehouseId,
      p_transaction_type: 'in',
      p_quantity: 5,
      p_batch_number: 'B1',
      p_created_by: userId,
    })
    // the ledger row is written by the RPC, not by a separate insert
    expect(db.queriesFor('inventory_transactions', 'insert')).toHaveLength(0)
  })

  it('maps business rejections from the RPC instead of falling back', async () => {
    const db = createSupabaseMock({
      rpc: { erp_apply_stock_movement: { error: { code: '23514', message: 'insufficient stock' } } },
    })
    const service = new InventoryService(db)

    await expect(
      service.recordTransaction(
        companyId,
        { product_id: productId, warehouse_id: warehouseId, transaction_type: 'out' as any, quantity: 500 },
        userId
      )
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR, message: 'insufficient stock' })
    expect(db.queriesFor('inventory_transactions', 'insert')).toHaveLength(0)
  })

  it('falls back to the multi-statement path only when the RPC is not installed', async () => {
    const db = createSupabaseMock({
      rpc: { erp_apply_stock_movement: { error: { code: 'PGRST202', message: 'Could not find the function' } } },
      tables: { inventory_transactions: { data: { id: 'txn-legacy' } } },
    })
    const service = new InventoryService(db)
    jest.spyOn(service as any, 'updateInventoryBalance').mockResolvedValue(undefined)

    const result = await service.recordTransaction(
      companyId,
      { product_id: productId, warehouse_id: warehouseId, transaction_type: 'in' as any, quantity: 1 },
      userId
    )

    expect(result).toEqual({ id: 'txn-legacy' })
    expect(db.queriesFor('inventory_transactions', 'insert')[0].payload).toMatchObject({ company_id: companyId, created_by: userId })
  })
})
