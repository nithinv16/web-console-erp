'use client';

import { useState, useEffect, ReactNode } from 'react';

interface ClientOnlyProps {
  children: ReactNode;
  fallback?: ReactNode;
}

/**
 * ClientOnly wrapper component
 * 
 * Ensures children are only rendered on the client-side, avoiding
 * SSR/hydration mismatches for components that depend on client-only state
 * like authentication, browser APIs, or local storage.
 * 
 * Usage:
 * <ClientOnly fallback={<LoadingSkeleton />}>
 *   <AuthDependentComponent />
 * </ClientOnly>
 */
export default function ClientOnly({ children, fallback = null }: ClientOnlyProps) {
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  if (!hasMounted) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
