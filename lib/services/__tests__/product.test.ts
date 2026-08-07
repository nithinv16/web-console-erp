// @ts-nocheck
/**
 * Unit tests for ProductService
 * Tests product management and inventory tracking configuration
 * Requirements: 3.1, 3.2, 18.4
 */

import { ProductService } from '../product'
import { ValidationError, NotFoundError, ConflictError } from '../../utils/errors'

const mockSupabase = {
  from: jest.fn(() => mockSupabase),
  select: jest.fn(() => mockSupabase),
  insert: jest.fn(() => mockSupabase),
  update: jest.fn(() => mockSupabase),
  delete: jest.fn(() => mockSupabase),
  eq: jest.fn(() => mockSupabase),
  single: jest.fn(() => mockSupabase),
  order: jest.fn(() => mockSupabase),
  ilike: jest.fn(() => mockSupabase),
  gte: jest.fn(() => mockSupabase),
  lte: jest.fn(() => mockSupabase),
}

describe('ProductService', () => {
  let service: ProductService

  beforeEach(() => {
    jest.clearAllMocks()
    service = new ProductService(mockSupabase as any)
  })

  describe('createProduct', () => {
    it('should create product with valid data', async () => {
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

      mockSupabase.single.mockResolvedValue({
        data: { id: '1', ...productData },
        error: null,
      })

      const result = await service.createProduct(productData)

      expect(result).toBeDefined()
      expect(result.sku).toBe('PROD001')
      expect(mockSupabase.insert).toHaveBeenCalled()
    })

    it('should validate required fields', async () => {
      const invalidData = {
        company_id: 'comp1',
        sku: '',
        name: 'Test Product',
      }

      await expect(
        service.createProduct(invalidData as any)
      ).rejects.toThrow(ValidationError)
    })

    it('should validate price relationships', async () => {
      const invalidData = {
        company_id: 'comp1',
        sku: 'PROD001',
        name: 'Test Product',
        cost_price: 200,
        selling_price: 100, // Selling price less than cost
      }

      await expect(
        service.createProduct(invalidData as any)
      ).rejects.toThrow(ValidationError)
    })

    it('should validate tracking method', async () => {
      const invalidData = {
        company_id: 'comp1',
        sku: 'PROD001',
        name: 'Test Product',
        tracking_method: 'invalid',
      }

      await expect(
        service.createProduct(invalidData as any)
      ).rejects.toThrow(ValidationError)
    })

    it('should validate stock levels', async () => {
      const invalidData = {
        company_id: 'comp1',
        sku: 'PROD001',
        name: 'Test Product',
        min_stock_level: 100,
        max_stock_level: 50, // Max less than min
      }

      await expect(
        service.createProduct(invalidData as any)
      ).rejects.toThrow(ValidationError)
    })

    it('should handle duplicate SKU', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { code: '23505', message: 'Duplicate key' },
      })

      const productData = {
        company_id: 'comp1',
        sku: 'PROD001',
        name: 'Test Product',
      }

      await expect(
        service.createProduct(productData as any)
      ).rejects.toThrow(ConflictError)
    })
  })

  describe('getProduct', () => {
    it('should retrieve product by ID', async () => {
      const mockProduct = {
        id: '1',
        sku: 'PROD001',
        name: 'Test Product',
        status: 'active',
      }

      mockSupabase.single.mockResolvedValue({
        data: mockProduct,
        error: null,
      })

      const result = await service.getProduct('1')

      expect(result).toEqual(mockProduct)
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', '1')
    })

    it('should throw NotFoundError if product does not exist', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { message: 'Not found' },
      })

      await expect(service.getProduct('999')).rejects.toThrow(NotFoundError)
    })
  })

  describe('updateProduct', () => {
    it('should update product with valid data', async () => {
      const updateData = {
        name: 'Updated Product',
        selling_price: 200,
      }

      mockSupabase.single.mockResolvedValue({
        data: { id: '1', ...updateData },
        error: null,
      })

      const result = await service.updateProduct('1', updateData)

      expect(result.name).toBe('Updated Product')
      expect(mockSupabase.update).toHaveBeenCalled()
    })

    it('should validate price relationships on update', async () => {
      const invalidData = {
        cost_price: 300,
        selling_price: 100,
      }

      await expect(
        service.updateProduct('1', invalidData)
      ).rejects.toThrow(ValidationError)
    })
  })

  describe('listProducts', () => {
    it('should list all products', async () => {
      const mockProducts = [
        { id: '1', name: 'Product 1' },
        { id: '2', name: 'Product 2' },
      ]

      mockSupabase.select.mockResolvedValue({
        data: mockProducts,
        error: null,
      })

      const result = await service.listProducts('comp1')

      expect(result).toEqual(mockProducts)
      expect(mockSupabase.eq).toHaveBeenCalledWith('company_id', 'comp1')
    })

    it('should filter by status', async () => {
      mockSupabase.select.mockResolvedValue({
        data: [{ id: '1', name: 'Active Product' }],
        error: null,
      })

      await service.listProducts('comp1', { status: 'active' })

      expect(mockSupabase.eq).toHaveBeenCalledWith('status', 'active')
    })

    it('should search by name or SKU', async () => {
      mockSupabase.select.mockResolvedValue({
        data: [{ id: '1', name: 'Test Product' }],
        error: null,
      })

      await service.listProducts('comp1', { search: 'test' })

      expect(mockSupabase.ilike).toHaveBeenCalled()
    })
  })

  describe('calculateReorderPoint', () => {
    it('should calculate reorder point based on lead time and usage', () => {
      const leadTimeDays = 7
      const dailyUsage = 10
      const safetyStock = 20

      const result = service.calculateReorderPoint(
        leadTimeDays,
        dailyUsage,
        safetyStock
      )

      expect(result).toBe(90) // (7 * 10) + 20
    })

    it('should handle zero values', () => {
      const result = service.calculateReorderPoint(0, 0, 0)
      expect(result).toBe(0)
    })

    it('should handle missing safety stock', () => {
      const result = service.calculateReorderPoint(7, 10)
      expect(result).toBe(70) // 7 * 10
    })
  })

  describe('validateTrackingMethod', () => {
    it('should validate batch tracking requirements', () => {
      const product = {
        tracking_method: 'batch' as const,
        batch_enabled: true,
      }

      expect(() => service.validateTrackingMethod(product)).not.toThrow()
    })

    it('should validate serial tracking requirements', () => {
      const product = {
        tracking_method: 'serial' as const,
        serial_enabled: true,
      }

      expect(() => service.validateTrackingMethod(product)).not.toThrow()
    })

    it('should validate expiry tracking requirements', () => {
      const product = {
        tracking_method: 'expiry' as const,
        expiry_enabled: true,
      }

      expect(() => service.validateTrackingMethod(product)).not.toThrow()
    })
  })
})
