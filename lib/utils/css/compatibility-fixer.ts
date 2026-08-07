/**
 * CSS Compatibility Fixer
 * 
 * Provides utilities for handling browser-specific CSS compatibility issues
 * including vendor prefixes, fallbacks, and feature detection.
 */

export interface CSSCompatibilityRule {
  property: string;
  vendorPrefixes: string[];
  standardProperty: string;
  fallback?: string;
}

export interface CSSChange {
  property: string;
  oldValue: string;
  newValue: string;
  reason: string;
}

export interface CSSFixResult {
  fixed: boolean;
  changes: CSSChange[];
}

/**
 * CSS Compatibility Fixer Class
 * Handles automatic addition of vendor prefixes and standard properties
 */
export class CSSCompatibilityFixer {
  private static readonly COMPATIBILITY_RULES: CSSCompatibilityRule[] = [
    {
      property: '-webkit-text-size-adjust',
      vendorPrefixes: ['-webkit-', '-moz-', '-ms-'],
      standardProperty: 'text-size-adjust',
    },
    {
      property: '-webkit-print-color-adjust',
      vendorPrefixes: ['-webkit-'],
      standardProperty: 'print-color-adjust',
      fallback: 'color-adjust',
    },
    {
      property: '-webkit-appearance',
      vendorPrefixes: ['-webkit-', '-moz-'],
      standardProperty: 'appearance',
    },
    {
      property: '-webkit-user-select',
      vendorPrefixes: ['-webkit-', '-moz-', '-ms-'],
      standardProperty: 'user-select',
    },
  ];

  /**
   * Fix vendor prefixes in CSS text
   */
  static fixVendorPrefixes(cssText: string): string {
    let result = cssText;

    this.COMPATIBILITY_RULES.forEach((rule) => {
      // Add standard property after vendor-prefixed property
      const regex = new RegExp(`(${rule.property}:\\s*[^;]+;)`, 'g');
      result = result.replace(regex, (match) => {
        const value = match.split(':')[1].trim().replace(';', '');
        let replacement = match;
        
        // Add fallback if exists
        if (rule.fallback) {
          replacement += `\n  ${rule.fallback}: ${value};`;
        }
        
        // Add standard property
        replacement += `\n  ${rule.standardProperty}: ${value};`;
        
        return replacement;
      });
    });

    return result;
  }

  /**
   * Add standard properties alongside vendor prefixes
   */
  static addStandardProperties(cssText: string): string {
    return this.fixVendorPrefixes(cssText);
  }

  /**
   * Remove unsupported properties for specific browsers
   */
  static removeUnsupportedProperties(cssText: string, browser?: string): string {
    let result = cssText;

    // Remove min-height: auto for Firefox compatibility
    result = result.replace(/min-height:\s*auto;/g, 'min-height: 0;');

    return result;
  }

  /**
   * Generate compatible CSS from rules
   */
  static generateCompatibleCSS(rules: CSSCompatibilityRule[]): string {
    let css = '';

    rules.forEach((rule) => {
      // Add vendor prefixes
      rule.vendorPrefixes.forEach((prefix) => {
        css += `${prefix}${rule.standardProperty}: value;\n`;
      });

      // Add fallback if exists
      if (rule.fallback) {
        css += `${rule.fallback}: value;\n`;
      }

      // Add standard property
      css += `${rule.standardProperty}: value;\n`;
    });

    return css;
  }

  /**
   * Check if a property needs vendor prefixes
   */
  static needsVendorPrefix(property: string): boolean {
    return this.COMPATIBILITY_RULES.some(
      (rule) => rule.standardProperty === property
    );
  }

  /**
   * Get vendor prefixes for a property
   */
  static getVendorPrefixes(property: string): string[] {
    const rule = this.COMPATIBILITY_RULES.find(
      (r) => r.standardProperty === property
    );
    return rule?.vendorPrefixes || [];
  }
}

/**
 * Browser feature detection utilities
 */
export class BrowserFeatureDetector {
  /**
   * Check if fetchpriority is supported
   */
  static supportsFetchPriority(): boolean {
    if (typeof window === 'undefined') return false;
    
    // Check if fetchpriority is supported on link or img elements
    const link = document.createElement('link');
    return 'fetchPriority' in link;
  }

  /**
   * Check if theme-color meta tag is supported
   */
  static supportsThemeColor(): boolean {
    if (typeof window === 'undefined') return false;
    
    // Most modern browsers support theme-color
    // Firefox has limited support but degrades gracefully
    return true;
  }

  /**
   * Get browser name
   */
  static getBrowserName(): string {
    if (typeof window === 'undefined') return 'unknown';
    
    const userAgent = window.navigator.userAgent.toLowerCase();
    
    if (userAgent.includes('firefox')) return 'firefox';
    if (userAgent.includes('chrome')) return 'chrome';
    if (userAgent.includes('safari')) return 'safari';
    if (userAgent.includes('edge')) return 'edge';
    
    return 'unknown';
  }

  /**
   * Check if browser is Firefox
   */
  static isFirefox(): boolean {
    return this.getBrowserName() === 'firefox';
  }
}

/**
 * Image loading priority helper with Firefox fallback
 */
export function getImageLoadingProps(priority: 'high' | 'low' | 'auto' = 'auto') {
  const props: Record<string, string> = {};

  // Add fetchpriority for browsers that support it
  if (BrowserFeatureDetector.supportsFetchPriority()) {
    props.fetchpriority = priority;
  }

  // Add loading attribute as fallback
  if (priority === 'high') {
    props.loading = 'eager';
  } else if (priority === 'low') {
    props.loading = 'lazy';
  }

  return props;
}

/**
 * Theme color helper with graceful degradation
 */
export function getThemeColorMeta(color: string): { name: string; content: string } {
  // theme-color is supported in most browsers
  // Firefox has limited support but will gracefully ignore it
  return {
    name: 'theme-color',
    content: color,
  };
}

export default CSSCompatibilityFixer;
