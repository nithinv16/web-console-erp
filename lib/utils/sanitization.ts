/**
 * Input Sanitization Utilities
 * 
 * Provides functions to sanitize user input and prevent XSS attacks
 */

/**
 * HTML entities to escape
 */
const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '/': '&#x2F;',
}

/**
 * Escape HTML special characters to prevent XSS
 */
export function escapeHtml(text: string): string {
  if (typeof text !== 'string') {
    return String(text)
  }
  
  return text.replace(/[&<>"'/]/g, (char) => HTML_ENTITIES[char] || char)
}

/**
 * Strip HTML tags from string
 */
export function stripHtmlTags(html: string): string {
  if (typeof html !== 'string') {
    return String(html)
  }
  
  return html.replace(/<[^>]*>/g, '')
}

/**
 * Sanitize string for safe display
 */
export function sanitizeString(input: string, options: {
  allowHtml?: boolean
  maxLength?: number
  trim?: boolean
} = {}): string {
  if (typeof input !== 'string') {
    return ''
  }

  let sanitized = input

  // Trim whitespace
  if (options.trim !== false) {
    sanitized = sanitized.trim()
  }

  // Remove HTML if not allowed
  if (!options.allowHtml) {
    sanitized = stripHtmlTags(sanitized)
    sanitized = escapeHtml(sanitized)
  }

  // Enforce max length
  if (options.maxLength && sanitized.length > options.maxLength) {
    sanitized = sanitized.substring(0, options.maxLength)
  }

  return sanitized
}

/**
 * Sanitize email address
 */
export function sanitizeEmail(email: string): string {
  if (typeof email !== 'string') {
    return ''
  }

  // Remove whitespace and convert to lowercase
  const sanitized = email.trim().toLowerCase()

  // Basic email validation pattern
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  
  if (!emailPattern.test(sanitized)) {
    return ''
  }

  return sanitized
}

/**
 * Sanitize phone number
 */
export function sanitizePhoneNumber(phone: string): string {
  if (typeof phone !== 'string') {
    return ''
  }

  // Remove all non-digit characters except +
  return phone.replace(/[^\d+]/g, '')
}

/**
 * Sanitize URL
 */
export function sanitizeUrl(url: string): string {
  if (typeof url !== 'string') {
    return ''
  }

  const trimmed = url.trim()

  // Check for javascript: protocol and other dangerous protocols
  const dangerousProtocols = ['javascript:', 'data:', 'vbscript:', 'file:']
  const lowerUrl = trimmed.toLowerCase()

  for (const protocol of dangerousProtocols) {
    if (lowerUrl.startsWith(protocol)) {
      return ''
    }
  }

  // Only allow http, https, and relative URLs
  if (
    !trimmed.startsWith('http://') &&
    !trimmed.startsWith('https://') &&
    !trimmed.startsWith('/')
  ) {
    return ''
  }

  return trimmed
}

/**
 * Sanitize filename
 */
export function sanitizeFilename(filename: string): string {
  if (typeof filename !== 'string') {
    return ''
  }

  // Remove path traversal attempts
  let sanitized = filename.replace(/\.\./g, '')

  // Remove special characters except dots, dashes, and underscores
  sanitized = sanitized.replace(/[^a-zA-Z0-9._-]/g, '_')

  // Limit length
  if (sanitized.length > 255) {
    const ext = sanitized.split('.').pop()
    const name = sanitized.substring(0, 255 - (ext?.length || 0) - 1)
    sanitized = ext ? `${name}.${ext}` : name
  }

  return sanitized
}

/**
 * Sanitize SQL input (for display purposes only - use parameterized queries!)
 */
export function sanitizeSqlInput(input: string): string {
  if (typeof input !== 'string') {
    return ''
  }

  // Remove SQL comment markers
  let sanitized = input.replace(/--/g, '')
  sanitized = sanitized.replace(/\/\*/g, '')
  sanitized = sanitized.replace(/\*\//g, '')

  // Remove semicolons (statement terminators)
  sanitized = sanitized.replace(/;/g, '')

  // Escape single quotes
  sanitized = sanitized.replace(/'/g, "''")

  return sanitized
}

/**
 * Sanitize object recursively
 */
export function sanitizeObject<T extends Record<string, any>>(
  obj: T,
  options: {
    allowHtml?: boolean
    maxLength?: number
  } = {}
): T {
  const sanitized: any = {}

  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      sanitized[key] = sanitizeString(value, options)
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map((item) =>
        typeof item === 'object' && item !== null
          ? sanitizeObject(item, options)
          : typeof item === 'string'
          ? sanitizeString(item, options)
          : item
      )
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeObject(value, options)
    } else {
      sanitized[key] = value
    }
  }

  return sanitized as T
}

/**
 * Validate and sanitize JSON input
 */
export function sanitizeJson(input: string): any {
  try {
    const parsed = JSON.parse(input)
    return sanitizeObject(parsed)
  } catch {
    return null
  }
}

/**
 * Remove null bytes from string (can cause issues in some contexts)
 */
export function removeNullBytes(input: string): string {
  if (typeof input !== 'string') {
    return ''
  }
  
  return input.replace(/\0/g, '')
}

/**
 * Sanitize search query
 */
export function sanitizeSearchQuery(query: string): string {
  if (typeof query !== 'string') {
    return ''
  }

  // Remove special regex characters
  let sanitized = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

  // Limit length
  if (sanitized.length > 200) {
    sanitized = sanitized.substring(0, 200)
  }

  return sanitized.trim()
}

/**
 * Sanitize number input
 */
export function sanitizeNumber(input: any): number | null {
  const num = Number(input)
  
  if (isNaN(num) || !isFinite(num)) {
    return null
  }
  
  return num
}

/**
 * Sanitize boolean input
 */
export function sanitizeBoolean(input: any): boolean {
  if (typeof input === 'boolean') {
    return input
  }
  
  if (typeof input === 'string') {
    const lower = input.toLowerCase().trim()
    return lower === 'true' || lower === '1' || lower === 'yes'
  }
  
  return Boolean(input)
}

/**
 * Sanitize date input
 */
export function sanitizeDate(input: any): Date | null {
  if (input instanceof Date) {
    return isNaN(input.getTime()) ? null : input
  }
  
  if (typeof input === 'string' || typeof input === 'number') {
    const date = new Date(input)
    return isNaN(date.getTime()) ? null : date
  }
  
  return null
}

/**
 * Sanitize array input
 */
export function sanitizeArray<T>(
  input: any,
  itemSanitizer: (item: any) => T
): T[] {
  if (!Array.isArray(input)) {
    return []
  }
  
  return input.map(itemSanitizer).filter((item) => item !== null && item !== undefined)
}
