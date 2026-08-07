/**
 * CSS Utilities Index
 * 
 * Exports all CSS-related utilities for browser compatibility,
 * vendor prefixes, and accessibility features.
 */

export {
  CSSCompatibilityFixer,
  BrowserFeatureDetector,
  getImageLoadingProps,
  getThemeColorMeta,
  type CSSCompatibilityRule,
  type CSSChange,
  type CSSFixResult,
} from './compatibility-fixer';

export {
  ViewportFixer,
  type ViewportConfig,
} from './viewport-fixer';
