'use client';

import { useTranslations as useNextIntlTranslations } from 'next-intl';

/**
 * Custom hook for translations with type safety
 * 
 * Usage:
 * const t = useTranslations('common');
 * t('save') // Returns translated string
 * 
 * @param namespace - The translation namespace (e.g., 'common', 'navigation', 'inventory')
 */
export function useTranslations(namespace: string) {
  return useNextIntlTranslations(namespace);
}

/**
 * Hook for getting the current locale
 */
export { useLocale } from 'next-intl';

/**
 * Hook for formatting dates according to locale
 */
export { useFormatter } from 'next-intl';
