'use client';

/**
 * Keyboard Navigation Guide Component
 * 
 * Provides comprehensive keyboard navigation support with visible focus indicators.
 * Shows keyboard shortcuts and ensures all workflows are keyboard accessible.
 * 
 * Requirement: 29.6
 */

import { useState, useEffect } from 'react';
import { accessibilityManager } from '@/lib/services/ai/accessibility';

interface KeyboardShortcut {
  keys: string[];
  description: string;
  category: string;
}

const KEYBOARD_SHORTCUTS: KeyboardShortcut[] = [
  // Navigation
  { keys: ['Tab'], description: 'Move to next element', category: 'Navigation' },
  { keys: ['Shift', 'Tab'], description: 'Move to previous element', category: 'Navigation' },
  { keys: ['Enter'], description: 'Activate button or link', category: 'Navigation' },
  { keys: ['Space'], description: 'Activate button or checkbox', category: 'Navigation' },
  { keys: ['Escape'], description: 'Close modal or cancel', category: 'Navigation' },
  { keys: ['Arrow Keys'], description: 'Navigate within menus', category: 'Navigation' },
  
  // Actions
  { keys: ['Ctrl', 'N'], description: 'New invoice', category: 'Actions' },
  { keys: ['Ctrl', 'P'], description: 'New payment', category: 'Actions' },
  { keys: ['Ctrl', 'S'], description: 'Save', category: 'Actions' },
  { keys: ['Ctrl', 'K'], description: 'Open command palette', category: 'Actions' },
  { keys: ['/'], description: 'Focus search', category: 'Actions' },
  { keys: ['?'], description: 'Show keyboard shortcuts', category: 'Actions' },
  
  // Accessibility
  { keys: ['Alt', '+'], description: 'Increase text size', category: 'Accessibility' },
  { keys: ['Alt', '-'], description: 'Decrease text size', category: 'Accessibility' },
  { keys: ['Alt', 'H'], description: 'Toggle high contrast', category: 'Accessibility' },
  { keys: ['Alt', 'V'], description: 'Toggle voice output', category: 'Accessibility' },
];

interface KeyboardNavigationGuideProps {
  userId: string;
  className?: string;
}

export default function KeyboardNavigationGuide({ 
  userId,
  className = '' 
}: KeyboardNavigationGuideProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [focusIndicatorStyle, setFocusIndicatorStyle] = useState<'default' | 'enhanced' | 'high-visibility'>('default');

  useEffect(() => {
    // Load preferences
    const loadPreferences = async () => {
      await accessibilityManager.initialize(userId);
      const prefs = accessibilityManager.getPreferences(userId);
      if (prefs) {
        setFocusIndicatorStyle(prefs.focusIndicatorStyle);
      }
    };

    loadPreferences();

    // Listen for keyboard shortcut to open guide
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.key === '?' && !e.ctrlKey && !e.metaKey) {
        const target = e.target as HTMLElement;
        if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') {
          e.preventDefault();
          setIsOpen(true);
        }
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [userId]);

  const handleFocusStyleChange = async (style: 'default' | 'enhanced' | 'high-visibility') => {
    setFocusIndicatorStyle(style);
    await accessibilityManager.updatePreferences(userId, {
      focusIndicatorStyle: style
    });
  };

  const groupedShortcuts = KEYBOARD_SHORTCUTS.reduce((acc, shortcut) => {
    if (!acc[shortcut.category]) {
      acc[shortcut.category] = [];
    }
    acc[shortcut.category].push(shortcut);
    return acc;
  }, {} as Record<string, KeyboardShortcut[]>);

  return (
    <>
      {/* Help button */}
      <button
        onClick={() => setIsOpen(true)}
        className={`
          fixed bottom-4 left-4 z-40
          p-3 bg-blue-600 text-white rounded-full shadow-lg
          hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
          ${className}
        `}
        aria-label="Show keyboard shortcuts (Press ? key)"
        title="Keyboard Shortcuts (Press ?)"
      >
        <svg 
          className="w-6 h-6" 
          fill="none" 
          stroke="currentColor" 
          viewBox="0 0 24 24"
        >
          <path 
            strokeLinecap="round" 
            strokeLinejoin="round" 
            strokeWidth={2} 
            d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" 
          />
        </svg>
      </button>

      {/* Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          {/*
            The click-outside target is a real <button> rather than a div with an
            onClick: a non-interactive element carrying a mouse handler is
            unreachable by keyboard (jsx-a11y/no-noninteractive-element-interactions).
            As a button it is focusable and Enter/Space dismiss the guide too.
            role="dialog" also belongs on the panel below, not on the backdrop.
          */}
          <button
            type="button"
            aria-label="Close keyboard guide"
            onClick={() => setIsOpen(false)}
            className="absolute inset-0 bg-black bg-opacity-50 cursor-default"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="keyboard-guide-title"
            className="relative bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <h2 
                id="keyboard-guide-title"
                className="text-2xl font-bold text-gray-900 dark:text-white"
              >
                ⌨️ Keyboard Navigation Guide
              </h2>
              <button
                onClick={() => setIsOpen(false)}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                aria-label="Close keyboard guide"
              >
                <svg 
                  className="w-6 h-6" 
                  fill="none" 
                  stroke="currentColor" 
                  viewBox="0 0 24 24"
                >
                  <path 
                    strokeLinecap="round" 
                    strokeLinejoin="round" 
                    strokeWidth={2} 
                    d="M6 18L18 6M6 6l12 12" 
                  />
                </svg>
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6">
              {/* Focus indicator settings */}
              <div className="mb-6 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
                  Focus Indicator Style
                </h3>
                <div className="grid grid-cols-3 gap-3">
                  <button
                    onClick={() => handleFocusStyleChange('default')}
                    className={`
                      p-3 rounded-lg border-2 text-sm font-medium
                      focus:outline-none focus:ring-2 focus:ring-blue-500
                      ${focusIndicatorStyle === 'default'
                        ? 'border-blue-600 bg-blue-100 dark:bg-blue-900 text-blue-900 dark:text-blue-100'
                        : 'border-gray-300 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                      }
                    `}
                  >
                    Default
                    <div className="mt-2 h-8 border-2 border-blue-600 rounded"></div>
                  </button>
                  <button
                    onClick={() => handleFocusStyleChange('enhanced')}
                    className={`
                      p-3 rounded-lg border-2 text-sm font-medium
                      focus:outline-none focus:ring-2 focus:ring-blue-500
                      ${focusIndicatorStyle === 'enhanced'
                        ? 'border-blue-600 bg-blue-100 dark:bg-blue-900 text-blue-900 dark:text-blue-100'
                        : 'border-gray-300 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                      }
                    `}
                  >
                    Enhanced
                    <div className="mt-2 h-8 border-4 border-blue-600 rounded"></div>
                  </button>
                  <button
                    onClick={() => handleFocusStyleChange('high-visibility')}
                    className={`
                      p-3 rounded-lg border-2 text-sm font-medium
                      focus:outline-none focus:ring-2 focus:ring-blue-500
                      ${focusIndicatorStyle === 'high-visibility'
                        ? 'border-blue-600 bg-blue-100 dark:bg-blue-900 text-blue-900 dark:text-blue-100'
                        : 'border-gray-300 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                      }
                    `}
                  >
                    High Visibility
                    <div className="mt-2 h-8 border-4 border-pink-500 bg-yellow-100 rounded"></div>
                  </button>
                </div>
              </div>

              {/* Keyboard shortcuts by category */}
              {Object.entries(groupedShortcuts).map(([category, shortcuts]) => (
                <div key={category} className="mb-6">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
                    {category}
                  </h3>
                  <div className="space-y-2">
                    {shortcuts.map((shortcut, index) => (
                      <div 
                        key={index}
                        className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg"
                      >
                        <span className="text-sm text-gray-700 dark:text-gray-300">
                          {shortcut.description}
                        </span>
                        <div className="flex gap-1">
                          {shortcut.keys.map((key, keyIndex) => (
                            <kbd 
                              key={keyIndex}
                              className="px-2 py-1 text-xs font-semibold text-gray-800 bg-white dark:bg-gray-600 dark:text-gray-200 border border-gray-300 dark:border-gray-500 rounded shadow-sm"
                            >
                              {key}
                            </kbd>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Tips */}
              <div className="mt-6 p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
                <h3 className="text-lg font-semibold text-green-900 dark:text-green-100 mb-2">
                  💡 Keyboard Navigation Tips
                </h3>
                <ul className="space-y-2 text-sm text-green-800 dark:text-green-200">
                  <li className="flex items-start gap-2">
                    <span className="flex-shrink-0">•</span>
                    <span>Press <kbd className="px-1 py-0.5 bg-white dark:bg-gray-700 border border-gray-300 rounded text-xs">Tab</kbd> to move forward through interactive elements</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="flex-shrink-0">•</span>
                    <span>Press <kbd className="px-1 py-0.5 bg-white dark:bg-gray-700 border border-gray-300 rounded text-xs">Shift+Tab</kbd> to move backward</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="flex-shrink-0">•</span>
                    <span>Use arrow keys to navigate within dropdown menus and lists</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="flex-shrink-0">•</span>
                    <span>Press <kbd className="px-1 py-0.5 bg-white dark:bg-gray-700 border border-gray-300 rounded text-xs">Escape</kbd> to close modals and dropdowns</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="flex-shrink-0">•</span>
                    <span>All features are fully accessible via keyboard - no mouse required!</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 flex justify-end">
              <button
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                Got it!
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Hook for keyboard navigation utilities
 */
export function useKeyboardNavigation() {
  const [isKeyboardMode, setIsKeyboardMode] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        setIsKeyboardMode(true);
      }
    };

    const handleMouseDown = () => {
      setIsKeyboardMode(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handleMouseDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handleMouseDown);
    };
  }, []);

  return { isKeyboardMode };
}

/**
 * Component to make any element keyboard accessible
 */
interface KeyboardAccessibleProps {
  children: React.ReactNode;
  onClick?: () => void;
  onEnter?: () => void;
  role?: string;
  ariaLabel?: string;
  className?: string;
}

export function KeyboardAccessible({
  children,
  onClick,
  onEnter,
  role = 'button',
  ariaLabel,
  className = ''
}: KeyboardAccessibleProps) {
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (onEnter) {
        onEnter();
      } else if (onClick) {
        onClick();
      }
    }
  };

  return (
    <div
      role={role}
      tabIndex={0}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      aria-label={ariaLabel}
      className={`focus:outline-none focus:ring-2 focus:ring-blue-500 ${className}`}
    >
      {children}
    </div>
  );
}
