/**
 * ARIA Violation Fixer
 * Automatically fixes common ARIA violations in the DOM
 */

import { focusableDetector, FocusableDetector } from './focusable-detector';
import { ariaValidator, AriaValidator } from './aria-validator';

export interface FixResult {
  fixed: number;
  violations: number;
  details: FixDetail[];
}

export interface FixDetail {
  type: 'aria-hidden-focus' | 'missing-label' | 'invalid-aria';
  element: string;
  action: string;
  success: boolean;
}

/**
 * AriaViolationFixer class for automatically fixing ARIA violations
 */
export class AriaViolationFixer {
  private detector: FocusableDetector;
  private validator: AriaValidator;

  constructor() {
    this.detector = focusableDetector;
    this.validator = ariaValidator;
  }

  /**
   * Fix all ARIA violations in a container
   */
  fixAll(container: HTMLElement): FixResult {
    const details: FixDetail[] = [];
    let fixed = 0;
    let violations = 0;

    // Fix aria-hidden violations
    const ariaHiddenResult = this.fixAriaHiddenViolations(container);
    details.push(...ariaHiddenResult.details);
    fixed += ariaHiddenResult.fixed;
    violations += ariaHiddenResult.violations;

    // Fix missing labels
    const missingLabelResult = this.fixMissingLabels(container);
    details.push(...missingLabelResult.details);
    fixed += missingLabelResult.fixed;
    violations += missingLabelResult.violations;

    // Fix invalid ARIA attributes
    const invalidAriaResult = this.fixInvalidAria(container);
    details.push(...invalidAriaResult.details);
    fixed += invalidAriaResult.fixed;
    violations += invalidAriaResult.violations;

    return {
      fixed,
      violations,
      details,
    };
  }

  /**
   * Fix aria-hidden violations (focusable elements in aria-hidden containers)
   */
  fixAriaHiddenViolations(container: HTMLElement): FixResult {
    const details: FixDetail[] = [];
    let fixed = 0;
    let violations = 0;

    const focusableInHidden = this.detector.findFocusableInAriaHidden(container);
    violations = focusableInHidden.length;

    focusableInHidden.forEach(({ element }) => {
      try {
        this.detector.removeFocusability(element);
        details.push({
          type: 'aria-hidden-focus',
          element: this.getElementDescription(element),
          action: 'Removed focusability (tabindex="-1", inert)',
          success: true,
        });
        fixed++;
      } catch (error) {
        details.push({
          type: 'aria-hidden-focus',
          element: this.getElementDescription(element),
          action: `Failed to fix: ${error}`,
          success: false,
        });
      }
    });

    return { fixed, violations, details };
  }

  /**
   * Fix missing labels on interactive elements
   */
  fixMissingLabels(container: HTMLElement): FixResult {
    const details: FixDetail[] = [];
    let fixed = 0;
    let violations = 0;

    const interactiveSelectors = [
      'button:not([aria-label]):not([aria-labelledby])',
      'input:not([type="hidden"]):not([aria-label]):not([aria-labelledby])',
      'select:not([aria-label]):not([aria-labelledby])',
      'textarea:not([aria-label]):not([aria-labelledby])',
    ];

    const elements = container.querySelectorAll(interactiveSelectors.join(','));
    
    elements.forEach((el) => {
      const htmlEl = el as HTMLElement;
      
      // Skip if already has a label
      if (this.hasLabel(htmlEl)) {
        return;
      }

      violations++;

      try {
        const label = this.generateLabel(htmlEl);
        if (label) {
          htmlEl.setAttribute('aria-label', label);
          details.push({
            type: 'missing-label',
            element: this.getElementDescription(htmlEl),
            action: `Added aria-label: "${label}"`,
            success: true,
          });
          fixed++;
        } else {
          details.push({
            type: 'missing-label',
            element: this.getElementDescription(htmlEl),
            action: 'Could not generate appropriate label',
            success: false,
          });
        }
      } catch (error) {
        details.push({
          type: 'missing-label',
          element: this.getElementDescription(htmlEl),
          action: `Failed to fix: ${error}`,
          success: false,
        });
      }
    });

    return { fixed, violations, details };
  }

  /**
   * Fix invalid ARIA attributes
   */
  fixInvalidAria(container: HTMLElement): FixResult {
    const details: FixDetail[] = [];
    let fixed = 0;
    let violations = 0;

    const allElements = container.querySelectorAll('*');

    allElements.forEach((el) => {
      const htmlEl = el as HTMLElement;
      const attributes = Array.from(htmlEl.attributes);

      attributes.forEach((attr) => {
        if (!attr.name.startsWith('aria-')) return;

        // Fix empty ARIA attributes
        if (!attr.value || attr.value.trim() === '') {
          violations++;
          try {
            htmlEl.removeAttribute(attr.name);
            details.push({
              type: 'invalid-aria',
              element: this.getElementDescription(htmlEl),
              action: `Removed empty attribute: ${attr.name}`,
              success: true,
            });
            fixed++;
          } catch (error) {
            details.push({
              type: 'invalid-aria',
              element: this.getElementDescription(htmlEl),
              action: `Failed to remove ${attr.name}: ${error}`,
              success: false,
            });
          }
        }

        // Fix aria-hidden on interactive elements
        if (attr.name === 'aria-hidden' && attr.value === 'true') {
          const role = htmlEl.getAttribute('role');
          const interactiveRoles = ['button', 'link', 'textbox', 'checkbox', 'radio'];
          
          if (role && interactiveRoles.includes(role)) {
            violations++;
            try {
              htmlEl.removeAttribute('aria-hidden');
              details.push({
                type: 'invalid-aria',
                element: this.getElementDescription(htmlEl),
                action: 'Removed aria-hidden from interactive element',
                success: true,
              });
              fixed++;
            } catch (error) {
              details.push({
                type: 'invalid-aria',
                element: this.getElementDescription(htmlEl),
                action: `Failed to remove aria-hidden: ${error}`,
                success: false,
              });
            }
          }
        }
      });
    });

    return { fixed, violations, details };
  }

  /**
   * Check if an element has a label
   */
  private hasLabel(element: HTMLElement): boolean {
    // Check for aria-label
    if (element.hasAttribute('aria-label') && element.getAttribute('aria-label')?.trim()) {
      return true;
    }

    // Check for aria-labelledby
    if (element.hasAttribute('aria-labelledby')) {
      return true;
    }

    // Check for associated label
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
      const id = element.id;
      if (id && document.querySelector(`label[for="${id}"]`)) {
        return true;
      }
      
      if (element.closest('label')) {
        return true;
      }
    }

    // Check for text content in buttons
    if (element instanceof HTMLButtonElement) {
      const text = element.textContent?.trim();
      if (text && text.length > 0) {
        return true;
      }
    }

    return false;
  }

  /**
   * Generate an appropriate label for an element
   */
  private generateLabel(element: HTMLElement): string | null {
    // Try to use placeholder
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      const placeholder = element.placeholder;
      if (placeholder && placeholder.trim()) {
        return placeholder.trim();
      }

      // Try to use name attribute
      const name = element.name;
      if (name && name.trim()) {
        return this.humanizeString(name);
      }

      // Try to use type
      if (element instanceof HTMLInputElement) {
        return this.humanizeString(element.type);
      }
    }

    // Try to use name attribute for other elements
    const name = element.getAttribute('name');
    if (name && name.trim()) {
      return this.humanizeString(name);
    }

    // Try to use id
    const id = element.id;
    if (id && id.trim()) {
      return this.humanizeString(id);
    }

    // Try to use class name
    const className = element.className;
    if (className && typeof className === 'string') {
      const firstClass = className.split(' ')[0];
      if (firstClass) {
        return this.humanizeString(firstClass);
      }
    }

    return null;
  }

  /**
   * Convert a string to human-readable format
   */
  private humanizeString(str: string): string {
    return str
      .replace(/([A-Z])/g, ' $1') // Add space before capital letters
      .replace(/[_-]/g, ' ') // Replace underscores and hyphens with spaces
      .replace(/\s+/g, ' ') // Replace multiple spaces with single space
      .trim()
      .toLowerCase()
      .replace(/^\w/, (c) => c.toUpperCase()); // Capitalize first letter
  }

  /**
   * Get a description of an element for reporting
   */
  private getElementDescription(element: HTMLElement): string {
    const parts: string[] = [element.tagName.toLowerCase()];

    if (element.id) {
      parts.push(`#${element.id}`);
    }

    if (element.className && typeof element.className === 'string') {
      const classes = element.className.split(' ').filter(c => c.trim());
      if (classes.length > 0) {
        parts.push(`.${classes.slice(0, 2).join('.')}`);
      }
    }

    const role = element.getAttribute('role');
    if (role) {
      parts.push(`[role="${role}"]`);
    }

    return parts.join('');
  }

  /**
   * Generate a report of fixes
   */
  generateReport(result: FixResult): string {
    const lines: string[] = [];
    
    lines.push('='.repeat(80));
    lines.push('ARIA VIOLATION FIX REPORT');
    lines.push('='.repeat(80));
    lines.push('');
    lines.push(`Total Violations Found: ${result.violations}`);
    lines.push(`Successfully Fixed: ${result.fixed}`);
    lines.push(`Failed to Fix: ${result.violations - result.fixed}`);
    lines.push('');
    lines.push('='.repeat(80));
    lines.push('');

    if (result.details.length === 0) {
      lines.push('No violations found!');
    } else {
      // Group by type
      const byType = result.details.reduce((acc, detail) => {
        if (!acc[detail.type]) {
          acc[detail.type] = [];
        }
        acc[detail.type].push(detail);
        return acc;
      }, {} as Record<string, FixDetail[]>);

      Object.entries(byType).forEach(([type, details]) => {
        lines.push(`${type.toUpperCase().replace(/-/g, ' ')}`);
        lines.push('-'.repeat(80));
        
        details.forEach((detail, index) => {
          const status = detail.success ? '✓' : '✗';
          lines.push(`${index + 1}. ${status} ${detail.element}`);
          lines.push(`   ${detail.action}`);
          lines.push('');
        });
        
        lines.push('');
      });
    }

    lines.push('='.repeat(80));
    
    return lines.join('\n');
  }
}

/**
 * Create a singleton instance
 */
export const ariaViolationFixer = new AriaViolationFixer();
