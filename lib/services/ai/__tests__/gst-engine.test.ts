/**
 * Unit tests for GST Engine
 * Tests GST calculation, classification, return generation and the (unconfigured) portal client.
 * Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 10.1, 10.2, 30.1
 */

import {
  GSTEngine,
  GSTR1Generator,
  GSTR3BGenerator,
  GSTR2AReconciliation,
  GSTPortalClient,
  ITCCalculator,
} from '../gst-engine'
import { computeGSTINCheckChar } from '@/lib/utils/gstin-validator'
import { ErrorCode } from '@/lib/utils/errors'

// BaseAIService logs to Supabase; keep it offline.
jest.mock('@/lib/supabase', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = createSupabaseMock()
  return { createClient: () => client, supabase: client, __client: client }
})

/** Build a GSTIN with a correct (or deliberately wrong) mod-36 check character. */
const gstin = (first14: string, valid = true) => {
  const check = computeGSTINCheckChar(first14)!
  const wrong = check === '0' ? '1' : '0'
  return first14 + (valid ? check : wrong)
}

const SELLER = gstin('27AAPFU0939F1Z')
const BUYER = gstin('29AABCU9603R1Z')

const sale = (overrides: Record<string, any> = {}) => ({
  type: 'sale' as const,
  sellerGSTIN: SELLER,
  hsnCode: '3401', // soap: 18%
  productDescription: 'Soap',
  taxableValue: 1000,
  invoiceNumber: 'INV/2627/000001',
  invoiceDate: new Date(2026, 4, 10),
  sellerState: '27',
  buyerState: '27',
  ...overrides,
})

describe('GSTEngine', () => {
  let engine: GSTEngine

  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    engine = new GSTEngine()
  })

  afterEach(() => jest.restoreAllMocks())

  describe('classifyTransaction', () => {
    it('should apply 0% GST to nil-rated goods', async () => {
      const classified = await engine.classifyTransaction(sale({ hsnCode: '0401', productDescription: 'Milk' }))

      expect(classified).toMatchObject({ gstRate: 0, cgst: 0, sgst: 0, igst: 0 })
    })

    it('should calculate IGST for interstate transactions', async () => {
      const classified = await engine.classifyTransaction(sale({ buyerState: '29', buyerGSTIN: BUYER }))

      expect(classified).toMatchObject({ gstRate: 18, igst: 180, cgst: 0, sgst: 0, transactionCategory: 'B2B', placeOfSupply: '29' })
    })

    it('should calculate CGST and SGST for intrastate transactions', async () => {
      const classified = await engine.classifyTransaction(sale())

      expect(classified).toMatchObject({ gstRate: 18, cgst: 90, sgst: 90, igst: 0, transactionCategory: 'B2C' })
    })

    it('should match HSN codes by their 4-digit chapter and default to 18%', async () => {
      expect((await engine.classifyTransaction(sale({ hsnCode: '04010010' }))).gstRate).toBe(0)
      expect((await engine.classifyTransaction(sale({ hsnCode: '9999' }))).gstRate).toBe(18)
    })

    it('should zero-rate exports', async () => {
      const classified = await engine.classifyTransaction(sale({ isExport: true }))

      expect(classified).toMatchObject({ transactionCategory: 'EXPORT', cgst: 0, sgst: 0, igst: 0 })
    })

    it('should apply reverse charge when an unregistered seller supplies a registered buyer', async () => {
      const classified = await engine.classifyTransaction(sale({ type: 'purchase', sellerGSTIN: '', buyerGSTIN: BUYER }))

      expect(classified.isReverseCharge).toBe(true)
    })

    it('should record classified transactions in the period log', async () => {
      await engine.classifyTransaction(sale())

      expect(engine.getTransactionLog(new Date(2026, 4, 1), new Date(2026, 4, 31))).toHaveLength(1)
      expect(engine.getTransactionLog(new Date(2026, 5, 1), new Date(2026, 5, 30))).toHaveLength(0)
      engine.clearTransactionLog()
      expect(engine.getTransactionLog(new Date(2000, 0, 1), new Date(2100, 0, 1))).toHaveLength(0)
    })
  })

  describe('validateGSTINFormat', () => {
    it('should accept a well-formed GSTIN', () => {
      expect(engine.validateGSTINFormat(SELLER)).toEqual({ valid: true })
    })

    it.each([
      ['INVALID', 'GSTIN must be 15 characters'],
      ['99AAPFU0939F1ZV', 'Invalid state code'],
      ['271APFU0939F1ZV', 'Invalid PAN format in GSTIN'],
      ['27AAPFU0939F1XV', '14th character must be Z'],
    ])('should reject %s', (value, error) => {
      expect(engine.validateGSTINFormat(value)).toEqual({ valid: false, error })
    })

    it('should reject a GSTIN with a wrong check character', () => {
      expect(engine.validateGSTINFormat(gstin('27AAPFU0939F1Z', false)).valid).toBe(false)
    })
  })
})

describe('GSTR1Generator', () => {
  let engine: GSTEngine
  let generator: GSTR1Generator

  beforeEach(() => {
    engine = new GSTEngine()
    generator = new GSTR1Generator(engine)
  })

  it('should generate GSTR-1 with B2B, B2CS and HSN sections', async () => {
    await engine.classifyTransaction(sale({ invoiceNumber: 'B2C-1' }))
    await engine.classifyTransaction(sale({ invoiceNumber: 'B2B-1', buyerGSTIN: BUYER, buyerState: '29' }))

    const gstr1 = await generator.generateGSTR1(SELLER, '052026')

    expect(gstr1.period).toBe('052026')
    expect(gstr1.b2b).toHaveLength(1)
    expect(gstr1.b2b[0].invoices[0]).toMatchObject({ inum: 'B2B-1', idt: '10-05-2026', val: 1180, pos: '29', rchrg: 'N' })
    expect(gstr1.b2cs).toEqual([{ pos: '27', rt: 18, typ: 'OE', txval: 1000, iamt: 0, camt: 90, samt: 90, csamt: 0 }])
    expect(gstr1.hsn).toEqual([expect.objectContaining({ hsn_sc: '3401', txval: 2000, qty: 2 })])
    expect(gstr1.exp).toEqual([])
  })

  it("should key B2B entries by the customer's GSTIN (ctin)", async () => {
    await engine.classifyTransaction(sale({ invoiceNumber: 'B2B-1', buyerGSTIN: BUYER, buyerState: '29' }))

    const gstr1 = await generator.generateGSTR1(SELLER, '052026')

    expect(gstr1.b2b[0].ctin).toBe(BUYER)
  })

  it('should reject an invalid period or seller GSTIN', async () => {
    await expect(generator.generateGSTR1(SELLER, '2026-05')).rejects.toThrow('Invalid period format. Expected MMYYYY')
    await expect(generator.generateGSTR1('BAD', '052026')).rejects.toThrow('Invalid GSTIN')
  })
})

describe('GSTR3BGenerator', () => {
  it('should net purchase ITC against outward tax', async () => {
    const engine = new GSTEngine()
    await engine.classifyTransaction(sale({ taxableValue: 10000 })) // 900 + 900 output tax
    await engine.classifyTransaction(sale({ type: 'purchase', buyerGSTIN: SELLER, taxableValue: 4000 })) // 360 + 360 ITC

    const gstr3b = await new GSTR3BGenerator(engine).generateGSTR3B(SELLER, '052026')

    expect(gstr3b.outwardSupplies).toMatchObject({ cgst: 900, sgst: 900 })
    expect(gstr3b.itcAvailable.inwardSupplies).toMatchObject({ cgst: 360, sgst: 360 })
    expect(gstr3b.taxLiability).toEqual({ igst: 0, cgst: 540, sgst: 540, cess: 0 })
  })
})

describe('ITCCalculator', () => {
  it('should calculate Input Tax Credit from purchases in the period', async () => {
    const engine = new GSTEngine()
    await engine.classifyTransaction(sale({ type: 'purchase', buyerGSTIN: SELLER, taxableValue: 1000 }))
    await engine.classifyTransaction(sale({ type: 'purchase', buyerGSTIN: SELLER, taxableValue: 500 }))
    await engine.classifyTransaction(sale({ taxableValue: 99999 })) // sales do not create ITC

    const itc = await new ITCCalculator(engine).calculateITC(SELLER, '052026')

    expect(itc.eligibleITC).toEqual({ igst: 0, cgst: 135, sgst: 135, cess: 0 })
    expect(itc.netITC).toEqual(itc.eligibleITC)
  })
})

describe('GSTR2AReconciliation', () => {
  it('should report matched, missing and mismatched invoices', async () => {
    const engine = new GSTEngine()
    const supplier = BUYER
    const purchase = (inum: string, totalValue: number) =>
      ({ gstin: supplier, invoiceNumber: inum, invoiceDate: new Date(2026, 4, 1), totalValue, igst: 0, cgst: 90, sgst: 90 }) as any
    const item = { num: 1, itm_det: { rt: 18, txval: 1000, iamt: 0, camt: 90, samt: 90, csamt: 0 } }

    const report = await new GSTR2AReconciliation(engine).reconcileGSTR2A(
      SELLER,
      '052026',
      {
        gstin: SELLER,
        period: '052026',
        b2b: [{
          ctin: supplier,
          invoices: [
            { inum: 'A', idt: '01-05-2026', val: 1180, pos: '27', rchrg: 'N', inv_typ: 'R', items: [item] },
            { inum: 'B', idt: '01-05-2026', val: 2000, pos: '27', rchrg: 'N', inv_typ: 'R', items: [item] },
            { inum: 'C', idt: '01-05-2026', val: 500, pos: '27', rchrg: 'N', inv_typ: 'R', items: [item] },
          ],
        }],
        b2ba: [],
        cdn: [],
        cdna: [],
      },
      [purchase('A', 1180), purchase('B', 1500), purchase('D', 700)]
    )

    expect(report.totalMatched).toBe(1)
    expect(report.mismatches.map(m => [m.invoiceNumber, m.type])).toEqual([
      ['B', 'value_mismatch'],
      ['C', 'missing_in_books'],
      ['D', 'missing_in_gstr2a'],
    ])
  })
})

describe('GSTPortalClient (not configured)', () => {
  const client = new GSTPortalClient()

  it.each([
    ['authenticate', () => client.authenticate(SELLER, 'u', 'p')],
    ['verifyOTP', () => client.verifyOTP(SELLER, '123456')],
    ['fileGSTR1', () => client.fileGSTR1({} as any)],
    ['fileGSTR3B', () => client.fileGSTR3B({} as any)],
    ['fetchGSTR2A', () => client.fetchGSTR2A(SELLER, '052026')],
  ])('%s fails with NOT_CONFIGURED instead of fabricating a result', async (_name, call) => {
    await expect(call()).rejects.toMatchObject({ code: ErrorCode.NOT_CONFIGURED, statusCode: 503 })
  })

  it('validateGSTIN only checks structure and reports the registration as unverified', async () => {
    const result = await client.validateGSTIN(SELLER)

    expect(result).toMatchObject({ gstin: SELLER, valid: true, active: false, state: 'Maharashtra' })
    expect(result.error).toContain('not verified')
    expect(result.businessName).toBeUndefined()
  })

  it('validateGSTIN rejects malformed GSTINs', async () => {
    await expect(client.validateGSTIN('BAD')).resolves.toMatchObject({ valid: false, error: 'GSTIN must be 15 characters' })
  })
})
