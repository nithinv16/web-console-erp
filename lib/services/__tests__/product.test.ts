/**
 * Unit tests for ProductService
 * Tests product management and inventory tracking configuration
 * Requirements: 3.1, 3.2, 18.4
 */

import { createSupabaseMock, filterValue, queue, type SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'
import { ProductService } from '../product'
import { ApiError, ErrorCode } from '../../utils/errors'

const productData = {
  company_id: 'comp1',
  sku: 'PROD001',
  name: 'Test Product',
  unit_of_measure: 'PCS',
  cost_price: 100,
  selling_price: 150,
  tax_rate: 18,
  tracking_method: 'none' as const,
  status: 'active' as const,
}

describe('ProductService', () => {
  let db: SupabaseMock
  let service: ProductService

  beforeEach(() => {
    db = createSupabaseMock()
    service = new ProductService(db as any)
  })

  describe('createProduct', () => {
    beforeEach(() => {
      // SKU lookup finds nothing; inserts echo the payload back
      db.setTable('erp_products:select', { data: [] })
      db.setTable('erp_products:insert', ({ payload }) => ({ data: [{ id: '1', ...payload }] }))
    })

    it('should create product with valid data', async () => {
      const result = await service.createProduct(productData as any)

      expect(result.sku).toBe('PROD001')
      expect(db.queriesFor('erp_products', 'insert')[0].payload).toEqual(productData)
      const skuCheck = db.queriesFor('erp_products', 'select')[0]
      expect(filterValue(skuCheck, 'eq', 'company_id')).toBe('comp1')
      expect(filterValue(skuCheck, 'eq', 'sku')).toBe('PROD001')
    })

    it('should validate price relationships', async () => {
      await expect(
        service.createProduct({ ...productData, cost_price: 200, selling_price: 100 } as any)
      ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR, message: 'Cost price cannot be greater than selling price' })
      expect(db.queriesFor('erp_products', 'insert')).toHaveLength(0)
    })

    it('should validate stock levels', async () => {
      await expect(
        service.createProduct({ ...productData, min_stock_level: 100, max_stock_level: 50 } as any)
      ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR })
    })

    it('should reject a duplicate SKU before inserting', async () => {
      db.setTable('erp_products:select', { data: [{ id: 'existing' }] })

      await expect(service.createProduct(productData as any)).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
        message: 'Product with this SKU already exists',
      })
      expect(db.queriesFor('erp_products', 'insert')).toHaveLength(0)
    })

    it('should surface database errors from the insert', async () => {
      db.setTable('erp_products:insert', { error: { code: '23514', message: 'invalid tracking_method' } })

      await expect(
        service.createProduct({ ...productData, tracking_method: 'invalid' } as any)
      ).rejects.toMatchObject({ code: ErrorCode.DATABASE_ERROR, message: 'Failed to create product' })
    })
  })

  describe('getById (inherited)', () => {
    it('should retrieve product by ID', async () => {
      const mockProduct = { id: '1', sku: 'PROD001', name: 'Test Product', status: 'active' }
      db.setTable('erp_products', { data: [mockProduct] })

      const result = await service.getById('1')

      expect(result).toEqual(mockProduct)
      expect(filterValue(db.queriesFor('erp_products')[0], 'eq', 'id')).toBe('1')
    })

    it('should return null if product does not exist', async () => {
      db.setTable('erp_products', { data: [] })

      await expect(service.getById('999')).resolves.toBeNull()
    })
  })

  describe('getProductBySKU / getProductByBarcode', () => {
    it('return null when nothing matches and throw on other errors', async () => {
      db.setTable('erp_products', queue({ data: [] }, { error: { code: '42501', message: 'denied' } }))

      await expect(service.getProductBySKU('comp1', 'X')).resolves.toBeNull()
      await expect(service.getProductByBarcode('comp1', '890')).rejects.toMatchObject({ code: ErrorCode.DATABASE_ERROR })
    })
  })

  describe('updateProduct', () => {
    it('should update product with valid data', async () => {
      db.setTable('erp_products:update', ({ payload }) => ({ data: [{ id: '1', ...payload }] }))

      const result = await service.updateProduct('1', { name: 'Updated Product', selling_price: 200 } as any)

      expect(result.name).toBe('Updated Product')
      const q = db.queriesFor('erp_products', 'update')[0]
      expect(q.payload).toMatchObject({ name: 'Updated Product', selling_price: 200, updated_at: expect.any(String) })
      expect(filterValue(q, 'eq', 'id')).toBe('1')
    })

    it('should validate price relationships on update', async () => {
      await expect(service.updateProduct('1', { cost_price: 300, selling_price: 100 } as any)).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
      })
      expect(db.queriesFor('erp_products', 'update')).toHaveLength(0)
    })

    it('should reject an SKU used by another product', async () => {
      db.setTable('erp_products:select', { data: [{ id: 'other', company_id: 'comp1' }] })

      await expect(service.updateProduct('1', { sku: 'TAKEN' } as any)).rejects.toMatchObject({ code: ErrorCode.CONFLICT })
      expect(filterValue(db.queriesFor('erp_products', 'select')[0], 'neq', 'id')).toBe('1')
    })
  })

  describe('deleteProduct', () => {
    it('refuses to delete a product that still has stock', async () => {
      db.setTable('current_inventory', { data: [{ quantity: 3 }, { quantity: 2 }] })

      await expect(service.deleteProduct('1')).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        details: { productId: '1', quantity: 5 },
      })
      expect(db.queriesFor('erp_products', 'update')).toHaveLength(0)
    })

    it('soft-deletes by marking the product discontinued', async () => {
      db.setTable('current_inventory', { data: [] })
      db.setTable('erp_products:update', ({ payload }) => ({ data: [{ id: '1', ...payload }] }))

      await service.deleteProduct('1')

      expect(db.queriesFor('erp_products', 'update')[0].payload).toMatchObject({ status: 'discontinued' })
      expect(db.queriesFor('erp_products', 'delete')).toHaveLength(0)
    })
  })

  describe('getProducts', () => {
    it('should list products for a company with defaults applied', async () => {
      db.setTable('erp_products', {
        data: [{ id: '1', name: 'Product 1', price: 50 }, { id: '2', name: 'Product 2', selling_price: 20, cost_price: 10 }],
        count: 2,
      })

      const result = await service.getProducts({ company_id: 'comp1' })

      expect(result.total).toBe(2)
      expect(result.products[0]).toMatchObject({ selling_price: 50, cost_price: 0, tracking_method: 'none' })
      expect(result.products[1]).toMatchObject({ selling_price: 20, cost_price: 10 })
      const q = db.queriesFor('erp_products')[0]
      expect(filterValue(q, 'eq', 'company_id')).toBe('comp1')
      expect(q.selectOptions).toEqual({ count: 'exact' })
      expect(q.modifiers).toContainEqual({ method: 'order', args: ['created_at', { ascending: false }] })
    })

    it('should apply status, price and paging filters', async () => {
      db.setTable('erp_products', { data: [], count: 0 })

      await service.getProducts(
        { company_id: 'comp1', status: 'active', category_id: 'cat', min_price: 10, max_price: 99 },
        { orderBy: { column: 'name' }, limit: 20, offset: 40 }
      )

      const q = db.queriesFor('erp_products')[0]
      expect(filterValue(q, 'eq', 'status')).toBe('active')
      expect(filterValue(q, 'eq', 'category_id')).toBe('cat')
      expect(filterValue(q, 'gte', 'selling_price')).toBe(10)
      expect(filterValue(q, 'lte', 'selling_price')).toBe(99)
      expect(q.modifiers).toEqual([
        { method: 'order', args: ['name', { ascending: true }] },
        { method: 'limit', args: [20] },
        { method: 'range', args: [40, 59] },
      ])
    })

    it('should search by name, SKU or barcode with a sanitised term', async () => {
      db.setTable('erp_products', { data: [] })

      await service.getProducts({ company_id: 'comp1', search: 'tea,(x)' })

      const orArg = db.queriesFor('erp_products')[0].filters.find(f => f.method === 'or')?.args[0]
      expect(orArg).toBe('name.ilike.%teax%,sku.ilike.%teax%,barcode.ilike.%teax%')
    })

    it('falls back to the legacy products table when erp_products is missing', async () => {
      db.setTable('erp_products', { error: { code: '42P01', message: 'relation does not exist' } })
      db.setTable('products', { data: [{ id: 'p1', price: 12 }], count: 1 })

      const result = await service.getProducts({ company_id: 'comp1', max_price: 50 }, { orderBy: { column: 'selling_price' } })

      expect(result).toEqual({ products: [expect.objectContaining({ id: 'p1', selling_price: 12 })], total: 1 })
      const legacy = db.queriesFor('products')[0]
      expect(filterValue(legacy, 'lte', 'price')).toBe(50)
      expect(legacy.modifiers[0]).toEqual({ method: 'order', args: ['price', { ascending: true }] })
    })

    it('wraps other database errors', async () => {
      db.setTable('erp_products', { error: { code: '42501', message: 'denied' } })

      await expect(service.getProducts({ company_id: 'comp1' })).rejects.toBeInstanceOf(ApiError)
      await expect(service.getProducts({ company_id: 'comp1' })).rejects.toMatchObject({ code: ErrorCode.DATABASE_ERROR })
    })
  })

  describe('getLowStockProducts', () => {
    it('returns products at or below their reorder point across warehouses', async () => {
      db.setTable('erp_products', {
        data: [
          { id: 'low', reorder_point: 10, inventory: [{ quantity: 4 }, { quantity: 6 }] },
          { id: 'ok', reorder_point: 10, inventory: [{ quantity: 11 }] },
          { id: 'none', reorder_point: 0, inventory: [] },
        ],
      })

      const result = await service.getLowStockProducts('comp1')

      expect(result.map(p => p.id)).toEqual(['low', 'none'])
    })
  })

  describe('bulkImportProducts', () => {
    it('imports valid rows and reports failing rows by number', async () => {
      db.setTable('erp_products:select', ({ filters }) => ({
        data: filters.some(f => f.args[1] === 'DUP') ? [{ id: 'x' }] : [],
      }))
      db.setTable('erp_products:insert', ({ payload }) => ({ data: [{ id: payload.sku, ...payload }] }))

      const result = await service.bulkImportProducts('comp1', [
        { sku: 'A', name: 'A' },
        { sku: 'DUP', name: 'Dup' },
        { sku: 'C', name: 'C', cost_price: 5, selling_price: 1 },
      ] as any)

      expect(result.success.map(p => p.sku)).toEqual(['A'])
      expect(result.errors).toEqual([
        { row: 2, error: 'Product with this SKU already exists' },
        { row: 3, error: 'Cost price cannot be greater than selling price' },
      ])
      expect(db.queriesFor('erp_products', 'insert')[0].payload.company_id).toBe('comp1')
    })
  })

  describe('getProductInventory', () => {
    it('maps warehouse names and quantities', async () => {
      db.setTable('current_inventory', {
        data: [
          { warehouse_id: 'w1', quantity: 5, reserved_quantity: 1, available_quantity: 4, warehouse: { name: 'Main' } },
          { warehouse_id: 'w2', quantity: 0, reserved_quantity: 0, available_quantity: 0, warehouse: null },
        ],
      })

      const rows = await service.getProductInventory('p1')

      expect(rows).toEqual([
        { warehouse_id: 'w1', warehouse_name: 'Main', quantity: 5, reserved_quantity: 1, available_quantity: 4 },
        { warehouse_id: 'w2', warehouse_name: 'Unknown', quantity: 0, reserved_quantity: 0, available_quantity: 0 },
      ])
    })
  })
})
