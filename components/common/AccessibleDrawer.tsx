/**
 * AccessibleDrawer Component
 * MUI Drawer wrapper with automatic aria-hidden violation fixes
 */

'use client';

import React, { useEffect, useRef } from 'react';
import { Drawer, DrawerProps } from '@mui/material';
import { focusableDetector } from '@/lib/utils/accessibility';

export interface AccessibleDrawerProps extends DrawerProps {
  /**
   * Whether to automatically fix aria-hidden violations
   */
  autoFixAriaHidden?: boolean;
}

/**
 * Accessible Drawer component that fixes aria-hidden violations
 */
export const AccessibleDrawer: React.FC<AccessibleDrawerProps> = ({
  autoFixAriaHidden = true,
  children,
  open,
  onClose,
  ...props
}) => {
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !autoFixAriaHidden) return;

    // Wait for drawer to be fully rendered
    const timer = setTimeout(() => {
      // Find the backdrop
      const backdrop = document.querySelector('.MuiBackdrop-root[aria-hidden="true"]');

      // Fix backdrop if it has aria-hidden
      if (backdrop) {
        const focusableInBackdrop = focusableDetector.findFocusableElements(backdrop as HTMLElement);
        focusableInBackdrop.forEach(({ element }) => {
          focusableDetector.removeFocusability(element);
        });
      }

      // Fix any focusable elements within aria-hidden containers inside the drawer
      if (drawerRef.current) {
        const ariaHiddenElements = drawerRef.current.querySelectorAll('[aria-hidden="true"]');
        ariaHiddenElements.forEach((element) => {
          const focusable = focusableDetector.findFocusableElements(element as HTMLElement);
          focusable.forEach(({ element: el }) => {
            focusableDetector.removeFocusability(el);
          });
        });
      }

      // Ensure drawer paper is not in an aria-hidden container
      const drawerPaper = document.querySelector('.MuiDrawer-paper');
      if (drawerPaper) {
        const ariaHiddenParent = (drawerPaper as HTMLElement).closest('[aria-hidden="true"]');
        if (ariaHiddenParent) {
          ariaHiddenParent.removeAttribute('aria-hidden');
        }
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [open, autoFixAriaHidden]);

  return (
    <Drawer
      ref={drawerRef}
      open={open}
      onClose={onClose}
      {...props}
      slotProps={{
        backdrop: {
          ...props.slotProps?.backdrop,
          // Ensure backdrop doesn't have aria-hidden when it contains focusable elements
          'aria-hidden': undefined,
        },
      }}
    >
      {children}
    </Drawer>
  );
};

export default AccessibleDrawer;
