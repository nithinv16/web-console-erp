'use client';

/**
 * One-Handed Mode Toggle Component
 * 
 * Enables one-handed operation on mobile devices by moving controls
 * to the bottom half of the screen within thumb reach.
 * 
 * Requirement: 29.4
 */

import { useState, useEffect } from 'react';
import { accessibilityManager } from '@/lib/services/ai/accessibility';

interface OneHandedModeToggleProps {
  userId: string;
  showLabel?: boolean;
  className?: string;
}

export default function OneHandedModeToggle({ 
  userId, 
  showLabel = true,
  className = '' 
}: OneHandedModeToggleProps) {
  const [isEnabled, setIsEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    // Check if device is mobile
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);

    // Load current preference
    const loadPreferences = async () => {
      await accessibilityManager.initialize(userId);
      const prefs = accessibilityManager.getPreferences(userId);
      if (prefs) {
        setIsEnabled(prefs.oneHandedMode);
      }
      setIsLoading(false);
    };

    loadPreferences();

    return () => window.removeEventListener('resize', checkMobile);
  }, [userId]);

  const handleToggle = async () => {
    const newValue = !isEnabled;
    setIsEnabled(newValue);
    
    // Update preferences
    await accessibilityManager.updatePreferences(userId, {
      oneHandedMode: newValue
    });

    // Announce change to screen reader
    accessibilityManager.announceToScreenReader(
      newValue ? 'One-handed mode enabled' : 'One-handed mode disabled',
      'polite'
    );
  };

  if (isLoading) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <div className="h-6 w-12 bg-gray-200 animate-pulse rounded-full"></div>
      </div>
    );
  }

  // Only show on mobile devices
  if (!isMobile) {
    return (
      <div className={`text-sm text-gray-500 ${className}`}>
        One-handed mode is only available on mobile devices
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <div className="flex items-center justify-between">
        {showLabel && (
          <div className="flex-1">
            <label 
              htmlFor="one-handed-toggle" 
              className="text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer"
            >
              One-Handed Mode
            </label>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Move controls to bottom for easy thumb reach
            </p>
          </div>
        )}
        
        <button
          id="one-handed-toggle"
          role="switch"
          aria-checked={isEnabled}
          aria-label={`One-handed mode ${isEnabled ? 'enabled' : 'disabled'}`}
          onClick={handleToggle}
          className={`
            relative inline-flex h-6 w-11 items-center rounded-full
            transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
            ${isEnabled ? 'bg-blue-600' : 'bg-gray-300'}
          `}
        >
          <span
            className={`
              inline-block h-4 w-4 transform rounded-full bg-white transition-transform
              ${isEnabled ? 'translate-x-6' : 'translate-x-1'}
            `}
          />
        </button>
      </div>

      {/* Visual guide showing thumb reach zone */}
      {isEnabled && (
        <div className="mt-2 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0">
              <svg 
                className="w-6 h-6 text-blue-600" 
                fill="none" 
                stroke="currentColor" 
                viewBox="0 0 24 24"
              >
                <path 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  strokeWidth={2} 
                  d="M7 11.5V14m0-2.5v-6a1.5 1.5 0 113 0m-3 6a1.5 1.5 0 00-3 0v2a7.5 7.5 0 0015 0v-5a1.5 1.5 0 00-3 0m-6-3V11m0-5.5v-1a1.5 1.5 0 013 0v1m0 0V11m0-5.5a1.5 1.5 0 013 0v3m0 0V11" 
                />
              </svg>
            </div>
            <div className="flex-1">
              <h4 className="text-sm font-medium text-blue-900 dark:text-blue-100 mb-1">
                One-Handed Mode Active
              </h4>
              <p className="text-xs text-blue-700 dark:text-blue-300">
                Navigation and action buttons are now positioned at the bottom of the screen for easy thumb access.
              </p>
            </div>
          </div>

          {/* Thumb reach visualization */}
          <div className="mt-3 relative h-48 bg-white dark:bg-gray-800 rounded-lg border-2 border-blue-300 overflow-hidden">
            {/* Phone outline */}
            <div className="absolute inset-0 flex flex-col">
              {/* Top area (hard to reach) */}
              <div className="flex-1 bg-red-100 dark:bg-red-900/20 flex items-center justify-center">
                <span className="text-xs text-red-600 dark:text-red-400">Hard to reach</span>
              </div>
              
              {/* Middle area (reachable) */}
              <div className="flex-1 bg-yellow-100 dark:bg-yellow-900/20 flex items-center justify-center">
                <span className="text-xs text-yellow-600 dark:text-yellow-400">Reachable</span>
              </div>
              
              {/* Bottom area (easy to reach) */}
              <div className="flex-1 bg-green-100 dark:bg-green-900/20 flex items-center justify-center">
                <span className="text-xs text-green-600 dark:text-green-400">Easy to reach</span>
              </div>
            </div>

            {/* Thumb icon */}
            <div className="absolute bottom-2 right-2">
              <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center">
                <span className="text-white text-xs">👍</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * One-Handed Layout Wrapper Component
 * 
 * Wraps content and adjusts layout for one-handed mode
 */
interface OneHandedLayoutProps {
  userId: string;
  children: React.ReactNode;
  navigation?: React.ReactNode;
  actions?: React.ReactNode;
}

export function OneHandedLayout({ 
  userId, 
  children, 
  navigation, 
  actions 
}: OneHandedLayoutProps) {
  const [isEnabled, setIsEnabled] = useState(false);

  useEffect(() => {
    const loadPreferences = async () => {
      await accessibilityManager.initialize(userId);
      const prefs = accessibilityManager.getPreferences(userId);
      if (prefs) {
        setIsEnabled(prefs.oneHandedMode);
      }
    };

    loadPreferences();
  }, [userId]);

  return (
    <div className={`min-h-screen flex flex-col ${isEnabled ? 'one-handed-mode' : ''}`}>
      {/* Main content area */}
      <div className={`flex-1 overflow-auto ${isEnabled ? 'pb-32' : ''}`}>
        {children}
      </div>

      {/* Navigation - moves to bottom in one-handed mode */}
      {navigation && (
        <nav 
          className={`
            ${isEnabled 
              ? 'fixed bottom-0 left-0 right-0 z-50 bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 shadow-lg' 
              : 'sticky top-0 z-40 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700'
            }
          `}
        >
          {navigation}
        </nav>
      )}

      {/* Action buttons - positioned for thumb reach in one-handed mode */}
      {actions && (
        <div 
          className={`
            ${isEnabled 
              ? 'fixed bottom-16 right-4 z-40' 
              : 'fixed bottom-4 right-4 z-40'
            }
          `}
        >
          {actions}
        </div>
      )}
    </div>
  );
}
