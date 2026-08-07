# Style Utilities

Utilities for managing and optimizing styles in the application, with a focus on eliminating inline styles and improving performance.

## Overview

This module provides tools to:
- Detect inline styles in components
- Extract inline styles to CSS modules
- Manage dynamic styles using CSS custom properties
- Enforce style best practices through ESLint

## Components

### 1. Inline Style Detector

Scans the codebase for inline style usage and generates reports.

```typescript
import { InlineStyleDetector } from '@/lib/utils/styles';

const detector = new InlineStyleDetector();
const report = await detector.scanDirectory('./app');

console.log(`Found ${report.totalOccurrences} inline styles`);
```

**Features:**
- Detects `style={{ }}` patterns
- Detects `style={variable}` patterns
- Detects HTML `style=""` attributes
- Categorizes by severity (high/medium/low)
- Generates JSON and Markdown reports

### 2. Inline Style Extractor

Automatically extracts inline styles and converts them to CSS modules.

```typescript
import { InlineStyleExtractor } from '@/lib/utils/styles';

const extractor = new InlineStyleExtractor();
const result = await extractor.processComponentFile('./components/MyComponent.tsx');

console.log(`Extracted ${result.extractedStyles} styles to ${result.cssModulePath}`);
```

**Features:**
- Parses JSX inline styles
- Generates CSS module files
- Updates component imports
- Replaces inline styles with className references

### 3. Dynamic Style Manager

Manages dynamic styling using CSS custom properties for better performance.

```typescript
import { useDynamicStyles } from '@/lib/utils/styles';

function MyComponent({ width, height }) {
  const dynamicStyles = useDynamicStyles({
    width: `${width}px`,
    height: `${height}px`,
  });

  return <div style={dynamicStyles}>Content</div>;
}
```

**Features:**
- Converts inline styles to CSS variables
- React hooks for dynamic styling
- Theme variable management
- Responsive variable helpers

## Usage Examples

### Scanning for Inline Styles

```bash
# Run the scanner
npm run scan:inline-styles

# Or use the CLI directly
npx tsx scripts/scan-inline-styles.ts
```

### Converting Inline Styles to CSS Modules

```typescript
import { inlineStyleExtractor } from '@/lib/utils/styles';

// Process a single file
await inlineStyleExtractor.processComponentFile('./components/Button.tsx');

// Process multiple files
const files = ['./components/Button.tsx', './components/Card.tsx'];
const results = await inlineStyleExtractor.processMultipleFiles(files);
```

### Using Dynamic Styles

```typescript
import { useDynamicStyles, useThemeVariables } from '@/lib/utils/styles';

function DynamicComponent({ color, size }) {
  // For component-specific dynamic styles
  const styles = useDynamicStyles({
    backgroundColor: color,
    fontSize: `${size}px`,
  });

  return <div style={styles}>Dynamic content</div>;
}

function ThemedApp() {
  // For global theme variables
  useThemeVariables({
    primaryColor: '#007bff',
    secondaryColor: '#6c757d',
    spacing: '8px',
  });

  return <div>App content</div>;
}
```

### Creating Responsive Variables

```typescript
import { createResponsiveVariables } from '@/lib/utils/styles';

const fontSize = createResponsiveVariables(16, 'px', {
  sm: 0.875,  // 14px
  md: 1,      // 16px
  lg: 1.125,  // 18px
  xl: 1.25,   // 20px
});

// Use in CSS module
// font-size: var(--dynamic-font-size-md);
```

## Best Practices

### 1. Avoid Inline Styles

❌ **Bad:**
```tsx
<div style={{ color: 'red', padding: '10px' }}>Content</div>
```

✅ **Good:**
```tsx
// Component.module.css
.container {
  color: red;
  padding: 10px;
}

// Component.tsx
import styles from './Component.module.css';
<div className={styles.container}>Content</div>
```

### 2. Use CSS Variables for Dynamic Values

❌ **Bad:**
```tsx
<div style={{ width: `${width}px`, height: `${height}px` }}>Content</div>
```

✅ **Good:**
```tsx
const dynamicStyles = useDynamicStyles({ width: `${width}px`, height: `${height}px` });
<div style={dynamicStyles} className={styles.container}>Content</div>
```

### 3. Organize Styles by Component

```
components/
  Button/
    Button.tsx
    Button.module.css
    Button.test.tsx
```

### 4. Use Semantic Class Names

```css
/* Good */
.primaryButton { }
.errorMessage { }
.userCard { }

/* Avoid */
.redButton { }
.bigText { }
.box1 { }
```

## Performance Benefits

1. **Reduced Re-renders**: CSS modules don't trigger re-renders when values change
2. **Better Caching**: External CSS files are cached by browsers
3. **Smaller Bundle Size**: CSS is extracted from JavaScript bundles
4. **GPU Acceleration**: CSS animations are hardware-accelerated
5. **Parallel Loading**: CSS and JS can load simultaneously

## ESLint Integration

The module includes ESLint rules to prevent inline styles:

```json
{
  "rules": {
    "react/forbid-dom-props": ["error", { "forbid": ["style"] }],
    "react/forbid-component-props": ["error", { "forbid": ["style"] }]
  }
}
```

Exceptions can be configured for necessary dynamic styles.

## Migration Guide

### Step 1: Scan Your Codebase

```bash
npm run scan:inline-styles
```

Review the generated report to identify files with inline styles.

### Step 2: Convert Static Styles

For static styles (colors, padding, margins, etc.):

1. Create a CSS module file
2. Move styles to the CSS file
3. Import and use className

### Step 3: Convert Dynamic Styles

For dynamic styles (calculated values, props-based styles):

1. Use `useDynamicStyles` hook
2. Or use CSS custom properties
3. Keep truly dynamic values minimal

### Step 4: Enable ESLint Rules

Add the no-inline-styles rule to your ESLint config to prevent future violations.

## API Reference

### InlineStyleDetector

- `scanDirectory(path: string): Promise<InlineStyleReport>`
- `scanFile(path: string): Promise<InlineStyleOccurrence[]>`
- `formatReport(report: InlineStyleReport): string`
- `exportReportJSON(report: InlineStyleReport, path: string): void`
- `exportReportMarkdown(report: InlineStyleReport, path: string): void`

### InlineStyleExtractor

- `extractFromJSX(jsx: string, componentName: string): StyleExtractionResult[]`
- `processComponentFile(path: string): Promise<{ cssModulePath: string; extractedStyles: number }>`
- `processMultipleFiles(paths: string[]): Promise<Map<string, number>>`
- `createCSSModule(componentPath: string, cssContent: string): Promise<string>`

### DynamicStyleManager

- `styleToCSSVariables(styles: DynamicStyle, prefix?: string): { cssVariables: CSSProperties; variableNames: Record<string, string> }`
- `applyVariablesToElement(element: HTMLElement, styles: DynamicStyle, prefix?: string): void`
- `updateGlobalVariables(styles: DynamicStyle, prefix?: string): void`
- `getVariableValue(varName: string, element?: HTMLElement): string`

### React Hooks

- `useDynamicStyles(styles: DynamicStyle, prefix?: string): CSSProperties`
- `useThemeVariables(theme: DynamicStyle): void`

### Utility Functions

- `convertToCSSVariables(styles: DynamicStyle, prefix?: string): { style: CSSProperties; variables: CSSProperties }`
- `createResponsiveVariables(baseValue: number, unit?: string, breakpoints?: Record<string, number>): Record<string, string>`
- `interpolateVariable(varName: string, min: number, max: number, minViewport?: number, maxViewport?: number): string`

## Troubleshooting

### Issue: Styles not applying after conversion

**Solution:** Ensure CSS module is imported and className is applied correctly.

### Issue: Dynamic styles not updating

**Solution:** Check that the `useDynamicStyles` hook dependencies are correct.

### Issue: ESLint errors for necessary inline styles

**Solution:** Add exceptions to ESLint config for specific cases.

## Related Documentation

- [CSS Modules Documentation](https://github.com/css-modules/css-modules)
- [CSS Custom Properties (MDN)](https://developer.mozilla.org/en-US/docs/Web/CSS/--*)
- [React Performance Optimization](https://react.dev/learn/render-and-commit)

## Support

For issues or questions, please refer to the main project documentation or create an issue in the repository.
