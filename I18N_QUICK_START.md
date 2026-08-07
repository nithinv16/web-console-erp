# Internationalization (i18n) Quick Start Guide

## 🚀 Quick Start

### 1. Using Translations in Components

```tsx
'use client';

import { useTranslations } from '@/hooks/useTranslations';

export default function MyComponent() {
  const t = useTranslations('common');
  
  return <button>{t('save')}</button>;
}
```

### 2. Adding Language Selector

```tsx
import LanguageSelector from '@/components/common/LanguageSelector';

// Add to your navigation or header
<LanguageSelector />
```

### 3. Supported Languages

- 🇬🇧 English (en) - Default
- 🇮🇳 Hindi (hi)
- 🇪🇸 Spanish (es)
- 🇫🇷 French (fr)
- 🇸🇦 Arabic (ar) - RTL supported
- 🇨🇳 Chinese (zh)

## 📝 Common Translation Keys

### Common Actions
```tsx
const t = useTranslations('common');

t('save')      // Save
t('cancel')    // Cancel
t('delete')    // Delete
t('edit')      // Edit
t('add')       // Add
t('search')    // Search
t('filter')    // Filter
```

### Navigation
```tsx
const t = useTranslations('navigation');

t('dashboard')   // Dashboard
t('inventory')   // Inventory
t('sales')       // Sales
t('purchase')    // Purchase
t('finance')     // Finance
```

### Inventory
```tsx
const t = useTranslations('inventory');

t('products')        // Products
t('addProduct')      // Add Product
t('stockLevel')      // Stock Level
t('warehouse')       // Warehouse
```

## 🔧 Advanced Usage

### Multiple Namespaces
```tsx
const tCommon = useTranslations('common');
const tInventory = useTranslations('inventory');

<div>
  <h1>{tInventory('title')}</h1>
  <button>{tCommon('save')}</button>
</div>
```

### With Variables
```tsx
// In translation file:
// "welcome": "Welcome, {name}!"

t('welcome', { name: 'John' })
// Output: "Welcome, John!"
```

### Date Formatting
```tsx
import { useFormatter } from '@/hooks/useTranslations';

const format = useFormatter();
const date = new Date();

format.dateTime(date, { dateStyle: 'long' })
```

### Number Formatting
```tsx
const format = useFormatter();
const price = 1234.56;

format.number(price, { 
  style: 'currency', 
  currency: 'USD' 
})
```

## 🌐 URL Structure

- English: `/dashboard`
- Hindi: `/hi/dashboard`
- Spanish: `/es/dashboard`
- French: `/fr/dashboard`
- Arabic: `/ar/dashboard`
- Chinese: `/zh/dashboard`

## ✅ Checklist for New Components

- [ ] Import `useTranslations` hook
- [ ] Replace hardcoded text with translation keys
- [ ] Use appropriate namespace
- [ ] Test with different languages
- [ ] Verify RTL layout for Arabic

## 🎯 Translation Namespaces

| Namespace | Use For |
|-----------|---------|
| `common` | Buttons, labels, common UI |
| `navigation` | Menu items, navigation |
| `auth` | Login, authentication |
| `inventory` | Inventory management |
| `sales` | Sales orders, quotations |
| `purchase` | Purchase orders, suppliers |
| `finance` | Accounting, invoices |
| `reports` | Reports and analytics |
| `settings` | Settings and configuration |
| `validation` | Form validation messages |
| `messages` | System notifications |

## 🐛 Common Issues

### Translation Not Showing?
1. Check if key exists in `messages/{locale}.json`
2. Verify namespace is correct
3. Ensure component has `'use client'` directive

### Language Not Switching?
1. Clear browser cache
2. Check middleware configuration
3. Verify locale is in supported list

## 📚 Full Documentation

See [I18N_IMPLEMENTATION_README.md](./I18N_IMPLEMENTATION_README.md) for complete documentation.
