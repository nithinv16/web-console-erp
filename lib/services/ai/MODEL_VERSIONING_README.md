# Model Versioning System

## Overview

The Model Versioning System provides MLflow-like functionality for tracking, versioning, and managing ML models in the ERP system. It enables:

- **Model Registry**: Central repository for model versions with lifecycle management
- **Experiment Tracking**: Track ML experiments, runs, metrics, and parameters
- **Model Lineage**: Track model ancestry and data dependencies
- **Version Comparison**: Compare metrics across model versions

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    TypeScript Client                         │
│              (lib/services/ai/model-versioning-client.ts)   │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    Python ML Service                         │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ Model        │  │ Experiment   │  │ Lineage      │      │
│  │ Registry API │  │ Tracking API │  │ Tracking API │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
│                            │                                 │
│  ┌──────────────────────────────────────────────────────┐   │
│  │              Model Versioning Core                    │   │
│  │  - ModelRegistry    - ExperimentTracker              │   │
│  │  - ModelVersion     - ModelLineageTracker            │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    File System Storage                       │
│  /app/model_registry/  /app/experiments/  /app/model_lineage│
└─────────────────────────────────────────────────────────────┘
```

## Model Lifecycle Stages

Models progress through the following stages:

1. **Development**: Initial model version, under active development
2. **Staging**: Model ready for testing and validation
3. **Production**: Model deployed and serving predictions
4. **Archived**: Previous production model, kept for reference

## Quick Start

### TypeScript Client Usage

```typescript
import { modelVersioningClient } from '@/lib/services/ai/model-versioning-client';

// List all models
const { models } = await modelVersioningClient.listModels();

// Get production model
const productionModel = await modelVersioningClient.getProductionModel('demand-forecast');

// Register a new model version
const modelFile = new File([modelBuffer], 'model.pkl');
const { version } = await modelVersioningClient.registerModel('demand-forecast', modelFile, {
  metrics: { mape: 0.12, rmse: 45.3 },
  parameters: { learning_rate: 0.01, epochs: 100 },
  tags: { framework: 'lightgbm' },
  description: 'Improved demand forecasting model'
});

// Promote to production
await modelVersioningClient.promoteToProduction('demand-forecast', version.version);

// Compare versions
const comparison = await modelVersioningClient.compareVersions('demand-forecast', 1, 2);
console.log('Metric improvements:', comparison.metric_diff);
```

### Experiment Tracking

```typescript
// Create experiment
const { experiment_id } = await modelVersioningClient.createExperiment(
  'demand-forecast-tuning',
  'Hyperparameter tuning for demand forecast model'
);

// Start a run
const { run_id } = await modelVersioningClient.startRun(experiment_id, 'lr-0.01-epochs-100');

// Log metrics during training
await modelVersioningClient.logMetrics(experiment_id, run_id, { loss: 0.5 }, 1);
await modelVersioningClient.logMetrics(experiment_id, run_id, { loss: 0.3 }, 2);
await modelVersioningClient.logMetrics(experiment_id, run_id, { loss: 0.1 }, 3);

// Log parameters
await modelVersioningClient.logParams(experiment_id, run_id, {
  learning_rate: 0.01,
  epochs: 100,
  batch_size: 32
});

// End run
await modelVersioningClient.endRun(experiment_id, run_id, 'completed');
```

### Model Lineage

```typescript
// Record lineage
await modelVersioningClient.recordLineage('demand-forecast', 2, {
  source: 'sales_transactions',
  date_range: '2023-01-01 to 2024-01-01',
  row_count: 1000000
}, {
  parentModel: { model_name: 'demand-forecast', version: 1 },
  preprocessingSteps: ['normalize', 'encode_categories', 'handle_missing'],
  featureEngineering: {
    lag_features: [1, 7, 30],
    rolling_features: ['mean_7d', 'std_7d']
  }
});

// Get ancestry
const { ancestry } = await modelVersioningClient.getModelAncestry('demand-forecast', 3);
```

## API Endpoints

### Model Registry

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/models/` | List all models |
| GET | `/api/v1/models/{name}` | Get model details |
| GET | `/api/v1/models/{name}/versions/{version}` | Get specific version |
| GET | `/api/v1/models/{name}/production` | Get production version |
| POST | `/api/v1/models/{name}/register` | Register new version |
| POST | `/api/v1/models/{name}/versions/{version}/transition` | Change stage |
| PUT | `/api/v1/models/{name}/versions/{version}/metrics` | Update metrics |
| POST | `/api/v1/models/{name}/compare` | Compare versions |
| DELETE | `/api/v1/models/{name}/versions/{version}` | Delete version |

### Experiment Tracking

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/experiments/` | List experiments |
| POST | `/api/v1/experiments/` | Create experiment |
| GET | `/api/v1/experiments/{id}` | Get experiment |
| POST | `/api/v1/experiments/{id}/runs` | Start run |
| GET | `/api/v1/experiments/{id}/runs` | List runs |
| POST | `/api/v1/experiments/{id}/runs/{run_id}/metrics` | Log metrics |
| POST | `/api/v1/experiments/{id}/runs/{run_id}/params` | Log params |
| POST | `/api/v1/experiments/{id}/runs/{run_id}/end` | End run |

### Lineage Tracking

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/experiments/lineage` | Record lineage |
| GET | `/api/v1/experiments/lineage/{name}/{version}` | Get lineage |
| GET | `/api/v1/experiments/lineage/{name}/{version}/ancestry` | Get ancestry |

## Best Practices

### Model Registration

1. Always include meaningful metrics (accuracy, MAPE, F1, etc.)
2. Document all training parameters
3. Use descriptive tags for filtering
4. Write clear descriptions explaining model changes

### Stage Transitions

1. Test models thoroughly in staging before production
2. Use `archive_existing=true` to automatically archive old production models
3. Never delete production models directly

### Experiment Tracking

1. Create separate experiments for different model types
2. Log metrics at regular intervals during training
3. Log all hyperparameters for reproducibility
4. Use meaningful run names

### Lineage Tracking

1. Always record training data sources
2. Link to parent models for fine-tuned versions
3. Document preprocessing steps
4. Track feature engineering transformations

## Configuration

### Environment Variables

```bash
# ML Service URL
ML_SERVICE_URL=http://localhost:8000

# Storage paths (in Python service)
MODEL_PATH=/app/models
MODEL_REGISTRY_PATH=/app/model_registry
EXPERIMENTS_PATH=/app/experiments
LINEAGE_PATH=/app/model_lineage
```

## Integration with Existing AI Services

The model versioning system integrates with existing AI services:

- **Demand Forecasting**: Track forecast model versions
- **OCR Service**: Version OCR extraction models
- **Fraud Detection**: Track anomaly detection models
- **Smart Pricing**: Version pricing optimization models

## Troubleshooting

### Common Issues

1. **Model not found**: Ensure model name matches exactly (case-sensitive)
2. **Cannot delete production model**: Transition to archived first
3. **Metrics not updating**: Check run is still active (not ended)

### Logs

Check Python ML service logs:
```bash
docker logs python-ml-service
```

## Related Files

- `python-ml-service/app/core/model_versioning.py` - Core versioning logic
- `python-ml-service/app/api/model_registry.py` - Registry API endpoints
- `python-ml-service/app/api/experiments.py` - Experiment tracking API
- `lib/services/ai/model-versioning-client.ts` - TypeScript client
