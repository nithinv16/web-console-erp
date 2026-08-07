# CRM Dashboard Module

## Overview

The CRM Dashboard provides comprehensive analytics and visualization for customer relationship management, including pipeline visualization, conversion metrics, sales velocity tracking, and win/loss analysis.

## Requirements Fulfilled

- **Requirement 7.3**: Display opportunities by stage with probability and value
- **Requirement 11.2**: Show sales analytics including conversion rates, sales velocity, and win/loss analysis

## Features

### 1. Pipeline Visualization
- **Sales Funnel**: Visual representation of deals moving through stages
- **Pipeline by Stage**: Bar chart showing value distribution across stages
- **Stage Breakdown**: Detailed count and value for each pipeline stage

### 2. Conversion Rate Metrics
- **Stage-by-Stage Conversion**: Track conversion rates between each stage
  - Draft → Confirmed
  - Confirmed → Shipped
  - Shipped → Delivered
- **Overall Conversion Rate**: End-to-end conversion tracking
- **Visual Progress Bars**: Easy-to-understand conversion visualization

### 3. Sales Velocity Tracking
- **Average Days to Close**: Time from order creation to delivery
- **Average Deal Size**: Mean value of closed deals
- **Deals in Pipeline**: Current active opportunities
- **Daily Velocity**: Revenue generation rate per day

### 4. Win/Loss Analysis
- **Won Deals**: Count and total value of successful deals
- **Lost Deals**: Count and total value of cancelled orders
- **Win Rate**: Percentage of deals won vs total deals
- **Loss Reasons**: Top reasons for deal cancellation
- **Win/Loss Trend**: Historical trend of wins and losses over time

### 5. Customer Metrics
- **Total Customers**: All customers in the system
- **Active Customers**: Currently active customer accounts
- **New Customers**: Customers added in the selected period
- **Average Customer Value**: Mean revenue per customer
- **Customer Segments**: Distribution by customer type
- **Top Customers**: Highest revenue-generating customers

### 6. Interaction Tracking
- **Total Interactions**: All customer touchpoints
- **Interactions by Type**: Distribution across call, email, meeting, etc.
- **Recent Activity**: Latest customer interactions

### 7. Support Metrics
- **Total Tickets**: All support tickets in period
- **Open Tickets**: Currently unresolved tickets
- **Average Resolution Time**: Mean time to resolve tickets
- **Tickets by Status**: Distribution across open, in progress, resolved
- **Tickets by Priority**: Distribution across low, medium, high, urgent

## Components

### CRMDashboardPage (`app/crm/dashboard/page.tsx`)

Main dashboard component with four tabs:
1. **Pipeline Tab**: Funnel, stage breakdown, velocity metrics, trends
2. **Conversion Tab**: Conversion rates, interaction metrics, support metrics
3. **Win/Loss Tab**: Win/loss summary, distribution, loss reasons, trends
4. **Customers Tab**: Customer metrics, segments, top customers

### CRMAnalyticsService (`lib/services/crm-analytics.ts`)

Service class providing analytics data:

#### Methods

1. **getSalesPipeline(companyId, filters)**
   - Returns pipeline stages with count, value, and percentage
   - Filters: start_date, end_date, warehouse_id

2. **getConversionMetrics(companyId, filters)**
   - Calculates conversion rates between stages
   - Returns stage-by-stage and overall conversion rates

3. **getSalesVelocity(companyId, filters)**
   - Calculates velocity metrics
   - Returns avg days to close, deal size, pipeline count, daily velocity

4. **getWinLossAnalysis(companyId, filters)**
   - Analyzes won vs lost deals
   - Returns counts, values, win rate, loss reasons, trends

5. **getCustomerMetrics(companyId, filters)**
   - Provides customer analytics
   - Returns total, active, new customers, segments, top customers

6. **getInteractionMetrics(companyId, filters)**
   - Tracks customer interactions
   - Returns total interactions, breakdown by type

7. **getSupportMetrics(companyId, filters)**
   - Analyzes support tickets
   - Returns ticket counts, resolution time, status breakdown

8. **getCRMTrends(companyId, filters)**
   - Provides time-series data
   - Returns orders, customers, interactions over time

## Usage

### Accessing the Dashboard

Navigate to `/crm/dashboard` to view the CRM analytics dashboard.

### Date Range Selection

Use the date range selector to filter data:
- Last 7 Days
- Last 30 Days
- Last 90 Days
- Last 6 Months
- Last Year

### Tab Navigation

Switch between tabs to view different aspects of CRM analytics:
- **Pipeline**: Focus on deal flow and velocity
- **Conversion**: Analyze conversion rates and engagement
- **Win/Loss**: Understand deal outcomes
- **Customers**: Review customer metrics and segments

## Data Sources

The dashboard aggregates data from multiple tables:
- `sales_orders`: Pipeline stages, deal values, win/loss data
- `customers`: Customer counts, segments, status
- `customer_interactions`: Interaction tracking
- `support_tickets`: Support metrics

## Calculations

### Sales Velocity Formula
```
Daily Velocity = (Avg Deal Size × Deals in Pipeline) / Avg Days to Close
```

### Conversion Rate Formula
```
Conversion Rate = (Orders in Next Stage / Orders in Current Stage) × 100
```

### Win Rate Formula
```
Win Rate = (Won Deals / Total Deals) × 100
```

## Visualizations

The dashboard uses Recharts library for data visualization:
- **Funnel Chart**: Sales pipeline funnel
- **Bar Chart**: Pipeline by stage, conversion comparison
- **Pie Chart**: Win/loss distribution, interaction types
- **Line Chart**: Win/loss trends over time
- **Area Chart**: Sales trends

## Performance Considerations

- All analytics queries are optimized with proper filters
- Data is loaded in parallel using Promise.all
- Results are cached in component state
- Refresh button allows manual data reload

## Future Enhancements

1. **Lead and Opportunity Tracking**: Once lead/opportunity modules are implemented
2. **Predictive Analytics**: Forecast future pipeline value
3. **Sales Rep Comparison**: Compare performance across team members
4. **Custom Date Ranges**: Allow user-defined date ranges
5. **Export Functionality**: Export dashboard data to PDF/Excel
6. **Real-time Updates**: WebSocket integration for live data
7. **Drill-down Capability**: Click charts to view detailed records
8. **Goal Tracking**: Set and track sales targets

## Integration Points

### With Sales Module
- Uses sales_orders table for pipeline data
- Tracks order status transitions
- Calculates deal values and timelines

### With Customer Module
- Pulls customer data for metrics
- Tracks customer lifecycle
- Segments customers by type

### With CRM Module
- Integrates interaction tracking
- Monitors support ticket metrics
- Provides holistic customer view

## Testing

To test the CRM dashboard:

1. Ensure you have sample data:
   - Sales orders in various stages
   - Customer records with different types
   - Customer interactions logged
   - Support tickets created

2. Navigate to `/crm/dashboard`

3. Verify all metrics display correctly

4. Test date range filtering

5. Switch between tabs to ensure all visualizations load

6. Check that charts render properly with data

## Troubleshooting

### No Data Displayed
- Verify company_id is set in user context
- Check that sales orders exist for the company
- Ensure date range includes existing data

### Charts Not Rendering
- Check browser console for errors
- Verify Recharts library is installed
- Ensure data format matches chart expectations

### Slow Performance
- Reduce date range to limit data volume
- Check database indexes on filtered columns
- Consider implementing data caching

## Related Files

- `app/sales/pipeline/page.tsx`: Sales-focused pipeline view
- `lib/services/sales-analytics.ts`: Sales analytics service
- `lib/services/customer.ts`: Customer service
- `lib/services/interaction.ts`: Interaction service
- `lib/services/support.ts`: Support ticket service

## API Reference

See `lib/services/crm-analytics.ts` for detailed API documentation of all analytics methods.
