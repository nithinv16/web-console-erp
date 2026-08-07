/**
 * Tests for AnimationConverter
 */

import { AnimationConverter, createOptimizedAnimation } from '../animation-converter';

describe('AnimationConverter', () => {
  let converter: AnimationConverter;

  beforeEach(() => {
    converter = new AnimationConverter();
  });

  describe('convertAnimation', () => {
    it('should convert left to translateX', () => {
      const css = 'left: 100px;';
      const result = converter.convertAnimation(css);
      
      expect(result.optimized).toContain('translateX(100px)');
      expect(result.changes).toContain('Converted left to translateX');
    });

    it('should convert top to translateY', () => {
      const css = 'top: 50px;';
      const result = converter.convertAnimation(css);
      
      expect(result.optimized).toContain('translateY(50px)');
      expect(result.changes).toContain('Converted top to translateY');
    });

    it('should convert width to scale', () => {
      const css = 'width: 200px;';
      const result = converter.convertAnimation(css);
      
      expect(result.optimized).toContain('scaleX');
      expect(result.changes).toContain('Converted width to scaleX');
    });

    it('should convert height to scale', () => {
      const css = 'height: 150px;';
      const result = converter.convertAnimation(css);
      
      expect(result.optimized).toContain('scaleY');
      expect(result.changes).toContain('Converted height to scaleY');
    });

    it('should handle negative values', () => {
      const css = 'left: -50px;';
      const result = converter.convertAnimation(css);
      
      expect(result.optimized).toContain('translateX(-50px)');
    });

    it('should track all changes', () => {
      const css = 'left: 100px; top: 50px;';
      const result = converter.convertAnimation(css);
      
      expect(result.changes.length).toBeGreaterThan(0);
    });
  });

  describe('generateOptimizedKeyframes', () => {
    it('should generate optimized keyframes', () => {
      const keyframes = {
        '0%': { left: '0px', opacity: '0' },
        '100%': { left: '100px', opacity: '1' }
      };
      
      const result = converter.generateOptimizedKeyframes('slideIn', keyframes);
      
      expect(result).toContain('@keyframes slideIn');
      expect(result).toContain('translateX');
      expect(result).toContain('opacity');
    });

    it('should handle multiple properties', () => {
      const keyframes = {
        '0%': { left: '0px', top: '0px' },
        '100%': { left: '100px', top: '50px' }
      };
      
      const result = converter.generateOptimizedKeyframes('move', keyframes);
      
      expect(result).toContain('translateX');
      expect(result).toContain('translateY');
    });
  });

  describe('combineTransforms', () => {
    it('should combine multiple transforms', () => {
      const transforms = ['translateX(100px)', 'translateY(50px)', 'scale(1.2)'];
      const result = converter.combineTransforms(transforms);
      
      expect(result).toBe('transform: translateX(100px) translateY(50px) scale(1.2);');
    });

    it('should handle single transform', () => {
      const transforms = ['translateX(100px)'];
      const result = converter.combineTransforms(transforms);
      
      expect(result).toBe('transform: translateX(100px);');
    });
  });

  describe('isGPUAccelerated', () => {
    it('should return true for GPU-accelerated properties', () => {
      expect(converter.isGPUAccelerated('transform')).toBe(true);
      expect(converter.isGPUAccelerated('opacity')).toBe(true);
      expect(converter.isGPUAccelerated('filter')).toBe(true);
    });

    it('should return false for non-GPU properties', () => {
      expect(converter.isGPUAccelerated('width')).toBe(false);
      expect(converter.isGPUAccelerated('left')).toBe(false);
      expect(converter.isGPUAccelerated('color')).toBe(false);
    });
  });
});

describe('createOptimizedAnimation', () => {
  it('should create complete animation CSS', () => {
    const keyframes = {
      '0%': { opacity: '0', left: '0px' },
      '100%': { opacity: '1', left: '100px' }
    };
    
    const result = createOptimizedAnimation('fadeSlide', '0.3s', 'ease-in-out', keyframes);
    
    expect(result).toContain('@keyframes fadeSlide');
    expect(result).toContain('animation: fadeSlide 0.3s ease-in-out');
    expect(result).toContain('will-change: transform, opacity');
  });

  it('should include will-change hint', () => {
    const keyframes = {
      '0%': { transform: 'scale(0)' },
      '100%': { transform: 'scale(1)' }
    };
    
    const result = createOptimizedAnimation('scaleUp', '0.2s', 'ease', keyframes);
    
    expect(result).toContain('will-change');
  });
});
