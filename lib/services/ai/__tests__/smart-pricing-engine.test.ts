/**
 * Unit tests for Smart Pricing Engine
 * Tests pricing recommendations, dynamic pricing, and margin calculations
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6
 */

import type { SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'
import { filterValue } from '@/lib/__tests__/helpers/supabase-mock'
import { SmartPricingEngine } from '../smart-pricing-engine'

jest.mock('@/lib/supabase', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = createSupabaseMock()
  return { createClient: () => client, supabase: client, __client: client }
})

const db: SupabaseMock = (jest.requireMock('@/lib/supabase') as any).__client

const product = (overrides: Record<string, any> = {}) => ({
  id: 'product-1',
  name: 'Basmati Rice 5kg',
  cost_price: 100,
  selling_price: 150,
  inventory_items: [{ quantity: 30, reorder_point: 10 }], // normal stock
  ...overrides,
})

/** Serve `products` lookups by id (single) and full listings (array). */
const givenProducts = (...rows: any[]) =>
  db.setTable('products', ({ filters }) => {
    const id = filterValue({ filters } as any, 'eq', 'id')
    return { data: id ? rows.filter(r => r.id === id) : rows }
  })

const rule = (overrides: Record<string, any> = {}) => ({
  id: 'r1',
  name: 'Clear excess stock',
  condition: 'high_stock' as const,
  priceAdjustment: -10,
  maxDiscount: 20,
  minMargin: 15,
  enabled: true,
  priority: 1,
  ...overrides,
})

describe('SmartPricingEngine', () => {
  let service: SmartPricingEngine

  beforeEach(() => {
    db.reset()
    jest.spyOn(console, 'log').mockImplementation(() => {})
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    service = new SmartPricingEngine()
  })

  afterEach(() => jest.restoreAllMocks())

  describe('recommendPrice', () => {
    it('should recommend a price between cost+minimum margin and the market ceiling', async () => {
      givenProducts(product())

      const recommendation = await service.recommendPrice('product-1', 'b2c')

      expect(recommendation.currentPrice).toBe(150)
      expect(recommendation.minPrice).toBe(115) // cost * 1.15
      expect(recommendation.maxPrice).toBe(207) // no competitors: 150 * 1.2 * 1.15
      expect(recommendation.recommendedPrice).toBeGreaterThan(recommendation.minPrice)
      expect(recommendation.recommendedPrice).toBeLessThanOrEqual(recommendation.maxPrice)
      expect(recommendation.expectedMargin).toBeGreaterThan(0)
      expect(recommendation.demandElasticity).toBe(-1) // default without enough sales data
      expect(recommendation.confidence).toBe(0.65)
    })

    it('should recommend a lower price for B2B than for B2C', async () => {
      givenProducts(product())

      const b2cPrice = await service.recommendPrice('product-1', 'b2c')
      const b2bPrice = await service.recommendPrice('product-1', 'b2b')

      expect(b2cPrice.recommendedPrice).toBeGreaterThan(b2bPrice.recommendedPrice)
      expect(b2bPrice.minPrice).toBe(110)
    })

    it('should discount high stock and add a premium for low stock', async () => {
      givenProducts(
        product({ id: 'high', inventory_items: [{ quantity: 100, reorder_point: 10 }] }),
        product({ id: 'low', inventory_items: [{ quantity: 2, reorder_point: 10 }] }),
        product({ id: 'normal' })
      )

      const high = await service.recommendPrice('high')
      const low = await service.recommendPrice('low')
      const normal = await service.recommendPrice('normal')

      expect(high.recommendedPrice).toBeLessThan(normal.recommendedPrice)
      expect(low.recommendedPrice).toBeGreaterThan(normal.recommendedPrice)
      expect(high.reasoning).toContain('High stock')
    })

    it('should fail for an unknown product', async () => {
      givenProducts()

      await expect(service.recommendPrice('missing')).rejects.toThrow('Product not found: missing')
    })

    it('should stay near the market price when we already match competitors', async () => {
      givenProducts(product())
      db.setTable('competitor_prices', { data: [{ price: 150 }, { price: 150 }] })

      const recommendation = await service.recommendPrice('product-1', 'b2c')

      expect(recommendation.recommendedPrice).toBeGreaterThanOrEqual(150 * 0.85)
      expect(recommendation.recommendedPrice).toBeLessThanOrEqual(recommendation.maxPrice)
    })
    it('should move towards cheaper competitors without dropping below the minimum price', async () => {
      givenProducts(product())
      db.setTable('competitor_prices', { data: [{ price: 120 }] })
      const recommendation = await service.recommendPrice('product-1', 'b2c')
      expect(recommendation.recommendedPrice).toBeLessThan(150)
      expect(recommendation.recommendedPrice).toBeGreaterThanOrEqual(recommendation.minPrice)
      expect(recommendation.recommendedPrice).toBeLessThanOrEqual(recommendation.maxPrice)
    })
  })

  describe('calculateMinimumPrice', () => {
    it('should add minimum margin, operating expenses and GST to the cost', async () => {
      givenProducts(product({ cost_price: 100 }))

      const minPrice = await service.calculateMinimumPrice('product-1')

      // 100 * (1 + 0.10 + 0.05) * 1.18
      expect(minPrice).toBe(135.7)
    })

    it('should fail for an unknown product', async () => {
      givenProducts()

      await expect(service.calculateMinimumPrice('product-1')).rejects.toThrow('Product not found: product-1')
    })
  })

  describe('calculateDemandElasticity', () => {
    it('should compute % quantity change over % price change', async () => {
      const rows = [
        ...Array.from({ length: 5 }, () => ({ unit_price: 100, quantity: 50 })),
        ...Array.from({ length: 5 }, () => ({ unit_price: 120, quantity: 40 })),
      ]
      db.setTable('sales_order_items', { data: rows })

      // quantity -20% for price +20%
      await expect(service.calculateDemandElasticity('product-1')).resolves.toBe(-1)
      expect(db.queriesFor('sales_order_items')[0].modifiers).toContainEqual({ method: 'limit', args: [100] })
    })

    it('should default to -1 without enough history', async () => {
      db.setTable('sales_order_items', { data: [{ unit_price: 100, quantity: 1 }] })

      await expect(service.calculateDemandElasticity('product-1')).resolves.toBe(-1)
    })
  })

  describe('calculatePromotionalPricing', () => {
    it('should discount to reach the target turnover and check profitability', async () => {
      givenProducts(product({ inventory_items: [{ quantity: 100, reorder_point: 10 }] }))

      const promo = await service.calculatePromotionalPricing('product-1', 120)

      // +20% quantity at elasticity -1 => 20% discount
      expect(promo).toMatchObject({
        originalPrice: 150,
        discountPercentage: 20,
        promotionalPrice: 120,
        profitabilityCheck: true,
      })
      expect(promo.endDate.getTime() - promo.startDate.getTime()).toBeCloseTo(30 * 24 * 60 * 60 * 1000, -3)
    })

    it('should cap the discount at 50% and flag unprofitable promotions', async () => {
      givenProducts(product({ cost_price: 140, inventory_items: [{ quantity: 10, reorder_point: 10 }] }))

      const promo = await service.calculatePromotionalPricing('product-1', 1000)

      expect(promo.discountPercentage).toBe(50)
      expect(promo.profitabilityCheck).toBe(false)
    })
  })

  describe('dynamic pricing rules', () => {
    it('should apply the highest-priority matching rule within margin and discount limits', async () => {
      givenProducts(
        product({ id: 'p-high', inventory_items: [{ quantity: 500, reorder_point: 10 }] }),
        product({ id: 'p-normal' }),
        product({ id: 'p-thin', cost_price: 140, inventory_items: [{ quantity: 500, reorder_point: 10 }] })
      )

      const updates = await service.applyDynamicPricing([rule()])

      expect(updates).toEqual([
        expect.objectContaining({ productId: 'p-high', oldPrice: 150, newPrice: 135, appliedRule: 'Clear excess stock' }),
      ])
    })

    it('should ignore disabled rules', async () => {
      givenProducts(product({ inventory_items: [{ quantity: 500, reorder_point: 10 }] }))

      await expect(service.applyDynamicPricing([rule({ enabled: false })])).resolves.toEqual([])
    })

    it('should validate rule parameters before saving', async () => {
      await expect(service.createDynamicPricingRule({ ...rule(), priceAdjustment: -60 })).rejects.toThrow(
        'Price adjustment must be between -50% and +50%'
      )
      await expect(service.createDynamicPricingRule({ ...rule(), maxDiscount: 120 })).rejects.toThrow(
        'Max discount must be between 0% and 100%'
      )
      expect(db.queriesFor('dynamic_pricing_rules', 'insert')).toHaveLength(0)
    })

    it('should map rules between camelCase and the database columns', async () => {
      db.setTable('dynamic_pricing_rules:insert', ({ payload }) => ({ data: [{ id: 'new', ...payload }] }))

      const created = await service.createDynamicPricingRule({ ...rule(), id: undefined } as any)

      expect(db.queriesFor('dynamic_pricing_rules', 'insert')[0].payload).toMatchObject({
        price_adjustment: -10,
        max_discount: 20,
        min_margin: 15,
      })
      expect(created).toMatchObject({ id: 'new', priceAdjustment: -10, maxDiscount: 20, minMargin: 15 })
    })
  })

  describe('calculateChannelPricing', () => {
    it('should derive B2B, online and retail prices from the B2C recommendation', async () => {
      givenProducts(product())

      const channels = await service.calculateChannelPricing('product-1')
      const base = channels[0].basePrice

      expect(channels.map(c => [c.channel, c.finalPrice])).toEqual([
        ['b2c', base],
        ['b2b', base * 0.9],
        ['online', base * 0.95],
        ['retail', base],
      ])
    })
  })

  describe('identifyPricingOpportunities', () => {
    it('should return [] when there are no products', async () => {
      db.setTable('products', { data: null })

      await expect(service.identifyPricingOpportunities('electronics')).resolves.toEqual([])
      expect(filterValue(db.queriesFor('products')[0], 'eq', 'category')).toBe('electronics')
    })
  })
})
