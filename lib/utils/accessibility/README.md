# Accessibility Utilities

Comprehensive utilities for detecting and fixing ARIA accessibility violations in React applications.

## Overview

This package provides tools to:
- Detect focusable elements and ARIA violations
- Validate ARIA attributes
- Automatically fix common accessibility issues
- Scan components for violations
- Generate detailed reports

## Utilities

### 1. FocusableDetector

Detects and manages focusable elements in the DOM.

```typescript
import { focusableDetector } from '@/lib/utils/accessibility';

// Find all focusable elements
const focusable = focusableDetector.findFocusableElements(container);

// Find focusable elements in aria-hidden containers (violation!)
const violations = focusableDetector.findFocusableInAriaHidden(container);

// Remove focusability from an element
focusableDetector.removeFocusability(element);

// Restore focusability
focusableDetector.restoreFocusability(element);

// Get first/last focusable element
const first = focusableDetector.getFirstFocusable(container);
const last = focusableDetector.getLastFocusable(container);
```

### 2. AriaValidator

Validates ARIA attributes and detects violations.

```typescript
import { ariaValidator } from '@/lib/utils/accessibility';

// Validate an element
const result = ariaValidator.validateElement(element);

if (!result.isValid) {
  console.log('Violations:', result.violations);
  console.log('Warnings:', result.warnings);
}

// Find focusable elements in aria-hidden containers
const focusableInHidden = ariaValidator.findFocusableInHidden(container);

// Fix aria-hidden violations
ariaValidator.fixAriaHidden(container);
```

### 3. AriaViolationFixer

Automatically fixes common ARIA violations.

```typescript
import { ariaViolationFixer } from '@/lib/utils/accessibility';

// Fix all violations in a container
const result = ariaViolationFixer.fixAll(container);

console.log(`Fixed ${result.fixed} of ${result.violations} violations`);

// Generate a detailed report
const report = ariaViolationFixer.generateReport(result);
console.log(report);

// Fix specific types of violations
const ariaHiddenResult = ariaViolationFixer.fixAriaHiddenViolations(container);
const missingLabelResult = ariaViolationFixer.fixMissingLabels(container);
const invalidAriaResult = ariaViolationFixer.fixInvalidAria(container);
```

### 4. AccessibilityScanner

Scans components using axe-core for comprehensive accessibility testing.

```typescript
import { accessibilityScanner } from '@/lib/utils/accessibility';

// Scan an element
const report = await accessibilityScanner.scanElement(element);

// Scan entire document
const documentReport = await accessibilityScanner.scanDocument();

// Scan for specific violations
const ariaViolations = await accessibilityScanner.scanForAriaHiddenViolations(element);

// Generate reports
const textReport = accessibilityScanner.generateReport(report);
const jsonReport = accessibilityScanner.exportReportJSON(report);
const csvReport = accessibilityScanner.exportReportCSV(report);
```

## React Hooks

### useAccessibilityFixer

Automatically fixes violations in a component.

```typescript
import { useAccessibilityFixer } from '@/hooks/useAccessibilityFixer';

function MyComponent() {
  const { containerRef, lastResult } = useAccessibilityFixer({
    autoFix: true,
    watchChanges: true,
    onFix: (result) => {
      console.log(`Fixed ${result.fixed} violations`);
    },
  });

  return (
    <div ref={containerRef}>
      {/* Your content */}
    </div>
  );
}
```

### useAriaHiddenFix

Specifically fixes aria-hidden violations.

```typescript
import { useAriaHiddenFix } from '@/hooks/useAriaHiddenFix';

function MyComponent() {
  const { containerRef, fixAriaHidden } = useAriaHiddenFix({
    autoFix: true,
    watchChanges: true,
  });

  return (
    <div ref={containerRef}>
      {/* Your content */}
    </div>
  );
}
```

## CLI Tools

### Accessibility Scanner

Scan all components for violations:

```bash
npm run scan:accessibility
```

This generates:
- `accessibility-scan-report.txt` - Human-readable report
- `accessibility-scan-results.json` - Detailed JSON results

## Common Violations Fixed

### 1. Focusable Elements in aria-hidden Containers

**Problem:**
```html
<div aria-hidden="true">
  <button>Click me</button> <!-- Violation! -->
</div>
```

**Fix:**
```html
<div aria-hidden="true">
  <button tabindex="-1" inert aria-hidden="true">Click me</button>
</div>
```

### 2. Missing Labels on Interactive Elements

**Problem:**
```html
<button></button> <!-- No accessible name -->
<input type="text" /> <!-- No label -->
```

**Fix:**
```html
<button aria-label="Submit">Submit</button>
<input type="text" aria-label="Email address" />
```

### 3. Invalid ARIA Attributes

**Problem:**
```html
<div aria-label=""></div> <!-- Empty value -->
<button aria-hidden="true">Click</button> <!-- Interactive element hidden -->
```

**Fix:**
```html
<div></div> <!-- Removed empty attribute -->
<button>Click</button> <!-- Removed aria-hidden -->
```

## Best Practices

### 1. Use Accessible Components

Replace MUI components with accessible wrappers:

```typescript
// Instead of
import { Dialog } from '@mui/material';

// Use
import { AccessibleDialog } from '@/components/common/AccessibleDialog';
```

### 2. Enable Auto-fixing in Development

```typescript
function App() {
  const { containerRef } = useAccessibilityFixer({
    autoFix: process.env.NODE_ENV === 'development',
    watchChanges: true,
  });

  return <div ref={containerRef}>{/* App content */}</div>;
}
```

### 3. Run Scans in CI/CD

Add to your CI pipeline:

```yaml
- name: Accessibility Scan
  run: npm run scan:accessibility
```

### 4. Test with Screen Readers

Always test with actual screen readers:
- NVDA (Windows)
- JAWS (Windows)
- VoiceOver (macOS/iOS)
- TalkBack (Android)

## API Reference

### FocusableDetector

```typescript
class FocusableDetector {
  findFocusableElements(root: HTMLElement): FocusableElement[];
  isFocusable(element: HTMLElement): boolean;
  removeFocusability(element: HTMLElement): void;
  restoreFocusability(element: HTMLElement): void;
  findFocusableInAriaHidden(root: HTMLElement): FocusableElement[];
  getFirstFocusable(container: HTMLElement): HTMLElement | null;
  getLastFocusable(container: HTMLElement): HTMLElement | null;
}
```

### AriaValidator

```typescript
class AriaValidator {
  validateElement(element: HTMLElement): AriaValidationResult;
  findFocusableInHidden(root: HTMLElement): HTMLElement[];
  fixAriaHidden(element: HTMLElement): void;
}
```

### AriaViolationFixer

```typescript
class AriaViolationFixer {
  fixAll(container: HTMLElement): FixResult;
  fixAriaHiddenViolations(container: HTMLElement): FixResult;
  fixMissingLabels(container: HTMLElement): FixResult;
  fixInvalidAria(container: HTMLElement): FixResult;
  generateReport(result: FixResult): string;
}
```

### AccessibilityScanner

```typescript
class AccessibilityScanner {
  scanElement(element: HTMLElement): Promise<ViolationReport>;
  scanDocument(): Promise<ViolationReport>;
  scanForAriaHiddenViolations(element: HTMLElement): Promise<ViolationDetail[]>;
  generateReport(report: ViolationReport): string;
  exportReportJSON(report: ViolationReport): string;
  exportReportCSV(report: ViolationReport): string;
}
```

## Testing

Run accessibility tests:

```bash
# Run all accessibility tests
npm run test:a11y

# Run with coverage
npm run test:coverage

# Scan components
npm run scan:accessibility
```

## Resources

- [WCAG 2.1 Guidelines](https://www.w3.org/WAI/WCAG21/quickref/)
- [ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/)
- [axe-core Documentation](https://github.com/dequelabs/axe-core)
- [MUI Accessibility](https://mui.com/material-ui/guides/accessibility/)

## Support

For issues or questions:
1. Check the documentation
2. Run the accessibility scanner
3. Review the generated reports
4. Test with screen readers
