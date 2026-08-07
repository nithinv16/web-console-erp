# Smart Defaults and Auto-Fill System

## Overview

The Smart Defaults and Auto-Fill system provides intelligent suggestions and automatic data population based on user behavior patterns, customer history, and frequently used values. This system significantly reduces data entry time and improves accuracy by learning from past transactions.

**Requirements Implemented:** 20.1, 20.2, 20.3, 20.4, 20.5, 20.6

## Features

### 1. Customer Auto-Complete (Requirement 20.1, 20.3)

Intelligent customer search with fuzzy matching that handles typos and partial inputs.

**Features:**
- Fuzzy search by name, phone, or email
- Levenshtein distance algorithm for typo tolerance
- Recent customers prioritized
- Auto-fill customer details on selection
- Real-time search with debouncing
- Keyboard navigation support

**Usage:**
```tsx
import { CustomerAutoComplete } from '@/components/ai';

<CustomerAutoComplete
  onSelect={(customer) => {
    console.log('Selected:', customer);
    // Auto-fill customer details
  }}
  placeholder="Search customer by name or phone..."
/>
```

### 2. Product Suggestions (Requirement 20.2, 20.4)

Suggests products based on customer purchase history and frequently bought together patterns.

**Features:**
- Customer-specific product recommendations
- Frequently purchased products highlighted
- Frequently bought together analysis
- Stock availability checking
- Context-aware suggestions (invoice, quotation, etc.)

**Usage:**
```tsx
import { ProductSuggestions, CompactProductSuggestions } from '@/components/ai';

// Full layout
<ProductSuggestions
  customerId="customer-123"
  context="invoice"
  onSelect={(product) => {
    console.log('Selected product:', product);
  }}
  selectedProductIds={['prod-1', 'prod-2']}
/>

// Compact layout
<CompactProductSuggestions
  customerId="customer-123"
  onSelect={(product) => addToCart(product)}
  maxSuggestions={5}
/>
```

### 3. Transaction Auto-Fill (Requirement 20.5, 20.6)

Automatically fills transaction data based on customer's last 10 transactions.

**Features:**
- Remember last 10 transactions per customer
- Auto-fill payment terms
- Auto-fill discount rates
- Suggest shipping method
- Auto-calculate totals and taxes
- GST rate auto-fill from HSN codes

**Usage:**
```tsx
import { 
  TransactionAutoFill, 
  GSTRateAutoFill, 
  AutoCalculateTotals 
} from '@/components/ai';

// Transaction auto-fill
<TransactionAutoFill
  customerId="customer-123"
  onAutoFill={(data) => {
    // data contains customer, products, payment terms, discount, etc.
    populateForm(data);
  }}
/>

// GST rate auto-fill
<GSTRateAutoFill
  hsnCode="8517"
  onRateFound={(rate) => setGSTRate(rate)}
/>

// Auto-calculate totals
<AutoCalculateTotals
  items={transactionItems}
  discount={5}
  isInterstate={false}
/>
```

## Service API

### SmartDefaultsService

The core service that powers all smart defaults functionality.

#### Customer Suggestions

```typescript
const smartDefaults = getSmartDefaultsService();

// Suggest customers with fuzzy matching
const customers = await smartDefaults.suggestCustomer('john', 5);
// Returns: CustomerSuggestion[]
```

#### Product Suggestions

```typescript
// Get product suggestions for a customer
const products = await smartDefaults.suggestProducts(
  'customer-123',
  'invoice',
  10
);
// Returns: ProductSuggestion[]
```

#### Transaction Auto-Fill

```typescript
// Get auto-fill data for a transaction
const autoFillData = await smartDefaults.autoFillTransaction('customer-123');
// Returns: AutoFillData with customer, products, payment terms, etc.
```

#### GST Rate Auto-Fill

```typescript
// Get GST rate from HSN code
const gstRate = await smartDefaults.autoFillGSTRate('8517');
// Returns: number (e.g., 18)
```

#### User Behavior Learning

```typescript
// Remember frequently used values
await smartDefaults.rememberFrequentValue(
  'user-123',
  'invoice',
  'payment_terms',
  30
);

// Get frequent values
const frequentValues = await smartDefaults.getFrequentValues(
  'user-123',
  'invoice',
  'payment_terms',
  5
);
```

#### Payment Terms Suggestions

```typescript
// Suggest payment terms based on customer type
const terms = await smartDefaults.suggestPaymentTerms('customer-123');
// Returns: { days: 30, discount: 2, reasoning: '...' }
```

## Database Schema

The system requires the following database table:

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

## Fuzzy Matching Algorithm

The system uses Levenshtein distance for fuzzy matching:

**Match Scoring:**
- Exact match: 1.0
- Starts with: 0.8
- Contains: 0.6
- Levenshtein distance ≤ 1: 0.6
- Levenshtein distance ≤ 2: 0.4

**Example:**
```typescript
Input: "john"
Matches:
- "John Doe" → 0.8 (starts with)
- "Johnny Smith" → 0.6 (contains)
- "Jon Doe" → 0.6 (Levenshtein distance = 1)
```

## GST Rate Mapping

The system includes comprehensive HSN-to-GST rate mapping:

```typescript
const gstRates = {
  '0401': 0,    // Milk
  '1001': 0,    // Wheat
  '1006': 0,    // Rice
  '2106': 18,   // Food preparations
  '8517': 18,   // Telephones
  '8528': 28,   // Television
  '8703': 28,   // Motor cars
  // ... more mappings
};
```

**Fallback Logic:**
1. Try exact HSN code match
2. Try first 4 digits
3. Try first 2 digits (chapter level)
4. Default to 18%

## Auto-Calculate Totals

The system automatically calculates:

1. **Subtotal:** Sum of all item amounts
2. **Discount:** Percentage-based discount
3. **Taxable Amount:** Subtotal - Discount
4. **GST:**
   - Interstate: IGST (full rate)
   - Intrastate: CGST + SGST (half rate each)
5. **Total:** Taxable Amount + GST

**Formula:**
```
Subtotal = Σ(quantity × price)
Discount Amount = Subtotal × (discount% / 100)
Taxable Amount = Subtotal - Discount Amount
GST = Taxable Amount × (gst_rate / 100)
Total = Taxable Amount + GST
```

## Performance Optimization

### Caching

The service implements intelligent caching:

```typescript
private patternCache: Map<string, FrequentPattern[]> = new Map();
private cacheExpiry = 5 * 60 * 1000; // 5 minutes
```

**Cache Strategy:**
- Frequent values cached for 5 minutes
- Cache invalidated on new pattern insertion
- Per-user cache keys

### Debouncing

Customer search uses 300ms debouncing to reduce API calls:

```typescript
debounceTimer.current = setTimeout(() => {
  searchCustomers(value);
}, 300);
```

## Integration Examples

### Invoice Creation Form

```tsx
import { 
  CustomerAutoComplete, 
  ProductSuggestions,
  TransactionAutoFill,
  AutoCalculateTotals 
} from '@/components/ai';

function InvoiceForm() {
  const [customerId, setCustomerId] = useState('');
  const [items, setItems] = useState([]);

  return (
    <div>
      {/* Customer Selection */}
      <CustomerAutoComplete
        onSelect={(customer) => {
          setCustomerId(customer.id);
          // Auto-fill customer details
        }}
      />

      {/* Auto-Fill Suggestion */}
      {customerId && (
        <TransactionAutoFill
          customerId={customerId}
          onAutoFill={(data) => {
            // Populate form with auto-fill data
            setItems(data.products || []);
          }}
        />
      )}

      {/* Product Suggestions */}
      {customerId && (
        <ProductSuggestions
          customerId={customerId}
          context="invoice"
          onSelect={(product) => {
            setItems([...items, product]);
          }}
          selectedProductIds={items.map(i => i.id)}
        />
      )}

      {/* Auto-Calculate Totals */}
      {items.length > 0 && (
        <AutoCalculateTotals
          items={items}
          discount={5}
          isInterstate={false}
        />
      )}
    </div>
  );
}
```

### Quotation Form

```tsx
function QuotationForm() {
  const [customerId, setCustomerId] = useState('');

  return (
    <div>
      <CustomerAutoComplete
        onSelect={(customer) => setCustomerId(customer.id)}
      />

      {customerId && (
        <CompactProductSuggestions
          customerId={customerId}
          onSelect={(product) => addToQuotation(product)}
          maxSuggestions={5}
        />
      )}
    </div>
  );
}
```

## Best Practices

### 1. Always Provide Feedback

Show loading states and confirmation when auto-fill is applied:

```tsx
{isLoading && <LoadingSpinner />}
{autoFilled && <SuccessMessage />}
```

### 2. Allow Manual Override

Users should always be able to modify auto-filled data:

```tsx
<input
  value={autoFilledValue}
  onChange={(e) => setManualValue(e.target.value)}
/>
```

### 3. Show Match Confidence

Display match scores to help users understand suggestions:

```tsx
<span className="match-score">
  {Math.round(customer.matchScore * 100)}% match
</span>
```

### 4. Keyboard Navigation

Support keyboard shortcuts for power users:

```tsx
onKeyDown={(e) => {
  if (e.key === 'ArrowDown') selectNext();
  if (e.key === 'Enter') confirmSelection();
}}
```

### 5. Mobile Optimization

Ensure components work well on mobile devices:

```tsx
<div className="touch-target-48">
  {/* Minimum 48px touch targets */}
</div>
```

## Troubleshooting

### Issue: Suggestions not appearing

**Solution:**
1. Check if customer has purchase history
2. Verify database connection
3. Check console for errors
4. Ensure minimum input length (2 characters)

### Issue: Slow search performance

**Solution:**
1. Add database indexes on customer name and phone
2. Increase debounce delay
3. Reduce result limit
4. Enable caching

### Issue: Incorrect GST rates

**Solution:**
1. Update HSN-to-GST rate mapping
2. Verify HSN code format
3. Check for recent GST rate changes
4. Add custom rate overrides

## Future Enhancements

1. **Machine Learning Integration**
   - Train ML models on user behavior
   - Predict next likely action
   - Personalized suggestions

2. **Advanced Analytics**
   - Track suggestion acceptance rate
   - Identify patterns in rejections
   - A/B test different algorithms

3. **Multi-Language Support**
   - Fuzzy matching for Hindi names
   - Regional language support
   - Transliteration handling

4. **Offline Support**
   - Cache suggestions locally
   - Sync patterns when online
   - Progressive enhancement

## Support

For issues or questions:
- Check the troubleshooting section
- Review integration examples
- Contact development team

## Version History

- **v1.0.0** - Initial implementation
  - Customer auto-complete with fuzzy matching
  - Product suggestions based on history
  - Transaction auto-fill
  - GST rate auto-fill
  - Auto-calculate totals
