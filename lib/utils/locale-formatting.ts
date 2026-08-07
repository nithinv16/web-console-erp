/**
 * Locale-Specific Formatting Utilities
 * 
 * Provides comprehensive locale-aware formatting for numbers, dates, currency, and addresses
 * Requirement 19.7: Format numbers and dates per locale
 */

import { Locale } from '@/i18n';

// ============================================================================
// NUMBER FORMATTING
// ============================================================================

/**
 * Format number according to locale with full customization
 */
export function formatNumberByLocale(
  value: number,
  locale: Locale,
  options?: {
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
    useGrouping?: boolean;
    notation?: 'standard' | 'scientific' | 'engineering' | 'compact';
    signDisplay?: 'auto' | 'never' | 'always' | 'exceptZero';
  }
): string {
  if (isNaN(value)) return '0';

  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: options?.minimumFractionDigits ?? 0,
    maximumFractionDigits: options?.maximumFractionDigits ?? 2,
    useGrouping: options?.useGrouping ?? true,
    notation: options?.notation,
    signDisplay: options?.signDisplay,
  }).format(value);
}

/**
 * Format integer with locale-specific grouping
 */
export function formatInteger(value: number, locale: Locale): string {
  return formatNumberByLocale(value, locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

/**
 * Format decimal with locale-specific separators
 */
export function formatDecimal(
  value: number,
  locale: Locale,
  decimals: number = 2
): string {
  return formatNumberByLocale(value, locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Format compact number (e.g., 1.2K, 3.4M)
 */
export function formatCompactNumber(value: number, locale: Locale): string {
  return formatNumberByLocale(value, locale, {
    notation: 'compact',
    maximumFractionDigits: 1,
  });
}

// ============================================================================
// CURRENCY FORMATTING
// ============================================================================

/**
 * Currency configuration by locale
 */
const LOCALE_CURRENCY_MAP: Record<Locale, string> = {
  en: 'USD',
  hi: 'INR',
  es: 'EUR',
  fr: 'EUR',
  ar: 'AED',
  zh: 'CNY',
};

/**
 * Get default currency for a locale
 */
export function getLocaleCurrency(locale: Locale): string {
  return LOCALE_CURRENCY_MAP[locale] || 'USD';
}

/**
 * Format currency according to locale
 */
export function formatCurrencyByLocale(
  value: number,
  locale: Locale,
  options?: {
    currency?: string;
    currencyDisplay?: 'symbol' | 'narrowSymbol' | 'code' | 'name';
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
  }
): string {
  if (isNaN(value)) return formatCurrencyByLocale(0, locale, options);

  const currency = options?.currency || getLocaleCurrency(locale);

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    currencyDisplay: options?.currencyDisplay ?? 'symbol',
    minimumFractionDigits: options?.minimumFractionDigits ?? 2,
    maximumFractionDigits: options?.maximumFractionDigits ?? 2,
  }).format(value);
}

/**
 * Format currency with code (e.g., "USD 1,234.56")
 */
export function formatCurrencyWithCode(
  value: number,
  locale: Locale,
  currency?: string
): string {
  return formatCurrencyByLocale(value, locale, {
    currency,
    currencyDisplay: 'code',
  });
}

/**
 * Format currency with name (e.g., "1,234.56 US dollars")
 */
export function formatCurrencyWithName(
  value: number,
  locale: Locale,
  currency?: string
): string {
  return formatCurrencyByLocale(value, locale, {
    currency,
    currencyDisplay: 'name',
  });
}

// ============================================================================
// DATE AND TIME FORMATTING
// ============================================================================

/**
 * Format date according to locale
 */
export function formatDateByLocale(
  date: Date | string,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions
): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  
  if (isNaN(dateObj.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat(locale, options).format(dateObj);
}

/**
 * Format date in short format (e.g., "12/31/2023" or "31/12/2023")
 */
export function formatShortDate(date: Date | string, locale: Locale): string {
  return formatDateByLocale(date, locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

/**
 * Format date in medium format (e.g., "Dec 31, 2023")
 */
export function formatMediumDate(date: Date | string, locale: Locale): string {
  return formatDateByLocale(date, locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Format date in long format (e.g., "December 31, 2023")
 */
export function formatLongDate(date: Date | string, locale: Locale): string {
  return formatDateByLocale(date, locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * Format date in full format (e.g., "Sunday, December 31, 2023")
 */
export function formatFullDate(date: Date | string, locale: Locale): string {
  return formatDateByLocale(date, locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * Format time according to locale (respects 12h/24h format)
 */
export function formatTimeByLocale(
  date: Date | string,
  locale: Locale,
  options?: {
    showSeconds?: boolean;
    hour12?: boolean;
  }
): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  
  if (isNaN(dateObj.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    second: options?.showSeconds ? '2-digit' : undefined,
    hour12: options?.hour12,
  }).format(dateObj);
}

/**
 * Format date and time together
 */
export function formatDateTimeByLocale(
  date: Date | string,
  locale: Locale,
  options?: {
    dateStyle?: 'short' | 'medium' | 'long' | 'full';
    timeStyle?: 'short' | 'medium' | 'long' | 'full';
  }
): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  
  if (isNaN(dateObj.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat(locale, {
    dateStyle: options?.dateStyle ?? 'medium',
    timeStyle: options?.timeStyle ?? 'short',
  }).format(dateObj);
}

/**
 * Format relative time (e.g., "2 hours ago", "in 3 days")
 */
export function formatRelativeTimeByLocale(
  date: Date | string,
  locale: Locale,
  baseDate: Date = new Date()
): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  const diffInSeconds = Math.floor((baseDate.getTime() - dateObj.getTime()) / 1000);

  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  const intervals = [
    { seconds: 31536000, unit: 'year' as Intl.RelativeTimeFormatUnit },
    { seconds: 2592000, unit: 'month' as Intl.RelativeTimeFormatUnit },
    { seconds: 86400, unit: 'day' as Intl.RelativeTimeFormatUnit },
    { seconds: 3600, unit: 'hour' as Intl.RelativeTimeFormatUnit },
    { seconds: 60, unit: 'minute' as Intl.RelativeTimeFormatUnit },
    { seconds: 1, unit: 'second' as Intl.RelativeTimeFormatUnit },
  ];

  for (const interval of intervals) {
    const count = Math.floor(Math.abs(diffInSeconds) / interval.seconds);
    if (count >= 1) {
      return rtf.format(diffInSeconds > 0 ? -count : count, interval.unit);
    }
  }

  return rtf.format(0, 'second');
}

/**
 * Format date range
 */
export function formatDateRangeByLocale(
  startDate: Date | string,
  endDate: Date | string,
  locale: Locale
): string {
  const start = typeof startDate === 'string' ? new Date(startDate) : startDate;
  const end = typeof endDate === 'string' ? new Date(endDate) : endDate;

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return '';
  }

  // Check if Intl.DateTimeFormat.formatRange is available
  const formatter = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  if ('formatRange' in formatter) {
    return (formatter as any).formatRange(start, end);
  }

  // Fallback for browsers that don't support formatRange
  return `${formatter.format(start)} - ${formatter.format(end)}`;
}

// ============================================================================
// PERCENTAGE FORMATTING
// ============================================================================

/**
 * Format percentage according to locale
 */
export function formatPercentageByLocale(
  value: number,
  locale: Locale,
  options?: {
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
    signDisplay?: 'auto' | 'never' | 'always' | 'exceptZero';
  }
): string {
  if (isNaN(value)) return formatPercentageByLocale(0, locale, options);

  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: options?.minimumFractionDigits ?? 0,
    maximumFractionDigits: options?.maximumFractionDigits ?? 2,
    signDisplay: options?.signDisplay,
  }).format(value / 100);
}

// ============================================================================
// ADDRESS FORMATTING
// ============================================================================

/**
 * Address format configuration by locale
 */
interface AddressFormat {
  order: string[];
  separator: string;
  postalCodeFormat?: RegExp;
}

const ADDRESS_FORMATS: Record<Locale, AddressFormat> = {
  // US/English format
  en: {
    order: ['street', 'city', 'state', 'postal_code', 'country'],
    separator: ', ',
    postalCodeFormat: /^\d{5}(-\d{4})?$/,
  },
  // Indian format
  hi: {
    order: ['street', 'city', 'state', 'postal_code', 'country'],
    separator: ', ',
    postalCodeFormat: /^\d{6}$/,
  },
  // Spanish format
  es: {
    order: ['street', 'postal_code', 'city', 'state', 'country'],
    separator: ', ',
    postalCodeFormat: /^\d{5}$/,
  },
  // French format
  fr: {
    order: ['street', 'postal_code', 'city', 'country'],
    separator: ', ',
    postalCodeFormat: /^\d{5}$/,
  },
  // Arabic format (UAE)
  ar: {
    order: ['street', 'city', 'state', 'country'],
    separator: '، ', // Arabic comma
    postalCodeFormat: /^\d{5}$/,
  },
  // Chinese format
  zh: {
    order: ['country', 'state', 'city', 'street', 'postal_code'],
    separator: '，', // Chinese comma
    postalCodeFormat: /^\d{6}$/,
  },
};

/**
 * Address interface
 */
export interface Address {
  street?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  country?: string;
}

/**
 * Format address according to locale conventions
 */
export function formatAddressByLocale(
  address: Address,
  locale: Locale,
  options?: {
    multiline?: boolean;
    includeCountry?: boolean;
  }
): string {
  const format = ADDRESS_FORMATS[locale] || ADDRESS_FORMATS.en;
  const parts: string[] = [];

  for (const field of format.order) {
    const value = address[field as keyof Address];
    if (value) {
      // Skip country if not requested
      if (field === 'country' && options?.includeCountry === false) {
        continue;
      }
      parts.push(value);
    }
  }

  if (parts.length === 0) return '';

  if (options?.multiline) {
    return parts.join('\n');
  }

  return parts.join(format.separator);
}

/**
 * Validate postal code format for locale
 */
export function validatePostalCode(postalCode: string, locale: Locale): boolean {
  const format = ADDRESS_FORMATS[locale] || ADDRESS_FORMATS.en;
  
  if (!format.postalCodeFormat) {
    return true; // No validation rule defined
  }

  return format.postalCodeFormat.test(postalCode);
}

/**
 * Format postal code with locale-specific formatting
 */
export function formatPostalCode(postalCode: string, locale: Locale): string {
  // Remove all non-alphanumeric characters
  const cleaned = postalCode.replace(/[^A-Z0-9]/gi, '');

  switch (locale) {
    case 'en':
      // US format: 12345 or 12345-6789
      if (cleaned.length === 9) {
        return `${cleaned.slice(0, 5)}-${cleaned.slice(5)}`;
      }
      return cleaned;

    case 'hi':
      // Indian format: 123456
      return cleaned.slice(0, 6);

    case 'es':
    case 'fr':
      // European format: 12345
      return cleaned.slice(0, 5);

    case 'zh':
      // Chinese format: 123456
      return cleaned.slice(0, 6);

    default:
      return cleaned;
  }
}

// ============================================================================
// PHONE NUMBER FORMATTING
// ============================================================================

/**
 * Phone number format configuration by locale
 */
const PHONE_FORMATS: Record<Locale, { countryCode: string; format: (digits: string) => string }> = {
  en: {
    countryCode: '+1',
    format: (digits) => {
      if (digits.length === 10) {
        return `+1 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
      }
      return digits;
    },
  },
  hi: {
    countryCode: '+91',
    format: (digits) => {
      if (digits.length === 10) {
        return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
      }
      return digits;
    },
  },
  es: {
    countryCode: '+34',
    format: (digits) => {
      if (digits.length === 9) {
        return `+34 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
      }
      return digits;
    },
  },
  fr: {
    countryCode: '+33',
    format: (digits) => {
      if (digits.length === 9) {
        return `+33 ${digits.slice(0, 1)} ${digits.slice(1, 3)} ${digits.slice(3, 5)} ${digits.slice(5, 7)} ${digits.slice(7)}`;
      }
      return digits;
    },
  },
  ar: {
    countryCode: '+971',
    format: (digits) => {
      if (digits.length === 9) {
        return `+971 ${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
      }
      return digits;
    },
  },
  zh: {
    countryCode: '+86',
    format: (digits) => {
      if (digits.length === 11) {
        return `+86 ${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7)}`;
      }
      return digits;
    },
  },
};

/**
 * Format phone number according to locale
 */
export function formatPhoneNumberByLocale(phone: string, locale: Locale): string {
  const format = PHONE_FORMATS[locale] || PHONE_FORMATS.en;
  const digits = phone.replace(/\D/g, '');

  // Remove country code if present
  let localDigits = digits;
  const countryCodeDigits = format.countryCode.replace(/\D/g, '');
  if (digits.startsWith(countryCodeDigits)) {
    localDigits = digits.slice(countryCodeDigits.length);
  }

  return format.format(localDigits);
}

// ============================================================================
// LIST FORMATTING
// ============================================================================

/**
 * Format list according to locale (e.g., "A, B, and C")
 */
export function formatListByLocale(
  items: string[],
  locale: Locale,
  options?: {
    type?: 'conjunction' | 'disjunction' | 'unit';
    style?: 'long' | 'short' | 'narrow';
  }
): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];

  // Check if Intl.ListFormat is available
  if (typeof Intl !== 'undefined' && 'ListFormat' in Intl) {
    const listFormat = new (Intl as any).ListFormat(locale, {
      type: options?.type ?? 'conjunction',
      style: options?.style ?? 'long',
    });
    return listFormat.format(items);
  }

  // Fallback for browsers that don't support Intl.ListFormat
  const type = options?.type ?? 'conjunction';
  const connector = type === 'conjunction' ? ' and ' : ' or ';

  if (items.length === 2) {
    return items.join(connector);
  }

  const lastItem = items[items.length - 1];
  const otherItems = items.slice(0, -1);
  return otherItems.join(', ') + ',' + connector + lastItem;
}

// ============================================================================
// UNIT FORMATTING
// ============================================================================

/**
 * Format unit according to locale
 */
export function formatUnitByLocale(
  value: number,
  unit: string,
  locale: Locale,
  options?: {
    unitDisplay?: 'long' | 'short' | 'narrow';
  }
): string {
  // Map common units to Intl.NumberFormat units
  const unitMap: Record<string, string> = {
    kg: 'kilogram',
    g: 'gram',
    l: 'liter',
    ml: 'milliliter',
    m: 'meter',
    cm: 'centimeter',
    km: 'kilometer',
    pcs: 'piece',
    box: 'box',
    dozen: 'dozen',
  };

  const intlUnit = unitMap[unit.toLowerCase()] || unit;

  try {
    return new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: intlUnit,
      unitDisplay: options?.unitDisplay ?? 'short',
    } as any).format(value);
  } catch {
    // Fallback if unit is not supported
    return `${formatNumberByLocale(value, locale)} ${unit}`;
  }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Get locale-specific decimal separator
 */
export function getDecimalSeparator(locale: Locale): string {
  const formatted = new Intl.NumberFormat(locale).format(1.1);
  return formatted.charAt(1);
}

/**
 * Get locale-specific thousands separator
 */
export function getThousandsSeparator(locale: Locale): string {
  const formatted = new Intl.NumberFormat(locale).format(1000);
  return formatted.charAt(1);
}

/**
 * Parse localized number string to number
 */
export function parseLocalizedNumber(value: string, locale: Locale): number | null {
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
 * Get date format pattern for locale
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
 * Check if locale uses 24-hour time format
 */
export function uses24HourFormat(locale: Locale): boolean {
  const formatter = new Intl.DateTimeFormat(locale, { hour: 'numeric' });
  const parts = formatter.formatToParts(new Date(2023, 0, 1, 13));
  const hourPart = parts.find((part) => part.type === 'hour');
  return hourPart ? hourPart.value === '13' : true;
}

/**
 * Get first day of week for locale (0 = Sunday, 1 = Monday)
 */
export function getFirstDayOfWeek(locale: Locale): number {
  // Most locales start with Monday (1), but some like US start with Sunday (0)
  const sundayLocales: string[] = ['en'];
  return sundayLocales.includes(locale) ? 0 : 1;
}
