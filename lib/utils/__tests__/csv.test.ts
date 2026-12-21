import { neutralizeFormula, escapeCsvValue, buildCsv } from '../csv'

describe('neutralizeFormula', () => {
  it.each(['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\tx', '\rx', '=HYPERLINK("http://evil","x")'])(
    'prefixes a quote for %p',
    (v) => {
      expect(neutralizeFormula(v)).toBe(`'${v}`)
    }
  )

  it.each(['hello', '', '12.50', '-1250.50', '+5', 'a=b'])('leaves %p alone', (v) => {
    expect(neutralizeFormula(v)).toBe(v)
  })
})

describe('escapeCsvValue', () => {
  it('quotes and neutralises formula strings', () => {
    expect(escapeCsvValue('=cmd|\'/c calc\'!A1')).toBe(`"'=cmd|'/c calc'!A1"`)
  })

  it('escapes embedded quotes and keeps delimiters inside quotes', () => {
    expect(escapeCsvValue('a "b", c')).toBe('"a ""b"", c"')
  })

  it('keeps negative numbers numeric', () => {
    expect(escapeCsvValue(-500)).toBe('"-500"')
    expect(escapeCsvValue('-500.25')).toBe('"-500.25"')
  })

  it('renders null/undefined as empty', () => {
    expect(escapeCsvValue(null)).toBe('""')
    expect(escapeCsvValue(undefined)).toBe('""')
  })

  it('buildCsv emits BOM + CRLF rows', () => {
    expect(buildCsv([['a', '=b'], [1, 2]])).toBe('\uFEFF"a","\'=b"\r\n"1","2"')
    expect(buildCsv([['x']], { bom: false })).toBe('"x"')
  })
})
