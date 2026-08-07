/**
 * Performance Monitoring Hook
 * 
 * React hook for automatic performance monitoring including page loads,
 * API calls, and user interactions.
 */

'use client'

import React, { useEffect, useRef, useCallback } from 'react'
import { usePathname } from 'next/navigation'
import { PerformanceMonitoringService } from '@/lib/services/performance-monitoring'

// Simple UUID generator
function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0
    const v = c === 'x' ? r : (r & 0x3 | 0x8)
    return v.toString(16)
  })
}

interface UsePerformanceMonitoringOptions {
  enabled?: boolean
  sessionId?: string
  userId?: string
  companyId?: string
  trackPageViews?: boolean
  trackMemory?: boolean
  memoryInterval?: number
}

/**
 * Hook for automatic performance monitoring
 */
export function usePerformanceMonitoring(options: UsePerformanceMonitoringOptions = {}) {
  const {
    enabled = true,
    sessionId: providedSessionId,
    userId,
    companyId,
    trackPageViews = true,
    trackMemory = true,
    memoryInterval = 30000 // 30 seconds
  } = options

  const pathname = usePathname()
  const sessionIdRef = useRef<string>(providedSessionId || generateUUID())
  const pageLoadStartRef = useRef<number>(0)
  const memoryIntervalRef = useRef<NodeJS.Timeout>()

  // Track page load performance
  useEffect(() => {
    if (!enabled || !trackPageViews) return

    const sessionId = sessionIdRef.current

    // Record page load start
    pageLoadStartRef.current = performance.now()

    // Wait for page to be fully loaded
    const handleLoad = () => {
      const loadTime = performance.now() - pageLoadStartRef.current

      // Record page load metric
      PerformanceMonitoringService.recordPageLoad(
        pathname,
        loadTime,
        {
          sessionId,
          userId,
          companyId,
          url: window.location.href,
          referrer: document.referrer
        }
      )

      // Get navigation timing if available
      if (window.performance && window.performance.timing) {
        const timing = window.performance.timing
        const navigationStart = timing.navigationStart

        const metrics = {
          dns: timing.domainLookupEnd - timing.domainLookupStart,
          tcp: timing.connectEnd - timing.connectStart,
          request: timing.responseStart - timing.requestStart,
          response: timing.responseEnd - timing.responseStart,
          dom: timing.domComplete - timing.domLoading,
          load: timing.loadEventEnd - timing.loadEventStart
        }

        // Record detailed timing metrics
        Object.entries(metrics).forEach(([name, value]) => {
          if (value > 0) {
            PerformanceMonitoringService.recordMetric({
              metric_type: 'page_load',
              metric_name: `${pathname}_${name}`,
              value,
              unit: 'ms',
              session_id: sessionId,
              user_id: userId,
              company_id: companyId,
              metadata: { phase: name }
            })
          }
        })
      }
    }

    if (document.readyState === 'complete') {
      handleLoad()
    } else {
      window.addEventListener('load', handleLoad)
      return () => window.removeEventListener('load', handleLoad)
    }
  }, [pathname, enabled, trackPageViews, userId, companyId])

  // Track memory usage
  useEffect(() => {
    if (!enabled || !trackMemory) return
    if (typeof window === 'undefined') return

    const trackMemoryUsage = () => {
      if ('memory' in performance && (performance as any).memory) {
        const memory = (performance as any).memory
        const usedMemoryMB = memory.usedJSHeapSize / 1048576

        PerformanceMonitoringService.recordMemoryUsage(
          usedMemoryMB,
          {
            sessionId: sessionIdRef.current,
            userId,
            companyId,
            totalMemoryMB: memory.totalJSHeapSize / 1048576,
            limitMB: memory.jsHeapSizeLimit / 1048576
          }
        )
      }
    }

    // Track immediately
    trackMemoryUsage()

    // Track periodically
    memoryIntervalRef.current = setInterval(trackMemoryUsage, memoryInterval)

    return () => {
      if (memoryIntervalRef.current) {
        clearInterval(memoryIntervalRef.current)
      }
    }
  }, [enabled, trackMemory, memoryInterval, userId, companyId])

  // Track API calls
  const trackApiCall = useCallback(
    async (endpoint: string, duration: number, statusCode: number, metadata?: Record<string, any>) => {
      if (!enabled) return

      await PerformanceMonitoringService.recordApiCall(
        endpoint,
        duration,
        statusCode,
        {
          ...metadata,
          sessionId: sessionIdRef.current,
          userId,
          companyId
        }
      )
    },
    [enabled, userId, companyId]
  )

  // Track database queries
  const trackDatabaseQuery = useCallback(
    async (queryName: string, duration: number, metadata?: Record<string, any>) => {
      if (!enabled) return

      await PerformanceMonitoringService.recordDatabaseQuery(
        queryName,
        duration,
        {
          ...metadata,
          sessionId: sessionIdRef.current,
          userId,
          companyId
        }
      )
    },
    [enabled, userId, companyId]
  )

  // Track component render time
  const trackRenderTime = useCallback(
    async (componentName: string, renderTime: number, metadata?: Record<string, any>) => {
      if (!enabled) return

      await PerformanceMonitoringService.recordRenderTime(
        componentName,
        renderTime,
        {
          ...metadata,
          sessionId: sessionIdRef.current,
          userId,
          companyId
        }
      )
    },
    [enabled, userId, companyId]
  )

  // Track custom metric
  const trackCustomMetric = useCallback(
    async (metricName: string, value: number, unit: 'ms' | 'mb' | 'count' | 'percentage', metadata?: Record<string, any>) => {
      if (!enabled) return

      await PerformanceMonitoringService.recordMetric({
        metric_type: 'custom',
        metric_name: metricName,
        value,
        unit,
        session_id: sessionIdRef.current,
        user_id: userId,
        company_id: companyId,
        metadata
      })
    },
    [enabled, userId, companyId]
  )

  return {
    sessionId: sessionIdRef.current,
    trackApiCall,
    trackDatabaseQuery,
    trackRenderTime,
    trackCustomMetric
  }
}

/**
 * HOC to track component render performance
 */
export function withPerformanceTracking(
  Component: React.ComponentType<any>,
  componentName: string
) {
  return function PerformanceTrackedComponent(props: any) {
    const renderStartRef = useRef<number>(0)
    const { trackRenderTime } = usePerformanceMonitoring()

    useEffect(() => {
      const renderTime = performance.now() - renderStartRef.current
      trackRenderTime(componentName, renderTime)
    })

    renderStartRef.current = performance.now()

    return <Component {...props} />
  }
}

/**
 * Hook to measure and track async operation performance
 */
export function usePerformanceTimer() {
  const { trackCustomMetric } = usePerformanceMonitoring()

  const measureAsync = useCallback(
    async (
      operationName: string,
      operation: () => Promise<any>,
      metadata?: Record<string, any>
    ): Promise<any> => {
      const startTime = performance.now()
      
      try {
        const result = await operation()
        const duration = performance.now() - startTime
        
        await trackCustomMetric(operationName, duration, 'ms', {
          ...metadata,
          success: true
        })
        
        return result
      } catch (error) {
        const duration = performance.now() - startTime
        
        await trackCustomMetric(operationName, duration, 'ms', {
          ...metadata,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error'
        })
        
        throw error
      }
    },
    [trackCustomMetric]
  )

  const measureSync = useCallback(
    (
      operationName: string,
      operation: () => any,
      metadata?: Record<string, any>
    ): any => {
      const startTime = performance.now()
      
      try {
        const result = operation()
        const duration = performance.now() - startTime
        
        trackCustomMetric(operationName, duration, 'ms', {
          ...metadata,
          success: true
        })
        
        return result
      } catch (error) {
        const duration = performance.now() - startTime
        
        trackCustomMetric(operationName, duration, 'ms', {
          ...metadata,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error'
        })
        
        throw error
      }
    },
    [trackCustomMetric]
  )

  return {
    measureAsync,
    measureSync
  }
}
