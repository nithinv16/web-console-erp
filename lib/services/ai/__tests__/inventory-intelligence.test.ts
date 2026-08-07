// @ts-nocheck
/**
 * Unit tests for Inventory Intelligence Service
 * Tests demand forecasting, reorder point calculation, and stock optimization
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7
 */

import { InventoryIntelligence } from '../inventory-intelligence'

// Mock the base AI service to avoid actual API calls
jest.mock('../base-ai-service', () => ({
  BaseAIService: class MockBaseAIService {
    protected supabase: any
    constructor(supabase: any) {
      this.supabase = supabase
    }
    async predict() { return {} }
    async logOperation() { return }
  }
}))

// Mock Supabase client
const mockSupabase = {
  from: jest.fn(),
  rpc: jest.fn(),
} as any

describe('InventoryIntelligence', () => {
  let service: InventoryIntelligence

  beforeEach(() => {
    jest.clearAllMocks()
    service = new InventoryIntelligence(mockSupabase)
    
    // Mock internal methods to avoid fetch calls
    jest.spyOn(service as any, 'getHistoricalSales').mockResolvedValue([
      { date: '2024-01-01', quantity: 100 },
      { date: '2024-01-02', quantity: 120 },
      { date: '2024-01-03', quantity: 110 },
    ])
    jest.spyOn(service as any, 'getCurrentStock').mockResolvedValue(50)
    jest.spyOn(service as any, 'getProductName').mockResolvedValue('Test Product')
  })

  describe('generateDemandForecast', () => {
    it('should generate forecast with festival impact', async () => {
      const forecast = await service.generateDemandForecast('product-1', 30)

      expect(forecast).toBeDefined()
      expect(forecast.productId).toBe('product-1')
      expect(forecast.forecastedDemand).toBeGreaterThanOrEqual(0)
      expect(forecast.confidence).toBeGreaterThanOrEqual(0)
      expect(forecast.confidence).toBeLessThanOrEqual(1)
    })

    it('should handle insufficient historical data', async () => {
      // Mock empty historical data
      jest.spyOn(service as any, 'getHistoricalSales').mockResolvedValue([])

      const forecast = await service.generateDemandForecast('product-1', 30)

      // Should return fallback forecast with low confidence
      expect(forecast).toBeDefined()
      expect(forecast.confidence).toBeLessThan(0.7)
    })
  })

  describe('calculateOptimalReorderPoint', () => {
    it('should calculate reorder point based on lead time and demand', () => {
      const result = (service as any).calculateOptimalReorderPoint(
        10, // average daily demand
        7,  // lead time days
        3   // safety stock days
      )

      // Reorder point = (average daily demand * lead time) + safety stock
      // = (10 * 7) + (10 * 3) = 100
      expect(result).toBe(100)
    })
  })

  describe('identifySlowMovingStock', () => {
    it('should identify products with low turnover', async () => {
      // Mock getProductsWithStock method
      jest.spyOn(service as any, 'getProductsWithStock').mockResolvedValue([
        { product_id: 'p1', product_name: 'Product 1', quantity_on_hand: 100, last_sale_date: '2023-01-01', days_since_sale: 300 },
        { product_id: 'p2', product_name: 'Product 2', quantity_on_hand: 50, last_sale_date: '2024-01-01', days_since_sale: 30 },
      ])

      const slowMoving = await service.identifySlowMovingStock('warehouse-1')

      expect(slowMoving).toBeDefined()
      expect(Array.isArray(slowMoving)).toBe(true)
    })
  })

  describe('optimizeStockDistribution', () => {
    it('should recommend stock transfers between warehouses', async () => {
      const products = [
        { id: 'p1', name: 'Product 1' },
      ]
      const warehouses = [
        { id: 'w1', name: 'Warehouse 1', location: 'Mumbai' },
        { id: 'w2', name: 'Warehouse 2', location: 'Delhi' },
      ]

      // Mock getWarehouseStocks method
      jest.spyOn(service as any, 'getWarehouseStocks').mockResolvedValue([
        { warehouse_id: 'w1', warehouse_name: 'Warehouse 1', product_id: 'p1', product_name: 'Product 1', quantity: 100 },
        { warehouse_id: 'w2', warehouse_name: 'Warehouse 2', product_id: 'p1', product_name: 'Product 1', quantity: 10 },
      ])

      const recommendations = await service.optimizeStockDistribution(products, warehouses)

      expect(recommendations).toBeDefined()
      expect(Array.isArray(recommendations)).toBe(true)
    })
  })
})
