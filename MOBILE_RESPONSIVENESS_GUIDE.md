# Mobile Responsiveness Guide

## Overview

This document describes the mobile-responsive improvements made to the DukaaOn ERP web console.

## Changes Made

### 1. Global CSS Utilities (`app/globals.css`)

Added comprehensive mobile-responsive utilities:

#### Touch Targets (WCAG Compliant)
```css
@media (max-width: 768px) {
  button, .MuiButton-root, .MuiIconButton-root { 
    min-height: 44px !important; 
    min-width: 44px !important; 
  }
  
  input, select, textarea { 
    min-height: 48px !important;
    font-size: 16px !important; /* Prevents iOS zoom on focus */
  }
}
```

#### Mobile-Only Classes
| Class | Effect |
|-------|--------|
| `.mobile-hide` | Hide element on mobile |
| `.mobile-stack` | Stack flex items vertically |
| `.mobile-full-width` | Make element 100% width |
| `.mobile-p-2`, `.mobile-p-3` | Responsive padding |
| `.mobile-text-center` | Center text on mobile |
| `.mobile-table-wrapper` | Horizontal scroll for tables |
| `.mobile-fab` | Fixed FAB positioning |
| `.safe-area-bottom` | Safe area for notched phones |

#### Extra Small Screen Classes (< 480px)
| Class | Effect |
|-------|--------|
| `.hide-on-xs` | Hide on extra small screens |
| `.xs-full-width` | Full width on xs |
| `.xs-stack-buttons` | Stack buttons vertically |

### 2. Responsive Components

#### MobileTableWrapper (`components/common/MobileResponsive.tsx`)
Wraps tables to enable horizontal scrolling on mobile.

```tsx
import MobileTableWrapper from '@/components/common/MobileResponsive';

<MobileTableWrapper minWidth={700}>
  <Table>...</Table>
</MobileTableWrapper>
```

#### ResponsiveCardGrid
Adjusts grid columns based on screen size.

```tsx
import { ResponsiveCardGrid } from '@/components/common/MobileResponsive';

<ResponsiveCardGrid minCardWidth={280}>
  <Card>...</Card>
  <Card>...</Card>
</ResponsiveCardGrid>
```

#### ResponsiveButtonGroup
Stacks buttons vertically on mobile.

```tsx
import { ResponsiveButtonGroup } from '@/components/common/MobileResponsive';

<ResponsiveButtonGroup>
  <Button>Save</Button>
  <Button>Cancel</Button>
</ResponsiveButtonGroup>
```

#### ResponsiveFormRow
Stacks form fields on mobile.

```tsx
import { ResponsiveFormRow } from '@/components/common/MobileResponsive';

<ResponsiveFormRow>
  <TextField label="First Name" />
  <TextField label="Last Name" />
</ResponsiveFormRow>
```

#### ResponsivePageHeader (`components/common/ResponsivePageHeader.tsx`)
Standardized page header with responsive layout.

```tsx
import ResponsivePageHeader from '@/components/common/ResponsivePageHeader';

<ResponsivePageHeader
  title="Sales Orders"
  subtitle="Manage your orders"
  actions={
    <>
      <Button>Refresh</Button>
      <Button>Export</Button>
    </>
  }
/>
```

### 3. Layout Changes

#### ERP Layout (`app/erp/layout.tsx`)
- Responsive padding: `p: { xs: 1.5, sm: 2, md: 3 }`
- Responsive margin-top: `mt: { xs: 7, sm: 8 }`
- Extra bottom padding for mobile FAB: `pb: { xs: 10, md: 3 }`

#### Page Headers
All headers now use:
```tsx
<Box sx={{ 
  display: 'flex', 
  flexDirection: { xs: 'column', sm: 'row' },
  alignItems: { xs: 'stretch', sm: 'center' }, 
  gap: 2 
}}>
```

#### Typography
Responsive font sizes:
```tsx
<Typography sx={{ fontSize: { xs: '1.5rem', md: '2.125rem' } }}>
  Page Title
</Typography>
```

### 4. Table Responsiveness

Tables now:
1. Wrap in `MobileTableWrapper` for horizontal scroll
2. Hide less important columns on mobile:
```tsx
<TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
  Customer
</TableCell>
```
3. Show condensed info in visible columns

### 5. FAB (Floating Action Button) Positioning

```tsx
<Fab sx={{ 
  position: 'fixed', 
  bottom: { xs: 16, md: 24 }, 
  right: { xs: 16, md: 24 },
  zIndex: 1000
}}>
```

## Testing Checklist

- [ ] Test on iPhone SE (375x667)
- [ ] Test on iPhone 12/13 (390x844)
- [ ] Test on iPad (768x1024)
- [ ] Test on Android phones
- [ ] Verify touch targets are 44x44px minimum
- [ ] Verify no horizontal scroll on page level
- [ ] Verify tables scroll horizontally
- [ ] Verify forms are usable on small screens
- [ ] Verify FAB is accessible with bottom navigation

## Breakpoints Reference

| Breakpoint | Size | Description |
|------------|------|-------------|
| `xs` | 0-599px | Mobile phones |
| `sm` | 600-899px | Large phones, small tablets |
| `md` | 900-1199px | Tablets |
| `lg` | 1200-1535px | Desktops |
| `xl` | 1536px+ | Large desktops |

## Using sx Prop for Responsiveness

```tsx
// Object syntax
sx={{ 
  padding: { xs: 1, sm: 2, md: 3 },
  display: { xs: 'none', md: 'block' }
}}

// This means:
// - xs (0-599px): padding: 8px, display: none
// - sm (600-899px): padding: 16px
// - md (900px+): padding: 24px, display: block
```

## Best Practices

1. **Mobile-First**: Design for mobile first, then enhance for larger screens
2. **Touch Targets**: Minimum 44x44px for all interactive elements
3. **Font Size**: Minimum 16px for inputs to prevent iOS zoom
4. **Spacing**: Use responsive spacing `{ xs: 1, md: 2 }`
5. **Tables**: Always wrap in MobileTableWrapper
6. **Headers**: Use ResponsivePageHeader component
7. **Buttons**: Stack vertically on mobile using ResponsiveButtonGroup
8. **Forms**: Stack fields using ResponsiveFormRow

## Files Modified

| File | Changes |
|------|---------|
| `app/globals.css` | Added 250+ lines of mobile utilities |
| `app/erp/layout.tsx` | Responsive padding and margins |
| `app/erp/page.tsx` | Responsive header, FAB positioning |
| `app/erp/sales/orders/page.tsx` | Table wrapper, hidden columns |
| `app/erp/sales/customers/page.tsx` | Table wrapper, stacked header |
| `app/erp/sales/invoices/page.tsx` | Table wrapper, hidden columns, scrollable tabs, responsive header |
| `app/erp/inventory/products/page.tsx` | Table wrapper, hidden columns, responsive header |
| `app/erp/purchase/orders/page.tsx` | Table wrapper, stacked header, responsive FAB |
| `app/erp/purchase/suppliers/page.tsx` | Table wrapper, hidden columns, responsive header |
| `app/erp/purchase/rfq/page.tsx` | Table wrapper, hidden columns, responsive header |
| `app/erp/accounting/payments/page.tsx` | Table wrapper, hidden columns, responsive header |
| `app/erp/accounting/expenses/page.tsx` | Table wrapper, hidden columns, responsive header |
| `app/erp/accounting/quotations/page.tsx` | Table wrapper, hidden columns, responsive header |
| `app/erp/sales/invoices/create/page.tsx` | Responsive header, stepper |
| `app/settings/page.tsx` | Responsive header, full-width button on mobile |
| `app/wholesaler/orders/page.tsx` | Responsive header, tabs, action buttons |
| `app/wholesaler/products/page.tsx` | Responsive header, FAB, product grid |
| `app/wholesaler/customers/page.tsx` | Table wrapper, hidden columns, responsive header |
| `components/common/MobileResponsive.tsx` | New responsive components |
| `components/common/ResponsivePageHeader.tsx` | Reusable header component |

## All Major Pages Updated ✅

The following major pages have been made mobile-responsive:
- All ERP Sales pages (orders, customers, invoices)
- All ERP Purchase pages (orders, suppliers, RFQ)
- All ERP Accounting pages (payments, expenses, quotations)
- All ERP Inventory pages (products)
- Key Wholesaler pages (orders, products, customers)
- Settings page

## How to Update a Page

1. Add import: `import MobileTableWrapper from '@/components/common/MobileResponsive'`
2. Update header Box:
   ```tsx
   <Box sx={{ 
     display: 'flex', 
     flexDirection: { xs: 'column', sm: 'row' },
     justifyContent: 'space-between', 
     alignItems: { xs: 'stretch', sm: 'center' }, 
     gap: 2,
     mb: 3 
   }}>
   ```
3. Update padding: `sx={{ p: { xs: 1.5, sm: 2, md: 3 } }}`
4. Wrap tables: `<MobileTableWrapper minWidth={700}>...</MobileTableWrapper>`
5. Hide less important columns: `sx={{ display: { xs: 'none', sm: 'table-cell' } }}`
6. Update FAB: `bottom: { xs: 16, md: 24 }, right: { xs: 16, md: 24 }`
7. Make tabs scrollable:
   ```tsx
   <Tabs 
     variant="scrollable"
     scrollButtons="auto"
     sx={{
       '& .MuiTab-root': {
         fontSize: { xs: '0.75rem', sm: '0.875rem' },
         minWidth: { xs: 'auto', sm: 90 }
       }
     }}
   >
   ```

---

**Last Updated**: 2026-01-26

