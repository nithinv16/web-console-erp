# Accessibility Checklist

This document provides a comprehensive checklist for ensuring accessibility compliance in the ERP application. Follow these guidelines to create inclusive, accessible interfaces that work for all users.

## Table of Contents

- [ARIA Best Practices](#aria-best-practices)
- [Keyboard Navigation Guidelines](#keyboard-navigation-guidelines)
- [Component-Specific Guidelines](#component-specific-guidelines)
- [Testing and Validation](#testing-and-validation)
- [Common Pitfalls](#common-pitfalls)

## ARIA Best Practices

### Rule 1: No Focusable Elements in aria-hidden Containers

**Requirement**: When an element has `aria-hidden="true"`, ensure no focusable elements exist within that element.

**Why**: Screen readers hide aria-hidden content, but keyboard users can still tab to focusable elements inside, creating confusion.

**How to Fix**:

```tsx
// ❌ Bad: Focusable button inside aria-hidden container
<div aria-hidden="true">
  <button onClick={handleClick}>Click me</button>
</div>

// ✅ Good: Remove focusability with tabIndex
<div aria-hidden="true">
  <button onClick={handleClick} tabIndex={-1}>Click me</button>
</div>

// ✅ Better: Use inert attribute (modern browsers)
<div aria-hidden="true" inert>
  <button onClick={handleClick}>Click me</button>
</div>

// ✅ Best: Use our utility hook
import { useAriaHiddenFix } from '@/hooks/useAriaHiddenFix';

function MyComponent() {
  const containerRef = useAriaHiddenFix(isHidden);
  
  return (
    <div ref={containerRef} aria-hidden={isHidden}>
      <button onClick={handleClick}>Click me</button>
    </div>
  );
}
```

### Rule 2: Proper ARIA Labeling

**Requirement**: All interactive elements must have accessible names.

**Examples**:

```tsx
// ❌ Bad: No accessible name
<button onClick={handleDelete}>
  <TrashIcon />
</button>

// ✅ Good: aria-label provides accessible name
<button onClick={handleDelete} aria-label="Delete item">
  <TrashIcon />
</button>

// ✅ Good: aria-labelledby references visible text
<h2 id="dialog-title">Confirm Deletion</h2>
<button onClick={handleDelete} aria-labelledby="dialog-title">
  <TrashIcon />
</button>

// ✅ Good: Visible text content
<button onClick={handleDelete}>
  <TrashIcon /> Delete
</button>
```

### Rule 3: Valid ARIA Attributes

**Requirement**: Only use ARIA attributes that are valid for the element type.

**Common Valid Combinations**:

```tsx
// Buttons
<button 
  aria-label="Close dialog"
  aria-pressed={isPressed}
  aria-expanded={isExpanded}
  aria-controls="menu-id"
/>

// Links
<a 
  href="/page"
  aria-current="page"
  aria-label="Navigate to dashboard"
/>

// Form inputs
<input
  type="text"
  aria-label="Search products"
  aria-required="true"
  aria-invalid={hasError}
  aria-describedby="error-message"
/>

// Custom widgets
<div
  role="tablist"
  aria-label="Product categories"
>
  <button
    role="tab"
    aria-selected={isSelected}
    aria-controls="panel-id"
  />
</div>
```

### Rule 4: Semantic HTML First

**Requirement**: Use semantic HTML elements before adding ARIA roles.

```tsx
// ❌ Bad: Unnecessary ARIA role
<div role="button" onClick={handleClick}>Click me</div>

// ✅ Good: Use semantic button element
<button onClick={handleClick}>Click me</button>

// ❌ Bad: Div with heading role
<div role="heading" aria-level="2">Section Title</div>

// ✅ Good: Use semantic heading
<h2>Section Title</h2>

// ❌ Bad: Div with list role
<div role="list">
  <div role="listitem">Item 1</div>
</div>

// ✅ Good: Use semantic list
<ul>
  <li>Item 1</li>
</ul>
```

## Keyboard Navigation Guidelines

### Essential Keyboard Shortcuts

All interactive elements must be keyboard accessible. Users should be able to:

- **Tab**: Move forward through interactive elements
- **Shift + Tab**: Move backward through interactive elements
- **Enter/Space**: Activate buttons and links
- **Escape**: Close dialogs, menus, and overlays
- **Arrow Keys**: Navigate within composite widgets (menus, tabs, etc.)

### Focus Management

**Requirement**: Provide visible focus indicators for all interactive elements.

```css
/* ✅ Good: Clear focus indicator */
button:focus-visible {
  outline: 2px solid #0066cc;
  outline-offset: 2px;
}

/* ❌ Bad: Removing focus outline without replacement */
button:focus {
  outline: none;
}
```

**Focus Trapping in Modals**:

```tsx
import { useEffect, useRef } from 'react';

function Modal({ isOpen, onClose, children }) {
  const modalRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      // Store current focus
      previousFocusRef.current = document.activeElement as HTMLElement;
      
      // Focus first focusable element in modal
      const firstFocusable = modalRef.current?.querySelector(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      ) as HTMLElement;
      firstFocusable?.focus();
    } else {
      // Restore focus when modal closes
      previousFocusRef.current?.focus();
    }
  }, [isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    }
    
    // Trap focus within modal
    if (e.key === 'Tab') {
      const focusableElements = modalRef.current?.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      
      if (!focusableElements || focusableElements.length === 0) return;
      
      const firstElement = focusableElements[0] as HTMLElement;
      const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;
      
      if (e.shiftKey && document.activeElement === firstElement) {
        e.preventDefault();
        lastElement.focus();
      } else if (!e.shiftKey && document.activeElement === lastElement) {
        e.preventDefault();
        firstElement.focus();
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      onKeyDown={handleKeyDown}
    >
      {children}
    </div>
  );
}
```

### Skip Links

**Requirement**: Provide skip links for keyboard users to bypass repetitive content.

```tsx
// app/layout.tsx
export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <nav>{/* Navigation */}</nav>
        <main id="main-content">
          {children}
        </main>
      </body>
    </html>
  );
}
```

```css
/* styles/globals.css */
.skip-link {
  position: absolute;
  top: -40px;
  left: 0;
  background: #000;
  color: #fff;
  padding: 8px;
  text-decoration: none;
  z-index: 100;
}

.skip-link:focus {
  top: 0;
}
```

## Component-Specific Guidelines

### Dialogs and Modals

```tsx
import { AccessibleDialog } from '@/components/common/AccessibleDialog';

function MyComponent() {
  const [open, setOpen] = useState(false);

  return (
    <AccessibleDialog
      open={open}
      onClose={() => setOpen(false)}
      title="Confirm Action"
      description="Are you sure you want to proceed?"
    >
      <button onClick={handleConfirm}>Confirm</button>
      <button onClick={() => setOpen(false)}>Cancel</button>
    </AccessibleDialog>
  );
}
```

**Checklist**:
- ✅ Has `role="dialog"` or `role="alertdialog"`
- ✅ Has `aria-modal="true"`
- ✅ Has `aria-labelledby` pointing to title
- ✅ Has `aria-describedby` pointing to description
- ✅ Traps focus within dialog
- ✅ Closes on Escape key
- ✅ Restores focus on close

### Forms

```tsx
function AccessibleForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  return (
    <form onSubmit={handleSubmit}>
      <label htmlFor="email">
        Email Address
        <span aria-label="required">*</span>
      </label>
      <input
        id="email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        aria-required="true"
        aria-invalid={!!error}
        aria-describedby={error ? "email-error" : undefined}
      />
      {error && (
        <div id="email-error" role="alert" aria-live="polite">
          {error}
        </div>
      )}
      <button type="submit">Submit</button>
    </form>
  );
}
```

**Checklist**:
- ✅ All inputs have associated labels
- ✅ Required fields marked with `aria-required`
- ✅ Error messages linked with `aria-describedby`
- ✅ Error messages have `role="alert"`
- ✅ Form validation provides clear feedback

### Data Tables

```tsx
function AccessibleTable({ data }) {
  return (
    <table>
      <caption>Product Inventory</caption>
      <thead>
        <tr>
          <th scope="col">Product Name</th>
          <th scope="col">SKU</th>
          <th scope="col">Quantity</th>
          <th scope="col">Actions</th>
        </tr>
      </thead>
      <tbody>
        {data.map((item) => (
          <tr key={item.id}>
            <th scope="row">{item.name}</th>
            <td>{item.sku}</td>
            <td>{item.quantity}</td>
            <td>
              <button aria-label={`Edit ${item.name}`}>Edit</button>
              <button aria-label={`Delete ${item.name}`}>Delete</button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
```

**Checklist**:
- ✅ Has `<caption>` describing table purpose
- ✅ Uses `<th>` for headers with `scope` attribute
- ✅ Action buttons have descriptive labels
- ✅ Complex tables use `headers` attribute if needed

### Buttons and Links

```tsx
// ✅ Good: Button for actions
<button onClick={handleSave}>Save Changes</button>

// ✅ Good: Link for navigation
<a href="/products">View Products</a>

// ❌ Bad: Link styled as button for action
<a href="#" onClick={handleSave}>Save Changes</a>

// ❌ Bad: Button for navigation
<button onClick={() => router.push('/products')}>View Products</button>
```

**Rule**: Use `<button>` for actions, `<a>` for navigation.

## Testing and Validation

### Automated Testing

```bash
# Run accessibility tests
npm run test:a11y

# Scan for ARIA violations
npm run scan:accessibility

# Run Lighthouse CI
npm run lighthouse
```

### Manual Testing Checklist

1. **Keyboard Navigation**
   - [ ] Can you reach all interactive elements with Tab?
   - [ ] Is the focus order logical?
   - [ ] Are focus indicators visible?
   - [ ] Can you activate all controls with Enter/Space?
   - [ ] Can you close modals with Escape?

2. **Screen Reader Testing**
   - [ ] Test with NVDA (Windows) or VoiceOver (Mac)
   - [ ] Are all images described?
   - [ ] Are form labels announced?
   - [ ] Are error messages announced?
   - [ ] Is dynamic content announced?

3. **Visual Testing**
   - [ ] Test at 200% zoom
   - [ ] Test with high contrast mode
   - [ ] Test with reduced motion
   - [ ] Check color contrast (4.5:1 for text)

### Using Our Utilities

```tsx
import { AriaValidator } from '@/lib/utils/accessibility/aria-validator';
import { FocusableDetector } from '@/lib/utils/accessibility/focusable-detector';

// Validate ARIA in development
if (process.env.NODE_ENV === 'development') {
  const validator = new AriaValidator();
  const result = validator.validateElement(document.body);
  
  if (!result.isValid) {
    console.error('ARIA violations found:', result.violations);
  }
}

// Detect focusable elements in hidden containers
const detector = new FocusableDetector();
const focusableInHidden = detector.findFocusableElements(containerElement);

if (focusableInHidden.length > 0) {
  console.warn('Focusable elements found in hidden container:', focusableInHidden);
}
```

## Common Pitfalls

### 1. Icon-Only Buttons

```tsx
// ❌ Bad: No accessible name
<button onClick={handleEdit}>
  <EditIcon />
</button>

// ✅ Good: Add aria-label
<button onClick={handleEdit} aria-label="Edit product">
  <EditIcon />
</button>

// ✅ Better: Include visible text
<button onClick={handleEdit}>
  <EditIcon /> Edit
</button>
```

### 2. Custom Dropdowns

```tsx
// ❌ Bad: Div-based dropdown without ARIA
<div onClick={toggleDropdown}>
  Select option
  {isOpen && <div>{options}</div>}
</div>

// ✅ Good: Proper ARIA roles and keyboard support
<button
  onClick={toggleDropdown}
  aria-haspopup="listbox"
  aria-expanded={isOpen}
  aria-controls="dropdown-list"
>
  {selectedOption || 'Select option'}
</button>
{isOpen && (
  <ul
    id="dropdown-list"
    role="listbox"
    aria-label="Options"
  >
    {options.map((option) => (
      <li
        key={option.id}
        role="option"
        aria-selected={option.id === selectedOption}
        onClick={() => selectOption(option)}
      >
        {option.label}
      </li>
    ))}
  </ul>
)}
```

### 3. Loading States

```tsx
// ❌ Bad: No announcement for screen readers
{isLoading && <div>Loading...</div>}

// ✅ Good: Use aria-live for announcements
{isLoading && (
  <div role="status" aria-live="polite">
    Loading...
  </div>
)}

// ✅ Better: Use aria-busy on container
<div aria-busy={isLoading}>
  {isLoading ? (
    <div role="status" aria-live="polite">
      Loading...
    </div>
  ) : (
    <div>{content}</div>
  )}
</div>
```

### 4. Dynamic Content Updates

```tsx
// ❌ Bad: No announcement for screen readers
function NotificationBanner() {
  const [message, setMessage] = useState('');
  
  return <div>{message}</div>;
}

// ✅ Good: Use aria-live for announcements
function NotificationBanner() {
  const [message, setMessage] = useState('');
  
  return (
    <div role="alert" aria-live="assertive" aria-atomic="true">
      {message}
    </div>
  );
}
```

## Resources

- [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/)
- [WCAG 2.1 Guidelines](https://www.w3.org/WAI/WCAG21/quickref/)
- [MDN Accessibility](https://developer.mozilla.org/en-US/docs/Web/Accessibility)
- [axe DevTools](https://www.deque.com/axe/devtools/)
- [NVDA Screen Reader](https://www.nvaccess.org/)

## Quick Reference

### ARIA Roles
- `role="button"` - Interactive button
- `role="dialog"` - Modal dialog
- `role="alert"` - Important message
- `role="status"` - Status update
- `role="navigation"` - Navigation section
- `role="main"` - Main content
- `role="complementary"` - Sidebar content

### ARIA States
- `aria-hidden="true"` - Hide from screen readers
- `aria-expanded="true"` - Element is expanded
- `aria-selected="true"` - Element is selected
- `aria-pressed="true"` - Toggle button is pressed
- `aria-checked="true"` - Checkbox is checked
- `aria-disabled="true"` - Element is disabled

### ARIA Properties
- `aria-label="text"` - Accessible name
- `aria-labelledby="id"` - Reference to label
- `aria-describedby="id"` - Reference to description
- `aria-required="true"` - Field is required
- `aria-invalid="true"` - Field has error
- `aria-live="polite"` - Announce updates

---

**Remember**: Accessibility is not optional. It's a requirement for creating inclusive software that works for everyone.
