# Locale-Specific Formatting - Quick Start Guide

## 🚀 Quick Start

Get started with locale-specific formatting in 5 minutes!

## Installation

No installation required! The locale formatting utilities are already integrated into the ERP system.

## Basic Usage

### 1. Import the Hook

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';
```

### 2. Use in Your Component

```typescript
function MyComponent() {
  const formatting = useLocaleFormatting();

  return (
    <div>
      <p>Price: {formatting.formatCurrency(1234.56)}</p>
      <p>Date: {formatting.formatShortDate(new Date())}</p>
      <p>Quantity: {formatting.formatNumber(1000)}</p>
    </div>
  );
}
```

That's it! The formatting will automatically adapt to the user's locale.

## Common Use Cases

### Format Currency

```typescript
const formatting = useLocaleFormatting();

// Simple currency
formatting.formatCurrency(1234.56);
// Output: "$1,234.56" (en) or "₹1,234.56" (hi)

// Specific currency
formatting.formatCurrency(1234.56, { currency: 'EUR' });
// Output: "€1,234.56"
```

### Format Dates

```typescript
const formatting = useLocaleFormatting();

// Short date
formatting.formatShortDate(new Date());
// Output: "3/15/2024" (en) or "15/03/2024" (hi)

// Long date
formatting.formatLongDate(new Date());
// Output: "March 15, 2024" (en) or "15 मार्च 2024" (hi)

// Relative time
formatting.formatRelativeTime(someDate);
// Output: "2 hours ago" or "in 3 days"
```

### Format Numbers

```typescript
const formatting = useLocaleFormatting();

// Standard number
formatting.formatNumber(1234567.89);
// Output: "1,234,567.89" (en) or "12,34,567.89" (hi)

// Compact number
formatting.formatCompactNumber(1234567);
// Output: "1.2M" (en) or "12.3L" (hi)

// Percentage
formatting.formatPercentage(45.67);
// Output: "45.67%"
```

### Format Addresses

```typescript
const formatting = useLocaleFormatting();

const address = {
  street: '123 Main St',
  city: 'Mumbai',
  state: 'Maharashtra',
  postal_code: '400001',
  country: 'India',
};

formatting.formatAddress(address);
// Output: "123 Main St, Mumbai, Maharashtra, 400001, India" (en)
// Output: "India, Maharashtra, Mumbai, 123 Main St, 400001" (zh)
```

## Available Formatting Functions

| Function | Purpose | Example |
|----------|---------|---------|
| `formatNumber()` | Format numbers | `1,234.56` |
| `formatCurrency()` | Format currency | `$1,234.56` |
| `formatShortDate()` | Format date (short) | `3/15/2024` |
| `formatLongDate()` | Format date (long) | `March 15, 2024` |
| `formatTime()` | Format time | `2:30 PM` |
| `formatDateTime()` | Format date & time | `Mar 15, 2024, 2:30 PM` |
| `formatPercentage()` | Format percentage | `45.67%` |
| `formatAddress()` | Format address | `123 Main St, City...` |
| `formatPhoneNumber()` | Format phone | `+91 98765 43210` |
| `formatList()` | Format list | `A, B, and C` |

## View Examples

Visit the examples page to see all formatting options in action:

```
http://localhost:3000/examples/locale-formatting
```

## Supported Locales

- 🇺🇸 English (`en`) - USD, MM/DD/YYYY
- 🇮🇳 Hindi (`hi`) - INR, DD/MM/YYYY
- 🇪🇸 Spanish (`es`) - EUR, DD/MM/YYYY
- 🇫🇷 French (`fr`) - EUR, DD/MM/YYYY
- 🇦🇪 Arabic (`ar`) - AED, DD/MM/YYYY
- 🇨🇳 Chinese (`zh`) - CNY, YYYY/MM/DD

## Tips

### ✅ Do's

- Always use locale formatting for user-facing data
- Use the hook in React components
- Let the system handle locale detection

### ❌ Don'ts

- Don't hardcode currency symbols or date formats
- Don't use `toFixed()` or `toLocaleDateString()` directly
- Don't assume a specific number format

## Next Steps

1. ✅ Read the [Complete Guide](./LOCALE_FORMATTING_GUIDE.md)
2. ✅ Check out the [Examples Page](/examples/locale-formatting)
3. ✅ Review the [I18N Integration Guide](./I18N_INTEGRATION_GUIDE.md)

## Need Help?

- 📖 Full documentation: [LOCALE_FORMATTING_GUIDE.md](./LOCALE_FORMATTING_GUIDE.md)
- 🎯 Examples: `/examples/locale-formatting`
- 💬 Contact: Development team

---

**Quick Reference Card**

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

function MyComponent() {
  const f = useLocaleFormatting();
  
  return (
    <>
      {f.formatCurrency(1234.56)}      {/* $1,234.56 */}
      {f.formatNumber(1234567)}        {/* 1,234,567 */}
      {f.formatShortDate(new Date())}  {/* 3/15/2024 */}
      {f.formatPercentage(45.67)}      {/* 45.67% */}
    </>
  );
}
```

Happy formatting! 🎉
