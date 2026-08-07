// @ts-nocheck
/**
 * Unit tests for Credit Risk AI
 * Tests credit scoring, payment prediction, and risk assessment
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6
 */

import { CreditRiskAI } from '../credit-risk-ai'

const mockSupabase = {
  from: jest.fn(),
  rpc: jest.fn(),
} as any

describe('CreditRiskAI', () => {
  let service: CreditRiskAI

  beforeEach(() => {
    jest.clearAllMocks()
    service = new CreditRiskAI(mockSupabase)
  })

  describe('calculateCreditScore', () => {
    it('should calculate credit score based on payment history', async () => {
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockResolvedValue({
            data: [
              { invoice_date: '2024-01-01', due_date: '2024-01-31', payment_date: '2024-01-30', amount: 1000 },
              { invoice_date: '2024-02-01', due_date: '2024-02-28', payment_date: '2024-02-27', amount: 1500 },
              { invoice_date: '2024-03-01', due_date: '2024-03-31', payment_date: '2024-03-29', amount: 2000 },
            ],
            error: null,
          }),
        }),
      })

      const score = await service.calculateCreditScore('customer-1')

      expect(score.score).toBeGreaterThanOrEqual(0)
      expect(score.score).toBeLessThanOrEqual(100)
      expect(score.riskLevel).toMatch(/low|medium|high|critical/)
      expect(score.paymentBehavior).toMatch(/excellent|good|average|poor/)
    })

    it('should assign low score for poor payment history', async () => {
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockResolvedValue({
            data: [
              { invoice_date: '2024-01-01', due_date: '2024-01-31', payment_date: '2024-02-15', amount: 1000 },
              { invoice_date: '2024-02-01', due_date: '2024-02-28', payment_date: '2024-03-20', amount: 1500 },
              { invoice_date: '2024-03-01', due_date: '2024-03-31', payment_date: null, amount: 2000 },
            ],
            error: null,
          }),
        }),
      })

      const score = await service.calculateCreditScore('customer-1')

      expect(score.score).toBeLessThan(50)
      expect(score.riskLevel).toMatch(/high|critical/)
    })
  })

  describe('predictPaymentDelay', () => {
    it('should predict payment delay with confidence', async () => {
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockResolvedValue({
            data: {
              id: 'inv-1',
              customer_id: 'customer-1',
              amount: 1000,
              due_date: '2024-12-31',
            },
            error: null,
          }),
        }),
      })

      const prediction = await service.predictPaymentDelay('inv-1')

      expect(prediction.predictedPaymentDate).toBeDefined()
      expect(prediction.delayProbability).toBeGreaterThanOrEqual(0)
      expect(prediction.delayProbability).toBeLessThanOrEqual(1)
      expect(prediction.confidence).toBeGreaterThanOrEqual(0)
      expect(prediction.confidence).toBeLessThanOrEqual(1)
    })
  })

  describe('checkCreditLimit', () => {
    it('should approve order within credit limit', async () => {
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockResolvedValue({
            data: {
              id: 'customer-1',
              credit_limit: 10000,
              outstanding_amount: 5000,
            },
            error: null,
          }),
        }),
      })

      const result = await service.checkCreditLimit('customer-1', 3000)

      expect(result.approved).toBe(true)
      expect(result.availableCredit).toBe(5000)
    })

    it('should reject order exceeding credit limit', async () => {
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockResolvedValue({
            data: {
              id: 'customer-1',
              credit_limit: 10000,
              outstanding_amount: 8000,
            },
            error: null,
          }),
        }),
      })

      const result = await service.checkCreditLimit('customer-1', 5000)

      expect(result.approved).toBe(false)
      expect(result.reason).toContain('credit limit')
    })
  })

  describe('prioritizeCollections', () => {
    it('should prioritize invoices by amount, aging, and recovery probability', async () => {
      const invoices = [
        { id: 'inv-1', amount: 1000, days_overdue: 10, customer_id: 'c1' },
        { id: 'inv-2', amount: 5000, days_overdue: 30, customer_id: 'c2' },
        { id: 'inv-3', amount: 2000, days_overdue: 5, customer_id: 'c3' },
      ]

      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockResolvedValue({
          data: invoices,
          error: null,
        }),
      })

      const prioritized = await service.prioritizeCollections(invoices)

      expect(prioritized).toBeDefined()
      expect(Array.isArray(prioritized)).toBe(true)
      expect(prioritized.length).toBe(3)
      // Highest priority should be high amount + high aging
      expect(prioritized[0].id).toBe('inv-2')
    })
  })

  describe('calculateDSO', () => {
    it('should calculate Days Sales Outstanding', async () => {
      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockResolvedValue({
            data: [
              { amount: 1000, invoice_date: '2024-01-01', payment_date: '2024-01-31' },
              { amount: 2000, invoice_date: '2024-02-01', payment_date: '2024-03-02' },
            ],
            error: null,
          }),
        }),
      })

      const dso = await service.calculateDSO('customer-1')

      expect(dso).toBeGreaterThan(0)
      expect(dso).toBeLessThan(365)
    })
  })
})
