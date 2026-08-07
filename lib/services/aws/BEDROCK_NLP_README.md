# AWS Bedrock NLP Integration

This module provides real AWS Bedrock-powered NLP capabilities for the ERP system, replacing mock implementations with production-grade AI.

## Overview

The AWS Bedrock NLP integration consists of three main components:

1. **BedrockClient** - Low-level client for AWS Bedrock API calls
2. **BedrockStreamingHandler** - Streaming support for real-time responses
3. **RealNLPEngine** - High-level NLP engine with fallback to mock implementation

## Features

- ✅ Real-time NLP processing using AWS Bedrock foundation models
- ✅ Support for Hindi, English, and Hinglish
- ✅ Streaming responses for conversational interfaces
- ✅ Automatic fallback to mock implementation when offline
- ✅ Cost tracking and budget controls
- ✅ Response caching for cost optimization
- ✅ Retry logic with exponential backoff
- ✅ Token usage tracking

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Query Processor                           │
│  (Detects if real NLP is enabled)                           │
└─────────────────────────────────────────────────────────────┘
                              │
                    ┌─────────┴─────────┐
                    │                   │
         ┌──────────▼──────────┐  ┌────▼──────────┐
         │  Real NLP Engine    │  │  Mock Engine  │
         │  (AWS Bedrock)      │  │  (Rule-based) │
         └──────────┬──────────┘  └───────────────┘
                    │
         ┌──────────▼──────────┐
         │   Bedrock Client    │
         │  (API calls)        │
         └──────────┬──────────┘
                    │
         ┌──────────▼──────────┐
         │   AWS Bedrock       │
         │   (Foundation Model)│
         └─────────────────────┘
```

## Components

### 1. BedrockClient

Low-level client for AWS Bedrock API interactions.

**Features:**
- Synchronous and streaming inference
- Automatic retry with exponential backoff
- Cost calculation and tracking
- Response caching
- Support for multiple model formats (Claude, GPT, etc.)

**Usage:**

```typescript
import { BedrockClient } from '@/lib/services/aws/bedrock-client';
import { AICacheManager } from '@/lib/services/aws/ai-cache-manager';
import { AICostTracker } from '@/lib/services/aws/ai-cost-tracker';

const cache = new AICacheManager();
const costTracker = new AICostTracker();

const client = new BedrockClient(
  {
    region: 'ap-south-1',
    modelId: 'anthropic.claude-v2',
  },
  cache,
  costTracker
);

// Synchronous inference
const response = await client.invoke({
  prompt: 'What is the stock level?',
  maxTokens: 500,
  temperature: 0.3,
});

console.log(response.text);
console.log(`Tokens used: ${response.usage.totalTokens}`);
```

### 2. BedrockStreamingHandler

Handles streaming responses from Bedrock for real-time interactions.

**Features:**
- Chunk-by-chunk streaming
- Buffered streaming for smoother output
- Server-Sent Events (SSE) support
- Callback-based API

**Usage:**

```typescript
import { createStreamingHandler } from '@/lib/services/aws/bedrock-streaming';

const handler = createStreamingHandler(client, {
  onChunk: (chunk) => {
    console.log('Received:', chunk);
  },
  onComplete: (fullText) => {
    console.log('Complete:', fullText);
  },
  onError: (error) => {
    console.error('Error:', error);
  },
});

await handler.stream({
  prompt: 'Explain inventory management',
  maxTokens: 1000,
});
```

### 3. RealNLPEngine

High-level NLP engine that uses Bedrock for natural language understanding.

**Features:**
- Intent classification
- Entity extraction
- Multi-language support (Hindi, English, Hinglish)
- Automatic fallback to mock engine
- Context-aware processing
- Cost optimization through caching

**Usage:**

```typescript
import { createRealNLPEngine } from '@/lib/services/aws/nlp-engine-real';

const nlpEngine = createRealNLPEngine(cache, costTracker);

const result = await nlpEngine.processQuery({
  text: 'kitna stock hai',
  language: 'hinglish',
  userId: 'user123',
});

console.log('Intent:', result.intent);
console.log('Entities:', result.entities);
console.log('Action:', result.action);
console.log('Response:', result.response);
```

## Configuration

### Environment Variables

```bash
# Enable AWS Bedrock
ENABLE_AWS_BEDROCK=true

# AWS Credentials
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=ap-south-1

# Bedrock Configuration
AWS_BEDROCK_MODEL_ID=anthropic.claude-v2
AWS_BEDROCK_ENDPOINT=https://bedrock-runtime.ap-south-1.amazonaws.com

# Cost Controls
AI_MONTHLY_BUDGET=300
AI_DAILY_BUDGET=10
AI_BUDGET_WARNING_THRESHOLD=80
AI_BUDGET_CRITICAL_THRESHOLD=95
```

### Feature Flags

The system automatically detects if Bedrock is enabled and falls back to mock implementation when:
- `ENABLE_AWS_BEDROCK` is not set to `true`
- AWS credentials are missing
- Bedrock API is unavailable
- Network connectivity issues

## Integration with Query Processor

The Query Processor automatically uses the real NLP engine when enabled:

```typescript
import { queryProcessor } from '@/lib/services/ai/query-processor';

// Automatically uses real NLP if enabled
const result = await queryProcessor.processQuery({
  text: 'aaj ka sale dikhao',
  userId: 'user123',
  language: 'hinglish',
});

// Check which engine was used
const status = queryProcessor.getNLPEngineStatus();
console.log('Engine type:', status.type); // 'real' or 'mock'
console.log('Initialized:', status.initialized);
```

## Cost Optimization

### Caching Strategy

The system implements multi-tier caching:

1. **Redis (Hot Cache)** - 1 hour TTL for frequent queries
2. **DynamoDB (Warm Cache)** - 24 hour TTL for less frequent queries
3. **In-Memory Cache** - Session-based caching

### Cost Tracking

```typescript
// Get cost statistics
const stats = await nlpEngine.getCostStats();
console.log('Total cost:', stats.totalCost);
console.log('Total tokens:', stats.totalTokens);
console.log('Cache hit rate:', stats.cacheHitRate);
```

### Budget Controls

The system automatically:
- Tracks daily and monthly costs
- Generates alerts at 80% and 95% of budget
- Can throttle requests when budget is exceeded

## Error Handling

The system implements robust error handling:

1. **Retry Logic** - Automatic retry with exponential backoff
2. **Circuit Breaker** - Prevents cascading failures
3. **Fallback** - Automatic fallback to mock engine
4. **Graceful Degradation** - System continues to work even if Bedrock fails

## Testing

### Test Connection

```typescript
const isConnected = await client.testConnection();
console.log('Bedrock connected:', isConnected);
```

### Test NLP Engine

```typescript
const isWorking = await nlpEngine.testConnection();
console.log('NLP engine working:', isWorking);
```

## Performance

### Latency Targets

- **Synchronous Inference**: < 500ms (95th percentile)
- **First Token (Streaming)**: < 200ms
- **Cache Hit**: < 50ms

### Cost Targets

- **Cost per query**: < $0.001
- **Monthly cost**: < $300
- **Cache hit rate**: > 70%

## Supported Intents

The NLP engine recognizes the following business intents:

- `check_inventory` - Check stock levels
- `check_credit` - View credit accounts (udhar khata)
- `check_dues` - Check pending payments (baki)
- `create_invoice` - Create bill/invoice
- `record_payment` - Record payment received
- `today_sales` - View today's sales
- `monthly_sales` - View monthly sales
- `customer_balance` - Check customer balance
- `product_price` - Check product price
- `low_stock` - View low stock items
- `create_purchase_order` - Create purchase order

## Language Support

### Hindi Examples

```
"kitna stock hai" → check_inventory
"bill banao" → create_invoice
"udhar khata dikhao" → check_credit
"baki kitna hai" → check_dues
"aaj ka sale" → today_sales
```

### English Examples

```
"what is my stock" → check_inventory
"create invoice" → create_invoice
"show credit accounts" → check_credit
"pending payments" → check_dues
"today's sales" → today_sales
```

### Hinglish Examples

```
"stock dikhao" → check_inventory
"bill bana do" → create_invoice
"credit accounts dikhao" → check_credit
"payment record karo" → record_payment
"monthly sales dikhao" → monthly_sales
```

## Troubleshooting

### Issue: NLP not using Bedrock

**Solution:**
1. Check `ENABLE_AWS_BEDROCK=true` in `.env.local`
2. Verify AWS credentials are set
3. Check Bedrock service is enabled in AWS console
4. Review logs for initialization errors

### Issue: High costs

**Solution:**
1. Check cache hit rate (should be > 70%)
2. Review budget alerts
3. Consider reducing `maxTokens` parameter
4. Implement request throttling

### Issue: Slow responses

**Solution:**
1. Use streaming for better perceived performance
2. Check network latency to AWS region
3. Verify cache is working properly
4. Consider using smaller model

## Next Steps

1. ✅ Task 4: AWS Bedrock NLP Integration (Complete)
2. ⏭️ Task 5: AWS Translate Integration
3. ⏭️ Task 6: AWS Transcribe & Polly Integration
4. ⏭️ Task 7: AWS Comprehend Integration

## References

- [AWS Bedrock Documentation](https://docs.aws.amazon.com/bedrock/)
- [Design Document](../../../.kiro/specs/aws-real-ai-integration/design.md)
- [Requirements Document](../../../.kiro/specs/aws-real-ai-integration/requirements.md)
- [Tasks Document](../../../.kiro/specs/aws-real-ai-integration/tasks.md)
