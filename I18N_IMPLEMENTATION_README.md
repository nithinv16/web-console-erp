# Internationalization (i18n) Implementation Guide

## Overview

The DukaaOn ERP system now supports multiple languages through the `next-intl` library. This implementation provides a robust, type-safe internationalization solution with support for:

- **6 Languages**: English (en), Hindi (hi), Spanish (es), French (fr), Arabic (ar), Chinese (zh)
- **RTL Support**: Automatic right-to-left layout for Arabic
- **Dynamic Language Switching**: Users can change language without page reload
- **Translation Management**: Admin interface for managing translations
- **Type Safety**: Full TypeScript support for translation keys

## Supported Languages

| Language | Code | Label | RTL |
|----------|------|-------|-----|
| English | en | English | No |
| Hindi | hi | हिन्दी | No |
| Spanish | es | Español | No |
| French | fr | Français | No |
| Arabic | ar | العربية | Yes |
| Chinese | zh | 中文 | No |

## File Structure

```
├── i18n.ts                           # i18n configuration
├── middleware.ts                     # Locale detection and routing
├── messages/                         # Translation files
│   ├── en.json                      # English translations
│   ├── hi.json                      # Hindi translations
│   ├── es.json                      # Spanish translations
│   ├── fr.json                      # French translations
│   ├── ar.json                      # Arabic translations
│   └── zh.json                      # Chinese translations
├── components/
│   ├── common/
│   │   └── LanguageSelector.tsx    # Language switcher component
│   └── settings/
│       └── TranslationManagement.tsx # Translation admin interface
├── hooks/
│   └── useTranslations.ts          # Translation hooks
└── app/
    └── [locale]/
        └── layout.tsx               # Locale-aware layout wrapper
```

## Installation

The required dependencies have been installed:

```bash
npm install next-intl
```

## Configuration

### 1. i18n Configuration (`i18n.ts`)

The main configuration file defines:
- Supported locales
- Default locale (English)
- Locale labels for display
- RTL languages
- Message loading logic

### 2. Middleware (`middleware.ts`)

Handles:
- Automatic locale detection from browser settings
- URL-based locale routing
- Locale prefix management (default locale has no prefix)

### 3. Next.js Configuration (`next.config.js`)

Updated to include the `next-intl` plugin for proper integration.

## Usage

### Basic Translation Usage

```tsx
'use client';

import { useTranslations } from '@/hooks/useTranslations';

export default function MyComponent() {
  const t = useTranslations('common');
  
  return (
    <div>
      <button>{t('save')}</button>
      <button>{t('cancel')}</button>
    </div>
  );
}
```

### Using Different Namespaces

```tsx
const tCommon = useTranslations('common');
const tNav = useTranslations('navigation');
const tInventory = useTranslations('inventory');

// Usage
tCommon('save')              // "Save"
tNav('dashboard')            // "Dashboard"
tInventory('products')       // "Products"
```

### Translation Namespaces

Available namespaces in translation files:

- `common` - Common UI elements (save, cancel, delete, etc.)
- `navigation` - Navigation menu items
- `auth` - Authentication related
- `inventory` - Inventory management
- `sales` - Sales management
- `purchase` - Purchase management
- `finance` - Financial management
- `reports` - Reports and analytics
- `settings` - Settings and configuration
- `validation` - Form validation messages
- `messages` - System messages and notifications

### Language Selector Component

Add the language selector to your layout or navigation:

```tsx
import LanguageSelector from '@/components/common/LanguageSelector';

export default function Navigation() {
  return (
    <nav>
      {/* Other navigation items */}
      <LanguageSelector />
    </nav>
  );
}
```

### Getting Current Locale

```tsx
import { useLocale } from '@/hooks/useTranslations';

export default function MyComponent() {
  const locale = useLocale();
  
  console.log('Current locale:', locale); // 'en', 'hi', etc.
}
```

### Formatting Dates and Numbers

```tsx
import { useFormatter } from '@/hooks/useTranslations';

export default function MyComponent() {
  const format = useFormatter();
  
  const date = new Date();
  const number = 1234.56;
  
  return (
    <div>
      <p>{format.dateTime(date, { dateStyle: 'long' })}</p>
      <p>{format.number(number, { style: 'currency', currency: 'USD' })}</p>
    </div>
  );
}
```

## RTL Support

Arabic language automatically enables RTL (right-to-left) layout:

```tsx
import { isRTL } from '@/i18n';
import { useLocale } from '@/hooks/useTranslations';

export default function MyComponent() {
  const locale = useLocale();
  const rtl = isRTL(locale);
  
  return (
    <div dir={rtl ? 'rtl' : 'ltr'}>
      {/* Content automatically flows right-to-left for Arabic */}
    </div>
  );
}
```

The layout wrapper automatically sets the `dir` attribute on the `<html>` element.

## Translation Management

### Admin Interface

Access the translation management interface at `/settings/translations` (to be integrated):

```tsx
import TranslationManagement from '@/components/settings/TranslationManagement';

export default function TranslationsPage() {
  return <TranslationManagement />;
}
```

Features:
- View all translations by namespace
- Edit translations inline
- Export translations as JSON
- Import translations from JSON files
- Support for all languages side-by-side

### Adding New Translations

1. **Add to English file** (`messages/en.json`):
```json
{
  "myNamespace": {
    "myKey": "My English Text"
  }
}
```

2. **Add to all other language files** with appropriate translations

3. **Use in components**:
```tsx
const t = useTranslations('myNamespace');
t('myKey'); // Returns translated text
```

### Translation File Structure

Each translation file follows this structure:

```json
{
  "namespace1": {
    "key1": "value1",
    "key2": "value2"
  },
  "namespace2": {
    "key1": "value1"
  }
}
```

## URL Structure

The application supports locale-based URLs:

- English (default): `https://example.com/dashboard`
- Hindi: `https://example.com/hi/dashboard`
- Spanish: `https://example.com/es/dashboard`
- French: `https://example.com/fr/dashboard`
- Arabic: `https://example.com/ar/dashboard`
- Chinese: `https://example.com/zh/dashboard`

The middleware automatically handles:
- Locale detection from browser settings
- Redirecting to appropriate locale
- Maintaining locale across navigation

## Best Practices

### 1. Always Use Translation Keys

❌ **Don't:**
```tsx
<button>Save</button>
```

✅ **Do:**
```tsx
const t = useTranslations('common');
<button>{t('save')}</button>
```

### 2. Use Appropriate Namespaces

Organize translations by feature/module:
- Use `common` for generic UI elements
- Use specific namespaces (`inventory`, `sales`, etc.) for module-specific terms

### 3. Provide Context in Keys

❌ **Don't:**
```json
{
  "status": "Status"
}
```

✅ **Do:**
```json
{
  "orderStatus": "Order Status",
  "paymentStatus": "Payment Status"
}
```

### 4. Handle Pluralization

For dynamic content with plurals, use ICU message format:

```json
{
  "itemCount": "{count, plural, =0 {No items} =1 {1 item} other {# items}}"
}
```

### 5. Use Variables in Translations

```json
{
  "welcome": "Welcome, {name}!"
}
```

```tsx
t('welcome', { name: userName })
```

## Testing Translations

### Manual Testing

1. Change language using the LanguageSelector
2. Navigate through different pages
3. Verify all text is translated
4. Check RTL layout for Arabic

### Automated Testing

```tsx
import { NextIntlClientProvider } from 'next-intl';

// In your test
const messages = {
  common: {
    save: 'Save',
  },
};

render(
  <NextIntlClientProvider locale="en" messages={messages}>
    <MyComponent />
  </NextIntlClientProvider>
);
```

## Migration Guide

### Converting Existing Components

**Before:**
```tsx
export default function MyComponent() {
  return (
    <div>
      <h1>Dashboard</h1>
      <button>Save</button>
      <button>Cancel</button>
    </div>
  );
}
```

**After:**
```tsx
'use client';

import { useTranslations } from '@/hooks/useTranslations';

export default function MyComponent() {
  const tNav = useTranslations('navigation');
  const tCommon = useTranslations('common');
  
  return (
    <div>
      <h1>{tNav('dashboard')}</h1>
      <button>{tCommon('save')}</button>
      <button>{tCommon('cancel')}</button>
    </div>
  );
}
```

## Adding a New Language

1. **Add locale to configuration** (`i18n.ts`):
```typescript
export const locales = ['en', 'hi', 'es', 'fr', 'ar', 'zh', 'de'] as const;

export const localeLabels: Record<Locale, string> = {
  // ... existing
  de: 'Deutsch',
};
```

2. **Create translation file** (`messages/de.json`):
Copy `en.json` and translate all values

3. **Update RTL list if needed**:
```typescript
export const rtlLocales: Locale[] = ['ar', 'he']; // Add Hebrew if needed
```

4. **Test the new language**:
- Select it from LanguageSelector
- Verify all pages display correctly

## Troubleshooting

### Translations Not Showing

1. Check if the translation key exists in the JSON file
2. Verify the namespace is correct
3. Ensure the component is wrapped in `NextIntlClientProvider`
4. Check browser console for errors

### RTL Layout Issues

1. Verify the locale is in the `rtlLocales` array
2. Check if Material-UI components support RTL
3. Use `dir` attribute on containers if needed

### Language Not Switching

1. Check middleware configuration
2. Verify locale is in the `locales` array
3. Clear browser cache and cookies
4. Check for JavaScript errors in console

## Performance Considerations

- Translation files are loaded on-demand per locale
- Only the active locale's messages are sent to the client
- Use code splitting for large translation files
- Consider lazy loading for rarely used namespaces

## Future Enhancements

- [ ] Database-backed translations for dynamic content
- [ ] Translation memory and suggestions
- [ ] Automatic translation using AI/ML
- [ ] Translation versioning and rollback
- [ ] User-contributed translations
- [ ] Translation coverage reports
- [ ] A/B testing for translations

## Support

For issues or questions:
1. Check this documentation
2. Review the `next-intl` documentation: https://next-intl-docs.vercel.app/
3. Contact the development team

## References

- [next-intl Documentation](https://next-intl-docs.vercel.app/)
- [Next.js Internationalization](https://nextjs.org/docs/app/building-your-application/routing/internationalization)
- [ICU Message Format](https://unicode-org.github.io/icu/userguide/format_parse/messages/)
- [Material-UI RTL Support](https://mui.com/material-ui/guides/right-to-left/)
