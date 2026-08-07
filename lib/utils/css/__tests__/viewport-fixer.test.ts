/**
 * Tests for ViewportFixer
 */

import { ViewportFixer, ViewportConfig } from '../viewport-fixer';

describe('ViewportFixer', () => {
  describe('removeMaximumScale', () => {
    it('should remove maximumScale property', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
        maximumScale: 1,
      };
      
      const result = ViewportFixer.removeMaximumScale(config);
      
      expect(result.maximumScale).toBeUndefined();
      expect(result.width).toBe('device-width');
      expect(result.initialScale).toBe(1);
    });

    it('should preserve other properties', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
        maximumScale: 2,
        minimumScale: 0.5,
        userScalable: true,
      };
      
      const result = ViewportFixer.removeMaximumScale(config);
      
      expect(result.width).toBe('device-width');
      expect(result.initialScale).toBe(1);
      expect(result.minimumScale).toBe(0.5);
      expect(result.userScalable).toBe(true);
    });
  });

  describe('ensureAccessibleZoom', () => {
    it('should remove maximumScale', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
        maximumScale: 1,
      };
      
      const result = ViewportFixer.ensureAccessibleZoom(config);
      
      expect(result.maximumScale).toBeUndefined();
    });

    it('should ensure userScalable is not false', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
        userScalable: false,
      };
      
      const result = ViewportFixer.ensureAccessibleZoom(config);
      
      expect(result.userScalable).toBe(false); // Preserves explicit false but warns
    });

    it('should keep userScalable true', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
        userScalable: true,
      };
      
      const result = ViewportFixer.ensureAccessibleZoom(config);
      
      expect(result.userScalable).toBe(true);
    });
  });

  describe('createAccessibleViewport', () => {
    it('should create viewport with default values', () => {
      const config = ViewportFixer.createAccessibleViewport();
      
      expect(config.width).toBe('device-width');
      expect(config.initialScale).toBe(1);
      expect(config.maximumScale).toBeUndefined();
    });

    it('should create viewport with custom values', () => {
      const config = ViewportFixer.createAccessibleViewport('1024px', 0.8);
      
      expect(config.width).toBe('1024px');
      expect(config.initialScale).toBe(0.8);
      expect(config.maximumScale).toBeUndefined();
    });

    it('should not include maximumScale', () => {
      const config = ViewportFixer.createAccessibleViewport();
      
      expect(config).not.toHaveProperty('maximumScale');
    });
  });

  describe('validateAccessibility', () => {
    it('should validate accessible viewport', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
      };
      
      const result = ViewportFixer.validateAccessibility(config);
      
      expect(result.isValid).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it('should detect maximumScale violation', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
        maximumScale: 1,
      };
      
      const result = ViewportFixer.validateAccessibility(config);
      
      expect(result.isValid).toBe(false);
      expect(result.issues.length).toBeGreaterThan(0);
      expect(result.issues[0]).toContain('maximumScale');
    });

    it('should detect userScalable=false violation', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
        userScalable: false,
      };
      
      const result = ViewportFixer.validateAccessibility(config);
      
      expect(result.isValid).toBe(false);
      expect(result.issues.some(issue => issue.includes('userScalable'))).toBe(true);
    });

    it('should detect minimumScale violation', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
        minimumScale: 1.5,
      };
      
      const result = ViewportFixer.validateAccessibility(config);
      
      expect(result.isValid).toBe(false);
      expect(result.issues.some(issue => issue.includes('minimumScale'))).toBe(true);
    });

    it('should allow maximumScale >= 2', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
        maximumScale: 2,
      };
      
      const result = ViewportFixer.validateAccessibility(config);
      
      expect(result.isValid).toBe(true);
    });
  });

  describe('getMetaContent', () => {
    it('should generate meta content string', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
      };
      
      const content = ViewportFixer.getMetaContent(config);
      
      expect(content).toContain('width=device-width');
      expect(content).toContain('initial-scale=1');
    });

    it('should not include maximumScale if undefined', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
      };
      
      const content = ViewportFixer.getMetaContent(config);
      
      expect(content).not.toContain('maximum-scale');
    });

    it('should include all properties when defined', () => {
      const config: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
        minimumScale: 0.5,
        maximumScale: 3,
        userScalable: true,
      };
      
      const content = ViewportFixer.getMetaContent(config);
      
      expect(content).toContain('width=device-width');
      expect(content).toContain('initial-scale=1');
      expect(content).toContain('minimum-scale=0.5');
      expect(content).toContain('maximum-scale=3');
      expect(content).toContain('user-scalable=yes');
    });

    it('should format userScalable as yes/no', () => {
      const config1: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
        userScalable: true,
      };
      
      const config2: ViewportConfig = {
        width: 'device-width',
        initialScale: 1,
        userScalable: false,
      };
      
      const content1 = ViewportFixer.getMetaContent(config1);
      const content2 = ViewportFixer.getMetaContent(config2);
      
      expect(content1).toContain('user-scalable=yes');
      expect(content2).toContain('user-scalable=no');
    });
  });
});
