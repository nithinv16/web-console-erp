'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Locale, defaultLocale, localeNames, localeNamesEnglish, isValidLocale, getMessageFile } from '@/i18n.config';

// Type for translation messages
type Messages = Record<string, Record<string, string>>;

interface LanguageContextType {
    locale: Locale;
    setLocale: (locale: Locale) => void;
    messages: Messages;
    t: (key: string, values?: Record<string, string | number>) => string;
    isLoading: boolean;
    availableLocales: typeof localeNames;
    localeNamesEnglish: typeof localeNamesEnglish;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

// Storage key for persisting locale
const LOCALE_STORAGE_KEY = 'app_locale';

// Cache for loaded messages
const messageCache: Partial<Record<Locale, Messages>> = {};

interface LanguageProviderProps {
    children: ReactNode;
    initialLocale?: Locale;
}

export function LanguageProvider({ children, initialLocale }: LanguageProviderProps) {
    const [locale, setLocaleState] = useState<Locale>(initialLocale || defaultLocale);
    const [messages, setMessages] = useState<Messages>({});
    const [isLoading, setIsLoading] = useState(true);

    // Load messages for a locale
    const loadMessages = async (loc: Locale) => {
        // Check cache first
        if (messageCache[loc]) {
            setMessages(messageCache[loc]!);
            return;
        }

        try {
            const fileName = getMessageFile(loc);
            const response = await import(`@/messages/${fileName}.json`);
            const msgs = response.default as Messages;
            messageCache[loc] = msgs;
            setMessages(msgs);
        } catch (error) {
            console.error(`Failed to load messages for locale ${loc}:`, error);
            // Fallback to English
            if (loc !== 'en') {
                try {
                    const fallback = await import('@/messages/en.json');
                    setMessages(fallback.default as Messages);
                } catch (e) {
                    console.error('Failed to load fallback messages:', e);
                    setMessages({});
                }
            }
        }
    };

    // Initialize locale from storage or browser
    useEffect(() => {
        const initLocale = async () => {
            setIsLoading(true);

            let savedLocale: Locale = defaultLocale;

            // Try to get saved locale from localStorage
            if (typeof window !== 'undefined') {
                const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
                if (stored && isValidLocale(stored)) {
                    savedLocale = stored;
                }
            }

            setLocaleState(savedLocale);
            await loadMessages(savedLocale);
            setIsLoading(false);
        };

        initLocale();
    }, []);

    // Change locale
    const setLocale = async (newLocale: Locale) => {
        if (!isValidLocale(newLocale)) {
            console.warn(`Invalid locale: ${newLocale}`);
            return;
        }

        setIsLoading(true);
        setLocaleState(newLocale);

        // Save to localStorage
        if (typeof window !== 'undefined') {
            localStorage.setItem(LOCALE_STORAGE_KEY, newLocale);
        }

        await loadMessages(newLocale);
        setIsLoading(false);

        // Update document direction and lang
        if (typeof window !== 'undefined') {
            document.documentElement.lang = newLocale;
            document.documentElement.dir = 'ltr'; // All our locales are LTR
        }
    };

    // Translation function with interpolation support
    const t = (key: string, values?: Record<string, string | number>): string => {
        // Split key into namespace and key (e.g., "common.save" -> ["common", "save"])
        const parts = key.split('.');

        let result: any = messages;
        for (const part of parts) {
            if (result && typeof result === 'object' && part in result) {
                result = result[part];
            } else {
                // Key not found, return the key itself
                console.warn(`Translation key not found: ${key}`);
                return key;
            }
        }

        if (typeof result !== 'string') {
            console.warn(`Translation value is not a string for key: ${key}`);
            return key;
        }

        // Interpolate values if provided
        if (values) {
            return Object.entries(values).reduce((str, [k, v]) => {
                return str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
            }, result);
        }

        return result;
    };

    const value: LanguageContextType = {
        locale,
        setLocale,
        messages,
        t,
        isLoading,
        availableLocales: localeNames,
        localeNamesEnglish,
    };

    return (
        <LanguageContext.Provider value={value}>
            {children}
        </LanguageContext.Provider>
    );
}

// Hook to use the language context
export function useLanguage() {
    const context = useContext(LanguageContext);
    if (context === undefined) {
        throw new Error('useLanguage must be used within a LanguageProvider');
    }
    return context;
}

// Hook for just the translation function (commonly used)
export function useTranslation() {
    const { t, locale, isLoading } = useLanguage();
    return { t, locale, isLoading };
}
