# AWS AI Services - Base Infrastructure

This directory contains the base infrastructure components for AWS AI services integration. These components provide common functionality like caching, cost tracking, error handling, and retry logic that all AWS AI services will use.

## Components

### 1. Base AWS AI Service (`base-aws-ai-service.ts`)

Abstract base class that all AWS AI services should extend. Provides:

- **Retry Logic**: Automatic retry with exponential backoff for transient failures
- **Error Handling**: Intelligent error classification and handling
- **Metrics Tracking**: Built-in performance and cost metrics
- **Configuration Management**: Centralized AWS configuration
- **Service Validation**: Checks if services are enabled before use

**Usage Example:**

```typescript
import { BaseAWSAIService, AIServiceConfig } from './base-aws-ai-service';

class MyAIService extends BaseAWSAIService {
  constructor() {
    super({
      serviceName: 'my-service',
      enableCache: true,
      enableCostTracking: true,
      maxRetries: 3,
    });
  }

  getServiceName(): string {
    return 'my-service';
  }

  async processRequest(data: any) {
    return this.executeWithRetry(
      async () => {
        // Your AWS API call here
        return result;
      },
      'processRequest'
    );
  }
}
```

### 2. AI Cache Manager (`ai-cache-manager.ts`)

Multi-tier caching system for AI responses:

- **Tier 1**: In-memory cache (fastest, short TTL)
- **Tier 2**: DynamoDB (warm cache, longer TTL)

**Features:**
- Automatic cache promotion from warm to hot
- Cost tracking per cache entry
- Cache hit rate monitoring
- Automatic cleanup of expired entries

**Usage Example:**

```typescript
import { getCacheManager } from './ai-cache-manager';

const cache = getCacheManager();

// Generate cache key
const cacheKey = cache.generateCacheKey('bedrock', 'chat', {
  prompt: 'Hello',
  model: 'gpt-4',
});

// Try to get from cache
const cached = await cache.get(cacheKey);
if (cached) {
  return cached;
}

// Call API and cache result
const result = await callAPI();
await cache.set(cacheKey, result, 3600, 0.002, 'bedrock', 'chat');

// Get cache statistics
const stats = cache.getStats();
console.log(`Cache hit rate: ${(stats.hitRate * 100).toFixed(1)}%`);
console.log(`Cost saved: $${stats.totalCostSaved.toFixed(4)}`);
```

### 3. AI Cost Tracker (`ai-cost-tracker.ts`)

Tracks and monitors costs for all AWS AI services:

- **Budget Monitoring**: Daily and monthly budget tracking
- **Cost Alerts**: Automatic alerts at warning and critical thresholds
- **Service Breakdown**: Cost tracking by service and operation
- **Token Tracking**: Monitor token usage for LLM services

**Usage Example:**

```typescript
import { getCostTracker, trackOperationCost } from './ai-cost-tracker';

const tracker = getCostTracker();

// Calculate cost for Bedrock
const tokensUsed = 1500;
const cost = tracker.calculateBedrockCost(tokensUsed);

// Track the cost
trackOperationCost('bedrock', 'chat', cost, {
  userId: 'user123',
  tenantId: 'tenant456',
  tokensUsed,
  cached: false,
});

// Check budget status
if (tracker.isDailyBudgetExceeded()) {
  console.warn('Daily budget exceeded!');
}

// Get cost summary
const summary = tracker.getCostSummary(
  Date.now() - 86400000, // Last 24 hours
  Date.now()
);
console.log(`Total cost: $${summary.totalCost.toFixed(4)}`);
console.log(`Cache hit rate: ${(summary.cacheHitRate * 100).toFixed(1)}%`);
```

### 4. AI Error Handler (`ai-error-handler.ts`)

Robust error handling with retry logic and circuit breaker:

- **Retry Logic**: Exponential backoff with jitter
- **Circuit Breaker**: Prevents cascading failures
- **Fallback Support**: Automatic fallback to alternative implementations
- **Error Classification**: Intelligent detection of retryable errors

**Usage Example:**

```typescript
import { getErrorHandler, executeWithErrorHandling } from './ai-error-handler';

// Execute with automatic retry and fallback
const result = await executeWithErrorHandling(
  // Primary function
  async () => {
    return await callAWSService();
  },
  // Context for logging
  {
    service: 'bedrock',
    operation: 'chat',
    attempt: 1,
    timestamp: Date.now(),
    userId: 'user123',
  },
  // Fallback function (optional)
  async () => {
    return await callMockService();
  }
);

// Check circuit breaker status
const handler = getErrorHandler();
const state = handler.getCircuitBreakerState('bedrock', 'chat');
console.log(`Circuit breaker state: ${state}`);
```

## Integration Example

Here's how all components work together:

```typescript
import { BaseAWSAIService } from './base-aws-ai-service';
import { getCacheManager } from './ai-cache-manager';
import { getCostTracker } from './ai-cost-tracker';
import { executeWithErrorHandling } from './ai-error-handler';

class BedrockService extends BaseAWSAIService {
  private cache = getCacheManager();
  private costTracker = getCostTracker();

  constructor() {
    super({
      serviceName: 'bedrock',
      enableCache: true,
      enableCostTracking: true,
    });
  }

  getServiceName(): string {
    return 'bedrock';
  }

  async chat(prompt: string, userId: string): Promise<string> {
    // Generate cache key
    const cacheKey = this.cache.generateCacheKey('bedrock', 'chat', { prompt });

    // Check cache
    const cached = await this.cache.get(cacheKey);
    if (cached) {
      return cached;
    }

    // Execute with error handling and retry
    const result = await executeWithErrorHandling(
      async () => {
        // Call AWS Bedrock
        const response = await this.callBedrock(prompt);
        
        // Track cost
        const cost = this.costTracker.calculateBedrockCost(response.tokensUsed);
        this.costTracker.trackCost({
          service: 'bedrock',
          operation: 'chat',
          cost,
          timestamp: Date.now(),
          userId,
          tokensUsed: response.tokensUsed,
          cached: false,
        });

        return response.text;
      },
      {
        service: 'bedrock',
        operation: 'chat',
        attempt: 1,
        timestamp: Date.now(),
        userId,
      },
      // Fallback to mock
      async () => {
        return this.mockChat(prompt);
      }
    );

    // Cache result
    const cost = this.costTracker.calculateBedrockCost(1000); // Estimate
    await this.cache.set(cacheKey, result, 3600, cost, 'bedrock', 'chat');

    return result;
  }

  private async callBedrock(prompt: string) {
    // AWS Bedrock API call implementation
    return { text: 'Response', tokensUsed: 1000 };
  }

  private async mockChat(prompt: string): Promise<string> {
    // Mock implementation for fallback
    return 'Mock response';
  }
}
```

## Configuration

All services use the centralized AWS configuration from `lib/config/aws-config.ts`. Required environment variables:

```env
# AWS Credentials
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=ap-south-1

# DynamoDB Cache
AWS_DYNAMODB_TABLE_NAME=erp-ai-cache

# Cost Control
AI_MONTHLY_BUDGET=300
AI_DAILY_BUDGET=10
AI_BUDGET_WARNING_THRESHOLD=80
AI_BUDGET_CRITICAL_THRESHOLD=95

# Service Enablement
ENABLE_AWS_BEDROCK=true
ENABLE_AWS_TRANSLATE=true
ENABLE_AWS_TRANSCRIBE=true
```

## Testing

Each component includes singleton instances that can be reset for testing:

```typescript
import { resetCacheManager } from './ai-cache-manager';
import { resetCostTracker } from './ai-cost-tracker';
import { resetErrorHandler } from './ai-error-handler';

// In your test setup
beforeEach(() => {
  resetCacheManager();
  resetCostTracker();
  resetErrorHandler();
});
```

## Monitoring

All components include built-in logging and metrics:

- **Cache Manager**: Hit rate, cost saved, entry count
- **Cost Tracker**: Daily/monthly costs, budget alerts, service breakdown
- **Error Handler**: Retry attempts, circuit breaker state, failure rates
- **Base Service**: Latency, success rate, error types

## Next Steps

After implementing the base infrastructure (Task 3), the next tasks will be:

1. **Task 4**: AWS Bedrock NLP Integration
2. **Task 5**: AWS Translate Integration
3. **Task 6**: AWS Transcribe & Polly Integration
4. **Task 7**: AWS Comprehend Integration

Each of these will extend `BaseAWSAIService` and use the cache manager, cost tracker, and error handler.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────┐
│                   AI Service Layer                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐ │
│  │   Bedrock    │  │  Translate   │  │  Transcribe  │ │
│  │   Service    │  │   Service    │  │   Service    │ │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘ │
│         │                  │                  │         │
│         └──────────────────┴──────────────────┘         │
│                            │                            │
└────────────────────────────┼────────────────────────────┘
                             │
┌────────────────────────────┼────────────────────────────┐
│              Base Infrastructure Layer                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐ │
│  │ Base AWS AI  │  │    Cache     │  │     Cost     │ │
│  │   Service    │  │   Manager    │  │   Tracker    │ │
│  └──────────────┘  └──────────────┘  └──────────────┘ │
│  ┌──────────────┐                                      │
│  │    Error     │                                      │
│  │   Handler    │                                      │
│  └──────────────┘                                      │
└─────────────────────────────────────────────────────────┘
                             │
┌────────────────────────────┼────────────────────────────┐
│                  Storage Layer                           │
│  ┌──────────────┐  ┌──────────────┐                    │
│  │   DynamoDB   │  │    Memory    │                    │
│  │    Cache     │  │    Cache     │                    │
│  └──────────────┘  └──────────────┘                    │
└─────────────────────────────────────────────────────────┘
```

## Support

For issues or questions about the base infrastructure, refer to:
- Design document: `.kiro/specs/aws-real-ai-integration/design.md`
- Requirements: `.kiro/specs/aws-real-ai-integration/requirements.md`
- AWS Setup Guide: `.kiro/specs/aws-real-ai-integration/AWS_SETUP_GUIDE.md`
