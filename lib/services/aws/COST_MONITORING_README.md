# AWS AI Cost Monitoring & Budget Controls

Comprehensive cost monitoring and budget management system for AWS AI services.

## Overview

This system provides real-time cost tracking, budget alerts, automatic throttling, and detailed analytics for all AWS AI services including Bedrock, Translate, Transcribe, Polly, Comprehend, Forecast, and SageMaker.

## Components

### 1. Cost Tracker (`ai-cost-tracker.ts`)

Core cost tracking functionality that records every AI service call with associated costs.

**Features:**
- Track costs by service, operation, user, and tenant
- Calculate costs based on service-specific pricing (tokens, characters, minutes, requests)
- Daily and monthly cost aggregation
- Budget threshold monitoring
- Automatic alert generation

**Usage:**
```typescript
import { getCostTracker, trackOperationCost } from '@/lib/services/aws/ai-cost-tracker';

// Track a Bedrock operation
const tracker = getCostTracker();
const cost = tracker.calculateBedrockCost(1500); // 1500 tokens
trackOperationCost('bedrock', 'nlp-query', cost, {
  userId: 'user123',
  tenantId: 'tenant456',
  tokensUsed: 1500,
  cached: false,
});

// Get cost summary
const summary = tracker.getCostSummary(startTime, endTime);
console.log(`Total cost: $${summary.totalCost}`);
console.log(`Cache hit rate: ${summary.cacheHitRate * 100}%`);
```

### 2. Cost Monitor (`cost-monitor.ts`)

Advanced analytics and monitoring service that provides comprehensive cost insights.

**Features:**
- Real-time cost metrics (today, week, month)
- Cost projections and trends
- Breakdown by service, operation, user, tenant
- Caching effectiveness monitoring
- Budget status tracking
- Throttling recommendations

**Usage:**
```typescript
import { getCostMonitor } from '@/lib/services/aws/cost-monitor';

const monitor = getCostMonitor();

// Get comprehensive metrics
const metrics = monitor.getCostMetrics();
console.log(`Today's cost: $${metrics.current.today}`);
console.log(`Monthly projection: $${metrics.projected.monthlyProjection}`);
console.log(`Cache hit rate: ${metrics.efficiency.cacheHitRate * 100}%`);

// Get cost per user
const userCosts = monitor.getCostPerUser();
userCosts.forEach(user => {
  console.log(`${user.userId}: $${user.totalCost} (${user.requestCount} requests)`);
});

// Check if throttling is needed
if (monitor.shouldThrottle()) {
  console.log('Budget exceeded - throttling recommended');
  const recommendations = monitor.getThrottlingRecommendations();
  console.log(recommendations);
}

// Get caching metrics
const cachingMetrics = monitor.getCachingMetrics();
console.log(`Cache hit rate: ${cachingMetrics.hitRate * 100}%`);
console.log(`Cost saved: $${cachingMetrics.costSaved}`);
console.log(`Meets target: ${cachingMetrics.meetsTarget}`);
```

### 3. Budget Alerts (`budget-alerts.ts`)

Automated alert system that sends notifications when budget thresholds are exceeded.

**Features:**
- Multi-channel alerts (email, SMS, in-app, webhook)
- Configurable thresholds (warning, critical)
- Rate limiting to prevent alert spam
- Alert acknowledgment tracking
- Automatic throttling when budget exceeded
- Daily summary reports

**Usage:**
```typescript
import { getBudgetAlertManager, startBudgetMonitoring } from '@/lib/services/aws/budget-alerts';

// Configure alerts
const alertManager = getBudgetAlertManager();
alertManager.updateConfig({
  enabled: true,
  channels: {
    email: true,
    sms: false,
    inApp: true,
    webhook: true,
  },
  recipients: {
    emails: ['admin@example.com', 'finance@example.com'],
    webhookUrl: 'https://your-webhook-url.com/alerts',
  },
  thresholds: {
    warning: 75,  // 75% of budget
    critical: 90, // 90% of budget
  },
});

// Start automatic monitoring (checks every 5 minutes)
const monitoringInterval = startBudgetMonitoring(5);

// Manual check
await alertManager.checkAndAlert();

// Get alert history
const alerts = alertManager.getAlertHistory();
alerts.forEach(alert => {
  console.log(`${alert.alert.level}: ${alert.alert.message}`);
  console.log(`Sent via: ${alert.channels.join(', ')}`);
});

// Acknowledge an alert
alertManager.acknowledgeAlert('alert_id', 'admin_user');

// Check if service is throttled
if (alertManager.isServiceThrottled('bedrock')) {
  console.log('Bedrock service is currently throttled');
}
```

### 4. Admin Dashboard (`app/admin/ai-costs/page.tsx`)

Comprehensive web dashboard for monitoring and managing AI costs.

**Features:**
- Real-time cost metrics
- Budget status with visual indicators
- Service-wise cost breakdown
- Caching effectiveness monitoring
- User and transaction cost analysis
- Daily cost trends
- Alert management

**Access:**
Navigate to `/admin/ai-costs` in your browser.

## Configuration

Configure cost controls in `.env.local`:

```env
# Daily budget limit (USD)
AWS_AI_DAILY_BUDGET=10.00

# Monthly budget limit (USD)
AWS_AI_MONTHLY_BUDGET=300.00

# Warning threshold (percentage)
AWS_AI_WARNING_THRESHOLD=75

# Critical threshold (percentage)
AWS_AI_CRITICAL_THRESHOLD=90
```

## API Endpoints

### GET `/api/admin/ai-costs/metrics`
Returns comprehensive cost metrics including current costs, projections, breakdowns, and trends.

### GET `/api/admin/ai-costs/budget`
Returns current budget status for daily and monthly budgets with alerts.

### GET `/api/admin/ai-costs/caching`
Returns caching effectiveness metrics including hit rates and cost savings.

### GET `/api/admin/ai-costs/users`
Returns cost breakdown by user with optional time range filters.

### GET `/api/admin/ai-costs/transactions`
Returns cost breakdown by transaction type with trend analysis.

### GET `/api/admin/ai-costs/alerts`
Returns alert history with optional time filter.

### POST `/api/admin/ai-costs/alerts`
Manage alerts (acknowledge, trigger manual check).

## Automatic Throttling

When budget thresholds are exceeded, the system automatically applies throttling:

1. **Warning Level (75%)**: Alerts sent, no throttling
2. **Critical Level (90%)**: Alerts sent, throttling recommendations provided
3. **Exceeded (100%)**: Automatic throttling applied to top 3 most expensive services

**Throttle Actions:**
- `disable`: Completely disable the service
- `reduce`: Reduce request rate by 50%
- `cache-only`: Only serve cached responses

**Example:**
```typescript
const alertManager = getBudgetAlertManager();

// Check active throttle actions
const activeThrottles = alertManager.getActiveThrottleActions();
activeThrottles.forEach(action => {
  console.log(`Action: ${action.action}`);
  console.log(`Services: ${action.services.join(', ')}`);
  console.log(`Reason: ${action.reason}`);
});

// Remove throttle for a service
alertManager.removeThrottle('bedrock');
```

## Cost Optimization Tips

### 1. Improve Caching
Target: 70%+ cache hit rate

```typescript
// Check current cache performance
const cachingMetrics = monitor.getCachingMetrics();
if (!cachingMetrics.meetsTarget) {
  console.log('Cache hit rate below target');
  Object.entries(cachingMetrics.byService).forEach(([service, stats]) => {
    if (stats.hitRate < 0.7) {
      console.log(`${service}: ${stats.hitRate * 100}% - needs improvement`);
    }
  });
}
```

### 2. Monitor High-Cost Services
```typescript
const metrics = monitor.getCostMetrics();
const sortedServices = Object.entries(metrics.breakdown.byService)
  .sort(([, a], [, b]) => b - a);

console.log('Top 3 most expensive services:');
sortedServices.slice(0, 3).forEach(([service, cost]) => {
  const percentage = (cost / metrics.current.thisMonth) * 100;
  console.log(`${service}: $${cost.toFixed(2)} (${percentage.toFixed(1)}%)`);
});
```

### 3. Identify High-Cost Users
```typescript
const userCosts = monitor.getCostPerUser();
const topUsers = userCosts.slice(0, 5);

console.log('Top 5 users by cost:');
topUsers.forEach(user => {
  console.log(`${user.userId}: $${user.totalCost.toFixed(2)}`);
  console.log(`  Avg per request: $${user.averageCostPerRequest.toFixed(4)}`);
  console.log(`  Top services:`, user.topServices);
});
```

### 4. Analyze Transaction Costs
```typescript
const transactionCosts = monitor.getCostPerTransaction();

console.log('Transaction cost analysis:');
transactionCosts.forEach(tx => {
  console.log(`${tx.transactionType}:`);
  console.log(`  Avg cost: $${tx.averageCost.toFixed(4)}`);
  console.log(`  Total: $${tx.totalCost.toFixed(2)} (${tx.totalTransactions} txs)`);
  console.log(`  Trend: ${tx.costTrend}`);
});
```

## Monitoring Best Practices

1. **Set Realistic Budgets**: Start with higher budgets and adjust based on actual usage
2. **Monitor Daily**: Check the dashboard daily to catch issues early
3. **Optimize Caching**: Aim for 70%+ cache hit rate to maximize savings
4. **Review Alerts**: Acknowledge and investigate all alerts promptly
5. **Analyze Trends**: Look for unusual spikes or patterns in cost trends
6. **User Education**: Identify and educate high-cost users on best practices
7. **Regular Reviews**: Conduct monthly cost reviews and optimization sessions

## Troubleshooting

### High Costs
1. Check cache hit rate - should be >70%
2. Identify top services and optimize usage
3. Review high-cost users and transactions
4. Check for unnecessary API calls

### Low Cache Hit Rate
1. Increase cache TTL for stable data
2. Implement more aggressive caching strategies
3. Review cache key generation logic
4. Consider pre-warming cache for common queries

### Alert Fatigue
1. Adjust threshold percentages
2. Increase rate limiting (maxAlertsPerHour)
3. Use webhook for aggregated alerts
4. Review and acknowledge alerts promptly

### Budget Exceeded
1. Review throttling recommendations
2. Temporarily disable non-critical services
3. Increase cache-only mode
4. Request budget increase if justified

## Integration Example

Complete integration example:

```typescript
import { getCostTracker, trackOperationCost } from '@/lib/services/aws/ai-cost-tracker';
import { getCostMonitor } from '@/lib/services/aws/cost-monitor';
import { startBudgetMonitoring } from '@/lib/services/aws/budget-alerts';

// Initialize monitoring
const monitor = getCostMonitor();
const tracker = getCostTracker();

// Start automatic budget monitoring
startBudgetMonitoring(5); // Check every 5 minutes

// Track an AI operation
async function callAIService(service: string, operation: string, params: any) {
  const startTime = Date.now();
  
  try {
    // Check if service is throttled
    const alertManager = getBudgetAlertManager();
    if (alertManager.isServiceThrottled(service)) {
      throw new Error(`Service ${service} is currently throttled`);
    }

    // Make AI service call
    const result = await actualAIServiceCall(params);
    
    // Calculate and track cost
    const cost = calculateCost(service, result);
    trackOperationCost(service, operation, cost, {
      userId: params.userId,
      tenantId: params.tenantId,
      cached: false,
    });

    return result;
  } catch (error) {
    console.error(`AI service call failed:`, error);
    throw error;
  }
}
```

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review API endpoint responses for errors
3. Check CloudWatch logs for detailed error messages
4. Contact the development team

## License

Internal use only - Part of the ERP system.
