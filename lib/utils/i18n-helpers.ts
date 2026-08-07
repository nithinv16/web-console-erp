/**
 * i18n Helper Utilities
 * 
 * Utility functions to help with internationalization throughout the application
 */

import { Locale, locales, localeLabels, isRTL } from '@/i18n';

/**
 * Get the display name for a locale
 */
export function getLocaleDisplayName(locale: Locale): string {
  return localeLabels[locale];
}

/**
 * Check if a locale is valid
 */
export function isValidLocale(locale: string): locale is Locale {
  return locales.includes(locale as Locale);
}

/**
 * Get the direction for a locale
 */
export function getLocaleDirection(locale: Locale): 'ltr' | 'rtl' {
  return isRTL(locale) ? 'rtl' : 'ltr';
}

/**
 * Format a number according to locale
 */
export function formatNumber(
  value: number,
  locale: Locale,
  options?: Intl.NumberFormatOptions
): string {
  return new Intl.NumberFormat(locale, options).format(value);
}

/**
 * Format currency according to locale
 */
export function formatCurrency(
  value: number,
  locale: Locale,
  currency: string = 'USD'
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).format(value);
}

/**
 * Format date according to locale
 */
export function formatDate(
  date: Date | string,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions
): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat(locale, options).format(dateObj);
}

/**
 * Format date and time according to locale
 */
export function formatDateTime(
  date: Date | string,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions
): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    ...options,
  }).format(dateObj);
}

/**
 * Get relative time string (e.g., "2 hours ago")
 */
export function getRelativeTime(
  date: Date | string,
  locale: Locale,
  baseDate: Date = new Date()
): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  const diffInSeconds = Math.floor((baseDate.getTime() - dateObj.getTime()) / 1000);

  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  if (Math.abs(diffInSeconds) < 60) {
    return rtf.format(-diffInSeconds, 'second');
  }

  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (Math.abs(diffInMinutes) < 60) {
    return rtf.format(-diffInMinutes, 'minute');
  }

  const diffInHours = Math.floor(diffInMinutes / 60);
  if (Math.abs(diffInHours) < 24) {
    return rtf.format(-diffInHours, 'hour');
  }

  const diffInDays = Math.floor(diffInHours / 24);
  if (Math.abs(diffInDays) < 30) {
    return rtf.format(-diffInDays, 'day');
  }

  const diffInMonths = Math.floor(diffInDays / 30);
  if (Math.abs(diffInMonths) < 12) {
    return rtf.format(-diffInMonths, 'month');
  }

  const diffInYears = Math.floor(diffInMonths / 12);
  return rtf.format(-diffInYears, 'year');
}

/**
 * Get list format according to locale (e.g., "A, B, and C")
 */
export function formatList(
  items: string[],
  locale: Locale,
  type: 'conjunction' | 'disjunction' = 'conjunction'
): string {
  // Check if Intl.ListFormat is available
  if (typeof Intl !== 'undefined' && 'ListFormat' in Intl) {
    const listFormat = new (Intl as any).ListFormat(locale, { type });
    return listFormat.format(items);
  }
  
  // Fallback for browsers that don't support Intl.ListFormat
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) {
    const connector = type === 'conjunction' ? ' and ' : ' or ';
    return items.join(connector);
  }
  
  const connector = type === 'conjunction' ? ', and ' : ', or ';
  const lastItem = items[items.length - 1];
  const otherItems = items.slice(0, -1);
  return otherItems.join(', ') + connector + lastItem;
}

/**
 * Compare strings according to locale (for sorting)
 */
export function compareStrings(
  a: string,
  b: string,
  locale: Locale
): number {
  return new Intl.Collator(locale).compare(a, b);
}

/**
 * Get plural form for a number according to locale
 */
export function getPluralForm(
  count: number,
  locale: Locale
): Intl.LDMLPluralRule {
  const pluralRules = new Intl.PluralRules(locale);
  return pluralRules.select(count);
}

/**
 * Format percentage according to locale
 */
export function formatPercentage(
  value: number,
  locale: Locale,
  decimals: number = 2
): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/**
 * Format file size according to locale
 */
export function formatFileSize(
  bytes: number,
  locale: Locale,
  decimals: number = 2
): string {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(decimals))} ${sizes[i]}`;
}

/**
 * Get locale-specific decimal separator
 */
export function getDecimalSeparator(locale: Locale): string {
  const numberWithDecimal = 1.1;
  const formatted = new Intl.NumberFormat(locale).format(numberWithDecimal);
  return formatted.charAt(1);
}

/**
 * Get locale-specific thousands separator
 */
export function getThousandsSeparator(locale: Locale): string {
  const numberWithThousands = 1000;
  const formatted = new Intl.NumberFormat(locale).format(numberWithThousands);
  return formatted.charAt(1);
}

/**
 * Parse localized number string to number
 */
export function parseLocalizedNumber(
  value: string,
  locale: Locale
): number | null {
  const decimalSeparator = getDecimalSeparator(locale);
  const thousandsSeparator = getThousandsSeparator(locale);

  // Remove thousands separators and replace decimal separator with dot
  const normalized = value
    .replace(new RegExp(`\\${thousandsSeparator}`, 'g'), '')
    .replace(decimalSeparator, '.');

  const parsed = parseFloat(normalized);
  return isNaN(parsed) ? null : parsed;
}

/**
 * Get locale-specific date format pattern
 */
export function getDateFormatPattern(locale: Locale): string {
  const formatter = new Intl.DateTimeFormat(locale);
  const parts = formatter.formatToParts(new Date(2023, 11, 31));
  
  return parts
    .map((part) => {
      switch (part.type) {
        case 'day':
          return 'DD';
        case 'month':
          return 'MM';
        case 'year':
          return 'YYYY';
        case 'literal':
          return part.value;
        default:
          return '';
      }
    })
    .join('');
}

/**
 * Get first day of week for locale (0 = Sunday, 1 = Monday, etc.)
 */
export function getFirstDayOfWeek(locale: Locale): number {
  // Most locales start with Monday (1), but some like US start with Sunday (0)
  const sundayLocales = ['en-US', 'en-CA', 'ja-JP'];
  return sundayLocales.includes(locale) ? 0 : 1;
}

/**
 * Get locale-specific time format (12h or 24h)
 */
export function uses24HourFormat(locale: Locale): boolean {
  const formatter = new Intl.DateTimeFormat(locale, { hour: 'numeric' });
  const parts = formatter.formatToParts(new Date(2023, 0, 1, 13));
  const hourPart = parts.find((part) => part.type === 'hour');
  return hourPart ? hourPart.value === '13' : true;
}
