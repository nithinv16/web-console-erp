# Performance Monitoring Quick Start Guide

Get started with AWS AI performance monitoring in 5 minutes.

## Overview

The performance monitoring system tracks latency, error rates, cache hit rates, and model accuracy for all AWS AI services. It provides real-time alerts and SLA monitoring.

## Quick Setup

### 1. Import the Monitoring Services

```typescript
import { getPerformanceMonitor } from '@/lib/services/aws/performance-monitor';
import { getCloudWatchMetrics } from '@/lib/services/aws/cloudwatch-metrics';
import { getAlertManager } from '@/lib/services/aws/alert-manager';
```

### 2. Track AI Service Calls

```typescript
const monitor = getPerformanceMonitor();

// Wrap your AI service calls
async function callAIService() {
  return await monitor.track('bedrock', 'invoke', async () => {
    // Your AI service call here
    return await bedrockClient.invoke(request);
  });
}
```

### 3. View Performance Stats

```typescript
// Get stats for a specific service
const stats = monitor.getStats('bedrock', 'invoke');
console.log(`Average latency: ${stats.averageLatency}ms`);
console.log(`P95 latency: ${stats.p95Latency}ms`);
console.log(`Error rate: ${(stats.errorRate * 100).toFixed(1)}%`);

// Get overall summary
const summary = monitor.getSummary();
console.log(`Total calls: ${summary.totalCalls}`);
console.log(`Active alerts: ${summary.activeAlerts}`);
```

### 4. Check Alerts

```typescript
const alertManager = getAlertManager();

// Get critical alerts
const criticalAlerts = alertManager.getAlerts({
  severity: 'critical',
  acknowledged: false,
});

criticalAlerts.forEach(alert => {
  console.log(`[CRITICAL] ${alert.message}`);
});
```

### 5. Monitor SLA Compliance

```typescript
const slaStatus = alertManager.getSLAStatus();

slaStatus.forEach(status => {
  if (status.isViolated) {
    console.log(`⚠️ SLA Violation: ${status.config.name}`);
    console.log(`Details: ${status.violationDetails?.join(', ')}`);
  } else {
    console.log(`✅ SLA Compliant: ${status.config.name}`);
  }
});
```

## API Endpoints

### Get Performance Statistics

```bash
# Get all stats
curl http://localhost:3000/api/admin/ai-performance/stats

# Get specific service stats
curl "http://localhost:3000/api/admin/ai-performance/stats?service=bedrock&operation=invoke"
```

### Get Alerts

```bash
# Get all alerts
curl http://localhost:3000/api/admin/ai-performance/alerts

# Get critical alerts only
curl "http://localhost:3000/api/admin/ai-performance/alerts?severity=critical"

# Get unacknowledged alerts
curl "http://localhost:3000/api/admin/ai-performance/alerts?acknowledged=false"
```

### Acknowledge Alert

```bash
curl -X POST http://localhost:3000/api/admin/ai-performance/alerts \
  -H "Content-Type: application/json" \
  -d '{
    "action": "acknowledge",
    "alertId": "alert-123",
    "acknowledgedBy": "admin@example.com"
  }'
```

### Get SLA Status

```bash
curl http://localhost:3000/api/admin/ai-performance/sla
```

## Integration Examples

### Bedrock NLP Service

```typescript
import { getPerformanceMonitor } from '@/lib/services/aws/performance-monitor';
import { getCloudWatchMetrics } from '@/lib/services/aws/cloudwatch-metrics';

async function invokeBedrockWithMonitoring(request: BedrockRequest) {
  const monitor = getPerformanceMonitor();
  const cloudwatch = getCloudWatchMetrics();
  
  const startTime = Date.now();
  let success = false;
  let errorType: string | undefined;
  
  try {
    const result = await monitor.track('bedrock', 'invoke', async () => {
      return await bedrockClient.invoke(request);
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
      cost: 0.002, // Calculate actual cost
      success,
      errorType,
    });
  }
}
```

### Translation Service

```typescript
async function translateWithMonitoring(text: string, sourceLang: string, targetLang: string) {
  const monitor = getPerformanceMonitor();
  
  return await monitor.track('translate', 'translateText', async () => {
    return await translateClient.translate({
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

### Voice Service

```typescript
async function transcribeWithMonitoring(audioStream: ReadableStream, language: string) {
  const monitor = getPerformanceMonitor();
  
  return await monitor.track('transcribe', 'transcribeAudio', async () => {
    return await transcribeClient.transcribeAudio(audioStream, { language });
  }, {
    language,
  });
}
```

## Custom Alert Rules

### Add Custom Latency Alert

```typescript
const alertManager = getAlertManager();

alertManager.addRule({
  id: 'custom-bedrock-latency',
  name: 'Bedrock High Latency',
  type: 'latency',
  service: 'bedrock',
  operation: 'invoke',
  threshold: 300, // 300ms
  comparison: 'greater_than',
  severity: 'warning',
  enabled: true,
  cooldownMinutes: 10,
});
```

### Add Custom Error Rate Alert

```typescript
alertManager.addRule({
  id: 'custom-translate-errors',
  name: 'Translation High Error Rate',
  type: 'error_rate',
  service: 'translate',
  threshold: 3, // 3%
  comparison: 'greater_than',
  severity: 'critical',
  enabled: true,
  cooldownMinutes: 5,
});
```

### Add Custom Cache Hit Rate Alert

```typescript
alertManager.addRule({
  id: 'custom-cache-hit-rate',
  name: 'Low Cache Hit Rate',
  type: 'cache_hit_rate',
  service: 'bedrock',
  threshold: 60, // 60%
  comparison: 'less_than',
  severity: 'warning',
  enabled: true,
  cooldownMinutes: 15,
});
```

## Custom SLA Configuration

```typescript
const alertManager = getAlertManager();

alertManager.addSLA({
  name: 'Custom Bedrock SLA',
  service: 'bedrock',
  operation: 'invoke',
  latencyTarget: 400, // 400ms P95
  availabilityTarget: 99.95, // 99.95%
  errorRateTarget: 0.5, // 0.5%
});
```

## CloudWatch Integration

### View Metrics in CloudWatch

1. Go to AWS CloudWatch Console
2. Navigate to Metrics → ERP/AI
3. View available metrics:
   - Latency
   - CallCount
   - ErrorCount
   - CacheHitRate
   - ModelAccuracy

### Create CloudWatch Alarm

```bash
aws cloudwatch put-metric-alarm \
  --alarm-name "ERP-AI-High-Latency" \
  --alarm-description "Alert when P95 latency exceeds 500ms" \
  --metric-name Latency \
  --namespace ERP/AI \
  --statistic Average \
  --period 300 \
  --threshold 500 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 2 \
  --dimensions Name=Service,Value=bedrock Name=Operation,Value=invoke
```

## Monitoring Dashboard

### Key Metrics to Monitor

1. **Latency**
   - Target: P95 < 500ms
   - Warning: P95 > 500ms
   - Critical: P95 > 1000ms

2. **Error Rate**
   - Target: < 1%
   - Warning: > 5%
   - Critical: > 10%

3. **Cache Hit Rate**
   - Target: > 70%
   - Warning: < 70%
   - Critical: < 50%

4. **Throughput**
   - Monitor calls per second
   - Identify traffic patterns
   - Plan capacity

5. **Cost**
   - Track daily spend
   - Monitor budget utilization
   - Optimize expensive operations

## Troubleshooting

### High Latency

```typescript
// Check stats
const stats = monitor.getStats('bedrock', 'invoke');
console.log(`P95 latency: ${stats.p95Latency}ms`);
console.log(`Max latency: ${stats.maxLatency}ms`);

// Check cache hit rate
const cacheStats = monitor.getStats('bedrock', 'cache');
console.log(`Cache hit rate: ${(1 - cacheStats.errorRate) * 100}%`);
```

### High Error Rate

```typescript
// Get recent alerts
const alerts = alertManager.getAlerts({
  type: 'error_rate',
  limit: 10,
});

alerts.forEach(alert => {
  console.log(`Error: ${alert.message}`);
  console.log(`Service: ${alert.service}/${alert.operation}`);
});
```

### SLA Violations

```typescript
// Check SLA status
const slaStatus = alertManager.getSLAStatus();

slaStatus.forEach(status => {
  if (status.isViolated) {
    console.log(`SLA: ${status.config.name}`);
    console.log(`Current latency: ${status.currentLatency}ms (target: ${status.config.latencyTarget}ms)`);
    console.log(`Current error rate: ${status.currentErrorRate}% (target: ${status.config.errorRateTarget}%)`);
    console.log(`Current availability: ${status.currentAvailability}% (target: ${status.config.availabilityTarget}%)`);
  }
});
```

## Best Practices

1. **Monitor Continuously**
   - Check dashboard daily
   - Review alerts immediately
   - Analyze trends weekly

2. **Set Realistic Thresholds**
   - Start conservative
   - Adjust based on data
   - Consider business needs

3. **Use Cooldowns**
   - Prevent alert fatigue
   - Group related alerts
   - Set appropriate intervals

4. **Track Cache Performance**
   - Monitor hit rates
   - Optimize TTLs
   - Pre-warm cache

5. **Document Incidents**
   - Record alert details
   - Document resolutions
   - Update runbooks

## Next Steps

1. ✅ Set up performance monitoring
2. ✅ Configure alert rules
3. ✅ Define SLA targets
4. ⬜ Create CloudWatch dashboard
5. ⬜ Set up SNS notifications
6. ⬜ Configure PagerDuty integration
7. ⬜ Document escalation procedures
8. ⬜ Train team on monitoring tools

## Support

For issues or questions:
- Check performance stats API
- Review CloudWatch logs
- Contact DevOps team
- Escalate critical issues

## Resources

- [Performance Monitoring README](./lib/services/aws/PERFORMANCE_MONITORING_README.md)
- [AWS CloudWatch Documentation](https://docs.aws.amazon.com/cloudwatch/)
- [Alert Manager API](./app/api/admin/ai-performance/)
