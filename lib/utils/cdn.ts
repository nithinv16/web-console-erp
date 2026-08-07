/**
 * CDN Utilities
 * 
 * Provides utilities for CDN asset management, image optimization,
 * and cache control headers.
 */

/**
 * CDN Configuration
 */
export const CDN_CONFIG = {
  // CDN base URL - set via environment variable
  baseUrl: process.env.NEXT_PUBLIC_CDN_URL || '',
  
  // Enable CDN in production only
  enabled: process.env.NODE_ENV === 'production' && !!process.env.NEXT_PUBLIC_CDN_URL,
  
  // Asset versioning
  version: process.env.NEXT_PUBLIC_ASSET_VERSION || 'v1',
  
  // Cache durations (in seconds)
  cacheDurations: {
    static: 31536000, // 1 year for static assets (images, fonts, etc.)
    dynamic: 3600,    // 1 hour for dynamic content
    api: 300,         // 5 minutes for API responses
    html: 0,          // No cache for HTML pages
  },
}

/**
 * Get CDN URL for an asset
 * 
 * @param path - Asset path (e.g., '/images/logo.png')
 * @param options - Optional configuration
 * @returns Full CDN URL or original path if CDN is disabled
 */
export function getCDNUrl(
  path: string,
  options?: {
    version?: boolean
    width?: number
    height?: number
    quality?: number
    format?: 'webp' | 'avif' | 'jpeg' | 'png'
  }
): string {
  // If CDN is not enabled, return original path
  if (!CDN_CONFIG.enabled) {
    return path
  }
  
  // Remove leading slash if present
  const cleanPath = path.startsWith('/') ? path.slice(1) : path
  
  // Build base URL
  let url = `${CDN_CONFIG.baseUrl}/${cleanPath}`
  
  // Add version if requested
  if (options?.version !== false) {
    url += `?v=${CDN_CONFIG.version}`
  }
  
  // Add image optimization parameters if provided
  const params = new URLSearchParams()
  if (options?.width) params.append('w', options.width.toString())
  if (options?.height) params.append('h', options.height.toString())
  if (options?.quality) params.append('q', options.quality.toString())
  if (options?.format) params.append('f', options.format)
  
  if (params.toString()) {
    url += (url.includes('?') ? '&' : '?') + params.toString()
  }
  
  return url
}

/**
 * Get optimized image URL
 * 
 * @param src - Image source path
 * @param options - Image optimization options
 * @returns Optimized image URL
 */
export function getOptimizedImageUrl(
  src: string,
  options: {
    width?: number
    height?: number
    quality?: number
    format?: 'webp' | 'avif' | 'jpeg' | 'png'
  } = {}
): string {
  // Default quality
  const quality = options.quality || 75
  
  return getCDNUrl(src, {
    ...options,
    quality,
    version: true,
  })
}

/**
 * Get cache control header value
 * 
 * @param type - Asset type
 * @param customDuration - Custom cache duration in seconds
 * @returns Cache-Control header value
 */
export function getCacheControlHeader(
  type: 'static' | 'dynamic' | 'api' | 'html' | 'custom',
  customDuration?: number
): string {
  let maxAge: number
  
  if (type === 'custom' && customDuration !== undefined) {
    maxAge = customDuration
  } else {
    maxAge = CDN_CONFIG.cacheDurations[type as keyof typeof CDN_CONFIG.cacheDurations] || 0
  }
  
  if (maxAge === 0) {
    return 'no-cache, no-store, must-revalidate'
  }
  
  // For static assets, use immutable
  if (type === 'static') {
    return `public, max-age=${maxAge}, immutable`
  }
  
  // For dynamic content, use stale-while-revalidate
  return `public, max-age=${maxAge}, stale-while-revalidate=${maxAge * 2}`
}

/**
 * Generate srcset for responsive images
 * 
 * @param src - Image source path
 * @param widths - Array of widths for srcset
 * @param options - Image optimization options
 * @returns srcset string
 */
export function generateSrcSet(
  src: string,
  widths: number[] = [640, 750, 828, 1080, 1200, 1920],
  options: {
    quality?: number
    format?: 'webp' | 'avif' | 'jpeg' | 'png'
  } = {}
): string {
  return widths
    .map((width) => {
      const url = getOptimizedImageUrl(src, {
        ...options,
        width,
      })
      return `${url} ${width}w`
    })
    .join(', ')
}

/**
 * Preload critical assets
 * 
 * @param assets - Array of asset paths to preload
 * @returns Array of link elements for preloading
 */
export function preloadAssets(assets: Array<{
  href: string
  as: 'image' | 'font' | 'script' | 'style'
  type?: string
  crossOrigin?: 'anonymous' | 'use-credentials'
}>): string {
  return assets
    .map((asset) => {
      const href = getCDNUrl(asset.href, { version: true })
      const attrs = [
        `rel="preload"`,
        `href="${href}"`,
        `as="${asset.as}"`,
      ]
      
      if (asset.type) attrs.push(`type="${asset.type}"`)
      if (asset.crossOrigin) attrs.push(`crossorigin="${asset.crossOrigin}"`)
      
      return `<link ${attrs.join(' ')} />`
    })
    .join('\n')
}

/**
 * Get asset version hash
 * 
 * @param content - Asset content or identifier
 * @returns Version hash
 */
export function getAssetVersion(content: string): string {
  // Simple hash function for versioning
  let hash = 0
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36)
}

/**
 * Check if URL is from CDN
 * 
 * @param url - URL to check
 * @returns True if URL is from CDN
 */
export function isCDNUrl(url: string): boolean {
  if (!CDN_CONFIG.enabled || !CDN_CONFIG.baseUrl) {
    return false
  }
  return url.startsWith(CDN_CONFIG.baseUrl)
}

/**
 * Image optimization presets
 */
export const IMAGE_PRESETS = {
  thumbnail: { width: 150, height: 150, quality: 80 },
  small: { width: 300, quality: 80 },
  medium: { width: 600, quality: 75 },
  large: { width: 1200, quality: 75 },
  hero: { width: 1920, quality: 80 },
  avatar: { width: 128, height: 128, quality: 85 },
  productCard: { width: 400, height: 400, quality: 80 },
  productDetail: { width: 800, height: 800, quality: 85 },
} as const

/**
 * Get image URL with preset
 * 
 * @param src - Image source path
 * @param preset - Preset name
 * @param format - Image format
 * @returns Optimized image URL
 */
export function getImageWithPreset(
  src: string,
  preset: keyof typeof IMAGE_PRESETS,
  format?: 'webp' | 'avif' | 'jpeg' | 'png'
): string {
  return getOptimizedImageUrl(src, {
    ...IMAGE_PRESETS[preset],
    format,
  })
}
