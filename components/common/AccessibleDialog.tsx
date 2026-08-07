/**
 * AccessibleDialog Component
 * MUI Dialog wrapper with automatic aria-hidden violation fixes
 */

'use client';

import React, { useEffect, useRef } from 'react';
import { Dialog, DialogProps } from '@mui/material';
import { focusableDetector } from '@/lib/utils/accessibility';

export interface AccessibleDialogProps extends DialogProps {
  /**
   * Whether to automatically fix aria-hidden violations
   */
  autoFixAriaHidden?: boolean;
}

/**
 * Accessible Dialog component that fixes aria-hidden violations
 */
export const AccessibleDialog: React.FC<AccessibleDialogProps> = ({
  autoFixAriaHidden = true,
  children,
  open,
  onClose,
  ...props
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !autoFixAriaHidden) return;

    // Wait for dialog to be fully rendered
    const timer = setTimeout(() => {
      // Find the backdrop and dialog container
      const backdrop = document.querySelector('.MuiBackdrop-root[aria-hidden="true"]');
      const dialogContainer = document.querySelector('.MuiDialog-container');

      // Fix backdrop if it has aria-hidden
      if (backdrop) {
        const focusableInBackdrop = focusableDetector.findFocusableElements(backdrop as HTMLElement);
        focusableInBackdrop.forEach(({ element }) => {
          focusableDetector.removeFocusability(element);
        });
      }

      // Ensure dialog content is not in an aria-hidden container
      if (dialogContainer) {
        const ariaHiddenParent = (dialogContainer as HTMLElement).closest('[aria-hidden="true"]');
        if (ariaHiddenParent) {
          // Remove aria-hidden from dialog container's parents
          ariaHiddenParent.removeAttribute('aria-hidden');
        }
      }

      // Fix any focusable elements within aria-hidden containers inside the dialog
      if (dialogRef.current) {
        const ariaHiddenElements = dialogRef.current.querySelectorAll('[aria-hidden="true"]');
        ariaHiddenElements.forEach((element) => {
          const focusable = focusableDetector.findFocusableElements(element as HTMLElement);
          focusable.forEach(({ element: el }) => {
            focusableDetector.removeFocusability(el);
          });
        });
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [open, autoFixAriaHidden]);

  return (
    <Dialog
      ref={dialogRef}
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
    </Dialog>
  );
};

export default AccessibleDialog;
