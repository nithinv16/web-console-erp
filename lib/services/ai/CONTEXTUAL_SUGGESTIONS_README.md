# Contextual Suggestions System

## Overview

The Contextual Suggestions System provides intelligent, context-aware suggestions to help users complete tasks efficiently. It learns from user behavior and adapts suggestions over time, making the ERP system more intuitive and productive.

## Features

### 1. Context-Aware Suggestions
- **Smart Action Recommendations**: Suggests relevant actions based on current screen and data
- **Priority-Based Ranking**: Ranks suggestions by priority, confidence, and user history
- **Learning System**: Learns from user acceptance/rejection to improve suggestions
- **Multilingual Support**: Provides suggestions in Hindi and English

### 2. Context-Aware Actions
- **Payment Reminders**: Send reminders to customers with pending payments
- **Purchase Orders**: Auto-create purchase orders for low stock items
- **Product Recommendations**: Suggest products based on customer history
- **Customer Discounts**: Apply customer-specific discounts automatically
- **Alternative Products**: Find alternatives for out-of-stock items

### 3. Product Bundling
- **Frequently Bought Together**: Analyze purchase history to identify product bundles
- **Association Rules**: Use Apriori algorithm to find product associations
- **Bundle Suggestions**: Suggest bundles during invoice creation
- **Confidence Scoring**: Rank bundles by confidence and frequency

### 4. Seasonal Suggestions
- **Festival Preparation**: Suggest stocking up before Indian festivals
- **Seasonal Patterns**: Adapt to seasonal demand changes
- **Optimal Timing**: Recommend best times for actions
- **Regional Adaptation**: Customize suggestions for different regions

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                 Contextual Suggestions System                │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────────┐  ┌──────────────────┐                │
│  │   Suggestion     │  │  Context-Aware   │                │
│  │     Engine       │  │     Actions      │                │
│  └──────────────────┘  └──────────────────┘                │
│           │                      │                           │
│           ├──────────────────────┤                           │
│           │                      │                           │
│  ┌──────────────────┐  ┌──────────────────┐                │
│  │    Product       │  │    Seasonal      │                │
│  │    Bundling      │  │   Suggestions    │                │
│  └──────────────────┘  └──────────────────┘                │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

## Usage

### Basic Usage

```typescript
import { getContextualSuggestions } from '@/lib/services/ai';

// Get suggestions for current context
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

// Display suggestions to user
suggestions.suggestions.forEach(suggestion => {
  console.log(suggestion.label); // "Send Payment Reminder"
  console.log(suggestion.labelHindi); // "भुगतान रिमाइंडर भेजें"
});
```

### Learning from User Actions

```typescript
// User accepts a suggestion
await getContextualSuggestions().learnFromUserAction(
  userId,
  suggestion,
  true // accepted
);

// User rejects a suggestion
await getContextualSuggestions().learnFromUserAction(
  userId,
  suggestion,
  false // rejected
);
```

### Context-Aware Actions

```typescript
import { getContextAwareActions } from '@/lib/services/ai';

// Send payment reminder
const result = await getContextAwareActions().sendPaymentReminder({
  customerId: 'CUST001',
  amount: 5000,
  dueDate: new Date(),
  invoiceNumbers: ['INV001', 'INV002'],
  channel: 'whatsapp'
});

// Create purchase order
const poResult = await getContextAwareActions().createPurchaseOrder({
  productId: 'PROD001',
  quantity: 100,
  urgency: 'urgent'
});
```

### Product Bundling

```typescript
import { getProductBundling } from '@/lib/services/ai';

// Get bundle suggestions
const bundles = await getProductBundling().suggestBundles(
  ['PROD001', 'PROD002'], // Current cart items
  'CUST001', // Customer ID (optional)
  5 // Max suggestions
);

// Analyze purchase history
await getProductBundling().analyzePurchaseHistory(transactions);

// Get popular combinations
const popular = await getProductBundling().getPopularCombinations(10);
```

### Seasonal Suggestions

```typescript
import { getSeasonalSuggestions } from '@/lib/services/ai';

// Get seasonal suggestions
const seasonal = await getSeasonalSuggestions().getSeasonalSuggestions(
  'north', // Region
  60 // Days ahead
);

// Suggest festival stocking
const festivalSuggestions = await getSeasonalSuggestions().suggestFestivalStocking(
  ['sweets', 'gifts', 'decorations'],
  'all'
);

// Get optimal timing
const timing = await getSeasonalSuggestions().recommendOptimalTiming(
  'launch_new_product',
  { productCategory: 'electronics' }
);
```

## Supported Contexts

### Customer Detail
- Send payment reminder
- Call customer
- Offer early payment discount

### Product Detail
- Create purchase order
- Check alternative products
- Notify customers of low stock

### Invoice Creation
- Suggest frequently bought together
- Apply customer discount
- Repeat last transaction

### Sales Report
- Share on WhatsApp
- Download PDF
- Export to Excel

### Inventory Dashboard
- Run clearance sale
- Optimize stock levels

### GST Dashboard
- File GST return
- Review GST data

## Indian Festivals Supported

The system includes comprehensive support for major Indian festivals:

- **Diwali** (दिवाली) - November
- **Holi** (होली) - March
- **Eid** (ईद) - April (varies)
- **Pongal** (पोंगल) - January
- **Onam** (ओणम) - September
- **Durga Puja** (दुर्गा पूजा) - October
- **Raksha Bandhan** (रक्षा बंधन) - August
- **Ganesh Chaturthi** (गणेश चतुर्थी) - September
- **Christmas** (क्रिसमस) - December
- **New Year** (नव वर्ष) - January

## Regional Support

The system adapts suggestions based on regional preferences:

- **North**: Wheat, dairy, sweets, clothing
- **South**: Rice, spices, traditional items, flowers
- **East**: Fish, sweets, traditional items, clothing
- **West**: Snacks, sweets, textiles, jewelry
- **Central**: Grains, pulses, traditional items

## Learning Algorithm

The system uses a weighted scoring algorithm to rank suggestions:

```
Score = (Priority × 0.4) + (Confidence × 0.4) + (Recency × 0.2)

Where:
- Priority: Based on suggestion priority (1-10)
- Confidence: User acceptance rate (0-1)
- Recency: Recent acceptance boost (0-1)
```

## API Reference

### ContextualSuggestions

#### `getSuggestions(context, userId, contextData)`
Get contextual suggestions for current context.

**Parameters:**
- `context` (string): Context identifier (e.g., 'customer_detail')
- `userId` (string): User ID
- `contextData` (any): Context-specific data

**Returns:** `Promise<ContextualSuggestion>`

#### `learnFromUserAction(userId, suggestion, accepted)`
Learn from user action on suggestion.

**Parameters:**
- `userId` (string): User ID
- `suggestion` (Suggestion): The suggestion
- `accepted` (boolean): Whether user accepted

**Returns:** `Promise<void>`

#### `getUserSuggestionStats(userId)`
Get suggestion statistics for a user.

**Returns:** Statistics object with acceptance rate and top actions

### ContextAwareActions

#### `sendPaymentReminder(data)`
Send payment reminder to customer.

**Parameters:**
- `data` (PaymentReminderData): Reminder details

**Returns:** `Promise<ActionResult>`

#### `createPurchaseOrder(data)`
Create purchase order for low stock product.

**Parameters:**
- `data` (PurchaseOrderData): PO details

**Returns:** `Promise<ActionResult>`

#### `recommendProductsForInvoice(customerId, currentProducts)`
Recommend products based on customer history.

**Parameters:**
- `customerId` (string): Customer ID
- `currentProducts` (string[]): Current cart items

**Returns:** `Promise<ProductRecommendation[]>`

### ProductBundling

#### `suggestBundles(currentProducts, customerId, maxSuggestions)`
Suggest product bundles.

**Parameters:**
- `currentProducts` (string[]): Current cart items
- `customerId` (string, optional): Customer ID
- `maxSuggestions` (number): Max suggestions to return

**Returns:** `Promise<ProductBundle[]>`

#### `analyzePurchaseHistory(transactions)`
Analyze purchase history to build association rules.

**Parameters:**
- `transactions` (PurchaseTransaction[]): Transaction history

**Returns:** `Promise<void>`

### SeasonalSuggestions

#### `getSeasonalSuggestions(region, daysAhead)`
Get seasonal suggestions for current period.

**Parameters:**
- `region` (string): Region code
- `daysAhead` (number): Days to look ahead

**Returns:** `Promise<SeasonalSuggestion[]>`

#### `suggestFestivalStocking(productCategories, region)`
Suggest stocking up before festivals.

**Parameters:**
- `productCategories` (string[]): Product categories
- `region` (string): Region code

**Returns:** `Promise<SeasonalSuggestion[]>`

#### `recommendOptimalTiming(action, context)`
Recommend optimal timing for specific actions.

**Parameters:**
- `action` (string): Action type
- `context` (any, optional): Action context

**Returns:** `Promise<OptimalTiming | null>`

## Best Practices

1. **Context Data**: Always provide relevant context data for better suggestions
2. **User Feedback**: Track user acceptance/rejection to improve suggestions
3. **Regional Settings**: Configure user's region for relevant seasonal suggestions
4. **Festival Calendar**: Keep festival dates updated annually
5. **Transaction History**: Regularly update purchase history for better bundling

## Performance Considerations

- Suggestions are calculated in real-time (<100ms)
- User behavior history is limited to last 100 actions per user
- Context history is limited to last 50 contexts per user
- Association rules are cached after analysis
- Festival calendar is pre-loaded at initialization

## Testing

```typescript
// Test suggestion generation
const suggestions = await getContextualSuggestions().getSuggestions(
  'customer_detail',
  'test-user',
  { customer: { outstandingBalance: 5000 } }
);
expect(suggestions.suggestions.length).toBeGreaterThan(0);

// Test learning
await getContextualSuggestions().learnFromUserAction(
  'test-user',
  suggestions.suggestions[0],
  true
);

const stats = getContextualSuggestions().getUserSuggestionStats('test-user');
expect(stats.acceptanceRate).toBeGreaterThan(0);
```

## Troubleshooting

### No Suggestions Appearing
- Check if context pattern matches registered rules
- Verify context data meets conditions
- Check user behavior history

### Low Confidence Scores
- Increase user interaction data
- Verify suggestion acceptance tracking
- Check if suggestions are relevant to context

### Incorrect Festival Dates
- Update festival calendar annually
- Verify regional settings
- Check date calculations

## Future Enhancements

- [ ] ML-based suggestion ranking
- [ ] Cross-selling recommendations
- [ ] Time-series forecasting for seasonal patterns
- [ ] A/B testing for suggestion effectiveness
- [ ] Integration with external market data
- [ ] Personalized suggestion thresholds
- [ ] Multi-language support for all 22 Indian languages

## Requirements Mapping

This implementation satisfies the following requirements:

- **Requirement 27.1**: Context-aware suggestions based on current screen
- **Requirement 27.2**: Product recommendations and bundling
- **Requirement 27.3**: Low stock purchase order suggestions
- **Requirement 27.5**: Learning from user behavior
- **Requirement 27.6**: Seasonal pattern suggestions
- **Requirement 27.7**: Optimal timing recommendations

## Support

For issues or questions about the Contextual Suggestions System:
1. Check this documentation
2. Review the code examples
3. Check the test files
4. Contact the development team

---

**Version**: 1.0.0  
**Last Updated**: 2024  
**Maintained By**: AI Integration Team
