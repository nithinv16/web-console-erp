'use client';

import React from 'react';
import Image, { ImageProps } from 'next/image';
import { getImageLoadingProps } from '@/lib/utils/css/compatibility-fixer';

/**
 * CompatibleImage Component
 * 
 * Wrapper around Next.js Image component that provides browser compatibility
 * fallbacks, particularly for fetchpriority attribute which is not supported
 * in Firefox.
 * 
 * This component automatically:
 * - Adds fetchpriority for browsers that support it
 * - Falls back to loading attribute for browsers that don't
 * - Ensures graceful degradation across all browsers
 */

interface CompatibleImageProps extends Omit<ImageProps, 'priority'> {
  /**
   * Loading priority for the image
   * - 'high': Load immediately (uses fetchpriority="high" or loading="eager")
   * - 'low': Lazy load (uses fetchpriority="low" or loading="lazy")
   * - 'auto': Browser decides (default)
   */
  loadingPriority?: 'high' | 'low' | 'auto';
}

/**
 * CompatibleImage component with cross-browser loading priority support
 */
export const CompatibleImage: React.FC<CompatibleImageProps> = ({
  loadingPriority = 'auto',
  loading,
  // `alt` is required by ImageProps and already arrived via ...props, but pulling it
  // out and passing it explicitly lets jsx-a11y/alt-text see it.
  alt,
  ...props
}) => {
  // Get compatible loading props based on browser support
  const loadingProps = getImageLoadingProps(loadingPriority);

  // Determine if we should use Next.js priority prop
  const shouldUsePriority = loadingPriority === 'high';

  // Determine loading attribute
  const loadingAttr = loading || (loadingProps.loading as 'lazy' | 'eager' | undefined);

  return (
    <Image
      {...props}
      alt={alt}
      priority={shouldUsePriority}
      loading={!shouldUsePriority ? loadingAttr : undefined}
      // Note: fetchpriority is not directly supported by Next.js Image
      // but the priority prop handles this internally
    />
  );
};

/**
 * Hook to get image loading attributes with browser compatibility
 */
export function useCompatibleImageProps(priority: 'high' | 'low' | 'auto' = 'auto') {
  return React.useMemo(() => getImageLoadingProps(priority), [priority]);
}

export default CompatibleImage;
