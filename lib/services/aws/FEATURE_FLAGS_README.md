# AWS AI Feature Flags System

This document describes the feature flag system for gradual rollout of AWS AI services.

## Overview

The feature flag system enables:
- **Gradual Rollout**: Deploy AWS AI services incrementally (10% → 25% → 50% → 100%)
- **Per-Tenant Control**: Enable/disable features for specific tenants
- **A/B Testing**: Compare mock vs real implementations with metrics
- **Quick Rollback**: Instantly disable features if issues arise
- **Metrics Collection**: Track usage, performance, and adoption

## Architecture

### Components

1. **FeatureFlagManager** (`feature-flag-manager.ts`)
   - Manages feature flag state
   - Handles tenant whitelisting/blacklisting
   - Provides consistent user bucketing for rollout percentages

2. **AIServiceSelector** (`ai-service-selector.ts`)
   - Selects between mock and real AWS implementations
   - Tracks service selection metrics
   - Provides unified interface for all AI services

3. **RolloutManager** (`rollout-manager.ts`)
   - Manages phased rollout plans
   - Validates success criteria before advancing phases
   - Supports A/B testing with statistical analysis
   - Provides emergency rollback capability

## Usage

### Basic Setup

```typescript
import { getFeatureFlagManager } from './feature-flag-manager';
import { createAIServiceSelector } from './ai-service-selector';
import { createRolloutManager } from './rollout-manager';

// Initialize feature flags
const featureFlags = getFeatureFlagManager();

// Create service selector with mock and real implementations
const serviceSelector = createAIServiceSelector(
  featureFlags,
  mockServices,  // Your mock implementations
  realServices   // Your AWS implementations
);

// Create rollout manager
const rolloutManager = createRolloutManager(featureFlags);
```

### Checking Feature Flags

```typescript
// Check if a feature is enabled for a user
const context = {
  tenantId: 'tenant-123',
  userId: 'user-456',
};

const isEnabled = featureFlags.isEnabled(
  'aws-bedrock-nlp',
  context.tenantId,
  context.userId
);
```

### Getting Services

```typescript
// Get the appropriate service (mock or real) based on feature flags
const nlpService = serviceSelector.getNLPService(context);
const translateService = serviceSelector.getTranslateService(context);
const voiceService = serviceSelector.getVoiceService(context);

// Use the service (same interface for mock and real)
const result = await nlpService.processQuery({
  text: 'kitna stock hai?',
  language: 'hi',
});
```

### Managing Rollout

```typescript
// Start a gradual rollout
rolloutManager.startRollout('aws-bedrock-nlp');
// Starts at 10% (first phase)

// After monitoring metrics, advance to next phase
const metrics = {
  successRate: 98,
  errorRate: 1.5,
  averageLatency: 450,
  cacheHitRate: 75,
};

rolloutManager.advancePhase('aws-bedrock-nlp', metrics);
// Advances to 25% if success criteria are met

// Emergency rollback if needed
rolloutManager.rollback('aws-bedrock-nlp', true);
// Completely disables the feature
```

### Per-Tenant Beta Testing

```typescript
// Add specific tenants to whitelist for beta testing
featureFlags.addToWhitelist('aws-bedrock-nlp', 'beta-tenant-1');
featureFlags.addToWhitelist('aws-bedrock-nlp', 'beta-tenant-2');

// These tenants will always get the real AWS service
// regardless of rollout percentage

// Remove from whitelist when done
featureFlags.removeFromWhitelist('aws-bedrock-nlp', 'beta-tenant-1');
```

### A/B Testing

```typescript
// Start an A/B test
const testId = rolloutManager.startABTest({
  name: 'NLP Performance Test',
  flagName: 'aws-bedrock-nlp',
  controlGroup: 'mock',
  treatmentGroup: 'real',
  splitPercentage: 50,
  startDate: new Date(),
});

// Update metrics as requests come in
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
  totalCost: 5.50,
});

// Complete test and get results
const results = rolloutManager.completeABTest(testId);
console.log(`Winner: ${results.winner}`);
console.log(`Improvement: ${results.improvement}%`);
console.log(`Recommendation: ${results.recommendation}`);
```

## Feature Flags

### Available Flags

| Flag Name | Service | Default State | Initial Rollout |
|-----------|---------|---------------|-----------------|
| `aws-bedrock-nlp` | AWS Bedrock NLP | Enabled | 10% |
| `aws-translate` | AWS Translate | Enabled | 25% |
| `aws-transcribe` | AWS Transcribe | Enabled | 10% |
| `aws-polly` | AWS Polly | Enabled | 10% |
| `aws-comprehend` | AWS Comprehend | Enabled | 15% |
| `aws-sagemaker-credit` | SageMaker Credit Scoring | Disabled | 0% |
| `aws-forecast` | AWS Forecast | Disabled | 0% |
| `aws-personalize` | AWS Personalize | Disabled | 0% |
| `aws-fraud-detector` | AWS Fraud Detector | Disabled | 0% |

### Updating Flags

```typescript
// Enable a flag globally
featureFlags.enableFlag('aws-forecast');

// Disable a flag (quick rollback)
featureFlags.disableFlag('aws-bedrock-nlp');

// Set rollout percentage
featureFlags.setRolloutPercentage('aws-translate', 50);

// Update multiple properties
featureFlags.updateFlag('aws-comprehend', {
  enabled: true,
  rolloutPercentage: 75,
  description: 'Updated description',
});
```

## Rollout Phases

### Standard Rollout Plan

Each AWS service follows a standard 4-phase rollout:

1. **Beta Testing (10%)** - 7 days
   - Success criteria: 95% success rate, <5% error rate, <500ms latency
   - Focus: Identify critical issues

2. **Early Adopters (25%)** - 7 days
   - Success criteria: 97% success rate, <3% error rate, <500ms latency
   - Focus: Validate at scale

3. **Majority Rollout (50%)** - 14 days
   - Success criteria: 98% success rate, <2% error rate, <500ms latency
   - Focus: Monitor costs and performance

4. **Full Rollout (100%)** - Permanent
   - Success criteria: 99% success rate, <1% error rate, <500ms latency
   - Focus: Continuous monitoring

### Custom Rollout Plans

```typescript
// Create a custom rollout plan
const customPlan: RolloutPlan = {
  serviceName: 'Custom Service',
  flagName: 'custom-flag',
  phases: [
    {
      name: 'Pilot',
      percentage: 5,
      duration: 3,
      successCriteria: {
        minSuccessRate: 90,
        maxErrorRate: 10,
        maxLatencyMs: 1000,
        minCacheHitRate: 50,
      },
    },
    {
      name: 'Full',
      percentage: 100,
      duration: 0,
      successCriteria: {
        minSuccessRate: 95,
        maxErrorRate: 5,
        maxLatencyMs: 800,
        minCacheHitRate: 70,
      },
    },
  ],
  currentPhase: 0,
  startDate: new Date(),
  status: 'not_started',
};
```

## Metrics and Monitoring

### Feature Flag Metrics

```typescript
// Get metrics for a specific flag
const metrics = featureFlags.getMetrics('aws-bedrock-nlp');
console.log(`Total checks: ${metrics.totalChecks}`);
console.log(`Enabled: ${metrics.enabledCount}`);
console.log(`Disabled: ${metrics.disabledCount}`);
console.log(`Whitelist hits: ${metrics.whitelistHits}`);
console.log(`Rollout hits: ${metrics.rolloutHits}`);

// Get all metrics
const allMetrics = featureFlags.getAllMetrics();
```

### Service Selection Metrics

```typescript
// Get service selection metrics
const selectionMetrics = serviceSelector.getMetrics();
console.log(`Total selections: ${selectionMetrics.totalSelections}`);
console.log(`Mock: ${selectionMetrics.mockSelections}`);
console.log(`Real: ${selectionMetrics.realSelections}`);

// Get mock/real ratio
const ratio = serviceSelector.getMockRealRatio();
console.log(`Mock: ${ratio.mock}%`);
console.log(`Real: ${ratio.real}%`);

// Get breakdown by service
console.log(selectionMetrics.serviceBreakdown);
```

### Rollout History

```typescript
// Get rollout history for a flag
const history = rolloutManager.getRolloutHistory('aws-bedrock-nlp');
history.forEach(event => {
  console.log(`${event.timestamp}: ${event.action} - ${event.phase} (${event.percentage}%)`);
});

// Get all rollout history
const allHistory = rolloutManager.getRolloutHistory();
```

## Emergency Procedures

### Quick Rollback

```typescript
// Rollback a specific service to previous phase
rolloutManager.rollback('aws-bedrock-nlp', false);

// Complete rollback - disable service entirely
rolloutManager.rollback('aws-bedrock-nlp', true);
```

### Emergency Rollback (All Services)

```typescript
// Disable ALL AWS AI services immediately
rolloutManager.emergencyRollback();

// This will:
// 1. Disable all AWS feature flags
// 2. Rollback all active rollout plans
// 3. Log emergency rollback event
// 4. All users will fall back to mock implementations
```

### Blacklisting Tenants

```typescript
// If a specific tenant has issues, blacklist them
featureFlags.addToBlacklist('aws-bedrock-nlp', 'problem-tenant-123');

// This tenant will immediately use mock implementation
// even if they were in the rollout percentage

// Remove from blacklist when issue is resolved
featureFlags.removeFromBlacklist('aws-bedrock-nlp', 'problem-tenant-123');
```

## Best Practices

### 1. Start Small
- Begin with 10% rollout for new services
- Use beta tenants for initial testing
- Monitor metrics closely in early phases

### 2. Define Clear Success Criteria
- Set realistic thresholds for each phase
- Include latency, error rate, and cost metrics
- Don't advance phases until criteria are met

### 3. Monitor Continuously
- Track feature flag metrics daily
- Set up alerts for error rate spikes
- Monitor cost per user/transaction

### 4. Have Rollback Plans
- Test rollback procedures before production
- Document rollback decision criteria
- Keep emergency contacts ready

### 5. Communicate Changes
- Notify team before advancing phases
- Document rollout progress
- Share metrics with stakeholders

## Integration with Existing Code

### API Routes

```typescript
// app/api/ai/nlp/route.ts
import { getFeatureFlagManager } from '@/lib/services/aws/feature-flag-manager';
import { createAIServiceSelector } from '@/lib/services/aws/ai-service-selector';

export async function POST(request: Request) {
  const { tenantId, userId, query } = await request.json();
  
  const featureFlags = getFeatureFlagManager();
  const serviceSelector = createAIServiceSelector(
    featureFlags,
    mockServices,
    realServices
  );
  
  const context = { tenantId, userId };
  const nlpService = serviceSelector.getNLPService(context);
  
  const result = await nlpService.processQuery(query);
  
  return Response.json(result);
}
```

### React Components

```typescript
// components/ai/AIServiceStatus.tsx
import { useEffect, useState } from 'react';
import { getFeatureFlagManager } from '@/lib/services/aws/feature-flag-manager';

export function AIServiceStatus({ tenantId, userId }) {
  const [enabledServices, setEnabledServices] = useState<string[]>([]);
  
  useEffect(() => {
    const featureFlags = getFeatureFlagManager();
    const serviceSelector = createAIServiceSelector(
      featureFlags,
      mockServices,
      realServices
    );
    
    const context = { tenantId, userId };
    const services = serviceSelector.getEnabledServices(context);
    setEnabledServices(services);
  }, [tenantId, userId]);
  
  return (
    <div>
      <h3>Enabled AWS Services:</h3>
      <ul>
        {enabledServices.map(service => (
          <li key={service}>{service}</li>
        ))}
      </ul>
    </div>
  );
}
```

## Troubleshooting

### Issue: Feature not enabling for users

**Check:**
1. Is the flag globally enabled? `featureFlags.getFlag('flag-name').enabled`
2. Is the tenant blacklisted? Check `tenantBlacklist` array
3. Is rollout percentage > 0? Check `rolloutPercentage`
4. Verify user hash falls within percentage

### Issue: Rollout not advancing

**Check:**
1. Are success criteria being met? Compare metrics to `successCriteria`
2. Is rollout status 'in_progress'? Check `getRolloutStatus()`
3. Are you calling `advancePhase()` with correct metrics?

### Issue: A/B test showing no difference

**Check:**
1. Is sample size large enough? Need >100 requests per group
2. Are both groups actually using different implementations?
3. Check metrics are being updated correctly

## Support

For issues or questions:
1. Check rollout history: `rolloutManager.getRolloutHistory()`
2. Review feature flag metrics: `featureFlags.getAllMetrics()`
3. Check service selection breakdown: `serviceSelector.getMetrics()`
4. Use emergency rollback if critical: `rolloutManager.emergencyRollback()`
