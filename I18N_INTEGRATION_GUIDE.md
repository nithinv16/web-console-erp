# i18n Integration Guide for Existing Components

## Quick Integration Steps

### Step 1: Add 'use client' Directive

If your component uses hooks, add the directive at the top:

```tsx
'use client';

import { useTranslations } from '@/hooks/useTranslations';
// ... rest of imports
```

### Step 2: Import Translation Hook

```tsx
import { useTranslations } from '@/hooks/useTranslations';
```

### Step 3: Use Translations in Component

```tsx
export default function MyComponent() {
  const t = useTranslations('common'); // or 'inventory', 'sales', etc.
  
  return (
    <button>{t('save')}</button>
  );
}
```

## Component-by-Component Migration

### Navigation Components

**Before:**
```tsx
<MenuItem>Dashboard</MenuItem>
<MenuItem>Inventory</MenuItem>
<MenuItem>Sales</MenuItem>
```

**After:**
```tsx
'use client';
import { useTranslations } from '@/hooks/useTranslations';

export default function Navigation() {
  const t = useTranslations('navigation');
  
  return (
    <>
      <MenuItem>{t('dashboard')}</MenuItem>
      <MenuItem>{t('inventory')}</MenuItem>
      <MenuItem>{t('sales')}</MenuItem>
    </>
  );
}
```

### Form Components

**Before:**
```tsx
<TextField label="Product Name" />
<TextField label="SKU" />
<Button>Save</Button>
<Button>Cancel</Button>
```

**After:**
```tsx
'use client';
import { useTranslations } from '@/hooks/useTranslations';

export default function ProductForm() {
  const tInventory = useTranslations('inventory');
  const tCommon = useTranslations('common');
  
  return (
    <>
      <TextField label={tInventory('name')} />
      <TextField label={tInventory('sku')} />
      <Button>{tCommon('save')}</Button>
      <Button>{tCommon('cancel')}</Button>
    </>
  );
}
```

### Table Headers

**Before:**
```tsx
<TableHead>
  <TableRow>
    <TableCell>Product Name</TableCell>
    <TableCell>SKU</TableCell>
    <TableCell>Stock Level</TableCell>
    <TableCell>Actions</TableCell>
  </TableRow>
</TableHead>
```

**After:**
```tsx
'use client';
import { useTranslations } from '@/hooks/useTranslations';

export default function ProductTable() {
  const tInventory = useTranslations('inventory');
  const tCommon = useTranslations('common');
  
  return (
    <TableHead>
      <TableRow>
        <TableCell>{tInventory('name')}</TableCell>
        <TableCell>{tInventory('sku')}</TableCell>
        <TableCell>{tInventory('stockLevel')}</TableCell>
        <TableCell>{tCommon('actions')}</TableCell>
      </TableRow>
    </TableHead>
  );
}
```

### Status Badges

**Before:**
```tsx
<Chip label="Active" color="success" />
<Chip label="Inactive" color="default" />
```

**After:**
```tsx
'use client';
import { useTranslations } from '@/hooks/useTranslations';

export default function StatusBadge({ status }: { status: string }) {
  const t = useTranslations('common');
  
  return (
    <Chip 
      label={t(status.toLowerCase())} 
      color={status === 'active' ? 'success' : 'default'} 
    />
  );
}
```

### Dialog/Modal Components

**Before:**
```tsx
<Dialog>
  <DialogTitle>Delete Product</DialogTitle>
  <DialogContent>
    Are you sure you want to delete this product?
  </DialogContent>
  <DialogActions>
    <Button>Cancel</Button>
    <Button color="error">Delete</Button>
  </DialogActions>
</Dialog>
```

**After:**
```tsx
'use client';
import { useTranslations } from '@/hooks/useTranslations';

export default function DeleteDialog() {
  const tCommon = useTranslations('common');
  const tMessages = useTranslations('messages');
  
  return (
    <Dialog>
      <DialogTitle>{tCommon('delete')} {tInventory('product')}</DialogTitle>
      <DialogContent>
        {tMessages('deleteConfirm')}
      </DialogContent>
      <DialogActions>
        <Button>{tCommon('cancel')}</Button>
        <Button color="error">{tCommon('delete')}</Button>
      </DialogActions>
    </Dialog>
  );
}
```

## Adding Language Selector to Layout

### In Main Layout

```tsx
// app/layout.tsx or components/layout/MainLayout.tsx
import LanguageSelector from '@/components/common/LanguageSelector';

export default function MainLayout({ children }) {
  return (
    <AppBar position="static">
      <Toolbar>
        {/* Logo and navigation */}
        <Box sx={{ flexGrow: 1 }} />
        
        {/* Add language selector */}
        <LanguageSelector />
        
        {/* User menu */}
      </Toolbar>
    </AppBar>
  );
}
```

### In Settings Page

```tsx
// app/settings/page.tsx
import LanguageSelector from '@/components/common/LanguageSelector';

export default function SettingsPage() {
  const t = useTranslations('settings');
  
  return (
    <Box>
      <Typography variant="h6">{t('language')}</Typography>
      <LanguageSelector />
    </Box>
  );
}
```

## Formatting Numbers and Dates

### Currency Formatting

```tsx
import { useFormatter } from '@/hooks/useTranslations';

export default function PriceDisplay({ price }: { price: number }) {
  const format = useFormatter();
  
  return (
    <Typography>
      {format.number(price, { style: 'currency', currency: 'USD' })}
    </Typography>
  );
}
```

### Date Formatting

```tsx
import { useFormatter } from '@/hooks/useTranslations';

export default function DateDisplay({ date }: { date: Date }) {
  const format = useFormatter();
  
  return (
    <Typography>
      {format.dateTime(date, { dateStyle: 'long' })}
    </Typography>
  );
}
```

### Using Helper Functions

```tsx
import { formatCurrency, formatDate } from '@/lib/utils/i18n-helpers';
import { useLocale } from '@/hooks/useTranslations';

export default function OrderSummary({ total, orderDate }) {
  const locale = useLocale();
  
  return (
    <Box>
      <Typography>Total: {formatCurrency(total, locale, 'USD')}</Typography>
      <Typography>Date: {formatDate(orderDate, locale)}</Typography>
    </Box>
  );
}
```

## Handling Dynamic Content

### With Variables

```tsx
// In translation file:
// "itemsSelected": "{count} items selected"

const t = useTranslations('common');
const selectedCount = 5;

<Typography>{t('itemsSelected', { count: selectedCount })}</Typography>
```

### Conditional Text

```tsx
const t = useTranslations('sales');
const status = 'confirmed';

<Chip label={t(status)} />
```

## Testing Translated Components

### Manual Testing Checklist

- [ ] Switch to each language
- [ ] Verify all text is translated
- [ ] Check layout doesn't break
- [ ] Test RTL layout for Arabic
- [ ] Verify numbers and dates format correctly
- [ ] Check form validation messages

### Component Test Example

```tsx
import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

const messages = {
  common: {
    save: 'Save',
    cancel: 'Cancel',
  },
};

test('renders translated button', () => {
  const { getByText } = render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <MyComponent />
    </NextIntlClientProvider>
  );
  
  expect(getByText('Save')).toBeInTheDocument();
});
```

## Common Patterns

### Multiple Namespaces

```tsx
const tCommon = useTranslations('common');
const tInventory = useTranslations('inventory');
const tMessages = useTranslations('messages');

// Use different namespaces as needed
```

### Reusable Translation Component

```tsx
'use client';
import { useTranslations } from '@/hooks/useTranslations';

export function T({ 
  namespace, 
  key, 
  values 
}: { 
  namespace: string; 
  key: string; 
  values?: Record<string, any> 
}) {
  const t = useTranslations(namespace);
  return <>{t(key, values)}</>;
}

// Usage:
<T namespace="common" key="save" />
```

### Translation with Fallback

```tsx
function getTranslation(key: string, fallback: string) {
  try {
    return t(key);
  } catch {
    return fallback;
  }
}
```

## Migration Priority

### High Priority (User-Facing)
1. Navigation menus
2. Button labels
3. Form labels
4. Table headers
5. Status messages

### Medium Priority
1. Tooltips
2. Help text
3. Placeholder text
4. Error messages

### Low Priority
1. Developer tools
2. Debug messages
3. Console logs

## Troubleshooting

### Translation Key Not Found

**Problem:** Text shows as key instead of translation

**Solution:**
1. Check if key exists in `messages/{locale}.json`
2. Verify namespace is correct
3. Ensure translation file is properly formatted JSON

### Component Not Re-rendering on Language Change

**Problem:** Text doesn't update when language changes

**Solution:**
1. Add `'use client'` directive
2. Ensure component is inside `NextIntlClientProvider`
3. Check if using hooks correctly

### RTL Layout Issues

**Problem:** Layout breaks in Arabic

**Solution:**
1. Use flexbox instead of absolute positioning
2. Use `start`/`end` instead of `left`/`right`
3. Test with Arabic language enabled
4. Use Material-UI's RTL support

## Best Practices

1. **Always use translation keys** - Never hardcode text
2. **Use appropriate namespaces** - Organize by feature
3. **Keep keys descriptive** - Use clear, meaningful names
4. **Test all languages** - Don't just test English
5. **Handle missing translations** - Provide fallbacks
6. **Use variables for dynamic content** - Don't concatenate strings
7. **Format numbers and dates** - Use locale-aware formatting
8. **Consider text length** - Translations may be longer/shorter

## Resources

- [Full Documentation](./I18N_IMPLEMENTATION_README.md)
- [Quick Start Guide](./I18N_QUICK_START.md)
- [Example Component](./components/examples/I18nExampleComponent.tsx)
- [Helper Functions](./lib/utils/i18n-helpers.ts)

## Need Help?

1. Check the example component: `components/examples/I18nExampleComponent.tsx`
2. Review translation files: `messages/*.json`
3. Consult the full documentation
4. Contact the development team
