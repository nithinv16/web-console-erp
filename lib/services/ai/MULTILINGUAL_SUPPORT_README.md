# Multilingual Support for AI Integration

This document describes the multilingual support implementation for all 22 official Indian languages in the ERP system.

## Overview

The multilingual support system provides comprehensive language support for Indian MSMEs, enabling users to interact with the system in their preferred language. This implementation covers:

- All 22 official Indian languages
- Translation loading and caching
- Indian number formatting (lakhs, crores)
- Indian date formatting (DD/MM/YYYY)
- Indian currency formatting (₹#,##,###.##)
- RTL (Right-to-Left) language support
- Voice-enabled languages

## Components

### 1. Language Manager Service

**Location:** `lib/services/ai/language-manager.ts`

The Language Manager is the core service that handles:
- Language switching
- Translation loading and caching
- User preference management
- Language configuration

#### Supported Languages

All 22 official Indian languages are supported:

**Priority Languages (with voice support):**
1. Hindi (हिन्दी) - `hi`
2. English - `en`
3. Bengali (বাংলা) - `bn`
4. Telugu (తెలుగు) - `te`
5. Marathi (मराठी) - `mr`
6. Tamil (தமிழ்) - `ta`
7. Gujarati (ગુજરાતી) - `gu`
8. Urdu (اردو) - `ur` (RTL)
9. Kannada (ಕನ್ನಡ) - `kn`
10. Malayalam (മലയാളം) - `ml`
11. Punjabi (ਪੰਜਾਬੀ) - `pa`

**Additional Languages (text-only):**
12. Odia (ଓଡ଼ିଆ) - `or`
13. Assamese (অসমীয়া) - `as`
14. Maithili (मैथिली) - `mai`
15. Santali (ᱥᱟᱱᱛᱟᱲᱤ) - `sat`
16. Kashmiri (कॉशुर) - `ks` (RTL)
17. Nepali (नेपाली) - `ne`
18. Sindhi (سنڌي) - `sd` (RTL)
19. Dogri (डोगरी) - `doi`
20. Konkani (कोंकणी) - `kok`
21. Manipuri (মৈতৈলোন্) - `mni`
22. Bodo (बड़ो) - `brx`

#### Usage Example

```typescript
import { languageManager } from '@/lib/services/ai/language-manager';

// Switch language
await languageManager.switchLanguage('hi', userId);

// Translate a key
const translated = languageManager.translate('common.save');

// Translate with parameters
const message = languageManager.translate('notifications.lowStockAlert', {
  product: 'Rice'
});

// Format number
const formatted = languageManager.formatNumber(100000); // "1,00,000"

// Format currency
const amount = languageManager.formatCurrency(50000); // "₹50,000"

// Format date
const date = languageManager.formatDate(new Date()); // "09/11/2024"
```

### 2. Indian Locale Formatter

**Location:** `lib/utils/ai/indian-locale-formatter.ts`

Specialized formatter for Indian number, date, and currency formats.

#### Features

- **Indian Number Format:** Lakhs and crores grouping (1,00,000 instead of 100,000)
- **Indian Date Format:** DD/MM/YYYY format
- **Indian Currency:** ₹ symbol with Indian number grouping
- **Number to Words:** Convert numbers to words in English and Hindi
- **Relative Time:** Human-readable time differences
- **File Size Formatting:** Format bytes in Indian number format

#### Usage Example

```typescript
import { indianLocaleFormatter } from '@/lib/utils/ai/indian-locale-formatter';

// Format number in lakhs/crores
indianLocaleFormatter.formatNumber(10000000); // "1,00,00,000"

// Format currency
indianLocaleFormatter.formatCurrency(150000); // "₹1,50,000"

// Format date
indianLocaleFormatter.formatDate(new Date()); // "09/11/2024"

// Format date and time
indianLocaleFormatter.formatDateTime(new Date()); // "09/11/2024 14:30"

// Format time in 12-hour format
indianLocaleFormatter.formatTime12Hour(new Date()); // "2:30 PM"

// Number to words (English)
indianLocaleFormatter.formatNumberInWords(100000, 'en'); // "One Lakh"

// Number to words (Hindi)
indianLocaleFormatter.formatNumberInWords(100000, 'hi'); // "एक लाख"

// Format percentage
indianLocaleFormatter.formatPercentage(18.5); // "18.50%"

// Format file size
indianLocaleFormatter.formatFileSize(1048576); // "1.00 MB"

// Parse Indian formatted number
indianLocaleFormatter.parseNumber("₹1,50,000"); // 150000

// Parse Indian formatted date
indianLocaleFormatter.parseDateString("09/11/2024"); // Date object
```

### 3. Language Selector Component

**Location:** `components/ai/LanguageSelector.tsx`

React component for language selection with three variants:

#### Variants

1. **Dropdown** (default): Compact dropdown with search
2. **Modal**: Full-screen modal with search and filtering
3. **Inline**: Grid layout showing all languages

#### Features

- Search functionality
- RTL language support
- Voice-enabled language indicators
- User preference persistence
- Responsive design
- Dark mode support

#### Usage Example

```tsx
import { LanguageSelector } from '@/components/ai/LanguageSelector';

// Dropdown variant (default)
<LanguageSelector 
  userId={currentUser.id}
  onLanguageChange={(code) => console.log('Language changed to:', code)}
/>

// Modal variant
<LanguageSelector 
  variant="modal"
  userId={currentUser.id}
  showNativeNames={true}
/>

// Inline variant (for settings page)
<LanguageSelector 
  variant="inline"
  userId={currentUser.id}
  className="max-w-4xl"
/>
```

## Translation Files

Translation files are located in the `messages/` directory:

- `messages/en.json` - English (existing)
- `messages/hi-IN.json` - Hindi
- `messages/bn-IN.json` - Bengali
- `messages/te-IN.json` - Telugu
- `messages/ta-IN.json` - Tamil
- `messages/mr-IN.json` - Marathi
- `messages/gu-IN.json` - Gujarati

### Translation File Structure

```json
{
  "common": {
    "save": "सहेजें",
    "cancel": "रद्द करें",
    ...
  },
  "navigation": {
    "dashboard": "डैशबोर्ड",
    ...
  },
  "business": {
    "stock": "स्टॉक",
    "checkStock": "स्टॉक चेक करें",
    ...
  },
  "notifications": {
    "lowStockAlert": "स्टॉक कम है - {{product}} का ऑर्डर करें",
    ...
  }
}
```

### Adding New Translations

1. Create a new JSON file in `messages/` directory (e.g., `messages/or-IN.json` for Odia)
2. Copy the structure from `messages/en.json`
3. Translate all keys to the target language
4. The language manager will automatically load it when the language is selected

## RTL (Right-to-Left) Support

Three languages support RTL:
- Urdu (ur)
- Kashmiri (ks)
- Sindhi (sd)

The system automatically:
- Sets `dir="rtl"` on the document element
- Adjusts component layouts for RTL
- Mirrors UI elements appropriately

## Voice Support

11 priority languages have voice support enabled:
- Hindi, English, Bengali, Telugu, Marathi, Tamil, Gujarati, Urdu, Kannada, Malayalam, Punjabi

Voice support enables:
- Voice input for text fields
- Voice commands
- Text-to-speech output

## Integration with Existing i18n

This implementation works alongside the existing i18n system:

1. **Existing i18n** (`i18n.ts`): Handles Next.js internationalization routing
2. **AI Language Manager**: Handles AI-specific translations and Indian language support

Both systems can coexist and complement each other.

## Best Practices

### 1. Always Use Translation Keys

```typescript
// ❌ Bad
<button>Save</button>

// ✅ Good
<button>{languageManager.translate('common.save')}</button>
```

### 2. Use Indian Formatting for Numbers and Dates

```typescript
// ❌ Bad
<span>{amount.toLocaleString()}</span>

// ✅ Good
<span>{indianLocaleFormatter.formatCurrency(amount)}</span>
```

### 3. Support RTL Languages

```tsx
// ✅ Good
<div dir={langConfig.direction}>
  {content}
</div>
```

### 4. Provide Context in Translations

```json
{
  "notifications": {
    "lowStockAlert": "स्टॉक कम है - {{product}} का ऑर्डर करें"
  }
}
```

## Performance Considerations

1. **Translation Caching**: Translations are cached in memory after first load
2. **Lazy Loading**: Translation files are loaded on-demand
3. **Local Storage**: User preferences are cached in localStorage
4. **Singleton Pattern**: Language manager uses singleton to avoid multiple instances

## Testing

To test multilingual support:

1. **Switch Languages**: Use the LanguageSelector component
2. **Verify Formatting**: Check numbers, dates, and currency display correctly
3. **Test RTL**: Switch to Urdu/Kashmiri/Sindhi and verify layout
4. **Check Translations**: Ensure all UI text is translated
5. **Test Voice**: Verify voice input works for supported languages

## Future Enhancements

1. Add remaining language translation files (Odia, Assamese, etc.)
2. Implement voice support for additional languages
3. Add regional dialect support
4. Implement automatic language detection
5. Add translation management UI for admins
6. Implement translation quality checks

## Requirements Fulfilled

This implementation fulfills the following requirements:

- **Requirement 3.1**: Support for Hindi and English natural language queries
- **Requirement 3.2**: Understanding of common business phrases
- **Requirement 3.3**: Indian number, date, and currency formatting
- **Requirement 13.1**: Multilingual invoice and document generation
- **Requirement 13.2**: Appropriate number and date formats per language
- **Requirement 16.1**: All 22 official Indian languages support

## Support

For issues or questions about multilingual support:
1. Check this documentation
2. Review the code comments in the implementation files
3. Test with the LanguageSelector component
4. Verify translation files are properly formatted

## License

This implementation is part of the DukaaOn ERP system.
