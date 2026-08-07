// @ts-nocheck
/**
 * Unit tests for Pricing Service
 * Tests pricing calculation logic with various discount rules
 * Requirements: 5.6
 */

import { PricingService } from '../pricing'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

// Mock Supabase client
const mockSupabase = {
  from: jest.fn(),
} as any

describe('PricingService', () => {
  let pricingService: PricingService

  beforeEach(() => {
    jest.clearAllMocks()
    pricingService = new PricingService(mockSupabase)
  })

  describe('validatePricingRule', () => {
    it('should validate rule with valid data', () => {
      const rule = {
        name: 'Test Rule',
        rule_type: 'customer_specific',
        discount_type: 'percentage',
        discount_value: 10,
        valid_from: '2024-01-01',
        priority: 1,
        status: 'active',
        requires_approval: false,
      }

      expect(() => {
        (pricingService as any).validatePricingRule(rule)
      }).not.toThrow()
    })

    it('should throw error when name is missing', () => {
      const rule = {
        name: '',
        rule_type: 'customer_specific',
        discount_type: 'percentage',
        discount_value: 10,
      }

      expect(() => {
        (pricingService as any).validatePricingRule(rule)
      }).toThrow(ApiError)
    })

    it('should throw error when percentage discount is out of range', () => {
      const rule = {
        name: 'Test Rule',
        rule_type: 'customer_specific',
        discount_type: 'percentage',
        discount_value: 150,
      }

      expect(() => {
        (pricingService as any).validatePricingRule(rule)
      }).toThrow(ApiError)
    })


    it('should throw error when fixed discount is negative', () => {
      const rule = {
        name: 'Test Rule',
        rule_type: 'customer_specific',
        discount_type: 'fixed_amount',
        discount_value: -100,
      }

      expect(() => {
        (pricingService as any).validatePricingRule(rule)
      }).toThrow(ApiError)
    })

    it('should throw error when valid_until is before valid_from', () => {
      const rule = {
        name: 'Test Rule',
        rule_type: 'promotional',
        discount_type: 'percentage',
        discount_value: 10,
        valid_from: '2024-12-31',
        valid_until: '2024-01-01',
      }

      expect(() => {
        (pricingService as any).validatePricingRule(rule)
      }).toThrow(ApiError)
    })

    it('should throw error when min_quantity > max_quantity', () => {
      const rule = {
        name: 'Test Rule',
        rule_type: 'volume_based',
        discount_type: 'percentage',
        discount_value: 10,
        min_quantity: 100,
        max_quantity: 50,
      }

      expect(() => {
        (pricingService as any).validatePricingRule(rule)
      }).toThrow(ApiError)
    })
  })

  describe('validateVolumeTiers', () => {
    it('should validate non-overlapping tiers', () => {
      const tiers = [
        { min_quantity: 1, max_quantity: 10, discount_type: 'percentage' as const, discount_value: 5 },
        { min_quantity: 11, max_quantity: 50, discount_type: 'percentage' as const, discount_value: 10 },
        { min_quantity: 51, discount_type: 'percentage' as const, discount_value: 15 },
      ]

      expect(() => {
        (pricingService as any).validateVolumeTiers(tiers)
      }).not.toThrow()
    })

    it('should throw error for overlapping tiers', () => {
      const tiers = [
        { min_quantity: 1, max_quantity: 20, discount_type: 'percentage' as const, discount_value: 5 },
        { min_quantity: 15, max_quantity: 50, discount_type: 'percentage' as const, discount_value: 10 },
      ]

      expect(() => {
        (pricingService as any).validateVolumeTiers(tiers)
      }).toThrow(ApiError)
    })
  })


  describe('calculatePrice', () => {
    it('should calculate price with no applicable rules', async () => {
      // Mock no applicable rules
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { category_id: 'cat-1' },
          error: null,
        }),
      })

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { category_id: 'cat-1' },
          error: null,
        }),
      }).mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        lte: jest.fn().mockReturnThis(),
        or: jest.fn().mockResolvedValue({
          data: [],
          error: null,
        }),
      })

      const result = await pricingService.calculatePrice('company-1', {
        product_id: 'product-1',
        quantity: 10,
        base_price: 100,
      })

      expect(result.base_price).toBe(1000)
      expect(result.final_price).toBe(1000)
      expect(result.discount_amount).toBe(0)
      expect(result.applied_rules).toHaveLength(0)
    })

    it('should apply percentage discount correctly', async () => {
      const mockRule = {
        id: 'rule-1',
        name: 'Customer Discount',
        rule_type: 'customer_specific',
        priority: 10,
        discount_type: 'percentage',
        discount_value: 15,
        requires_approval: false,
      }

      mockSupabase.from
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          single: jest.fn().mockResolvedValue({
            data: { category_id: 'cat-1' },
            error: null,
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          lte: jest.fn().mockReturnThis(),
          or: jest.fn().mockResolvedValue({
            data: [mockRule],
            error: null,
          }),
        })

      const result = await pricingService.calculatePrice('company-1', {
        product_id: 'product-1',
        customer_id: 'customer-1',
        quantity: 10,
        base_price: 100,
      })

      // Base: 1000, Discount: 150 (15%), Final: 850
      expect(result.base_price).toBe(1000)
      expect(result.discount_amount).toBe(150)
      expect(result.final_price).toBe(850)
      expect(result.unit_price).toBe(85)
      expect(result.applied_rules).toHaveLength(1)
    })


    it('should apply fixed amount discount correctly', async () => {
      const mockRule = {
        id: 'rule-1',
        name: 'Fixed Discount',
        rule_type: 'promotional',
        priority: 10,
        discount_type: 'fixed_amount',
        discount_value: 20,
        requires_approval: false,
      }

      mockSupabase.from
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          single: jest.fn().mockResolvedValue({
            data: { category_id: 'cat-1' },
            error: null,
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          lte: jest.fn().mockReturnThis(),
          or: jest.fn().mockResolvedValue({
            data: [mockRule],
            error: null,
          }),
        })

      const result = await pricingService.calculatePrice('company-1', {
        product_id: 'product-1',
        quantity: 10,
        base_price: 100,
      })

      // Base: 1000, Discount: 200 (20 * 10), Final: 800
      expect(result.base_price).toBe(1000)
      expect(result.discount_amount).toBe(200)
      expect(result.final_price).toBe(800)
    })

    it('should apply special price correctly', async () => {
      const mockRule = {
        id: 'rule-1',
        name: 'Special Price',
        rule_type: 'customer_specific',
        priority: 10,
        special_price: 80,
        requires_approval: false,
      }

      mockSupabase.from
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          single: jest.fn().mockResolvedValue({
            data: { category_id: 'cat-1' },
            error: null,
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          lte: jest.fn().mockReturnThis(),
          or: jest.fn().mockResolvedValue({
            data: [mockRule],
            error: null,
          }),
        })

      const result = await pricingService.calculatePrice('company-1', {
        product_id: 'product-1',
        customer_id: 'customer-1',
        quantity: 10,
        base_price: 100,
      })

      // Special price: 80 * 10 = 800
      expect(result.base_price).toBe(1000)
      expect(result.special_price).toBe(800)
      expect(result.final_price).toBe(800)
      expect(result.unit_price).toBe(80)
    })


    it('should apply multiple rules in priority order', async () => {
      const mockRules = [
        {
          id: 'rule-1',
          name: 'Base Discount',
          rule_type: 'base',
          priority: 5,
          discount_type: 'percentage',
          discount_value: 5,
          requires_approval: false,
        },
        {
          id: 'rule-2',
          name: 'Customer Discount',
          rule_type: 'customer_specific',
          priority: 10,
          discount_type: 'percentage',
          discount_value: 10,
          requires_approval: false,
        },
      ]

      mockSupabase.from
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          single: jest.fn().mockResolvedValue({
            data: { category_id: 'cat-1' },
            error: null,
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          lte: jest.fn().mockReturnThis(),
          or: jest.fn().mockResolvedValue({
            data: mockRules,
            error: null,
          }),
        })

      const result = await pricingService.calculatePrice('company-1', {
        product_id: 'product-1',
        customer_id: 'customer-1',
        quantity: 10,
        base_price: 100,
      })

      // Base: 1000
      // Rule 2 (priority 10): 1000 * 10% = 100, remaining = 900
      // Rule 1 (priority 5): 900 * 5% = 45, remaining = 855
      expect(result.base_price).toBe(1000)
      expect(result.discount_amount).toBe(145)
      expect(result.final_price).toBe(855)
      expect(result.applied_rules).toHaveLength(2)
    })

    it('should set requires_approval flag when threshold exceeded', async () => {
      const mockRule = {
        id: 'rule-1',
        name: 'High Discount',
        rule_type: 'customer_specific',
        priority: 10,
        discount_type: 'percentage',
        discount_value: 25,
        requires_approval: true,
        approval_threshold: 20,
      }

      mockSupabase.from
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          single: jest.fn().mockResolvedValue({
            data: { category_id: 'cat-1' },
            error: null,
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          lte: jest.fn().mockReturnThis(),
          or: jest.fn().mockResolvedValue({
            data: [mockRule],
            error: null,
          }),
        })

      const result = await pricingService.calculatePrice('company-1', {
        product_id: 'product-1',
        customer_id: 'customer-1',
        quantity: 10,
        base_price: 100,
      })

      expect(result.requires_approval).toBe(true)
    })


    it('should not set requires_approval when below threshold', async () => {
      const mockRule = {
        id: 'rule-1',
        name: 'Low Discount',
        rule_type: 'customer_specific',
        priority: 10,
        discount_type: 'percentage',
        discount_value: 10,
        requires_approval: true,
        approval_threshold: 20,
      }

      mockSupabase.from
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          single: jest.fn().mockResolvedValue({
            data: { category_id: 'cat-1' },
            error: null,
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          lte: jest.fn().mockReturnThis(),
          or: jest.fn().mockResolvedValue({
            data: [mockRule],
            error: null,
          }),
        })

      const result = await pricingService.calculatePrice('company-1', {
        product_id: 'product-1',
        customer_id: 'customer-1',
        quantity: 10,
        base_price: 100,
      })

      expect(result.requires_approval).toBe(false)
    })

    it('should ensure final price never goes negative', async () => {
      const mockRule = {
        id: 'rule-1',
        name: 'Huge Discount',
        rule_type: 'promotional',
        priority: 10,
        discount_type: 'fixed_amount',
        discount_value: 200,
        requires_approval: false,
      }

      mockSupabase.from
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          single: jest.fn().mockResolvedValue({
            data: { category_id: 'cat-1' },
            error: null,
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          lte: jest.fn().mockReturnThis(),
          or: jest.fn().mockResolvedValue({
            data: [mockRule],
            error: null,
          }),
        })

      const result = await pricingService.calculatePrice('company-1', {
        product_id: 'product-1',
        quantity: 5,
        base_price: 100,
      })

      // Base: 500, Discount: 1000 (200 * 5), would be -500 but clamped to 0
      expect(result.final_price).toBe(0)
    })
  })


  describe('checkDiscountApprovalRequired', () => {
    it('should return true when discount exceeds threshold', async () => {
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            settings: {
              discount_approval_threshold: 10,
            },
          },
          error: null,
        }),
      })

      const result = await pricingService.checkDiscountApprovalRequired('company-1', 15)

      expect(result).toBe(true)
    })

    it('should return false when discount is below threshold', async () => {
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            settings: {
              discount_approval_threshold: 20,
            },
          },
          error: null,
        }),
      })

      const result = await pricingService.checkDiscountApprovalRequired('company-1', 15)

      expect(result).toBe(false)
    })

    it('should use default threshold of 10% when settings not found', async () => {
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: null,
          error: { message: 'Not found' },
        }),
      })

      const result = await pricingService.checkDiscountApprovalRequired('company-1', 15)

      expect(result).toBe(true)
    })
  })

  describe('Volume-based pricing', () => {
    it('should apply volume tier discount correctly', async () => {
      const mockRule = {
        id: 'rule-1',
        name: 'Volume Discount',
        rule_type: 'volume_based',
        priority: 10,
        requires_approval: false,
      }

      const mockTiers = [
        {
          min_quantity: 1,
          max_quantity: 10,
          discount_type: 'percentage',
          discount_value: 5,
        },
        {
          min_quantity: 11,
          max_quantity: 50,
          discount_type: 'percentage',
          discount_value: 10,
        },
        {
          min_quantity: 51,
          discount_type: 'percentage',
          discount_value: 15,
        },
      ]

      mockSupabase.from
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          single: jest.fn().mockResolvedValue({
            data: { category_id: 'cat-1' },
            error: null,
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          lte: jest.fn().mockReturnThis(),
          or: jest.fn().mockResolvedValue({
            data: [mockRule],
            error: null,
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          order: jest.fn().mockResolvedValue({
            data: mockTiers,
            error: null,
          }),
        })

      const result = await pricingService.calculatePrice('company-1', {
        product_id: 'product-1',
        quantity: 25,
        base_price: 100,
      })

      // Quantity 25 falls in tier 2 (11-50): 10% discount
      // Base: 2500, Discount: 250, Final: 2250
      expect(result.base_price).toBe(2500)
      expect(result.discount_amount).toBe(250)
      expect(result.final_price).toBe(2250)
    })
  })
})
