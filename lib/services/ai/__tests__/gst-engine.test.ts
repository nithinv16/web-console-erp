// @ts-nocheck
/**
 * Unit tests for GST Engine
 * Tests GST calculation, classification, and return generation
 * Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 10.1, 10.2, 30.1
 */

import { GSTEngine } from '../gst-engine'

const mockSupabase = {
  from: jest.fn(),
  rpc: jest.fn(),
} as any

describe('GSTEngine', () => {
  let service: GSTEngine

  beforeEach(() => {
    jest.clearAllMocks()
    service = new GSTEngine(mockSupabase)
  })

  describe('classifyTransaction', () => {
    it('should classify transaction with correct GST rates', async () => {
      const transaction = {
        id: 'txn-1',
        type: 'sale' as const,
        amount: 1000,
        hsnCode: '1001', // Wheat - 0% GST
        sellerState: 'MH',
        buyerState: 'MH',
      }

      const classified = await service.classifyTransaction(transaction)

      expect(classified.gstRate).toBe(0)
      expect(classified.cgst).toBe(0)
      expect(classified.sgst).toBe(0)
      expect(classified.igst).toBe(0)
    })

    it('should calculate IGST for interstate transactions', async () => {
      const transaction = {
        id: 'txn-1',
        type: 'sale' as const,
        amount: 1000,
        hsnCode: '8517', // Telephones - 18% GST
        sellerState: 'MH',
        buyerState: 'DL',
      }

      const classified = await service.classifyTransaction(transaction)

      expect(classified.gstRate).toBe(18)
      expect(classified.igst).toBe(180)
      expect(classified.cgst).toBe(0)
      expect(classified.sgst).toBe(0)
    })

    it('should calculate CGST and SGST for intrastate transactions', async () => {
      const transaction = {
        id: 'txn-1',
        type: 'sale' as const,
        amount: 1000,
        hsnCode: '8517', // Telephones - 18% GST
        sellerState: 'MH',
        buyerState: 'MH',
      }

      const classified = await service.classifyTransaction(transaction)

      expect(classified.gstRate).toBe(18)
      expect(classified.cgst).toBe(90)
      expect(classified.sgst).toBe(90)
      expect(classified.igst).toBe(0)
    })
  })

  describe('validateGSTIN', () => {
    it('should validate correct GSTIN format', async () => {
      const gstin = '27AAPFU0939F1ZV'

      mockSupabase.rpc.mockResolvedValue({
        data: { valid: true, businessName: 'Test Company' },
        error: null,
      })

      const result = await service.validateGSTIN(gstin)

      expect(result.valid).toBe(true)
      expect(result.format).toBe('valid')
    })

    it('should reject invalid GSTIN format', async () => {
      const gstin = 'INVALID'

      const result = await service.validateGSTIN(gstin)

      expect(result.valid).toBe(false)
      expect(result.format).toBe('invalid')
    })

    it('should validate GSTIN checksum', async () => {
      const gstin = '27AAPFU0939F1ZV'

      const result = await service.validateGSTIN(gstin)

      expect(result.checksumValid).toBeDefined()
    })
  })

  describe('generateGSTR1', () => {
    it('should generate GSTR-1 with B2B and B2C sections', async () => {
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          gte: jest.fn().mockReturnValue({
            lte: jest.fn().mockResolvedValue({
              data: [
                {
                  invoice_number: 'INV-001',
                  invoice_date: '2024-01-15',
                  customer_gstin: '27AAPFU0939F1ZV',
                  taxable_value: 1000,
                  cgst: 90,
                  sgst: 90,
                  igst: 0,
                },
              ],
              error: null,
            }),
          }),
        }),
      })

      const gstr1 = await service.generateGSTR1('012024')

      expect(gstr1).toBeDefined()
      expect(gstr1.period).toBe('012024')
      expect(gstr1.b2b).toBeDefined()
      expect(gstr1.b2c).toBeDefined()
    })
  })

  describe('calculateITC', () => {
    it('should calculate eligible Input Tax Credit', async () => {
      const transactions = [
        {
          type: 'purchase' as const,
          taxableValue: 1000,
          cgst: 90,
          sgst: 90,
          igst: 0,
          eligible: true,
        },
        {
          type: 'purchase' as const,
          taxableValue: 500,
          cgst: 45,
          sgst: 45,
          igst: 0,
          eligible: false, // Blocked credit
        },
      ]

      const itc = await service.calculateITC(transactions)

      expect(itc.eligibleCGST).toBe(90)
      expect(itc.eligibleSGST).toBe(90)
      expect(itc.blockedCGST).toBe(45)
      expect(itc.blockedSGST).toBe(45)
    })
  })
})
