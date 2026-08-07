/**
 * ARIA Validator Utility
 * Validates ARIA attributes and detects violations in DOM elements
 */

export interface AriaViolation {
  element: string;
  rule: string;
  description: string;
  impact: 'critical' | 'serious' | 'moderate' | 'minor';
  fix: string;
  location?: {
    file?: string;
    line?: number;
    column?: number;
  };
}

export interface AriaWarning {
  element: string;
  message: string;
  suggestion: string;
}

export interface AriaValidationResult {
  isValid: boolean;
  violations: AriaViolation[];
  warnings: AriaWarning[];
}

/**
 * AriaValidator class for detecting and fixing ARIA violations
 */
export class AriaValidator {
  /**
   * Validate an element for ARIA compliance
   */
  validateElement(element: HTMLElement): AriaValidationResult {
    const violations: AriaViolation[] = [];
    const warnings: AriaWarning[] = [];

    // Check for focusable elements within aria-hidden containers
    const focusableInHidden = this.findFocusableInHidden(element);
    if (focusableInHidden.length > 0) {
      focusableInHidden.forEach((el) => {
        violations.push({
          element: this.getElementSelector(el),
          rule: 'aria-hidden-focus',
          description: 'Focusable element found within aria-hidden container',
          impact: 'critical',
          fix: 'Remove focusability by adding tabIndex="-1" or remove aria-hidden from parent',
        });
      });
    }

    // Check for missing labels on interactive elements
    const unlabeledElements = this.findUnlabeledInteractive(element);
    unlabeledElements.forEach((el) => {
      violations.push({
        element: this.getElementSelector(el),
        rule: 'missing-label',
        description: 'Interactive element missing accessible label',
        impact: 'serious',
        fix: 'Add aria-label, aria-labelledby, or a visible label',
      });
    });

    // Check for invalid ARIA attributes
    const invalidAria = this.findInvalidAriaAttributes(element);
    invalidAria.forEach((issue) => {
      warnings.push({
        element: this.getElementSelector(issue.element),
        message: issue.message,
        suggestion: issue.suggestion,
      });
    });

    return {
      isValid: violations.length === 0,
      violations,
      warnings,
    };
  }

  /**
   * Find all focusable elements within aria-hidden containers
   */
  findFocusableInHidden(root: HTMLElement): HTMLElement[] {
    const focusableElements: HTMLElement[] = [];
    const ariaHiddenElements = root.querySelectorAll('[aria-hidden="true"]');

    ariaHiddenElements.forEach((hiddenEl) => {
      const focusable = this.getFocusableElements(hiddenEl as HTMLElement);
      focusableElements.push(...focusable);
    });

    return focusableElements;
  }

  /**
   * Get all focusable elements within a container
   */
  private getFocusableElements(container: HTMLElement): HTMLElement[] {
    const focusableSelectors = [
      'a[href]',
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
      '[contenteditable="true"]',
    ];

    const elements = container.querySelectorAll(focusableSelectors.join(','));
    return Array.from(elements).filter((el) => {
      const htmlEl = el as HTMLElement;
      // Check if element is actually visible and focusable
      return (
        htmlEl.offsetWidth > 0 &&
        htmlEl.offsetHeight > 0 &&
        !htmlEl.hasAttribute('disabled')
      );
    }) as HTMLElement[];
  }

  /**
   * Find interactive elements without proper labels
   */
  private findUnlabeledInteractive(root: HTMLElement): HTMLElement[] {
    const unlabeled: HTMLElement[] = [];
    const interactiveSelectors = [
      'button',
      'input:not([type="hidden"])',
      'select',
      'textarea',
      'a[href]',
    ];

    const elements = root.querySelectorAll(interactiveSelectors.join(','));
    elements.forEach((el) => {
      const htmlEl = el as HTMLElement;
      if (!this.hasAccessibleLabel(htmlEl)) {
        unlabeled.push(htmlEl);
      }
    });

    return unlabeled;
  }

  /**
   * Check if an element has an accessible label
   */
  private hasAccessibleLabel(element: HTMLElement): boolean {
    // Check for aria-label
    if (element.hasAttribute('aria-label') && element.getAttribute('aria-label')?.trim()) {
      return true;
    }

    // Check for aria-labelledby
    if (element.hasAttribute('aria-labelledby')) {
      const labelId = element.getAttribute('aria-labelledby');
      if (labelId && document.getElementById(labelId)) {
        return true;
      }
    }

    // Check for associated label element
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
      const id = element.id;
      if (id) {
        const label = document.querySelector(`label[for="${id}"]`);
        if (label) return true;
      }
      
      // Check if wrapped in label
      const parentLabel = element.closest('label');
      if (parentLabel) return true;
    }

    // Check for text content in buttons
    if (element instanceof HTMLButtonElement || element instanceof HTMLAnchorElement) {
      const text = element.textContent?.trim();
      if (text && text.length > 0) return true;
    }

    // Check for title attribute (not ideal but acceptable)
    if (element.hasAttribute('title') && element.getAttribute('title')?.trim()) {
      return true;
    }

    return false;
  }

  /**
   * Find invalid ARIA attributes
   */
  private findInvalidAriaAttributes(root: HTMLElement): Array<{
    element: HTMLElement;
    message: string;
    suggestion: string;
  }> {
    const issues: Array<{ element: HTMLElement; message: string; suggestion: string }> = [];
    const allElements = root.querySelectorAll('*');

    allElements.forEach((el) => {
      const htmlEl = el as HTMLElement;
      const attributes = Array.from(htmlEl.attributes);

      attributes.forEach((attr) => {
        if (attr.name.startsWith('aria-')) {
          // Check for empty ARIA attributes
          if (!attr.value || attr.value.trim() === '') {
            issues.push({
              element: htmlEl,
              message: `Empty ARIA attribute: ${attr.name}`,
              suggestion: `Provide a value for ${attr.name} or remove the attribute`,
            });
          }

          // Check for invalid aria-hidden usage
          if (attr.name === 'aria-hidden' && attr.value === 'true') {
            const role = htmlEl.getAttribute('role');
            if (role && ['button', 'link', 'textbox'].includes(role)) {
              issues.push({
                element: htmlEl,
                message: 'Interactive element should not have aria-hidden="true"',
                suggestion: 'Remove aria-hidden or change element to non-interactive',
              });
            }
          }
        }
      });
    });

    return issues;
  }

  /**
   * Fix aria-hidden violations by removing focusability
   */
  fixAriaHidden(element: HTMLElement): void {
    const focusableElements = this.findFocusableInHidden(element);
    
    focusableElements.forEach((el) => {
      // Add tabindex="-1" to remove from tab order
      el.setAttribute('tabindex', '-1');
      
      // Add inert attribute for better browser support
      el.setAttribute('inert', '');
      
      // For links and buttons, also add aria-hidden
      if (el instanceof HTMLAnchorElement || el instanceof HTMLButtonElement) {
        el.setAttribute('aria-hidden', 'true');
      }
    });
  }

  /**
   * Get a CSS selector for an element
   */
  private getElementSelector(element: HTMLElement): string {
    if (element.id) {
      return `#${element.id}`;
    }

    if (element.className && typeof element.className === 'string') {
      const classes = element.className.split(' ').filter(c => c.trim());
      if (classes.length > 0) {
        return `${element.tagName.toLowerCase()}.${classes.join('.')}`;
      }
    }

    return element.tagName.toLowerCase();
  }
}

/**
 * Create a singleton instance
 */
export const ariaValidator = new AriaValidator();
