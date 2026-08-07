/**
 * AccessibleModal Component
 * MUI Modal wrapper with automatic aria-hidden violation fixes
 */

'use client';

import React, { useEffect, useRef } from 'react';
import { Modal, ModalProps } from '@mui/material';
import { focusableDetector } from '@/lib/utils/accessibility';

export interface AccessibleModalProps extends ModalProps {
  /**
   * Whether to automatically fix aria-hidden violations
   */
  autoFixAriaHidden?: boolean;
}

/**
 * Accessible Modal component that fixes aria-hidden violations
 */
export const AccessibleModal: React.FC<AccessibleModalProps> = ({
  autoFixAriaHidden = true,
  children,
  open,
  onClose,
  ...props
}) => {
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !autoFixAriaHidden) return;

    // Wait for modal to be fully rendered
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

      // Fix any focusable elements within aria-hidden containers inside the modal
      if (modalRef.current) {
        const ariaHiddenElements = modalRef.current.querySelectorAll('[aria-hidden="true"]');
        ariaHiddenElements.forEach((element) => {
          const focusable = focusableDetector.findFocusableElements(element as HTMLElement);
          focusable.forEach(({ element: el }) => {
            focusableDetector.removeFocusability(el);
          });
        });
      }

      // Ensure modal content is not in an aria-hidden container
      const modalContainer = document.querySelector('.MuiModal-root');
      if (modalContainer) {
        const ariaHiddenParent = (modalContainer as HTMLElement).closest('[aria-hidden="true"]');
        if (ariaHiddenParent) {
          ariaHiddenParent.removeAttribute('aria-hidden');
        }
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [open, autoFixAriaHidden]);

  return (
    <Modal
      ref={modalRef}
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
    </Modal>
  );
};

export default AccessibleModal;
