# A/B Testing Framework Quick Start

## Overview

Test different pricing strategies, compare results with statistical analysis, and roll out winning strategies.

## Installation

1. Run the database migration:
```sql
-- Execute sql/ab_testing_framework_migration.sql in your Supabase dashboard
```

2. Import the service:
```typescript
import {
  ABTestingService,
  VariantManager,
  AssignmentEngine,
  EventTracker,
  ResultsAnalyzer,
  ABRolloutManager,
  ABPricingIntegration,
} from '@/lib/services/ab-testing-framework';
```

## Quick Example

```typescript
// 1. Create experiment
const experiment = await ABTestingService.createExperiment({
  company_id: companyId,
  name: 'Holiday Discount Test',
  hypothesis: '15% discount will increase sales by 20%',
  allocation_percentage: 50,
  target_sample_size: 500,
  primary_metric: 'revenue',
  created_by: userId,
});

// 2. Add variants
await VariantManager.createVariant({
  experiment_id: experiment.id,
  name: 'No Discount',
  type: 'control',
  pricing_config: { type: 'price_list', price_list_id: defaultPriceListId },
});

await VariantManager.createVariant({
  experiment_id: experiment.id,
  name: '15% Off',
  type: 'treatment',
  pricing_config: { type: 'discount_percentage', discount_percentage: 15 },
});

// 3. Start experiment
await ABTestingService.startExperiment(experiment.id);

// 4. Get price for customer (automatically assigns to variant)
const { price, is_treatment } = await ABPricingIntegration.getPriceWithABTest(
  companyId,
  productId,
  quantity,
  customerId
);

// 5. Track purchase
await EventTracker.trackPurchase(experiment.id, customerId, {
  order_id: orderId,
  revenue: 1500,
  margin: 300,
  quantity: 5,
  products: orderItems,
});

// 6. Check results
const results = await ResultsAnalyzer.getExperimentResults(experiment.id);
console.log('Recommendation:', results.recommendation.action);

// 7. Roll out winner
if (results.recommendation.action === 'rollout_treatment') {
  await ABRolloutManager.rolloutWinningVariant(experiment.id, treatmentVariantId);
}
```

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/ab-testing/experiments` | GET | List experiments |
| `/api/ab-testing/experiments` | POST | Create experiment |
| `/api/ab-testing/experiments/[id]` | GET | Get experiment |
| `/api/ab-testing/experiments/[id]/start` | POST | Start experiment |
| `/api/ab-testing/experiments/[id]/results` | GET | Get results |
| `/api/ab-testing/experiments/[id]/rollout` | POST | Roll out winner |
| `/api/ab-testing/variants` | POST | Create variant |
| `/api/ab-testing/track` | POST | Track event |

## Pricing Config Options

```typescript
// Use existing price list
{ type: 'price_list', price_list_id: 'uuid' }

// Apply percentage discount
{ type: 'discount_percentage', discount_percentage: 10 }

// Apply fixed discount
{ type: 'discount_amount', discount_amount: 100 }

// Use promotional scheme
{ type: 'scheme', scheme_id: 'uuid' }
```

## Files

- `lib/services/ab-testing-framework.ts` - Main service
- `lib/services/AB_TESTING_README.md` - Full documentation
- `sql/ab_testing_framework_migration.sql` - Database schema
- `app/api/ab-testing/**` - API routes

## Requirements

- Supabase database with migration applied
- Existing pricing infrastructure (price lists, products)
