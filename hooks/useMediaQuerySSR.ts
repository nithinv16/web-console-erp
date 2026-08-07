'use client';

import { useMediaQuery } from '@mui/material';
import { Theme } from '@mui/material/styles';
import { useIsClient } from './useIsClient';

/**
 * Options for SSR-safe media query hook
 */
export interface UseMediaQuerySSROptions {
  /**
   * Default value to return during SSR
   * @default false
   */
  defaultValue?: boolean;
  
  /**
   * Whether to suppress hydration warning
   * @default true
   */
  noSsr?: boolean;
}

/**
 * SSR-safe wrapper around MUI's useMediaQuery hook
 * 
 * This hook returns a default value during SSR and the actual media query
 * result after hydration, preventing hydration mismatches.
 * 
 * @param query - Media query string or function that returns a query from theme
 * @param options - Configuration options
 * @returns {boolean} Default value during SSR, actual media query result on client
 * 
 * @example
 * ```tsx
 * function MyComponent() {
 *   // Returns false during SSR, actual value after hydration
 *   const isMobile = useMediaQuerySSR('(max-width:600px)');
 *   
 *   // Returns true during SSR (useful for mobile-first approach)
 *   const isDesktop = useMediaQuerySSR('(min-width:960px)', { defaultValue: true });
 *   
 *   // Using with theme
 *   const isSmallScreen = useMediaQuerySSR((theme: Theme) => theme.breakpoints.down('sm'));
 *   
 *   return <div>{isMobile ? 'Mobile' : 'Desktop'}</div>;
 * }
 * ```
 */
export function useMediaQuerySSR(
  query: string | ((theme: Theme) => string),
  options: UseMediaQuerySSROptions = {}
): boolean {
  const { defaultValue = false, noSsr = true } = options;
  const isClient = useIsClient();
  
  // Use MUI's useMediaQuery with noSsr option
  const matches = useMediaQuery(query, { noSsr });
  
  // During SSR or before hydration, return the default value
  if (!isClient) {
    return defaultValue;
  }
  
  // After hydration, return the actual media query result
  return matches;
}
