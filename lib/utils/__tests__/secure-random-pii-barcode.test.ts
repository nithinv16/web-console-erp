import { randomToken, randomUUID, randomDigits, randomInt, safeFileExtension } from '../secure-random'
import { maskPAN, maskEmail, maskPhone } from '../pii'
import { computeEAN13CheckDigit, generateTestBarcode, validateBarcode } from '@/utils/barcode'

describe('secure-random', () => {
  it('randomToken is 256-bit base64url', () => {
    const t = randomToken()
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(randomToken()).not.toBe(t)
  })

  it('randomUUID is v4', () => {
    expect(randomUUID()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('randomDigits / randomInt stay in range', () => {
    expect(randomDigits(20)).toMatch(/^\d{20}$/)
    for (let i = 0; i < 200; i++) {
      const n = randomInt(7)
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThan(7)
    }
  })

  it('safeFileExtension only keeps short alphanumerics', () => {
    expect(safeFileExtension('invoice.PDF')).toBe('pdf')
    expect(safeFileExtension('a.b/../../etc')).toBe('bin')
    expect(safeFileExtension('noext')).toBe('bin')
    expect(safeFileExtension('x.verylongextension')).toBe('bin')
  })
})

describe('pii masking', () => {
  it('masks PAN as ABCDE****F', () => {
    expect(maskPAN('ABCDE1234F')).toBe('ABCDE****F')
    expect(maskPAN('abcde1234f')).toBe('ABCDE****F')
    expect(maskPAN('garbage')).toBe('*******')
    expect(maskPAN(undefined)).toBe('')
  })

  it('masks email and phone', () => {
    expect(maskEmail('ravi.kumar@example.com')).toBe('r***@example.com')
    expect(maskPhone('+91 98765 43210')).toBe('******3210')
  })
})

describe('barcode', () => {
  it('computes EAN-13 check digits', () => {
    expect(computeEAN13CheckDigit('400638133393')).toBe(1) // 4006381333931
    expect(computeEAN13CheckDigit('890100000000')).toBe(2)
    expect(() => computeEAN13CheckDigit('123')).toThrow()
  })

  it('generates valid in-store codes', () => {
    for (const format of ['EAN-13', 'EAN-8', 'UPC-A']) {
      const code = generateTestBarcode(format)
      expect(code.startsWith('2')).toBe(true)
      expect(validateBarcode(code, format)).toBe(true)
    }
  })
})
