# Contextual Suggestions Quick Start Guide

## Overview

The Contextual Suggestions System provides intelligent, context-aware recommendations to help users complete tasks efficiently. This guide will help you get started quickly.

## Quick Start

### 1. Basic Setup

```typescript
import { 
  getContextualSuggestions,
  getContextAwareActions,
  getProductBundling,
  getSeasonalSuggestions
} from '@/lib/services/ai';
```

### 2. Get Suggestions for Current Context

```typescript
// Example: Customer with pending payment
const suggestions = await getContextualSuggestions().getSuggestions(
  'customer_detail',
  userId,
  {
    customer: {
      id: 'CUST001',
      outstandingBalance: 5000,
      paymentStatus: 'overdue'
    }
  }
);

// Display suggestions
suggestions.suggestions.forEach(suggestion => {
  console.log(`${suggestion.label} (${suggestion.labelHindi})`);
  // Output: "Send Payment Reminder (भुगतान रिमाइंडर भेजें)"
});
```

### 3. Execute Suggested Actions

```typescript
// Send payment reminder
const result = await getContextAwareActions().sendPaymentReminder({
  customerId: 'CUST001',
  amount: 5000,
  dueDate: new Date(),
  invoiceNumbers: ['INV001'],
  channel: 'whatsapp'
});

if (result.success) {
  console.log(result.message); // "Payment reminder sent..."
}
```

### 4. Product Bundling

```typescript
// Get bundle suggestions during invoice creation
const bundles = await getProductBundling().suggestBundles(
  ['PROD001', 'PROD002'], // Current cart items
  'CUST001' // Customer ID
);

bundles.forEach(bundle => {
  console.log(`Bundle: ${bundle.products.map(p => p.productName).join(', ')}`);
  console.log(`Confidence: ${Math.round(bundle.confidence * 100)}%`);
});
```

### 5. Seasonal Suggestions

```typescript
// Get upcoming festival suggestions
const seasonal = await getSeasonalSuggestions().getSeasonalSuggestions(
  'north', // Region
  60 // Days ahead
);

seasonal.forEach(suggestion => {
  console.log(`${suggestion.title} (${suggestion.titleHindi})`);
  console.log(`Priority: ${suggestion.priority}`);
  console.log(`Action Date: ${suggestion.actionDate.toLocaleDateString()}`);
});
```

## Common Use Cases

### Use Case 1: Customer Management

```typescript
// When viewing customer with pending payment
const customerSuggestions = await getContextualSuggestions().getSuggestions(
  'customer_detail',
  userId,
  {
    customer: {
      id: customerId,
      outstandingBalance: 5000,
      paymentStatus: 'overdue'
    }
  }
);

// Suggestions will include:
// - Send Payment Reminder
// - Call Customer
// - Offer Early Payment Discount
```

### Use Case 2: Inventory Management

```typescript
// When viewing low stock product
const inventorySuggestions = await getContextualSuggestions().getSuggestions(
  'product_detail',
  userId,
  {
    product: {
      id: productId,
      currentStock: 5,
      reorderPoint: 10,
      status: 'active'
    }
  }
);

// Suggestions will include:
// - Create Purchase Order
// - Check Alternative Products
// - Notify Customers of Low Stock
```

### Use Case 3: Invoice Creation

```typescript
// When creating invoice
const invoiceSuggestions = await getContextualSuggestions().getSuggestions(
  'invoice_create',
  userId,
  {
    customer: { id: customerId },
    invoice: { items: currentItems }
  }
);

// Get product bundles
const bundles = await getProductBundling().getBundlesForInvoice(
  customerId,
  currentItems
);

// Suggestions will include:
// - Frequently Bought Together products
// - Apply Customer Discount
// - Repeat Last Transaction
```

### Use Case 4: Festival Preparation

```typescript
// Get festival stocking suggestions
const festivalSuggestions = await getSeasonalSuggestions().suggestFestivalStocking(
  ['sweets', 'gifts', 'decorations'], // Product categories
  'all' // Region
);

festivalSuggestions.forEach(suggestion => {
  console.log(`Prepare for ${suggestion.title}`);
  console.log(`Expected Impact: ${suggestion.expectedImpact}`);
  suggestion.recommendations.forEach(rec => console.log(`- ${rec}`));
});
```

## Learning from User Behavior

```typescript
// Track user acceptance
async function handleSuggestionClick(suggestion: Suggestion) {
  // Execute the action
  await executeAction(suggestion);
  
  // Learn from acceptance
  await getContextualSuggestions().learnFromUserAction(
    userId,
    suggestion,
    true // accepted
  );
}

// Track user rejection
async function handleSuggestionDismiss(suggestion: Suggestion) {
  // Learn from rejection
  await getContextualSuggestions().learnFromUserAction(
    userId,
    suggestion,
    false // rejected
  );
}
```

## Analyzing Purchase History

```typescript
// Analyze transactions for bundling
const transactions = [
  {
    transactionId: 'TXN001',
    customerId: 'CUST001',
    products: ['PROD001', 'PROD002', 'PROD003'],
    date: new Date(),
    totalAmount: 1000
  },
  // ... more transactions
];

await getProductBundling().analyzePurchaseHistory(transactions);

// Now get popular combinations
const popular = await getProductBundling().getPopularCombinations(10);
```

## Optimal Timing Recommendations

```typescript
// Get optimal timing for product launch
const timing = await getSeasonalSuggestions().recommendOptimalTiming(
  'launch_new_product',
  { productCategory: 'electronics' }
);

console.log(`Best time: ${timing.bestTime.toLocaleDateString()}`);
console.log(`Reason: ${timing.reason}`);
console.log(`Confidence: ${Math.round(timing.confidence * 100)}%`);
```

## UI Integration Example

```typescript
// React component example
function SuggestionsPanel({ context, contextData, userId }) {
  const [suggestions, setSuggestions] = useState([]);

  useEffect(() => {
    async function loadSuggestions() {
      const result = await getContextualSuggestions().getSuggestions(
        context,
        userId,
        contextData
      );
      setSuggestions(result.suggestions);
    }
    loadSuggestions();
  }, [context, contextData, userId]);

  const handleSuggestionClick = async (suggestion) => {
    // Execute action
    const actions = getContextAwareActions();
    
    switch (suggestion.action) {
      case 'send_payment_reminder':
        await actions.sendPaymentReminder(suggestion.data);
        break;
      case 'create_purchase_order':
        await actions.createPurchaseOrder(suggestion.data);
        break;
      // ... other actions
    }

    // Learn from acceptance
    await getContextualSuggestions().learnFromUserAction(
      userId,
      suggestion,
      true
    );
  };

  return (
    <div className="suggestions-panel">
      <h3>Suggestions</h3>
      {suggestions.map(suggestion => (
        <button
          key={suggestion.id}
          onClick={() => handleSuggestionClick(suggestion)}
          className="suggestion-button"
        >
          <span className="icon">{suggestion.icon}</span>
          <span className="label">{suggestion.label}</span>
          <span className="confidence">
            {Math.round(suggestion.confidence * 100)}%
          </span>
        </button>
      ))}
    </div>
  );
}
```

## Supported Contexts

| Context | Description | Suggestions |
|---------|-------------|-------------|
| `customer_detail` | Viewing customer details | Payment reminders, call customer, discounts |
| `product_detail` | Viewing product details | Create PO, alternatives, notify customers |
| `invoice_create` | Creating invoice | Product bundles, discounts, repeat transaction |
| `sales_report` | Viewing sales report | Share, download, export |
| `inventory_dashboard` | Inventory overview | Clearance sale, optimize stock |
| `gst_dashboard` | GST overview | File return, review data |

## Indian Festivals Calendar

| Festival | Month | Region | Demand Multiplier |
|----------|-------|--------|-------------------|
| Diwali | November | All | 2.5x |
| Holi | March | North, West | 1.8x |
| Eid | April | All | 2.0x |
| Pongal | January | South | 1.9x |
| Onam | September | Kerala | 2.2x |
| Durga Puja | October | East | 2.3x |

## Performance Tips

1. **Cache Suggestions**: Cache suggestions for frequently accessed contexts
2. **Batch Learning**: Batch user behavior updates for better performance
3. **Lazy Loading**: Load seasonal suggestions only when needed
4. **Debounce**: Debounce suggestion requests during rapid context changes

## Troubleshooting

### No Suggestions Appearing

```typescript
// Check if context is registered
const suggestions = await getContextualSuggestions().getSuggestions(
  'customer_detail',
  userId,
  contextData
);

if (suggestions.suggestions.length === 0) {
  console.log('No matching rules for context');
  console.log('Context data:', contextData);
}
```

### Low Confidence Scores

```typescript
// Check user statistics
const stats = getContextualSuggestions().getUserSuggestionStats(userId);
console.log('Acceptance rate:', stats.acceptanceRate);
console.log('Total suggestions:', stats.totalSuggestions);
```

### Incorrect Festival Dates

```typescript
// Get upcoming festivals
const festivals = getSeasonalSuggestions().getUpcomingFestivals(90, 'all');
festivals.forEach(f => {
  console.log(`${f.name}: ${f.date.toLocaleDateString()}`);
});
```

## Next Steps

1. **Explore Advanced Features**: Check the full documentation in `CONTEXTUAL_SUGGESTIONS_README.md`
2. **Customize Rules**: Add custom suggestion rules for your specific use cases
3. **Integrate with UI**: Build UI components to display suggestions
4. **Monitor Performance**: Track suggestion acceptance rates and user engagement
5. **Extend Functionality**: Add new actions and seasonal patterns

## Support

For detailed documentation, see:
- `lib/services/ai/CONTEXTUAL_SUGGESTIONS_README.md`
- `lib/services/ai/contextual-suggestions.ts`
- `lib/services/ai/context-aware-actions.ts`
- `lib/services/ai/product-bundling.ts`
- `lib/services/ai/seasonal-suggestions.ts`

---

**Quick Start Version**: 1.0.0  
**Last Updated**: 2024
