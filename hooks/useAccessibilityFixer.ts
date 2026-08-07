/**
 * useAccessibilityFixer Hook
 * Automatically fixes ARIA violations in a component
 */

import { useEffect, useRef, useState } from 'react';
import { ariaViolationFixer, FixResult } from '@/lib/utils/accessibility/aria-violation-fixer';

export interface UseAccessibilityFixerOptions {
  /**
   * Whether to automatically fix violations on mount
   */
  autoFix?: boolean;
  
  /**
   * Whether to monitor for dynamic changes
   */
  watchChanges?: boolean;
  
  /**
   * Callback when violations are fixed
   */
  onFix?: (result: FixResult) => void;
}

/**
 * Hook to automatically fix accessibility violations
 */
export function useAccessibilityFixer(options: UseAccessibilityFixerOptions = {}) {
  const { autoFix = true, watchChanges = false, onFix } = options;
  const containerRef = useRef<HTMLElement | null>(null);
  const observerRef = useRef<MutationObserver | null>(null);
  const [lastResult, setLastResult] = useState<FixResult | null>(null);
  const [isFixing, setIsFixing] = useState(false);

  /**
   * Fix violations in the container
   */
  const fixViolations = () => {
    if (!containerRef.current || isFixing) return;

    setIsFixing(true);

    try {
      const result = ariaViolationFixer.fixAll(containerRef.current);
      setLastResult(result);
      
      if (onFix) {
        onFix(result);
      }

      // Log results in development
      if (process.env.NODE_ENV === 'development' && result.violations > 0) {
        console.log('Accessibility violations fixed:', result);
        console.log(ariaViolationFixer.generateReport(result));
      }
    } catch (error) {
      console.error('Failed to fix accessibility violations:', error);
    } finally {
      setIsFixing(false);
    }
  };

  /**
   * Set up mutation observer to watch for changes
   */
  const setupObserver = () => {
    if (!containerRef.current || !watchChanges) return;

    observerRef.current = new MutationObserver((mutations) => {
      let shouldFix = false;

      mutations.forEach((mutation) => {
        // Check if relevant attributes changed
        if (mutation.type === 'attributes') {
          const attrName = mutation.attributeName;
          if (attrName?.startsWith('aria-') || attrName === 'tabindex') {
            shouldFix = true;
          }
        }
        
        // Check if new nodes were added
        if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
          shouldFix = true;
        }
      });

      if (shouldFix) {
        // Debounce fixes
        setTimeout(() => {
          fixViolations();
        }, 100);
      }
    });

    observerRef.current.observe(containerRef.current, {
      attributes: true,
      attributeFilter: ['aria-hidden', 'aria-label', 'aria-labelledby', 'tabindex', 'role'],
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
        fixViolations();
        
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
    fixViolations,
    lastResult,
    isFixing,
  };
}
