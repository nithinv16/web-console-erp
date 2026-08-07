'use client';

import { useEffect } from 'react';
import { initHydrationMonitor } from '@/lib/utils/hydration-monitor';
import { aggressiveCleanupExtensionAttributes, observeAndCleanupExtensionAttributes, cleanupExtensionAttributes } from '@/lib/utils/browser-extension-cleanup';

/**
 * Client-side component that initializes hydration error monitoring
 * and cleans up browser extension attributes that cause hydration warnings
 */
export default function HydrationMonitorProvider() {
  useEffect(() => {
    // Initialize the hydration monitor on the client
    const monitor = initHydrationMonitor({
      enabled: true,
      logToConsole: process.env.NODE_ENV === 'development',
      logToServer: process.env.NODE_ENV === 'production',
      serverEndpoint: '/api/monitoring/hydration-errors',
    });

    // Run cleanup immediately (before React hydration completes if possible)
    aggressiveCleanupExtensionAttributes();
    
    // Run cleanup multiple times to catch attributes added at different times
    // Extensions often add attributes in multiple phases
    const cleanupTimer1 = setTimeout(aggressiveCleanupExtensionAttributes, 0);
    const cleanupTimer2 = setTimeout(aggressiveCleanupExtensionAttributes, 50);
    const cleanupTimer3 = setTimeout(aggressiveCleanupExtensionAttributes, 100);
    const cleanupTimer4 = setTimeout(aggressiveCleanupExtensionAttributes, 200);
    const cleanupTimer5 = setTimeout(aggressiveCleanupExtensionAttributes, 500);
    const cleanupTimer6 = setTimeout(aggressiveCleanupExtensionAttributes, 1000);

    // Observe and clean up extension attributes for dynamically added content
    // Also watches for attribute changes to catch attributes added after node creation
    const observer = observeAndCleanupExtensionAttributes();

    // Set up an interval to periodically clean up (in case extensions re-add attributes)
    const intervalId = setInterval(cleanupExtensionAttributes, 2000);

    // Log initialization in development
    if (process.env.NODE_ENV === 'development') {
      console.log('✅ Hydration monitor initialized');
    }

    // Cleanup function
    return () => {
      clearTimeout(cleanupTimer1);
      clearTimeout(cleanupTimer2);
      clearTimeout(cleanupTimer3);
      clearTimeout(cleanupTimer4);
      clearTimeout(cleanupTimer5);
      clearTimeout(cleanupTimer6);
      clearInterval(intervalId);
      if (observer) {
        observer.disconnect();
      }
    };
  }, []);

  // This component doesn't render anything
  return null;
}
