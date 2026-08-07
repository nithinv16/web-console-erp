/**
 * Virtual List Component
 * 
 * Implements virtual scrolling for large lists to improve performance
 * by only rendering visible items.
 */

'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Box } from '@mui/material'

interface VirtualListProps<T> {
  items: T[]
  itemHeight: number
  containerHeight: number
  renderItem: (item: T, index: number) => React.ReactNode
  overscan?: number
  onEndReached?: () => void
  endReachedThreshold?: number
}

export function VirtualList<T>({
  items,
  itemHeight,
  containerHeight,
  renderItem,
  overscan = 3,
  onEndReached,
  endReachedThreshold = 0.8,
}: VirtualListProps<T>) {
  const [scrollTop, setScrollTop] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const endReachedRef = useRef(false)

  const totalHeight = items.length * itemHeight
  const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan)
  const endIndex = Math.min(
    items.length - 1,
    Math.ceil((scrollTop + containerHeight) / itemHeight) + overscan
  )

  const visibleItems = items.slice(startIndex, endIndex + 1)
  const offsetY = startIndex * itemHeight

  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      const target = e.currentTarget
      setScrollTop(target.scrollTop)

      // Check if end reached
      if (onEndReached && !endReachedRef.current) {
        const scrollPercentage =
          (target.scrollTop + target.clientHeight) / target.scrollHeight
        
        if (scrollPercentage >= endReachedThreshold) {
          endReachedRef.current = true
          onEndReached()
          
          // Reset after a delay
          setTimeout(() => {
            endReachedRef.current = false
          }, 1000)
        }
      }
    },
    [onEndReached, endReachedThreshold]
  )

  return (
    <Box
      ref={containerRef}
      onScroll={handleScroll}
      sx={{
        height: containerHeight,
        overflow: 'auto',
        position: 'relative',
      }}
    >
      <Box sx={{ height: totalHeight, position: 'relative' }}>
        <Box
          sx={{
            position: 'absolute',
            top: offsetY,
            left: 0,
            right: 0,
          }}
        >
          {visibleItems.map((item, index) =>
            renderItem(item, startIndex + index)
          )}
        </Box>
      </Box>
    </Box>
  )
}

/**
 * Virtual Grid Component
 * 
 * Implements virtual scrolling for grid layouts
 */

interface VirtualGridProps<T> {
  items: T[]
  itemWidth: number
  itemHeight: number
  containerWidth: number
  containerHeight: number
  gap?: number
  renderItem: (item: T, index: number) => React.ReactNode
  overscan?: number
}

export function VirtualGrid<T>({
  items,
  itemWidth,
  itemHeight,
  containerWidth,
  containerHeight,
  gap = 0,
  renderItem,
  overscan = 1,
}: VirtualGridProps<T>) {
  const [scrollTop, setScrollTop] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)

  const columns = Math.floor(containerWidth / (itemWidth + gap))
  const rows = Math.ceil(items.length / columns)
  const totalHeight = rows * (itemHeight + gap)

  const startRow = Math.max(0, Math.floor(scrollTop / (itemHeight + gap)) - overscan)
  const endRow = Math.min(
    rows - 1,
    Math.ceil((scrollTop + containerHeight) / (itemHeight + gap)) + overscan
  )

  const startIndex = startRow * columns
  const endIndex = Math.min(items.length - 1, (endRow + 1) * columns - 1)

  const visibleItems = items.slice(startIndex, endIndex + 1)
  const offsetY = startRow * (itemHeight + gap)

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop)
  }, [])

  return (
    <Box
      ref={containerRef}
      onScroll={handleScroll}
      sx={{
        height: containerHeight,
        overflow: 'auto',
        position: 'relative',
      }}
    >
      <Box sx={{ height: totalHeight, position: 'relative' }}>
        <Box
          sx={{
            position: 'absolute',
            top: offsetY,
            left: 0,
            right: 0,
            display: 'grid',
            gridTemplateColumns: `repeat(${columns}, ${itemWidth}px)`,
            gap: `${gap}px`,
          }}
        >
          {visibleItems.map((item, index) =>
            renderItem(item, startIndex + index)
          )}
        </Box>
      </Box>
    </Box>
  )
}
