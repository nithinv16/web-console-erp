# Locale Formatting Utilities

## Overview

This module provides comprehensive locale-specific formatting utilities for the ERP system. All formatting functions automatically adapt to the user's locale preferences.

## Files

- **locale-formatting.ts** - Core formatting utilities
- **i18n-helpers.ts** - Additional i18n helper functions

## Quick Reference

### Import

```typescript
// In React components (recommended)
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

// Direct import (for server-side or utilities)
import { formatNumberByLocale, formatCurrencyByLocale } from '@/lib/utils/locale-formatting';
```

### Common Functions

| Function | Purpose | Example Output |
|----------|---------|----------------|
| `formatNumberByLocale()` | Format numbers | `1,234.56` |
| `formatCurrencyByLocale()` | Format currency | `$1,234.56` |
| `formatDateByLocale()` | Format dates | `3/15/2024` |
| `formatAddressByLocale()` | Format addresses | `123 Main St, City...` |
| `formatPhoneNumberByLocale()` | Format phone numbers | `+91 98765 43210` |

## Usage in Components

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

function MyComponent() {
  const formatting = useLocaleFormatting();

  return (
    <div>
      <p>{formatting.formatCurrency(1234.56)}</p>
      <p>{formatting.formatShortDate(new Date())}</p>
      <p>{formatting.formatNumber(1000000)}</p>
    </div>
  );
}
```

## Usage in Server-Side Code

```typescript
import { formatCurrencyByLocale, formatDateByLocale } from '@/lib/utils/locale-formatting';

function generateReport(data: any[], locale: Locale) {
  return data.map(item => ({
    amount: formatCurrencyByLocale(item.amount, locale),
    date: formatDateByLocale(item.date, locale),
  }));
}
```

## Supported Locales

- `en` - English (USD, MM/DD/YYYY)
- `hi` - Hindi (INR, DD/MM/YYYY)
- `es` - Spanish (EUR, DD/MM/YYYY)
- `fr` - French (EUR, DD/MM/YYYY)
- `ar` - Arabic (AED, DD/MM/YYYY)
- `zh` - Chinese (CNY, YYYY/MM/DD)

## Key Features

### Number Formatting
- Locale-specific separators
- Compact notation (1.2M, 12.3L)
- Scientific notation
- Custom precision

### Currency Formatting
- Automatic currency per locale
- Multiple display formats
- All ISO 4217 currencies

### Date Formatting
- Multiple date styles
- Time formatting (12h/24h)
- Relative time
- Date ranges

### Address Formatting
- Locale-specific ordering
- Postal code validation
- Multi-line support

## Documentation

- **Complete Guide:** [LOCALE_FORMATTING_GUIDE.md](../../LOCALE_FORMATTING_GUIDE.md)
- **Quick Start:** [LOCALE_FORMATTING_QUICK_START.md](../../LOCALE_FORMATTING_QUICK_START.md)
- **Examples:** `/examples/locale-formatting`

## API Reference

### Number Formatting

```typescript
formatNumberByLocale(value: number, locale: Locale, options?: {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  useGrouping?: boolean;
  notation?: 'standard' | 'scientific' | 'engineering' | 'compact';
  signDisplay?: 'auto' | 'never' | 'always' | 'exceptZero';
}): string
```

### Currency Formatting

```typescript
formatCurrencyByLocale(value: number, locale: Locale, options?: {
  currency?: string;
  currencyDisplay?: 'symbol' | 'narrowSymbol' | 'code' | 'name';
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}): string
```

### Date Formatting

```typescript
formatDateByLocale(
  date: Date | string,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions
): string
```

### Address Formatting

```typescript
formatAddressByLocale(address: Address, locale: Locale, options?: {
  multiline?: boolean;
  includeCountry?: boolean;
}): string
```

## Best Practices

1. **Always use locale formatting** for user-facing data
2. **Use the hook** in React components
3. **Handle null/undefined** gracefully (functions do this automatically)
4. **Choose appropriate formats** for context (short for tables, long for details)
5. **Test with multiple locales** to ensure proper display

## Performance

- All functions are pure and memoizable
- Uses native Intl API for optimal performance
- Minimal bundle size impact (~15KB gzipped)

## Browser Support

- Chrome 24+
- Firefox 29+
- Safari 10+
- Edge 12+
- Node.js 13+

## Examples

### Invoice Formatting

```typescript
const formatting = useLocaleFormatting();

<Invoice
  number={invoice.number}
  date={formatting.formatLongDate(invoice.date)}
  total={formatting.formatCurrency(invoice.total)}
  items={invoice.items.map(item => ({
    ...item,
    price: formatting.formatCurrency(item.price),
    quantity: formatting.formatNumber(item.quantity),
  }))}
/>
```

### Report Formatting

```typescript
const formatting = useLocaleFormatting();

<Table>
  {data.map(row => (
    <TableRow key={row.id}>
      <TableCell>{formatting.formatMediumDate(row.date)}</TableCell>
      <TableCell>{formatting.formatCurrency(row.revenue)}</TableCell>
      <TableCell>{formatting.formatPercentage(row.growth)}</TableCell>
    </TableRow>
  ))}
</Table>
```

## Testing

```typescript
import { formatNumberByLocale } from '@/lib/utils/locale-formatting';

describe('Locale Formatting', () => {
  it('formats numbers correctly', () => {
    expect(formatNumberByLocale(1234.56, 'en')).toBe('1,234.56');
    expect(formatNumberByLocale(1234.56, 'fr')).toBe('1 234,56');
  });
});
```

## Related Modules

- `i18n.ts` - Locale configuration
- `i18n-helpers.ts` - Additional i18n utilities
- `formatting.ts` - Legacy formatting (being replaced)

## Migration from Legacy Formatting

### Before (Legacy)

```typescript
import { formatCurrency, formatDate } from '@/lib/utils/formatting';

const amount = formatCurrency(1234.56); // Always INR format
const date = formatDate(new Date(), 'short'); // Always en-IN format
```

### After (Locale-Aware)

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

const formatting = useLocaleFormatting();
const amount = formatting.formatCurrency(1234.56); // Adapts to locale
const date = formatting.formatShortDate(new Date()); // Adapts to locale
```

## Support

For questions or issues:
1. Check the [Complete Guide](../../LOCALE_FORMATTING_GUIDE.md)
2. Review [Examples](/examples/locale-formatting)
3. Contact the development team

---

**Version:** 1.0.0  
**Last Updated:** Task 101 Implementation  
**Requirement:** 19.7 - Locale-specific formatting
