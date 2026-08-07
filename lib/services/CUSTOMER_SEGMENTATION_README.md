# Customer Segmentation Service

## Overview

The Customer Segmentation Service provides comprehensive tools for analyzing and grouping customers based on their behavior, purchasing patterns, and characteristics. It implements RFM (Recency, Frequency, Monetary) analysis, custom segment building, and targeted marketing campaign management.

## Requirements

**Requirement 7.7**: Provide segmentation by revenue, region, and product preferences

## Features

### 1. RFM Analysis
- **Percentile-based scoring**: Customers are scored 1-5 on three dimensions
- **Automatic segment assignment**: 12 predefined business segments
- **Real-time calculation**: Uses database functions for performance
- **Historical tracking**: Maintains RFM scores over time

### 2. Custom Segments
- **Flexible criteria**: Revenue, orders, recency, geography, customer type
- **Dynamic membership**: Automatically recalculates based on criteria
- **Multi-criteria support**: Combine multiple filters
- **Performance metrics**: Track segment value and behavior

### 3. Marketing Campaigns
- **Multiple channels**: Email, SMS, in-app notifications, discounts
- **Multi-segment targeting**: Target multiple segments in one campaign
- **Performance tracking**: Sent, opened, clicked, converted metrics
- **Revenue attribution**: Track campaign ROI

## Service Methods

### RFM Analysis

#### `calculateRFMScores(companyId: string): Promise<RFMAnalysis[]>`
Calculates RFM scores for all active customers in a company.

**Returns**: Array of RFM analysis with scores and segment labels

**Example**:
```typescript
const analysis = await customerSegmentationService.calculateRFMScores(companyId);
// Returns: [{ customer_id, customer_name, recency_score, frequency_score, monetary_score, rfm_score, segment_label, ... }]
```

#### `syncRFMSegments(companyId: string, userId: string): Promise<void>`
Creates or updates automatic RFM-based segments.

**Process**:
1. Calculates RFM scores
2. Groups customers by segment label
3. Creates/updates segment records
4. Populates segment members

**Example**:
```typescript
await customerSegmentationService.syncRFMSegments(companyId, userId);
```

### Segment Management

#### `getSegments(companyId: string, filters?): Promise<CustomerSegment[]>`
Retrieves all segments for a company with optional filtering.

**Filters**:
- `segment_type`: Filter by type (rfm, custom, revenue, region, product)
- `is_active`: Filter by active status

**Example**:
```typescript
const rfmSegments = await customerSegmentationService.getSegments(companyId, { segment_type: 'rfm' });
```

#### `getSegmentById(id: string): Promise<CustomerSegment | null>`
Retrieves a single segment by ID.

#### `createCustomSegment(companyId, userId, data): Promise<CustomerSegment>`
Creates a custom segment with specified criteria.

**Parameters**:
```typescript
{
  segment_name: string;
  description?: string;
  criteria: {
    min_revenue?: number;
    max_revenue?: number;
    min_orders?: number;
    max_orders?: number;
    max_days_since_order?: number;
    territories?: string[];
    states?: string[];
    cities?: string[];
    customer_types?: string[];
    tags?: string[];
  };
}
```

**Example**:
```typescript
const segment = await customerSegmentationService.createCustomSegment(
  companyId,
  userId,
  {
    segment_name: 'High Value Recent',
    description: 'Customers with >$10K revenue in last 90 days',
    criteria: {
      min_revenue: 10000,
      max_days_since_order: 90,
    },
  }
);
```

#### `updateSegment(id: string, updates): Promise<CustomerSegment>`
Updates a segment. If criteria changes, automatically recalculates members.

#### `deleteSegment(id: string): Promise<void>`
Deletes a custom segment. System segments cannot be deleted.

#### `getSegmentCustomers(segmentId: string): Promise<CustomerSegmentMember[]>`
Retrieves all customers in a segment with their metrics.

### Campaign Management

#### `createCampaign(companyId, userId, data): Promise<MarketingCampaign>`
Creates a new marketing campaign.

**Parameters**:
```typescript
{
  campaign_name: string;
  campaign_type: 'email' | 'sms' | 'notification' | 'discount';
  description?: string;
  target_segment_ids: string[];
  subject?: string;
  message?: string;
  discount_type?: 'percentage' | 'fixed' | 'free_shipping';
  discount_value?: number;
  offer_code?: string;
  start_date?: string;
  end_date?: string;
  status: 'draft' | 'scheduled' | 'active' | 'completed' | 'cancelled';
}
```

**Example**:
```typescript
const campaign = await customerSegmentationService.createCampaign(
  companyId,
  userId,
  {
    campaign_name: 'Summer Sale 2024',
    campaign_type: 'email',
    target_segment_ids: [championsSegmentId, loyalSegmentId],
    subject: 'Exclusive Summer Sale - 25% Off',
    message: 'Dear valued customer, enjoy our summer sale...',
    discount_type: 'percentage',
    discount_value: 25,
    offer_code: 'SUMMER25',
    status: 'draft',
  }
);
```

#### `getCampaigns(companyId: string, filters?): Promise<MarketingCampaign[]>`
Retrieves all campaigns with optional status filtering.

#### `getCampaignById(id: string): Promise<MarketingCampaign | null>`
Retrieves a single campaign by ID.

#### `updateCampaign(id: string, updates): Promise<MarketingCampaign>`
Updates a campaign.

#### `deleteCampaign(id: string): Promise<void>`
Deletes a campaign.

#### `launchCampaign(campaignId: string): Promise<void>`
Launches a campaign by creating recipients and setting status to active.

**Process**:
1. Gets all customers from target segments
2. Creates campaign recipient records
3. Updates campaign status to 'active'
4. Updates target customer count

**Example**:
```typescript
await customerSegmentationService.launchCampaign(campaignId);
```

#### `getCampaignRecipients(campaignId: string): Promise<CampaignRecipient[]>`
Retrieves all recipients for a campaign.

## RFM Segment Labels

The service automatically assigns customers to one of 12 segments based on their RFM scores:

| Segment | RFM Pattern | Description | Strategy |
|---------|-------------|-------------|----------|
| Champions | 444-555 | Best customers | Reward, retain, ask for referrals |
| Loyal Customers | 434-544 | Regular buyers | Upsell, cross-sell, loyalty programs |
| Potential Loyalists | 541-553 | Recent with potential | Nurture, engage, build relationship |
| Recent Customers | 411-512 | New customers | Onboard, educate, first purchase incentive |
| Promising | 521-525 | Recent with potential | Engage, special offers |
| Need Attention | 324-535 | Above average | Re-engage, special attention |
| About to Sleep | 213-331 | Declining | Win-back campaigns |
| At Risk | 234-255 | High-value at risk | Urgent action, save relationship |
| Cannot Lose Them | 113-215 | Previously high-value | Aggressive win-back |
| Hibernating | 122-332 | Low engagement | Reactivation campaigns |
| Lost | 111-151 | Inactive | Last chance offers |
| Others | Various | Doesn't fit patterns | General marketing |

## Data Models

### CustomerSegment
```typescript
interface CustomerSegment {
  id: string;
  company_id: string;
  segment_name: string;
  segment_type: 'rfm' | 'custom' | 'revenue' | 'region' | 'product';
  description?: string;
  criteria: Record<string, any>;
  
  // RFM ranges (if applicable)
  rfm_recency_min?: number;
  rfm_recency_max?: number;
  rfm_frequency_min?: number;
  rfm_frequency_max?: number;
  rfm_monetary_min?: number;
  rfm_monetary_max?: number;
  
  // Metrics
  customer_count: number;
  total_revenue: number;
  average_order_value: number;
  last_calculated_at?: string;
  
  is_active: boolean;
  is_system_segment: boolean;
  created_by?: string;
  created_at: string;
  updated_at: string;
}
```

### RFMAnalysis
```typescript
interface RFMAnalysis {
  customer_id: string;
  customer_name: string;
  recency_score: number;      // 1-5
  frequency_score: number;    // 1-5
  monetary_score: number;     // 1-5
  rfm_score: string;          // e.g., "555"
  segment_label: string;      // e.g., "Champions"
  last_order_date?: string;
  days_since_last_order: number;
  total_orders: number;
  total_revenue: number;
  average_order_value: number;
}
```

### MarketingCampaign
```typescript
interface MarketingCampaign {
  id: string;
  company_id: string;
  campaign_name: string;
  campaign_type: 'email' | 'sms' | 'notification' | 'discount';
  description?: string;
  target_segment_ids: string[];
  
  // Content
  subject?: string;
  message?: string;
  
  // Offer
  discount_type?: 'percentage' | 'fixed' | 'free_shipping';
  discount_value?: number;
  offer_code?: string;
  
  // Schedule
  start_date?: string;
  end_date?: string;
  
  // Status and metrics
  status: 'draft' | 'scheduled' | 'active' | 'completed' | 'cancelled';
  target_customer_count: number;
  sent_count: number;
  opened_count: number;
  clicked_count: number;
  converted_count: number;
  revenue_generated: number;
  
  created_by?: string;
  created_at: string;
  updated_at: string;
}
```

## Database Schema

### Tables
- `customer_segments`: Segment definitions
- `customer_segment_members`: Customer-segment relationships
- `marketing_campaigns`: Campaign definitions
- `campaign_recipients`: Campaign recipient tracking

### Functions
- `calculate_rfm_scores(company_id)`: Calculates RFM scores using percentiles
- `update_segment_counts()`: Trigger to maintain segment statistics

### Indexes
- Optimized for segment queries
- RFM score lookups
- Campaign filtering
- Recipient tracking

## Usage Examples

### Example 1: Complete RFM Workflow
```typescript
// Calculate and sync RFM segments
const analysis = await customerSegmentationService.calculateRFMScores(companyId);
await customerSegmentationService.syncRFMSegments(companyId, userId);

// Get all RFM segments
const segments = await customerSegmentationService.getSegments(companyId, { 
  segment_type: 'rfm' 
});

// Find champions
const champions = segments.find(s => s.segment_name === 'Champions');
console.log(`${champions.customer_count} champion customers`);
```

### Example 2: Custom Segment for Regional Campaign
```typescript
// Create regional segment
const segment = await customerSegmentationService.createCustomSegment(
  companyId,
  userId,
  {
    segment_name: 'West Coast Active',
    description: 'Active customers in western states',
    criteria: {
      territories: ['West', 'Southwest'],
      min_orders: 2,
      max_days_since_order: 180,
    },
  }
);

// Create regional campaign
const campaign = await customerSegmentationService.createCampaign(
  companyId,
  userId,
  {
    campaign_name: 'West Coast Expansion Sale',
    campaign_type: 'email',
    target_segment_ids: [segment.id],
    subject: 'Special Offer for Our West Coast Customers',
    message: 'We\'re expanding our warehouse network...',
    discount_type: 'percentage',
    discount_value: 15,
    offer_code: 'WEST15',
    status: 'draft',
  }
);

// Launch campaign
await customerSegmentationService.launchCampaign(campaign.id);
```

### Example 3: Win-Back Campaign for At-Risk Customers
```typescript
// Get at-risk segment
const segments = await customerSegmentationService.getSegments(companyId);
const atRisk = segments.find(s => s.segment_name === 'At Risk');

// Create win-back campaign
const campaign = await customerSegmentationService.createCampaign(
  companyId,
  userId,
  {
    campaign_name: 'We Miss You - Special Offer',
    campaign_type: 'email',
    target_segment_ids: [atRisk.id],
    subject: 'We Miss You! Here\'s 20% Off Your Next Order',
    message: 'It\'s been a while since we\'ve seen you...',
    discount_type: 'percentage',
    discount_value: 20,
    offer_code: 'COMEBACK20',
    status: 'draft',
  }
);

await customerSegmentationService.launchCampaign(campaign.id);

// Monitor results
const recipients = await customerSegmentationService.getCampaignRecipients(campaign.id);
console.log(`Campaign sent to ${recipients.length} customers`);
```

## Performance Considerations

### RFM Calculation
- Uses database function for server-side processing
- Percentile calculation scales with customer count
- Consider running during off-peak hours for large datasets
- Results are cached in segment members table

### Segment Recalculation
- Triggered automatically when criteria changes
- Large segments may take time to recalculate
- Use specific criteria to keep segments manageable
- Consider batch processing for very large segments

### Campaign Launch
- Recipient creation is batched
- Large campaigns may take time to process
- Monitor campaign status for completion
- Consider staggered launches for very large campaigns

## Error Handling

All methods throw `ApiError` with appropriate error codes:
- `DATABASE_ERROR`: Database operation failed
- `NOT_FOUND`: Resource not found
- `VALIDATION_ERROR`: Invalid input data

Example error handling:
```typescript
try {
  await customerSegmentationService.createCampaign(companyId, userId, data);
} catch (error) {
  if (error instanceof ApiError) {
    console.error(`Error ${error.code}: ${error.message}`);
  }
}
```

## Best Practices

1. **Regular RFM Updates**: Run RFM analysis weekly or monthly
2. **Segment Strategy**: Define clear strategies for each segment
3. **Campaign Testing**: Start with small test campaigns
4. **Performance Monitoring**: Track campaign metrics regularly
5. **Segment Review**: Review and update custom segments quarterly
6. **Data Quality**: Ensure sales order data is accurate and complete

## Related Services

- `customer.ts`: Customer CRUD operations
- `sales-order.ts`: Order data for RFM calculation
- `interaction.ts`: Customer interaction tracking

## Future Enhancements

- Predictive segment assignment using ML
- Automated campaign triggers
- A/B testing framework
- Advanced analytics and reporting
- Customer journey tracking
- Segment migration analysis

