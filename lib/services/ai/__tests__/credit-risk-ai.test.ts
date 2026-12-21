/**
 * Unit tests for Credit Risk AI
 * Tests credit scoring, payment prediction, and risk assessment.
 * Invoices are served from an in-memory table (see supabase-mock `rows`), so the
 * service's filters (customer, company, payment status, date window) are exercised.
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6
 */

import type { SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'
import { CreditRiskAI } from '../credit-risk-ai'

jest.mock('@/lib/supabase', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = createSupabaseMock()
  return { createClient: () => client, supabase: client, __client: client }
})

const db: SupabaseMock = (jest.requireMock('@/lib/supabase') as any).__client

const COMPANY = 'company-1'
const DAY = 24 * 60 * 60 * 1000
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString()

let seq = 0
/** An invoice issued `issuedDaysAgo` days ago, due 30 days later, paid `paidAfterDue` days after due (null = unpaid). */
const invoice = (issuedDaysAgo: number, paidAfterDue: number | null, overrides: Record<string, any> = {}) => {
  seq += 1
  const due = issuedDaysAgo - 30
  return {
    id: `inv-${seq}`,
    customer_id: 'customer-1',
    company_id: COMPANY,
    status: 'sent',
    invoice_date: daysAgo(issuedDaysAgo),
    due_date: daysAgo(due),
    paid_date: paidAfterDue === null ? null : daysAgo(due - paidAfterDue),
    payment_status: paidAfterDue === null ? 'pending' : 'paid',
    total_amount: 10000,
    ...overrides,
  }
}

describe('CreditRiskAI', () => {
  let service: CreditRiskAI

  beforeEach(() => {
    db.reset()
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    jest.spyOn(console, 'error').mockImplementation(() => {})
    service = new CreditRiskAI()
  })

  afterEach(() => jest.restoreAllMocks())

  describe('calculateCreditScore', () => {
    it('should score a customer who pays on time as low/medium risk', async () => {
      db.setRows('invoices', [invoice(400, -2), invoice(300, -1), invoice(200, 0), invoice(100, -3)])

      const score = await service.calculateCreditScore('customer-1', COMPANY)

      expect(score.score).toBeGreaterThanOrEqual(50)
      expect(score.score).toBeLessThanOrEqual(100)
      expect(score.riskLevel).toMatch(/low|medium/)
      expect(score.factors.paymentHistoryScore).toBe(100)
      expect(score.defaultProbability).toBeGreaterThanOrEqual(0)
      expect(score.defaultProbability).toBeLessThanOrEqual(1)
    })

    it('should assign low score for poor payment history', async () => {
      db.setRows('invoices', [invoice(500, 45), invoice(400, 60), invoice(300, 75), invoice(60, null)])

      const score = await service.calculateCreditScore('customer-1', COMPANY)

      expect(score.score).toBeLessThan(50)
      expect(score.riskLevel).toMatch(/high|critical/)
      expect(score.paymentBehavior).toBe('poor')
    })

    it('should only use the requested customer and company', async () => {
      db.setRows('invoices', [
        invoice(100, -1),
        invoice(100, 90, { customer_id: 'someone-else' }),
        invoice(100, 90, { company_id: 'other-company' }),
      ])

      const score = await service.calculateCreditScore('customer-1', COMPANY)

      expect(score.factors.paymentHistoryScore).toBe(100)
    })

    it('should give new customers a neutral default score', async () => {
      db.setRows('invoices', [])

      const score = await service.calculateCreditScore('new-customer', COMPANY)

      expect(score).toMatchObject({ score: 50, riskLevel: 'medium', recommendedCreditLimit: 25000, paymentBehavior: 'average' })
    })

    it('should produce a finite score when no invoice has been paid yet', async () => {
      db.setRows('invoices', [invoice(90, null), invoice(60, null)])

      const score = await service.calculateCreditScore('customer-1', COMPANY)

      expect(Number.isFinite(score.score)).toBe(true)
      expect(Number.isFinite(score.recommendedCreditLimit)).toBe(true)
    })
  })

  describe('predictPaymentDelay', () => {
    it('should predict payment delay with confidence', async () => {
      const open = invoice(10, null, { id: 'inv-open', total_amount: 20000 })
      db.setRows('invoices', [invoice(300, 10), invoice(200, 0), invoice(100, 20), open])

      const prediction = await service.predictPaymentDelay('inv-open', COMPANY)

      expect(prediction.invoiceId).toBe('inv-open')
      expect(prediction.predictedPaymentDate).toBeInstanceOf(Date)
      expect(prediction.predictedPaymentDate.getTime()).toBeGreaterThanOrEqual(new Date(open.due_date).getTime())
      expect(prediction.delayProbability).toBeGreaterThanOrEqual(0)
      expect(prediction.delayProbability).toBeLessThanOrEqual(1)
      expect(prediction.confidence).toBeGreaterThanOrEqual(0)
      expect(prediction.confidence).toBeLessThanOrEqual(1)
      // average delay 10 days, invoice larger than average => x1.2
      expect(prediction.expectedDelay).toBe(12)
    })

    it('should fail (not invent a prediction) for an unknown invoice', async () => {
      db.setRows('invoices', [])

      await expect(service.predictPaymentDelay('missing', COMPANY)).rejects.toMatchObject({
        code: 'FALLBACK_FAILED',
      })
    })
  })

  describe('checkCreditLimit', () => {
    it('should approve an order within the available credit', async () => {
      db.setRows('invoices', [invoice(400, -2), invoice(300, -1), invoice(200, 0), invoice(10, null, { total_amount: 5000 })])

      const result = await service.checkCreditLimit('customer-1', 3000, COMPANY)

      expect(result.currentOutstanding).toBe(5000)
      expect(result.availableCredit).toBe(result.creditLimit - 5000)
      expect(result.approved).toBe(true)
      expect(result.reason).toBeUndefined()
    })

    it('should reject an order exceeding the available credit', async () => {
      db.setRows('invoices', [invoice(400, -2), invoice(10, null, { total_amount: 5000 })])

      const result = await service.checkCreditLimit('customer-1', 10_000_000, COMPANY)

      expect(result.approved).toBe(false)
      expect(result.reason).toContain('Insufficient credit')
    })
  })

  describe('recommendCreditTerms', () => {
    it('should give new customers 30-day terms and flag large orders for approval', async () => {
      db.setRows('invoices', [])

      const terms = await service.recommendCreditTerms('new-customer', 30000, COMPANY)

      expect(terms).toEqual({
        creditLimit: 25000,
        paymentDays: 30,
        earlyPaymentDiscount: 1.5,
        latePaymentPenalty: 1.5,
        requiresApproval: true,
      })
    })
  })

  describe('prioritizeCollections', () => {
    it('should prioritise invoices by amount, aging and recovery probability', async () => {
      db.setRows('invoices', [
        invoice(40, null, { id: 'small-recent', customer_id: 'c1', total_amount: 1000 }),
        invoice(120, null, { id: 'big-old', customer_id: 'c2', total_amount: 50000 }),
        invoice(35, null, { id: 'medium-recent', customer_id: 'c3', total_amount: 2000 }),
      ])

      const prioritized = await service.prioritizeCollections(COMPANY)

      expect(prioritized).toHaveLength(3)
      expect(prioritized[0].invoiceId).toBe('big-old')
      expect(prioritized[0].daysOverdue).toBe(90)
      const priorities = prioritized.map(p => p.priority)
      expect([...priorities].sort((a, b) => b - a)).toEqual(priorities)
    })

    it('should return [] when nothing is pending', async () => {
      db.setRows('invoices', [invoice(100, 0)])

      await expect(service.prioritizeCollections(COMPANY)).resolves.toEqual([])
    })
  })

  describe('calculateDSO', () => {
    it('should calculate amount-weighted Days Sales Outstanding within the window', async () => {
      db.setRows('invoices', [
        { ...invoice(60, null), invoice_date: daysAgo(60), paid_date: daysAgo(30), total_amount: 1000 }, // 30 days
        { ...invoice(50, null), invoice_date: daysAgo(50), paid_date: daysAgo(0), total_amount: 3000 }, // 50 days
        { ...invoice(400, null), invoice_date: daysAgo(400), paid_date: daysAgo(0), total_amount: 99999 }, // outside 90d
      ])

      const dso = await service.calculateDSO('customer-1', COMPANY)

      expect(dso).toBe(45) // (30*1000 + 50*3000) / 4000
    })

    it('should be 0 without invoices', async () => {
      db.setRows('invoices', [])
      await expect(service.calculateDSO('customer-1', COMPANY)).resolves.toBe(0)
    })

    it('should classify the DSO trend and alert level', async () => {
      db.setRows('invoices', [{ ...invoice(100, null), invoice_date: daysAgo(80), paid_date: null }])

      const metrics = await service.getDSOMetrics('customer-1', COMPANY)

      expect(metrics).toMatchObject({ currentDSO: 80, previousDSO: 80, trend: 'stable', alertLevel: 'warning', industryBenchmark: 52 })
    })
  })

  describe('identifyDefaultRisk', () => {
    it('should list non-low-risk customers with outstanding amounts, riskiest first', async () => {
      db.setTable('customers', {
        data: [{ id: 'new-customer', name: 'New Co', invoices: [{ total_amount: 100, payment_status: 'pending' }, { total_amount: 50, payment_status: 'pending' }] }],
      })
      db.setRows('invoices', [])

      const risky = await service.identifyDefaultRisk(COMPANY)

      expect(risky).toEqual([
        expect.objectContaining({ customerId: 'new-customer', riskLevel: 'medium', outstandingAmount: 150, recommendedAction: 'Send payment reminder. Monitor closely.' }),
      ])
    })
  })
})
