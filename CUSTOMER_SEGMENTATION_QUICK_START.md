# Customer Segmentation - Quick Start Guide

## Overview

The Customer Segmentation module provides powerful tools for analyzing and grouping customers based on their behavior, value, and characteristics. It includes RFM (Recency, Frequency, Monetary) analysis, custom segment builder, and targeted marketing campaign functionality.

**Requirements Fulfilled:** 7.7 - Customer segmentation by revenue, region, and product preferences

**Task:** 52 - Customer Segmentation

## Features

### 1. RFM Analysis
- **Recency**: How recently a customer made a purchase
- **Frequency**: How often a customer makes purchases
- **Monetary**: How much money a customer spends

RFM scores range from 1-5 for each dimension, with 5 being the best.

### 2. Automatic Segment Labels
Based on RFM scores, customers are automatically categorized into segments:

- **Champions** (555, 554, 544, 545): Best customers - recent, frequent, high-value
- **Loyal Customers** (543, 444, 435, 355, 354): Regular buyers with good value
- **Potential Loyalists** (553, 551, 552, 541, 542): Recent customers with potential
- **Recent Customers** (512, 511, 422, 421, 412, 411): New customers
- **Promising** (525, 524, 523, 522, 521): Recent buyers with potential
- **Need Attention** (535, 534, 443, 434, 343, 334, 325, 324): Above average but need engagement
- **About to Sleep** (331, 321, 312, 221, 213, 231, 241, 251): Declining engagement
- **At Risk** (255, 254, 245, 244, 253, 252, 243, 242, 235, 234): High-value customers at risk
- **Cannot Lose Them** (155, 154, 144, 214, 215, 115, 114, 113): Previously high-value, now inactive
- **Hibernating** (332, 322, 231, 221, 212, 132, 123, 122, 212, 211): Low engagement
- **Lost** (111, 112, 121, 131, 141, 151): Inactive customers

### 3. Custom Segments
Create custom segments based on:
- Revenue thresholds (min/max)
- Order count (min/max)
- Recency (days since last order)
- Geographic criteria (territories, states, cities)
- Customer types
- Custom tags

### 4. Marketing Campaigns
Create targeted campaigns for specific segments:
- **Email campaigns**: Send promotional emails
- **SMS campaigns**: Send text messages
- **In-app notifications**: Push notifications
- **Discount offers**: Special pricing for segments

Track campaign performance:
- Target customer count
- Sent/delivered/opened/clicked counts
- Conversion rate
- Revenue generated

## Database Schema

### Tables Created

1. **customer_segments**: Stores segment definitions
2. **customer_segment_members**: Links customers to segments with their metrics
3. **marketing_campaigns**: Stores campaign definitions
4. **campaign_recipients**: Tracks individual campaign recipients and responses

### Key Functions

- `calculate_rfm_scores(company_id)`: Calculates RFM scores for all customers
- `update_segment_counts()`: Automatically updates segment statistics

## Usage Guide

### Step 1: Calculate RFM Scores

```typescript
import { customerSegmentationService } from '@/lib/services/customer-segmentation';

// Calculate RFM scores for all customers
const rfmAnalysis = await customerSegmentationService.calculateRFMScores(companyId);

// Sync RFM segments (creates/updates automatic segments)
await customerSegmentationService.syncRFMSegments(companyId, userId);
```

### Step 2: View Segments

Navigate to `/crm/segments` to view all segments:
- RFM-based segments (automatically generated)
- Custom segments (user-created)
- Segment metrics (customer count, revenue, avg order value)

### Step 3: Create Custom Segments

```typescript
// Create a high-value customer segment
await customerSegmentationService.createCustomSegment(
  companyId,
  userId,
  {
    segment_name: 'High Value Customers',
    description: 'Customers with >$10,000 lifetime value',
    criteria: {
      min_revenue: 10000,
      min_orders: 5,
      max_days_since_order: 90,
    },
  }
);
```

### Step 4: Create Marketing Campaigns

```typescript
// Create an email campaign for champions
await customerSegmentationService.createCampaign(
  companyId,
  userId,
  {
    campaign_name: 'VIP Appreciation Sale',
    campaign_type: 'email',
    description: 'Exclusive 20% off for our best customers',
    target_segment_ids: [championsSegmentId],
    subject: 'Exclusive VIP Sale - 20% Off Everything!',
    message: 'As one of our valued customers, enjoy 20% off...',
    status: 'draft',
  }
);

// Launch the campaign
await customerSegmentationService.launchCampaign(campaignId);
```

## UI Components

### Segments Tab
- View all segments with key metrics
- Create/edit/delete custom segments
- Quick campaign creation from segments

### RFM Analysis Tab
- Detailed RFM scores for each customer
- Sortable table with all metrics
- Visual indicators for scores

### Campaigns Tab
- View all campaigns with performance metrics
- Create new campaigns
- Launch draft campaigns
- Track campaign results

## API Endpoints

The service provides the following methods:

### Segmentation
- `calculateRFMScores(companyId)`: Calculate RFM analysis
- `syncRFMSegments(companyId, userId)`: Create/update RFM segments
- `getSegments(companyId, filters?)`: Get all segments
- `getSegmentById(id)`: Get segment details
- `createCustomSegment(companyId, userId, data)`: Create custom segment
- `updateSegment(id, updates)`: Update segment
- `deleteSegment(id)`: Delete segment
- `getSegmentCustomers(segmentId)`: Get customers in segment

### Campaigns
- `createCampaign(companyId, userId, data)`: Create campaign
- `getCampaigns(companyId, filters?)`: Get all campaigns
- `getCampaignById(id)`: Get campaign details
- `updateCampaign(id, updates)`: Update campaign
- `deleteCampaign(id)`: Delete campaign
- `launchCampaign(campaignId)`: Launch campaign
- `getCampaignRecipients(campaignId)`: Get campaign recipients

## Best Practices

### 1. Regular RFM Calculation
- Run RFM analysis weekly or monthly
- Update segments before major campaigns
- Monitor segment migration (customers moving between segments)

### 2. Segment Strategy
- **Champions**: Reward loyalty, ask for referrals, beta test new products
- **Loyal Customers**: Upsell, cross-sell, loyalty programs
- **At Risk**: Win-back campaigns, special offers, feedback surveys
- **Lost**: Re-engagement campaigns, "we miss you" offers

### 3. Campaign Targeting
- Start with small test campaigns
- A/B test messaging and offers
- Track conversion rates by segment
- Adjust targeting based on results

### 4. Custom Segments
- Create segments for specific business goals
- Combine multiple criteria for precision
- Review and update criteria regularly
- Archive inactive segments

## Example Workflows

### Workflow 1: Win-Back Campaign for At-Risk Customers

```typescript
// 1. Calculate RFM and identify at-risk customers
await customerSegmentationService.syncRFMSegments(companyId, userId);

// 2. Get the "At Risk" segment
const segments = await customerSegmentationService.getSegments(companyId);
const atRiskSegment = segments.find(s => s.segment_name === 'At Risk');

// 3. Create win-back campaign
const campaign = await customerSegmentationService.createCampaign(
  companyId,
  userId,
  {
    campaign_name: 'We Miss You - 15% Off',
    campaign_type: 'email',
    target_segment_ids: [atRiskSegment.id],
    subject: 'We Miss You! Here\'s 15% Off Your Next Order',
    message: 'It\'s been a while since your last order...',
    discount_type: 'percentage',
    discount_value: 15,
    offer_code: 'COMEBACK15',
    status: 'draft',
  }
);

// 4. Launch campaign
await customerSegmentationService.launchCampaign(campaign.id);
```

### Workflow 2: VIP Program for Champions

```typescript
// 1. Create VIP segment (Champions + Loyal Customers)
const segments = await customerSegmentationService.getSegments(companyId);
const vipSegments = segments.filter(s => 
  s.segment_name === 'Champions' || s.segment_name === 'Loyal Customers'
);

// 2. Create VIP notification campaign
await customerSegmentationService.createCampaign(
  companyId,
  userId,
  {
    campaign_name: 'VIP Program Invitation',
    campaign_type: 'email',
    target_segment_ids: vipSegments.map(s => s.id),
    subject: 'You\'re Invited to Our Exclusive VIP Program',
    message: 'As one of our most valued customers...',
    status: 'draft',
  }
);
```

### Workflow 3: Geographic Expansion

```typescript
// Create segment for specific region
const regionalSegment = await customerSegmentationService.createCustomSegment(
  companyId,
  userId,
  {
    segment_name: 'North Region Customers',
    description: 'Active customers in northern territories',
    criteria: {
      territories: ['North', 'Northeast'],
      min_orders: 1,
      max_days_since_order: 180,
    },
  }
);

// Create regional promotion
await customerSegmentationService.createCampaign(
  companyId,
  userId,
  {
    campaign_name: 'North Region Flash Sale',
    campaign_type: 'sms',
    target_segment_ids: [regionalSegment.id],
    message: 'Flash Sale! 24 hours only - 20% off all products',
    status: 'draft',
  }
);
```

## Performance Considerations

### RFM Calculation
- RFM calculation uses database functions for efficiency
- Percentile-based scoring ensures balanced distribution
- Calculation time scales with customer count
- Consider running during off-peak hours for large datasets

### Segment Recalculation
- Custom segments recalculate when criteria change
- Large segments may take time to recalculate
- Use specific criteria to keep segments manageable

### Campaign Performance
- Campaign recipient creation is batched
- Large campaigns may take time to process
- Monitor campaign metrics regularly

## Troubleshooting

### Issue: RFM scores not calculating
**Solution**: Ensure customers have sales orders with valid dates and amounts

### Issue: Segment shows 0 customers
**Solution**: Check segment criteria - may be too restrictive

### Issue: Campaign not launching
**Solution**: Verify target segments have customers and campaign has required fields

### Issue: Slow segment recalculation
**Solution**: Narrow criteria or split into multiple smaller segments

## Next Steps

1. **Run Initial RFM Analysis**: Calculate RFM scores for your customer base
2. **Review Segments**: Analyze the distribution of customers across segments
3. **Create Test Campaign**: Start with a small campaign to one segment
4. **Monitor Results**: Track campaign performance and adjust strategy
5. **Expand**: Create custom segments and more targeted campaigns

## Related Modules

- **Customer Management** (`lib/services/customer.ts`): Customer CRUD operations
- **Sales Orders** (`lib/services/sales-order.ts`): Order data for RFM calculation
- **CRM** (`app/crm/*`): Customer relationship management features

## Support

For issues or questions:
1. Check the error messages in the browser console
2. Review the database migration status
3. Verify RLS policies are correctly applied
4. Check that sales order data exists for RFM calculation

