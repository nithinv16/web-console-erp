/**
 * Tests for PerformanceOptimizer
 */

import { PerformanceOptimizer, getPerformanceOptimizer, supportsWillChange, measureAnimationPerformance } from '../performance-optimizer';

describe('PerformanceOptimizer', () => {
  let optimizer: PerformanceOptimizer;
  let element: HTMLElement;

  beforeEach(() => {
    optimizer = new PerformanceOptimizer({
      maxWillChangeElements: 5,
      willChangeTimeout: 100,
      autoCleanup: false, // Disable for testing
    });
    element = document.createElement('div');
    document.body.appendChild(element);
  });

  afterEach(() => {
    optimizer.cleanupAll();
    document.body.removeChild(element);
  });

  describe('addWillChange', () => {
    it('should add will-change property with valid properties', () => {
      optimizer.addWillChange(element, ['transform', 'opacity']);
      
      expect(element.style.willChange).toBe('transform, opacity');
    });

    it('should filter out invalid properties', () => {
      optimizer.addWillChange(element, ['transform', 'width', 'opacity']);
      
      expect(element.style.willChange).toBe('transform, opacity');
      expect(element.style.willChange).not.toContain('width');
    });

    it('should only allow transform, opacity, and filter', () => {
      optimizer.addWillChange(element, ['transform']);
      expect(element.style.willChange).toContain('transform');
      
      optimizer.addWillChange(element, ['opacity']);
      expect(element.style.willChange).toContain('opacity');
      
      optimizer.addWillChange(element, ['filter']);
      expect(element.style.willChange).toContain('filter');
    });

    it('should track active hints', () => {
      optimizer.addWillChange(element, ['transform']);
      
      expect(optimizer.getActiveHintsCount()).toBe(1);
    });

    it('should not add will-change for empty properties', () => {
      const initialCount = optimizer.getActiveHintsCount();
      optimizer.addWillChange(element, []);
      
      expect(optimizer.getActiveHintsCount()).toBe(initialCount);
    });
  });

  describe('removeWillChange', () => {
    it('should remove will-change property', () => {
      optimizer.addWillChange(element, ['transform']);
      optimizer.removeWillChange(element);
      
      expect(element.style.willChange).toBe('auto');
    });

    it('should remove from active hints', () => {
      optimizer.addWillChange(element, ['transform']);
      optimizer.removeWillChange(element);
      
      expect(optimizer.getActiveHintsCount()).toBe(0);
    });
  });

  describe('optimizeForAnimation', () => {
    it('should optimize for fade animation', () => {
      optimizer.optimizeForAnimation(element, 'fade');
      
      expect(element.style.willChange).toContain('opacity');
    });

    it('should optimize for slide animation', () => {
      optimizer.optimizeForAnimation(element, 'slide');
      
      expect(element.style.willChange).toContain('transform');
    });

    it('should optimize for scale animation', () => {
      optimizer.optimizeForAnimation(element, 'scale');
      
      expect(element.style.willChange).toContain('transform');
    });

    it('should optimize for rotate animation', () => {
      optimizer.optimizeForAnimation(element, 'rotate');
      
      expect(element.style.willChange).toContain('transform');
    });
  });

  describe('prepareAnimation and completeAnimation', () => {
    it('should prepare element for animation', () => {
      optimizer.prepareAnimation(element, ['transform']);
      
      expect(element.style.willChange).toBe('transform');
      expect(optimizer.hasWillChange(element)).toBe(true);
    });

    it('should complete animation and cleanup', (done) => {
      optimizer.prepareAnimation(element, ['transform']);
      optimizer.completeAnimation(element);
      
      // Should cleanup after a short delay
      setTimeout(() => {
        expect(element.style.willChange).toBe('auto');
        done();
      }, 150);
    });
  });

  describe('hasWillChange', () => {
    it('should return true when element has will-change', () => {
      optimizer.addWillChange(element, ['transform']);
      
      expect(optimizer.hasWillChange(element)).toBe(true);
    });

    it('should return false when element does not have will-change', () => {
      expect(optimizer.hasWillChange(element)).toBe(false);
    });
  });

  describe('getRecommendedProperties', () => {
    it('should recommend transform for layout properties', () => {
      const recommendations = optimizer.getRecommendedProperties(['width', 'height']);
      
      expect(recommendations).toContain('transform');
    });

    it('should recommend opacity for opacity changes', () => {
      const recommendations = optimizer.getRecommendedProperties(['opacity']);
      
      expect(recommendations).toContain('opacity');
    });

    it('should recommend both for mixed properties', () => {
      const recommendations = optimizer.getRecommendedProperties(['left', 'opacity']);
      
      expect(recommendations).toContain('transform');
      expect(recommendations).toContain('opacity');
    });

    it('should provide defaults for unknown properties', () => {
      const recommendations = optimizer.getRecommendedProperties(['color']);
      
      expect(recommendations).toEqual(['transform', 'opacity']);
    });
  });

  describe('cleanupAll', () => {
    it('should remove all will-change hints', () => {
      const el1 = document.createElement('div');
      const el2 = document.createElement('div');
      document.body.appendChild(el1);
      document.body.appendChild(el2);
      
      optimizer.addWillChange(el1, ['transform']);
      optimizer.addWillChange(el2, ['opacity']);
      
      expect(optimizer.getActiveHintsCount()).toBe(2);
      
      optimizer.cleanupAll();
      
      expect(optimizer.getActiveHintsCount()).toBe(0);
      expect(el1.style.willChange).toBe('auto');
      expect(el2.style.willChange).toBe('auto');
      
      document.body.removeChild(el1);
      document.body.removeChild(el2);
    });
  });

  describe('max elements limit', () => {
    it('should cleanup oldest hint when limit exceeded', () => {
      const elements: HTMLElement[] = [];
      
      // Create more elements than the limit
      for (let i = 0; i < 6; i++) {
        const el = document.createElement('div');
        document.body.appendChild(el);
        elements.push(el);
        optimizer.addWillChange(el, ['transform']);
      }
      
      // Should not exceed max limit
      expect(optimizer.getActiveHintsCount()).toBeLessThanOrEqual(5);
      
      // Cleanup
      elements.forEach(el => document.body.removeChild(el));
    });
  });
});

describe('getPerformanceOptimizer', () => {
  it('should return singleton instance', () => {
    const optimizer1 = getPerformanceOptimizer();
    const optimizer2 = getPerformanceOptimizer();
    
    expect(optimizer1).toBe(optimizer2);
  });
});

describe('supportsWillChange', () => {
  it('should detect will-change support', () => {
    const supported = supportsWillChange();
    
    expect(typeof supported).toBe('boolean');
  });
});

describe('measureAnimationPerformance', () => {
  it('should measure animation performance', async () => {
    const element = document.createElement('div');
    document.body.appendChild(element);
    
    const metrics = await measureAnimationPerformance(() => {
      element.style.transform = 'translateX(100px)';
    }, 100);
    
    expect(metrics).toHaveProperty('fps');
    expect(metrics).toHaveProperty('droppedFrames');
    expect(metrics).toHaveProperty('averageFrameTime');
    expect(typeof metrics.fps).toBe('number');
    expect(typeof metrics.droppedFrames).toBe('number');
    expect(typeof metrics.averageFrameTime).toBe('number');
    
    document.body.removeChild(element);
  });

  it('should return valid FPS values', async () => {
    const metrics = await measureAnimationPerformance(() => {
      // Simple animation
    }, 100);
    
    expect(metrics.fps).toBeGreaterThan(0);
    expect(metrics.fps).toBeLessThanOrEqual(120); // Max reasonable FPS
  });
});
