'use client';

import { useEffect, useRef, useCallback } from 'react';

/**
 * Hook that tracks component mounted state
 * 
 * This hook provides a way to check if a component is still mounted,
 * which is useful for preventing state updates on unmounted components
 * and avoiding memory leaks.
 * 
 * @returns {() => boolean} Function that returns true if component is mounted, false otherwise
 * 
 * @example
 * ```tsx
 * function MyComponent() {
 *   const isMounted = useMountedState();
 *   const [data, setData] = useState(null);
 *   
 *   useEffect(() => {
 *     fetchData().then(result => {
 *       // Only update state if component is still mounted
 *       if (isMounted()) {
 *         setData(result);
 *       }
 *     });
 *   }, [isMounted]);
 *   
 *   return <div>{data}</div>;
 * }
 * ```
 */
export function useMountedState(): () => boolean {
  const mountedRef = useRef<boolean>(false);
  
  useEffect(() => {
    mountedRef.current = true;
    
    return () => {
      mountedRef.current = false;
    };
  }, []);
  
  const isMounted = useCallback(() => mountedRef.current, []);
  
  return isMounted;
}
