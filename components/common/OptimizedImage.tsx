'use client'

/**
 * Optimized Image Component
 * 
 * A wrapper around Next.js Image component with CDN optimization,
 * lazy loading, and responsive image support.
 */

import React, { useState } from 'react'
import Image, { ImageProps } from 'next/image'
import { Box, Skeleton } from '@mui/material'
import { getCDNUrl, IMAGE_PRESETS } from '@/lib/utils/cdn'

interface OptimizedImageProps extends Omit<ImageProps, 'src'> {
  src: string
  alt: string
  preset?: keyof typeof IMAGE_PRESETS
  showSkeleton?: boolean
  fallbackSrc?: string
  onError?: () => void
}

/**
 * Optimized Image Component
 * 
 * Features:
 * - Automatic CDN URL generation
 * - Lazy loading
 * - Loading skeleton
 * - Error fallback
 * - Responsive images
 * - Image presets
 */
export default function OptimizedImage({
  src,
  alt,
  preset,
  showSkeleton = true,
  fallbackSrc = '/images/placeholder.png',
  onError,
  width,
  height,
  fill,
  ...props
}: OptimizedImageProps) {
  const [isLoading, setIsLoading] = useState(true)
  const [hasError, setHasError] = useState(false)
  
  // Get optimized image URL
  const imageSrc = hasError ? fallbackSrc : getCDNUrl(src, { version: true })
  
  // Get dimensions from preset if provided
  const presetConfig = preset ? IMAGE_PRESETS[preset] : null
  const imageWidth = width || presetConfig?.width
  const imageHeight = height || ('height' in (presetConfig || {}) ? (presetConfig as any).height : undefined)
  const imageQuality = presetConfig?.quality || 75
  
  const handleLoad = () => {
    setIsLoading(false)
  }
  
  const handleError = () => {
    setHasError(true)
    setIsLoading(false)
    onError?.()
  }
  
  return (
    <Box
      sx={{
        position: 'relative',
        width: fill ? '100%' : imageWidth,
        height: fill ? '100%' : imageHeight,
        overflow: 'hidden',
      }}
    >
      {/* Loading skeleton */}
      {isLoading && showSkeleton && (
        <Skeleton
          variant="rectangular"
          width={fill ? '100%' : imageWidth}
          height={fill ? '100%' : imageHeight}
          sx={{
            position: 'absolute',
            top: 0,
            left: 0,
            zIndex: 1,
          }}
        />
      )}
      
      {/* Optimized image */}
      <Image
        src={imageSrc}
        alt={alt}
        width={!fill ? imageWidth : undefined}
        height={!fill ? imageHeight : undefined}
        fill={fill}
        quality={imageQuality}
        onLoad={handleLoad}
        onError={handleError}
        loading="lazy"
        {...props}
      />
    </Box>
  )
}

/**
 * Optimized Avatar Image
 */
export function OptimizedAvatar({
  src,
  alt,
  size = 128,
  ...props
}: Omit<OptimizedImageProps, 'preset' | 'width' | 'height'> & {
  size?: number
}) {
  return (
    <OptimizedImage
      src={src}
      alt={alt}
      preset="avatar"
      width={size}
      height={size}
      style={{
        borderRadius: '50%',
        objectFit: 'cover',
      }}
      {...props}
    />
  )
}

/**
 * Optimized Product Image
 */
export function OptimizedProductImage({
  src,
  alt,
  variant = 'card',
  ...props
}: Omit<OptimizedImageProps, 'preset'> & {
  variant?: 'card' | 'detail'
}) {
  const preset = variant === 'card' ? 'productCard' : 'productDetail'
  
  return (
    <OptimizedImage
      src={src}
      alt={alt}
      preset={preset}
      style={{
        objectFit: 'contain',
      }}
      {...props}
    />
  )
}

/**
 * Optimized Hero Image
 */
export function OptimizedHeroImage({
  src,
  alt,
  ...props
}: Omit<OptimizedImageProps, 'preset'>) {
  return (
    <OptimizedImage
      src={src}
      alt={alt}
      preset="hero"
      fill
      priority
      style={{
        objectFit: 'cover',
      }}
      {...props}
    />
  )
}
