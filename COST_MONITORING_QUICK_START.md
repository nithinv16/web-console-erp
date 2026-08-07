# Cost Monitoring & Budget Controls - Quick Start Guide

This guide will help you quickly set up and use the AWS AI cost monitoring and budget control system.

## Prerequisites

- AWS AI services configured (Bedrock, Translate, etc.)
- Redis or DynamoDB for caching (optional but recommended)
- Admin access to the ERP system

## Quick Setup

### 1. Configure Budget Limits

Add to your `.env.local`:

```env
# Daily budget limit (USD)
AWS_AI_DAILY_BUDGET=10.00

# Monthly budget limit (USD)
AWS_AI_MONTHLY_BUDGET=300.00

# Warning threshold (75% of budget)
AWS_AI_WARNING_THRESHOLD=75

# Critical threshold (90% of budget)
AWS_AI_CRITICAL_THRESHOLD=90
```

### 2. Start Budget Monitoring

Add to your application startup (e.g., `app/layout.tsx` or a server component):

```typescript
import { startBudgetMonitoring } from '@/lib/services/aws/budget-alerts';

// Start monitoring (checks every 5 minutes)
if (typeof window === 'undefined') {
  // Server-side only
  startBudgetMonitoring(5);
}
```

### 3. Track AI Service Costs

Wrap your AI service calls with cost tracking:

```typescript
import { trackOperationCost, getCostTracker } from '@/lib/services/aws/ai-cost-tracker';

// Example: Track Bedrock NLP call
async function callBedrockNLP(prompt: string, userId: string) {
  const tracker = getCostTracker();
  
  // Make the API call
  const result = await bedrockClient.invoke({
    prompt,
    maxTokens: 1000,
  });
  
  // Calculate and track cost
  const cost = tracker.calculateBedrockCost(result.usage.totalTokens);
  trackOperationCost('bedrock', 'nlp-query', cost, {
    userId,
    tokensUsed: result.usage.totalTokens,
    cached: false,
  });
  
  return result;
}
```

### 4. Access the Dashboard

Navigate to: `http://localhost:3000/admin/ai-costs`

The dashboard shows:
- Real-time budget status
- Cost breakdowns by service
- Caching effectiveness
- User and transaction costs
- Daily trends

## Common Use Cases

### Monitor Daily Costs

```typescript
import { getCostMonitor } from '@/lib/services/aws/cost-monitor';

const monitor = getCostMonitor();
const metrics = monitor.getCostMetrics();

console.log(`Today's cost: $${metrics.current.today.toFixed(2)}`);
console.log(`Monthly projection: $${metrics.projected.monthlyProjection.toFixed(2)}`);
```

### Check Budget Status

```typescript
const budgetStatus = monitor.getBudgetStatus();

if (budgetStatus.daily.status === 'exceeded') {
  console.log('Daily budget exceeded!');
  console.log(`Spent: $${budgetStatus.daily.spent}`);
  console.log(`Budget: $${budgetStatus.daily.budget}`);
}
```

### Configure Alerts

```typescript
import { getBudgetAlertManager } from '@/lib/services/aws/budget-alerts';

const alertManager = getBudgetAlertManager();

alertManager.updateConfig({
  enabled: true,
  channels: {
    email: true,
    inApp: true,
  },
  recipients: {
    emails: ['admin@example.com'],
  },
  thresholds: {
    warning: 75,
    critical: 90,
  },
});
```

### Check Caching Effectiveness

```typescript
const cachingMetrics = monitor.getCachingMetrics();

console.log(`Cache hit rate: ${(cachingMetrics.hitRate * 100).toFixed(1)}%`);
console.log(`Cost saved: $${cachingMetrics.costSaved.toFixed(2)}`);
console.log(`Meets 70% target: ${cachingMetrics.meetsTarget}`);

// Check by service
Object.entries(cachingMetrics.byService).forEach(([service, stats]) => {
  console.log(`${service}: ${(stats.hitRate * 100).toFixed(1)}% hit rate`);
});
```

### Get Cost Per User

```typescript
const userCosts = monitor.getCostPerUser();

console.log('Top 5 users by cost:');
userCosts.slice(0, 5).forEach(user => {
  console.log(`${user.userId}: $${user.totalCost.toFixed(2)}`);
  console.log(`  Requests: ${user.requestCount}`);
  console.log(`  Avg per request: $${user.averageCostPerRequest.toFixed(4)}`);
});
```

### Handle Throttling

```typescript
import { getBudgetAlertManager } from '@/lib/services/aws/budget-alerts';

const alertManager = getBudgetAlertManager();

// Check if service is throttled
if (alertManager.isServiceThrottled('bedrock')) {
  console.log('Bedrock is throttled - using cache only');
  // Fall back to cached responses or mock implementation
}

// Get active throttle actions
const throttles = alertManager.getActiveThrottleActions();
throttles.forEach(action => {
  console.log(`${action.action} on ${action.services.join(', ')}`);
  console.log(`Reason: ${action.reason}`);
});
```

## API Endpoints

### Get Cost Metrics
```bash
curl http://localhost:3000/api/admin/ai-costs/metrics
```

### Get Budget Status
```bash
curl http://localhost:3000/api/admin/ai-costs/budget
```

### Get Caching Metrics
```bash
curl http://localhost:3000/api/admin/ai-costs/caching
```

### Get User Costs
```bash
curl http://localhost:3000/api/admin/ai-costs/users
```

### Get Alert History
```bash
curl http://localhost:3000/api/admin/ai-costs/alerts
```

### Acknowledge Alert
```bash
curl -X POST http://localhost:3000/api/admin/ai-costs/alerts \
  -H "Content-Type: application/json" \
  -d '{"action":"acknowledge","alertId":"alert_123","acknowledgedBy":"admin"}'
```

### Trigger Manual Budget Check
```bash
curl -X POST http://localhost:3000/api/admin/ai-costs/alerts \
  -H "Content-Type: application/json" \
  -d '{"action":"check"}'
```

## Cost Optimization Tips

### 1. Maximize Caching
- Target: 70%+ cache hit rate
- Cache common queries aggressively
- Use longer TTL for stable data
- Pre-warm cache for frequent queries

### 2. Monitor High-Cost Services
- Check dashboard daily
- Identify top 3 most expensive services
- Optimize usage patterns
- Consider batch processing

### 3. Educate Users
- Identify high-cost users
- Share best practices
- Encourage cache-friendly queries
- Limit unnecessary API calls

### 4. Use Batch Processing
- Batch translate requests
- Batch comprehend analysis
- Use SageMaker batch inference
- Schedule non-urgent tasks

### 5. Implement Smart Throttling
- Set realistic budgets
- Configure appropriate thresholds
- Test throttling behavior
- Have fallback strategies

## Troubleshooting

### Budget Exceeded
1. Check dashboard for cost breakdown
2. Review throttling recommendations
3. Temporarily disable non-critical services
4. Increase cache-only mode

### Low Cache Hit Rate
1. Review cache configuration
2. Increase cache TTL
3. Implement pre-warming
4. Check cache key generation

### Missing Cost Data
1. Verify cost tracking is enabled
2. Check API calls are wrapped with tracking
3. Review error logs
4. Ensure services are configured

### Alerts Not Sending
1. Check alert configuration
2. Verify email/webhook settings
3. Review rate limiting settings
4. Check error logs

## Best Practices

1. **Set Realistic Budgets**: Start high, adjust based on usage
2. **Monitor Daily**: Check dashboard every day
3. **Review Alerts**: Investigate all alerts promptly
4. **Optimize Caching**: Aim for 70%+ hit rate
5. **Analyze Trends**: Look for unusual patterns
6. **Document Changes**: Track budget and threshold changes
7. **Regular Reviews**: Monthly cost optimization sessions

## Next Steps

1. ✅ Configure budget limits
2. ✅ Start budget monitoring
3. ✅ Track AI service costs
4. ✅ Access the dashboard
5. ⬜ Configure alert recipients
6. ⬜ Set up webhook notifications
7. ⬜ Optimize caching strategies
8. ⬜ Review monthly costs

## Support

For detailed documentation, see:
- `lib/services/aws/COST_MONITORING_README.md`
- `lib/services/aws/ai-cost-tracker.ts`
- `lib/services/aws/cost-monitor.ts`
- `lib/services/aws/budget-alerts.ts`

## Example Integration

Complete example of integrating cost monitoring:

```typescript
// app/api/ai/query/route.ts
import { NextResponse } from 'next/server';
import { getCostTracker, trackOperationCost } from '@/lib/services/aws/ai-cost-tracker';
import { getBudgetAlertManager } from '@/lib/services/aws/budget-alerts';
import { bedrockClient } from '@/lib/services/aws/bedrock-client';

export async function POST(request: Request) {
  try {
    const { prompt, userId } = await request.json();
    
    // Check if service is throttled
    const alertManager = getBudgetAlertManager();
    if (alertManager.isServiceThrottled('bedrock')) {
      return NextResponse.json(
        { error: 'Service temporarily throttled due to budget limits' },
        { status: 429 }
      );
    }
    
    // Make AI call
    const result = await bedrockClient.invoke({
      prompt,
      maxTokens: 1000,
    });
    
    // Track cost
    const tracker = getCostTracker();
    const cost = tracker.calculateBedrockCost(result.usage.totalTokens);
    trackOperationCost('bedrock', 'nlp-query', cost, {
      userId,
      tokensUsed: result.usage.totalTokens,
      cached: false,
    });
    
    return NextResponse.json({
      response: result.text,
      cost: cost.toFixed(4),
      tokensUsed: result.usage.totalTokens,
    });
  } catch (error) {
    console.error('AI query failed:', error);
    return NextResponse.json(
      { error: 'Failed to process query' },
      { status: 500 }
    );
  }
}
```

## Success Metrics

Track these metrics to measure success:

- **Cache Hit Rate**: Target >70%
- **Daily Budget Adherence**: Stay within budget 95% of days
- **Monthly Budget Adherence**: Stay within budget every month
- **Alert Response Time**: Acknowledge alerts within 1 hour
- **Cost Per User**: Maintain <$2/user/month
- **Cost Per Request**: Optimize to <$0.01/request

## Conclusion

You now have a comprehensive cost monitoring and budget control system for your AWS AI services. Monitor regularly, optimize caching, and respond to alerts promptly to keep costs under control.
