/**
 * Indian Locale Formatter
 * Handles number, date, and currency formatting for Indian locales
 * Requirements: 3.3, 13.3
 */

export type IndianNumberFormat = 'lakhs-crores' | 'western';
export type IndianDateFormat = 'DD/MM/YYYY' | 'DD-MM-YYYY' | 'YYYY-MM-DD';

export interface IndianLocaleConfig {
  numberFormat: IndianNumberFormat;
  dateFormat: IndianDateFormat;
  currencySymbol: string;
  decimalSeparator: string;
  thousandsSeparator: string;
  dateSeparator: string;
}

/**
 * Default Indian locale configuration
 */
export const DEFAULT_INDIAN_LOCALE: IndianLocaleConfig = {
  numberFormat: 'lakhs-crores',
  dateFormat: 'DD/MM/YYYY',
  currencySymbol: '₹',
  decimalSeparator: '.',
  thousandsSeparator: ',',
  dateSeparator: '/'
};

/**
 * Indian Locale Formatter Class
 */
export class IndianLocaleFormatter {
  private config: IndianLocaleConfig;

  constructor(config: Partial<IndianLocaleConfig> = {}) {
    this.config = { ...DEFAULT_INDIAN_LOCALE, ...config };
  }

  /**
   * Format number in Indian style (lakhs, crores)
   * Examples:
   * - 1000 -> 1,000
   * - 100000 -> 1,00,000 (1 lakh)
   * - 10000000 -> 1,00,00,000 (1 crore)
   * 
   * @param value - Number to format
   * @param decimals - Number of decimal places (default: 2)
   */
  formatNumber(value: number, decimals: number = 2): string {
    if (isNaN(value) || value === null || value === undefined) {
      return '0';
    }

    if (this.config.numberFormat === 'western') {
      return this.formatWesternNumber(value, decimals);
    }

    return this.formatIndianNumber(value, decimals);
  }

  /**
   * Format number in Indian lakhs-crores system
   * @param value - Number to format
   * @param decimals - Number of decimal places
   */
  private formatIndianNumber(value: number, decimals: number): string {
    // Handle negative numbers
    const isNegative = value < 0;
    const absValue = Math.abs(value);

    // Split into integer and decimal parts
    const fixed = absValue.toFixed(decimals);
    const parts = fixed.split('.');
    let integerPart = parts[0];
    const decimalPart = parts[1];

    // Indian grouping: last 3 digits, then groups of 2
    if (integerPart.length > 3) {
      const lastThree = integerPart.slice(-3);
      const remaining = integerPart.slice(0, -3);
      
      // Add commas every 2 digits from right to left
      const formatted = remaining.replace(/\B(?=(\d{2})+(?!\d))/g, this.config.thousandsSeparator);
      integerPart = formatted + this.config.thousandsSeparator + lastThree;
    }

    // Combine integer and decimal parts
    let result = integerPart;
    if (decimals > 0 && decimalPart) {
      result += this.config.decimalSeparator + decimalPart;
    }

    return isNegative ? '-' + result : result;
  }

  /**
   * Format number in Western style (thousands)
   * @param value - Number to format
   * @param decimals - Number of decimal places
   */
  private formatWesternNumber(value: number, decimals: number): string {
    return value.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  /**
   * Format currency in Indian Rupees
   * Examples:
   * - 1000 -> ₹1,000
   * - 100000 -> ₹1,00,000
   * - 10000000 -> ₹1,00,00,000
   * 
   * @param value - Amount to format
   * @param decimals - Number of decimal places (default: 2)
   * @param showSymbol - Whether to show currency symbol (default: true)
   */
  formatCurrency(value: number, decimals: number = 2, showSymbol: boolean = true): string {
    const formattedNumber = this.formatNumber(value, decimals);
    return showSymbol ? `${this.config.currencySymbol}${formattedNumber}` : formattedNumber;
  }

  /**
   * Format date in Indian format (DD/MM/YYYY)
   * @param date - Date to format
   * @param format - Optional format override
   */
  formatDate(date: Date | string | number, format?: IndianDateFormat): string {
    const dateObj = this.parseDateInternal(date);
    if (!dateObj || isNaN(dateObj.getTime())) {
      return '';
    }

    const formatToUse = format || this.config.dateFormat;
    const day = dateObj.getDate().toString().padStart(2, '0');
    const month = (dateObj.getMonth() + 1).toString().padStart(2, '0');
    const year = dateObj.getFullYear();

    switch (formatToUse) {
      case 'DD/MM/YYYY':
        return `${day}/${month}/${year}`;
      case 'DD-MM-YYYY':
        return `${day}-${month}-${year}`;
      case 'YYYY-MM-DD':
        return `${year}-${month}-${day}`;
      default:
        return `${day}/${month}/${year}`;
    }
  }

  /**
   * Format date and time in Indian format
   * @param date - Date to format
   * @param includeSeconds - Whether to include seconds (default: false)
   */
  formatDateTime(date: Date | string | number, includeSeconds: boolean = false): string {
    const dateObj = this.parseDateInternal(date);
    if (!dateObj || isNaN(dateObj.getTime())) {
      return '';
    }

    const datePart = this.formatDate(dateObj);
    const hours = dateObj.getHours().toString().padStart(2, '0');
    const minutes = dateObj.getMinutes().toString().padStart(2, '0');
    
    let timePart = `${hours}:${minutes}`;
    if (includeSeconds) {
      const seconds = dateObj.getSeconds().toString().padStart(2, '0');
      timePart += `:${seconds}`;
    }

    return `${datePart} ${timePart}`;
  }

  /**
   * Format time in 12-hour format with AM/PM
   * @param date - Date to format
   */
  formatTime12Hour(date: Date | string | number): string {
    const dateObj = this.parseDateInternal(date);
    if (!dateObj || isNaN(dateObj.getTime())) {
      return '';
    }

    let hours = dateObj.getHours();
    const minutes = dateObj.getMinutes().toString().padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    
    hours = hours % 12;
    hours = hours ? hours : 12; // 0 should be 12
    
    return `${hours}:${minutes} ${ampm}`;
  }

  /**
   * Parse date from various formats (private helper)
   * @param date - Date in various formats
   */
  private parseDateInternal(date: Date | string | number): Date | null {
    if (date instanceof Date) {
      return date;
    }
    
    if (typeof date === 'number') {
      return new Date(date);
    }
    
    if (typeof date === 'string') {
      return new Date(date);
    }
    
    return null;
  }

  /**
   * Format number in words (Indian system)
   * Examples:
   * - 1000 -> One Thousand
   * - 100000 -> One Lakh
   * - 10000000 -> One Crore
   * 
   * @param value - Number to convert to words
   * @param language - Language for words ('en' or 'hi')
   */
  formatNumberInWords(value: number, language: 'en' | 'hi' = 'en'): string {
    if (value === 0) {
      return language === 'hi' ? 'शून्य' : 'Zero';
    }

    const isNegative = value < 0;
    const absValue = Math.abs(Math.floor(value));

    if (language === 'hi') {
      return this.formatNumberInHindiWords(absValue, isNegative);
    }

    return this.formatNumberInEnglishWords(absValue, isNegative);
  }

  /**
   * Format number in English words (Indian system)
   */
  private formatNumberInEnglishWords(value: number, isNegative: boolean): string {
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];

    const convertTwoDigits = (num: number): string => {
      if (num < 10) return ones[num];
      if (num < 20) return teens[num - 10];
      return tens[Math.floor(num / 10)] + (num % 10 ? ' ' + ones[num % 10] : '');
    };

    const convertThreeDigits = (num: number): string => {
      if (num === 0) return '';
      if (num < 100) return convertTwoDigits(num);
      return ones[Math.floor(num / 100)] + ' Hundred' + (num % 100 ? ' ' + convertTwoDigits(num % 100) : '');
    };

    let result = '';

    // Crores (10,000,000)
    if (value >= 10000000) {
      const crores = Math.floor(value / 10000000);
      result += convertThreeDigits(crores) + ' Crore ';
      value %= 10000000;
    }

    // Lakhs (100,000)
    if (value >= 100000) {
      const lakhs = Math.floor(value / 100000);
      result += convertTwoDigits(lakhs) + ' Lakh ';
      value %= 100000;
    }

    // Thousands (1,000)
    if (value >= 1000) {
      const thousands = Math.floor(value / 1000);
      result += convertTwoDigits(thousands) + ' Thousand ';
      value %= 1000;
    }

    // Hundreds
    if (value > 0) {
      result += convertThreeDigits(value);
    }

    result = result.trim();
    return isNegative ? 'Minus ' + result : result;
  }

  /**
   * Format number in Hindi words (Indian system)
   */
  private formatNumberInHindiWords(value: number, isNegative: boolean): string {
    const ones = ['', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ'];
    const tens = ['', '', 'बीस', 'तीस', 'चालीस', 'पचास', 'साठ', 'सत्तर', 'अस्सी', 'नब्बे'];
    const teens = ['दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस'];

    let result = '';

    // Crores
    if (value >= 10000000) {
      const crores = Math.floor(value / 10000000);
      result += ones[crores] + ' करोड़ ';
      value %= 10000000;
    }

    // Lakhs
    if (value >= 100000) {
      const lakhs = Math.floor(value / 100000);
      result += ones[lakhs] + ' लाख ';
      value %= 100000;
    }

    // Thousands
    if (value >= 1000) {
      const thousands = Math.floor(value / 1000);
      result += ones[thousands] + ' हज़ार ';
      value %= 1000;
    }

    // Hundreds
    if (value >= 100) {
      const hundreds = Math.floor(value / 100);
      result += ones[hundreds] + ' सौ ';
      value %= 100;
    }

    // Remaining
    if (value >= 20) {
      result += tens[Math.floor(value / 10)] + ' ';
      value %= 10;
    } else if (value >= 10) {
      result += teens[value - 10] + ' ';
      value = 0;
    }

    if (value > 0) {
      result += ones[value];
    }

    result = result.trim();
    return isNegative ? 'ऋण ' + result : result;
  }

  /**
   * Format percentage
   * @param value - Value to format as percentage
   * @param decimals - Number of decimal places (default: 2)
   */
  formatPercentage(value: number, decimals: number = 2): string {
    return this.formatNumber(value, decimals) + '%';
  }

  /**
   * Format file size in Indian format
   * @param bytes - Size in bytes
   */
  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return this.formatNumber(bytes / Math.pow(k, i), 2) + ' ' + sizes[i];
  }

  /**
   * Parse Indian formatted number string to number
   * @param value - Formatted number string
   */
  parseNumber(value: string): number {
    if (!value) return 0;

    // Remove currency symbol and spaces
    let cleaned = value.replace(/[₹\s]/g, '');
    
    // Remove thousands separators
    cleaned = cleaned.replace(/,/g, '');
    
    // Parse as float
    return parseFloat(cleaned) || 0;
  }

  /**
   * Parse Indian formatted date string to Date
   * @param value - Formatted date string
   */
  parseDateString(value: string): Date | null {
    if (!value) return null;

    // Try DD/MM/YYYY format
    const parts = value.split(/[\/\-]/);
    if (parts.length === 3) {
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1; // Month is 0-indexed
      const year = parseInt(parts[2], 10);
      
      if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
        return new Date(year, month, day);
      }
    }

    // Fallback to standard Date parsing
    const date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }

  /**
   * Get relative time in Indian context
   * @param date - Date to compare
   */
  getRelativeTime(date: Date | string | number): string {
    const dateObj = this.parseDateInternal(date);
    if (!dateObj) return '';

    const now = new Date();
    const diffMs = now.getTime() - dateObj.getTime();
    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffSecs / 60);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSecs < 60) return 'Just now';
    if (diffMins < 60) return `${diffMins} minutes ago`;
    if (diffHours < 24) return `${diffHours} hours ago`;
    if (diffDays < 7) return `${diffDays} days ago`;
    
    return this.formatDate(dateObj);
  }

  /**
   * Update configuration
   * @param config - Partial configuration to update
   */
  updateConfig(config: Partial<IndianLocaleConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): IndianLocaleConfig {
    return { ...this.config };
  }
}

// Export singleton instance
export const indianLocaleFormatter = new IndianLocaleFormatter();

// Export convenience functions
export const formatIndianNumber = (value: number, decimals?: number) => 
  indianLocaleFormatter.formatNumber(value, decimals);

export const formatIndianCurrency = (value: number, decimals?: number) => 
  indianLocaleFormatter.formatCurrency(value, decimals);

export const formatIndianDate = (date: Date | string | number) => 
  indianLocaleFormatter.formatDate(date);

export const formatIndianDateTime = (date: Date | string | number) => 
  indianLocaleFormatter.formatDateTime(date);

export default indianLocaleFormatter;
