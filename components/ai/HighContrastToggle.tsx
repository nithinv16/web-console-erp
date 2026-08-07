'use client';

/**
 * High Contrast Mode Toggle Component
 * 
 * Enables high contrast theme with 4.5:1 contrast ratio (WCAG AA compliance).
 * Helps users with low vision or color blindness.
 * 
 * Requirement: 29.2
 */

import { useState, useEffect } from 'react';
import { accessibilityManager } from '@/lib/services/ai/accessibility';

interface HighContrastToggleProps {
  userId: string;
  showLabel?: boolean;
  className?: string;
}

export default function HighContrastToggle({ 
  userId, 
  showLabel = true,
  className = '' 
}: HighContrastToggleProps) {
  const [isEnabled, setIsEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Load current preference
    const loadPreferences = async () => {
      await accessibilityManager.initialize(userId);
      const prefs = accessibilityManager.getPreferences(userId);
      if (prefs) {
        setIsEnabled(prefs.highContrastMode);
      }
      setIsLoading(false);
    };

    loadPreferences();
  }, [userId]);

  const handleToggle = async () => {
    const newValue = !isEnabled;
    setIsEnabled(newValue);
    
    // Update preferences
    await accessibilityManager.updatePreferences(userId, {
      highContrastMode: newValue
    });

    // Announce change to screen reader
    accessibilityManager.announceToScreenReader(
      newValue ? 'High contrast mode enabled' : 'High contrast mode disabled',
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

  return (
    <div className={`flex items-center justify-between ${className}`}>
      {showLabel && (
        <div className="flex-1">
          <label 
            htmlFor="high-contrast-toggle" 
            className="text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer"
          >
            High Contrast Mode
          </label>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Increases contrast for better visibility (WCAG AA)
          </p>
        </div>
      )}
      
      <button
        id="high-contrast-toggle"
        role="switch"
        aria-checked={isEnabled}
        aria-label={`High contrast mode ${isEnabled ? 'enabled' : 'disabled'}`}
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

      {/* Preview card */}
      {isEnabled && (
        <div className="mt-4 p-4 rounded-lg border-2 border-white bg-black text-white">
          <h3 className="font-bold text-lg mb-2">High Contrast Preview</h3>
          <p className="text-sm mb-2">
            Text is displayed with maximum contrast for better readability.
          </p>
          <div className="flex gap-2 mt-3">
            <button className="px-3 py-1 bg-blue-600 text-white rounded border-2 border-white">
              Primary Button
            </button>
            <button className="px-3 py-1 bg-green-600 text-white rounded border-2 border-white">
              Success
            </button>
            <button className="px-3 py-1 bg-red-600 text-white rounded border-2 border-white">
              Error
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
