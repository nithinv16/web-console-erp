'use client';

import { useState, useEffect } from 'react';

/**
 * Hook that returns false during SSR and true after hydration
 * 
 * This hook is useful for conditionally rendering client-only content
 * or executing client-only logic after the component has mounted.
 * 
 * @returns {boolean} false during SSR, true after hydration
 * 
 * @example
 * ```tsx
 * function MyComponent() {
 *   const isClient = useIsClient();
 *   
 *   if (!isClient) {
 *     return <div>Loading...</div>;
 *   }
 *   
 *   return <div>Client-side content</div>;
 * }
 * ```
 */
export function useIsClient(): boolean {
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  return isClient;
}
