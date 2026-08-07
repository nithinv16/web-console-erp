# Component Templates

This document provides accessible, performant component templates that follow best practices for the ERP application. Use these templates as starting points for new components.

## Table of Contents

- [Accessible Button Component](#accessible-button-component)
- [Accessible Form Component](#accessible-form-component)
- [Accessible Modal Component](#accessible-modal-component)
- [Accessible Data Table](#accessible-data-table)
- [Dynamic Styling Patterns](#dynamic-styling-patterns)
- [Inline Style Prevention](#inline-style-prevention)

## Accessible Button Component

### Basic Button Template

```tsx
// components/common/Button/Button.tsx
import { ButtonHTMLAttributes, forwardRef } from 'react';
import styles from './Button.module.css';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'small' | 'medium' | 'large';
  loading?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'medium',
      loading = false,
      icon,
      children,
      disabled,
      className,
      ...props
    },
    ref
  ) => {
    const buttonClasses = [
      styles.button,
      styles[variant],
      styles[size],
      loading && styles.loading,
      className,
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <button
        ref={ref}
        className={buttonClasses}
        disabled={disabled || loading}
        aria-busy={loading}
        {...props}
      >
        {loading && (
          <span className={styles.spinner} aria-hidden="true">
            <span className={styles.spinnerIcon} />
          </span>
        )}
        {icon && (
          <span className={styles.icon} aria-hidden="true">
            {icon}
          </span>
        )}
        <span className={styles.label}>{children}</span>
      </button>
    );
  }
);

Button.displayName = 'Button';
```

```css
/* components/common/Button/Button.module.css */
.button {
  /* Base styles */
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border: none;
  border-radius: var(--border-radius, 4px);
  font-family: inherit;
  font-size: 1rem;
  font-weight: 500;
  line-height: 1.5;
  cursor: pointer;
  transition: transform 0.2s ease-out, box-shadow 0.2s ease-out;
  
  /* Remove default appearance */
  -webkit-appearance: none;
  appearance: none;
}

.button:focus-visible {
  outline: 2px solid var(--focus-color, #0066cc);
  outline-offset: 2px;
}

.button:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.button:active:not(:disabled) {
  transform: translateY(0);
}

.button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Variants */
.primary {
  background: var(--primary-color, #0066cc);
  color: white;
}

.secondary {
  background: var(--secondary-color, #6c757d);
  color: white;
}

.danger {
  background: var(--danger-color, #dc3545);
  color: white;
}

.ghost {
  background: transparent;
  color: var(--text-color, #333);
  border: 1px solid var(--border-color, #ddd);
}

/* Sizes */
.small {
  padding: 0.25rem 0.75rem;
  font-size: 0.875rem;
}

.medium {
  padding: 0.5rem 1rem;
  font-size: 1rem;
}

.large {
  padding: 0.75rem 1.5rem;
  font-size: 1.125rem;
}

/* Loading state */
.loading {
  pointer-events: none;
}

.spinner {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
}

.spinnerIcon {
  display: inline-block;
  width: 1rem;
  height: 1rem;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: spin 0.6s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.loading .label {
  opacity: 0;
}

.icon {
  display: flex;
  align-items: center;
}

/* Reduced motion support */
@media (prefers-reduced-motion: reduce) {
  .button {
    transition: none;
  }
  
  .button:hover:not(:disabled) {
    transform: none;
  }
  
  .spinnerIcon {
    animation: none;
  }
}
```

### Icon Button Template

```tsx
// components/common/IconButton/IconButton.tsx
import { ButtonHTMLAttributes, forwardRef } from 'react';
import styles from './IconButton.module.css';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: React.ReactNode;
  label: string; // Required for accessibility
  size?: 'small' | 'medium' | 'large';
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ icon, label, size = 'medium', className, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={`${styles.iconButton} ${styles[size]} ${className || ''}`}
        aria-label={label}
        {...props}
      >
        <span aria-hidden="true">{icon}</span>
      </button>
    );
  }
);

IconButton.displayName = 'IconButton';
```

## Accessible Form Component

### Form Field Template

```tsx
// components/common/FormField/FormField.tsx
import { InputHTMLAttributes, forwardRef, useId } from 'react';
import styles from './FormField.module.css';

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  helperText?: string;
  required?: boolean;
}

export const FormField = forwardRef<HTMLInputElement, FormFieldProps>(
  (
    { label, error, helperText, required, className, ...props },
    ref
  ) => {
    const id = useId();
    const errorId = `${id}-error`;
    const helperId = `${id}-helper`;

    return (
      <div className={`${styles.formField} ${className || ''}`}>
        <label htmlFor={id} className={styles.label}>
          {label}
          {required && (
            <span className={styles.required} aria-label="required">
              *
            </span>
          )}
        </label>
        
        <input
          ref={ref}
          id={id}
          className={`${styles.input} ${error ? styles.inputError : ''}`}
          aria-required={required}
          aria-invalid={!!error}
          aria-describedby={
            error ? errorId : helperText ? helperId : undefined
          }
          {...props}
        />
        
        {error && (
          <div
            id={errorId}
            className={styles.error}
            role="alert"
            aria-live="polite"
          >
            {error}
          </div>
        )}
        
        {helperText && !error && (
          <div id={helperId} className={styles.helperText}>
            {helperText}
          </div>
        )}
      </div>
    );
  }
);

FormField.displayName = 'FormField';
```

```css
/* components/common/FormField/FormField.module.css */
.formField {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.label {
  font-weight: 500;
  color: var(--label-color, #333);
}

.required {
  color: var(--danger-color, #dc3545);
  margin-left: 0.25rem;
}

.input {
  padding: 0.5rem;
  border: 1px solid var(--border-color, #ddd);
  border-radius: var(--border-radius, 4px);
  font-family: inherit;
  font-size: 1rem;
  transition: border-color 0.2s ease-out, box-shadow 0.2s ease-out;
  
  /* Remove default appearance */
  -webkit-appearance: none;
  appearance: none;
}

.input:focus {
  outline: none;
  border-color: var(--primary-color, #0066cc);
  box-shadow: 0 0 0 3px rgba(0, 102, 204, 0.1);
}

.inputError {
  border-color: var(--danger-color, #dc3545);
}

.inputError:focus {
  border-color: var(--danger-color, #dc3545);
  box-shadow: 0 0 0 3px rgba(220, 53, 69, 0.1);
}

.error {
  color: var(--danger-color, #dc3545);
  font-size: 0.875rem;
}

.helperText {
  color: var(--text-secondary, #666);
  font-size: 0.875rem;
}

/* Reduced motion support */
@media (prefers-reduced-motion: reduce) {
  .input {
    transition: none;
  }
}
```

## Accessible Modal Component

### Modal Template

```tsx
// components/common/Modal/Modal.tsx
import { useEffect, useRef, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './Modal.module.css';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  size?: 'small' | 'medium' | 'large';
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  size = 'medium',
}: ModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      // Store current focus
      previousFocusRef.current = document.activeElement as HTMLElement;

      // Focus first focusable element in modal
      const firstFocusable = modalRef.current?.querySelector(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      ) as HTMLElement;
      
      setTimeout(() => {
        firstFocusable?.focus();
      }, 0);

      // Prevent body scroll
      document.body.style.overflow = 'hidden';
    } else {
      // Restore focus
      previousFocusRef.current?.focus();
      
      // Restore body scroll
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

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
      const lastElement = focusableElements[
        focusableElements.length - 1
      ] as HTMLElement;

      if (e.shiftKey && document.activeElement === firstElement) {
        e.preventDefault();
        lastElement.focus();
      } else if (!e.shiftKey && document.activeElement === lastElement) {
        e.preventDefault();
        firstElement.focus();
      }
    }
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  if (!open) return null;

  return createPortal(
    <div
      className={styles.backdrop}
      onClick={handleBackdropClick}
      aria-hidden="true"
    >
      <div
        ref={modalRef}
        className={`${styles.modal} ${styles[size]}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        aria-describedby={description ? 'modal-description' : undefined}
        onKeyDown={handleKeyDown}
      >
        <div className={styles.header}>
          <h2 id="modal-title" className={styles.title}>
            {title}
          </h2>
          <button
            className={styles.closeButton}
            onClick={onClose}
            aria-label="Close dialog"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        {description && (
          <p id="modal-description" className={styles.description}>
            {description}
          </p>
        )}

        <div className={styles.content}>{children}</div>
      </div>
    </div>,
    document.body
  );
}
```

```css
/* components/common/Modal/Modal.module.css */
.backdrop {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  animation: backdropFadeIn 0.2s ease-out;
}

@keyframes backdropFadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.modal {
  background: white;
  border-radius: var(--border-radius, 8px);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
  max-height: 90vh;
  overflow: auto;
  animation: modalSlideIn 0.3s ease-out;
}

@keyframes modalSlideIn {
  from {
    transform: translate3d(0, -20px, 0);
    opacity: 0;
  }
  to {
    transform: translate3d(0, 0, 0);
    opacity: 1;
  }
}

.small {
  width: 90%;
  max-width: 400px;
}

.medium {
  width: 90%;
  max-width: 600px;
}

.large {
  width: 90%;
  max-width: 900px;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.5rem;
  border-bottom: 1px solid var(--border-color, #ddd);
}

.title {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 600;
}

.closeButton {
  background: none;
  border: none;
  font-size: 2rem;
  line-height: 1;
  cursor: pointer;
  padding: 0;
  width: 2rem;
  height: 2rem;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  transition: background 0.2s ease-out;
  
  /* Remove default appearance */
  -webkit-appearance: none;
  appearance: none;
}

.closeButton:hover {
  background: rgba(0, 0, 0, 0.05);
}

.closeButton:focus-visible {
  outline: 2px solid var(--focus-color, #0066cc);
  outline-offset: 2px;
}

.description {
  padding: 1rem 1.5rem;
  margin: 0;
  color: var(--text-secondary, #666);
}

.content {
  padding: 1.5rem;
}

/* Reduced motion support */
@media (prefers-reduced-motion: reduce) {
  .backdrop,
  .modal {
    animation: none;
  }
}
```

## Accessible Data Table

### Data Table Template

```tsx
// components/common/DataTable/DataTable.tsx
import { ReactNode } from 'react';
import styles from './DataTable.module.css';

interface Column<T> {
  key: keyof T;
  header: string;
  render?: (value: T[keyof T], row: T) => ReactNode;
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  caption: string;
  onRowClick?: (row: T) => void;
  getRowId: (row: T) => string | number;
}

export function DataTable<T>({
  data,
  columns,
  caption,
  onRowClick,
  getRowId,
}: DataTableProps<T>) {
  return (
    <div className={styles.tableContainer}>
      <table className={styles.table}>
        <caption className={styles.caption}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={String(column.key)} scope="col" className={styles.th}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr
              key={getRowId(row)}
              className={onRowClick ? styles.clickableRow : ''}
              onClick={() => onRowClick?.(row)}
              role={onRowClick ? 'button' : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={(e) => {
                if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onRowClick(row);
                }
              }}
            >
              {columns.map((column, index) => {
                const value = row[column.key];
                const content = column.render
                  ? column.render(value, row)
                  : String(value);

                return index === 0 ? (
                  <th key={String(column.key)} scope="row" className={styles.td}>
                    {content}
                  </th>
                ) : (
                  <td key={String(column.key)} className={styles.td}>
                    {content}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

```css
/* components/common/DataTable/DataTable.module.css */
.tableContainer {
  overflow-x: auto;
  border: 1px solid var(--border-color, #ddd);
  border-radius: var(--border-radius, 4px);
}

.table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
}

.caption {
  padding: 1rem;
  font-weight: 600;
  text-align: left;
  border-bottom: 1px solid var(--border-color, #ddd);
}

.th {
  padding: 0.75rem 1rem;
  text-align: left;
  font-weight: 600;
  background: var(--table-header-bg, #f8f9fa);
  border-bottom: 2px solid var(--border-color, #ddd);
}

.td {
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--border-color, #ddd);
}

.clickableRow {
  cursor: pointer;
  transition: background 0.2s ease-out;
}

.clickableRow:hover {
  background: var(--table-hover-bg, #f8f9fa);
}

.clickableRow:focus {
  outline: 2px solid var(--focus-color, #0066cc);
  outline-offset: -2px;
}

/* Reduced motion support */
@media (prefers-reduced-motion: reduce) {
  .clickableRow {
    transition: none;
  }
}
```

## Dynamic Styling Patterns

### Pattern 1: CSS Custom Properties (Variables)

```tsx
// ✅ Good: Use CSS variables for dynamic values
import { CSSProperties } from 'react';
import styles from './ProgressBar.module.css';

interface ProgressBarProps {
  value: number; // 0-100
  color?: string;
}

export function ProgressBar({ value, color = '#0066cc' }: ProgressBarProps) {
  return (
    <div
      className={styles.progressBar}
      style={
        {
          '--progress-value': `${value}%`,
          '--progress-color': color,
        } as CSSProperties
      }
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={styles.progressFill} />
    </div>
  );
}
```

```css
/* ProgressBar.module.css */
.progressBar {
  width: 100%;
  height: 8px;
  background: var(--progress-bg, #e0e0e0);
  border-radius: 4px;
  overflow: hidden;
}

.progressFill {
  height: 100%;
  width: var(--progress-value, 0%);
  background: var(--progress-color, #0066cc);
  transition: width 0.3s ease-out;
  transform: translate3d(0, 0, 0); /* GPU acceleration */
}

@media (prefers-reduced-motion: reduce) {
  .progressFill {
    transition: none;
  }
}
```

### Pattern 2: Dynamic Classes

```tsx
// ✅ Good: Use dynamic classes instead of inline styles
import styles from './Alert.module.css';

interface AlertProps {
  type: 'info' | 'success' | 'warning' | 'error';
  children: React.ReactNode;
}

export function Alert({ type, children }: AlertProps) {
  return (
    <div className={`${styles.alert} ${styles[type]}`} role="alert">
      {children}
    </div>
  );
}
```

```css
/* Alert.module.css */
.alert {
  padding: 1rem;
  border-radius: var(--border-radius, 4px);
  border-left: 4px solid;
}

.info {
  background: #e3f2fd;
  border-color: #2196f3;
  color: #0d47a1;
}

.success {
  background: #e8f5e9;
  border-color: #4caf50;
  color: #1b5e20;
}

.warning {
  background: #fff3e0;
  border-color: #ff9800;
  color: #e65100;
}

.error {
  background: #ffebee;
  border-color: #f44336;
  color: #b71c1c;
}
```

### Pattern 3: Data Attributes

```tsx
// ✅ Good: Use data attributes for state-based styling
import styles from './Card.module.css';

interface CardProps {
  elevated?: boolean;
  selected?: boolean;
  children: React.ReactNode;
}

export function Card({ elevated, selected, children }: CardProps) {
  return (
    <div
      className={styles.card}
      data-elevated={elevated}
      data-selected={selected}
    >
      {children}
    </div>
  );
}
```

```css
/* Card.module.css */
.card {
  padding: 1rem;
  background: white;
  border: 1px solid var(--border-color, #ddd);
  border-radius: var(--border-radius, 8px);
  transition: transform 0.2s ease-out, box-shadow 0.2s ease-out;
}

.card[data-elevated='true'] {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.card[data-selected='true'] {
  border-color: var(--primary-color, #0066cc);
  box-shadow: 0 0 0 3px rgba(0, 102, 204, 0.1);
}

@media (prefers-reduced-motion: reduce) {
  .card {
    transition: none;
  }
}
```

## Inline Style Prevention

### Anti-Pattern Examples

```tsx
// ❌ Bad: Inline styles
function BadComponent() {
  return (
    <div style={{ padding: '1rem', background: '#fff' }}>
      <h1 style={{ fontSize: '2rem', color: '#333' }}>Title</h1>
      <p style={{ color: '#666' }}>Content</p>
    </div>
  );
}

// ✅ Good: CSS modules
import styles from './GoodComponent.module.css';

function GoodComponent() {
  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Title</h1>
      <p className={styles.content}>Content</p>
    </div>
  );
}
```

### Dynamic Values

```tsx
// ❌ Bad: Inline styles for dynamic values
function BadDynamicComponent({ width, height }: { width: number; height: number }) {
  return (
    <div style={{ width: `${width}px`, height: `${height}px` }}>
      Content
    </div>
  );
}

// ✅ Good: CSS variables for dynamic values
import { CSSProperties } from 'react';
import styles from './GoodDynamicComponent.module.css';

function GoodDynamicComponent({ width, height }: { width: number; height: number }) {
  return (
    <div
      className={styles.container}
      style={
        {
          '--width': `${width}px`,
          '--height': `${height}px`,
        } as CSSProperties
      }
    >
      Content
    </div>
  );
}
```

```css
/* GoodDynamicComponent.module.css */
.container {
  width: var(--width, auto);
  height: var(--height, auto);
}
```

### Conditional Styling

```tsx
// ❌ Bad: Inline conditional styles
function BadConditionalComponent({ isActive }: { isActive: boolean }) {
  return (
    <div
      style={{
        background: isActive ? '#0066cc' : '#ccc',
        color: isActive ? 'white' : 'black',
      }}
    >
      Content
    </div>
  );
}

// ✅ Good: Conditional classes
import styles from './GoodConditionalComponent.module.css';

function GoodConditionalComponent({ isActive }: { isActive: boolean }) {
  return (
    <div className={isActive ? styles.active : styles.inactive}>
      Content
    </div>
  );
}
```

## Resources

- [Accessibility Checklist](./accessibility-checklist.md)
- [CSS Best Practices](./css-best-practices.md)
- [Animation Guidelines](./animation-guidelines.md)
- [React Documentation](https://react.dev/)
- [Next.js Documentation](https://nextjs.org/docs)

---

**Remember**: Use these templates as starting points. Always prioritize accessibility, performance, and maintainability in your components.
