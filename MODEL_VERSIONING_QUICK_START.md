# Model Versioning Quick Start

## Overview

The Model Versioning System provides MLflow-like functionality for tracking, versioning, and managing ML models. This guide covers the essential operations.

## Setup

### 1. Start the ML Service

```bash
cd python-ml-service
docker-compose up -d
```

### 2. Configure Environment

Add to `.env.local`:
```bash
ML_SERVICE_URL=http://localhost:8000
```

## Basic Usage

### Register a Model

```typescript
import { modelVersioningClient } from '@/lib/services/ai/model-versioning-client';

// Register with metrics and parameters
const modelFile = new File([modelBuffer], 'model.pkl');
const { version } = await modelVersioningClient.registerModel('demand-forecast', modelFile, {
  metrics: { mape: 0.12, rmse: 45.3, accuracy: 0.88 },
  parameters: { learning_rate: 0.01, epochs: 100 },
  description: 'Initial demand forecasting model'
});

console.log(`Registered version ${version.version}`);
```

### Promote to Production

```typescript
// Promote model to production (archives existing production model)
await modelVersioningClient.promoteToProduction('demand-forecast', 1);
```

### Get Production Model

```typescript
const production = await modelVersioningClient.getProductionModel('demand-forecast');
console.log(`Production: v${production.version}, MAPE: ${production.metrics.mape}`);
```

### Compare Versions

```typescript
const comparison = await modelVersioningClient.compareVersions('demand-forecast', 1, 2);
console.log('Metric improvements:', comparison.metric_diff);
// { mape: -0.02, rmse: -5.1, accuracy: 0.03 }
```

## Model Lifecycle

```
Development → Staging → Production → Archived
```

- **Development**: New models start here
- **Staging**: Ready for testing
- **Production**: Serving predictions
- **Archived**: Previous production versions

## Experiment Tracking

```typescript
// Create experiment
const { experiment_id } = await modelVersioningClient.createExperiment(
  'hyperparameter-tuning',
  'Testing different learning rates'
);

// Start run
const { run_id } = await modelVersioningClient.startRun(experiment_id, 'lr-0.01');

// Log during training
for (let epoch = 1; epoch <= 100; epoch++) {
  await modelVersioningClient.logMetrics(experiment_id, run_id, { loss: 1/epoch }, epoch);
}

// Log final params
await modelVersioningClient.logParams(experiment_id, run_id, { learning_rate: 0.01 });

// End run
await modelVersioningClient.endRun(experiment_id, run_id);
```

## API Reference

### Model Registry

| Operation | Method |
|-----------|--------|
| List models | `listModels()` |
| Get model | `getModel(name)` |
| Get version | `getModelVersion(name, version)` |
| Get production | `getProductionModel(name)` |
| Register | `registerModel(name, file, options)` |
| Transition stage | `transitionModelStage(name, version, stage)` |
| Compare | `compareVersions(name, v1, v2)` |
| Delete | `deleteModelVersion(name, version)` |

### Experiments

| Operation | Method |
|-----------|--------|
| List experiments | `listExperiments()` |
| Create experiment | `createExperiment(name, description)` |
| Start run | `startRun(experimentId, runName)` |
| Log metrics | `logMetrics(experimentId, runId, metrics, step)` |
| Log params | `logParams(experimentId, runId, params)` |
| End run | `endRun(experimentId, runId, status)` |

### Lineage

| Operation | Method |
|-----------|--------|
| Record lineage | `recordLineage(name, version, trainingData, options)` |
| Get lineage | `getLineage(name, version)` |
| Get ancestry | `getModelAncestry(name, version)` |

## Best Practices

1. **Always include metrics** when registering models
2. **Test in staging** before promoting to production
3. **Track lineage** for reproducibility
4. **Use meaningful names** for experiments and runs
5. **Log parameters** for all hyperparameters

## Related Documentation

- [Full Documentation](lib/services/ai/MODEL_VERSIONING_README.md)
- [Python ML Service](python-ml-service/README.md)
