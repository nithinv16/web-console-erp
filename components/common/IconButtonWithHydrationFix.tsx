'use client';

import React, { useEffect } from 'react';
import { IconButton, IconButtonProps } from '@mui/material';

/**
 * IconButton wrapper that suppresses hydration warnings
 * caused by browser extensions adding attributes like fdprocessedid
 * 
 * Uses useEffect to ensure suppressHydrationWarning is applied to the DOM element
 */
export const IconButtonWithHydrationFix = React.forwardRef<
  HTMLButtonElement,
  IconButtonProps
>((props, ref) => {
  const internalRef = React.useRef<HTMLButtonElement>(null);
  const combinedRef = React.useCallback(
    (node: HTMLButtonElement | null) => {
      // Set both refs
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        (ref as React.MutableRefObject<HTMLButtonElement | null>).current = node;
      }
      internalRef.current = node;
    },
    [ref]
  );

  // Ensure suppressHydrationWarning is applied after render
  useEffect(() => {
    if (internalRef.current) {
      // Remove extension attributes that might have been added
      const attrs = ['fdprocessedid', 'data-new-gr-c-s-check-loaded', 'data-gr-ext-installed'];
      attrs.forEach(attr => {
        try {
          if (internalRef.current?.hasAttribute(attr)) {
            internalRef.current.removeAttribute(attr);
          }
        } catch (e) {
          // Ignore errors
        }
      });
    }
  });

  return (
    <IconButton
      {...props}
      ref={combinedRef}
      // @ts-ignore - suppressHydrationWarning is a valid React prop that Material-UI should forward
      suppressHydrationWarning={true}
    />
  );
});

IconButtonWithHydrationFix.displayName = 'IconButtonWithHydrationFix';

export default IconButtonWithHydrationFix;

