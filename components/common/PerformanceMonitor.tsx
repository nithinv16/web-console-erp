/**
 * Performance Monitor Component
 * 
 * Development tool for monitoring application performance metrics
 */

'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Paper,
  Typography,
  IconButton,
  Collapse,
  Chip,
  Divider,
} from '@mui/material'
import {
  Speed as SpeedIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
} from '@mui/icons-material'
import { getMemoryUsage } from '@/lib/utils/performance'

interface PerformanceMetrics {
  fps: number
  memory: ReturnType<typeof getMemoryUsage>
  loadTime: number
  renderCount: number
}

export function PerformanceMonitor() {
  const [isOpen, setIsOpen] = useState(false)
  const [metrics, setMetrics] = useState<PerformanceMetrics>({
    fps: 0,
    memory: null,
    loadTime: 0,
    renderCount: 0,
  })

  // This component is development-only, but the check cannot short-circuit before
  // the hooks below: returning early would make the hook call order differ between
  // renders, which is what `react-hooks/rules-of-hooks` flags and what breaks React's
  // internal hook bookkeeping. The effect body no-ops instead, and the early return
  // now happens after every hook has been called.
  const isDevelopment = process.env.NODE_ENV === 'development'

  useEffect(() => {
    if (!isDevelopment) return

    let frameCount = 0
    let lastTime = performance.now()
    let animationFrameId: number

    const measureFPS = () => {
      frameCount++
      const currentTime = performance.now()
      
      if (currentTime >= lastTime + 1000) {
        const fps = Math.round((frameCount * 1000) / (currentTime - lastTime))
        
        setMetrics((prev) => ({
          ...prev,
          fps,
          memory: getMemoryUsage(),
          renderCount: prev.renderCount + 1,
        }))
        
        frameCount = 0
        lastTime = currentTime
      }
      
      animationFrameId = requestAnimationFrame(measureFPS)
    }

    animationFrameId = requestAnimationFrame(measureFPS)

    // Get page load time
    if (window.performance && window.performance.timing) {
      const loadTime =
        window.performance.timing.loadEventEnd -
        window.performance.timing.navigationStart
      setMetrics((prev) => ({ ...prev, loadTime }))
    }

    return () => {
      cancelAnimationFrame(animationFrameId)
    }
  }, [isDevelopment])

  const getFPSColor = (fps: number) => {
    if (fps >= 55) return 'success'
    if (fps >= 30) return 'warning'
    return 'error'
  }

  if (!isDevelopment) {
    return null
  }

  return (
    <Paper
      sx={{
        position: 'fixed',
        bottom: 16,
        right: 16,
        zIndex: 9999,
        minWidth: 200,
        maxWidth: 350,
      }}
      elevation={8}
    >
      <Box
        sx={{
          p: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          cursor: 'pointer',
          bgcolor: 'primary.main',
          color: 'primary.contrastText',
        }}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <SpeedIcon fontSize="small" />
          <Typography variant="body2" fontWeight="bold">
            Performance
          </Typography>
        </Box>
        <IconButton size="small" sx={{ color: 'inherit' }}>
          {isOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        </IconButton>
      </Box>

      <Collapse in={isOpen}>
        <Box sx={{ p: 2 }}>
          <Box sx={{ mb: 2 }}>
            <Typography variant="caption" color="text.secondary">
              FPS
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
              <Typography variant="h6">{metrics.fps}</Typography>
              <Chip
                label={metrics.fps >= 55 ? 'Good' : metrics.fps >= 30 ? 'Fair' : 'Poor'}
                color={getFPSColor(metrics.fps)}
                size="small"
              />
            </Box>
          </Box>

          <Divider sx={{ my: 1 }} />

          {metrics.memory && (
            <>
              <Box sx={{ mb: 2 }}>
                <Typography variant="caption" color="text.secondary">
                  Memory Usage
                </Typography>
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                  {metrics.memory.usedJSHeapSize} / {metrics.memory.totalJSHeapSize}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Limit: {metrics.memory.jsHeapSizeLimit}
                </Typography>
              </Box>
              <Divider sx={{ my: 1 }} />
            </>
          )}

          <Box sx={{ mb: 2 }}>
            <Typography variant="caption" color="text.secondary">
              Page Load Time
            </Typography>
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              {(metrics.loadTime / 1000).toFixed(2)}s
            </Typography>
          </Box>

          <Divider sx={{ my: 1 }} />

          <Box>
            <Typography variant="caption" color="text.secondary">
              Render Count
            </Typography>
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              {metrics.renderCount}
            </Typography>
          </Box>
        </Box>
      </Collapse>
    </Paper>
  )
}

/**
 * Component Render Tracker
 * 
 * HOC to track component render performance
 */

export function withRenderTracking<P extends object>(
  Component: React.ComponentType<P>,
  componentName: string
) {
  return function TrackedComponent(props: P) {
    const renderCount = React.useRef(0)
    const startTime = React.useRef(0)

    React.useEffect(() => {
      renderCount.current++
      
      if (process.env.NODE_ENV === 'development') {
        const endTime = performance.now()
        const renderTime = endTime - startTime.current
        
        console.log(
          `[Render] ${componentName} - Count: ${renderCount.current}, Time: ${renderTime.toFixed(2)}ms`
        )
      }
    })

    startTime.current = performance.now()

    return <Component {...props} />
  }
}
