# CSS Compatibility Utilities

This directory contains utilities for handling CSS browser compatibility issues, vendor prefixes, and accessibility features.

## Overview

The CSS compatibility utilities ensure that the application works correctly across all modern browsers (Chrome, Firefox, Safari, Edge) by:

1. **Adding vendor prefixes** alongside standard CSS properties
2. **Providing fallbacks** for unsupported features
3. **Ensuring accessibility** compliance (WCAG 2.1)
4. **Detecting browser features** and adapting accordingly

## Files

### `compatibility-fixer.ts`

Handles vendor prefixes and browser-specific CSS compatibility issues.

**Key Features:**
- Automatic vendor prefix addition
- Browser feature detection
- Image loading priority with Firefox fallback
- Theme color meta tag helpers

**Usage:**

```typescript
import { CSSCompatibilityFixer, BrowserFeatureDetector, getImageLoadingProps } from '@/lib/utils/css';

// Fix vendor prefixes in CSS
const fixedCSS = CSSCompatibilityFixer.fixVendorPrefixes(cssText);

// Check browser support
if (BrowserFeatureDetector.supportsFetchPriority()) {
  // Use fetchpriority
}

// Get image loading props with fallback
const props = getImageLoadingProps('high');
// Returns: { fetchpriority: 'high', loading: 'eager' } or just { loading: 'eager' }
```

### `viewport-fixer.ts`

Manages viewport configuration for accessibility compliance.

**Key Features:**
- Remove maximum scale restrictions (WCAG 2.1 SC 1.4.4)
- Validate viewport configurations
- Create accessible viewport settings

**Usage:**

```typescript
import { ViewportFixer } from '@/lib/utils/css';

// Create accessible viewport
const viewport = ViewportFixer.createAccessibleViewport();

// Validate existing viewport
const { isValid, issues } = ViewportFixer.validateAccessibility(config);

// Remove maximum scale
const fixed = ViewportFixer.removeMaximumScale(config);
```

## CSS Compatibility Rules

### Vendor Prefixes

The following properties are automatically handled with vendor prefixes:

1. **text-size-adjust**
   ```css
   -webkit-text-size-adjust: 100%;
   -moz-text-size-adjust: 100%;
   -ms-text-size-adjust: 100%;
   text-size-adjust: 100%;
   ```

2. **print-color-adjust**
   ```css
   -webkit-print-color-adjust: exact;
   color-adjust: exact;
   print-color-adjust: exact;
   ```

3. **user-select**
   ```css
   -webkit-user-select: none;
   -moz-user-select: none;
   -ms-user-select: none;
   user-select: none;
   ```

4. **appearance**
   ```css
   -webkit-appearance: none;
   -moz-appearance: none;
   appearance: none;
   ```

### Browser-Specific Fixes

#### Firefox

1. **min-height: auto** → **min-height: 0**
   - Firefox doesn't support `min-height: auto` for flex items
   - Use explicit `min-height: 0` instead

2. **fetchpriority attribute**
   - Not supported in Firefox
   - Falls back to `loading` attribute

3. **theme-color meta tag**
   - Limited support but degrades gracefully
   - No action needed

#### Safari

1. **Vendor prefixes required** for:
   - `-webkit-backdrop-filter`
   - `-webkit-user-select`
   - `-webkit-appearance`

#### Internet Explorer 10-11

1. **Grid layout**: Use `-ms-grid`
2. **Flexbox**: Use `-ms-flexbox`

## Components

### CompatibleImage

A wrapper around Next.js Image component with browser compatibility fallbacks.

**Usage:**

```tsx
import { CompatibleImage } from '@/components/common/CompatibleImage';

<CompatibleImage
  src="/image.jpg"
  alt="Description"
  width={500}
  height={300}
  loadingPriority="high" // or "low" or "auto"
/>
```

**Props:**
- `loadingPriority`: 'high' | 'low' | 'auto'
  - 'high': Load immediately (fetchpriority="high" or loading="eager")
  - 'low': Lazy load (fetchpriority="low" or loading="lazy")
  - 'auto': Browser decides

## Accessibility Features

### Viewport Configuration

**WCAG 2.1 Success Criterion 1.4.4 (Resize text)** requires:
- Users must be able to zoom up to 200%
- No `maximum-scale` restrictions
- `user-scalable` must not be disabled

**Implementation:**

```typescript
// ✅ Correct - Allows zoom
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // No maximumScale
}

// ❌ Incorrect - Prevents zoom
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1, // WCAG violation
}
```

### Text Size Adjustment

Prevents browsers from automatically adjusting text size, which can cause layout issues:

```css
html {
  text-size-adjust: 100%;
  -webkit-text-size-adjust: 100%;
}
```

### Print Styles

Ensures colors are preserved when printing:

```css
@media print {
  * {
    print-color-adjust: exact;
    color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
}
```

## Testing

### Browser Compatibility Testing

Test the application in:
- ✅ Chrome (latest)
- ✅ Firefox (latest)
- ✅ Safari (latest)
- ✅ Edge (latest)

### Accessibility Testing

1. **Zoom Test**: Verify content is readable at 200% zoom
2. **Print Test**: Verify colors are preserved when printing
3. **Text Scaling**: Verify layout doesn't break with large text

### Feature Detection

```typescript
import { BrowserFeatureDetector } from '@/lib/utils/css';

// Check browser
console.log(BrowserFeatureDetector.getBrowserName()); // 'firefox', 'chrome', etc.

// Check feature support
console.log(BrowserFeatureDetector.supportsFetchPriority()); // true/false
```

## Best Practices

1. **Always include standard properties** alongside vendor prefixes
2. **Place standard property last** so it takes precedence
3. **Provide fallbacks** for unsupported features
4. **Test across browsers** before deploying
5. **Never restrict zoom** (accessibility requirement)
6. **Use explicit values** instead of `auto` for Firefox compatibility

## Migration Guide

### Updating Existing Code

1. **Remove maximum scale restrictions:**
   ```typescript
   // Before
   maximumScale: 1,
   
   // After
   // Remove the line entirely
   ```

2. **Add vendor prefixes:**
   ```css
   /* Before */
   text-size-adjust: 100%;
   
   /* After */
   -webkit-text-size-adjust: 100%;
   -moz-text-size-adjust: 100%;
   text-size-adjust: 100%;
   ```

3. **Fix min-height for Firefox:**
   ```css
   /* Before */
   min-height: auto;
   
   /* After */
   min-height: 0;
   ```

## References

- [WCAG 2.1 Success Criterion 1.4.4](https://www.w3.org/WAI/WCAG21/Understanding/resize-text.html)
- [MDN: CSS Vendor Prefixes](https://developer.mozilla.org/en-US/docs/Glossary/Vendor_Prefix)
- [Can I Use](https://caniuse.com/) - Browser compatibility tables
- [MDN: fetchpriority](https://developer.mozilla.org/en-US/docs/Web/API/HTMLImageElement/fetchPriority)
