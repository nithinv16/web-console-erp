/**
 * Cryptographically secure random values for tokens and identifiers.
 *
 * Use these instead of Math.random() for anything that must not be guessed
 * (share links, storage object names, document numbers, barcodes).
 * Works in browsers and in Node 18+ via the Web Crypto API on globalThis.
 */

function getCrypto(): Crypto {
  const c = (globalThis as { crypto?: Crypto }).crypto
  if (!c || typeof c.getRandomValues !== 'function') {
    throw new Error('Web Crypto API is not available in this runtime')
  }
  return c
}

/** Random bytes from the platform CSPRNG. */
export function randomBytes(length: number): Uint8Array {
  if (!Number.isInteger(length) || length <= 0 || length > 65536) {
    throw new RangeError('length must be an integer between 1 and 65536')
  }
  const bytes = new Uint8Array(length)
  getCrypto().getRandomValues(bytes)
  return bytes
}

/** base64url (RFC 4648 §5) without padding. */
export function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  const b64 =
    typeof btoa === 'function' ? btoa(binary) : Buffer.from(binary, 'binary').toString('base64')
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Unguessable token, 32 random bytes (256 bits) base64url-encoded by default. */
export function randomToken(byteLength: number = 32): string {
  return toBase64Url(randomBytes(byteLength))
}

/** RFC 4122 v4 UUID. */
export function randomUUID(): string {
  const c = getCrypto()
  if (typeof c.randomUUID === 'function') return c.randomUUID()
  const b = randomBytes(16)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * Uniform random integer in [0, maxExclusive) without modulo bias.
 */
export function randomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > 2 ** 32) {
    throw new RangeError('maxExclusive must be an integer between 1 and 2^32')
  }
  const limit = Math.floor(2 ** 32 / maxExclusive) * maxExclusive
  const buf = new Uint32Array(1)
  const c = getCrypto()
  do {
    c.getRandomValues(buf)
  } while (buf[0] >= limit)
  return buf[0] % maxExclusive
}

/** String of `length` random decimal digits. */
export function randomDigits(length: number): string {
  let out = ''
  for (let i = 0; i < length; i++) out += String(randomInt(10))
  return out
}

/**
 * Lower-cased file extension safe for use in a storage object key
 * (1-10 alphanumerics); anything else becomes 'bin'.
 */
export function safeFileExtension(fileName: string): string {
  const name = String(fileName ?? '')
  const dot = name.lastIndexOf('.')
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : ''
  return /^[a-z0-9]{1,10}$/.test(ext) ? ext : 'bin'
}
