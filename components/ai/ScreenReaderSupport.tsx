'use client';

/**
 * Screen Reader Support Component
 * 
 * Provides comprehensive screen reader support with ARIA labels,
 * live regions, and proper semantic HTML structure.
 * 
 * Requirement: 29.3
 */

import { useEffect, useState } from 'react';
import { accessibilityManager } from '@/lib/services/ai/accessibility';

interface ScreenReaderSupportProps {
  userId: string;
  children: React.ReactNode;
}

export default function ScreenReaderSupport({ userId, children }: ScreenReaderSupportProps) {
  const [isEnabled, setIsEnabled] = useState(false);

  useEffect(() => {
    // Load screen reader preference
    const loadPreferences = async () => {
      await accessibilityManager.initialize(userId);
      const prefs = accessibilityManager.getPreferences(userId);
      if (prefs) {
        setIsEnabled(prefs.screenReaderEnabled);
      }
    };

    loadPreferences();
  }, [userId]);

  useEffect(() => {
    if (!isEnabled) return;

    // Add ARIA labels to elements missing them
    const addAriaLabels = () => {
      // Add labels to buttons without text
      document.querySelectorAll('button:not([aria-label])').forEach((button) => {
        const text = button.textContent?.trim();
        if (!text || text.length === 0) {
          const icon = button.querySelector('svg, img');
          if (icon) {
            button.setAttribute('aria-label', 'Button');
          }
        }
      });

      // Add labels to links without text
      document.querySelectorAll('a:not([aria-label])').forEach((link) => {
        const text = link.textContent?.trim();
        if (!text || text.length === 0) {
          link.setAttribute('aria-label', 'Link');
        }
      });

      // Add alt text to images without it
      document.querySelectorAll('img:not([alt])').forEach((img) => {
        img.setAttribute('alt', 'Image');
      });

      // Add labels to form inputs without them
      document.querySelectorAll('input:not([aria-label]):not([id])').forEach((input) => {
        const type = input.getAttribute('type') || 'text';
        input.setAttribute('aria-label', `${type} input`);
      });
    };

    // Run initially
    addAriaLabels();

    // Set up mutation observer to handle dynamically added content
    const observer = new MutationObserver(addAriaLabels);
    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    return () => observer.disconnect();
  }, [isEnabled]);

  return (
    <>
      {/* Skip to main content link */}
      <a 
        href="#main-content" 
        className="skip-to-main"
        aria-label="Skip to main content"
      >
        Skip to main content
      </a>

      {/* Live region for announcements */}
      <div
        id="a11y-announcer"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      />

      {/* Alert region for urgent messages */}
      <div
        id="a11y-alert"
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        className="sr-only"
      />

      {/* Main content wrapper */}
      <main id="main-content" role="main">
        {children}
      </main>
    </>
  );
}

/**
 * Hook for announcing messages to screen readers
 */
export function useScreenReaderAnnouncement() {
  const announce = (message: string, priority: 'polite' | 'assertive' = 'polite') => {
    accessibilityManager.announceToScreenReader(message, priority);
  };

  return { announce };
}

/**
 * Component for making custom elements accessible
 */
interface AccessibleElementProps {
  children: React.ReactNode;
  role?: string;
  label?: string;
  description?: string;
  onClick?: () => void;
  className?: string;
}

export function AccessibleElement({
  children,
  role,
  label,
  description,
  onClick,
  className = ''
}: AccessibleElementProps) {
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (onClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <div
      role={role}
      aria-label={label}
      aria-describedby={description ? `desc-${label}` : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={className}
    >
      {children}
      {description && (
        <span id={`desc-${label}`} className="sr-only">
          {description}
        </span>
      )}
    </div>
  );
}

/**
 * Accessible form field component
 */
interface AccessibleFormFieldProps {
  id: string;
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  error?: string;
  helpText?: string;
  placeholder?: string;
  className?: string;
}

export function AccessibleFormField({
  id,
  label,
  type = 'text',
  value,
  onChange,
  required = false,
  error,
  helpText,
  placeholder,
  className = ''
}: AccessibleFormFieldProps) {
  const errorId = `${id}-error`;
  const helpId = `${id}-help`;

  return (
    <div className={`form-field ${className}`}>
      <label 
        htmlFor={id}
        className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
      >
        {label}
        {required && (
          <span className="text-red-500 ml-1" aria-label="required">
            *
          </span>
        )}
      </label>
      
      {helpText && (
        <p id={helpId} className="text-xs text-gray-500 mb-1">
          {helpText}
        </p>
      )}
      
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        placeholder={placeholder}
        aria-required={required}
        aria-invalid={!!error}
        aria-describedby={`${helpText ? helpId : ''} ${error ? errorId : ''}`.trim()}
        className={`
          w-full px-3 py-2 border rounded-lg
          focus:outline-none focus:ring-2 focus:ring-blue-500
          ${error ? 'border-red-500' : 'border-gray-300'}
        `}
      />
      
      {error && (
        <p id={errorId} className="text-sm text-red-500 mt-1" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Accessible button component
 */
interface AccessibleButtonProps {
  children: React.ReactNode;
  onClick: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function AccessibleButton({
  children,
  onClick,
  variant = 'primary',
  disabled = false,
  loading = false,
  ariaLabel,
  className = ''
}: AccessibleButtonProps) {
  const variantClasses = {
    primary: 'bg-blue-600 hover:bg-blue-700 text-white',
    secondary: 'bg-gray-200 hover:bg-gray-300 text-gray-800',
    danger: 'bg-red-600 hover:bg-red-700 text-white'
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      aria-label={ariaLabel}
      aria-busy={loading}
      className={`
        px-4 py-2 rounded-lg font-medium
        focus:outline-none focus:ring-2 focus:ring-offset-2
        disabled:opacity-50 disabled:cursor-not-allowed
        transition-colors
        ${variantClasses[variant]}
        ${className}
      `}
    >
      {loading ? (
        <>
          <span className="sr-only">Loading...</span>
          <span aria-hidden="true">⏳</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}

/**
 * Accessible table component
 */
interface AccessibleTableProps {
  caption: string;
  headers: string[];
  rows: string[][];
  className?: string;
}

export function AccessibleTable({
  caption,
  headers,
  rows,
  className = ''
}: AccessibleTableProps) {
  return (
    <table className={`w-full border-collapse ${className}`}>
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          {headers.map((header, index) => (
            <th
              key={index}
              scope="col"
              className="px-4 py-2 text-left font-medium bg-gray-100 border-b-2 border-gray-300"
            >
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex} className="border-b border-gray-200">
            {row.map((cell, cellIndex) => (
              <td
                key={cellIndex}
                className="px-4 py-2"
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
