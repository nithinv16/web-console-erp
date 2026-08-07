# Inline Styles Elimination - Quick Start Guide

## Overview

This guide helps you quickly eliminate inline styles from your components and adopt best practices for styling.

## Quick Commands

```bash
# Scan for inline styles
npm run scan:inline-styles

# Run linter to check for violations
npm run lint

# Fix auto-fixable issues
npm run lint:fix
```

## Current Status

Based on the latest scan:
- **Total files scanned**: 543
- **Files with inline styles**: 23
- **Total occurrences**: 41
- **High severity**: 18 (static styles - priority)
- **Medium severity**: 23
- **Low severity**: 0

## 3-Step Migration Process

### Step 1: Identify Inline Styles

Run the scanner to see where inline styles exist:

```bash
npm run scan:inline-styles
```

Review the generated report files:
- `inline-styles-report-*.json` - Machine-readable format
- `inline-styles-report-*.md` - Human-readable format

### Step 2: Convert to CSS Modules

#### For Static Styles (High Priority)

**Before:**
```tsx
<div style={{ color: 'red', padding: '10px', fontSize: '16px' }}>
  Content
</div>
```

**After:**
```tsx
// Component.module.css
.container {
  color: red;
  padding: 10px;
  font-size: 16px;
}

// Component.tsx
import styles from './Component.module.css';

<div className={styles.container}>
  Content
</div>
```

#### For Dynamic Styles

**Before:**
```tsx
<div style={{ width: `${width}px`, height: `${height}px` }}>
  Content
</div>
```

**After:**
```tsx
import { useDynamicStyles } from '@/lib/utils/styles';

function MyComponent({ width, height }) {
  const dynamicStyles = useDynamicStyles({
    width: `${width}px`,
    height: `${height}px`,
  });

  return (
    <div style={dynamicStyles} className={styles.container}>
      Content
    </div>
  );
}
```

### Step 3: Verify and Test

```bash
# Check for ESLint warnings
npm run lint

# Run your tests
npm test

# Test in development
npm run dev
```

## Common Patterns

### Pattern 1: Simple Static Styles

```tsx
// ❌ Before
<button style={{ backgroundColor: 'blue', color: 'white' }}>
  Click me
</button>

// ✅ After
// Button.module.css
.button {
  background-color: blue;
  color: white;
}

// Button.tsx
<button className={styles.button}>Click me</button>
```

### Pattern 2: Conditional Styles

```tsx
// ❌ Before
<div style={{ display: isVisible ? 'block' : 'none' }}>
  Content
</div>

// ✅ After
// Component.module.css
.visible { display: block; }
.hidden { display: none; }

// Component.tsx
<div className={isVisible ? styles.visible : styles.hidden}>
  Content
</div>
```

### Pattern 3: Dynamic Values

```tsx
// ❌ Before
<div style={{ width: `${progress}%` }}>
  Progress
</div>

// ✅ After
import { useDynamicStyles } from '@/lib/utils/styles';

const dynamicStyles = useDynamicStyles({
  width: `${progress}%`,
});

<div style={dynamicStyles} className={styles.progressBar}>
  Progress
</div>
```

### Pattern 4: Theme Colors

```tsx
// ❌ Before
<div style={{ color: theme.primaryColor }}>
  Content
</div>

// ✅ After
import { useThemeVariables } from '@/lib/utils/styles';

// In your app root
useThemeVariables({
  primaryColor: theme.primaryColor,
  secondaryColor: theme.secondaryColor,
});

// Component.module.css
.content {
  color: var(--theme-primary-color);
}

// Component.tsx
<div className={styles.content}>Content</div>
```

## Priority Directories to Fix

Based on scan results, focus on these directories first:

1. **components/ai** (9 occurrences)
2. **app/erp/accounting/invoices** (6 occurrences)
3. **components/common** (4 occurrences)
4. **components/barcode** (3 occurrences)

## Automated Conversion (Advanced)

For bulk conversion, use the extractor utility:

```typescript
import { inlineStyleExtractor } from '@/lib/utils/styles';

// Convert a single file
await inlineStyleExtractor.processComponentFile(
  './components/MyComponent.tsx'
);

// Convert multiple files
const files = [
  './components/Button.tsx',
  './components/Card.tsx',
];
await inlineStyleExtractor.processMultipleFiles(files);
```

**Note**: Always review and test after automated conversion!

## ESLint Integration

The project now warns about inline styles:

```tsx
// This will trigger a warning:
<div style={{ color: 'red' }}>Content</div>

// Warning message:
// "Inline styles are discouraged. Use CSS modules or the useDynamicStyles hook instead."
```

### Exceptions

Some files are exempt from the rule:
- Test files (`*.test.tsx`)
- Story files (`*.stories.tsx`)
- Style utility components
- Image optimization components

## Best Practices

### ✅ Do

- Use CSS modules for static styles
- Use `useDynamicStyles` for dynamic values
- Use CSS custom properties for theming
- Keep styles close to components
- Use semantic class names

### ❌ Don't

- Use inline styles for static values
- Mix inline styles with CSS modules unnecessarily
- Use inline styles for colors, padding, margins
- Ignore ESLint warnings

## Performance Benefits

After eliminating inline styles, you'll see:

1. **Faster Rendering**: CSS doesn't trigger re-renders
2. **Better Caching**: Browsers cache external CSS
3. **Smaller Bundles**: CSS extracted from JS
4. **Smoother Animations**: GPU-accelerated CSS
5. **Parallel Loading**: CSS and JS load together

## Troubleshooting

### Issue: "Cannot find module '@/lib/utils/styles'"

**Solution**: Ensure the import path is correct:
```typescript
import { useDynamicStyles } from '@/lib/utils/styles';
// or
import { useDynamicStyles } from '../../lib/utils/styles';
```

### Issue: Styles not applying after conversion

**Solution**: 
1. Check CSS module import: `import styles from './Component.module.css'`
2. Verify className usage: `className={styles.container}`
3. Clear Next.js cache: `rm -rf .next`

### Issue: ESLint warning for necessary inline style

**Solution**: Add a comment to disable the rule for that line:
```tsx
{/* eslint-disable-next-line react/forbid-dom-props */}
<div style={necessaryDynamicStyle}>Content</div>
```

## Resources

- **Full Documentation**: `lib/utils/styles/README.md`
- **Completion Summary**: `TASK_6_INLINE_STYLES_ELIMINATION_COMPLETION.md`
- **Scan Reports**: `inline-styles-report-*.md`

## Getting Help

1. Check the full documentation in `lib/utils/styles/README.md`
2. Review examples in the completion summary
3. Run `npm run scan:inline-styles` to see current status
4. Check ESLint messages for guidance

## Progress Tracking

Track your progress by running scans periodically:

```bash
# Week 1
npm run scan:inline-styles
# Note: 41 occurrences

# After fixing high-priority items
npm run scan:inline-styles
# Goal: < 20 occurrences

# After complete migration
npm run scan:inline-styles
# Goal: 0 occurrences
```

## Next Steps

1. Run `npm run scan:inline-styles` to see current state
2. Review the generated report
3. Start with high-severity occurrences
4. Convert one directory at a time
5. Test thoroughly after each conversion
6. Run scans to track progress

---

**Quick Reference Card**

```bash
# Scan
npm run scan:inline-styles

# Lint
npm run lint

# Import for dynamic styles
import { useDynamicStyles } from '@/lib/utils/styles';

# Use in component
const styles = useDynamicStyles({ width: `${w}px` });
<div style={styles}>...</div>
```

Good luck with your migration! 🚀
