/**
 * CSRF (Cross-Site Request Forgery) Protection Utilities
 * 
 * Provides utilities for generating and validating CSRF tokens
 */

import crypto from 'crypto'

/**
 * CSRF token configuration
 */
export interface CsrfConfig {
  secret: string
  tokenLength?: number
  cookieName?: string
  headerName?: string
  cookieOptions?: {
    httpOnly?: boolean
    secure?: boolean
    sameSite?: 'strict' | 'lax' | 'none'
    maxAge?: number
    path?: string
  }
}

/**
 * Default CSRF configuration
 */
const DEFAULT_CONFIG: Required<Omit<CsrfConfig, 'secret'>> = {
  tokenLength: 32,
  cookieName: 'csrf-token',
  headerName: 'x-csrf-token',
  cookieOptions: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 60 * 60 * 24, // 24 hours
    path: '/',
  },
}

/**
 * Generate a random CSRF token
 */
export function generateCsrfToken(length: number = 32): string {
  return crypto.randomBytes(length).toString('hex')
}

/**
 * Generate a signed CSRF token
 */
export function generateSignedCsrfToken(secret: string, length: number = 32): string {
  const token = generateCsrfToken(length)
  const signature = crypto
    .createHmac('sha256', secret)
    .update(token)
    .digest('hex')
  
  return `${token}.${signature}`
}

/**
 * Verify a signed CSRF token
 */
export function verifySignedCsrfToken(signedToken: string, secret: string): boolean {
  try {
    const [token, signature] = signedToken.split('.')
    
    if (!token || !signature) {
      return false
    }

    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(token)
      .digest('hex')

    // Use timing-safe comparison
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    )
  } catch {
    return false
  }
}

/**
 * Generate a double-submit CSRF token
 */
export function generateDoubleSubmitToken(): {
  token: string
  hashedToken: string
} {
  const token = generateCsrfToken()
  const hashedToken = crypto
    .createHash('sha256')
    .update(token)
    .digest('hex')
  
  return { token, hashedToken }
}

/**
 * Verify a double-submit CSRF token
 */
export function verifyDoubleSubmitToken(token: string, hashedToken: string): boolean {
  try {
    const expectedHash = crypto
      .createHash('sha256')
      .update(token)
      .digest('hex')

    return crypto.timingSafeEqual(
      Buffer.from(hashedToken),
      Buffer.from(expectedHash)
    )
  } catch {
    return false
  }
}

/**
 * CSRF Token Manager
 */
export class CsrfTokenManager {
  private config: Required<CsrfConfig>

  constructor(config: CsrfConfig) {
    this.config = {
      ...DEFAULT_CONFIG,
      ...config,
      cookieOptions: {
        ...DEFAULT_CONFIG.cookieOptions,
        ...config.cookieOptions,
      },
    }
  }

  /**
   * Generate a new CSRF token
   */
  generateToken(): string {
    return generateSignedCsrfToken(this.config.secret, this.config.tokenLength)
  }

  /**
   * Verify a CSRF token
   */
  verifyToken(token: string): boolean {
    return verifySignedCsrfToken(token, this.config.secret)
  }

  /**
   * Get cookie name
   */
  getCookieName(): string {
    return this.config.cookieName
  }

  /**
   * Get header name
   */
  getHeaderName(): string {
    return this.config.headerName
  }

  /**
   * Get cookie options
   */
  getCookieOptions(): Required<CsrfConfig>['cookieOptions'] {
    return this.config.cookieOptions
  }
}

/**
 * Create CSRF token manager instance
 */
export function createCsrfTokenManager(secret?: string): CsrfTokenManager {
  const csrfSecret = secret || process.env.CSRF_SECRET || generateCsrfToken(32)
  
  return new CsrfTokenManager({
    secret: csrfSecret,
  })
}

/**
 * Extract CSRF token from request headers
 */
export function extractCsrfTokenFromHeader(
  headers: Headers,
  headerName: string = 'x-csrf-token'
): string | null {
  return headers.get(headerName)
}

/**
 * Extract CSRF token from cookies
 */
export function extractCsrfTokenFromCookie(
  cookies: Map<string, string> | Record<string, string>,
  cookieName: string = 'csrf-token'
): string | null {
  if (cookies instanceof Map) {
    return cookies.get(cookieName) || null
  }
  return cookies[cookieName] || null
}

/**
 * Validate CSRF token from request
 */
export function validateCsrfToken(
  headerToken: string | null,
  cookieToken: string | null,
  secret: string
): boolean {
  if (!headerToken || !cookieToken) {
    return false
  }

  // Verify both tokens are valid
  const headerValid = verifySignedCsrfToken(headerToken, secret)
  const cookieValid = verifySignedCsrfToken(cookieToken, secret)

  if (!headerValid || !cookieValid) {
    return false
  }

  // Verify tokens match
  try {
    return crypto.timingSafeEqual(
      Buffer.from(headerToken),
      Buffer.from(cookieToken)
    )
  } catch {
    return false
  }
}

/**
 * Check if request method requires CSRF protection
 */
export function requiresCsrfProtection(method: string): boolean {
  const safeMethods = ['GET', 'HEAD', 'OPTIONS']
  return !safeMethods.includes(method.toUpperCase())
}

/**
 * Generate CSRF token for form
 */
export function generateFormCsrfToken(secret: string): {
  token: string
  hiddenInput: string
} {
  const token = generateSignedCsrfToken(secret)
  const hiddenInput = `<input type="hidden" name="csrf_token" value="${token}" />`
  
  return { token, hiddenInput }
}

/**
 * Validate CSRF token from form data
 */
export function validateFormCsrfToken(
  formToken: string,
  sessionToken: string,
  secret: string
): boolean {
  if (!formToken || !sessionToken) {
    return false
  }

  const formValid = verifySignedCsrfToken(formToken, secret)
  const sessionValid = verifySignedCsrfToken(sessionToken, secret)

  if (!formValid || !sessionValid) {
    return false
  }

  try {
    return crypto.timingSafeEqual(
      Buffer.from(formToken),
      Buffer.from(sessionToken)
    )
  } catch {
    return false
  }
}

/**
 * Create CSRF error response
 */
export function createCsrfError(): {
  error: string
  code: string
  message: string
} {
  return {
    error: 'CSRF token validation failed',
    code: 'CSRF_TOKEN_INVALID',
    message: 'The request could not be validated. Please refresh the page and try again.',
  }
}

/**
 * Rotate CSRF token (for enhanced security)
 */
export function rotateCsrfToken(
  oldToken: string,
  secret: string
): string | null {
  // Verify old token is valid
  if (!verifySignedCsrfToken(oldToken, secret)) {
    return null
  }

  // Generate new token
  return generateSignedCsrfToken(secret)
}
