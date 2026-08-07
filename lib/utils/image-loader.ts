/**
 * Custom Image Loader for CDN
 * 
 * This loader is used by Next.js Image component when CDN is configured.
 * It generates optimized image URLs with proper parameters.
 */

import { ImageLoaderProps } from 'next/image'

/**
 * Custom image loader for CDN
 * 
 * @param props - Image loader properties from Next.js
 * @returns Optimized image URL
 */
export default function cdnImageLoader({ src, width, quality }: ImageLoaderProps): string {
  const cdnUrl = process.env.NEXT_PUBLIC_CDN_URL || ''
  
  // If no CDN is configured, return original src
  if (!cdnUrl) {
    return src
  }
  
  // Remove leading slash from src
  const cleanSrc = src.startsWith('/') ? src.slice(1) : src
  
  // Build CDN URL with optimization parameters
  const params = new URLSearchParams()
  
  // Add width parameter
  if (width) {
    params.append('w', width.toString())
  }
  
  // Add quality parameter (default to 75)
  const imageQuality = quality || 75
  params.append('q', imageQuality.toString())
  
  // Add format parameter for modern formats
  params.append('f', 'auto')
  
  // Add version for cache busting
  const version = process.env.NEXT_PUBLIC_ASSET_VERSION || 'v1'
  params.append('v', version)
  
  // Construct final URL
  const url = `${cdnUrl}/${cleanSrc}?${params.toString()}`
  
  return url
}

/**
 * Generate srcset for responsive images
 * 
 * @param src - Image source
 * @param widths - Array of widths
 * @param quality - Image quality
 * @returns srcset string
 */
export function generateCDNSrcSet(
  src: string,
  widths: number[] = [640, 750, 828, 1080, 1200, 1920],
  quality: number = 75
): string {
  return widths
    .map((width) => {
      const url = cdnImageLoader({ src, width, quality })
      return `${url} ${width}w`
    })
    .join(', ')
}

/**
 * Get optimized image URL for specific use case
 * 
 * @param src - Image source
 * @param preset - Optimization preset
 * @returns Optimized image URL
 */
export function getOptimizedCDNImage(
  src: string,
  preset: 'thumbnail' | 'small' | 'medium' | 'large' | 'hero' = 'medium'
): string {
  const presets = {
    thumbnail: { width: 150, quality: 80 },
    small: { width: 300, quality: 80 },
    medium: { width: 600, quality: 75 },
    large: { width: 1200, quality: 75 },
    hero: { width: 1920, quality: 80 },
  }
  
  const config = presets[preset]
  return cdnImageLoader({ src, width: config.width, quality: config.quality })
}
