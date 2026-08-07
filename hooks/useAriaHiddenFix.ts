/**
 * useAriaHiddenFix Hook
 * Fixes aria-hidden violations in MUI components by removing focusability from hidden elements
 */

import { useEffect, useRef } from 'react';
import { focusableDetector } from '@/lib/utils/accessibility';

export interface UseAriaHiddenFixOptions {
  /**
   * Whether to automatically fix violations on mount
   */
  autoFix?: boolean;
  
  /**
   * Whether to monitor for dynamic changes
   */
  watchChanges?: boolean;
}

/**
 * Hook to fix aria-hidden violations in a component
 */
export function useAriaHiddenFix(options: UseAriaHiddenFixOptions = {}) {
  const { autoFix = true, watchChanges = false } = options;
  const containerRef = useRef<HTMLElement | null>(null);
  const observerRef = useRef<MutationObserver | null>(null);

  /**
   * Fix aria-hidden violations in the container
   */
  const fixAriaHidden = () => {
    if (!containerRef.current) return;

    // Find all elements with aria-hidden="true"
    const ariaHiddenElements = containerRef.current.querySelectorAll('[aria-hidden="true"]');
    
    ariaHiddenElements.forEach((element) => {
      // Find focusable elements within this aria-hidden container
      const focusableElements = focusableDetector.findFocusableElements(element as HTMLElement);
      
      focusableElements.forEach(({ element: focusableEl }) => {
        // Remove focusability
        focusableDetector.removeFocusability(focusableEl);
      });
    });
  };

  /**
   * Set up mutation observer to watch for changes
   */
  const setupObserver = () => {
    if (!containerRef.current || !watchChanges) return;

    observerRef.current = new MutationObserver((mutations) => {
      let shouldFix = false;

      mutations.forEach((mutation) => {
        // Check if aria-hidden attribute was added or changed
        if (mutation.type === 'attributes' && mutation.attributeName === 'aria-hidden') {
          shouldFix = true;
        }
        // Check if new nodes were added
        if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
          shouldFix = true;
        }
      });

      if (shouldFix) {
        fixAriaHidden();
      }
    });

    observerRef.current.observe(containerRef.current, {
      attributes: true,
      attributeFilter: ['aria-hidden', 'tabindex'],
      childList: true,
      subtree: true,
    });
  };

  /**
   * Clean up observer
   */
  const cleanup = () => {
    if (observerRef.current) {
      observerRef.current.disconnect();
      observerRef.current = null;
    }
  };

  useEffect(() => {
    if (autoFix) {
      // Small delay to ensure DOM is ready
      const timer = setTimeout(() => {
        fixAriaHidden();
        if (watchChanges) {
          setupObserver();
        }
      }, 100);

      return () => {
        clearTimeout(timer);
        cleanup();
      };
    }

    return cleanup;
  }, [autoFix, watchChanges]);

  return {
    containerRef,
    fixAriaHidden,
  };
}
