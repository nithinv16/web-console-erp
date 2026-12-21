/**
 * Unit tests for Inventory Intelligence Service
 * Tests demand forecasting, EOQ / reorder point calculation and stock optimisation.
 * Data access goes through '@/lib/supabase' (mocked); most tests stub the private
 * data-access helpers directly to control the sales history.
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7
 */

import type { SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'
import { InventoryIntelligence } from '../inventory-intelligence'

jest.mock('@/lib/supabase', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = createSupabaseMock()
  return { createClient: () => client, supabase: client, __client: client }
})

const db: SupabaseMock = (jest.requireMock('@/lib/supabase') as any).__client

const DAY = 24 * 60 * 60 * 1000
/** `days` consecutive days of sales ending yesterday, `perDay` units each (or a function of the day index). */
const history = (days: number, perDay: number | ((i: number) => number) = 10) =>
  Array.from({ length: days }, (_, i) => ({
    date: new Date(Date.now() - (days - i) * DAY),
    productId: 'product-1',
    quantity: typeof perDay === 'function' ? perDay(i) : perDay,
    revenue: 0,
  }))

describe('InventoryIntelligence', () => {
  let service: InventoryIntelligence
  let sales: jest.SpyInstance

  beforeEach(() => {
    db.reset()
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    service = new InventoryIntelligence()
    sales = jest.spyOn(service as any, 'getHistoricalSales').mockResolvedValue(history(120))
    jest.spyOn(service as any, 'getCurrentStock').mockResolvedValue(50)
    jest.spyOn(service as any, 'getProductName').mockResolvedValue('Test Product')
    jest.spyOn(service as any, 'getProductData').mockResolvedValue({ cost: 100, leadTimeDays: 7 })
  })

  afterEach(() => jest.restoreAllMocks())

  describe('generateDemandForecast', () => {
    it('should generate a forecast from at least 60 days of history', async () => {
      const forecast = await service.generateDemandForecast('product-1', 30)

      expect(forecast.productId).toBe('product-1')
      expect(forecast.productName).toBe('Test Product')
      expect(forecast.averageDailySales).toBe(10)
      expect(forecast.trend).toBe('stable')
      // 10/day for 30 days, possibly boosted by festivals inside the window
      expect(forecast.forecastedDemand).toBeGreaterThanOrEqual(300)
      expect(forecast.confidence).toBeGreaterThanOrEqual(0.5)
      expect(forecast.confidence).toBeLessThanOrEqual(1)
      expect(forecast.recommendedOrderQty).toBeGreaterThan(0)
      expect(forecast.reorderDate).toBeInstanceOf(Date)
      expect(sales).toHaveBeenCalledWith('product-1', 90)
    })

    it('should detect an increasing trend (> 2% per day)', async () => {
      sales.mockResolvedValue(history(120, i => 10 * 1.05 ** i))

      const forecast = await service.generateDemandForecast('product-1', 30)

      expect(forecast.trend).toBe('increasing')
    })

    it('should fall back to a simple average with low confidence when history is insufficient', async () => {
      sales.mockResolvedValue(history(20, 4))

      const forecast = await service.generateDemandForecast('product-1', 30)

      expect(forecast).toMatchObject({ confidence: 0.5, forecastedDemand: 120, trend: 'stable', festivalImpact: [] })
      expect(forecast.confidence).toBeLessThan(0.7)
    })
  })

  describe('calculateEOQ', () => {
    it('should calculate EOQ, safety stock and reorder point from a year of sales', async () => {
      sales.mockResolvedValue(history(365, 10))

      const eoq = await service.calculateEOQ('product-1')

      // EOQ = sqrt(2 * 3650 * 500 / (100 * 0.25))
      expect(eoq).toMatchObject({
        annualDemand: 3650,
        orderingCost: 500,
        holdingCost: 25,
        leadTimeDays: 7,
        serviceLevel: 0.95,
        economicOrderQuantity: Math.ceil(Math.sqrt((2 * 3650 * 500) / 25)),
        safetyStock: 0, // constant demand: no variability
        reorderPoint: 70, // lead time demand 10 * 7
      })
    })

    it('should add safety stock for variable demand', async () => {
      sales.mockResolvedValue(history(365, i => (i % 2 === 0 ? 5 : 15)))

      const eoq = await service.calculateEOQ('product-1')

      // std dev 5, z 1.65, sqrt(7)
      expect(eoq.safetyStock).toBe(Math.ceil(1.65 * 5 * Math.sqrt(7)))
      expect(eoq.reorderPoint).toBe(Math.ceil(70 + 1.65 * 5 * Math.sqrt(7)))
    })
  })

  describe('identifySlowMovingStock', () => {
    it('should classify products by days of stock', async () => {
      jest.spyOn(service as any, 'getProductsWithStock').mockResolvedValue([
        { id: 'never-sold', name: 'Never sold', currentStock: 10, cost: 50 },
        { id: 'very-slow', name: 'Very slow', currentStock: 200, cost: 10 },
        { id: 'fast', name: 'Fast', currentStock: 10, cost: 10 },
      ])
      sales.mockImplementation(async (productId: string) => {
        if (productId === 'never-sold') return []
        if (productId === 'very-slow') return history(90, 1 / 90) // 1 unit in 90 days
        return history(90, 5)
      })

      const slowMoving = await service.identifySlowMovingStock('warehouse-1')

      const byId = Object.fromEntries(slowMoving.map(p => [p.productId, p]))
      expect(byId['never-sold']).toMatchObject({ recommendation: 'discontinue', suggestedDiscount: 50, daysOfStock: 999 })
      expect(byId['very-slow']).toMatchObject({ recommendation: 'return_to_supplier', suggestedDiscount: 30 })
      expect(byId.fast).toBeUndefined()
      // most capital at risk first
      expect(slowMoving.map(p => p.valueAtCost)).toEqual([...slowMoving.map(p => p.valueAtCost)].sort((a, b) => b - a))
    })
  })

  describe('optimizeStockDistribution', () => {
    it('should recommend transfers from overstocked to short warehouses', async () => {
      jest.spyOn(service as any, 'getWarehouseStocks').mockResolvedValue([
        { warehouseId: 'w1', warehouseName: 'Mumbai', stock: 1000 },
        { warehouseId: 'w2', warehouseName: 'Delhi', stock: 5 },
      ])
      jest.spyOn(service as any, 'getWarehouseDemand').mockImplementation(async (_p: string, w: string) => (w === 'w1' ? 30 : 300))

      const recommendations = await service.optimizeStockDistribution(['p1'])

      expect(recommendations).toEqual([
        expect.objectContaining({
          productId: 'p1',
          warehouseId: 'w2',
          transferFrom: 'w1',
          transferQuantity: 65, // 7 days of 10/day minus 5 on hand
          priority: 'high',
        }),
      ])
    })

    it('should skip products stocked in a single warehouse', async () => {
      jest.spyOn(service as any, 'getWarehouseStocks').mockResolvedValue([{ warehouseId: 'w1', warehouseName: 'Only', stock: 0 }])

      await expect(service.optimizeStockDistribution(['p1'])).resolves.toEqual([])
    })
  })

  describe('predictStockout', () => {
    it('should predict days until stockout with urgency', async () => {
      sales.mockResolvedValue(history(30, 10))
      ;(service as any).getCurrentStock.mockResolvedValue(25)

      const prediction = await service.predictStockout('product-1')

      expect(prediction).toMatchObject({ currentStock: 25, daysUntilStockout: 2, urgency: 'critical' })
      expect(prediction.probability).toBeLessThanOrEqual(0.95)
    })

    it('should report no risk without sales', async () => {
      sales.mockResolvedValue([])

      const prediction = await service.predictStockout('product-1')

      expect(prediction).toMatchObject({ daysUntilStockout: 365, probability: 0, urgency: 'low' })
    })
  })

  describe('data access', () => {
    beforeEach(() => {
      ;(service as any).getCurrentStock.mockRestore()
    })

    it('reads the current stock for a product', async () => {
      db.setTable('inventory_stock', { data: [{ quantity: 30 }] })
      await expect((service as any).getCurrentStock('product-1')).resolves.toBe(30)
      expect(db.queriesFor('inventory_stock')[0].filters).toEqual([{ method: 'eq', args: ['product_id', 'product-1'] }])
    })

    it('sums the stock of a product held in several warehouses', async () => {
      db.setTable('inventory_stock', { data: [{ quantity: 30 }, { quantity: '20.5' }] })

      await expect((service as any).getCurrentStock('product-1')).resolves.toBe(50.5)
    })
  })
})
