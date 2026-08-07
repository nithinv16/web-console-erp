# Post-Deployment Monitoring - Quick Start Guide

## Overview

The Post-Deployment Monitoring system provides comprehensive tracking of application health, performance, errors, and user adoption after deployment. This guide will help you set up and use the monitoring features effectively.

## Features

### 1. Error Tracking
- Real-time error logging
- Error rate calculation
- Error severity classification
- Top errors identification
- Error resolution tracking

### 2. Performance Monitoring
- API response time tracking
- Database query performance
- Page load time monitoring
- Slowest endpoint identification
- Performance trend analysis

### 3. User Adoption Metrics
- Daily/Weekly/Monthly active users
- User growth rate
- Feature usage tracking
- Session duration monitoring
- User engagement analysis

### 4. System Health Monitoring
- Database health checks
- API health status
- Storage health monitoring
- Overall system health assessment
- Automated health alerts

### 5. User Feedback Collection
- Bug reports
- Feature requests
- Improvement suggestions
- User praise and complaints
- Feedback status tracking

## Quick Start

### Step 1: Run Database Migration

```bash
# Apply the monitoring migration
psql -h your-db-host -U your-db-user -d your-db-name -f sql/post_deployment_monitoring_migration.sql
```

Or using Supabase CLI:

```bash
supabase db push
```

### Step 2: Configure Environment Variables

Add to your `.env.production`:

```env
# Monitoring Configuration
ENABLE_PERFORMANCE_MONITORING=true
ENABLE_ERROR_TRACKING=true
ENABLE_USER_ADOPTION_TRACKING=true

# Alert Configuration (optional)
SLACK_WEBHOOK_URL=your-slack-webhook-url
ALERT_EMAIL=admin@yourdomain.com

# Monitoring Thresholds
ERROR_RATE_WARNING_THRESHOLD=2
ERROR_RATE_CRITICAL_THRESHOLD=5
RESPONSE_TIME_WARNING_THRESHOLD=1000
RESPONSE_TIME_CRITICAL_THRESHOLD=2000
```

### Step 3: Integrate Error Tracking

Add error tracking to your application:

```typescript
// In your error boundary or error handler
import { PostDeploymentMonitoringService } from '@/lib/services/post-deployment-monitoring'

try {
  // Your code
} catch (error) {
  await PostDeploymentMonitoringService.logError({
    error_type: 'client',
    error_message: error.message,
    error_stack: error.stack,
    severity: 'high',
    url: window.location.href,
    metadata: {
      component: 'YourComponent',
      action: 'specificAction'
    }
  })
}
```

### Step 4: Track Feature Usage

Add feature usage tracking:

```typescript
import { PostDeploymentMonitoringService } from '@/lib/services/post-deployment-monitoring'

// Track when a feature is used
const handleFeatureUse = async () => {
  const startTime = Date.now()
  
  // Your feature logic
  
  const timeSpent = Date.now() - startTime
  await PostDeploymentMonitoringService.trackFeatureUsage(
    'feature_name',
    userId,
    companyId,
    timeSpent
  )
}
```

### Step 5: Access Monitoring Dashboard

Navigate to `/monitoring/dashboard` to view:
- System health status
- Error rates and trends
- Performance metrics
- Active user counts
- Top errors
- Slowest endpoints
- Feature adoption

### Step 6: Collect User Feedback

Navigate to `/monitoring/feedback` to:
- Submit new feedback
- View all feedback
- Update feedback status
- Track feedback resolution

## Usage Examples

### Example 1: Check System Health

```typescript
import { PostDeploymentMonitoringService } from '@/lib/services/post-deployment-monitoring'

const health = await PostDeploymentMonitoringService.checkSystemHealth()

console.log('Database:', health.database)
console.log('API:', health.api)
console.log('Storage:', health.storage)
console.log('Overall:', health.overall)
```

### Example 2: Get Error Rate

```typescript
const endDate = new Date()
const startDate = new Date(endDate.getTime() - 24 * 60 * 60 * 1000) // Last 24 hours

const errorMetrics = await PostDeploymentMonitoringService.getErrorRate(
  startDate.toISOString(),
  endDate.toISOString()
)

console.log('Error Rate:', errorMetrics.errorRate + '%')
console.log('Total Errors:', errorMetrics.totalErrors)
console.log('Trend:', errorMetrics.trend)
```

### Example 3: Track User Adoption

```typescript
const dailyUsers = await PostDeploymentMonitoringService.getActiveUsers(
  'daily',
  new Date().toISOString()
)

const userGrowth = await PostDeploymentMonitoringService.getUserGrowth(
  startDate.toISOString(),
  endDate.toISOString()
)

console.log('Daily Active Users:', dailyUsers)
console.log('User Growth Rate:', userGrowth.growthRate + '%')
```

### Example 4: Get Feature Adoption

```typescript
const featureAdoption = await PostDeploymentMonitoringService.getFeatureAdoption(
  startDate.toISOString(),
  endDate.toISOString()
)

featureAdoption.forEach(feature => {
  console.log(`${feature.feature_name}:`)
  console.log(`  Usage Count: ${feature.usage_count}`)
  console.log(`  Unique Users: ${feature.unique_users}`)
  console.log(`  Avg Time: ${feature.avg_time_spent}ms`)
})
```

### Example 5: Submit User Feedback

```typescript
const feedbackId = await PostDeploymentMonitoringService.submitFeedback({
  feedback_type: 'bug',
  category: 'Inventory',
  title: 'Stock adjustment not saving',
  description: 'When I try to adjust stock levels, the changes are not being saved.',
  priority: 'high'
})

console.log('Feedback submitted:', feedbackId)
```

## Monitoring Best Practices

### 1. Regular Health Checks

Set up automated health checks:

```bash
# Add to crontab for hourly health checks
0 * * * * /path/to/scripts/production-health-check.sh
```

### 2. Alert Configuration

Configure alerts for critical issues:

```typescript
// Run periodically (e.g., every 5 minutes)
await PostDeploymentMonitoringService.checkAndSendAlerts(
  startDate.toISOString(),
  endDate.toISOString()
)
```

### 3. Data Retention

Clean old monitoring data regularly:

```sql
-- Run monthly to clean data older than 90 days
SELECT * FROM clean_old_monitoring_data(90);
```

### 4. Dashboard Review

Review the monitoring dashboard daily:
- Check error rates and trends
- Monitor response times
- Track user adoption
- Review top errors
- Identify slow endpoints

### 5. Feedback Management

Process user feedback regularly:
- Acknowledge new feedback within 24 hours
- Prioritize critical issues
- Track resolution progress
- Close resolved feedback

## Monitoring Metrics

### Key Performance Indicators (KPIs)

1. **Error Rate**: Should be < 1%
2. **Response Time**: Should be < 1000ms average
3. **System Health**: Should be "healthy"
4. **User Growth**: Should be positive
5. **Feature Adoption**: Should increase over time

### Alert Thresholds

| Metric | Warning | Critical |
|--------|---------|----------|
| Error Rate | > 2% | > 5% |
| Response Time | > 1000ms | > 2000ms |
| Database Query | > 500ms | > 2000ms |
| Memory Usage | > 80% | > 95% |

## Troubleshooting

### High Error Rate

1. Check top errors in dashboard
2. Review error logs for patterns
3. Check recent deployments
4. Review code changes
5. Consider rollback if critical

### Slow Response Times

1. Check slowest endpoints
2. Review database query performance
3. Check server resources
4. Review recent code changes
5. Optimize slow queries

### Low User Adoption

1. Review feature usage metrics
2. Gather user feedback
3. Identify unused features
4. Improve user training
5. Enhance feature discoverability

## Integration with External Tools

### Sentry Integration

```typescript
// In your error handler
import * as Sentry from '@sentry/nextjs'

Sentry.captureException(error)
await PostDeploymentMonitoringService.logError({
  error_type: 'client',
  error_message: error.message,
  severity: 'high',
  metadata: {
    sentry_event_id: Sentry.lastEventId()
  }
})
```

### Slack Notifications

```typescript
// Send critical alerts to Slack
const sendSlackAlert = async (message: string) => {
  if (process.env.SLACK_WEBHOOK_URL) {
    await fetch(process.env.SLACK_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: message })
    })
  }
}
```

## API Reference

### PostDeploymentMonitoringService

#### Error Tracking
- `logError(error: ErrorLog): Promise<void>`
- `getErrorRate(startDate, endDate, companyId?): Promise<ErrorMetrics>`
- `getTopErrors(startDate, endDate, limit?, companyId?): Promise<TopError[]>`
- `resolveError(errorId: string): Promise<void>`

#### User Adoption
- `trackAdoptionMetric(metric: UserAdoptionMetric): Promise<void>`
- `getActiveUsers(period, date, companyId?): Promise<number>`
- `getUserGrowth(startDate, endDate, companyId?): Promise<GrowthMetrics>`
- `trackFeatureUsage(featureName, userId?, companyId?, timeSpent?): Promise<void>`
- `getFeatureAdoption(startDate, endDate, companyId?): Promise<FeatureUsage[]>`

#### System Health
- `checkSystemHealth(): Promise<SystemHealth>`
- `recordHealthMetric(metric: SystemHealthMetric): Promise<void>`

#### User Feedback
- `submitFeedback(feedback: UserFeedback): Promise<string>`
- `getFeedback(filters?): Promise<UserFeedback[]>`
- `updateFeedbackStatus(feedbackId, status, assignedTo?): Promise<void>`

#### Dashboard
- `getMonitoringDashboard(startDate, endDate, companyId?): Promise<MonitoringDashboard>`
- `checkAndSendAlerts(startDate, endDate, companyId?): Promise<void>`

## Next Steps

1. Set up automated monitoring scripts
2. Configure alert notifications
3. Train team on dashboard usage
4. Establish monitoring review schedule
5. Create incident response procedures
6. Document monitoring workflows
7. Set up regular reporting

## Support

For issues or questions:
- Check the monitoring dashboard
- Review error logs
- Submit feedback through the system
- Contact the development team

## Related Documentation

- [Performance Monitoring Guide](./PERFORMANCE_MONITORING_QUICK_START.md)
- [Production Deployment Guide](./PRODUCTION_DEPLOYMENT_GUIDE.md)
- [Security Monitoring](./SECURITY_QUICK_START.md)
- [Database Optimization](./DATABASE_OPTIMIZATION_GUIDE.md)
