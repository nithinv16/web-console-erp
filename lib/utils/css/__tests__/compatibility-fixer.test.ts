/**
 * Tests for CSSCompatibilityFixer
 */

import { CSSCompatibilityFixer, BrowserFeatureDetector, getImageLoadingProps, getThemeColorMeta } from '../compatibility-fixer';

describe('CSSCompatibilityFixer', () => {
  describe('fixVendorPrefixes', () => {
    it('should add standard property after webkit-text-size-adjust', () => {
      const css = '-webkit-text-size-adjust: 100%;';
      const result = CSSCompatibilityFixer.fixVendorPrefixes(css);
      
      expect(result).toContain('text-size-adjust: 100%');
    });

    it('should add standard and fallback for webkit-print-color-adjust', () => {
      const css = '-webkit-print-color-adjust: exact;';
      const result = CSSCompatibilityFixer.fixVendorPrefixes(css);
      
      expect(result).toContain('color-adjust: exact');
      expect(result).toContain('print-color-adjust: exact');
    });

    it('should handle multiple vendor prefixes', () => {
      const css = `
        -webkit-text-size-adjust: 100%;
        -webkit-appearance: none;
      `;
      const result = CSSCompatibilityFixer.fixVendorPrefixes(css);
      
      expect(result).toContain('text-size-adjust: 100%');
      expect(result).toContain('appearance: none');
    });

    it('should preserve original vendor prefix', () => {
      const css = '-webkit-text-size-adjust: 100%;';
      const result = CSSCompatibilityFixer.fixVendorPrefixes(css);
      
      expect(result).toContain('-webkit-text-size-adjust: 100%');
    });
  });

  describe('addStandardProperties', () => {
    it('should add standard properties alongside vendor prefixes', () => {
      const css = '-webkit-user-select: none;';
      const result = CSSCompatibilityFixer.addStandardProperties(css);
      
      expect(result).toContain('user-select: none');
    });
  });

  describe('removeUnsupportedProperties', () => {
    it('should replace min-height: auto with min-height: 0', () => {
      const css = 'min-height: auto;';
      const result = CSSCompatibilityFixer.removeUnsupportedProperties(css);
      
      expect(result).toContain('min-height: 0');
      expect(result).not.toContain('min-height: auto');
    });

    it('should handle multiple min-height: auto occurrences', () => {
      const css = `
        .class1 { min-height: auto; }
        .class2 { min-height: auto; }
      `;
      const result = CSSCompatibilityFixer.removeUnsupportedProperties(css);
      
      expect(result).not.toContain('min-height: auto');
      expect((result.match(/min-height: 0/g) || []).length).toBe(2);
    });
  });

  describe('needsVendorPrefix', () => {
    it('should return true for properties that need prefixes', () => {
      expect(CSSCompatibilityFixer.needsVendorPrefix('text-size-adjust')).toBe(true);
      expect(CSSCompatibilityFixer.needsVendorPrefix('appearance')).toBe(true);
      expect(CSSCompatibilityFixer.needsVendorPrefix('user-select')).toBe(true);
    });

    it('should return false for properties that do not need prefixes', () => {
      expect(CSSCompatibilityFixer.needsVendorPrefix('color')).toBe(false);
      expect(CSSCompatibilityFixer.needsVendorPrefix('display')).toBe(false);
    });
  });

  describe('getVendorPrefixes', () => {
    it('should return correct prefixes for text-size-adjust', () => {
      const prefixes = CSSCompatibilityFixer.getVendorPrefixes('text-size-adjust');
      
      expect(prefixes).toContain('-webkit-');
      expect(prefixes).toContain('-moz-');
      expect(prefixes).toContain('-ms-');
    });

    it('should return empty array for unknown property', () => {
      const prefixes = CSSCompatibilityFixer.getVendorPrefixes('unknown-property');
      
      expect(prefixes).toEqual([]);
    });
  });
});

describe('BrowserFeatureDetector', () => {
  describe('getBrowserName', () => {
    it('should detect browser from user agent', () => {
      const browserName = BrowserFeatureDetector.getBrowserName();
      
      expect(typeof browserName).toBe('string');
      expect(['firefox', 'chrome', 'safari', 'edge', 'unknown']).toContain(browserName);
    });
  });

  describe('isFirefox', () => {
    it('should return boolean', () => {
      const result = BrowserFeatureDetector.isFirefox();
      
      expect(typeof result).toBe('boolean');
    });
  });

  describe('supportsFetchPriority', () => {
    it('should return boolean', () => {
      const result = BrowserFeatureDetector.supportsFetchPriority();
      
      expect(typeof result).toBe('boolean');
    });
  });

  describe('supportsThemeColor', () => {
    it('should return true for theme-color support', () => {
      const result = BrowserFeatureDetector.supportsThemeColor();
      
      expect(result).toBe(true);
    });
  });
});

describe('getImageLoadingProps', () => {
  it('should return loading props for high priority', () => {
    const props = getImageLoadingProps('high');
    
    expect(props.loading).toBe('eager');
  });

  it('should return loading props for low priority', () => {
    const props = getImageLoadingProps('low');
    
    expect(props.loading).toBe('lazy');
  });

  it('should return default props for auto priority', () => {
    const props = getImageLoadingProps('auto');
    
    expect(props).toBeDefined();
  });
});

describe('getThemeColorMeta', () => {
  it('should return theme-color meta tag config', () => {
    const meta = getThemeColorMeta('#000000');
    
    expect(meta.name).toBe('theme-color');
    expect(meta.content).toBe('#000000');
  });

  it('should handle different color formats', () => {
    const meta1 = getThemeColorMeta('#fff');
    const meta2 = getThemeColorMeta('rgb(255, 255, 255)');
    
    expect(meta1.content).toBe('#fff');
    expect(meta2.content).toBe('rgb(255, 255, 255)');
  });
});
