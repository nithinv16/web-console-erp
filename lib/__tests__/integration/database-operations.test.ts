/**
 * Database operation tests for the product, inventory, sales-order and purchase-order
 * services: what they write, how they scope queries, how they use the transactional
 * RPCs, and how they surface constraint violations.
 *
 * They run against the chainable Supabase mock (lib/__tests__/helpers/supabase-mock), so
 * they check the queries the services issue, not Postgres itself. Row Level Security,
 * constraints and the erp_* commands are exercised for real by the PGlite suite in
 * scripts/db-tests (see /tmp/fill-contract.md for how to run it).
 * Requirements: All modules
 */

import { ProductService } from '@/lib/services/product'
import { InventoryService } from '@/lib/services/inventory'
import { SalesOrderService } from '@/lib/services/sales-order'
import { PurchaseOrderService } from '@/lib/services/purchase-order'
import { ErrorCode } from '@/lib/utils/errors'
import { createSupabaseMock, filterValue, type SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'

// PurchaseOrderService creates its client at import time via lib/api/client.
jest.mock('@/lib/api/client', () => {
  const { createSupabaseMock: create } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = create()
  return { createClient: () => client, __client: client }
})

const poDb: SupabaseMock = (jest.requireMock('@/lib/api/client') as any).__client

const COMPANY = 'company-123'
const RPC_MISSING = { error: { code: 'PGRST202', message: 'Could not find the function' } }

const productInput = (overrides: Record<string, any> = {}) => ({
  company_id: COMPANY,
  sku: 'TEST-001',
  name: 'Test Product',
  unit_of_measure: 'PCS',
  cost_price: 100,
  selling_price: 150,
  tax_rate: 18,
  tracking_method: 'none',
  status: 'active',
  ...overrides,
})

describe('Database Operations', () => {
  let db: SupabaseMock

  beforeEach(() => {
    db = createSupabaseMock()
    poDb.reset()
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => jest.restoreAllMocks())

  describe('Product Service', () => {
    it('should create a product scoped to the company', async () => {
      db.setTable('erp_products:select', { data: [] })
      db.setTable('erp_products:insert', ({ payload }) => ({ data: [{ id: 'prod-1', ...payload }] }))

      const product = await new ProductService(db as any).createProduct(productInput() as any)

      expect(product).toMatchObject({ id: 'prod-1', sku: 'TEST-001', company_id: COMPANY })
      const skuCheck = db.queriesFor('erp_products', 'select')[0]
      expect(filterValue(skuCheck, 'eq', 'company_id')).toBe(COMPANY)
    })

    it('should surface a unique-SKU violation from the database', async () => {
      db.setTable('erp_products:select', { data: [] })
      db.setTable('erp_products:insert', { error: { code: '23505', message: 'duplicate key value' } })

      await expect(new ProductService(db as any).createProduct(productInput({ sku: 'DUP' }) as any)).rejects.toMatchObject({
        code: ErrorCode.DATABASE_ERROR,
        details: { originalError: { code: '23505' } },
      })
    })

    it('should stamp updated_at on update', async () => {
      db.setTable('erp_products:update', ({ payload }) => ({ data: [{ id: 'prod-1', ...payload }] }))

      const updated = await new ProductService(db as any).updateProduct('prod-1', { name: 'Updated Product', selling_price: 200 } as any)

      expect(updated.name).toBe('Updated Product')
      expect(db.queriesFor('erp_products', 'update')[0].payload.updated_at).toEqual(expect.any(String))
    })

    it('should filter product listings by company', async () => {
      db.setTable('erp_products', { data: [], count: 0 })

      await new ProductService(db as any).getProducts({ company_id: COMPANY })

      expect(filterValue(db.queriesFor('erp_products')[0], 'eq', 'company_id')).toBe(COMPANY)
    })

    it('should reject cost above selling price before writing', async () => {
      db.setTable('erp_products:select', { data: [] })

      await expect(
        new ProductService(db as any).createProduct(productInput({ cost_price: 150, selling_price: 100 }) as any)
      ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR })
      expect(db.queriesFor('erp_products', 'insert')).toHaveLength(0)
    })
  })

  describe('Inventory Service', () => {
    it('should record an inventory movement through the transactional command', async () => {
      db.setRpc('erp_apply_stock_movement', { data: { transaction_id: 'txn-1' } })
      db.setTable('inventory_transactions', { data: { id: 'txn-1', quantity: 100, transaction_type: 'in' } })

      const transaction = await new InventoryService(db as any).recordTransaction(
        COMPANY,
        { product_id: 'prod-1', warehouse_id: 'wh-1', transaction_type: 'in', quantity: 100, unit_cost: 100 } as any,
        'user-123'
      )

      expect(transaction).toMatchObject({ id: 'txn-1', quantity: 100 })
      expect(db.rpcCalls('erp_apply_stock_movement')[0].args).toMatchObject({ p_seller_id: COMPANY, p_unit_cost: 100, p_created_by: 'user-123' })
    })

    it('should record stock adjustments as in/out movements', async () => {
      db.setRpc('erp_apply_stock_movement', { data: { transaction_id: 'txn-2' } })

      await new InventoryService(db as any).recordStockAdjustment(
        COMPANY,
        { product_id: 'prod-1', warehouse_id: 'wh-1', quantity: -5, reason_code: 'damage', notes: 'broken' } as any,
        'user-123'
      )

      expect(db.rpcCalls('erp_apply_stock_movement')[0].args).toMatchObject({
        p_transaction_type: 'out',
        p_quantity: 5,
        p_reference_type: 'adjustment',
        p_reference_id: 'damage',
      })
    })

    it('should prevent negative inventory (legacy path without the command)', async () => {
      db.setRpc('erp_apply_stock_movement', RPC_MISSING)
      db.setTable('current_inventory', { data: { available_quantity: 10 } })

      await expect(
        new InventoryService(db as any).recordTransaction(
          COMPANY,
          { product_id: 'prod-1', warehouse_id: 'wh-1', transaction_type: 'out', quantity: 20 } as any,
          'user-123'
        )
      ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR, details: { available: 10, requested: 20 } })
      expect(db.queriesFor('inventory_transactions', 'insert')).toHaveLength(0)
    })

    it('should transfer stock in one transactional command', async () => {
      db.setTable('current_inventory', { data: { available_quantity: 50 } })
      db.setRpc('erp_transfer_stock', { data: { reference_id: 'TRF-1' } })
      db.setTable('inventory_transactions', {
        data: [
          { id: 'o', transaction_type: 'out' },
          { id: 'i', transaction_type: 'in' },
        ],
      })

      const result = await new InventoryService(db as any).recordStockTransfer(
        COMPANY,
        { product_id: 'prod-1', from_warehouse_id: 'wh-1', to_warehouse_id: 'wh-2', quantity: 10 } as any,
        'user-123'
      )

      expect(result).toEqual({ outTransaction: { id: 'o', transaction_type: 'out' }, inTransaction: { id: 'i', transaction_type: 'in' } })
      expect(db.rpcCalls('erp_transfer_stock')).toHaveLength(1)
      expect(db.rpcCalls('erp_apply_stock_movement')).toHaveLength(0)
    })

    it('should reject transfers to the same warehouse', async () => {
      await expect(
        new InventoryService(db as any).recordStockTransfer(
          COMPANY,
          { product_id: 'prod-1', from_warehouse_id: 'wh-1', to_warehouse_id: 'wh-1', quantity: 1 } as any,
          'user-123'
        )
      ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR })
    })

    it('should scope balance queries to the company', async () => {
      db.setTable('current_inventory', { data: [] })

      await new InventoryService(db as any).getInventoryBalances(COMPANY, { warehouse_id: 'wh-1' })

      const q = db.queriesFor('current_inventory')[0]
      expect(filterValue(q, 'eq', 'company_id')).toBe(COMPANY)
      expect(filterValue(q, 'eq', 'warehouse_id')).toBe('wh-1')
    })
  })

  describe('Sales Order Service', () => {
    const order = (items: any[] = [{ product_id: 'prod-1', quantity: 10, unit_price: 100, tax_rate: 18 }]) => ({
      customer_id: 'cust-1',
      warehouse_id: 'wh-1',
      order_date: '2026-05-01',
      shipping_address: { street: 's', city: 'c', state: 'st', postal_code: 'p', country: 'India' },
      items,
    })

    beforeEach(() => {
      db.setTable('customers', { data: { credit_limit: null, status: 'active' } })
      db.setTable('current_inventory', { data: [{ product_id: 'prod-1', available_quantity: 100 }] })
      db.setRpc('erp_next_document_number', { data: 'SO-2026-27-0001' })
    })

    it('should create a sales order with its line items', async () => {
      db.setTable('sales_orders:insert', ({ payload }) => ({ data: [{ id: 'so-1', ...payload }] }))
      db.setTable('sales_order_items:insert', ({ payload }) => ({ data: payload }))

      const created = await new SalesOrderService(db as any).createSalesOrder(COMPANY, order() as any, 'user-123')

      expect(created).toMatchObject({ id: 'so-1', so_number: 'SO-2026-27-0001', company_id: COMPANY, total_amount: 1180 })
      expect(created.items).toEqual([expect.objectContaining({ sales_order_id: 'so-1', total_amount: 1180 })])
    })

    it('should reserve inventory through erp_reserve_order when confirming', async () => {
      db.setRpc('erp_reserve_order', { data: { ok: true } })
      db.setTable('sales_orders', { data: { id: 'so-1', status: 'confirmed', company_id: COMPANY } })
      db.setTable('sales_order_items', { data: [] })

      const confirmed = await new SalesOrderService(db as any).confirmSalesOrder(COMPANY, 'so-1', 'user-123')

      expect(confirmed.status).toBe('confirmed')
      expect(db.rpcCalls('erp_reserve_order')[0].args).toEqual({ p_seller_id: COMPANY, p_order_id: 'so-1', p_user_id: 'user-123' })
    })

    it('should delete the order header when the line items cannot be written', async () => {
      db.setTable('sales_orders:insert', ({ payload }) => ({ data: [{ id: 'so-1', ...payload }] }))
      db.setTable('sales_order_items:insert', { error: { code: '23503', message: 'foreign key constraint violation' } })

      await expect(new SalesOrderService(db as any).createSalesOrder(COMPANY, order() as any, 'user-123')).rejects.toMatchObject({
        code: ErrorCode.DATABASE_ERROR,
      })
      expect(filterValue(db.queriesFor('sales_orders', 'delete')[0], 'eq', 'id')).toBe('so-1')
    })

    it('should surface foreign key violations on the order header', async () => {
      db.setTable('sales_orders:insert', { error: { code: '23503', message: 'foreign key constraint violation' } })

      await expect(new SalesOrderService(db as any).createSalesOrder(COMPANY, order() as any, 'user-123')).rejects.toMatchObject({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to create sales order',
      })
    })

    it('should not read another company\'s order', async () => {
      db.setTable('sales_orders', { data: [] })

      await expect(new SalesOrderService(db as any).getSalesOrderById(COMPANY, 'so-from-other-company')).resolves.toBeNull()
      const q = db.queriesFor('sales_orders')[0]
      expect(filterValue(q, 'eq', 'company_id')).toBe(COMPANY)
    })
  })

  describe('Purchase Order Service', () => {
    const request = () => ({
      company_id: COMPANY,
      supplier_id: 'supp-1',
      warehouse_id: 'wh-1',
      order_date: '2026-05-01',
      items: [{ product_id: 'prod-1', quantity: 100, unit_price: 90, tax_rate: 18, discount_percent: 10 }],
      created_by: 'user-123',
    })

    it('should create a draft purchase order (awaiting approval) with computed line totals', async () => {
      poDb.setRpc('erp_next_document_number', { data: 'PO-2026-27-0001' })
      poDb.setTable('purchase_orders:insert', ({ payload }) => ({ data: [{ id: 'po-1', ...payload }] }))

      const po = await new PurchaseOrderService().createPurchaseOrder(request())

      expect(po).toMatchObject({ id: 'po-1', po_number: 'PO-2026-27-0001', status: 'draft', company_id: COMPANY })
      expect(poDb.queriesFor('purchase_order_items', 'insert')[0].payload).toEqual([
        expect.objectContaining({ purchase_order_id: 'po-1', discount_amount: 900, tax_amount: 1458, line_total: 9558, received_quantity: 0 }),
      ])
      expect(poDb.rpcCalls('erp_next_document_number')[0].args).toMatchObject({ p_doc_type: 'purchase_order', p_prefix: 'PO' })
    })

    it('should flag orders above the approval threshold', () => {
      const service = new PurchaseOrderService()
      expect(service.needsApproval(50000)).toBe(true)
      expect(service.needsApproval(49999)).toBe(false)
      expect(service.needsApproval(1000, 500)).toBe(true)
    })

    it('should list drafts above the threshold as pending approvals', async () => {
      poDb.setTable('purchase_orders', { data: [] })

      await new PurchaseOrderService().getPendingApprovals(COMPANY, 50000)

      const q = poDb.queriesFor('purchase_orders')[0]
      expect(q.filters).toEqual([
        { method: 'eq', args: ['company_id', COMPANY] },
        { method: 'eq', args: ['status', 'draft'] },
        { method: 'gte', args: ['total_amount', 50000] },
      ])
    })

    it('should record the approver when approving', async () => {
      poDb.setTable('purchase_orders:update', ({ payload }) => ({ data: [{ id: 'po-1', ...payload }] }))

      const po = await new PurchaseOrderService().approvePurchaseOrder('po-1', 'manager-1')

      expect(po).toMatchObject({ status: 'confirmed', approved_by: 'manager-1', approved_at: expect.any(String) })
    })

    it('should not leave an empty purchase order when the items cannot be written', async () => {
      poDb.setRpc('erp_next_document_number', { data: 'PO-2026-27-0002' })
      poDb.setTable('purchase_orders:insert', ({ payload }) => ({ data: [{ id: 'po-2', ...payload }] }))
      poDb.setTable('purchase_order_items:insert', { error: { code: '23503', message: 'fk' } })

      await expect(new PurchaseOrderService().createPurchaseOrder(request())).rejects.toThrow()
      const rollback = poDb.queriesFor('purchase_orders', 'delete')
      expect(rollback).toHaveLength(1)
      expect(rollback[0].filters).toEqual([{ method: 'eq', args: ['id', 'po-2'] }])
    })
  })
})
