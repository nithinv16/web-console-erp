# Feature Flags Quick Start Guide

This guide will help you get started with the AWS AI feature flag system for gradual rollout.

## Overview

The feature flag system enables safe, gradual rollout of AWS AI services with:
- ✅ Phased rollout (10% → 25% → 50% → 100%)
- ✅ Per-tenant beta testing
- ✅ A/B testing capabilities
- ✅ Quick rollback
- ✅ Metrics collection

## Quick Start

### 1. Basic Usage

```typescript
import { getFeatureFlagManager } from '@/lib/services/aws/feature-flag-manager';
import { createAIServiceSelector } from '@/lib/services/aws/ai-service-selector';

// Initialize
const featureFlags = getFeatureFlagManager();
const serviceSelector = createAIServiceSelector(
  featureFlags,
  mockServices,
  realServices
);

// Check if feature is enabled
const context = { tenantId: 'tenant-123', userId: 'user-456' };
const isEnabled = featureFlags.isEnabled('aws-bedrock-nlp', context.tenantId, context.userId);

// Get appropriate service (mock or real)
const nlpService = serviceSelector.getNLPService(context);
const result = await nlpService.processQuery({ text: 'query', language: 'hi' });
```

### 2. Start a Rollout

```typescript
import { createRolloutManager } from '@/lib/services/aws/rollout-manager';

const rolloutManager = createRolloutManager(featureFlags);

// Start at 10%
rolloutManager.startRollout('aws-bedrock-nlp');

// After monitoring, advance to next phase
const metrics = {
  successRate: 98,
  errorRate: 1.5,
  averageLatency: 450,
  cacheHitRate: 75,
};

rolloutManager.advancePhase('aws-bedrock-nlp', metrics);
```

### 3. Beta Testing

```typescript
// Add beta tenants to whitelist
featureFlags.addToWhitelist('aws-bedrock-nlp', 'beta-tenant-1');
featureFlags.addToWhitelist('aws-bedrock-nlp', 'beta-tenant-2');

// These tenants always get the real AWS service
```

### 4. Emergency Rollback

```typescript
// Rollback specific service
rolloutManager.rollback('aws-bedrock-nlp', true);

// Or rollback everything
rolloutManager.emergencyRollback();
```

## Available Feature Flags

| Flag Name | Service | Default | Initial % |
|-----------|---------|---------|-----------|
| `aws-bedrock-nlp` | AWS Bedrock NLP | ✅ Enabled | 10% |
| `aws-translate` | AWS Translate | ✅ Enabled | 25% |
| `aws-transcribe` | AWS Transcribe | ✅ Enabled | 10% |
| `aws-polly` | AWS Polly | ✅ Enabled | 10% |
| `aws-comprehend` | AWS Comprehend | ✅ Enabled | 15% |
| `aws-sagemaker-credit` | SageMaker Credit | ❌ Disabled | 0% |
| `aws-forecast` | AWS Forecast | ❌ Disabled | 0% |
| `aws-personalize` | AWS Personalize | ❌ Disabled | 0% |
| `aws-fraud-detector` | AWS Fraud Detector | ❌ Disabled | 0% |

## API Endpoints

### Get All Flags
```bash
GET /api/admin/feature-flags?action=get-all
```

### Enable a Flag
```bash
POST /api/admin/feature-flags
{
  "action": "enable",
  "flagName": "aws-bedrock-nlp"
}
```

### Set Rollout Percentage
```bash
POST /api/admin/feature-flags
{
  "action": "set-percentage",
  "flagName": "aws-bedrock-nlp",
  "percentage": 50
}
```

### Add to Whitelist
```bash
POST /api/admin/feature-flags
{
  "action": "add-whitelist",
  "flagName": "aws-bedrock-nlp",
  "tenantId": "beta-tenant-1"
}
```

### Start Rollout
```bash
POST /api/admin/feature-flags
{
  "action": "start-rollout",
  "flagName": "aws-bedrock-nlp"
}
```

### Advance Phase
```bash
POST /api/admin/feature-flags
{
  "action": "advance-phase",
  "flagName": "aws-bedrock-nlp",
  "metrics": {
    "successRate": 98,
    "errorRate": 1.5,
    "averageLatency": 450,
    "cacheHitRate": 75
  }
}
```

### Emergency Rollback
```bash
POST /api/admin/feature-flags
{
  "action": "emergency-rollback"
}
```

## Rollout Phases

### Standard 4-Phase Rollout

1. **Beta Testing (10%)** - 7 days
   - Min success rate: 95%
   - Max error rate: 5%
   - Max latency: 500ms

2. **Early Adopters (25%)** - 7 days
   - Min success rate: 97%
   - Max error rate: 3%
   - Max latency: 500ms

3. **Majority (50%)** - 14 days
   - Min success rate: 98%
   - Max error rate: 2%
   - Max latency: 500ms

4. **Full Rollout (100%)**
   - Min success rate: 99%
   - Max error rate: 1%
   - Max latency: 500ms

## Monitoring

### Get Metrics
```typescript
// Feature flag metrics
const metrics = featureFlags.getMetrics('aws-bedrock-nlp');
console.log(`Total checks: ${metrics.totalChecks}`);
console.log(`Enabled: ${metrics.enabledCount}`);
console.log(`Disabled: ${metrics.disabledCount}`);

// Service selection metrics
const selectionMetrics = serviceSelector.getMetrics();
console.log(`Mock: ${selectionMetrics.mockSelections}`);
console.log(`Real: ${selectionMetrics.realSelections}`);

// Rollout history
const history = rolloutManager.getRolloutHistory('aws-bedrock-nlp');
```

### API Monitoring
```bash
# Get metrics
GET /api/admin/feature-flags?action=get-flag&flagName=aws-bedrock-nlp

# Get rollout history
GET /api/admin/feature-flags?action=get-history&flagName=aws-bedrock-nlp
```

## A/B Testing

### Start A/B Test
```typescript
const testId = rolloutManager.startABTest({
  name: 'NLP Performance Test',
  flagName: 'aws-bedrock-nlp',
  controlGroup: 'mock',
  treatmentGroup: 'real',
  splitPercentage: 50,
  startDate: new Date(),
});
```

### Update Metrics
```typescript
rolloutManager.updateABTestMetrics(testId, 'control', {
  totalRequests: 1000,
  successfulRequests: 980,
  averageLatency: 200,
  totalCost: 0,
});

rolloutManager.updateABTestMetrics(testId, 'treatment', {
  totalRequests: 1000,
  successfulRequests: 990,
  averageLatency: 450,
  totalCost: 5.5,
});
```

### Complete Test
```typescript
const results = rolloutManager.completeABTest(testId);
console.log(`Winner: ${results.winner}`);
console.log(`Improvement: ${results.improvement}%`);
console.log(`Recommendation: ${results.recommendation}`);
```

## Best Practices

### 1. Start Small
- Begin with 10% rollout
- Use beta tenants for initial testing
- Monitor metrics closely

### 2. Define Success Criteria
- Set realistic thresholds
- Include latency, error rate, cost
- Don't advance until criteria met

### 3. Monitor Continuously
- Check metrics daily
- Set up alerts for spikes
- Track cost per user

### 4. Have Rollback Plans
- Test rollback before production
- Document decision criteria
- Keep emergency contacts ready

### 5. Communicate
- Notify team before advancing
- Document progress
- Share metrics with stakeholders

## Troubleshooting

### Feature not enabling?
1. Check if flag is globally enabled
2. Verify tenant not blacklisted
3. Check rollout percentage > 0
4. Verify user hash calculation

### Rollout not advancing?
1. Check success criteria
2. Verify rollout status is 'in_progress'
3. Ensure metrics are correct format

### Emergency Procedures
```typescript
// Disable specific service
rolloutManager.rollback('aws-bedrock-nlp', true);

// Disable all AWS services
rolloutManager.emergencyRollback();

// Blacklist problematic tenant
featureFlags.addToBlacklist('aws-bedrock-nlp', 'problem-tenant');
```

## Examples

See `lib/services/aws/feature-flags-example.ts` for complete examples including:
- Basic feature flag checks
- Service selection
- Rollout management
- Beta testing
- A/B testing
- Emergency rollback
- Metrics monitoring
- Configuration backup/restore

## Documentation

- **Full Documentation**: `lib/services/aws/FEATURE_FLAGS_README.md`
- **API Reference**: `app/api/admin/feature-flags/route.ts`
- **Examples**: `lib/services/aws/feature-flags-example.ts`

## Support

For issues:
1. Check rollout history
2. Review metrics
3. Use emergency rollback if critical
4. Contact DevOps team

## Next Steps

1. ✅ Review this guide
2. ✅ Test with beta tenants
3. ✅ Start 10% rollout
4. ✅ Monitor for 1 week
5. ✅ Advance to 25%
6. ✅ Continue until 100%

---

**Remember**: Always monitor metrics before advancing phases. When in doubt, rollback!
