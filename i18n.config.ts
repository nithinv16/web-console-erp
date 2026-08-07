// Internationalization (i18n) Configuration
// Supports English and major Indian languages

export const locales = ['en', 'hi', 'ml', 'ta', 'kn', 'te'] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

// Map locale codes to their full file names (some use regional codes)
export const localeFileMap: Record<Locale, string> = {
    en: 'en',
    hi: 'hi',                // Hindi
    ml: 'ml',                // Malayalam
    ta: 'ta-IN',             // Tamil
    kn: 'kn',                // Kannada
    te: 'te-IN',             // Telugu
};

export const localeNames: Record<Locale, string> = {
    en: 'English',
    hi: 'हिन्दी',           // Hindi
    ml: 'മലയാളം',           // Malayalam
    ta: 'தமிழ்',            // Tamil
    kn: 'ಕನ್ನಡ',            // Kannada
    te: 'తెలుగు',           // Telugu
};

export const localeNamesEnglish: Record<Locale, string> = {
    en: 'English',
    hi: 'Hindi',
    ml: 'Malayalam',
    ta: 'Tamil',
    kn: 'Kannada',
    te: 'Telugu',
};

export const localeFlags: Record<Locale, string> = {
    en: '🇬🇧',
    hi: '🇮🇳',
    ml: '🇮🇳',
    ta: '🇮🇳',
    kn: '🇮🇳',
    te: '🇮🇳',
};

// Direction for each locale (all Indian languages are LTR)
export const localeDirections: Record<Locale, 'ltr' | 'rtl'> = {
    en: 'ltr',
    hi: 'ltr',
    ml: 'ltr',
    ta: 'ltr',
    kn: 'ltr',
    te: 'ltr',
};

// Font family recommendations for each locale
export const localeFonts: Record<Locale, string> = {
    en: 'Inter, sans-serif',
    hi: 'Noto Sans Devanagari, Inter, sans-serif',
    ml: 'Noto Sans Malayalam, Inter, sans-serif',
    ta: 'Noto Sans Tamil, Inter, sans-serif',
    kn: 'Noto Sans Kannada, Inter, sans-serif',
    te: 'Noto Sans Telugu, Inter, sans-serif',
};

// Helper function to get message file name for a locale
export function getMessageFile(locale: Locale): string {
    return localeFileMap[locale];
}

// Check if a string is a valid locale
export function isValidLocale(locale: string): locale is Locale {
    return locales.includes(locale as Locale);
}

// Get locale from browser or default
export function getBrowserLocale(): Locale {
    if (typeof window === 'undefined') return defaultLocale;

    const browserLang = navigator.language.split('-')[0];
    return isValidLocale(browserLang) ? browserLang : defaultLocale;
}
