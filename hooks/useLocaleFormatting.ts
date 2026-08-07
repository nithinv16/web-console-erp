/**
 * useLocaleFormatting Hook
 * 
 * React hook that provides locale-aware formatting functions
 * Automatically uses the current locale from the application context
 */

'use client';

import { useLocale } from 'next-intl';
import { Locale } from '@/i18n';
import {
  formatNumberByLocale,
  formatInteger,
  formatDecimal,
  formatCompactNumber,
  formatCurrencyByLocale,
  formatCurrencyWithCode,
  formatCurrencyWithName,
  formatDateByLocale,
  formatShortDate,
  formatMediumDate,
  formatLongDate,
  formatFullDate,
  formatTimeByLocale,
  formatDateTimeByLocale,
  formatRelativeTimeByLocale,
  formatDateRangeByLocale,
  formatPercentageByLocale,
  formatAddressByLocale,
  validatePostalCode,
  formatPostalCode,
  formatPhoneNumberByLocale,
  formatListByLocale,
  formatUnitByLocale,
  getDecimalSeparator,
  getThousandsSeparator,
  parseLocalizedNumber,
  getDateFormatPattern,
  uses24HourFormat,
  getFirstDayOfWeek,
  getLocaleCurrency,
  Address,
} from '@/lib/utils/locale-formatting';

/**
 * Hook that provides locale-aware formatting functions
 */
export function useLocaleFormatting() {
  const locale = useLocale() as Locale;

  return {
    // Current locale
    locale,

    // Number formatting
    formatNumber: (
      value: number,
      options?: {
        minimumFractionDigits?: number;
        maximumFractionDigits?: number;
        useGrouping?: boolean;
        notation?: 'standard' | 'scientific' | 'engineering' | 'compact';
        signDisplay?: 'auto' | 'never' | 'always' | 'exceptZero';
      }
    ) => formatNumberByLocale(value, locale, options),

    formatInteger: (value: number) => formatInteger(value, locale),

    formatDecimal: (value: number, decimals?: number) =>
      formatDecimal(value, locale, decimals),

    formatCompactNumber: (value: number) => formatCompactNumber(value, locale),

    // Currency formatting
    formatCurrency: (
      value: number,
      options?: {
        currency?: string;
        currencyDisplay?: 'symbol' | 'narrowSymbol' | 'code' | 'name';
        minimumFractionDigits?: number;
        maximumFractionDigits?: number;
      }
    ) => formatCurrencyByLocale(value, locale, options),

    formatCurrencyWithCode: (value: number, currency?: string) =>
      formatCurrencyWithCode(value, locale, currency),

    formatCurrencyWithName: (value: number, currency?: string) =>
      formatCurrencyWithName(value, locale, currency),

    getLocaleCurrency: () => getLocaleCurrency(locale),

    // Date and time formatting
    formatDate: (date: Date | string, options?: Intl.DateTimeFormatOptions) =>
      formatDateByLocale(date, locale, options),

    formatShortDate: (date: Date | string) => formatShortDate(date, locale),

    formatMediumDate: (date: Date | string) => formatMediumDate(date, locale),

    formatLongDate: (date: Date | string) => formatLongDate(date, locale),

    formatFullDate: (date: Date | string) => formatFullDate(date, locale),

    formatTime: (
      date: Date | string,
      options?: {
        showSeconds?: boolean;
        hour12?: boolean;
      }
    ) => formatTimeByLocale(date, locale, options),

    formatDateTime: (
      date: Date | string,
      options?: {
        dateStyle?: 'short' | 'medium' | 'long' | 'full';
        timeStyle?: 'short' | 'medium' | 'long' | 'full';
      }
    ) => formatDateTimeByLocale(date, locale, options),

    formatRelativeTime: (date: Date | string, baseDate?: Date) =>
      formatRelativeTimeByLocale(date, locale, baseDate),

    formatDateRange: (startDate: Date | string, endDate: Date | string) =>
      formatDateRangeByLocale(startDate, endDate, locale),

    // Percentage formatting
    formatPercentage: (
      value: number,
      options?: {
        minimumFractionDigits?: number;
        maximumFractionDigits?: number;
        signDisplay?: 'auto' | 'never' | 'always' | 'exceptZero';
      }
    ) => formatPercentageByLocale(value, locale, options),

    // Address formatting
    formatAddress: (
      address: Address,
      options?: {
        multiline?: boolean;
        includeCountry?: boolean;
      }
    ) => formatAddressByLocale(address, locale, options),

    validatePostalCode: (postalCode: string) =>
      validatePostalCode(postalCode, locale),

    formatPostalCode: (postalCode: string) => formatPostalCode(postalCode, locale),

    // Phone number formatting
    formatPhoneNumber: (phone: string) => formatPhoneNumberByLocale(phone, locale),

    // List formatting
    formatList: (
      items: string[],
      options?: {
        type?: 'conjunction' | 'disjunction' | 'unit';
        style?: 'long' | 'short' | 'narrow';
      }
    ) => formatListByLocale(items, locale, options),

    // Unit formatting
    formatUnit: (
      value: number,
      unit: string,
      options?: {
        unitDisplay?: 'long' | 'short' | 'narrow';
      }
    ) => formatUnitByLocale(value, unit, locale, options),

    // Utility functions
    getDecimalSeparator: () => getDecimalSeparator(locale),

    getThousandsSeparator: () => getThousandsSeparator(locale),

    parseNumber: (value: string) => parseLocalizedNumber(value, locale),

    getDateFormatPattern: () => getDateFormatPattern(locale),

    uses24HourFormat: () => uses24HourFormat(locale),

    getFirstDayOfWeek: () => getFirstDayOfWeek(locale),
  };
}

/**
 * Type for the return value of useLocaleFormatting
 */
export type LocaleFormatting = ReturnType<typeof useLocaleFormatting>;
