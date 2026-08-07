/**
 * Lazy Image Component
 * 
 * Implements lazy loading for images with intersection observer
 * and progressive loading support.
 */

'use client'

import React, { useState, useEffect, useRef } from 'react'
import { Box, Skeleton } from '@mui/material'
import { createIntersectionObserver } from '@/lib/utils/performance'

interface LazyImageProps {
  src: string
  alt: string
  width?: number | string
  height?: number | string
  placeholder?: string
  blurDataURL?: string
  objectFit?: 'contain' | 'cover' | 'fill' | 'none' | 'scale-down'
  onLoad?: () => void
  onError?: () => void
  className?: string
  priority?: boolean
}

export function LazyImage({
  src,
  alt,
  width = '100%',
  height = 'auto',
  placeholder,
  blurDataURL,
  objectFit = 'cover',
  onLoad,
  onError,
  className,
  priority = false,
}: LazyImageProps) {
  const [isLoaded, setIsLoaded] = useState(false)
  const [isInView, setIsInView] = useState(priority)
  const [hasError, setHasError] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (priority) return

    const observer = createIntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsInView(true)
            observer?.disconnect()
          }
        })
      },
      { rootMargin: '50px' }
    )

    if (observer && containerRef.current) {
      observer.observe(containerRef.current)
    }

    return () => {
      observer?.disconnect()
    }
  }, [priority])

  const handleLoad = () => {
    setIsLoaded(true)
    onLoad?.()
  }

  const handleError = () => {
    setHasError(true)
    onError?.()
  }

  return (
    <Box
      ref={containerRef}
      className={className}
      sx={{
        position: 'relative',
        width,
        height,
        overflow: 'hidden',
      }}
    >
      {!isLoaded && !hasError && (
        <Skeleton
          variant="rectangular"
          width="100%"
          height="100%"
          animation="wave"
          sx={{
            position: 'absolute',
            top: 0,
            left: 0,
          }}
        />
      )}

      {blurDataURL && !isLoaded && !hasError && (
        <Box
          component="img"
          src={blurDataURL}
          alt=""
          sx={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            objectFit,
            filter: 'blur(10px)',
            transform: 'scale(1.1)',
          }}
        />
      )}

      {isInView && !hasError && (
        <Box
          ref={imgRef}
          component="img"
          src={src}
          alt={alt}
          onLoad={handleLoad}
          onError={handleError}
          sx={{
            width: '100%',
            height: '100%',
            objectFit,
            opacity: isLoaded ? 1 : 0,
            transition: 'opacity 0.3s ease-in-out',
          }}
        />
      )}

      {hasError && placeholder && (
        <Box
          component="img"
          src={placeholder}
          alt={alt}
          sx={{
            width: '100%',
            height: '100%',
            objectFit,
          }}
        />
      )}

      {hasError && !placeholder && (
        <Box
          sx={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'grey.200',
            color: 'grey.500',
          }}
        >
          Failed to load image
        </Box>
      )}
    </Box>
  )
}

/**
 * Lazy Background Image Component
 */

interface LazyBackgroundImageProps {
  src: string
  children?: React.ReactNode
  height?: number | string
  blurDataURL?: string
  className?: string
}

export function LazyBackgroundImage({
  src,
  children,
  height = 400,
  blurDataURL,
  className,
}: LazyBackgroundImageProps) {
  const [isLoaded, setIsLoaded] = useState(false)
  const [isInView, setIsInView] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const observer = createIntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsInView(true)
            observer?.disconnect()
          }
        })
      },
      { rootMargin: '50px' }
    )

    if (observer && containerRef.current) {
      observer.observe(containerRef.current)
    }

    return () => {
      observer?.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!isInView) return

    const img = new Image()
    img.src = src
    img.onload = () => setIsLoaded(true)
  }, [isInView, src])

  return (
    <Box
      ref={containerRef}
      className={className}
      sx={{
        position: 'relative',
        height,
        backgroundImage: isLoaded ? `url(${src})` : blurDataURL ? `url(${blurDataURL})` : 'none',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        filter: isLoaded ? 'none' : 'blur(10px)',
        transition: 'filter 0.3s ease-in-out',
      }}
    >
      {!isLoaded && (
        <Skeleton
          variant="rectangular"
          width="100%"
          height="100%"
          animation="wave"
          sx={{
            position: 'absolute',
            top: 0,
            left: 0,
          }}
        />
      )}
      {children}
    </Box>
  )
}
