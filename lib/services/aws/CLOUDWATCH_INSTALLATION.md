# CloudWatch Metrics Installation Guide

## Overview

The CloudWatch metrics integration requires the AWS SDK for CloudWatch to be installed. This is an optional dependency that enables sending performance metrics to AWS CloudWatch.

## Installation

### Install CloudWatch SDK

```bash
npm install @aws-sdk/client-cloudwatch
```

### Verify Installation

After installation, restart your development server:

```bash
npm run dev
```

Check the console logs. You should see:
- ✅ No warnings about CloudWatch being disabled
- ✅ Metrics being sent to CloudWatch

If you see warnings like "CloudWatch metrics disabled", the SDK is not installed correctly.

## Configuration

### Environment Variables

Ensure these environment variables are set in your `.env.local`:

```env
# AWS Credentials (required)
AWS_ACCESS_KEY_ID=your_access_key_id
AWS_SECRET_ACCESS_KEY=your_secret_access_key
AWS_REGION=ap-south-1

# CloudWatch Configuration (optional)
CLOUDWATCH_NAMESPACE=ERP/AI
```

### IAM Permissions

Your AWS IAM user/role needs these permissions:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "cloudwatch:PutMetricData",
        "cloudwatch:GetMetricStatistics",
        "cloudwatch:ListMetrics"
      ],
      "Resource": "*"
    }
  ]
}
```

## Usage

### Automatic Metrics

Once installed, metrics are automatically sent to CloudWatch:

```typescript
import { getCloudWatchMetrics } from '@/lib/services/aws/cloudwatch-metrics';

const cloudwatch = getCloudWatchMetrics();

// Metrics are automatically sent when you track AI service calls
await cloudwatch.trackAIServiceCall({
  service: 'bedrock',
  operation: 'invoke',
  latency: 250,
  cost: 0.002,
  success: true,
});
```

### Manual Flush

Metrics are automatically flushed every 60 seconds. You can also manually flush:

```typescript
await cloudwatch.flush();
```

## Viewing Metrics in AWS Console

1. Go to [AWS CloudWatch Console](https://console.aws.amazon.com/cloudwatch/)
2. Navigate to **Metrics** → **All metrics**
3. Look for namespace **ERP/AI**
4. Available metrics:
   - Latency
   - CallCount
   - ErrorCount
   - CacheHit
   - ModelUsage
   - CacheHitRate
   - CacheRequests
   - CacheCostSavings
   - ModelAccuracy
   - ModelPrecision
   - ModelRecall
   - ModelF1Score
   - DailySpend
   - MonthlySpend
   - DailyBudgetUtilization
   - MonthlyBudgetUtilization

## Creating CloudWatch Dashboards

### Using AWS Console

1. Go to CloudWatch → Dashboards
2. Click **Create dashboard**
3. Name it "ERP-AI-Performance"
4. Add widgets:
   - Line graph for Latency
   - Number widget for Error Rate
   - Line graph for Cache Hit Rate
   - Number widget for Daily Spend

### Using AWS CLI

```bash
aws cloudwatch put-dashboard \
  --dashboard-name ERP-AI-Performance \
  --dashboard-body file://cloudwatch-dashboard.json
```

Example dashboard JSON:

```json
{
  "widgets": [
    {
      "type": "metric",
      "properties": {
        "metrics": [
          ["ERP/AI", "Latency", {"stat": "Average"}]
        ],
        "period": 300,
        "stat": "Average",
        "region": "ap-south-1",
        "title": "Average Latency"
      }
    }
  ]
}
```

## Creating CloudWatch Alarms

### High Latency Alarm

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
  --dimensions Name=Service,Value=bedrock
```

### High Error Rate Alarm

```bash
aws cloudwatch put-metric-alarm \
  --alarm-name "ERP-AI-High-Error-Rate" \
  --alarm-description "Alert when error rate exceeds 5%" \
  --metric-name ErrorCount \
  --namespace ERP/AI \
  --statistic Sum \
  --period 300 \
  --threshold 50 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 2
```

## Troubleshooting

### Metrics Not Appearing

1. **Check SDK Installation**
   ```bash
   npm list @aws-sdk/client-cloudwatch
   ```

2. **Check AWS Credentials**
   ```bash
   aws sts get-caller-identity
   ```

3. **Check IAM Permissions**
   - Verify CloudWatch permissions in IAM console
   - Test with AWS CLI:
     ```bash
     aws cloudwatch list-metrics --namespace ERP/AI
     ```

4. **Check Console Logs**
   - Look for CloudWatch-related errors
   - Verify metrics are being tracked

### Metrics Delayed

- CloudWatch has a delay of 1-2 minutes
- Metrics are batched and sent every 60 seconds
- Check the last flush time in logs

### High CloudWatch Costs

- Reduce metric frequency
- Use metric filters
- Aggregate metrics before sending
- Consider using CloudWatch Logs Insights instead

## Cost Optimization

### Reduce Metric Volume

```typescript
// Only send metrics for important operations
if (operation === 'invoke' || operation === 'translate') {
  await cloudwatch.trackAIServiceCall(metric);
}
```

### Batch Metrics

```typescript
// Metrics are automatically batched (20 per request)
// Adjust flush interval if needed
cloudwatch.stopAutoFlush();
// Manual flush every 5 minutes
setInterval(() => cloudwatch.flush(), 300000);
```

### Use Metric Filters

Create metric filters to reduce data:

```bash
aws logs put-metric-filter \
  --log-group-name /aws/lambda/erp-ai \
  --filter-name HighLatency \
  --filter-pattern "[time, request_id, event_type = ERROR*, ...]" \
  --metric-transformations \
    metricName=ErrorCount,metricNamespace=ERP/AI,metricValue=1
```

## Monitoring Best Practices

1. **Set Up Alarms**
   - Create alarms for critical metrics
   - Use SNS for notifications
   - Set appropriate thresholds

2. **Create Dashboards**
   - Visualize key metrics
   - Share with team
   - Review regularly

3. **Use Anomaly Detection**
   - Enable CloudWatch Anomaly Detection
   - Automatically detect unusual patterns
   - Reduce false positives

4. **Archive Old Metrics**
   - CloudWatch retains metrics for 15 months
   - Export to S3 for long-term storage
   - Use CloudWatch Logs Insights for analysis

## Alternative: Running Without CloudWatch

If you don't want to use CloudWatch, the system will still work:

- Performance monitoring continues locally
- Alerts are generated in-memory
- Stats available via API endpoints
- No metrics sent to AWS

To disable CloudWatch warnings:

```typescript
// In cloudwatch-metrics.ts constructor
console.warn('CloudWatch metrics disabled');
// Comment out or remove this line
```

## Support

For issues:
1. Check AWS CloudWatch documentation
2. Verify IAM permissions
3. Test with AWS CLI
4. Contact DevOps team

## Resources

- [AWS CloudWatch Documentation](https://docs.aws.amazon.com/cloudwatch/)
- [CloudWatch Pricing](https://aws.amazon.com/cloudwatch/pricing/)
- [CloudWatch Best Practices](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/Best_Practice_Recommended_Alarms_AWS_Services.html)
