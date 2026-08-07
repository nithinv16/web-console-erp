'use client';

/**
 * Language Selector Component for AI Integration
 * Supports all 22 Indian languages with RTL support
 * Requirements: 3.1, 13.1
 */

import React, { useState, useEffect, useRef } from 'react';
import { languageManager, INDIAN_LANGUAGES, type LanguageConfig } from '@/lib/services/ai/language-manager';

export interface LanguageSelectorProps {
  userId?: string;
  onLanguageChange?: (languageCode: string) => void;
  showNativeNames?: boolean;
  variant?: 'dropdown' | 'modal' | 'inline';
  className?: string;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  userId,
  onLanguageChange,
  showNativeNames = true,
  variant = 'dropdown',
  className = ''
}) => {
  const [currentLanguage, setCurrentLanguage] = useState<string>('en');
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load user's preferred language on mount
  useEffect(() => {
    const loadUserLanguage = async () => {
      if (userId) {
        const userLang = await languageManager.loadUserPreference(userId);
        if (userLang) {
          setCurrentLanguage(userLang);
        } else {
          setCurrentLanguage(languageManager.getCurrentLanguage());
        }
      } else {
        setCurrentLanguage(languageManager.getCurrentLanguage());
      }
    };

    loadUserLanguage();
  }, [userId]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleLanguageChange = async (languageCode: string) => {
    setIsLoading(true);
    try {
      await languageManager.switchLanguage(languageCode, userId);
      setCurrentLanguage(languageCode);
      setIsOpen(false);
      setSearchQuery('');
      
      if (onLanguageChange) {
        onLanguageChange(languageCode);
      }

      // Reload page to apply language changes
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    } catch (error) {
      console.error('Error switching language:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const getCurrentLanguageConfig = (): LanguageConfig | undefined => {
    return INDIAN_LANGUAGES.find(lang => lang.code === currentLanguage);
  };

  const getFilteredLanguages = (): LanguageConfig[] => {
    if (!searchQuery) return INDIAN_LANGUAGES;

    const query = searchQuery.toLowerCase();
    return INDIAN_LANGUAGES.filter(lang => 
      lang.name.toLowerCase().includes(query) ||
      lang.nativeName.toLowerCase().includes(query) ||
      lang.code.toLowerCase().includes(query)
    );
  };

  const renderLanguageOption = (lang: LanguageConfig) => {
    const isSelected = lang.code === currentLanguage;
    const isRTL = lang.direction === 'rtl';

    return (
      <button
        key={lang.code}
        onClick={() => handleLanguageChange(lang.code)}
        className={`
          w-full px-4 py-3 text-left hover:bg-gray-100 dark:hover:bg-gray-700
          flex items-center justify-between transition-colors
          ${isSelected ? 'bg-blue-50 dark:bg-blue-900/20' : ''}
          ${isRTL ? 'flex-row-reverse' : ''}
        `}
        dir={isRTL ? 'rtl' : 'ltr'}
      >
        <div className="flex items-center gap-3">
          <span className="text-lg font-medium" dir={isRTL ? 'rtl' : 'ltr'}>
            {lang.name}
          </span>
          {showNativeNames && lang.name !== lang.nativeName && (
            <span className="text-sm text-gray-500 dark:text-gray-400">
              ({lang.nativeName})
            </span>
          )}
          {lang.voiceSupported && (
            <span className="text-xs bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 px-2 py-1 rounded">
              🎤 Voice
            </span>
          )}
        </div>
        {isSelected && (
          <svg className="w-5 h-5 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
          </svg>
        )}
      </button>
    );
  };

  if (variant === 'inline') {
    return (
      <div className={`grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 ${className}`}>
        {INDIAN_LANGUAGES.map(lang => (
          <button
            key={lang.code}
            onClick={() => handleLanguageChange(lang.code)}
            disabled={isLoading}
            className={`
              px-4 py-3 rounded-lg border-2 transition-all
              ${lang.code === currentLanguage 
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' 
                : 'border-gray-200 dark:border-gray-700 hover:border-blue-400 dark:hover:border-blue-600'
              }
              ${isLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              ${lang.direction === 'rtl' ? 'text-right' : 'text-left'}
            `}
            dir={lang.direction}
          >
            <div className="font-medium">{lang.name}</div>
            {showNativeNames && lang.name !== lang.nativeName && (
              <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                {lang.nativeName}
              </div>
            )}
          </button>
        ))}
      </div>
    );
  }

  if (variant === 'modal') {
    return (
      <>
        <button
          onClick={() => setIsOpen(true)}
          className={`
            flex items-center gap-2 px-4 py-2 rounded-lg
            bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600
            hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors
            ${className}
          `}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
          </svg>
          <span className="font-medium">
            {getCurrentLanguageConfig()?.name || 'Select Language'}
          </span>
        </button>

        {isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-2xl w-full max-h-[80vh] flex flex-col">
              {/* Header */}
              <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
                <h2 className="text-xl font-semibold">Select Language / भाषा चुनें</h2>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Search */}
              <div className="p-4 border-b border-gray-200 dark:border-gray-700">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search languages..."
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg
                    bg-white dark:bg-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {/* Language List */}
              <div className="flex-1 overflow-y-auto">
                {getFilteredLanguages().map(renderLanguageOption)}
              </div>

              {/* Footer */}
              <div className="p-4 border-t border-gray-200 dark:border-gray-700 text-sm text-gray-500 dark:text-gray-400">
                <p>🎤 Voice-enabled languages support voice commands and text-to-speech</p>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // Default: dropdown variant
  return (
    <div ref={dropdownRef} className={`relative ${className}`}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        disabled={isLoading}
        className={`
          flex items-center gap-2 px-4 py-2 rounded-lg
          bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600
          hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors
          ${isLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        `}
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
        </svg>
        <span className="font-medium">
          {getCurrentLanguageConfig()?.name || 'Select Language'}
        </span>
        <svg 
          className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} 
          fill="none" 
          stroke="currentColor" 
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute top-full mt-2 w-80 bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 z-50 max-h-96 overflow-hidden flex flex-col">
          {/* Search */}
          <div className="p-3 border-b border-gray-200 dark:border-gray-700">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search..."
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded
                bg-white dark:bg-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {/* Language List */}
          <div className="flex-1 overflow-y-auto">
            {getFilteredLanguages().map(renderLanguageOption)}
          </div>
        </div>
      )}
    </div>
  );
};

export default LanguageSelector;
