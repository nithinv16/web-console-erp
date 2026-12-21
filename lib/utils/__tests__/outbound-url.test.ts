import {
  isBlockedAddress,
  isBlockedHostname,
  parseIPv6,
  checkOutboundUrlSyntax,
  assertSafeOutboundUrl,
  UnsafeUrlError,
} from '../outbound-url'

describe('IP range classification', () => {
  it.each([
    '10.0.0.1',
    '10.255.255.255',
    '172.16.0.1',
    '172.31.255.254',
    '192.168.1.10',
    '127.0.0.1',
    '127.10.0.1',
    '169.254.169.254', // cloud metadata
    '100.64.0.1', // CGNAT
    '100.127.255.255',
    '0.0.0.0',
    '224.0.0.1',
    '255.255.255.255',
  ])('blocks IPv4 %s', (ip) => {
    expect(isBlockedAddress(ip)).toBe(true)
  })

  it.each(['8.8.8.8', '1.1.1.1', '172.15.255.255', '172.32.0.1', '100.63.255.255', '100.128.0.1', '13.235.1.1'])(
    'allows public IPv4 %s',
    (ip) => {
      expect(isBlockedAddress(ip)).toBe(false)
    }
  )

  it.each([
    '::1',
    '::',
    'fc00::1',
    'fd12:3456:789a::1',
    'fe80::1',
    'febf::1',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:169.254.169.254',
    '::ffff:10.0.0.1',
    '64:ff9b::a9fe:a9fe', // NAT64 of 169.254.169.254
    '[::1]',
  ])('blocks IPv6 %s', (ip) => {
    expect(isBlockedAddress(ip)).toBe(true)
  })

  it.each(['2606:4700:4700::1111', '2001:4860:4860::8888', '::ffff:8.8.8.8'])('allows public IPv6 %s', (ip) => {
    expect(isBlockedAddress(ip)).toBe(false)
  })

  it('treats unparseable input as blocked', () => {
    expect(isBlockedAddress('not-an-ip')).toBe(true)
    expect(isBlockedAddress('999.1.1.1')).toBe(true)
  })

  it('parses compressed IPv6 into 8 groups', () => {
    expect(parseIPv6('2001:db8::1')).toEqual([0x2001, 0xdb8, 0, 0, 0, 0, 0, 1])
    expect(parseIPv6('::ffff:1.2.3.4')).toEqual([0, 0, 0, 0, 0, 0xffff, 0x0102, 0x0304])
    expect(parseIPv6('1:2:3:4:5:6:7:8:9')).toBeNull()
  })
})

describe('hostname rules', () => {
  it.each(['localhost', 'LOCALHOST', 'app.localhost', 'printer.local', 'metadata.google.internal', 'intranet'])(
    'blocks %s',
    (h) => {
      expect(isBlockedHostname(h)).toBe(true)
    }
  )

  it.each(['hooks.slack.com', 'example.com', 'api.razorpay.com'])('allows %s', (h) => {
    expect(isBlockedHostname(h)).toBe(false)
  })
})

describe('checkOutboundUrlSyntax', () => {
  const prevEnv = process.env.NODE_ENV
  afterEach(() => {
    ;(process.env as any).NODE_ENV = prevEnv
  })

  it('accepts a public https URL', () => {
    expect(checkOutboundUrlSyntax('https://hooks.slack.com/services/x').hostname).toBe('hooks.slack.com')
  })

  it('rejects http outside development', () => {
    ;(process.env as any).NODE_ENV = 'production'
    expect(() => checkOutboundUrlSyntax('http://example.com/hook')).toThrow(UnsafeUrlError)
  })

  it('allows http in development', () => {
    ;(process.env as any).NODE_ENV = 'development'
    expect(checkOutboundUrlSyntax('http://example.com/hook').protocol).toBe('http:')
  })

  it.each([
    'https://127.0.0.1/',
    'https://169.254.169.254/latest/meta-data/',
    'https://[::1]/',
    'https://[::ffff:10.0.0.1]/',
    'https://0x7f.0.0.1/', // WHATWG URL normalises to 127.0.0.1
    'https://2130706433/', // decimal 127.0.0.1
    'https://localhost/',
    'https://user:pass@example.com/',
    'ftp://example.com/',
    'file:///etc/passwd',
    'not a url',
  ])('rejects %s', (url) => {
    expect(() => checkOutboundUrlSyntax(url)).toThrow(UnsafeUrlError)
  })

  it('assertSafeOutboundUrl with skipDns applies the same rules', async () => {
    await expect(assertSafeOutboundUrl('https://10.1.2.3/', { skipDns: true })).rejects.toThrow(UnsafeUrlError)
    await expect(assertSafeOutboundUrl('https://example.com/', { skipDns: true })).resolves.toBeInstanceOf(URL)
  })
})
