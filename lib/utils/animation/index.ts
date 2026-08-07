/**
 * Animation Performance Optimization Module
 * 
 * Exports all animation utilities for GPU-accelerated, performant animations
 */

// Animation Auditor
export {
  AnimationAuditor,
  auditAnimations,
  type AnimationIssue,
  type AnimationAuditResult
} from './animation-auditor';

// Animation Converter
export {
  AnimationConverter,
  createOptimizedAnimation,
  type ConversionResult
} from './animation-converter';

// Performance Optimizer
export {
  PerformanceOptimizer,
  getPerformanceOptimizer,
  useAnimationOptimization,
  withPerformanceOptimization,
  supportsWillChange,
  measureAnimationPerformance,
  type PerformanceHint,
  type OptimizationConfig,
  type PerformanceMetrics
} from './performance-optimizer';

// Import for internal use
import { getPerformanceOptimizer as getOptimizer } from './performance-optimizer';

/**
 * Quick start: Apply optimized animation to an element
 */
export function applyOptimizedAnimation(
  element: HTMLElement,
  animationClass: string,
  onComplete?: () => void
): void {
  const optimizer = getOptimizer();
  
  // Prepare for animation
  optimizer.prepareAnimation(element, ['transform', 'opacity']);
  
  // Apply animation class
  element.classList.add(animationClass);
  
  // Listen for animation end
  const handleAnimationEnd = () => {
    optimizer.completeAnimation(element);
    element.removeEventListener('animationend', handleAnimationEnd);
    onComplete?.();
  };
  
  element.addEventListener('animationend', handleAnimationEnd);
}

/**
 * Quick start: Remove animation class and cleanup
 */
export function removeAnimation(element: HTMLElement, animationClass: string): void {
  element.classList.remove(animationClass);
  const optimizer = getOptimizer();
  optimizer.removeWillChange(element);
}

/**
 * Utility: Check if animations are supported
 */
export function supportsAnimations(): boolean {
  if (typeof window === 'undefined') return false;
  
  const testElement = document.createElement('div');
  return 'animation' in testElement.style || 'webkitAnimation' in testElement.style;
}

/**
 * Utility: Check if user prefers reduced motion
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Utility: Get safe animation duration based on user preferences
 */
export function getSafeAnimationDuration(duration: number): number {
  return prefersReducedMotion() ? 0.01 : duration;
}
