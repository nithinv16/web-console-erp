/**
 * Browser Extension Cleanup Utility
 * 
 * Removes attributes added by browser extensions (Grammarly, form fillers, etc.)
 * that cause React hydration mismatches. These attributes are added after
 * React hydrates, causing server/client HTML mismatches.
 * 
 * This utility cleans up these attributes on the client side to prevent
 * hydration warnings while maintaining functionality.
 */

const EXTENSION_ATTRIBUTES = [
  'data-new-gr-c-s-check-loaded',
  'data-gr-ext-installed',
  'fdprocessedid',
  'data-lastpass-icon-root',
  'data-lastpass-root',
  'data-gramm',
  'data-gramm_editor',
  'data-gramm_id',
] as const;

/**
 * Remove extension attributes from all elements
 * Should be called after React hydration completes
 */
export function cleanupExtensionAttributes(): void {
  if (typeof window === 'undefined') return;

  try {
    // Clean up attributes from all elements
    EXTENSION_ATTRIBUTES.forEach(attr => {
      try {
        const elements = document.querySelectorAll(`[${attr}]`);
        elements.forEach(el => {
          try {
            el.removeAttribute(attr);
          } catch (e) {
            // Silently ignore errors removing attributes
          }
        });
      } catch (e) {
        // Silently ignore querySelector errors
      }
    });
  } catch (e) {
    // Silently ignore cleanup errors
  }
}

/**
 * Aggressively clean up extension attributes by running multiple times
 * and using requestAnimationFrame to catch attributes added at different times
 */
export function aggressiveCleanupExtensionAttributes(): void {
  if (typeof window === 'undefined') return;

  cleanupExtensionAttributes();

  // Run cleanup multiple times with delays to catch attributes added at different times
  setTimeout(cleanupExtensionAttributes, 0);
  setTimeout(cleanupExtensionAttributes, 50);
  setTimeout(cleanupExtensionAttributes, 100);
  setTimeout(cleanupExtensionAttributes, 200);
  setTimeout(cleanupExtensionAttributes, 500);

  // Use requestAnimationFrame for more aggressive cleanup
  if (typeof requestAnimationFrame !== 'undefined') {
    requestAnimationFrame(() => {
      cleanupExtensionAttributes();
      requestAnimationFrame(cleanupExtensionAttributes);
    });
  }
}

/**
 * Observe DOM changes and remove extension attributes
 * Useful for dynamic content loaded after initial render
 * Also watches for attribute changes to catch attributes added after node creation
 */
export function observeAndCleanupExtensionAttributes(): MutationObserver | null {
  if (typeof window === 'undefined') return null;

  const observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      // Handle newly added nodes
      mutation.addedNodes.forEach((node) => {
        if (node instanceof Element) {
          EXTENSION_ATTRIBUTES.forEach(attr => {
            try {
              if (node.hasAttribute(attr)) {
                node.removeAttribute(attr);
              }
              
              // Also check child elements
              const children = node.querySelectorAll(`[${attr}]`);
              children.forEach(child => {
                try {
                  child.removeAttribute(attr);
                } catch (e) {
                  // Silently ignore errors
                }
              });
            } catch (e) {
              // Silently ignore errors
            }
          });
        }
      });

      // Handle attribute changes (attributes added after node creation)
      if (mutation.type === 'attributes' && mutation.target instanceof Element) {
        const target = mutation.target;
        EXTENSION_ATTRIBUTES.forEach(attr => {
          try {
            if (target.hasAttribute(attr)) {
              target.removeAttribute(attr);
            }
          } catch (e) {
            // Silently ignore errors
          }
        });
      }
    });
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: EXTENSION_ATTRIBUTES as any,
  });

  return observer;
}

