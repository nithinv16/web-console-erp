# Internationalization (i18n) Guide

## Overview

This application supports multiple Indian languages using a custom i18n solution built on React Context. The following languages are supported:

| Code | Language | Native Name |
|------|----------|-------------|
| `en` | English | English |
| `hi` | Hindi | हिन्दी |
| `ml` | Malayalam | മലയാളം |
| `ta` | Tamil | தமிழ் |
| `kn` | Kannada | ಕನ್ನಡ |
| `te` | Telugu | తెలుగు |

## File Structure

```
web-console/
├── i18n.config.ts              # Main i18n configuration
├── contexts/
│   └── LanguageContext.tsx     # Language provider and hooks
├── components/
│   └── common/
│       └── LanguageSwitcher.tsx # Language switcher UI component
└── messages/
    ├── en.json                 # English translations
    ├── hi.json                 # Hindi translations
    ├── ml.json                 # Malayalam translations
    ├── kn.json                 # Kannada translations
    ├── ta-IN.json              # Tamil translations
    └── te-IN.json              # Telugu translations
```

## Usage

### Using Translations in Components

```tsx
import { useTranslation } from '@/contexts/LanguageContext';

export default function MyComponent() {
  const { t } = useTranslation();

  return (
    <div>
      <h1>{t('common.save')}</h1>
      <button>{t('navigation.dashboard')}</button>
    </div>
  );
}
```

### With Interpolation

```tsx
const { t } = useTranslation();

// Translation in JSON: "minLength": "Minimum length is {min} characters"
const message = t('validation.minLength', { min: 5 });
// Result: "Minimum length is 5 characters"
```

### Changing Language

```tsx
import { useLanguage } from '@/contexts/LanguageContext';

export default function LanguageSettings() {
  const { locale, setLocale, availableLocales } = useLanguage();

  return (
    <select 
      value={locale} 
      onChange={(e) => setLocale(e.target.value as Locale)}
    >
      {Object.entries(availableLocales).map(([code, name]) => (
        <option key={code} value={code}>
          {name}
        </option>
      ))}
    </select>
  );
}
```

### Using the Language Switcher Component

```tsx
import LanguageSwitcher, { 
  LanguageSwitcherCompact, 
  LanguageSwitcherIcon 
} from '@/components/common/LanguageSwitcher';

// Full button with dropdown
<LanguageSwitcher />

// Compact button (shows locale code)
<LanguageSwitcherCompact />

// Icon-only button
<LanguageSwitcherIcon />
```

## Translation Keys Structure

Messages are organized into namespaces:

| Namespace | Purpose |
|-----------|---------|
| `common` | Common UI elements (buttons, labels) |
| `navigation` | Navigation menu items |
| `auth` | Authentication related strings |
| `inventory` | Inventory management |
| `sales` | Sales management |
| `purchase` | Purchase management |
| `finance` | Financial management |
| `reports` | Reports and analytics |
| `settings` | Settings page |
| `validation` | Form validation messages |
| `messages` | Success/error notifications |

## Adding New Translations

### 1. Add to English first (`messages/en.json`)

```json
{
  "myNamespace": {
    "myKey": "My translation text"
  }
}
```

### 2. Add to all other language files

Translate the text properly for each language:

- `hi.json` → Hindi
- `ml.json` → Malayalam
- `ta-IN.json` → Tamil
- `kn.json` → Kannada
- `te-IN.json` → Telugu

### 3. Use in your component

```tsx
const { t } = useTranslation();
t('myNamespace.myKey');
```

## Adding a New Language

1. Create a new JSON file in `messages/` directory
2. Add the locale to `i18n.config.ts`:

```ts
export const locales = ['en', 'hi', 'ml', 'ta', 'kn', 'te', 'NEW_CODE'] as const;

export const localeFileMap: Record<Locale, string> = {
  // ... existing
  NEW_CODE: 'new-code-file-name',
};

export const localeNames: Record<Locale, string> = {
  // ... existing
  NEW_CODE: 'Native Name',
};

export const localeNamesEnglish: Record<Locale, string> = {
  // ... existing
  NEW_CODE: 'English Name',
};
```

## Persistence

The user's language preference is automatically saved to `localStorage` under the key `app_locale`. When the app loads, it will restore the user's preferred language.

## Font Support

For proper rendering of Indian scripts, the app includes recommendations for Noto Sans fonts:

```ts
export const localeFonts: Record<Locale, string> = {
  en: 'Inter, sans-serif',
  hi: 'Noto Sans Devanagari, Inter, sans-serif',
  ml: 'Noto Sans Malayalam, Inter, sans-serif',
  ta: 'Noto Sans Tamil, Inter, sans-serif',
  kn: 'Noto Sans Kannada, Inter, sans-serif',
  te: 'Noto Sans Telugu, Inter, sans-serif',
};
```

To use these fonts, add them to your app's CSS or load them via Google Fonts.

## Best Practices

1. **Keep keys short but descriptive**: `common.save` is better than `s` or `saveButtonText`
2. **Use namespaces**: Group related translations together
3. **Provide context in comments**: For ambiguous translations
4. **Test all languages**: Ensure translations display correctly
5. **Handle missing keys gracefully**: The `t()` function returns the key if translation is missing
6. **Consider text length**: Some translations may be longer in certain languages

---

**Last Updated**: 2026-01-26
