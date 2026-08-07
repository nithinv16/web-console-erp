/**
 * Tests for AnimationAuditor
 */

import { AnimationAuditor, auditAnimations } from '../animation-auditor';

describe('AnimationAuditor', () => {
  let auditor: AnimationAuditor;

  beforeEach(() => {
    auditor = new AnimationAuditor();
  });

  describe('auditCSS', () => {
    it('should detect layout-triggering properties in keyframes', () => {
      const css = `
        @keyframes slideIn {
          from { left: -100px; }
          to { left: 0; }
        }
      `;
      
      const issues = auditor.auditCSS(css, 'test.css');
      
      expect(issues.length).toBeGreaterThan(0);
      expect(issues[0].problematicProperties).toContain('left');
      expect(issues[0].severity).toBe('high');
    });

    it('should detect width/height animations', () => {
      const css = `
        @keyframes expand {
          from { width: 0; height: 0; }
          to { width: 100px; height: 100px; }
        }
      `;
      
      const issues = auditor.auditCSS(css, 'test.css');
      
      expect(issues[0].problematicProperties).toContain('width');
      expect(issues[0].problematicProperties).toContain('height');
    });

    it('should not flag transform-based animations', () => {
      const css = `
        @keyframes optimized {
          from { transform: translateX(-100px); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
      `;
      
      const issues = auditor.auditCSS(css, 'test.css');
      
      expect(issues).toHaveLength(0);
    });

    it('should detect problematic transitions', () => {
      const css = `
        .element {
          transition: width 0.3s ease;
        }
      `;
      
      const issues = auditor.auditCSS(css, 'test.css');
      
      expect(issues.length).toBeGreaterThan(0);
      expect(issues[0].animationName).toBe('transition');
    });

    it('should provide recommendations', () => {
      const css = `
        @keyframes move {
          from { left: 0; }
          to { left: 100px; }
        }
      `;
      
      const issues = auditor.auditCSS(css, 'test.css');
      
      expect(issues[0].recommendation).toContain('translateX');
    });
  });

  describe('isOptimized', () => {
    it('should return true for GPU-accelerated properties', () => {
      expect(auditor.isOptimized('transform')).toBe(true);
      expect(auditor.isOptimized('opacity')).toBe(true);
      expect(auditor.isOptimized('filter')).toBe(true);
    });

    it('should return false for layout properties', () => {
      expect(auditor.isOptimized('width')).toBe(false);
      expect(auditor.isOptimized('left')).toBe(false);
      expect(auditor.isOptimized('top')).toBe(false);
    });
  });

  describe('getOptimizedAlternative', () => {
    it('should suggest transform alternatives', () => {
      expect(auditor.getOptimizedAlternative('left')).toContain('translateX');
      expect(auditor.getOptimizedAlternative('top')).toContain('translateY');
      expect(auditor.getOptimizedAlternative('width')).toContain('scaleX');
      expect(auditor.getOptimizedAlternative('height')).toContain('scaleY');
    });
  });

  describe('generateReport', () => {
    it('should generate audit report', () => {
      const css = `
        @keyframes anim1 {
          from { left: 0; }
          to { left: 100px; }
        }
        @keyframes anim2 {
          from { width: 0; }
          to { width: 100px; }
        }
      `;
      
      const issues = auditor.auditCSS(css, 'test.css');
      const report = auditor.generateReport(issues);
      
      expect(report.totalAnimations).toBe(2);
      expect(report.needsOptimization).toBe(2);
      expect(report.issues).toHaveLength(2);
    });
  });
});

describe('auditAnimations', () => {
  it('should audit multiple CSS files', async () => {
    const files = [
      {
        path: 'file1.css',
        content: '@keyframes slide { from { left: 0; } to { left: 100px; } }'
      },
      {
        path: 'file2.css',
        content: '@keyframes fade { from { opacity: 0; } to { opacity: 1; } }'
      }
    ];
    
    const result = await auditAnimations(files);
    
    expect(result.totalAnimations).toBeGreaterThan(0);
    expect(result.issues).toBeDefined();
  });
});
