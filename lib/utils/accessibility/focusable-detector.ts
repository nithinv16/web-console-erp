/**
 * Focusable Element Detector
 * Detects and manages focusable elements in the DOM
 */

export interface FocusableElement {
  element: HTMLElement;
  tabIndex: number;
  isVisible: boolean;
  ariaHidden: boolean;
}

/**
 * FocusableDetector class for finding and managing focusable elements
 */
export class FocusableDetector {
  private readonly focusableSelectors = [
    'a[href]',
    'area[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'iframe',
    'object',
    'embed',
    '[contenteditable="true"]',
    '[tabindex]:not([tabindex="-1"])',
  ];

  /**
   * Find all focusable elements within a root element
   */
  findFocusableElements(root: HTMLElement): FocusableElement[] {
    const elements = root.querySelectorAll(this.focusableSelectors.join(','));
    const focusableElements: FocusableElement[] = [];

    elements.forEach((el) => {
      const htmlEl = el as HTMLElement;
      if (this.isFocusable(htmlEl)) {
        focusableElements.push({
          element: htmlEl,
          tabIndex: this.getTabIndex(htmlEl),
          isVisible: this.isVisible(htmlEl),
          ariaHidden: this.isAriaHidden(htmlEl),
        });
      }
    });

    return focusableElements;
  }

  /**
   * Check if an element is focusable
   */
  isFocusable(element: HTMLElement): boolean {
    // Check if element is disabled
    if (element.hasAttribute('disabled')) {
      return false;
    }

    // Check if element has tabindex="-1"
    const tabIndex = this.getTabIndex(element);
    if (tabIndex < 0) {
      return false;
    }

    // Check if element is visible
    if (!this.isVisible(element)) {
      return false;
    }

    // Check specific element types
    if (element instanceof HTMLInputElement) {
      return element.type !== 'hidden';
    }

    if (element instanceof HTMLAnchorElement || element instanceof HTMLAreaElement) {
      return element.hasAttribute('href');
    }

    return true;
  }

  /**
   * Remove focusability from an element
   */
  removeFocusability(element: HTMLElement): void {
    // Store the original tabindex BEFORE overwriting it, so restoreFocusability can put it
    // back. Not overwritten when called twice on the same element.
    const originalTabIndex = element.getAttribute('tabindex');
    if (originalTabIndex !== null && !element.hasAttribute('data-original-tabindex')) {
      element.setAttribute('data-original-tabindex', originalTabIndex);
    }

    // Set tabindex to -1
    element.setAttribute('tabindex', '-1');

    // Add inert attribute for modern browsers
    element.setAttribute('inert', '');

    // For interactive elements, also add aria-hidden
    if (this.isInteractiveElement(element)) {
      element.setAttribute('aria-hidden', 'true');
    }

  }

  /**
   * Restore focusability to an element
   */
  restoreFocusability(element: HTMLElement): void {
    // Remove inert attribute
    element.removeAttribute('inert');

    // Restore original tabindex
    const originalTabIndex = element.getAttribute('data-original-tabindex');
    if (originalTabIndex !== null) {
      element.setAttribute('tabindex', originalTabIndex);
      element.removeAttribute('data-original-tabindex');
    } else {
      element.removeAttribute('tabindex');
    }

    // Remove aria-hidden if it was added
    if (element.getAttribute('aria-hidden') === 'true') {
      element.removeAttribute('aria-hidden');
    }
  }

  /**
   * Get the tabindex value of an element
   */
  private getTabIndex(element: HTMLElement): number {
    const tabIndexAttr = element.getAttribute('tabindex');
    if (tabIndexAttr !== null) {
      return parseInt(tabIndexAttr, 10);
    }

    // Default tabindex for naturally focusable elements
    if (this.isNaturallyFocusable(element)) {
      return 0;
    }

    return -1;
  }

  /**
   * Check if an element is naturally focusable
   */
  private isNaturallyFocusable(element: HTMLElement): boolean {
    const naturallyFocusable = [
      'A',
      'BUTTON',
      'INPUT',
      'SELECT',
      'TEXTAREA',
      'IFRAME',
    ];

    if (naturallyFocusable.includes(element.tagName)) {
      // Check for disabled state
      if (element.hasAttribute('disabled')) {
        return false;
      }

      // Check for href on anchors
      if (element instanceof HTMLAnchorElement) {
        return element.hasAttribute('href');
      }

      // Check for hidden inputs
      if (element instanceof HTMLInputElement) {
        return element.type !== 'hidden';
      }

      return true;
    }

    return false;
  }

  /**
   * Check if an element is visible
   */
  private isVisible(element: HTMLElement): boolean {
    // Check display and visibility
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return false;
    }

    // Check opacity
    if (parseFloat(style.opacity) === 0) {
      return false;
    }

    // Check dimensions
    if (element.offsetWidth === 0 && element.offsetHeight === 0) {
      return false;
    }

    // Check if any parent is hidden
    let parent = element.parentElement;
    while (parent) {
      const parentStyle = window.getComputedStyle(parent);
      if (parentStyle.display === 'none' || parentStyle.visibility === 'hidden') {
        return false;
      }
      parent = parent.parentElement;
    }

    return true;
  }

  /**
   * Check if an element or its ancestors have aria-hidden="true"
   */
  private isAriaHidden(element: HTMLElement): boolean {
    let current: HTMLElement | null = element;
    while (current) {
      if (current.getAttribute('aria-hidden') === 'true') {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }

  /**
   * Check if an element is interactive
   */
  private isInteractiveElement(element: HTMLElement): boolean {
    const interactiveTags = ['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'];
    if (interactiveTags.includes(element.tagName)) {
      return true;
    }

    const role = element.getAttribute('role');
    const interactiveRoles = [
      'button',
      'link',
      'textbox',
      'checkbox',
      'radio',
      'combobox',
      'listbox',
      'menu',
      'menuitem',
      'tab',
      'switch',
    ];

    return role ? interactiveRoles.includes(role) : false;
  }

  /**
   * Find all focusable elements within aria-hidden containers
   */
  findFocusableInAriaHidden(root: HTMLElement): FocusableElement[] {
    const ariaHiddenElements = root.querySelectorAll('[aria-hidden="true"]');
    const focusableInHidden: FocusableElement[] = [];

    ariaHiddenElements.forEach((hiddenEl) => {
      const focusable = this.findFocusableElements(hiddenEl as HTMLElement);
      focusableInHidden.push(...focusable);
    });

    return focusableInHidden;
  }

  /**
   * Get the first focusable element within a container
   */
  getFirstFocusable(container: HTMLElement): HTMLElement | null {
    const focusable = this.findFocusableElements(container);
    return focusable.length > 0 ? focusable[0].element : null;
  }

  /**
   * Get the last focusable element within a container
   */
  getLastFocusable(container: HTMLElement): HTMLElement | null {
    const focusable = this.findFocusableElements(container);
    return focusable.length > 0 ? focusable[focusable.length - 1].element : null;
  }
}

/**
 * Create a singleton instance
 */
export const focusableDetector = new FocusableDetector();
