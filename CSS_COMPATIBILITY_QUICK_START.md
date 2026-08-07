# CSS Compatibility Quick Start Guide

## Overview

This guide helps you quickly implement CSS compatibility fixes and use the new utilities in your code.

## What Was Fixed

✅ **Vendor Prefixes** - Added standard properties alongside vendor-prefixed ones  
✅ **Viewport Configuration** - Removed maximum scale to allow accessibility zoom  
✅ **Browser Fallbacks** - Added Firefox fallbacks for fetchpriority and other features  

## Quick Usage

### 1. Using Compatible Images

Replace standard Next.js Image components with CompatibleImage for better browser support:

```tsx
// Before
import Image from 'next/image';

<Image
  src="/image.jpg"
  alt="Description"
  width={500}
  height={300}
  priority
/>

// After
import { CompatibleImage } from '@/components/common/CompatibleImage';

<CompatibleImage
  src="/image.jpg"
  alt="Description"
  width={500}
  height={300}
  loadingPriority="high" // 'high', 'low', or 'auto'
/>
```

### 2. Using CSS Compatibility Classes

Apply pre-built compatibility classes in your components:

```tsx
// Disable text selection (cross-browser)
<div className="no-select">
  This text cannot be selected
</div>

// Remove default appearance (cross-browser)
<input className="no-appearance" type="text" />

// Backdrop blur with fallback
<div className="backdrop-blur">
  Content with blurred background
</div>

// Flex container with IE support
<div className="flex-container">
  Flex items
</div>

// Grid container with IE support
<div className="grid-container">
  Grid items
</div>
```

### 3. Browser Feature Detection

Check browser capabilities before using features:

```typescript
import { BrowserFeatureDetector } from '@/lib/utils/css';

// Check if fetchpriority is supported
if (BrowserFeatureDetector.supportsFetchPriority()) {
  // Use fetchpriority
} else {
  // Use fallback
}

// Check browser name
const browser = BrowserFeatureDetector.getBrowserName();
// Returns: 'firefox', 'chrome', 'safari', 'edge', or 'unknown'

// Check if Firefox
if (BrowserFeatureDetector.isFirefox()) {
  // Apply Firefox-specific logic
}
```

### 4. Viewport Configuration

Create accessible viewport configurations:

```typescript
import { ViewportFixer } from '@/lib/utils/css';

// Create WCAG-compliant viewport
const viewport = ViewportFixer.createAccessibleViewport();

// Validate existing viewport
const config = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1, // ❌ Accessibility issue
};

const { isValid, issues } = ViewportFixer.validateAccessibility(config);
if (!isValid) {
  console.error('Viewport issues:', issues);
}

// Fix viewport configuration
const fixed = ViewportFixer.removeMaximumScale(config);
```

### 5. CSS Vendor Prefixes

Add vendor prefixes programmatically:

```typescript
import { CSSCompatibilityFixer } from '@/lib/utils/css';

// Check if property needs vendor prefix
if (CSSCompatibilityFixer.needsVendorPrefix('user-select')) {
  const prefixes = CSSCompatibilityFixer.getVendorPrefixes('user-select');
  // Returns: ['-webkit-', '-moz-', '-ms-']
}

// Fix vendor prefixes in CSS string
const cssText = `
  .element {
    user-select: none;
  }
`;
const fixedCSS = CSSCompatibilityFixer.fixVendorPrefixes(cssText);
```

## Common Patterns

### Pattern 1: High-Priority Hero Image

```tsx
<CompatibleImage
  src="/hero.jpg"
  alt="Hero banner"
  width={1920}
  height={1080}
  loadingPriority="high"
  className="w-full h-auto"
/>
```

### Pattern 2: Lazy-Loaded Thumbnails

```tsx
<CompatibleImage
  src="/thumbnail.jpg"
  alt="Product thumbnail"
  width={200}
  height={200}
  loadingPriority="low"
  className="rounded-lg"
/>
```

### Pattern 3: Flex Layout with IE Support

```tsx
<div className="flex-container gap-4 p-4">
  <div className="flex-1">Column 1</div>
  <div className="flex-1">Column 2</div>
  <div className="flex-1">Column 3</div>
</div>
```

### Pattern 4: Grid Layout with IE Support

```tsx
<div className="grid-container gap-4">
  <div>Item 1</div>
  <div>Item 2</div>
  <div>Item 3</div>
</div>
```

### Pattern 5: Backdrop Blur with Fallback

```tsx
<div className="backdrop-blur p-6 rounded-lg">
  <h2>Modal Content</h2>
  <p>This has a blurred background with fallback</p>
</div>
```

## CSS Best Practices

### ✅ DO

```css
/* Include standard property after vendor prefixes */
.element {
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none; /* Standard property last */
}

/* Use explicit values for Firefox */
.flex-item {
  min-height: 0; /* Not 'auto' */
}

/* Provide fallbacks for advanced features */
.backdrop {
  background-color: rgba(255, 255, 255, 0.8); /* Fallback */
  backdrop-filter: blur(10px); /* Enhancement */
}
```

### ❌ DON'T

```css
/* Don't use only vendor prefixes */
.element {
  -webkit-user-select: none; /* ❌ Missing standard property */
}

/* Don't use min-height: auto for flex items */
.flex-item {
  min-height: auto; /* ❌ Not supported in Firefox */
}

/* Don't restrict zoom */
/* ❌ WCAG violation */
<meta name="viewport" content="maximum-scale=1">
```

## Testing Checklist

### Browser Testing

- [ ] Test in Chrome (latest)
- [ ] Test in Firefox (latest)
- [ ] Test in Safari (latest)
- [ ] Test in Edge (latest)

### Accessibility Testing

- [ ] Verify zoom works to 200%
- [ ] Test with browser zoom controls
- [ ] Verify text remains readable when zoomed
- [ ] Check layout doesn't break at 200% zoom

### Print Testing

- [ ] Print a page and verify colors are preserved
- [ ] Check that print styles apply correctly

## Troubleshooting

### Issue: Images not loading with priority

**Solution:** Use CompatibleImage component instead of Next.js Image:

```tsx
import { CompatibleImage } from '@/components/common/CompatibleImage';

<CompatibleImage loadingPriority="high" {...props} />
```

### Issue: Layout breaks in Firefox

**Solution:** Check for `min-height: auto` and replace with explicit values:

```css
/* Before */
.element {
  min-height: auto;
}

/* After */
.element {
  min-height: 0;
}
```

### Issue: Zoom not working on mobile

**Solution:** Ensure viewport doesn't have maximum-scale:

```typescript
// ✅ Correct
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // No maximumScale
}
```

### Issue: Vendor prefixes not working

**Solution:** Ensure standard property is placed last:

```css
/* ✅ Correct order */
.element {
  -webkit-property: value;
  -moz-property: value;
  property: value; /* Standard last */
}
```

## Migration Guide

### Step 1: Update Viewport Configuration

```typescript
// In app/layout.tsx
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Remove: maximumScale: 1,
}
```

### Step 2: Replace Image Components

```bash
# Find all Image imports
grep -r "from 'next/image'" --include="*.tsx"

# Replace with CompatibleImage where needed
```

### Step 3: Add Compatibility Classes

```tsx
// Add to elements that need cross-browser support
<div className="flex-container">
<div className="grid-container">
<div className="no-select">
<input className="no-appearance">
```

### Step 4: Test Across Browsers

Run the application in all target browsers and verify functionality.

## Resources

- **Full Documentation:** `lib/utils/css/README.md`
- **Completion Summary:** `TASK_3_CSS_COMPATIBILITY_COMPLETION.md`
- **Requirements:** `.kiro/specs/accessibility-performance-fixes/requirements.md`
- **Design:** `.kiro/specs/accessibility-performance-fixes/design.md`

## Support

For issues or questions:

1. Check the full documentation in `lib/utils/css/README.md`
2. Review the completion summary in `TASK_3_CSS_COMPATIBILITY_COMPLETION.md`
3. Refer to the design document for architectural decisions

## Next Steps

1. ✅ CSS compatibility issues resolved
2. ⏭️ Continue with Task 4: Optimize animation performance
3. ⏭️ Continue with Task 5: Remove unnecessary HTTP headers
4. ⏭️ Continue with Task 6: Eliminate inline styles

---

**Last Updated:** Task 3 Completion  
**Status:** ✅ Production Ready
