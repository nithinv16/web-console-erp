// @ts-nocheck
'use client';

/**
 * Accessibility Settings Page
 * 
 * Centralized page for managing all accessibility features.
 * Allows users to customize text size, contrast, voice output, keyboard navigation, etc.
 * 
 * Requirements: 29.1, 29.2, 29.3, 29.4, 29.5, 29.6, 29.7
 */

import { useState, useEffect } from 'react';
import { accessibilityManager } from '@/lib/services/ai/accessibility';
import TextSizeControl from '@/components/ai/TextSizeControl';
import HighContrastToggle from '@/components/ai/HighContrastToggle';
import OneHandedModeToggle from '@/components/ai/OneHandedModeToggle';
import VoiceOutputControl from '@/components/ai/VoiceOutputControl';
import KeyboardNavigationGuide from '@/components/ai/KeyboardNavigationGuide';
import ScreenReaderSupport from '@/components/ai/ScreenReaderSupport';

export default function AccessibilitySettingsPage() {
  const [userId, setUserId] = useState('demo-user'); // Replace with actual user ID
  const [accessibilityStatus, setAccessibilityStatus] = useState<{
    wcagLevel: 'A' | 'AA' | 'AAA';
    issues: string[];
    recommendations: string[];
  } | null>(null);

  useEffect(() => {
    // Get accessibility status
    const status = accessibilityManager.getAccessibilityStatus();
    setAccessibilityStatus(status);
  }, []);

  return (
    <ScreenReaderSupport userId={userId}>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        {/* Header */}
        <header className="bg-white dark:bg-gray-800 shadow">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex items-center gap-3">
              <svg 
                className="w-8 h-8 text-blue-600" 
                fill="none" 
                stroke="currentColor" 
                viewBox="0 0 24 24"
              >
                <path 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  strokeWidth={2} 
                  d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" 
                />
              </svg>
              <div>
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                  Accessibility Settings
                </h1>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                  Customize the interface to match your needs
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* WCAG Compliance Status */}
          {accessibilityStatus && (
            <div className="mb-8 p-6 bg-white dark:bg-gray-800 rounded-lg shadow">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                  Accessibility Compliance
                </h2>
                <span className={`
                  px-3 py-1 rounded-full text-sm font-medium
                  ${accessibilityStatus.wcagLevel === 'AAA' ? 'bg-green-100 text-green-800' : ''}
                  ${accessibilityStatus.wcagLevel === 'AA' ? 'bg-yellow-100 text-yellow-800' : ''}
                  ${accessibilityStatus.wcagLevel === 'A' ? 'bg-orange-100 text-orange-800' : ''}
                `}>
                  WCAG {accessibilityStatus.wcagLevel}
                </span>
              </div>
              
              {accessibilityStatus.issues.length > 0 && (
                <div className="mb-4">
                  <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Issues Found:
                  </h3>
                  <ul className="list-disc list-inside space-y-1 text-sm text-gray-600 dark:text-gray-400">
                    {accessibilityStatus.issues.map((issue, index) => (
                      <li key={index}>{issue}</li>
                    ))}
                  </ul>
                </div>
              )}
              
              {accessibilityStatus.recommendations.length > 0 && (
                <div>
                  <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Recommendations:
                  </h3>
                  <ul className="list-disc list-inside space-y-1 text-sm text-gray-600 dark:text-gray-400">
                    {accessibilityStatus.recommendations.map((rec, index) => (
                      <li key={index}>{rec}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Settings sections */}
          <div className="space-y-6">
            {/* Visual Settings */}
            <section className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                Visual Settings
              </h2>
              
              <div className="space-y-6">
                <TextSizeControl userId={userId} />
                <div className="border-t border-gray-200 dark:border-gray-700 pt-6">
                  <HighContrastToggle userId={userId} />
                </div>
              </div>
            </section>

            {/* Audio Settings */}
            <section className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                </svg>
                Audio & Voice Settings
              </h2>
              
              <VoiceOutputControl userId={userId} />
            </section>

            {/* Mobile Settings */}
            <section className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                Mobile Settings
              </h2>
              
              <OneHandedModeToggle userId={userId} />
            </section>

            {/* Keyboard Navigation */}
            <section className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                </svg>
                Keyboard Navigation
              </h2>
              
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                All features are fully accessible via keyboard. Press <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded text-xs">?</kbd> to view keyboard shortcuts.
              </p>
              
              <button
                onClick={() => {
                  const event = new CustomEvent('showKeyboardShortcuts');
                  window.dispatchEvent(event);
                }}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                View Keyboard Shortcuts
              </button>
            </section>

            {/* Additional Resources */}
            <section className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
                Additional Resources
              </h2>
              
              <div className="grid md:grid-cols-2 gap-4">
                <a
                  href="https://www.w3.org/WAI/WCAG21/quickref/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                  <h3 className="font-medium text-gray-900 dark:text-white mb-1">
                    WCAG Guidelines
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Learn about web accessibility standards
                  </p>
                </a>
                
                <a
                  href="https://www.nvaccess.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                  <h3 className="font-medium text-gray-900 dark:text-white mb-1">
                    NVDA Screen Reader
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Free screen reader for Windows
                  </p>
                </a>
              </div>
            </section>
          </div>
        </main>

        {/* Keyboard navigation guide */}
        <KeyboardNavigationGuide userId={userId} />
      </div>
    </ScreenReaderSupport>
  );
}
