import {
  computeGSTINCheckChar,
  isValidGSTINChecksum,
  isStructurallyValidGSTIN,
  validateGSTIN,
} from '../gstin-validator'

// Publicly listed GSTINs used as checksum fixtures.
const VALID = ['27AAACR5055K1Z7', '27AAPFU0939F1ZV', '24AAACC1206D1ZM']

describe('GSTIN mod-36 checksum', () => {
  it.each(VALID)('accepts %s', (gstin) => {
    expect(computeGSTINCheckChar(gstin.slice(0, 14))).toBe(gstin[14])
    expect(isValidGSTINChecksum(gstin)).toBe(true)
    expect(isStructurallyValidGSTIN(gstin)).toBe(true)
  })

  it('rejects a wrong check character', () => {
    const bad = VALID[0].slice(0, 14) + (VALID[0][14] === 'A' ? 'B' : 'A')
    expect(isValidGSTINChecksum(bad)).toBe(false)
    expect(isStructurallyValidGSTIN(bad)).toBe(false)
  })

  it('detects a single transposed character in the body', () => {
    const g = VALID[1]
    const swapped = g.slice(0, 4) + g[5] + g[4] + g.slice(6) // PF -> FP
    expect(isValidGSTINChecksum(swapped)).toBe(false)
  })

  it('returns null for invalid characters or length', () => {
    expect(computeGSTINCheckChar('27AAACR5055K1')).toBeNull()
    expect(computeGSTINCheckChar('27AAACR5055K1#')).toBeNull()
    expect(isValidGSTINChecksum('')).toBe(false)
    expect(isValidGSTINChecksum(null as unknown as string)).toBe(false)
  })

  it('is case-insensitive', () => {
    expect(isValidGSTINChecksum(VALID[0].toLowerCase())).toBe(true)
  })
})

describe('GSTIN structure', () => {
  const withState = (state: string) => {
    const body = state + VALID[0].slice(2, 14)
    return body + computeGSTINCheckChar(body)
  }

  it('accepts state codes 38 (Ladakh) and 97 (Other Territory)', () => {
    expect(isStructurallyValidGSTIN(withState('38'))).toBe(true)
    expect(isStructurallyValidGSTIN(withState('97'))).toBe(true)
  })

  it('rejects unknown state codes even with a correct checksum', () => {
    expect(isStructurallyValidGSTIN(withState('00'))).toBe(false)
    expect(isStructurallyValidGSTIN(withState('39'))).toBe(false)
    expect(isStructurallyValidGSTIN(withState('99'))).toBe(false)
  })

  it('rejects a bad embedded PAN or missing Z', () => {
    const noZ = VALID[0].slice(0, 13) + 'X'
    const noZBody = noZ.slice(0, 14)
    expect(isStructurallyValidGSTIN(noZBody + computeGSTINCheckChar(noZBody))).toBe(false)
    const badPan = '271234567890' + VALID[0].slice(12, 14)
    expect(isStructurallyValidGSTIN(badPan + computeGSTINCheckChar(badPan))).toBe(false)
  })

  it('validateGSTIN reports checksum failures and tolerates null input', () => {
    const bad = VALID[0].slice(0, 14) + (VALID[0][14] === 'A' ? 'B' : 'A')
    expect(validateGSTIN(bad).valid).toBe(false)
    expect(validateGSTIN(bad).errors).toContain('Invalid checksum')
    expect(validateGSTIN(null as unknown as string).valid).toBe(false)
    expect(validateGSTIN(VALID[0]).valid).toBe(true)
  })
})
