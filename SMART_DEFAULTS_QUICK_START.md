# Smart Defaults and Auto-Fill - Quick Start Guide

## Overview

The Smart Defaults and Auto-Fill system helps users work faster by automatically suggesting and filling data based on their behavior patterns and customer history. This guide will help you get started quickly.

## Quick Setup

### 1. Database Migration

Run the migration to create the required table:

```sql
CREATE TABLE user_behavior_patterns (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  context VARCHAR(50) NOT NULL,
  field VARCHAR(50) NOT NULL,
  value JSONB NOT NULL,
  frequency INTEGER DEFAULT 1,
  last_used TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_user_behavior_patterns_user ON user_behavior_patterns(user_id);
CREATE INDEX idx_user_behavior_patterns_context ON user_behavior_patterns(context, field);
CREATE INDEX idx_user_behavior_patterns_frequency ON user_behavior_patterns(frequency DESC);
```

### 2. Import Components

```tsx
import {
  CustomerAutoComplete,
  ProductSuggestions,
  TransactionAutoFill,
  GSTRateAutoFill,
  AutoCalculateTotals
} from '@/components/ai';
```

## Common Use Cases

### Use Case 1: Invoice Creation with Auto-Fill

```tsx
'use client';

import { useState } from 'react';
import {
  CustomerAutoComplete,
  TransactionAutoFill,
  ProductSuggestions,
  AutoCalculateTotals
} from '@/components/ai';

export default function CreateInvoice() {
  const [customerId, setCustomerId] = useState('');
  const [items, setItems] = useState([]);

  return (
    <div className="max-w-4xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-6">Create Invoice</h1>

      {/* Step 1: Select Customer */}
      <div className="mb-6">
        <label className="block text-sm font-medium mb-2">
          Customer
        </label>
        <CustomerAutoComplete
          onSelect={(customer) => {
            setCustomerId(customer.id);
            console.log('Customer selected:', customer);
          }}
          placeholder="Search by name or phone..."
        />
      </div>

      {/* Step 2: Auto-Fill Suggestion */}
      {customerId && (
        <div className="mb-6">
          <TransactionAutoFill
            customerId={customerId}
            onAutoFill={(data) => {
              console.log('Auto-fill data:', data);
              // Populate form fields
              if (data.products) {
                setItems(data.products.map(p => ({
                  productId: p.id,
                  productName: p.name,
                  quantity: 1,
                  price: p.price,
                  gstRate: 18,
                  total: p.price
                })));
              }
            }}
          />
        </div>
      )}

      {/* Step 3: Product Suggestions */}
      {customerId && (
        <div className="mb-6">
          <ProductSuggestions
            customerId={customerId}
            context="invoice"
            onSelect={(product) => {
              setItems([...items, {
                productId: product.id,
                productName: product.name,
                quantity: 1,
                price: product.price,
                gstRate: 18,
                total: product.price
              }]);
            }}
            selectedProductIds={items.map(i => i.productId)}
          />
        </div>
      )}

      {/* Step 4: Auto-Calculate Totals */}
      {items.length > 0 && (
        <AutoCalculateTotals
          items={items}
          discount={0}
          isInterstate={false}
        />
      )}
    </div>
  );
}
```

### Use Case 2: Quick Customer Search

```tsx
import { CustomerAutoComplete } from '@/components/ai';

function CustomerSearch() {
  return (
    <CustomerAutoComplete
      onSelect={(customer) => {
        // Navigate to customer details
        router.push(`/customers/${customer.id}`);
      }}
      placeholder="Search customer..."
    />
  );
}
```

### Use Case 3: Product Suggestions in Quotation

```tsx
import { CompactProductSuggestions } from '@/components/ai';

function QuotationForm({ customerId }) {
  return (
    <div>
      <h3>Frequently Purchased Products</h3>
      <CompactProductSuggestions
        customerId={customerId}
        onSelect={(product) => {
          addToQuotation(product);
        }}
        maxSuggestions={5}
      />
    </div>
  );
}
```

### Use Case 4: GST Rate Auto-Fill

```tsx
import { GSTRateAutoFill } from '@/components/ai';

function ProductForm() {
  const [hsnCode, setHsnCode] = useState('');
  const [gstRate, setGstRate] = useState(0);

  return (
    <div>
      <input
        type="text"
        value={hsnCode}
        onChange={(e) => setHsnCode(e.target.value)}
        placeholder="Enter HSN Code"
      />

      <GSTRateAutoFill
        hsnCode={hsnCode}
        onRateFound={(rate) => {
          setGstRate(rate);
          console.log('GST Rate:', rate);
        }}
      />

      <input
        type="number"
        value={gstRate}
        onChange={(e) => setGstRate(Number(e.target.value))}
        placeholder="GST Rate %"
      />
    </div>
  );
}
```

## Service API Usage

### Customer Suggestions

```typescript
import { getSmartDefaultsService } from '@/lib/services/ai/smart-defaults';

const smartDefaults = getSmartDefaultsService();

// Search customers
const customers = await smartDefaults.suggestCustomer('john', 5);

customers.forEach(customer => {
  console.log(`${customer.name} - ${customer.matchScore * 100}% match`);
  console.log(`Reason: ${customer.matchReason}`);
});
```

### Product Suggestions

```typescript
// Get product suggestions for a customer
const products = await smartDefaults.suggestProducts(
  'customer-123',
  'invoice',
  10
);

products.forEach(product => {
  console.log(`${product.name} - ${product.matchReason}`);
});
```

### Transaction Auto-Fill

```typescript
// Get complete transaction data
const autoFillData = await smartDefaults.autoFillTransaction('customer-123');

console.log('Customer:', autoFillData.customer);
console.log('Products:', autoFillData.products);
console.log('Payment Terms:', autoFillData.paymentTerms);
console.log('Discount:', autoFillData.discount);
```

### GST Rate Lookup

```typescript
// Get GST rate from HSN code
const gstRate = await smartDefaults.autoFillGSTRate('8517');
console.log('GST Rate:', gstRate); // 18
```

### Learn from User Behavior

```typescript
// Remember frequently used values
await smartDefaults.rememberFrequentValue(
  'user-123',
  'invoice',
  'payment_terms',
  30
);

// Get frequent values
const frequentTerms = await smartDefaults.getFrequentValues(
  'user-123',
  'invoice',
  'payment_terms',
  5
);
```

## Features

### ✅ Customer Auto-Complete
- Fuzzy search by name, phone, or email
- Handles typos and partial inputs
- Shows match confidence scores
- Keyboard navigation support
- Recent customers prioritized

### ✅ Product Suggestions
- Based on customer purchase history
- Frequently bought together analysis
- Stock availability checking
- Context-aware (invoice, quotation, etc.)
- Compact and full layouts available

### ✅ Transaction Auto-Fill
- Remembers last 10 transactions
- Auto-fills payment terms
- Suggests discount rates
- Recommends shipping method
- One-click form population

### ✅ GST Rate Auto-Fill
- Comprehensive HSN-to-GST mapping
- Automatic rate lookup
- Fallback to chapter-level rates
- Manual override supported

### ✅ Auto-Calculate Totals
- Real-time calculation
- CGST/SGST for intrastate
- IGST for interstate
- Discount handling
- Indian number formatting

## Tips for Best Results

### 1. Build Purchase History
The system learns from transactions. More history = better suggestions.

### 2. Use Consistent Data
Keep customer names and phone numbers consistent for better matching.

### 3. Update HSN Codes
Ensure products have correct HSN codes for accurate GST rates.

### 4. Review Suggestions
Always review auto-filled data before saving.

### 5. Provide Feedback
The system improves based on which suggestions you accept.

## Keyboard Shortcuts

When using Customer Auto-Complete:
- `↓` - Move to next suggestion
- `↑` - Move to previous suggestion
- `Enter` - Select highlighted suggestion
- `Esc` - Close suggestions dropdown

## Mobile Support

All components are mobile-optimized:
- Touch-friendly targets (48px minimum)
- Responsive layouts
- Swipe gestures supported
- Works offline (with cached data)

## Performance Tips

### 1. Debouncing
Search automatically debounces (300ms) to reduce API calls.

### 2. Caching
Frequent values are cached for 5 minutes.

### 3. Lazy Loading
Components load data only when needed.

### 4. Pagination
Large result sets are automatically paginated.

## Troubleshooting

### No suggestions appearing?
- Check if customer has purchase history
- Verify minimum input length (2 characters)
- Check browser console for errors

### Slow performance?
- Add database indexes (see setup section)
- Reduce result limit
- Enable caching

### Wrong GST rates?
- Update HSN-to-GST mapping
- Verify HSN code format
- Check for recent rate changes

## Next Steps

1. **Explore Advanced Features**
   - Read the full documentation: `lib/services/ai/SMART_DEFAULTS_README.md`
   - Check integration examples
   - Review API reference

2. **Customize Behavior**
   - Adjust match scoring weights
   - Add custom GST rate mappings
   - Configure caching strategy

3. **Monitor Usage**
   - Track suggestion acceptance rates
   - Analyze user behavior patterns
   - Optimize based on metrics

## Support

Need help?
- Check the full README: `lib/services/ai/SMART_DEFAULTS_README.md`
- Review code examples in components
- Contact development team

## Version

Current Version: 1.0.0

Last Updated: 2024
