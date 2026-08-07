/**
 * Animation Performance Optimizer
 * 
 * Manages will-change hints and optimizes animation performance
 * Automatically adds and removes will-change to prevent memory issues
 */

export interface PerformanceHint {
  element: HTMLElement;
  properties: string[];
  addedAt: number;
}

export interface OptimizationConfig {
  maxWillChangeElements: number;
  willChangeTimeout: number;
  autoCleanup: boolean;
}

const DEFAULT_CONFIG: OptimizationConfig = {
  maxWillChangeElements: 10,
  willChangeTimeout: 1000, // Remove will-change after 1 second
  autoCleanup: true
};

export class PerformanceOptimizer {
  private activeHints: Map<HTMLElement, PerformanceHint> = new Map();
  private config: OptimizationConfig;
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor(config: Partial<OptimizationConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Add will-change hint to an element
   */
  addWillChange(element: HTMLElement, properties: string[]): void {
    // Validate properties - only allow transform and opacity
    const validProperties = this.validateProperties(properties);
    
    if (validProperties.length === 0) {
      console.warn('[PerformanceOptimizer] No valid properties provided for will-change');
      return;
    }

    // Check if we've exceeded the maximum number of elements
    if (this.activeHints.size >= this.config.maxWillChangeElements) {
      this.cleanupOldestHint();
    }

    // Apply will-change
    element.style.willChange = validProperties.join(', ');

    // Track the hint
    this.activeHints.set(element, {
      element,
      properties: validProperties,
      addedAt: Date.now()
    });

    // Schedule cleanup if auto-cleanup is enabled
    if (this.config.autoCleanup) {
      this.scheduleCleanup(element);
    }
  }

  /**
   * Remove will-change hint from an element
   */
  removeWillChange(element: HTMLElement): void {
    element.style.willChange = 'auto';
    this.activeHints.delete(element);
  }

  /**
   * Validate that properties are GPU-accelerated
   */
  private validateProperties(properties: string[]): string[] {
    const allowedProperties = ['transform', 'opacity', 'filter'];
    
    return properties.filter(prop => {
      const isValid = allowedProperties.includes(prop);
      
      if (!isValid) {
        console.warn(
          `[PerformanceOptimizer] Property "${prop}" is not recommended for will-change. ` +
          `Use transform, opacity, or filter instead.`
        );
      }
      
      return isValid;
    });
  }

  /**
   * Schedule automatic cleanup of will-change
   */
  private scheduleCleanup(element: HTMLElement): void {
    setTimeout(() => {
      if (this.activeHints.has(element)) {
        this.removeWillChange(element);
      }
    }, this.config.willChangeTimeout);
  }

  /**
   * Remove the oldest will-change hint
   */
  private cleanupOldestHint(): void {
    let oldestElement: HTMLElement | null = null;
    let oldestTime = Infinity;

    this.activeHints.forEach((hint, element) => {
      if (hint.addedAt < oldestTime) {
        oldestTime = hint.addedAt;
        oldestElement = element;
      }
    });

    if (oldestElement) {
      this.removeWillChange(oldestElement);
    }
  }

  /**
   * Clean up all will-change hints
   */
  cleanupAll(): void {
    const elements = Array.from(this.activeHints.keys());
    elements.forEach(element => {
      this.removeWillChange(element);
    });
  }

  /**
   * Get active hints count
   */
  getActiveHintsCount(): number {
    return this.activeHints.size;
  }

  /**
   * Optimize an element for animation
   */
  optimizeForAnimation(element: HTMLElement, animationType: 'fade' | 'slide' | 'scale' | 'rotate'): void {
    const propertyMap: Record<string, string[]> = {
      fade: ['opacity'],
      slide: ['transform'],
      scale: ['transform'],
      rotate: ['transform']
    };

    const properties = propertyMap[animationType] || ['transform', 'opacity'];
    this.addWillChange(element, properties);
  }

  /**
   * Add will-change before animation starts
   */
  prepareAnimation(element: HTMLElement, properties: string[]): void {
    this.addWillChange(element, properties);
  }

  /**
   * Remove will-change after animation completes
   */
  completeAnimation(element: HTMLElement): void {
    // Wait a bit to ensure animation is complete
    setTimeout(() => {
      this.removeWillChange(element);
    }, 100);
  }

  /**
   * Check if an element has will-change applied
   */
  hasWillChange(element: HTMLElement): boolean {
    return this.activeHints.has(element);
  }

  /**
   * Get recommended properties for an animation
   */
  getRecommendedProperties(cssProperties: string[]): string[] {
    const recommendations: string[] = [];

    if (cssProperties.some(p => ['width', 'height', 'left', 'right', 'top', 'bottom'].includes(p))) {
      recommendations.push('transform');
    }

    if (cssProperties.includes('opacity')) {
      recommendations.push('opacity');
    }

    return recommendations.length > 0 ? recommendations : ['transform', 'opacity'];
  }
}

/**
 * Global performance optimizer instance
 */
let globalOptimizer: PerformanceOptimizer | null = null;

/**
 * Get or create the global optimizer instance
 */
export function getPerformanceOptimizer(): PerformanceOptimizer {
  if (!globalOptimizer) {
    globalOptimizer = new PerformanceOptimizer();
  }
  return globalOptimizer;
}

/**
 * Hook for React components to use performance optimization
 */
export function useAnimationOptimization() {
  const optimizer = getPerformanceOptimizer();

  return {
    /**
     * Prepare an element for animation
     */
    prepare: (element: HTMLElement | null, properties: string[]) => {
      if (element) {
        optimizer.prepareAnimation(element, properties);
      }
    },

    /**
     * Complete animation and cleanup
     */
    complete: (element: HTMLElement | null) => {
      if (element) {
        optimizer.completeAnimation(element);
      }
    },

    /**
     * Optimize for specific animation type
     */
    optimize: (element: HTMLElement | null, type: 'fade' | 'slide' | 'scale' | 'rotate') => {
      if (element) {
        optimizer.optimizeForAnimation(element, type);
      }
    }
  };
}

/**
 * Decorator for adding performance optimization to animation functions
 */
export function withPerformanceOptimization<T extends (...args: any[]) => any>(
  fn: T,
  properties: string[] = ['transform', 'opacity']
): T {
  return ((...args: any[]) => {
    const element = args[0] as HTMLElement;
    const optimizer = getPerformanceOptimizer();

    if (element instanceof HTMLElement) {
      optimizer.prepareAnimation(element, properties);
      
      const result = fn(...args);
      
      // If the function returns a promise, wait for it
      if (result instanceof Promise) {
        return result.finally(() => {
          optimizer.completeAnimation(element);
        });
      }
      
      // Otherwise, cleanup after a short delay
      optimizer.completeAnimation(element);
      return result;
    }

    return fn(...args);
  }) as T;
}

/**
 * Utility to check if browser supports will-change
 */
export function supportsWillChange(): boolean {
  if (typeof window === 'undefined') return false;
  
  const testElement = document.createElement('div');
  return 'willChange' in testElement.style;
}

/**
 * Analyze animation performance
 */
export interface PerformanceMetrics {
  fps: number;
  droppedFrames: number;
  averageFrameTime: number;
}

export function measureAnimationPerformance(
  callback: () => void,
  duration: number = 1000
): Promise<PerformanceMetrics> {
  return new Promise((resolve) => {
    const frames: number[] = [];
    let lastTime = performance.now();
    let animationId: number;

    const measureFrame = () => {
      const currentTime = performance.now();
      const frameTime = currentTime - lastTime;
      frames.push(frameTime);
      lastTime = currentTime;

      if (currentTime - frames[0] < duration) {
        animationId = requestAnimationFrame(measureFrame);
      } else {
        cancelAnimationFrame(animationId);
        
        const averageFrameTime = frames.reduce((a, b) => a + b, 0) / frames.length;
        const fps = 1000 / averageFrameTime;
        const droppedFrames = frames.filter(t => t > 16.67).length; // 60fps = 16.67ms per frame

        resolve({
          fps: Math.round(fps),
          droppedFrames,
          averageFrameTime: Math.round(averageFrameTime * 100) / 100
        });
      }
    };

    callback();
    animationId = requestAnimationFrame(measureFrame);
  });
}

export default PerformanceOptimizer;
