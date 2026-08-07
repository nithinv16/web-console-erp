# Model Serving System

Production-grade model serving infrastructure with auto-scaling and load balancing.

## Overview

The model serving system provides:
- **Endpoint Management**: Create, manage, and delete model serving endpoints
- **Auto-scaling**: Automatically scale replicas based on latency, requests, or CPU
- **Load Balancing**: Distribute requests across replicas using round-robin, least-connections, or weighted strategies
- **Health Monitoring**: Continuous health checks with automatic replica replacement
- **Batch Predictions**: Process multiple inputs in parallel

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Next.js Application                       │
│  ┌──────────────────────────────────────────────────────┐   │
│  │           Model Serving Client (TypeScript)           │   │
│  │  - createEndpoint()  - predict()  - scaleEndpoint()  │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    API Routes (Next.js)                      │
│  /api/ml/serving/endpoints                                   │
│  /api/ml/serving/endpoints/[id]/predict                     │
│  /api/ml/serving/endpoints/[id]/scale                       │
│  /api/ml/serving/health                                      │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                 Python ML Service (FastAPI)                  │
│  ┌──────────────────────────────────────────────────────┐   │
│  │              Model Serving Manager                    │   │
│  │  ┌────────────┐  ┌────────────┐  ┌────────────┐     │   │
│  │  │ Endpoints  │  │ Load       │  │ Auto       │     │   │
│  │  │ & Replicas │  │ Balancer   │  │ Scaler     │     │   │
│  │  └────────────┘  └────────────┘  └────────────┘     │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## Quick Start

### 1. Create an Endpoint

```typescript
import { modelServingClient } from '@/lib/services/ai/model-serving-client';

// Create a new endpoint
const endpoint = await modelServingClient.createEndpoint({
  model_name: 'demand_forecast',
  version: 1,
  min_replicas: 1,
  max_replicas: 5,
  target_latency_ms: 100,
});

console.log(`Endpoint created: ${endpoint.endpoint_id}`);
```

### 2. Make Predictions

```typescript
// Single prediction
const result = await modelServingClient.predict(endpoint.endpoint_id, {
  input_data: {
    product_id: 'SKU001',
    historical_sales: [100, 120, 95, 110],
    seasonality_factor: 1.2,
  },
});

console.log(`Prediction: ${result.prediction}`);
console.log(`Latency: ${result.latency_ms}ms`);
```

### 3. Batch Predictions

```typescript
// Batch prediction
const batchResult = await modelServingClient.batchPredict(endpoint.endpoint_id, {
  inputs: [
    { product_id: 'SKU001', historical_sales: [100, 120] },
    { product_id: 'SKU002', historical_sales: [200, 180] },
    { product_id: 'SKU003', historical_sales: [50, 60] },
  ],
});

console.log(`Success: ${batchResult.success_count}/${batchResult.total_count}`);
```

### 4. Scale Endpoint

```typescript
// Manual scaling
await modelServingClient.scaleEndpoint(endpoint.endpoint_id, 3);

// Trigger auto-scale check
await modelServingClient.triggerAutoscale(endpoint.endpoint_id);
```

### 5. Monitor Health

```typescript
// Check serving health
const health = await modelServingClient.getHealth();
console.log(`Status: ${health.status}`);
console.log(`Ready endpoints: ${health.ready_endpoints}/${health.total_endpoints}`);

// Get endpoint metrics
const metrics = await modelServingClient.getEndpointMetrics(endpoint.endpoint_id);
console.log(`Avg latency: ${metrics.latency.avg_ms}ms`);
console.log(`Error rate: ${metrics.requests.error_rate * 100}%`);
```

## API Reference

### Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/ml/serving/endpoints` | List all endpoints |
| POST | `/api/ml/serving/endpoints` | Create new endpoint |
| GET | `/api/ml/serving/endpoints/{id}` | Get endpoint details |
| DELETE | `/api/ml/serving/endpoints/{id}` | Delete endpoint |
| GET | `/api/ml/serving/endpoints/{id}/metrics` | Get endpoint metrics |
| POST | `/api/ml/serving/endpoints/{id}/predict` | Make prediction |
| POST | `/api/ml/serving/endpoints/{id}/scale` | Scale endpoint |
| GET | `/api/ml/serving/health` | Health check |

### Request/Response Types

#### CreateEndpointRequest
```typescript
{
  model_name: string;      // Name of the model
  version: number;         // Model version
  min_replicas?: number;   // Minimum replicas (default: 1)
  max_replicas?: number;   // Maximum replicas (default: 10)
  target_latency_ms?: number; // Target latency (default: 100)
}
```

#### PredictRequest
```typescript
{
  input_data: Record<string, unknown>;  // Model input
  timeout_seconds?: number;              // Request timeout (default: 30)
}
```

#### EndpointResponse
```typescript
{
  endpoint_id: string;
  model_name: string;
  version: number;
  status: 'loading' | 'ready' | 'busy' | 'error' | 'unloading';
  replicas: number;
  min_replicas: number;
  max_replicas: number;
  target_latency_ms: number;
  created_at: string;
  last_request_at: string | null;
  total_requests: number;
  total_errors: number;
  avg_latency_ms: number;
}
```

## Auto-Scaling Policies

### Latency-Based (Default)
Scales based on average response latency:
- Scale up when latency > 1.5x target
- Scale down when latency < 0.5x target

### Request-Based
Scales based on request queue depth:
- Scale up when utilization > 80%
- Scale down when utilization < 30%

### CPU-Based
Scales based on CPU utilization:
- Scale up when CPU > 80%
- Scale down when CPU < 30%

## Load Balancing Strategies

### Round Robin
Distributes requests evenly across all replicas.

### Least Connections (Default)
Routes to the replica with fewest active requests.

### Weighted
Routes based on available capacity of each replica.

## Configuration

### Environment Variables

```bash
# ML Service URL
ML_SERVICE_URL=http://localhost:8000

# Model serving defaults
MODEL_SERVING_MIN_REPLICAS=1
MODEL_SERVING_MAX_REPLICAS=10
MODEL_SERVING_TARGET_LATENCY_MS=100
```

### Python Service Configuration

```python
# In app/config.py
MODEL_SERVING_COOLDOWN_SECONDS = 60  # Scaling cooldown
MODEL_SERVING_HEALTH_CHECK_INTERVAL = 30  # Health check interval
MODEL_SERVING_MAX_CONCURRENT_REQUESTS = 10  # Per replica
```

## Best Practices

1. **Set appropriate min/max replicas** based on expected load
2. **Configure target latency** based on SLA requirements
3. **Monitor metrics** regularly for performance issues
4. **Use batch predictions** for bulk processing
5. **Implement retry logic** for transient failures

## Troubleshooting

### Endpoint stuck in "loading" state
- Check model artifacts exist in registry
- Verify model loader is registered
- Check Python service logs

### High latency
- Increase replica count
- Check model complexity
- Monitor CPU/memory usage

### Frequent scaling events
- Increase cooldown period
- Adjust scaling thresholds
- Review traffic patterns

## Related Files

- `python-ml-service/app/core/model_serving.py` - Core serving logic
- `python-ml-service/app/api/serving.py` - API routes
- `lib/services/ai/model-serving-client.ts` - TypeScript client
- `app/api/ml/serving/**` - Next.js API routes
