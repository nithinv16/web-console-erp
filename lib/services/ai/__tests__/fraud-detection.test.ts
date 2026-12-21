/**
 * Unit tests for Fraud Detection
 * Tests anomaly detection, GSTIN validation, and suspicious pattern identification
 * Requirements: 12.1, 12.2, 12.3, 12.4, 12.5
 */

import type { SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'
import { FraudDetection } from '../fraud-detection'

jest.mock('@/lib/supabase', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = createSupabaseMock()
  return { createClient: () => client, supabase: client, __client: client }
})

const db: SupabaseMock = (jest.requireMock('@/lib/supabase') as any).__client

const at = (hour: number) => {
  const d = new Date('2024-01-01T00:00:00')
  d.setHours(hour)
  return d
}

describe('FraudDetection', () => {
  let service: FraudDetection

  beforeEach(() => {
    db.reset()
    service = new FraudDetection()
  })

  describe('analyzeTransaction', () => {
    it('should detect duplicate invoice numbers', async () => {
      db.setTable('invoices', { data: [{ id: 'txn-0', invoice_number: 'INV-001' }] })

      const alert = await service.analyzeTransaction({
        id: 'txn-1',
        type: 'sale',
        invoiceNumber: 'INV-001',
        amount: 1000,
        timestamp: at(14),
      })

      expect(alert?.alertType).toBe('duplicate_invoice')
      expect(alert?.severity).toBe('critical')
      expect(alert?.transactionId).toBe('txn-1')
      const q = db.queriesFor('invoices')[0]
      expect(q.filters).toEqual([
        { method: 'eq', args: ['invoice_number', 'INV-001'] },
        { method: 'neq', args: ['id', 'txn-1'] },
      ])
    })

    it('should detect unusual discounts', async () => {
      const alert = await service.analyzeTransaction({
        id: 'txn-1',
        type: 'sale',
        amount: 400,
        discount: 600, // 60% of the gross amount
        timestamp: at(14),
      })

      expect(alert?.alertType).toBe('unusual_discount')
      expect(alert?.severity).toBe('high')
    })

    it('should detect irregular timing', async () => {
      const alert = await service.analyzeTransaction({ id: 'txn-1', type: 'sale', amount: 5000, timestamp: at(3) })

      expect(alert?.alertType).toBe('irregular_timing')
    })

    it('should flag rounded amounts with a low score', async () => {
      const alert = await service.analyzeTransaction({ id: 'txn-1', type: 'sale', amount: 50000, timestamp: at(14) })

      expect(alert).toMatchObject({ alertType: 'rounded_amounts', severity: 'low', riskScore: 40 })
    })

    it('should report the highest-risk finding when several apply', async () => {
      const alert = await service.analyzeTransaction({
        id: 'txn-1',
        type: 'sale',
        amount: 20000,
        discount: 30000,
        timestamp: at(2),
      })

      expect(alert?.alertType).toBe('unusual_discount')
    })

    it('should pass normal transactions', async () => {
      db.setTable('invoices', { data: [] })

      const alert = await service.analyzeTransaction({
        id: 'txn-1',
        type: 'sale',
        invoiceNumber: 'INV-001',
        amount: 1234.56,
        discount: 50,
        timestamp: at(14),
      })

      expect(alert).toBeNull()
    })
  })

  describe('validateGSTIN', () => {
    it('should accept a well-formed GSTIN but mark it unverified (no GST portal lookup)', async () => {
      db.setTable('fake_gstins', { data: [] })

      const result = await service.validateGSTIN('27AAPFU0939F1ZV')

      expect(result).toMatchObject({ valid: true, risk: 'low', status: 'unverified' })
      expect(result.reasons[0]).toContain('registration not verified')
      // must not invent registration details
      expect(result).not.toHaveProperty('legalName')
    })

    it('should detect fake GSTIN patterns', async () => {
      const result = await service.validateGSTIN('00ABCDE1234F1Z5') // state code 00

      expect(result.valid).toBe(false)
      expect(result.risk).toBe('critical')
      expect(result.reasons).toContain('GSTIN matches known fake pattern')
    })

    it('should reject invalid state codes', async () => {
      const result = await service.validateGSTIN('45ABCDE1234F1Z5')

      expect(result).toMatchObject({ valid: false, risk: 'high', reasons: ['Invalid state code: 45'] })
    })

    it('should reject invalid GSTIN format', async () => {
      const result = await service.validateGSTIN('INVALID')

      expect(result).toMatchObject({ valid: false, risk: 'high', reasons: ['Invalid GSTIN format'] })
    })

    it('should reject GSTINs on the known-fake list', async () => {
      db.setTable('fake_gstins', { data: { gstin: '27AAPFU0939F1ZV', reason: 'reported' } })

      const result = await service.validateGSTIN('27AAPFU0939F1ZV')

      expect(result).toMatchObject({ valid: false, risk: 'critical' })
      expect(result.reasons).toEqual(['Known fake GSTIN: reported'])
    })
  })

  describe('detectInventoryShrinkage', () => {
    it('should identify products whose counted stock is below the expected stock', async () => {
      db.setTable('inventory_transactions', {
        data: [
          { product_id: 'p1', type: 'in', quantity: 100, products: { name: 'Rice', cost_price: 1000 } },
          { product_id: 'p1', type: 'out', quantity: 0 },
          { product_id: 'p2', type: 'in', quantity: 50, products: { name: 'Dal', cost_price: 10 } },
        ],
      })
      db.setTable('inventory', { data: [{ product_id: 'p1', quantity: 85 }, { product_id: 'p2', quantity: 50 }] })
      db.setTable('warehouses', { data: { name: 'Main' } })

      const report = await service.detectInventoryShrinkage('warehouse-1', new Date('2024-01-01'), new Date('2024-01-31'))

      expect(report.warehouseName).toBe('Main')
      expect(report.totalShrinkage).toBe(15)
      expect(report.shrinkageValue).toBe(15000)
      expect(report.affectedProducts).toEqual([
        { productId: 'p1', productName: 'Rice', expectedQuantity: 100, actualQuantity: 85, shrinkage: 15, value: 15000 },
      ])
      expect(report.shrinkagePercentage).toBeCloseTo(10)
      expect(report.suspiciousPatterns).toEqual(['High shrinkage rate: 10.00%', '1 high-value products affected'])
      expect(report.riskScore).toBe(35) // >5% (25) + >10k value (10)
      const q = db.queriesFor('inventory_transactions')[0]
      expect(q.filters.map(f => f.method)).toEqual(['eq', 'gte', 'lte'])
    })

    it('should report zero shrinkage without movements', async () => {
      const report = await service.detectInventoryShrinkage('warehouse-1', new Date('2024-01-01'), new Date('2024-01-31'))

      expect(report).toMatchObject({ totalShrinkage: 0, shrinkagePercentage: 0, riskScore: 0, warehouseName: 'Unknown Warehouse' })
    })
  })

  describe('detectEmployeeFraud', () => {
    it('should return no alerts without transactions', async () => {
      db.setTable('transactions', { data: [] })

      await expect(service.detectEmployeeFraud('employee-1')).resolves.toEqual([])
    })

    it('should flag an employee processing many refunds', async () => {
      const refunds = Array.from({ length: 6 }, (_, i) => ({
        id: `r${i}`,
        type: 'refund',
        amount: 500,
        employee_id: 'employee-1',
        created_at: new Date().toISOString(),
      }))
      db.setTable('transactions', { data: refunds })

      const alerts = await service.detectEmployeeFraud('employee-1')

      expect(alerts.map(a => a.alertType)).toContain('rapid_refunds')
      expect(db.queriesFor('transactions')[0].filters[0]).toEqual({ method: 'eq', args: ['employee_id', 'employee-1'] })
    })
  })

  describe('identifySuspiciousPatterns', () => {
    it('should detect frequent returns, payment defaults and address changes', async () => {
      db.setTable('transactions', {
        data: Array.from({ length: 6 }, (_, i) => ({ id: `r${i}`, type: 'return', amount: 1000 + i * 100 })),
      })
      db.setTable('invoices', { data: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }] })
      db.setTable('address_history', { data: [{ id: 1 }, { id: 2 }, { id: 3 }] })

      const patterns = await service.identifySuspiciousPatterns('customer-1', 'customer')

      expect(patterns).toEqual([
        'Frequent returns: 6 in 90 days',
        'Multiple payment defaults: 4 overdue invoices',
        'Frequent address changes: 3 in 90 days',
      ])
    })

    it('should query suppliers by supplier_id and skip the invoice check', async () => {
      db.setTable('transactions', { data: [{ id: 't', type: 'purchase', amount: 10 }] })

      await service.identifySuspiciousPatterns('supplier-1', 'supplier')

      expect(db.queriesFor('transactions')[0].filters[0]).toEqual({ method: 'eq', args: ['supplier_id', 'supplier-1'] })
      expect(db.queriesFor('invoices')).toHaveLength(0)
    })
  })

  describe('monitorRefunds', () => {
    it('should return an empty analysis when there are no refunds', async () => {
      const start = new Date('2024-01-01')
      const end = new Date('2024-01-31')

      const analysis = await service.monitorRefunds(start, end)

      expect(analysis).toMatchObject({ totalRefunds: 0, totalRefundAmount: 0, suspiciousRefunds: [] })
    })
  })
})
