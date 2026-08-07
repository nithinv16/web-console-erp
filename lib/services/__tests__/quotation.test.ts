// @ts-nocheck
/**
 * Unit tests for QuotationService
 * Tests quotation management and conversion to sales orders
 * Requirements: 5.1, 5.2, 5.6
 */

import { QuotationService } from '../quotation'
import { ValidationError, NotFoundError } from '../../utils/errors'

const mockSupabase = {
  from: jest.fn(() => mockSupabase),
  select: jest.fn(() => mockSupabase),
  insert: jest.fn(() => mockSupabase),
  update: jest.fn(() => mockSupabase),
  eq: jest.fn(() => mockSupabase),
  single: jest.fn(() => mockSupabase),
  order: jest.fn(() => mockSupabase),
  gte: jest.fn(() => mockSupabase),
  lte: jest.fn(() => mockSupabase),
}

describe('QuotationService', () => {
  let service: QuotationService

  beforeEach(() => {
    jest.clearAllMocks()
    service = new QuotationService(mockSupabase as any)
  })

  describe('createQuotation', () => {
    it('should create quotation with valid data', async () => {
      const quotationData = {
        company_id: 'comp1',
        customer_id: 'cust1',
        quotation_number: 'QT-001',
        quotation_date: '2024-01-01',
        valid_until: '2024-01-31',
        items: [
          {
            product_id: 'prod1',
            quantity: 10,
            unit_price: 100,
            tax_rate: 18,
          },
        ],
      }

      mockSupabase.single.mockResolvedValue({
        data: { id: '1', ...quotationData },
        error: null,
      })

      const result = await service.createQuotation(quotationData)

      expect(result).toBeDefined()
      expect(result.quotation_number).toBe('QT-001')
      expect(mockSupabase.insert).toHaveBeenCalled()
    })

    it('should validate required fields', async () => {
      const invalidData = {
        company_id: 'comp1',
        customer_id: '',
        items: [],
      }

      await expect(
        service.createQuotation(invalidData as any)
      ).rejects.toThrow(ValidationError)
    })

    it('should validate quotation items', async () => {
      const invalidData = {
        company_id: 'comp1',
        customer_id: 'cust1',
        items: [
          {
            product_id: 'prod1',
            quantity: 0, // Invalid quantity
            unit_price: 100,
          },
        ],
      }

      await expect(
        service.createQuotation(invalidData as any)
      ).rejects.toThrow(ValidationError)
    })

    it('should validate date range', async () => {
      const invalidData = {
        company_id: 'comp1',
        customer_id: 'cust1',
        quotation_date: '2024-01-31',
        valid_until: '2024-01-01', // Valid until before quotation date
        items: [
          {
            product_id: 'prod1',
            quantity: 10,
            unit_price: 100,
          },
        ],
      }

      await expect(
        service.createQuotation(invalidData as any)
      ).rejects.toThrow(ValidationError)
    })
  })

  describe('calculateQuotationTotals', () => {
    it('should calculate totals correctly', () => {
      const items = [
        {
          product_id: 'prod1',
          quantity: 10,
          unit_price: 100,
          tax_rate: 18,
          discount_percentage: 0,
        },
        {
          product_id: 'prod2',
          quantity: 5,
          unit_price: 200,
          tax_rate: 18,
          discount_percentage: 0,
        },
      ]

      const result = service.calculateQuotationTotals(items)

      expect(result.subtotal).toBe(2000) // (10*100) + (5*200)
      expect(result.tax_amount).toBe(360) // 2000 * 0.18
      expect(result.total_amount).toBe(2360) // 2000 + 360
    })

    it('should apply item-level discounts', () => {
      const items = [
        {
          product_id: 'prod1',
          quantity: 10,
          unit_price: 100,
          tax_rate: 18,
          discount_percentage: 10,
        },
      ]

      const result = service.calculateQuotationTotals(items)

      expect(result.subtotal).toBe(900) // 1000 - 10%
      expect(result.discount_amount).toBe(100)
      expect(result.tax_amount).toBe(162) // 900 * 0.18
      expect(result.total_amount).toBe(1062)
    })

    it('should handle multiple tax rates', () => {
      const items = [
        {
          product_id: 'prod1',
          quantity: 10,
          unit_price: 100,
          tax_rate: 18,
          discount_percentage: 0,
        },
        {
          product_id: 'prod2',
          quantity: 10,
          unit_price: 100,
          tax_rate: 12,
          discount_percentage: 0,
        },
      ]

      const result = service.calculateQuotationTotals(items)

      expect(result.subtotal).toBe(2000)
      expect(result.tax_amount).toBe(300) // (1000*0.18) + (1000*0.12)
      expect(result.total_amount).toBe(2300)
    })

    it('should handle empty items', () => {
      const result = service.calculateQuotationTotals([])

      expect(result.subtotal).toBe(0)
      expect(result.tax_amount).toBe(0)
      expect(result.total_amount).toBe(0)
    })
  })

  describe('updateQuotationStatus', () => {
    it('should update status to sent', async () => {
      mockSupabase.single.mockResolvedValue({
        data: { id: '1', status: 'sent' },
        error: null,
      })

      const result = await service.updateQuotationStatus('1', 'sent')

      expect(result.status).toBe('sent')
      expect(mockSupabase.update).toHaveBeenCalledWith({ status: 'sent' })
    })

    it('should update status to accepted', async () => {
      mockSupabase.single.mockResolvedValue({
        data: { id: '1', status: 'accepted' },
        error: null,
      })

      const result = await service.updateQuotationStatus('1', 'accepted')

      expect(result.status).toBe('accepted')
    })

    it('should validate status transitions', async () => {
      // Cannot accept an expired quotation
      mockSupabase.single.mockResolvedValue({
        data: { id: '1', status: 'expired', valid_until: '2023-01-01' },
        error: null,
      })

      await expect(
        service.updateQuotationStatus('1', 'accepted')
      ).rejects.toThrow(ValidationError)
    })
  })

  describe('convertToSalesOrder', () => {
    it('should convert accepted quotation to sales order', async () => {
      const mockQuotation = {
        id: '1',
        status: 'accepted',
        customer_id: 'cust1',
        items: [
          {
            product_id: 'prod1',
            quantity: 10,
            unit_price: 100,
            tax_rate: 18,
          },
        ],
      }

      mockSupabase.single.mockResolvedValue({
        data: mockQuotation,
        error: null,
      })

      const salesOrderData = await service.convertToSalesOrder('1')

      expect(salesOrderData.customer_id).toBe('cust1')
      expect(salesOrderData.items).toEqual(mockQuotation.items)
      expect(salesOrderData.quotation_id).toBe('1')
    })

    it('should not convert non-accepted quotations', async () => {
      mockSupabase.single.mockResolvedValue({
        data: { id: '1', status: 'draft' },
        error: null,
      })

      await expect(service.convertToSalesOrder('1')).rejects.toThrow(
        ValidationError
      )
    })

    it('should not convert expired quotations', async () => {
      mockSupabase.single.mockResolvedValue({
        data: {
          id: '1',
          status: 'accepted',
          valid_until: '2023-01-01',
        },
        error: null,
      })

      await expect(service.convertToSalesOrder('1')).rejects.toThrow(
        ValidationError
      )
    })
  })

  describe('checkQuotationExpiry', () => {
    it('should identify expired quotations', () => {
      const quotation = {
        id: '1',
        valid_until: '2023-01-01',
        status: 'sent',
      }

      const isExpired = service.checkQuotationExpiry(quotation)

      expect(isExpired).toBe(true)
    })

    it('should identify valid quotations', () => {
      const futureDate = new Date()
      futureDate.setDate(futureDate.getDate() + 30)

      const quotation = {
        id: '1',
        valid_until: futureDate.toISOString(),
        status: 'sent',
      }

      const isExpired = service.checkQuotationExpiry(quotation)

      expect(isExpired).toBe(false)
    })

    it('should not check expiry for accepted quotations', () => {
      const quotation = {
        id: '1',
        valid_until: '2023-01-01',
        status: 'accepted',
      }

      const isExpired = service.checkQuotationExpiry(quotation)

      expect(isExpired).toBe(false)
    })
  })
})
