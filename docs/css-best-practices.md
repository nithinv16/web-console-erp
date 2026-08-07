# CSS Best Practices Guide

This guide provides comprehensive CSS best practices for the ERP application, focusing on browser compatibility, vendor prefixes, and modern CSS standards.

## Table of Contents

- [Vendor Prefix Usage](#vendor-prefix-usage)
- [Browser Compatibility Guidelines](#browser-compatibility-guidelines)
- [Viewport Configuration](#viewport-configuration)
- [CSS Property Standards](#css-property-standards)
- [Performance Considerations](#performance-considerations)
- [Testing and Validation](#testing-and-validation)

## Vendor Prefix Usage

### When to Use Vendor Prefixes

Vendor prefixes (`-webkit-`, `-moz-`, `-ms-`, `-o-`) are needed for experimental or non-standard CSS features. However, modern CSS properties should be used without prefixes when possible.

### Rule 1: Standard Property First

**Always include the standard property after vendor-prefixed versions.**

```css
/* ❌ Bad: Only vendor prefix */
.element {
  -webkit-text-size-adjust: 100%;
}

/* ✅ Good: Vendor prefix + standard property */
.element {
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}

/* ✅ Good: Multiple prefixes + standard */
.element {
  -webkit-transform: translateX(10px);
  -moz-transform: translateX(10px);
  -ms-transform: translateX(10px);
  transform: translateX(10px);
}
```

### Rule 2: Order Matters

**Place vendor prefixes before the standard property.**

```css
/* ✅ Correct order */
.element {
  -webkit-appearance: none;
  -moz-appearance: none;
  appearance: none;
}

/* ❌ Wrong order - standard property gets overridden */
.element {
  appearance: none;
  -webkit-appearance: none;
}
```

### Common Properties Requiring Prefixes

#### Text Size Adjust

```css
/* Prevents text size adjustment on mobile devices */
html {
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}
```

#### Print Color Adjust

```css
/* Ensures colors print correctly */
* {
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
  color-adjust: exact; /* Older standard name */
}
```

#### Appearance

```css
/* Removes default browser styling */
button,
input,
select {
  -webkit-appearance: none;
  -moz-appearance: none;
  appearance: none;
}
```

#### User Select

```css
/* Controls text selection */
.no-select {
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;
}
```

#### Backdrop Filter

```css
/* Blur effect behind element */
.glass-effect {
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}
```

### Using Our Compatibility Fixer

```typescript
import { CSSCompatibilityFixer } from '@/lib/utils/css/compatibility-fixer';

const fixer = new CSSCompatibilityFixer();

// Automatically add vendor prefixes
const css = `
  .element {
    text-size-adjust: 100%;
    appearance: none;
  }
`;

const compatibleCSS = fixer.fixVendorPrefixes(css);
// Result includes both vendor prefixes and standard properties
```

## Browser Compatibility Guidelines

### Supported Browsers

Our application targets:

- **Chrome**: Last 2 versions
- **Firefox**: Last 2 versions
- **Safari**: Last 2 versions
- **Edge**: Last 2 versions
- **Mobile Safari**: iOS 12+
- **Chrome Android**: Last 2 versions

### Browser-Specific Issues and Solutions

#### Firefox Compatibility

##### Issue 1: fetchpriority Attribute

```tsx
// ❌ Bad: fetchpriority not supported in Firefox
<img src="/image.jpg" fetchpriority="high" alt="Product" />

// ✅ Good: Provide fallback behavior
<img 
  src="/image.jpg" 
  fetchpriority="high"
  loading="eager" // Fallback for Firefox
  alt="Product" 
/>

// ✅ Better: Use our CompatibleImage component
import { CompatibleImage } from '@/components/common/CompatibleImage';

<CompatibleImage
  src="/image.jpg"
  priority={true}
  alt="Product"
/>
```

##### Issue 2: theme-color Meta Tag

```tsx
// ✅ Good: Graceful degradation
<meta name="theme-color" content="#0066cc" />
// Firefox ignores this but doesn't break
```

##### Issue 3: min-height: auto

```css
/* ❌ Bad: auto not supported in Firefox for min-height */
.element {
  min-height: auto;
}

/* ✅ Good: Use explicit value */
.element {
  min-height: 0;
}

/* ✅ Good: Use fit-content if needed */
.element {
  min-height: fit-content;
}
```

#### Safari Compatibility

##### Issue 1: Flexbox Bugs

```css
/* ❌ Bad: Safari flexbox bug with min-height */
.flex-container {
  display: flex;
  flex-direction: column;
}

.flex-item {
  min-height: 100px;
}

/* ✅ Good: Add flex-shrink */
.flex-item {
  min-height: 100px;
  flex-shrink: 0;
}
```

##### Issue 2: Position Sticky

```css
/* ✅ Good: Include -webkit- prefix for older Safari */
.sticky-header {
  position: -webkit-sticky;
  position: sticky;
  top: 0;
}
```

#### Chrome/Edge Compatibility

Most modern CSS works in Chrome/Edge, but be aware of:

```css
/* Scrollbar styling (Chromium only) */
.custom-scrollbar::-webkit-scrollbar {
  width: 8px;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
  background: #888;
  border-radius: 4px;
}

/* Provide fallback for Firefox */
.custom-scrollbar {
  scrollbar-width: thin;
  scrollbar-color: #888 transparent;
}
```

### Feature Detection

Use `@supports` for progressive enhancement:

```css
/* Base styles for all browsers */
.element {
  background: #fff;
}

/* Enhanced styles for supporting browsers */
@supports (backdrop-filter: blur(10px)) {
  .element {
    background: rgba(255, 255, 255, 0.8);
    backdrop-filter: blur(10px);
  }
}

/* Alternative for non-supporting browsers */
@supports not (backdrop-filter: blur(10px)) {
  .element {
    background: rgba(255, 255, 255, 0.95);
  }
}
```

## Viewport Configuration

### Accessibility-First Viewport

**Rule**: Never use `maximum-scale` or `user-scalable=no` as they prevent accessibility zoom.

```tsx
// ❌ Bad: Prevents user zoom (accessibility violation)
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

// ✅ Good: Allows user zoom
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  // No maximumScale or userScalable restrictions
};

// ✅ Better: Explicit accessibility support
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  minimumScale: 1,
  // Allow users to zoom up to 500%
  maximumScale: 5,
  userScalable: true,
};
```

### Responsive Meta Tags

```tsx
// app/layout.tsx
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0066cc',
};

export const metadata = {
  title: 'ERP System',
  description: 'Enterprise Resource Planning',
  // Mobile web app capable
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'ERP',
  },
};
```

## CSS Property Standards

### Deprecated Properties to Avoid

#### 1. -webkit-text-size-adjust (without standard)

```css
/* ❌ Bad */
html {
  -webkit-text-size-adjust: 100%;
}

/* ✅ Good */
html {
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}
```

#### 2. -webkit-print-color-adjust (without standard)

```css
/* ❌ Bad */
* {
  -webkit-print-color-adjust: exact;
}

/* ✅ Good */
* {
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
```

#### 3. Outdated Flexbox Syntax

```css
/* ❌ Bad: Old flexbox syntax */
.container {
  display: -webkit-box;
  -webkit-box-orient: vertical;
}

/* ✅ Good: Modern flexbox */
.container {
  display: flex;
  flex-direction: column;
}
```

### Modern CSS Properties

#### CSS Grid

```css
/* ✅ Good: Modern grid layout */
.grid-container {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 1rem;
}
```

#### CSS Custom Properties (Variables)

```css
/* ✅ Good: Use CSS variables for theming */
:root {
  --primary-color: #0066cc;
  --spacing-unit: 8px;
  --border-radius: 4px;
}

.button {
  background: var(--primary-color);
  padding: calc(var(--spacing-unit) * 2);
  border-radius: var(--border-radius);
}
```

#### Logical Properties

```css
/* ✅ Good: Use logical properties for i18n */
.element {
  margin-inline-start: 1rem; /* Instead of margin-left */
  margin-inline-end: 1rem;   /* Instead of margin-right */
  padding-block: 1rem;       /* Instead of padding-top/bottom */
}
```

#### Container Queries

```css
/* ✅ Good: Container queries for component-based responsive design */
.card-container {
  container-type: inline-size;
  container-name: card;
}

@container card (min-width: 400px) {
  .card {
    display: grid;
    grid-template-columns: 1fr 2fr;
  }
}
```

## Performance Considerations

### 1. Avoid Layout-Triggering Properties in Animations

See [Animation Guidelines](./animation-guidelines.md) for details.

```css
/* ❌ Bad: Triggers layout */
@keyframes slide {
  from { left: 0; }
  to { left: 100px; }
}

/* ✅ Good: Uses transform */
@keyframes slide {
  from { transform: translateX(0); }
  to { transform: translateX(100px); }
}
```

### 2. Use will-change Sparingly

```css
/* ❌ Bad: Overuse of will-change */
* {
  will-change: transform, opacity;
}

/* ✅ Good: Only on animated elements */
.animated-element {
  will-change: transform;
}

/* ✅ Better: Remove after animation */
.animated-element.animating {
  will-change: transform;
}
```

### 3. Optimize Selectors

```css
/* ❌ Bad: Overly specific selectors */
div.container > div.row > div.col > p.text {
  color: #333;
}

/* ✅ Good: Simple, reusable classes */
.text {
  color: #333;
}

/* ❌ Bad: Universal selector */
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

/* ✅ Good: Targeted reset */
*,
*::before,
*::after {
  box-sizing: border-box;
}

body {
  margin: 0;
  padding: 0;
}
```

### 4. Use CSS Containment

```css
/* ✅ Good: Isolate component rendering */
.card {
  contain: layout style paint;
}

.sidebar {
  contain: layout;
}
```

## Testing and Validation

### Browser Testing Checklist

- [ ] Test in Chrome (latest)
- [ ] Test in Firefox (latest)
- [ ] Test in Safari (latest)
- [ ] Test in Edge (latest)
- [ ] Test on iOS Safari
- [ ] Test on Chrome Android
- [ ] Test with browser DevTools device emulation

### CSS Validation Tools

```bash
# Run CSS compatibility checks
npm run css:check

# Scan for vendor prefix issues
npm run css:prefixes

# Validate CSS syntax
npm run css:validate
```

### Manual Testing

1. **Visual Regression Testing**
   - Compare screenshots across browsers
   - Check layout consistency
   - Verify colors and fonts

2. **Responsive Testing**
   - Test at different viewport sizes
   - Verify mobile layouts
   - Check tablet layouts

3. **Print Testing**
   - Test print stylesheets
   - Verify color-adjust works
   - Check page breaks

### Using Browser DevTools

#### Chrome DevTools

```javascript
// Check computed styles
const element = document.querySelector('.element');
const styles = window.getComputedStyle(element);
console.log(styles.transform); // Check if transform is applied

// Check for vendor prefixes
console.log(styles.webkitTransform); // Vendor-prefixed version
```

#### Firefox DevTools

- Use the Compatibility panel to see browser support
- Check for CSS warnings in the console
- Use the Inspector to see applied styles

## CSS Modules Best Practices

### File Organization

```
components/
  Button/
    Button.tsx
    Button.module.css
  Card/
    Card.tsx
    Card.module.css
```

### CSS Module Example

```css
/* Button.module.css */
.button {
  /* Base styles */
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  
  /* Vendor prefixes where needed */
  -webkit-appearance: none;
  appearance: none;
}

.button:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}

.primary {
  background: var(--primary-color);
  color: white;
}

.secondary {
  background: var(--secondary-color);
  color: white;
}
```

```tsx
// Button.tsx
import styles from './Button.module.css';

export function Button({ variant = 'primary', children, ...props }) {
  return (
    <button 
      className={`${styles.button} ${styles[variant]}`}
      {...props}
    >
      {children}
    </button>
  );
}
```

## Common Pitfalls

### 1. Forgetting Standard Properties

```css
/* ❌ Bad */
.element {
  -webkit-user-select: none;
}

/* ✅ Good */
.element {
  -webkit-user-select: none;
  -moz-user-select: none;
  user-select: none;
}
```

### 2. Using Deprecated Values

```css
/* ❌ Bad: min-height: auto not supported in Firefox */
.element {
  min-height: auto;
}

/* ✅ Good */
.element {
  min-height: 0;
}
```

### 3. Blocking User Zoom

```tsx
// ❌ Bad: Accessibility violation
export const viewport = {
  maximumScale: 1,
  userScalable: false,
};

// ✅ Good: Allow zoom
export const viewport = {
  width: 'device-width',
  initialScale: 1,
};
```

### 4. Overusing !important

```css
/* ❌ Bad: Overuse of !important */
.element {
  color: red !important;
  font-size: 16px !important;
}

/* ✅ Good: Use specificity correctly */
.element {
  color: red;
  font-size: 16px;
}

/* ✅ Acceptable: Override third-party styles */
.mui-override {
  color: red !important; /* Only when necessary */
}
```

## Resources

- [Can I Use](https://caniuse.com/) - Browser compatibility tables
- [MDN CSS Reference](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference)
- [CSS Tricks](https://css-tricks.com/) - CSS guides and tutorials
- [Autoprefixer](https://autoprefixer.github.io/) - Automatic vendor prefix tool
- [Browserslist](https://browsersl.ist/) - Target browser configuration

## Quick Reference

### Essential Vendor Prefixes

```css
/* Text adjustment */
-webkit-text-size-adjust: 100%;
text-size-adjust: 100%;

/* Appearance */
-webkit-appearance: none;
-moz-appearance: none;
appearance: none;

/* User select */
-webkit-user-select: none;
-moz-user-select: none;
user-select: none;

/* Backdrop filter */
-webkit-backdrop-filter: blur(10px);
backdrop-filter: blur(10px);

/* Print colors */
-webkit-print-color-adjust: exact;
print-color-adjust: exact;
```

### Browser-Specific Hacks (Use Sparingly)

```css
/* Safari only */
@supports (-webkit-appearance: none) and (not (overflow: overlay)) {
  .safari-only {
    /* Safari-specific styles */
  }
}

/* Firefox only */
@-moz-document url-prefix() {
  .firefox-only {
    /* Firefox-specific styles */
  }
}

/* Chrome/Edge only */
@supports (-webkit-appearance: none) and (not (-ms-ime-align: auto)) {
  .chrome-only {
    /* Chrome-specific styles */
  }
}
```

---

**Remember**: Write CSS that works across all browsers. Use vendor prefixes when needed, but always include the standard property. Test thoroughly across different browsers and devices.
