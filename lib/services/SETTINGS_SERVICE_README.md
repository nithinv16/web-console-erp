# System Settings Service

## Overview

The System Settings Service manages company-wide system preferences including fiscal year configuration, currency settings, date/time formats, number formats, and timezone settings.

**Requirements:** 15.1

## Features

### 1. Fiscal Year Configuration
- Configure fiscal year start and end dates (MM-DD format)
- Automatic fiscal year calculation
- Support for different fiscal year cycles

### 2. Currency Settings
- Support for 10+ major currencies (INR, USD, EUR, GBP, etc.)
- Currency symbol configuration
- Currency position (before/after amount)
- Multi-currency formatting

### 3. Date and Time Preferences
- Multiple date format options (DD/MM/YYYY, MM/DD/YYYY, etc.)
- 12-hour and 24-hour time formats
- Timezone configuration with 11+ supported timezones
- Week start day configuration (Sunday/Monday)

### 4. Number Format Settings
- Locale-based number formatting (Indian, US, German, French, British)
- Configurable decimal places (0-10)
- Thousands and decimal separator configuration
- Preview of formatted numbers

## Usage

### Basic Usage

```typescript
import { settingsService } from '@/lib/services/settings'

// Get settings for a company
const settings = await settingsService.getSettings(companyId)

// Update settings
await settingsService.updateSettings(companyId, {
  currency: 'USD',
  date_format: 'MM/DD/YYYY',
  timezone: 'America/New_York',
})

// Reset to defaults
await settingsService.resetToDefaults(companyId)
```

### Formatting Functions

```typescript
// Format number
const formatted = settingsService.formatNumber(1234567.89, settings)
// Output: "12,34,567.89" (for en-IN locale)

// Format currency
const amount = settingsService.formatCurrency(50000, settings)
// Output: "₹50,000.00" (for INR currency)

// Format date
const date = settingsService.formatDate(new Date(), settings)
// Output: "09/11/2024" (for DD/MM/YYYY format)
```

### Fiscal Year Functions

```typescript
// Get current fiscal year
const { start, end } = settingsService.getCurrentFiscalYear(settings)

// Get fiscal year label
const label = settingsService.getFiscalYearLabel(settings)
// Output: "FY 2024-2025"
```

## Supported Options

### Currencies
- INR - Indian Rupee (₹)
- USD - US Dollar ($)
- EUR - Euro (€)
- GBP - British Pound (£)
- AED - UAE Dirham (د.إ)
- SAR - Saudi Riyal (﷼)
- JPY - Japanese Yen (¥)
- CNY - Chinese Yuan (¥)
- AUD - Australian Dollar (A$)
- CAD - Canadian Dollar (C$)

### Date Formats
- DD/MM/YYYY (31/12/2024)
- MM/DD/YYYY (12/31/2024)
- YYYY-MM-DD (2024-12-31)
- DD-MM-YYYY (31-12-2024)
- MM-DD-YYYY (12-31-2024)
- DD.MM.YYYY (31.12.2024)

### Number Formats
- en-IN: Indian (1,23,45,678.90) - Lakhs and Crores
- en-US: US (1,234,567.90) - Thousands separator
- de-DE: German (1.234.567,90) - Period for thousands, comma for decimal
- fr-FR: French (1 234 567,90) - Space for thousands, comma for decimal
- en-GB: British (1,234,567.90) - Comma for thousands, period for decimal

### Timezones
- Asia/Kolkata (IST, UTC+5:30)
- America/New_York (EST, UTC-5)
- America/Los_Angeles (PST, UTC-8)
- America/Chicago (CST, UTC-6)
- Europe/London (GMT, UTC+0)
- Europe/Paris (CET, UTC+1)
- Asia/Dubai (GST, UTC+4)
- Asia/Singapore (SGT, UTC+8)
- Asia/Tokyo (JST, UTC+9)
- Australia/Sydney (AEDT, UTC+11)
- UTC (Coordinated Universal Time)

## Default Settings

```typescript
{
  fiscal_year_start: '04-01',      // April 1st
  fiscal_year_end: '03-31',        // March 31st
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
```

## Database Schema

Settings are stored in the `erp_system_settings` table:

```sql
CREATE TABLE erp_system_settings (
    id UUID PRIMARY KEY,
    company_id UUID REFERENCES companies(id) UNIQUE,
    settings JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## Validation

The service validates:
- Fiscal year dates (MM-DD format)
- Currency codes (must be in supported list)
- Date formats (must be in supported list)
- Timezones (must be in supported list)
- Number formats (must be in supported list)
- Decimal places (0-10 range)

## UI Components

### General Settings Page

Location: `app/settings/general/page.tsx`

Features:
- Fiscal year configuration
- Currency selection with preview
- Date format selection with preview
- Time format and timezone selection
- Number format configuration with preview
- Live preview of all format changes
- Reset to defaults functionality

## Integration with Other Modules

The settings service is used throughout the application:

1. **Financial Reports**: Use currency and number formatting
2. **Invoices**: Apply date and currency formats
3. **Dashboard**: Display amounts and dates according to preferences
4. **Reports**: Format all numerical and date values
5. **Period Closing**: Use fiscal year configuration

## Best Practices

1. **Load Settings Once**: Cache settings in application state
2. **Format Consistently**: Use service methods for all formatting
3. **Validate Input**: Always validate before updating settings
4. **Preview Changes**: Show preview before saving
5. **Reload After Changes**: Reload application after settings change

## Error Handling

```typescript
try {
  await settingsService.updateSettings(companyId, newSettings)
} catch (error) {
  // Handle validation errors
  console.error('Settings update failed:', error.message)
}
```

Common errors:
- Invalid fiscal year date format
- Unsupported currency code
- Invalid timezone
- Decimal places out of range

## Testing

```typescript
// Test settings retrieval
const settings = await settingsService.getSettings(companyId)
expect(settings.currency).toBe('INR')

// Test formatting
const formatted = settingsService.formatCurrency(1000, settings)
expect(formatted).toContain('₹')

// Test fiscal year calculation
const { start, end } = settingsService.getCurrentFiscalYear(settings)
expect(start).toBeInstanceOf(Date)
```

## Future Enhancements

1. User-level settings override
2. Additional currency support
3. Custom date format builder
4. Regional format presets
5. Settings import/export
6. Settings versioning
7. Audit trail for settings changes

## Related Documentation

- [Company Settings](../../../app/settings/company/page.tsx)
- [Notification Settings](../../../app/settings/notifications/page.tsx)
- [Database Schema](../../../sql/main_erp_schema.sql)

## Support

For issues or questions:
1. Check validation error messages
2. Verify company_id is valid
3. Ensure database permissions are correct
4. Review audit logs for changes
