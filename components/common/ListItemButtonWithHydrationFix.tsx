'use client';

import React, { useEffect } from 'react';
import { ListItemButton, ListItemButtonProps } from '@mui/material';

/**
 * ListItemButton wrapper that suppresses hydration warnings
 * caused by browser extensions adding attributes like fdprocessedid
 * 
 * Uses useEffect to ensure suppressHydrationWarning is applied to the DOM element
 */
export const ListItemButtonWithHydrationFix = React.forwardRef<
  HTMLDivElement,
  ListItemButtonProps
>((props, ref) => {
  const internalRef = React.useRef<HTMLDivElement>(null);
  const combinedRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      // Set both refs
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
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
    <ListItemButton
      {...props}
      ref={combinedRef}
      // @ts-ignore - suppressHydrationWarning is a valid React prop that Material-UI should forward
      suppressHydrationWarning={true}
    />
  );
});

ListItemButtonWithHydrationFix.displayName = 'ListItemButtonWithHydrationFix';

export default ListItemButtonWithHydrationFix;

