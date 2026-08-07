// @ts-nocheck
/**
 * System Settings Service
 * 
 * Manages system-wide settings including:
 * - Fiscal year configuration
 * - Currency settings
 * - Date format preferences
 * - Number format settings
 * - Timezone configuration
 * 
 * Requirements: 15.1
 */

import { createClient } from '@/lib/supabase'
import type { SupabaseClient } from '@supabase/supabase-js'

// Supported currencies
export const SUPPORTED_CURRENCIES = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$' },
]

// Supported timezones
export const SUPPORTED_TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+5:30)' },
  { value: 'America/New_York', label: 'America/New_York (EST, UTC-5)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PST, UTC-8)' },
  { value: 'America/Chicago', label: 'America/Chicago (CST, UTC-6)' },
  { value: 'Europe/London', label: 'Europe/London (GMT, UTC+0)' },
  { value: 'Europe/Paris', label: 'Europe/Paris (CET, UTC+1)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST, UTC+4)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT, UTC+8)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST, UTC+9)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AEDT, UTC+11)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
]

// Date format options
export const DATE_FORMATS = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (31/12/2024)' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (12/31/2024)' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (2024-12-31)' },
  { value: 'DD-MM-YYYY', label: 'DD-MM-YYYY (31-12-2024)' },
  { value: 'MM-DD-YYYY', label: 'MM-DD-YYYY (12-31-2024)' },
  { value: 'DD.MM.YYYY', label: 'DD.MM.YYYY (31.12.2024)' },
]

// Number format options
export const NUMBER_FORMATS = [
  { value: 'en-IN', label: 'Indian (1,23,45,678.90)', description: 'Lakhs and Crores' },
  { value: 'en-US', label: 'US (1,234,567.90)', description: 'Thousands separator' },
  { value: 'de-DE', label: 'German (1.234.567,90)', description: 'Period for thousands, comma for decimal' },
  { value: 'fr-FR', label: 'French (1 234 567,90)', description: 'Space for thousands, comma for decimal' },
  { value: 'en-GB', label: 'British (1,234,567.90)', description: 'Comma for thousands, period for decimal' },
]

export interface SystemSettings {
  // Fiscal year
  fiscal_year_start?: string // Format: MM-DD
  fiscal_year_end?: string // Format: MM-DD
  
  // Currency
  currency?: string // Currency code (INR, USD, etc.)
  currency_symbol?: string
  currency_position?: 'before' | 'after' // Symbol position
  
  // Date and time
  date_format?: string
  time_format?: '12h' | '24h'
  timezone?: string
  
  // Number formatting
  number_format?: string // Locale code
  decimal_places?: number
  thousands_separator?: string
  decimal_separator?: string
  
  // Week settings
  week_start?: 'sunday' | 'monday'
  
  // Other settings
  language?: string
  [key: string]: any
}

export interface SystemSettingsUpdate extends Partial<SystemSettings> {}

export class SettingsService {
  private supabase: SupabaseClient

  constructor(supabaseClient?: SupabaseClient) {
    this.supabase = supabaseClient || createClient()
  }

  /**
   * Get system settings for a company
   */
  async getSettings(companyId: string): Promise<SystemSettings> {
    const { data, error } = await this.supabase
      .from('erp_system_settings')
      .select('settings')
      .eq('company_id', companyId)
      .single()

    if (error) {
      if (error.code === 'PGRST116') {
        // No settings found, return defaults
        return this.getDefaultSettings()
      }
      throw new Error(`Failed to fetch settings: ${error.message}`)
    }

    return { ...this.getDefaultSettings(), ...(data.settings as SystemSettings) }
  }

  /**
   * Update system settings for a company
   */
  async updateSettings(
    companyId: string,
    settings: SystemSettingsUpdate
  ): Promise<SystemSettings> {
    // Validate settings
    this.validateSettings(settings)

    // Get current settings
    const currentSettings = await this.getSettings(companyId)

    // Merge with new settings
    const updatedSettings = { ...currentSettings, ...settings }

    // Update in database
    const { data, error } = await this.supabase
      .from('erp_system_settings')
      .upsert({
        company_id: companyId,
        settings: updatedSettings,
        updated_at: new Date().toISOString(),
      })
      .select('settings')
      .single()

    if (error) {
      throw new Error(`Failed to update settings: ${error.message}`)
    }

    return data.settings as SystemSettings
  }

  /**
   * Get default system settings
   */
  getDefaultSettings(): SystemSettings {
    return {
      fiscal_year_start: '04-01',
      fiscal_year_end: '03-31',
      currency: 'INR',
      currency_symbol: '₹',
      currency_position: 'before',
      date_format: 'DD/MM/YYYY',
      time_format: '24h',
      timezone: 'Asia/Kolkata',
      number_format: 'en-IN',
      decimal_places: 2,
      thousands_separator: ',',
      decimal_separator: '.',
      week_start: 'monday',
      language: 'en',
    }
  }

  /**
   * Validate settings
   */
  private validateSettings(settings: SystemSettingsUpdate): void {
    const errors: string[] = []

    // Validate fiscal year dates
    if (settings.fiscal_year_start) {
      if (!this.isValidMonthDay(settings.fiscal_year_start)) {
        errors.push('Invalid fiscal year start date format. Use MM-DD format.')
      }
    }

    if (settings.fiscal_year_end) {
      if (!this.isValidMonthDay(settings.fiscal_year_end)) {
        errors.push('Invalid fiscal year end date format. Use MM-DD format.')
      }
    }

    // Validate currency
    if (settings.currency) {
      const validCurrencies = SUPPORTED_CURRENCIES.map(c => c.code)
      if (!validCurrencies.includes(settings.currency)) {
        errors.push(`Invalid currency code. Supported: ${validCurrencies.join(', ')}`)
      }
    }

    // Validate date format
    if (settings.date_format) {
      const validFormats = DATE_FORMATS.map(f => f.value)
      if (!validFormats.includes(settings.date_format)) {
        errors.push(`Invalid date format. Supported: ${validFormats.join(', ')}`)
      }
    }

    // Validate timezone
    if (settings.timezone) {
      const validTimezones = SUPPORTED_TIMEZONES.map(tz => tz.value)
      if (!validTimezones.includes(settings.timezone)) {
        errors.push(`Invalid timezone. Supported: ${validTimezones.join(', ')}`)
      }
    }

    // Validate number format
    if (settings.number_format) {
      const validFormats = NUMBER_FORMATS.map(f => f.value)
      if (!validFormats.includes(settings.number_format)) {
        errors.push(`Invalid number format. Supported: ${validFormats.join(', ')}`)
      }
    }

    // Validate decimal places
    if (settings.decimal_places !== undefined) {
      if (settings.decimal_places < 0 || settings.decimal_places > 10) {
        errors.push('Decimal places must be between 0 and 10')
      }
    }

    if (errors.length > 0) {
      throw new Error(errors.join('; '))
    }
  }

  /**
   * Validate MM-DD format
   */
  private isValidMonthDay(value: string): boolean {
    const regex = /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/
    if (!regex.test(value)) return false

    const [month, day] = value.split('-').map(Number)
    
    // Check valid day for month
    const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    return day <= daysInMonth[month - 1]
  }

  /**
   * Get currency symbol for a currency code
   */
  getCurrencySymbol(currencyCode: string): string {
    const currency = SUPPORTED_CURRENCIES.find(c => c.code === currencyCode)
    return currency?.symbol || currencyCode
  }

  /**
   * Format number according to settings
   */
  formatNumber(
    value: number,
    settings: SystemSettings,
    options?: Intl.NumberFormatOptions
  ): string {
    const locale = settings.number_format || 'en-IN'
    const decimals = settings.decimal_places ?? 2

    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      ...options,
    }).format(value)
  }

  /**
   * Format currency according to settings
   */
  formatCurrency(value: number, settings: SystemSettings): string {
    const locale = settings.number_format || 'en-IN'
    const currency = settings.currency || 'INR'
    const decimals = settings.decimal_places ?? 2

    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value)
  }

  /**
   * Format date according to settings
   */
  formatDate(date: Date | string, settings: SystemSettings): string {
    const dateObj = typeof date === 'string' ? new Date(date) : date
    const format = settings.date_format || 'DD/MM/YYYY'

    const day = String(dateObj.getDate()).padStart(2, '0')
    const month = String(dateObj.getMonth() + 1).padStart(2, '0')
    const year = dateObj.getFullYear()

    return format
      .replace('DD', day)
      .replace('MM', month)
      .replace('YYYY', String(year))
  }

  /**
   * Get current fiscal year based on settings
   */
  getCurrentFiscalYear(settings: SystemSettings): { start: Date; end: Date } {
    const today = new Date()
    const currentYear = today.getFullYear()
    
    const fiscalStart = settings.fiscal_year_start || '04-01'
    const fiscalEnd = settings.fiscal_year_end || '03-31'
    
    const [startMonth, startDay] = fiscalStart.split('-').map(Number)
    const [endMonth, endDay] = fiscalEnd.split('-').map(Number)
    
    // Determine fiscal year
    let fiscalYearStart: Date
    let fiscalYearEnd: Date
    
    const fiscalStartThisYear = new Date(currentYear, startMonth - 1, startDay)
    
    if (today >= fiscalStartThisYear) {
      // Current fiscal year started this calendar year
      fiscalYearStart = fiscalStartThisYear
      fiscalYearEnd = new Date(currentYear + 1, endMonth - 1, endDay)
    } else {
      // Current fiscal year started last calendar year
      fiscalYearStart = new Date(currentYear - 1, startMonth - 1, startDay)
      fiscalYearEnd = new Date(currentYear, endMonth - 1, endDay)
    }
    
    return { start: fiscalYearStart, end: fiscalYearEnd }
  }

  /**
   * Get fiscal year label
   */
  getFiscalYearLabel(settings: SystemSettings): string {
    const { start, end } = this.getCurrentFiscalYear(settings)
    return `FY ${start.getFullYear()}-${end.getFullYear()}`
  }

  /**
   * Reset settings to defaults
   */
  async resetToDefaults(companyId: string): Promise<SystemSettings> {
    const defaultSettings = this.getDefaultSettings()
    return this.updateSettings(companyId, defaultSettings)
  }
}

// Export singleton instance
export const settingsService = new SettingsService()
