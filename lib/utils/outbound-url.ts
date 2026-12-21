/**
 * SSRF protection for server-side requests to user- or tenant-supplied URLs
 * (webhooks, alert endpoints, health probes).
 *
 * assertSafeOutboundUrl() rejects:
 *  - non-https URLs (http is allowed only when NODE_ENV === 'development')
 *  - URLs with embedded credentials
 *  - hostnames 'localhost', '*.localhost', '*.local', '*.internal'
 *  - IP literals in loopback, private, link-local (incl. cloud metadata
 *    169.254.169.254), CGNAT, unspecified, multicast, reserved and
 *    documentation ranges, for IPv4 and IPv6 (incl. IPv4-mapped IPv6)
 *  - hostnames whose DNS resolution (server-side) yields any such address
 *
 * Callers must also send the request with `redirect: 'manual'`, otherwise a
 * public URL can 30x to an internal one. safeOutboundFetch() does that.
 *
 * Residual risk: the DNS answer may change between this check and the
 * connection (DNS rebinding). Pinning the resolved address would need a
 * custom agent; this check blocks the common cases.
 */
import { ApiError, ErrorCode } from './errors'

export class UnsafeUrlError extends ApiError {
  constructor(message: string, details?: Record<string, any>) {
    super(ErrorCode.VALIDATION_ERROR, message, details, 400)
    this.name = 'UnsafeUrlError'
  }
}

// ---------------------------------------------------------------------------
// IP classification (pure)
// ---------------------------------------------------------------------------

export function parseIPv4(ip: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip)
  if (!m) return null
  const parts = m.slice(1).map(Number)
  return parts.every((p) => p >= 0 && p <= 255) ? parts : null
}

/** Parse an IPv6 address (no brackets, no zone) into 8 16-bit groups. */
export function parseIPv6(input: string): number[] | null {
  let ip = input.toLowerCase()
  if (ip.startsWith('[') && ip.endsWith(']')) ip = ip.slice(1, -1)
  const zone = ip.indexOf('%')
  if (zone >= 0) ip = ip.slice(0, zone)
  if (!/^[0-9a-f:.]+$/.test(ip) || !ip.includes(':')) return null

  // Trailing embedded IPv4 (e.g. ::ffff:127.0.0.1) -> two hex groups
  const lastColon = ip.lastIndexOf(':')
  const maybeV4 = ip.slice(lastColon + 1)
  if (maybeV4.includes('.')) {
    const v4 = parseIPv4(maybeV4)
    if (!v4) return null
    const hi = ((v4[0] << 8) | v4[1]).toString(16)
    const lo = ((v4[2] << 8) | v4[3]).toString(16)
    ip = `${ip.slice(0, lastColon + 1)}${hi}:${lo}`
  }

  const doubleColon = ip.split('::')
  if (doubleColon.length > 2) return null
  const toGroups = (s: string) => (s === '' ? [] : s.split(':'))
  const head = toGroups(doubleColon[0])
  const rest = doubleColon.length === 2 ? toGroups(doubleColon[1]) : []
  const groupsNeeded = 8
  let groups: string[]
  if (doubleColon.length === 2) {
    const fill = groupsNeeded - head.length - rest.length
    if (fill < 0) return null
    groups = [...head, ...Array(fill).fill('0'), ...rest]
  } else {
    groups = head
  }
  if (groups.length !== groupsNeeded) return null
  const nums: number[] = []
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null
    nums.push(parseInt(g, 16))
  }
  return nums
}

function inV4Range(ip: number[], base: number[], prefix: number): boolean {
  const toInt = (a: number[]) => ((a[0] << 24) >>> 0) + (a[1] << 16) + (a[2] << 8) + a[3]
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0
  return ((toInt(ip) & mask) >>> 0) === ((toInt(base) & mask) >>> 0)
}

const BLOCKED_V4: Array<[string, number]> = [
  ['0.0.0.0', 8], // "this network" / unspecified
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // CGNAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, cloud metadata
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // TEST-NET-1
  ['192.88.99.0', 24], // 6to4 relay
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // TEST-NET-2
  ['203.0.113.0', 24], // TEST-NET-3
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved + broadcast
]

export function isBlockedIPv4(ip: string | number[]): boolean {
  const parts = typeof ip === 'string' ? parseIPv4(ip) : ip
  if (!parts) return true
  return BLOCKED_V4.some(([base, prefix]) => inV4Range(parts, parseIPv4(base)!, prefix))
}

export function isBlockedIPv6(ip: string): boolean {
  const g = parseIPv6(ip)
  if (!g) return true
  const allZero = (from: number, to: number) => g.slice(from, to).every((x) => x === 0)
  // :: and ::1
  if (allZero(0, 7) && (g[7] === 0 || g[7] === 1)) return true
  // IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d
  if (allZero(0, 5) && (g[5] === 0xffff || g[5] === 0)) {
    return isBlockedIPv4([g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff])
  }
  // NAT64 64:ff9b::/96 embeds an IPv4 address
  if (g[0] === 0x64 && g[1] === 0xff9b && allZero(2, 6)) {
    return isBlockedIPv4([g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff])
  }
  if ((g[0] & 0xfe00) === 0xfc00) return true // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80) return true // fe80::/10 link-local
  if ((g[0] & 0xffc0) === 0xfec0) return true // fec0::/10 site-local (deprecated)
  if ((g[0] & 0xff00) === 0xff00) return true // ff00::/8 multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true // documentation
  if (g[0] === 0x0100 && allZero(1, 4)) return true // 100::/64 discard
  return false
}

export type IpKind = 'ipv4' | 'ipv6' | null

export function ipKind(host: string): IpKind {
  if (parseIPv4(host)) return 'ipv4'
  if (parseIPv6(host)) return 'ipv6'
  return null
}

/** True when the address must not be contacted from the server. */
export function isBlockedAddress(ip: string): boolean {
  const kind = ipKind(ip)
  if (kind === 'ipv4') return isBlockedIPv4(ip)
  if (kind === 'ipv6') return isBlockedIPv6(ip)
  return true
}

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.localdomain', '.home.arpa']

export function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, '')
  if (h === '' || h === 'localhost' || h === 'localhost.localdomain') return true
  if (BLOCKED_HOST_SUFFIXES.some((s) => h.endsWith(s))) return true
  // Single-label names resolve via search domains to internal hosts.
  if (!h.includes('.') && !h.includes(':')) return true
  return false
}

// ---------------------------------------------------------------------------
// URL checks
// ---------------------------------------------------------------------------

export interface SafeUrlOptions {
  /** Allow http: (defaults to NODE_ENV === 'development'). */
  allowHttp?: boolean
  /** Skip DNS resolution (pure checks only). Defaults to false on the server. */
  skipDns?: boolean
}

/**
 * Synchronous structural checks (scheme, credentials, hostname, IP literal).
 * Returns the parsed URL.
 */
export function checkOutboundUrlSyntax(rawUrl: string, options: SafeUrlOptions = {}): URL {
  let url: URL
  try {
    url = new URL(String(rawUrl))
  } catch {
    throw new UnsafeUrlError('Invalid URL')
  }
  const allowHttp = options.allowHttp ?? process.env.NODE_ENV === 'development'
  if (url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) {
    throw new UnsafeUrlError('URL must use https')
  }
  if (url.username || url.password) {
    throw new UnsafeUrlError('URL must not contain credentials')
  }
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const kind = ipKind(host)
  if (kind) {
    if (isBlockedAddress(host)) {
      throw new UnsafeUrlError('URL points to a private or reserved address')
    }
  } else if (isBlockedHostname(host)) {
    throw new UnsafeUrlError('URL host is not allowed')
  }
  return url
}

/**
 * Full check including DNS resolution (server-side). Throws UnsafeUrlError.
 */
export async function assertSafeOutboundUrl(rawUrl: string, options: SafeUrlOptions = {}): Promise<URL> {
  const url = checkOutboundUrlSyntax(rawUrl, options)
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (ipKind(host) || options.skipDns || typeof window !== 'undefined') {
    return url
  }
  let addresses: Array<{ address: string }>
  try {
    // webpackIgnore keeps client bundles from trying to resolve a Node builtin.
    const dns = await import(/* webpackIgnore: true */ 'node:dns/promises')
    addresses = await dns.lookup(host, { all: true, verbatim: true })
  } catch {
    throw new UnsafeUrlError('URL host could not be resolved')
  }
  if (addresses.length === 0 || addresses.some((a) => isBlockedAddress(a.address))) {
    throw new UnsafeUrlError('URL resolves to a private or reserved address')
  }
  return url
}

export const OUTBOUND_TIMEOUT_MS = 10_000

/**
 * fetch() for untrusted URLs: validates the URL, never follows redirects and
 * applies a timeout (10 s by default, never longer).
 */
export async function safeOutboundFetch(
  rawUrl: string,
  init: RequestInit = {},
  options: SafeUrlOptions & { timeoutMs?: number } = {}
): Promise<Response> {
  const url = await assertSafeOutboundUrl(rawUrl, options)
  const timeoutMs = Math.min(options.timeoutMs ?? OUTBOUND_TIMEOUT_MS, OUTBOUND_TIMEOUT_MS)
  return fetch(url.toString(), {
    ...init,
    redirect: 'manual',
    signal: init.signal ?? AbortSignal.timeout(timeoutMs),
  })
}

/**
 * Read at most `maxChars` characters of a response body without buffering
 * the rest (the stream is cancelled once the cap is reached).
 */
export async function readBodyCapped(response: Response, maxChars: number = 1000): Promise<string> {
  const body = response.body
  if (!body) return ''
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  try {
    while (text.length < maxChars) {
      const { value, done } = await reader.read()
      if (done) break
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.cancel().catch(() => undefined)
  }
  return text.slice(0, maxChars)
}
