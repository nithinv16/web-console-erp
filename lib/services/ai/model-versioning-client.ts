// @ts-nocheck
/**
 * Model Versioning Client - TypeScript client for ML model versioning service
 * Implements Task 30.1: Set up model versioning
 */

import { BaseAIService } from './base-ai-service';

// Types
export type ModelStage = 'development' | 'staging' | 'production' | 'archived';

export interface ModelVersion {
  model_name: string;
  version: number;
  stage: ModelStage;
  metrics: Record<string, number>;
  parameters: Record<string, any>;
  tags: Record<string, string>;
  description: string;
  created_at: string;
  artifact_path: string | null;
  run_id: string;
}

export interface ModelSummary {
  name: string;
  total_versions: number;
  latest_version: number | null;
  production_version: number | null;
}

export interface Experiment {
  id: string;
  name: string;
  description: string;
  tags: Record<string, string>;
  created_at: string;
  run_count: number;
}

export interface ExperimentRun {
  run_id: string;
  experiment_id: string;
  run_name: string;
  status: string;
  start_time: string;
  end_time: string | null;
  metrics: Record<string, Array<{ value: number; step: number; timestamp: string }>>;
  parameters: Record<string, any>;
  tags: Record<string, string>;
  artifacts: Array<{ name: string; path: string; logged_at: string }>;
}

export interface ModelLineage {
  model_name: string;
  version: number;
  training_data: Record<string, any>;
  parent_model: { model_name: string; version: number } | null;
  preprocessing_steps: string[];
  feature_engineering: Record<string, any>;
  recorded_at: string;
}

export interface VersionComparison {
  model_name: string;
  version1: {
    version: number;
    stage: string;
    metrics: Record<string, number>;
    parameters: Record<string, any>;
    created_at: string;
  };
  version2: {
    version: number;
    stage: string;
    metrics: Record<string, number>;
    parameters: Record<string, any>;
    created_at: string;
  };
  metric_diff: Record<string, number>;
}

/**
 * Model Versioning Client
 * Provides interface to ML model registry and experiment tracking
 */
export class ModelVersioningClient extends BaseAIService {
  private mlServiceUrl: string;

  constructor() {
    super();
    this.mlServiceUrl = process.env.ML_SERVICE_URL || 'http://localhost:8000';
  }

  // ============================================================================
  // Model Registry Methods
  // ============================================================================

  /**
   * List all registered models
   */
  async listModels(): Promise<{ models: ModelSummary[]; total: number }> {
    const response = await fetch(`${this.mlServiceUrl}/api/v1/models/`);
    if (!response.ok) {
      throw new Error(`Failed to list models: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Get model details and all versions
   */
  async getModel(modelName: string): Promise<{
    model_name: string;
    versions: ModelVersion[];
    total_versions: number;
  }> {
    const response = await fetch(`${this.mlServiceUrl}/api/v1/models/${modelName}`);
    if (!response.ok) {
      throw new Error(`Failed to get model: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Get specific model version
   */
  async getModelVersion(modelName: string, version: number): Promise<ModelVersion> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/models/${modelName}/versions/${version}`
    );
    if (!response.ok) {
      throw new Error(`Failed to get model version: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Get production version of a model
   */
  async getProductionModel(modelName: string): Promise<ModelVersion> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/models/${modelName}/production`
    );
    if (!response.ok) {
      throw new Error(`Failed to get production model: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Register a new model version
   */
  async registerModel(
    modelName: string,
    artifactFile: File | Blob,
    options: {
      metrics?: Record<string, number>;
      parameters?: Record<string, any>;
      tags?: Record<string, string>;
      description?: string;
    } = {}
  ): Promise<{ message: string; version: ModelVersion }> {
    const formData = new FormData();
    formData.append('artifact', artifactFile);
    formData.append('metrics', JSON.stringify(options.metrics || {}));
    formData.append('parameters', JSON.stringify(options.parameters || {}));
    formData.append('tags', JSON.stringify(options.tags || {}));
    formData.append('description', options.description || '');

    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/models/${modelName}/register`,
      {
        method: 'POST',
        body: formData,
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to register model: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Transition model to a new stage
   */
  async transitionModelStage(
    modelName: string,
    version: number,
    stage: ModelStage,
    archiveExisting: boolean = true
  ): Promise<{ message: string; model_name: string; version: number; stage: string }> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/models/${modelName}/versions/${version}/transition`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage, archive_existing: archiveExisting }),
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to transition model stage: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Update metrics for a model version
   */
  async updateModelMetrics(
    modelName: string,
    version: number,
    metrics: Record<string, number>
  ): Promise<{ message: string }> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/models/${modelName}/versions/${version}/metrics`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metrics }),
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to update metrics: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Compare two model versions
   */
  async compareVersions(
    modelName: string,
    version1: number,
    version2: number
  ): Promise<VersionComparison> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/models/${modelName}/compare`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version1, version2 }),
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to compare versions: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Delete a model version
   */
  async deleteModelVersion(modelName: string, version: number): Promise<{ message: string }> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/models/${modelName}/versions/${version}`,
      { method: 'DELETE' }
    );

    if (!response.ok) {
      throw new Error(`Failed to delete model version: ${response.statusText}`);
    }
    return response.json();
  }


  // ============================================================================
  // Experiment Tracking Methods
  // ============================================================================

  /**
   * List all experiments
   */
  async listExperiments(): Promise<{ experiments: Experiment[]; total: number }> {
    const response = await fetch(`${this.mlServiceUrl}/api/v1/experiments/`);
    if (!response.ok) {
      throw new Error(`Failed to list experiments: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Create a new experiment
   */
  async createExperiment(
    name: string,
    description: string = '',
    tags: Record<string, string> = {}
  ): Promise<{ message: string; experiment_id: string }> {
    const response = await fetch(`${this.mlServiceUrl}/api/v1/experiments/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description, tags }),
    });

    if (!response.ok) {
      throw new Error(`Failed to create experiment: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Get experiment by ID
   */
  async getExperiment(experimentId: string): Promise<Experiment & { runs: string[] }> {
    const response = await fetch(`${this.mlServiceUrl}/api/v1/experiments/${experimentId}`);
    if (!response.ok) {
      throw new Error(`Failed to get experiment: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Start a new run in an experiment
   */
  async startRun(
    experimentId: string,
    runName?: string,
    tags: Record<string, string> = {}
  ): Promise<{ message: string; run_id: string; experiment_id: string }> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/experiments/${experimentId}/runs`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ run_name: runName, tags }),
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to start run: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * List all runs in an experiment
   */
  async listRuns(experimentId: string): Promise<{ runs: ExperimentRun[]; total: number }> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/experiments/${experimentId}/runs`
    );
    if (!response.ok) {
      throw new Error(`Failed to list runs: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Get run details
   */
  async getRun(experimentId: string, runId: string): Promise<ExperimentRun> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/experiments/${experimentId}/runs/${runId}`
    );
    if (!response.ok) {
      throw new Error(`Failed to get run: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Log metrics for a run
   */
  async logMetrics(
    experimentId: string,
    runId: string,
    metrics: Record<string, number>,
    step: number = 0
  ): Promise<{ message: string }> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/experiments/${experimentId}/runs/${runId}/metrics`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metrics, step }),
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to log metrics: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Log parameters for a run
   */
  async logParams(
    experimentId: string,
    runId: string,
    params: Record<string, any>
  ): Promise<{ message: string }> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/experiments/${experimentId}/runs/${runId}/params`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ params }),
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to log params: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * End a run
   */
  async endRun(
    experimentId: string,
    runId: string,
    status: string = 'completed'
  ): Promise<{ message: string }> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/experiments/${experimentId}/runs/${runId}/end`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to end run: ${response.statusText}`);
    }
    return response.json();
  }

  // ============================================================================
  // Lineage Tracking Methods
  // ============================================================================

  /**
   * Record model lineage
   */
  async recordLineage(
    modelName: string,
    version: number,
    trainingData: Record<string, any>,
    options: {
      parentModel?: { model_name: string; version: number };
      preprocessingSteps?: string[];
      featureEngineering?: Record<string, any>;
    } = {}
  ): Promise<{ message: string }> {
    const response = await fetch(`${this.mlServiceUrl}/api/v1/experiments/lineage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model_name: modelName,
        version,
        training_data: trainingData,
        parent_model: options.parentModel,
        preprocessing_steps: options.preprocessingSteps,
        feature_engineering: options.featureEngineering,
      }),
    });

    if (!response.ok) {
      throw new Error(`Failed to record lineage: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Get model lineage
   */
  async getLineage(modelName: string, version: number): Promise<ModelLineage> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/experiments/lineage/${modelName}/${version}`
    );
    if (!response.ok) {
      throw new Error(`Failed to get lineage: ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * Get full model ancestry chain
   */
  async getModelAncestry(
    modelName: string,
    version: number
  ): Promise<{ ancestry: ModelLineage[]; depth: number }> {
    const response = await fetch(
      `${this.mlServiceUrl}/api/v1/experiments/lineage/${modelName}/${version}/ancestry`
    );
    if (!response.ok) {
      throw new Error(`Failed to get ancestry: ${response.statusText}`);
    }
    return response.json();
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

  /**
   * Promote model from staging to production
   */
  async promoteToProduction(modelName: string, version: number): Promise<void> {
    // First transition to staging if in development
    const model = await this.getModelVersion(modelName, version);
    
    if (model.stage === 'development') {
      await this.transitionModelStage(modelName, version, 'staging');
    }
    
    // Then promote to production
    await this.transitionModelStage(modelName, version, 'production');
  }

  /**
   * Get best model version based on a metric
   */
  async getBestModel(
    modelName: string,
    metric: string,
    higherIsBetter: boolean = true
  ): Promise<ModelVersion | null> {
    const { versions } = await this.getModel(modelName);
    
    if (versions.length === 0) return null;
    
    const versionsWithMetric = versions.filter(v => metric in v.metrics);
    if (versionsWithMetric.length === 0) return null;
    
    return versionsWithMetric.reduce((best, current) => {
      const bestValue = best.metrics[metric];
      const currentValue = current.metrics[metric];
      
      if (higherIsBetter) {
        return currentValue > bestValue ? current : best;
      } else {
        return currentValue < bestValue ? current : best;
      }
    });
  }
}

// Export singleton instance
export const modelVersioningClient = new ModelVersioningClient();
