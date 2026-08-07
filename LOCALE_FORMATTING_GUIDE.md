# Locale-Specific Formatting Guide

## Overview

The Locale-Specific Formatting system provides comprehensive, locale-aware formatting for numbers, dates, currency, addresses, and other data types throughout the ERP system. This ensures that data is displayed in a format familiar to users based on their locale preferences.

**Requirement:** 19.7 - WHEN printing documents THEN the system SHALL format numbers and dates per locale

## Features

### ✅ Implemented Features

1. **Number Formatting**
   - Locale-specific decimal separators
   - Locale-specific thousands separators
   - Integer, decimal, and compact number formats
   - Scientific and engineering notation
   - Sign display options

2. **Currency Formatting**
   - Automatic currency selection based on locale
   - Multiple currency display formats (symbol, code, name)
   - Customizable decimal places
   - Support for all major currencies

3. **Date and Time Formatting**
   - Short, medium, long, and full date formats
   - Time formatting with 12h/24h support
   - Date and time combination formats
   - Relative time formatting ("2 hours ago")
   - Date range formatting

4. **Percentage Formatting**
   - Locale-aware percentage display
   - Customizable decimal places
   - Sign display options

5. **Address Formatting**
   - Locale-specific address ordering
   - Single-line and multi-line formats
   - Postal code validation and formatting
   - Country inclusion options

6. **Phone Number Formatting**
   - Locale-specific phone number formats
   - Automatic country code addition
   - Proper grouping and spacing

7. **List Formatting**
   - Conjunction lists ("A, B, and C")
   - Disjunction lists ("A, B, or C")
   - Locale-aware connectors

8. **Unit Formatting**
   - Metric and imperial units
   - Locale-specific unit display
   - Short, long, and narrow formats

## Supported Locales

| Locale | Language | Currency | Date Format | Time Format |
|--------|----------|----------|-------------|-------------|
| `en` | English | USD | MM/DD/YYYY | 12h |
| `hi` | Hindi | INR | DD/MM/YYYY | 24h |
| `es` | Spanish | EUR | DD/MM/YYYY | 24h |
| `fr` | French | EUR | DD/MM/YYYY | 24h |
| `ar` | Arabic | AED | DD/MM/YYYY | 24h |
| `zh` | Chinese | CNY | YYYY/MM/DD | 24h |

## Usage

### Using the Hook (Recommended)

The `useLocaleFormatting` hook automatically uses the current user's locale:

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

function MyComponent() {
  const formatting = useLocaleFormatting();

  return (
    <div>
      <p>Number: {formatting.formatNumber(1234567.89)}</p>
      <p>Currency: {formatting.formatCurrency(1234.56)}</p>
      <p>Date: {formatting.formatShortDate(new Date())}</p>
      <p>Percentage: {formatting.formatPercentage(45.67)}</p>
    </div>
  );
}
```

### Using Utility Functions Directly

For server-side or non-React contexts:

```typescript
import { 
  formatNumberByLocale,
  formatCurrencyByLocale,
  formatDateByLocale 
} from '@/lib/utils/locale-formatting';

const formatted = formatNumberByLocale(1234567.89, 'hi');
// Output: "12,34,567.89" (Indian numbering system)
```

## Examples

### Number Formatting

```typescript
const formatting = useLocaleFormatting();

// Standard number
formatting.formatNumber(1234567.89);
// en: "1,234,567.89"
// hi: "12,34,567.89"
// fr: "1 234 567,89"

// Integer
formatting.formatInteger(1234567.89);
// en: "1,234,568"
// hi: "12,34,568"

// Compact
formatting.formatCompactNumber(1234567);
// en: "1.2M"
// hi: "12.3L"

// Scientific
formatting.formatNumber(1234567, { notation: 'scientific' });
// All locales: "1.23E6"
```

### Currency Formatting

```typescript
const formatting = useLocaleFormatting();

// Default currency for locale
formatting.formatCurrency(1234.56);
// en: "$1,234.56"
// hi: "₹1,234.56"
// fr: "1 234,56 €"

// Specific currency
formatting.formatCurrency(1234.56, { currency: 'EUR' });
// en: "€1,234.56"
// hi: "€1,234.56"

// With currency code
formatting.formatCurrencyWithCode(1234.56);
// en: "USD 1,234.56"
// hi: "INR 1,234.56"

// With currency name
formatting.formatCurrencyWithName(1234.56);
// en: "1,234.56 US dollars"
// hi: "1,234.56 Indian rupees"
```

### Date and Time Formatting

```typescript
const formatting = useLocaleFormatting();
const date = new Date('2024-03-15T14:30:00');

// Short date
formatting.formatShortDate(date);
// en: "3/15/2024"
// hi: "15/03/2024"
// zh: "2024/3/15"

// Medium date
formatting.formatMediumDate(date);
// en: "Mar 15, 2024"
// hi: "15 मार्च 2024"
// fr: "15 mars 2024"

// Long date
formatting.formatLongDate(date);
// en: "March 15, 2024"
// hi: "15 मार्च 2024"

// Full date
formatting.formatFullDate(date);
// en: "Friday, March 15, 2024"
// hi: "शुक्रवार, 15 मार्च 2024"

// Time
formatting.formatTime(date);
// en: "2:30 PM" (12h format)
// hi: "14:30" (24h format)

// Date and time
formatting.formatDateTime(date);
// en: "Mar 15, 2024, 2:30 PM"
// hi: "15 मार्च 2024, 14:30"

// Relative time
formatting.formatRelativeTime(date);
// "2 hours ago" (if current time is 16:30)
// "in 2 hours" (if current time is 12:30)

// Date range
formatting.formatDateRange(startDate, endDate);
// en: "Mar 15 – Mar 20, 2024"
// hi: "15 मार्च – 20 मार्च 2024"
```

### Percentage Formatting

```typescript
const formatting = useLocaleFormatting();

// Standard
formatting.formatPercentage(45.67);
// en: "45.67%"
// fr: "45,67 %"

// No decimals
formatting.formatPercentage(45.67, { maximumFractionDigits: 0 });
// All locales: "46%"

// With sign
formatting.formatPercentage(45.67, { signDisplay: 'always' });
// en: "+45.67%"
```

### Address Formatting

```typescript
const formatting = useLocaleFormatting();

const address = {
  street: '123 Main Street',
  city: 'Mumbai',
  state: 'Maharashtra',
  postal_code: '400001',
  country: 'India',
};

// Single line
formatting.formatAddress(address);
// en: "123 Main Street, Mumbai, Maharashtra, 400001, India"
// zh: "India, Maharashtra, Mumbai, 123 Main Street, 400001"

// Multi-line
formatting.formatAddress(address, { multiline: true });
// en:
// 123 Main Street
// Mumbai
// Maharashtra
// 400001
// India

// Without country
formatting.formatAddress(address, { includeCountry: false });
// en: "123 Main Street, Mumbai, Maharashtra, 400001"

// Postal code formatting
formatting.formatPostalCode('400001');
// hi: "400001"
// en: "40000-1" (if US format)
```

### Phone Number Formatting

```typescript
const formatting = useLocaleFormatting();

formatting.formatPhoneNumber('9876543210');
// en: "+1 (987) 654-3210"
// hi: "+91 98765 43210"
// fr: "+33 9 87 65 43 21"
```

### List Formatting

```typescript
const formatting = useLocaleFormatting();

const items = ['Apples', 'Oranges', 'Bananas'];

// Conjunction (and)
formatting.formatList(items, { type: 'conjunction' });
// en: "Apples, Oranges, and Bananas"
// fr: "Apples, Oranges et Bananas"

// Disjunction (or)
formatting.formatList(items, { type: 'disjunction' });
// en: "Apples, Oranges, or Bananas"
// fr: "Apples, Oranges ou Bananas"
```

### Unit Formatting

```typescript
const formatting = useLocaleFormatting();

// Kilograms
formatting.formatUnit(25, 'kg');
// en: "25 kg"
// hi: "25 किग्रा"

// Liters
formatting.formatUnit(10.5, 'l');
// en: "10.5 L"
// hi: "10.5 ली"

// Meters
formatting.formatUnit(100, 'm');
// en: "100 m"
// hi: "100 मी"
```

## Utility Functions

### Get Locale Settings

```typescript
const formatting = useLocaleFormatting();

// Decimal separator
formatting.getDecimalSeparator();
// en: "."
// fr: ","

// Thousands separator
formatting.getThousandsSeparator();
// en: ","
// fr: " "

// Date format pattern
formatting.getDateFormatPattern();
// en: "MM/DD/YYYY"
// hi: "DD/MM/YYYY"

// 24-hour format
formatting.uses24HourFormat();
// en: false
// hi: true

// First day of week
formatting.getFirstDayOfWeek();
// en: 0 (Sunday)
// hi: 1 (Monday)

// Default currency
formatting.getLocaleCurrency();
// en: "USD"
// hi: "INR"
```

### Parse Localized Numbers

```typescript
const formatting = useLocaleFormatting();

// Parse number string
formatting.parseNumber('1,234.56');
// en: 1234.56

formatting.parseNumber('1.234,56');
// fr: 1234.56

formatting.parseNumber('12,34,567.89');
// hi: 1234567.89
```

## Integration with Documents

### Invoice Example

```typescript
import { formatCurrencyByLocale, formatDateByLocale } from '@/lib/utils/locale-formatting';

function generateInvoice(invoice: Invoice, locale: Locale) {
  return {
    invoiceNumber: invoice.number,
    date: formatDateByLocale(invoice.date, locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }),
    items: invoice.items.map(item => ({
      description: item.description,
      quantity: formatNumberByLocale(item.quantity, locale),
      unitPrice: formatCurrencyByLocale(item.unitPrice, locale),
      total: formatCurrencyByLocale(item.total, locale),
    })),
    subtotal: formatCurrencyByLocale(invoice.subtotal, locale),
    tax: formatCurrencyByLocale(invoice.tax, locale),
    total: formatCurrencyByLocale(invoice.total, locale),
  };
}
```

### Report Example

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

function SalesReport({ data }: { data: SalesData[] }) {
  const formatting = useLocaleFormatting();

  return (
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Revenue</th>
          <th>Growth</th>
        </tr>
      </thead>
      <tbody>
        {data.map(row => (
          <tr key={row.id}>
            <td>{formatting.formatMediumDate(row.date)}</td>
            <td>{formatting.formatCurrency(row.revenue)}</td>
            <td>{formatting.formatPercentage(row.growth)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
```

## Best Practices

### 1. Always Use Locale-Aware Formatting

❌ **Don't:**
```typescript
const formatted = `$${amount.toFixed(2)}`;
const date = new Date().toLocaleDateString();
```

✅ **Do:**
```typescript
const formatted = formatting.formatCurrency(amount);
const date = formatting.formatShortDate(new Date());
```

### 2. Use the Hook in Components

❌ **Don't:**
```typescript
import { formatNumberByLocale } from '@/lib/utils/locale-formatting';

function MyComponent() {
  const locale = useLocale();
  return <div>{formatNumberByLocale(123, locale as Locale)}</div>;
}
```

✅ **Do:**
```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

function MyComponent() {
  const formatting = useLocaleFormatting();
  return <div>{formatting.formatNumber(123)}</div>;
}
```

### 3. Handle Missing Data Gracefully

```typescript
const formatting = useLocaleFormatting();

// All formatting functions handle null/undefined
formatting.formatCurrency(null); // Returns formatted 0
formatting.formatDate(null); // Returns empty string
```

### 4. Use Appropriate Formats for Context

```typescript
// For tables and lists
formatting.formatShortDate(date);
formatting.formatCompactNumber(value);

// For detailed views
formatting.formatLongDate(date);
formatting.formatNumber(value);

// For reports
formatting.formatMediumDate(date);
formatting.formatCurrency(value);
```

## Testing

### Example Test

```typescript
import { formatNumberByLocale, formatCurrencyByLocale } from '@/lib/utils/locale-formatting';

describe('Locale Formatting', () => {
  it('formats numbers correctly for different locales', () => {
    expect(formatNumberByLocale(1234.56, 'en')).toBe('1,234.56');
    expect(formatNumberByLocale(1234.56, 'hi')).toBe('1,234.56');
    expect(formatNumberByLocale(1234.56, 'fr')).toBe('1 234,56');
  });

  it('formats currency correctly for different locales', () => {
    expect(formatCurrencyByLocale(1234.56, 'en')).toContain('1,234.56');
    expect(formatCurrencyByLocale(1234.56, 'hi')).toContain('1,234.56');
  });
});
```

## Browser Compatibility

All formatting functions use the `Intl` API, which is supported in:
- Chrome 24+
- Firefox 29+
- Safari 10+
- Edge 12+
- Node.js 13+

For older browsers, consider using a polyfill like `@formatjs/intl`.

## Performance Considerations

1. **Memoization**: Formatting functions are pure and can be memoized
2. **Caching**: Consider caching formatted values for large datasets
3. **Lazy Loading**: Load locale data on demand for better initial load times

## Troubleshooting

### Issue: Numbers not formatting correctly

**Solution:** Ensure the locale is valid and supported:
```typescript
import { isValidLocale } from '@/lib/utils/i18n-helpers';

if (!isValidLocale(locale)) {
  // Fallback to default locale
  locale = 'en';
}
```

### Issue: Dates showing in wrong timezone

**Solution:** Always use UTC dates or specify timezone:
```typescript
formatting.formatDate(date, {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});
```

### Issue: Currency symbol not showing

**Solution:** Ensure currency code is valid:
```typescript
formatting.formatCurrency(amount, {
  currency: 'INR', // Use valid ISO 4217 currency code
});
```

## Future Enhancements

- [ ] Add more locale-specific formats (e.g., Japanese era dates)
- [ ] Support for custom number formats
- [ ] Integration with user preferences
- [ ] Automatic locale detection from browser
- [ ] Support for bidirectional text in addresses
- [ ] Custom address format templates

## Related Documentation

- [I18N Implementation Guide](./I18N_IMPLEMENTATION_README.md)
- [I18N Integration Guide](./I18N_INTEGRATION_GUIDE.md)
- [I18N Quick Start](./I18N_QUICK_START.md)

## Support

For issues or questions about locale formatting:
1. Check this guide for examples
2. Review the [I18N Integration Guide](./I18N_INTEGRATION_GUIDE.md)
3. Test with the example page at `/examples/locale-formatting`
4. Contact the development team

---

**Last Updated:** Task 101 Implementation
**Version:** 1.0.0
