# A/B Testing Framework for Pricing Strategies

## Overview

The A/B Testing Framework enables testing different pricing strategies, comparing results with statistical rigor, and rolling out winning strategies to all customers.

**Requirements:** 25.10

## Features

- **Experiment Management**: Create, start, pause, and complete A/B experiments
- **Variant Configuration**: Define control and treatment variants with different pricing configs
- **Assignment Engine**: Automatically assign customers/sessions to variants
- **Event Tracking**: Track views, add-to-cart, purchases, and conversions
- **Statistical Analysis**: Calculate significance, p-values, and confidence intervals
- **Recommendations**: Get data-driven recommendations on which variant to roll out
- **Rollout Manager**: Easily roll out winning variants to all customers

## Quick Start

### 1. Create an Experiment

```typescript
import { ABTestingService, VariantManager } from '@/lib/services/ab-testing-framework';

// Create experiment
const experiment = await ABTestingService.createExperiment({
  company_id: 'your-company-id',
  name: '10% Discount Test',
  hypothesis: 'A 10% discount will increase conversion rate by 15%',
  allocation_percentage: 50, // 50% to treatment
  target_sample_size: 1000,
  primary_metric: 'conversion',
  created_by: 'user-id',
});

// Create control variant (current pricing)
await VariantManager.createVariant({
  experiment_id: experiment.id,
  name: 'Current Pricing',
  type: 'control',
  pricing_config: {
    type: 'price_list',
    price_list_id: 'current-price-list-id',
  },
});

// Create treatment variant (10% discount)
await VariantManager.createVariant({
  experiment_id: experiment.id,
  name: '10% Discount',
  type: 'treatment',
  pricing_config: {
    type: 'discount_percentage',
    discount_percentage: 10,
  },
});
```

### 2. Start the Experiment

```typescript
await ABTestingService.startExperiment(experiment.id);
```

### 3. Assign Customers to Variants

```typescript
import { AssignmentEngine } from '@/lib/services/ab-testing-framework';

// Assign customer to a variant
const assignment = await AssignmentEngine.assignToVariant(
  experiment.id,
  customerId,
  sessionId
);

// assignment.variant_id tells you which variant they're in
```

### 4. Get Price with A/B Test

```typescript
import { ABPricingIntegration } from '@/lib/services/ab-testing-framework';

const priceResult = await ABPricingIntegration.getPriceWithABTest(
  companyId,
  productId,
  quantity,
  customerId
);

// priceResult.price - the price to show
// priceResult.is_treatment - whether this is the treatment variant
// priceResult.experiment_id - which experiment this is from
```

### 5. Track Events

```typescript
import { EventTracker } from '@/lib/services/ab-testing-framework';

// Track a purchase
await EventTracker.trackPurchase(experiment.id, customerId, {
  order_id: 'order-123',
  revenue: 1500,
  margin: 300,
  quantity: 5,
  products: [
    { product_id: 'prod-1', quantity: 3, price: 300 },
    { product_id: 'prod-2', quantity: 2, price: 300 },
  ],
});
```

### 6. Analyze Results

```typescript
import { ResultsAnalyzer } from '@/lib/services/ab-testing-framework';

const results = await ResultsAnalyzer.getExperimentResults(experiment.id);

console.log('Control conversion rate:', results.control.conversion_rate);
console.log('Treatment conversion rate:', results.treatment.conversion_rate);
console.log('Is significant:', results.statistical_significance.is_significant);
console.log('Lift:', results.statistical_significance.lift);
console.log('Recommendation:', results.recommendation.action);
```

### 7. Roll Out Winner

```typescript
import { ABRolloutManager } from '@/lib/services/ab-testing-framework';

// Roll out the winning variant
const result = await ABRolloutManager.rolloutWinningVariant(
  experiment.id,
  winningVariantId
);
```

## API Endpoints

### Experiments

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/ab-testing/experiments` | List all experiments |
| POST | `/api/ab-testing/experiments` | Create new experiment |
| GET | `/api/ab-testing/experiments/[id]` | Get experiment details |
| PATCH | `/api/ab-testing/experiments/[id]` | Update experiment |
| DELETE | `/api/ab-testing/experiments/[id]` | Cancel experiment |
| POST | `/api/ab-testing/experiments/[id]/start` | Start experiment |
| GET | `/api/ab-testing/experiments/[id]/results` | Get experiment results |
| POST | `/api/ab-testing/experiments/[id]/rollout` | Roll out winning variant |

### Variants

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/ab-testing/variants` | Create new variant |

### Event Tracking

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/ab-testing/track` | Track an event |

## Pricing Config Types

### 1. Price List

Use a specific price list for the variant:

```typescript
{
  type: 'price_list',
  price_list_id: 'uuid-of-price-list'
}
```

### 2. Percentage Discount

Apply a percentage discount:

```typescript
{
  type: 'discount_percentage',
  discount_percentage: 10 // 10% off
}
```

### 3. Fixed Amount Discount

Apply a fixed amount discount:

```typescript
{
  type: 'discount_amount',
  discount_amount: 100 // ₹100 off
}
```

### 4. Scheme

Use a specific promotional scheme:

```typescript
{
  type: 'scheme',
  scheme_id: 'uuid-of-scheme'
}
```

### 5. Custom Rules

Apply custom pricing rules:

```typescript
{
  type: 'custom',
  custom_rules: [
    {
      condition: {
        field: 'quantity',
        operator: 'gte',
        value: 10
      },
      action: {
        type: 'apply_discount',
        value: 5 // 5% off for 10+ items
      }
    }
  ]
}
```

## Allocation Methods

### Random (Default)

Randomly assigns customers to variants based on allocation percentage.

### Customer Segment

Uses customer ID hash for consistent assignment. Same customer always gets same variant.

### Geographic

Assigns based on customer's geographic region (state/city).

### Time-Based

Alternates variants based on time (e.g., even hours = treatment).

## Statistical Analysis

The framework uses a two-proportion z-test to determine statistical significance:

- **P-value**: Probability that the observed difference is due to chance
- **Confidence Interval**: Range where the true difference likely lies
- **Lift**: Percentage improvement of treatment over control
- **Sample Size Adequacy**: Checks if enough data has been collected

### Interpretation

| P-value | Significance |
|---------|--------------|
| < 0.01 | Highly significant |
| < 0.05 | Significant |
| < 0.10 | Marginally significant |
| ≥ 0.10 | Not significant |

## Best Practices

1. **Define Clear Hypothesis**: State what you expect to happen and why
2. **Set Adequate Sample Size**: Use at least 1000 samples per variant
3. **Run Long Enough**: Run for at least 2 weeks to account for weekly patterns
4. **One Change at a Time**: Test one pricing change per experiment
5. **Monitor Margins**: Don't just look at conversions, check profitability
6. **Document Results**: Keep records of all experiments for future reference

## Database Schema

The framework uses these tables:

- `ab_experiments` - Experiment definitions
- `ab_experiment_variants` - Control and treatment variants
- `ab_experiment_assignments` - Customer/session assignments
- `ab_experiment_events` - Tracked events (views, purchases)
- `ab_experiment_rollouts` - Rollout history

See `sql/ab_testing_framework_migration.sql` for full schema.

## Troubleshooting

### Experiment Won't Start

- Ensure you have both control and treatment variants
- Check that variants have valid pricing configs

### No Assignments

- Verify experiment status is 'running'
- Check allocation percentage is > 0

### Results Not Significant

- Collect more data (increase sample size)
- The effect might be too small to detect
- Consider running longer

### Rollout Failed

- Check that the variant's pricing config is valid
- Ensure referenced price lists/schemes exist
