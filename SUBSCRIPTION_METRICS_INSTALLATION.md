# Subscription Metrics - Installation Guide

## Prerequisites

The subscription metrics feature requires the following dependencies to be installed for full functionality.

## Required Dependencies

### Chart.js and React Chart.js 2
For data visualization in the metrics dashboard:

```bash
npm install chart.js react-chartjs-2
```

Or with yarn:

```bash
yarn add chart.js react-chartjs-2
```

## Post-Installation Steps

### 1. Uncomment Chart Imports

After installing the dependencies, update `app/subscriptions/metrics/page.tsx`:

**Replace the placeholder imports:**
```typescript
// Chart.js imports - install with: npm install chart.js react-chartjs-2
// import { Line, Bar } from 'react-chartjs-2';
// ...
```

**With the actual imports:**
```typescript
import { Line, Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend
);
```

**Remove the placeholder components:**
```typescript
// Remove these placeholder components
const Line = ({ data, options }: any) => (...);
const Bar = ({ data, options }: any) => (...);
```

### 2. Set Up Daily Metrics Calculation

Create a cron job or scheduled task to calculate metrics daily:

**Option A: Using Vercel Cron Jobs**

Create `app/api/cron/calculate-metrics/route.ts`:

```typescript
import { NextResponse } from 'next/server';
import { subscriptionMetricsService } from '@/lib/services/subscription-metrics';
import { createClient } from '@/lib/supabase';

export async function GET(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const supabase = createClient();
    
    // Get all companies
    const { data: companies } = await supabase
      .from('companies')
      .select('id');

    if (!companies) {
      return NextResponse.json({ error: 'No companies found' }, { status: 404 });
    }

    // Calculate metrics for each company
    const results = [];
    for (const company of companies) {
      const metrics = await subscriptionMetricsService.calculateDailyMetrics(company.id);
      results.push({ company_id: company.id, metrics });
    }

    return NextResponse.json({ 
      success: true, 
      calculated: results.length,
      results 
    });
  } catch (error) {
    console.error('Error calculating metrics:', error);
    return NextResponse.json(
      { error: 'Failed to calculate metrics' },
      { status: 500 }
    );
  }
}
```

Add to `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/calculate-metrics",
      "schedule": "0 0 * * *"
    }
  ]
}
```

**Option B: Using Node-Cron (Self-hosted)**

Install node-cron:
```bash
npm install node-cron
```

Create `scripts/calculate-daily-metrics.ts`:

```typescript
import cron from 'node-cron';
import { subscriptionMetricsService } from '@/lib/services/subscription-metrics';
import { createClient } from '@/lib/supabase';

// Run daily at midnight
cron.schedule('0 0 * * *', async () => {
  console.log('Calculating daily subscription metrics...');
  
  const supabase = createClient();
  const { data: companies } = await supabase
    .from('companies')
    .select('id');

  if (!companies) {
    console.error('No companies found');
    return;
  }

  for (const company of companies) {
    try {
      await subscriptionMetricsService.calculateDailyMetrics(company.id);
      console.log(`Metrics calculated for company ${company.id}`);
    } catch (error) {
      console.error(`Error calculating metrics for company ${company.id}:`, error);
    }
  }
});
```

### 3. Add to Navigation

Update your navigation menu to include the metrics dashboard:

```typescript
// In your navigation component
{
  title: 'Subscription Metrics',
  path: '/subscriptions/metrics',
  icon: <ShowChart />
}
```

### 4. Configure Environment Variables

Add to `.env.local` (if using cron jobs):

```env
CRON_SECRET=your-secure-random-string
```

## Verification

### 1. Test API Endpoints

```bash
# Get current metrics
curl http://localhost:3000/api/subscriptions/metrics?type=current

# Get MRR trend
curl http://localhost:3000/api/subscriptions/metrics?type=trend&months=12

# Get churn analysis
curl http://localhost:3000/api/subscriptions/metrics?type=churn&period=month
```

### 2. Access Dashboard

Navigate to: `http://localhost:3000/subscriptions/metrics`

You should see:
- Key metric cards (MRR, ARR, Active Subscriptions, Churn Rate)
- Interactive tabs with charts and tables
- Data visualization (after installing chart.js)

### 3. Verify Daily Calculation

Run manually to test:

```typescript
import { subscriptionMetricsService } from '@/lib/services/subscription-metrics';

const metrics = await subscriptionMetricsService.calculateDailyMetrics('your-company-id');
console.log(metrics);
```

## Troubleshooting

### Charts Not Displaying

**Issue**: Charts show "Install chart.js" message

**Solution**: 
1. Install dependencies: `npm install chart.js react-chartjs-2`
2. Uncomment chart imports in `app/subscriptions/metrics/page.tsx`
3. Remove placeholder components
4. Restart dev server

### Metrics Not Calculating

**Issue**: Metrics show zero or null values

**Solution**:
1. Verify subscriptions exist in database
2. Check subscription status is 'active'
3. Ensure plan prices are set correctly
4. Run manual calculation to test

### API Returns 401 Unauthorized

**Issue**: Cannot access metrics API

**Solution**:
1. Verify user is authenticated
2. Check user has company assigned
3. Verify RLS policies are enabled

### Cron Job Not Running

**Issue**: Daily metrics not updating

**Solution**:
1. Verify cron configuration
2. Check CRON_SECRET environment variable
3. Review server logs for errors
4. Test endpoint manually

## Performance Optimization

### Database Indexes

Ensure these indexes exist (should be created by migration):

```sql
CREATE INDEX IF NOT EXISTS idx_subscription_metrics_company_date 
  ON subscription_metrics(company_id, metric_date);

CREATE INDEX IF NOT EXISTS idx_customer_subscriptions_status 
  ON customer_subscriptions(status);

CREATE INDEX IF NOT EXISTS idx_customer_subscriptions_next_billing 
  ON customer_subscriptions(next_billing_date);
```

### Caching

Consider caching metrics for frequently accessed data:

```typescript
// Example with Redis
import { redis } from '@/lib/redis';

const cacheKey = `metrics:${companyId}:${date}`;
const cached = await redis.get(cacheKey);

if (cached) {
  return JSON.parse(cached);
}

const metrics = await subscriptionMetricsService.calculateDailyMetrics(companyId);
await redis.setex(cacheKey, 3600, JSON.stringify(metrics)); // Cache for 1 hour

return metrics;
```

## Next Steps

1. ✅ Install chart.js dependencies
2. ✅ Set up daily cron job
3. ✅ Add to navigation menu
4. ✅ Test all API endpoints
5. ✅ Verify dashboard displays correctly
6. ⬜ Configure monitoring alerts
7. ⬜ Set up automated reports
8. ⬜ Integrate with business intelligence tools

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review `SUBSCRIPTION_METRICS_QUICK_START.md` for usage examples
3. Check server logs for error messages
4. Verify database schema is up to date

## Related Documentation

- `SUBSCRIPTION_METRICS_QUICK_START.md` - Usage guide
- `TASK_18.6_COMPLETION_SUMMARY.md` - Implementation details
- `sql/subscription_billing_migration.sql` - Database schema
