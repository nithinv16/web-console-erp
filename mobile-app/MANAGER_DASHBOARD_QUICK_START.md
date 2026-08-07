# Manager Dashboard - Quick Start Guide

## Overview

The Manager Dashboard provides comprehensive team performance analytics, pending order tracking, and collection status monitoring for sales managers and business owners.

## Features

### 1. Team Performance Overview
- **Total Visits**: Aggregate visits across all sales representatives
- **Total Orders**: Combined orders from the entire team
- **Total Revenue**: Team-wide revenue generation
- **Average Conversion Rate**: Team average for visit-to-order conversion
- **Active Reps**: Number of sales reps who made at least one visit

### 2. Collection Status
- **Outstanding Amount**: Total receivables across all customers
- **Overdue Amount**: Payments past their due date
- **Due Today**: Payments due on the current date
- **Due This Week**: Payments due in the next 7 days
- **Collected Today**: Payments received today
- **Collection Rate**: Percentage of expected collections received

### 3. Team Performance Table
- Individual sales rep performance metrics:
  - Visits made
  - Orders created
  - Revenue generated
  - Conversion rate
  - Average order value
- Sortable by revenue (highest to lowest)
- Shows top 10 performers by default

### 4. Top Performers Chart
- Visual bar chart showing top 5 performers by revenue
- Quick identification of star performers
- Helps in recognizing and rewarding top talent

### 5. Pending Orders
- List of all pending orders across the team
- Shows:
  - Order number and customer name
  - Sales rep responsible
  - Order amount
  - Days since order creation
  - Urgent orders highlighted (>3 days old)
- Limited to 50 most recent pending orders

### 6. Period Selection
- **Today**: Current day's performance
- **Last 7 Days**: Weekly performance trends
- **Last 30 Days**: Monthly performance overview

## Navigation

### Accessing the Manager Dashboard

1. Open the mobile app
2. Navigate to the Dashboard tab
3. The Sales Rep Dashboard is shown by default
4. Tap the navigation menu or use a button to switch to Manager Dashboard

### Quick Actions

From the Manager Dashboard, you can:
- **Manage Team**: View and manage sales representatives
- **View Detailed Reports**: Access comprehensive analytics
- **Manage Collections**: Track and follow up on payments
- **View All Orders**: See complete order history

## Data Synchronization

The Manager Dashboard automatically syncs data when:
- The app is opened
- Pull-to-refresh is triggered
- Periodic background sync occurs (every 15 minutes)

### Manual Refresh

To manually refresh the dashboard:
1. Pull down on the screen
2. Wait for the sync indicator
3. Data will be updated from the server

## Performance Metrics Explained

### Conversion Rate
```
Conversion Rate = (Total Orders / Total Visits) × 100
```
Indicates how effectively the team converts visits into orders.

### Orders Per Visit
```
Orders Per Visit = Total Orders / Total Visits
```
Average number of orders generated per customer visit.

### Revenue Per Visit
```
Revenue Per Visit = Total Revenue / Total Visits
```
Average revenue generated per customer visit.

### Average Order Value
```
Average Order Value = Total Revenue / Total Orders
```
Average value of each order placed.

### Collection Rate
```
Collection Rate = (Collected This Week / Due This Week) × 100
```
Percentage of expected collections actually received.

## Offline Functionality

The Manager Dashboard works offline with:
- Cached team performance data
- Locally stored pending orders
- Collection status from last sync

**Note**: Data will be updated when internet connection is restored.

## Best Practices

### Daily Review
1. Check team performance metrics every morning
2. Review pending orders and follow up on urgent ones
3. Monitor collection status and overdue amounts
4. Identify low performers and provide support

### Weekly Analysis
1. Compare week-over-week performance
2. Analyze top and low performers
3. Review conversion rates and identify trends
4. Plan team meetings based on insights

### Monthly Planning
1. Review 30-day performance trends
2. Set targets for the next month
3. Recognize top performers
4. Provide training for low performers

## Troubleshooting

### Dashboard Not Loading
- Check internet connection
- Pull to refresh
- Restart the app
- Clear app cache if issue persists

### Missing Data
- Ensure sales reps are syncing their data
- Check that orders are marked as "synced"
- Verify database connectivity

### Incorrect Metrics
- Confirm all sales reps are using the latest app version
- Check for pending sync conflicts
- Verify date/time settings on devices

## Technical Details

### Data Sources
- **Orders**: `orders` table with `sales_rep_id` foreign key
- **Visits**: `customer_visits` table with `sales_rep_id` foreign key
- **Collections**: `customer_ledgers` and `payments` tables
- **Sales Reps**: `sales_reps` table

### Database Queries
The dashboard uses optimized SQL queries with:
- Indexed columns for fast lookups
- Aggregation functions for metrics
- Date range filtering
- JOIN operations for related data

### Performance Optimization
- Data is cached locally for offline access
- Queries are optimized with proper indexes
- Charts use efficient rendering libraries
- Pagination for large datasets

## Support

For issues or questions:
- Contact: support@yourcompany.com
- Documentation: /docs/mobile-app
- Training Videos: /training/manager-dashboard

## Version History

### v1.0.0 (Current)
- Initial release
- Team performance overview
- Collection status tracking
- Pending orders list
- Top performers chart
- Period selection (today/week/month)

## Related Documentation

- [Sales Rep Dashboard Guide](./SALES_REP_DASHBOARD_QUICK_START.md)
- [Offline Sync Guide](./OFFLINE_SYNC_QUICK_START.md)
- [Delivery App Guide](./DELIVERY_APP_QUICK_START.md)
- [Mobile App Setup](./SETUP_GUIDE.md)
