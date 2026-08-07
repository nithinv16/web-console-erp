# AWS AI Performance Monitoring System

Comprehensive performance monitoring, alerting, and SLA tracking for AWS AI services.

## Overview

This system provides real-time monitoring of AWS AI service performance with:
- **Latency tracking** - P50, P95, P99 percentiles
- **Error rate monitoring** - Track failures and error types
- **Cache hit rate tracking** - Monitor caching effectiveness
- **Model accuracy tracking** - Track ML model performance
- **CloudWatch integration** - Send metrics to AWS CloudWatch
- **Alert management** - Configurable alerts with cooldowns
- **SLA monitoring** - Track compliance with service level agreements

## Components

### 1. Performance Monitor (`performance-monitor.ts`)

Tracks performance metrics for all AI service calls.

```typescript
import { getPerformanceMonitor } from './performance-monitor';

const monitor = getPerformanceMonitor();

// Track an operation
await monitor.track('bedrock', 'invoke', async () => {
  return await bedrockClient.invoke(request);
});

// Get statistics
const stats = monitor.getStats('bedrock', 'invoke');
console.log(`P95 latency: ${stats.p95Latency}ms`);
console.log(`Error rate: ${(stats.errorRate * 100).toFixed(1)}%`);

// Get all alerts
const alerts = monitor.getAlerts();
```

### 2. CloudWatch Metrics (`cloudwatch-metrics.ts`)

Sends metrics to AWS CloudWatch for dashboards and alarms.

```typescript
import { getCloudWatchMetrics } from './cloudwatch-metrics';

const cloudwatch = getCloudWatchMetrics();

// Track AI service call
await cloudwatch.trackAIServiceCall({
  service: 'bedrock',
  operation: 'invoke',
  latency: 250,
  cost: 0.002,
  success: true,
  cacheHit: false,
});

// Track cache performance
await cloudwatch.trackCachePerformance(
  'bedrock',
  0.75, // 75% hit rate
  1000, // total requests
  15.50 // cost savings
);

// Track model accuracy
await cloudwatch.trackModelAccuracy(
  'credit-scoring-v1',
  0.87, // 87% accuracy
  0.85, // precision
  0.89, // recall
  0.87  // f1 score
);
```

### 3. Alert Manager (`alert-manager.ts`)

Manages alerts for performance degradation and SLA violations.

```typescript
import { getAlertManager } from './alert-manager';

const alertManager = getAlertManager();

// Add custom alert rule
alertManager.addRule({
  id: 'custom-latency',
  name: 'Custom Latency Alert',
  type: 'latency',
  service: 'bedrock',
  operation: 'invoke',
  threshold: 300,
  comparison: 'greater_than',
  severity: 'warning',
  enabled: true,
  cooldownMinutes: 10,
});

// Get active alerts
const alerts = alertManager.getAlerts({
  severity: 'critical',
  acknowledged: false,
  limit: 10,
});

// Acknowledge alert
alertManager.acknowledgeAlert(alertId, 'admin@example.com');

// Get SLA status
const slaStatus = alertManager.getSLAStatus();
slaStatus.forEach(status => {
  if (status.isViolated) {
    console.log(`SLA violation: ${status.config.name}`);
    console.log(`Details: ${status.violationDetails?.join(', ')}`);
  }
});
```

## Integration with AI Services

### Bedrock NLP Integration

```typescript
import { getPerformanceMonitor } from './performance-monitor';
import { getCloudWatchMetrics } from './cloudwatch-metrics';
import { BedrockClient } from './bedrock-client';

const monitor = getPerformanceMonitor();
const cloudwatch = getCloudWatchMetrics();
const bedrock = new BedrockClient(config);

async function invokeBedrockWithMonitoring(request: BedrockRequest) {
  const startTime = Date.now();
  let success = false;
  let errorType: string | undefined;
  
  try {
    const result = await monitor.track('bedrock', 'invoke', async () => {
      return await bedrock.invoke(request);
    });
    
    success = true;
    return result;
  } catch (error) {
    errorType = (error as Error).name;
    throw error;
  } finally {
    const latency = Date.now() - startTime;
    
    // Send to CloudWatch
    await cloudwatch.trackAIServiceCall({
      service: 'bedrock',
      operation: 'invoke',
      latency,
      cost: calculateCost(request),
      success,
      errorType,
    });
  }
}
```

### Translation Service Integration

```typescript
import { getPerformanceMonitor } from './performance-monitor';
import { AWSTranslateService } from './translate-client';

const monitor = getPerformanceMonitor();
const translate = new AWSTranslateService(region);

async function translateWithMonitoring(text: string, sourceLang: string, targetLang: string) {
  return await monitor.track('translate', 'translateText', async () => {
    return await translate.translate({
      text,
      sourceLanguage: sourceLang,
      targetLanguage: targetLang,
    });
  }, {
    sourceLanguage: sourceLang,
    targetLanguage: targetLang,
    textLength: text.length,
  });
}
```

## Metrics Tracked

### Latency Metrics
- **Average latency** - Mean response time
- **P50 latency** - Median response time
- **P95 latency** - 95th percentile (SLA target)
- **P99 latency** - 99th percentile
- **Min/Max latency** - Range of response times

### Error Metrics
- **Error rate** - Percentage of failed calls
- **Error count** - Total number of errors
- **Error types** - Breakdown by error type

### Throughput Metrics
- **Calls per second** - Request rate
- **Total calls** - Cumulative call count
- **Successful calls** - Number of successful requests

### Cache Metrics
- **Cache hit rate** - Percentage of cached responses
- **Cache requests** - Total cache lookups
- **Cost savings** - Money saved through caching

### Model Metrics
- **Accuracy** - Model prediction accuracy
- **Precision** - Positive prediction accuracy
- **Recall** - True positive rate
- **F1 Score** - Harmonic mean of precision and recall

## Alert Rules

### Default Alert Rules

1. **High Latency Warning** - P95 > 500ms
2. **High Latency Critical** - P95 > 1000ms
3. **High Error Rate Warning** - Error rate > 5%
4. **High Error Rate Critical** - Error rate > 10%
5. **Low Cache Hit Rate** - Hit rate < 70%
6. **Low Model Accuracy** - Accuracy < 80%

### Custom Alert Rules

```typescript
alertManager.addRule({
  id: 'custom-rule',
  name: 'Custom Rule Name',
  type: 'latency' | 'error_rate' | 'throughput' | 'cost' | 'cache_hit_rate' | 'model_accuracy',
  service: 'service-name', // optional
  operation: 'operation-name', // optional
  threshold: 100,
  comparison: 'greater_than' | 'less_than' | 'equals',
  severity: 'info' | 'warning' | 'critical',
  enabled: true,
  cooldownMinutes: 5,
});
```

## SLA Configuration

### Default SLAs

1. **Bedrock NLP SLA**
   - Latency: < 500ms (P95)
   - Availability: > 99.9%
   - Error rate: < 1%

2. **Translation SLA**
   - Latency: < 300ms (P95)
   - Availability: > 99.5%
   - Error rate: < 2%

3. **Voice Services SLA**
   - Latency: < 1000ms (P95)
   - Availability: > 99.0%
   - Error rate: < 5%

### Custom SLA

```typescript
alertManager.addSLA({
  name: 'Custom SLA',
  service: 'service-name',
  operation: 'operation-name', // optional
  latencyTarget: 500, // ms
  availabilityTarget: 99.9, // percentage
  errorRateTarget: 1, // percentage
});
```

## CloudWatch Dashboard

### Viewing Metrics

1. Go to AWS CloudWatch Console
2. Navigate to Dashboards
3. Look for dashboard named `ERP-AI`
4. View metrics:
   - Latency by service
   - Error rates
   - Cache hit rates
   - Model accuracy
   - Cost metrics

### Creating Alarms

```bash
# Create CloudWatch alarm for high latency
aws cloudwatch put-metric-alarm \
  --alarm-name "ERP-AI-High-Latency" \
  --alarm-description "Alert when P95 latency exceeds 500ms" \
  --metric-name Latency \
  --namespace ERP/AI \
  --statistic Average \
  --period 300 \
  --threshold 500 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 2
```

## API Endpoints

### Get Performance Stats

```typescript
// GET /api/admin/ai-performance/stats
{
  "service": "bedrock",
  "operation": "invoke",
  "stats": {
    "totalCalls": 1000,
    "successfulCalls": 980,
    "failedCalls": 20,
    "averageLatency": 245.5,
    "p95Latency": 450.2,
    "errorRate": 0.02,
    "throughput": 5.2
  }
}
```

### Get Alerts

```typescript
// GET /api/admin/ai-performance/alerts?severity=critical&limit=10
{
  "alerts": [
    {
      "id": "alert-123",
      "severity": "critical",
      "service": "bedrock",
      "operation": "invoke",
      "message": "High latency detected: 1250ms > 1000ms",
      "timestamp": "2024-01-15T10:30:00Z",
      "acknowledged": false
    }
  ]
}
```

### Get SLA Status

```typescript
// GET /api/admin/ai-performance/sla
{
  "slas": [
    {
      "name": "Bedrock NLP SLA",
      "service": "bedrock",
      "currentLatency": 425.5,
      "currentAvailability": 99.95,
      "currentErrorRate": 0.5,
      "isViolated": false
    }
  ]
}
```

## Best Practices

### 1. Monitor Continuously
- Check performance dashboard daily
- Review alerts weekly
- Analyze trends monthly

### 2. Set Appropriate Thresholds
- Start with conservative thresholds
- Adjust based on actual performance
- Consider business requirements

### 3. Use Cooldowns
- Prevent alert fatigue
- Set appropriate cooldown periods
- Group related alerts

### 4. Track Cache Effectiveness
- Monitor cache hit rates
- Optimize cache TTLs
- Identify cacheable patterns

### 5. Monitor Model Performance
- Track accuracy over time
- Detect model drift
- Retrain when accuracy drops

### 6. Optimize Costs
- Monitor cost per request
- Identify expensive operations
- Optimize through caching

## Troubleshooting

### High Latency

1. Check CloudWatch metrics for spikes
2. Review error logs for failures
3. Check cache hit rate
4. Verify AWS service status
5. Consider scaling resources

### High Error Rate

1. Review error types in logs
2. Check AWS service limits
3. Verify credentials and permissions
4. Test with smaller requests
5. Implement retry logic

### Low Cache Hit Rate

1. Review cache TTL settings
2. Analyze query patterns
3. Increase cache size
4. Optimize cache keys
5. Pre-warm cache for common queries

### SLA Violations

1. Identify root cause (latency/errors/availability)
2. Check recent deployments
3. Review traffic patterns
4. Scale resources if needed
5. Implement circuit breakers

## Monitoring Checklist

- [ ] Performance monitor initialized
- [ ] CloudWatch metrics enabled
- [ ] Alert rules configured
- [ ] SLA targets defined
- [ ] Dashboard created
- [ ] Alerts tested
- [ ] Escalation procedures documented
- [ ] Team trained on monitoring tools

## Next Steps

1. Create CloudWatch dashboard
2. Set up SNS notifications for alerts
3. Configure PagerDuty integration
4. Document escalation procedures
5. Train team on monitoring tools
6. Schedule regular performance reviews

## Support

For issues or questions:
- Check CloudWatch logs
- Review performance metrics
- Contact DevOps team
- Escalate critical issues immediately
