/**
 * XSS (Cross-Site Scripting) Protection Utilities
 * 
 * Provides comprehensive XSS protection for user-generated content
 */

/**
 * Dangerous HTML tags that should be removed
 */
const DANGEROUS_TAGS = [
  'script',
  'iframe',
  'object',
  'embed',
  'link',
  'style',
  'meta',
  'base',
  'form',
  'input',
  'button',
  'textarea',
  'select',
]

/**
 * Dangerous HTML attributes that should be removed
 */
const DANGEROUS_ATTRIBUTES = [
  'onclick',
  'onload',
  'onerror',
  'onmouseover',
  'onmouseout',
  'onmousemove',
  'onmouseenter',
  'onmouseleave',
  'onfocus',
  'onblur',
  'onchange',
  'onsubmit',
  'onkeydown',
  'onkeyup',
  'onkeypress',
  'ondblclick',
  'oncontextmenu',
  'oninput',
  'onpaste',
  'oncopy',
  'oncut',
  'ondrag',
  'ondrop',
  'onscroll',
  'onwheel',
  'ontouchstart',
  'ontouchend',
  'ontouchmove',
  'onpointerdown',
  'onpointerup',
  'onpointermove',
]

/**
 * Dangerous URL protocols
 */
const DANGEROUS_PROTOCOLS = [
  'javascript:',
  'data:',
  'vbscript:',
  'file:',
  'about:',
]

/**
 * Remove dangerous HTML tags
 */
export function removeDangerousTags(html: string): string {
  if (typeof html !== 'string') {
    return ''
  }

  let cleaned = html

  for (const tag of DANGEROUS_TAGS) {
    // Remove opening and closing tags
    const openTagPattern = new RegExp(`<${tag}[^>]*>`, 'gi')
    const closeTagPattern = new RegExp(`</${tag}>`, 'gi')
    const selfClosingPattern = new RegExp(`<${tag}[^>]*/>`, 'gi')

    cleaned = cleaned.replace(openTagPattern, '')
    cleaned = cleaned.replace(closeTagPattern, '')
    cleaned = cleaned.replace(selfClosingPattern, '')
  }

  return cleaned
}

/**
 * Remove dangerous HTML attributes
 */
export function removeDangerousAttributes(html: string): string {
  if (typeof html !== 'string') {
    return ''
  }

  let cleaned = html

  for (const attr of DANGEROUS_ATTRIBUTES) {
    // Remove attribute with any value
    const attrPattern = new RegExp(`\\s${attr}\\s*=\\s*["'][^"']*["']`, 'gi')
    cleaned = cleaned.replace(attrPattern, '')
  }

  return cleaned
}

/**
 * Remove dangerous URL protocols
 */
export function removeDangerousProtocols(html: string): string {
  if (typeof html !== 'string') {
    return ''
  }

  let cleaned = html

  for (const protocol of DANGEROUS_PROTOCOLS) {
    // Remove href/src with dangerous protocols
    const hrefPattern = new RegExp(
      `(href|src)\\s*=\\s*["']\\s*${protocol}[^"']*["']`,
      'gi'
    )
    cleaned = cleaned.replace(hrefPattern, '$1=""')
  }

  return cleaned
}

/**
 * Sanitize HTML content to prevent XSS
 */
export function sanitizeHtml(html: string, options: {
  allowedTags?: string[]
  allowedAttributes?: string[]
  allowedProtocols?: string[]
} = {}): string {
  if (typeof html !== 'string') {
    return ''
  }

  let sanitized = html

  // Remove dangerous tags
  sanitized = removeDangerousTags(sanitized)

  // Remove dangerous attributes
  sanitized = removeDangerousAttributes(sanitized)

  // Remove dangerous protocols
  sanitized = removeDangerousProtocols(sanitized)

  // Remove HTML comments (can be used for XSS)
  sanitized = sanitized.replace(/<!--[\s\S]*?-->/g, '')

  // Remove CDATA sections
  sanitized = sanitized.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')

  return sanitized
}

/**
 * Detect potential XSS attempts
 */
export function detectXss(input: string): boolean {
  if (typeof input !== 'string') {
    return false
  }

  const xssPatterns = [
    /<script[^>]*>[\s\S]*?<\/script>/gi,
    /<iframe[^>]*>[\s\S]*?<\/iframe>/gi,
    /javascript:/gi,
    /on\w+\s*=/gi,
    /<img[^>]+src[^>]*>/gi,
    /<svg[^>]*>[\s\S]*?<\/svg>/gi,
    /eval\s*\(/gi,
    /expression\s*\(/gi,
    /vbscript:/gi,
    /data:text\/html/gi,
  ]

  return xssPatterns.some((pattern) => pattern.test(input))
}

/**
 * Encode HTML entities
 */
export function encodeHtmlEntities(text: string): string {
  if (typeof text !== 'string') {
    return ''
  }

  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#x27;',
    '/': '&#x2F;',
    '`': '&#x60;',
    '=': '&#x3D;',
  }

  return text.replace(/[&<>"'`=/]/g, (char) => entities[char] || char)
}

/**
 * Decode HTML entities
 */
export function decodeHtmlEntities(text: string): string {
  if (typeof text !== 'string') {
    return ''
  }

  const entities: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#x27;': "'",
    '&#x2F;': '/',
    '&#x60;': '`',
    '&#x3D;': '=',
  }

  return text.replace(/&[^;]+;/g, (entity) => entities[entity] || entity)
}

/**
 * Sanitize user input for display in HTML
 */
export function sanitizeForDisplay(input: string): string {
  if (typeof input !== 'string') {
    return ''
  }

  // Encode HTML entities
  let sanitized = encodeHtmlEntities(input)

  // Remove null bytes
  sanitized = sanitized.replace(/\0/g, '')

  // Normalize whitespace
  sanitized = sanitized.replace(/\s+/g, ' ').trim()

  return sanitized
}

/**
 * Sanitize user input for use in HTML attributes
 */
export function sanitizeForAttribute(input: string): string {
  if (typeof input !== 'string') {
    return ''
  }

  // Encode for attribute context
  let sanitized = input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')

  // Remove null bytes
  sanitized = sanitized.replace(/\0/g, '')

  return sanitized
}

/**
 * Sanitize user input for use in JavaScript strings
 */
export function sanitizeForJavaScript(input: string): string {
  if (typeof input !== 'string') {
    return ''
  }

  // Escape special characters
  let sanitized = input
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/\f/g, '\\f')
    .replace(/\v/g, '\\v')
    .replace(/\0/g, '\\0')

  return sanitized
}

/**
 * Sanitize user input for use in CSS
 */
export function sanitizeForCss(input: string): string {
  if (typeof input !== 'string') {
    return ''
  }

  // Remove potentially dangerous CSS
  let sanitized = input
    .replace(/expression\s*\(/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/import/gi, '')
    .replace(/@import/gi, '')
    .replace(/behavior:/gi, '')

  return sanitized
}

/**
 * Validate and sanitize URL for href/src attributes
 */
export function sanitizeUrl(url: string): string {
  if (typeof url !== 'string') {
    return ''
  }

  const trimmed = url.trim()

  // Check for dangerous protocols
  for (const protocol of DANGEROUS_PROTOCOLS) {
    if (trimmed.toLowerCase().startsWith(protocol)) {
      return ''
    }
  }

  // Only allow safe protocols
  const safeProtocols = ['http://', 'https://', 'mailto:', 'tel:', '/']
  const isSafe = safeProtocols.some((protocol) =>
    trimmed.toLowerCase().startsWith(protocol)
  )

  if (!isSafe && !trimmed.startsWith('#')) {
    return ''
  }

  return trimmed
}

/**
 * Create safe HTML from user input
 */
export function createSafeHtml(input: string, options: {
  allowLineBreaks?: boolean
  allowLinks?: boolean
  maxLength?: number
} = {}): string {
  if (typeof input !== 'string') {
    return ''
  }

  let safe = sanitizeForDisplay(input)

  // Enforce max length
  if (options.maxLength && safe.length > options.maxLength) {
    safe = safe.substring(0, options.maxLength) + '...'
  }

  // Convert line breaks to <br> if allowed
  if (options.allowLineBreaks) {
    safe = safe.replace(/\n/g, '<br>')
  }

  // Convert URLs to links if allowed
  if (options.allowLinks) {
    const urlPattern = /(https?:\/\/[^\s]+)/g
    safe = safe.replace(urlPattern, (url) => {
      const sanitizedUrl = sanitizeUrl(url)
      if (sanitizedUrl) {
        return `<a href="${sanitizedUrl}" target="_blank" rel="noopener noreferrer">${encodeHtmlEntities(url)}</a>`
      }
      return encodeHtmlEntities(url)
    })
  }

  return safe
}

/**
 * Validate content security policy nonce
 */
export function validateCspNonce(nonce: string): boolean {
  // Nonce should be base64 encoded and at least 128 bits (16 bytes)
  const noncePattern = /^[A-Za-z0-9+/]{22,}={0,2}$/
  return noncePattern.test(nonce)
}
