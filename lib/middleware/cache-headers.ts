/**
 * Cache Headers Middleware
 * 
 * Automatically sets appropriate cache headers for different asset types
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCacheControlHeader } from '@/lib/utils/cdn'

/**
 * Asset type patterns
 */
const ASSET_PATTERNS = {
  static: [
    /\.(jpg|jpeg|png|gif|svg|webp|avif|ico|woff|woff2|ttf|eot|otf)$/i,
    /\/_next\/static\//,
    /\/public\//,
  ],
  dynamic: [
    /\/api\/.*\/(products|customers|suppliers|inventory)/,
  ],
  api: [
    /\/api\//,
  ],
  html: [
    /\.html$/,
    /\/$/,
  ],
}

/**
 * Determine asset type from request
 * 
 * @param request - Next.js request object
 * @returns Asset type
 */
function getAssetType(request: NextRequest): 'static' | 'dynamic' | 'api' | 'html' {
  const { pathname } = request.nextUrl
  
  // Check static assets first (highest priority)
  if (ASSET_PATTERNS.static.some(pattern => pattern.test(pathname))) {
    return 'static'
  }
  
  // Check dynamic content
  if (ASSET_PATTERNS.dynamic.some(pattern => pattern.test(pathname))) {
    return 'dynamic'
  }
  
  // Check API routes
  if (ASSET_PATTERNS.api.some(pattern => pattern.test(pathname))) {
    return 'api'
  }
  
  // Default to HTML
  return 'html'
}

/**
 * Apply cache headers middleware
 * 
 * @param request - Next.js request object
 * @returns Response with cache headers
 */
export function applyCacheHeaders(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl
  
  // Skip middleware for certain paths
  if (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/api/auth/') ||
    pathname === '/api/health'
  ) {
    return null
  }
  
  // Determine asset type
  const assetType = getAssetType(request)
  
  // Get appropriate cache control header
  const cacheControl = getCacheControlHeader(assetType)
  
  // Create response with cache headers
  const response = NextResponse.next()
  
  // Set cache control header
  response.headers.set('Cache-Control', cacheControl)
  
  // Add additional headers for static assets
  if (assetType === 'static') {
    // Add ETag for cache validation
    response.headers.set('ETag', `"${Date.now()}"`)
    
    // Add Vary header for content negotiation
    response.headers.set('Vary', 'Accept-Encoding')
  }
  
  // Add security headers
  response.headers.set('X-Content-Type-Options', 'nosniff')
  
  // Add CORS headers for API routes
  if (assetType === 'api') {
    response.headers.set('Access-Control-Allow-Origin', '*')
    response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  }
  
  return response
}

/**
 * Set custom cache headers for API responses
 * 
 * @param response - Response object
 * @param duration - Cache duration in seconds
 * @returns Response with cache headers
 */
export function setApiCacheHeaders(
  response: Response,
  duration: number = 300
): Response {
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', getCacheControlHeader('custom', duration))
  headers.set('X-Content-Type-Options', 'nosniff')
  
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

/**
 * Cache configuration for different routes
 */
export const ROUTE_CACHE_CONFIG = {
  // Public routes with longer cache
  '/products': { duration: 3600, type: 'dynamic' as const },
  '/categories': { duration: 7200, type: 'dynamic' as const },
  
  // API routes with shorter cache
  '/api/products': { duration: 300, type: 'api' as const },
  '/api/inventory': { duration: 60, type: 'api' as const },
  '/api/orders': { duration: 0, type: 'api' as const },
  
  // Static assets with long cache
  '/images': { duration: 31536000, type: 'static' as const },
  '/fonts': { duration: 31536000, type: 'static' as const },
  
  // No cache for authenticated routes
  '/dashboard': { duration: 0, type: 'html' as const },
  '/settings': { duration: 0, type: 'html' as const },
} as const

/**
 * Get cache configuration for a route
 * 
 * @param pathname - Route pathname
 * @returns Cache configuration
 */
export function getRouteCacheConfig(pathname: string): {
  duration: number
  type: 'static' | 'dynamic' | 'api' | 'html'
} | null {
  // Find matching route configuration
  for (const [route, config] of Object.entries(ROUTE_CACHE_CONFIG)) {
    if (pathname.startsWith(route)) {
      return config
    }
  }
  
  return null
}
