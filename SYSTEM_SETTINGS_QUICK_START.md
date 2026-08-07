# System Settings Quick Start Guide

## Overview

This guide will help you configure and use the System Settings module to manage company-wide preferences including fiscal year, currency, date/time formats, and number formats.

## Quick Setup

### 1. Access Settings

Navigate to **Settings > General** in the application menu.

### 2. Configure Fiscal Year

```typescript
// Set fiscal year dates (MM-DD format)
Fiscal Year Start: 04-01  // April 1st
Fiscal Year End: 03-31    // March 31st
```

**Common Fiscal Years:**
- India: April 1 - March 31 (04-01 to 03-31)
- US: October 1 - September 30 (10-01 to 09-30)
- Calendar Year: January 1 - December 31 (01-01 to 12-31)

### 3. Configure Currency

```typescript
// Select your primary currency
Currency: INR (Indian Rupee)
Symbol Position: Before Amount (₹1,000)
```

**Supported Currencies:**
- INR - Indian Rupee (₹)
- USD - US Dollar ($)
- EUR - Euro (€)
- GBP - British Pound (£)
- And 6 more...

### 4. Configure Date and Time

```typescript
// Set date format
Date Format: DD/MM/YYYY (31/12/2024)

// Set time format
Time Format: 24-hour (13:30)

// Set timezone
Timezone: Asia/Kolkata (IST, UTC+5:30)

// Set week start
Week Starts On: Monday
```

### 5. Configure Number Format

```typescript
// Set number format locale
Number Format: Indian (1,23,45,678.90)

// Set decimal places
Decimal Places: 2
```

## Using Settings in Code

### Get Settings

```typescript
import { settingsService } from '@/lib/services/settings'

// Get company settings
const settings = await settingsService.getSettings(companyId)
console.log(settings.currency) // 'INR'
console.log(settings.date_format) // 'DD/MM/YYYY'
```

### Format Numbers

```typescript
// Format a number
const number = 1234567.89
const formatted = settingsService.formatNumber(number, settings)
console.log(formatted) // "12,34,567.89" (Indian format)
```

### Format Currency

```typescript
// Format currency amount
const amount = 50000
const formatted = settingsService.formatCurrency(amount, settings)
console.log(formatted) // "₹50,000.00"
```

### Format Dates

```typescript
// Format a date
const date = new Date('2024-12-31')
const formatted = settingsService.formatDate(date, settings)
console.log(formatted) // "31/12/2024"
```

### Get Fiscal Year

```typescript
// Get current fiscal year
const { start, end } = settingsService.getCurrentFiscalYear(settings)
console.log(start) // Date object for fiscal year start
console.log(end)   // Date object for fiscal year end

// Get fiscal year label
const label = settingsService.getFiscalYearLabel(settings)
console.log(label) // "FY 2024-2025"
```

## Common Use Cases

### 1. Display Invoice Amount

```typescript
const invoice = {
  total: 125000.50,
  date: new Date('2024-11-09')
}

const settings = await settingsService.getSettings(companyId)

// Format amount
const amount = settingsService.formatCurrency(invoice.total, settings)
// Output: "₹1,25,000.50"

// Format date
const date = settingsService.formatDate(invoice.date, settings)
// Output: "09/11/2024"
```

### 2. Financial Report Headers

```typescript
const settings = await settingsService.getSettings(companyId)
const fiscalYear = settingsService.getFiscalYearLabel(settings)

console.log(`Profit & Loss Statement - ${fiscalYear}`)
// Output: "Profit & Loss Statement - FY 2024-2025"
```

### 3. Dashboard KPIs

```typescript
const revenue = 5000000
const settings = await settingsService.getSettings(companyId)

const formatted = settingsService.formatCurrency(revenue, settings)
console.log(`Total Revenue: ${formatted}`)
// Output: "Total Revenue: ₹50,00,000.00"
```

### 4. Export Data with Locale

```typescript
const data = [
  { product: 'Product A', sales: 125000.50 },
  { product: 'Product B', sales: 89500.75 },
]

const settings = await settingsService.getSettings(companyId)

const formatted = data.map(item => ({
  product: item.product,
  sales: settingsService.formatCurrency(item.sales, settings)
}))
```

## Update Settings Programmatically

```typescript
import { settingsService } from '@/lib/services/settings'

// Update specific settings
await settingsService.updateSettings(companyId, {
  currency: 'USD',
  date_format: 'MM/DD/YYYY',
  timezone: 'America/New_York',
  decimal_places: 2,
})

// Reset to defaults
await settingsService.resetToDefaults(companyId)
```

## Format Examples by Locale

### Indian Format (en-IN)
```
Number: 12,34,567.89
Currency: ₹12,34,567.89
Date: 09/11/2024
```

### US Format (en-US)
```
Number: 1,234,567.89
Currency: $1,234,567.89
Date: 11/09/2024
```

### German Format (de-DE)
```
Number: 1.234.567,89
Currency: 1.234.567,89 €
Date: 09.11.2024
```

### French Format (fr-FR)
```
Number: 1 234 567,89
Currency: 1 234 567,89 €
Date: 09/11/2024
```

## Best Practices

### 1. Load Settings Once
```typescript
// In your app context or layout
const [settings, setSettings] = useState<SystemSettings | null>(null)

useEffect(() => {
  if (companyId) {
    settingsService.getSettings(companyId).then(setSettings)
  }
}, [companyId])
```

### 2. Use Consistent Formatting
```typescript
// Always use service methods for formatting
const formatted = settingsService.formatCurrency(amount, settings)

// Don't manually format
// ❌ const formatted = `₹${amount.toFixed(2)}`
```

### 3. Preview Before Saving
```typescript
// Show preview of format changes
const preview = {
  number: settingsService.formatNumber(1234567.89, newSettings),
  currency: settingsService.formatCurrency(50000, newSettings),
  date: settingsService.formatDate(new Date(), newSettings),
}
```

### 4. Handle Validation Errors
```typescript
try {
  await settingsService.updateSettings(companyId, newSettings)
  toast.success('Settings updated')
} catch (error) {
  toast.error(error.message)
  // Show specific validation errors to user
}
```

## Troubleshooting

### Settings Not Loading
```typescript
// Check if company_id is valid
if (!user?.company_id) {
  console.error('No company ID found')
  return
}

// Check database permissions
// Ensure RLS policies allow access to erp_system_settings
```

### Invalid Format Errors
```typescript
// Fiscal year format must be MM-DD
fiscal_year_start: '04-01' // ✅ Correct
fiscal_year_start: '4-1'   // ❌ Wrong
fiscal_year_start: '2024-04-01' // ❌ Wrong
```

### Currency Not Displaying
```typescript
// Ensure currency code is supported
const validCurrencies = ['INR', 'USD', 'EUR', 'GBP', ...]
if (!validCurrencies.includes(settings.currency)) {
  console.error('Unsupported currency')
}
```

## Integration Points

### 1. Financial Reports
All financial reports use settings for:
- Currency formatting
- Number formatting
- Date formatting
- Fiscal year periods

### 2. Invoices and Documents
Invoices apply settings for:
- Amount display
- Date display
- Currency symbol

### 3. Dashboards
Dashboards use settings for:
- KPI formatting
- Chart labels
- Date ranges

### 4. Data Export
Exports use settings for:
- CSV number formatting
- PDF currency display
- Excel locale settings

## API Reference

### SettingsService Methods

```typescript
// Get settings
getSettings(companyId: string): Promise<SystemSettings>

// Update settings
updateSettings(companyId: string, settings: SystemSettingsUpdate): Promise<SystemSettings>

// Get defaults
getDefaultSettings(): SystemSettings

// Reset to defaults
resetToDefaults(companyId: string): Promise<SystemSettings>

// Format number
formatNumber(value: number, settings: SystemSettings): string

// Format currency
formatCurrency(value: number, settings: SystemSettings): string

// Format date
formatDate(date: Date | string, settings: SystemSettings): string

// Get fiscal year
getCurrentFiscalYear(settings: SystemSettings): { start: Date; end: Date }

// Get fiscal year label
getFiscalYearLabel(settings: SystemSettings): string

// Get currency symbol
getCurrencySymbol(currencyCode: string): string
```

## Next Steps

1. Configure your company settings
2. Test formatting with sample data
3. Integrate settings into reports
4. Train users on format preferences
5. Document company-specific settings

## Related Documentation

- [Settings Service README](./lib/services/SETTINGS_SERVICE_README.md)
- [Company Settings](./app/settings/company/page.tsx)
- [Financial Reports](./FINANCIAL_REPORTS_QUICK_START.md)

## Support

For issues or questions:
1. Check the validation error messages
2. Verify your fiscal year dates are in MM-DD format
3. Ensure currency code is in the supported list
4. Review the preview before saving changes
