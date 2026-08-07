/**
 * Performance Utilities
 * 
 * Utilities for optimizing frontend performance including code splitting,
 * lazy loading, and performance monitoring.
 */

import { ComponentType, lazy } from 'react'

/**
 * Dynamic import with retry logic for better reliability
 */
export function dynamicImportWithRetry<T extends ComponentType<any>>(
  importFn: () => Promise<{ default: T }>,
  retries = 3,
  delay = 1000
): Promise<{ default: T }> {
  return new Promise((resolve, reject) => {
    importFn()
      .then(resolve)
      .catch((error) => {
        if (retries === 0) {
          reject(error)
          return
        }
        
        setTimeout(() => {
          dynamicImportWithRetry(importFn, retries - 1, delay)
            .then(resolve)
            .catch(reject)
        }, delay)
      })
  })
}

/**
 * Create a lazy-loaded component with retry logic
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importFn: () => Promise<{ default: T }>,
  retries = 3
) {
  return lazy(() => dynamicImportWithRetry(importFn, retries))
}

/**
 * Preload a component for faster subsequent loading
 */
export function preloadComponent(importFn: () => Promise<any>) {
  importFn()
}

/**
 * Performance mark for measuring custom metrics
 */
export function performanceMark(name: string) {
  if (typeof window !== 'undefined' && window.performance) {
    performance.mark(name)
  }
}

/**
 * Measure performance between two marks
 */
export function performanceMeasure(
  name: string,
  startMark: string,
  endMark: string
) {
  if (typeof window !== 'undefined' && window.performance) {
    try {
      performance.measure(name, startMark, endMark)
      const measure = performance.getEntriesByName(name)[0]
      return measure?.duration || 0
    } catch (error) {
      console.warn('Performance measurement failed:', error)
      return 0
    }
  }
  return 0
}

/**
 * Debounce function for performance optimization
 */
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null
  
  return function executedFunction(...args: Parameters<T>) {
    const later = () => {
      timeout = null
      func(...args)
    }
    
    if (timeout) {
      clearTimeout(timeout)
    }
    timeout = setTimeout(later, wait)
  }
}

/**
 * Throttle function for performance optimization
 */
export function throttle<T extends (...args: any[]) => any>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle: boolean = false
  
  return function executedFunction(...args: Parameters<T>) {
    if (!inThrottle) {
      func(...args)
      inThrottle = true
      setTimeout(() => {
        inThrottle = false
      }, limit)
    }
  }
}

/**
 * Check if an element is in viewport
 */
export function isInViewport(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect()
  return (
    rect.top >= 0 &&
    rect.left >= 0 &&
    rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) &&
    rect.right <= (window.innerWidth || document.documentElement.clientWidth)
  )
}

/**
 * Intersection Observer wrapper for lazy loading
 */
export function createIntersectionObserver(
  callback: IntersectionObserverCallback,
  options?: IntersectionObserverInit
): IntersectionObserver | null {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
    return null
  }
  
  return new IntersectionObserver(callback, {
    root: null,
    rootMargin: '50px',
    threshold: 0.01,
    ...options,
  })
}

/**
 * Request idle callback wrapper with fallback
 */
export function requestIdleCallback(
  callback: () => void,
  options?: { timeout?: number }
): number {
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    return window.requestIdleCallback(callback, options)
  }
  
  // Fallback to setTimeout
  return setTimeout(callback, 1) as unknown as number
}

/**
 * Cancel idle callback with fallback
 */
export function cancelIdleCallback(id: number) {
  if (typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
    window.cancelIdleCallback(id)
  } else {
    clearTimeout(id)
  }
}

/**
 * Get bundle size information (development only)
 */
export function logBundleSize() {
  if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
    const scripts = resources.filter(r => r.initiatorType === 'script')
    
    const totalSize = scripts.reduce((acc, script) => {
      return acc + (script.transferSize || 0)
    }, 0)
    
    console.log('📦 Bundle Information:')
    console.log(`Total Scripts: ${scripts.length}`)
    console.log(`Total Size: ${(totalSize / 1024).toFixed(2)} KB`)
    
    scripts
      .sort((a, b) => (b.transferSize || 0) - (a.transferSize || 0))
      .slice(0, 10)
      .forEach(script => {
        console.log(
          `  ${script.name.split('/').pop()}: ${((script.transferSize || 0) / 1024).toFixed(2)} KB`
        )
      })
  }
}

/**
 * Memory usage monitoring (Chrome only)
 */
export function getMemoryUsage() {
  if (
    typeof window !== 'undefined' &&
    'performance' in window &&
    'memory' in (performance as any)
  ) {
    const memory = (performance as any).memory
    return {
      usedJSHeapSize: (memory.usedJSHeapSize / 1048576).toFixed(2) + ' MB',
      totalJSHeapSize: (memory.totalJSHeapSize / 1048576).toFixed(2) + ' MB',
      jsHeapSizeLimit: (memory.jsHeapSizeLimit / 1048576).toFixed(2) + ' MB',
    }
  }
  return null
}
