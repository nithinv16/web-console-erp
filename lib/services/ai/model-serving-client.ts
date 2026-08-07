// @ts-nocheck
/**
 * Model Serving Client - TypeScript client for model serving API
 * Implements Task 30.2: Implement model serving
 * 
 * Provides a type-safe interface for interacting with the Python ML service's
 * model serving endpoints, including endpoint management, scaling, and predictions.
 */

// ============================================================================
// Types
// ============================================================================

export interface CreateEndpointRequest {
  model_name: string;
  version: number;
  min_replicas?: number;
  max_replicas?: number;
  target_latency_ms?: number;
}

export interface ScaleEndpointRequest {
  target_replicas: number;
}

export interface PredictRequest {
  input_data: Record<string, unknown>;
  timeout_seconds?: number;
}

export interface BatchPredictRequest {
  inputs: Record<string, unknown>[];
  timeout_seconds?: number;
}

export interface EndpointResponse {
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

export interface EndpointMetrics {
  endpoint_id: string;
  model_name: string;
  version: number;
  status: string;
  replicas: {
    current: number;
    min: number;
    max: number;
    ready: number;
    busy: number;
  };
  requests: {
    total: number;
    errors: number;
    error_rate: number;
  };
  latency: {
    avg_ms: number;
    target_ms: number;
  };
  last_request_at: string | null;
}

export interface PredictResponse {
  request_id: string;
  prediction: unknown;
  latency_ms: number;
  replica_id: string;
}

export interface BatchPredictResponse {
  results: Array<{
    index: number;
    success: boolean;
    request_id?: string;
    prediction?: unknown;
    latency_ms?: number;
    replica_id?: string;
    error?: string;
  }>;
  total_count: number;
  success_count: number;
  error_count: number;
  total_latency_ms: number;
}

export interface ServingHealthResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  total_endpoints: number;
  ready_endpoints: number;
  background_tasks_running: boolean;
}

// ============================================================================
// Model Serving Client
// ============================================================================

export class ModelServingClient {
  private baseUrl: string;
  private timeout: number;

  constructor(options?: { baseUrl?: string; timeout?: number }) {
    this.baseUrl = options?.baseUrl || process.env.ML_SERVICE_URL || 'http://localhost:8000';
    this.timeout = options?.timeout || 30000;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
        throw new Error(error.detail || `HTTP ${response.status}`);
      }

      return response.json();
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // ============================================================================
  // Endpoint Management
  // ============================================================================

  /**
   * Create a new model serving endpoint
   */
  async createEndpoint(request: CreateEndpointRequest): Promise<EndpointResponse> {
    return this.request<EndpointResponse>('/api/v1/serving/endpoints', {
      method: 'POST',
      body: JSON.stringify({
        model_name: request.model_name,
        version: request.version,
        min_replicas: request.min_replicas ?? 1,
        max_replicas: request.max_replicas ?? 10,
        target_latency_ms: request.target_latency_ms ?? 100.0,
      }),
    });
  }

  /**
   * List all model serving endpoints
   */
  async listEndpoints(): Promise<EndpointResponse[]> {
    return this.request<EndpointResponse[]>('/api/v1/serving/endpoints');
  }

  /**
   * Get details of a specific endpoint
   */
  async getEndpoint(endpointId: string): Promise<EndpointResponse> {
    return this.request<EndpointResponse>(`/api/v1/serving/endpoints/${endpointId}`);
  }

  /**
   * Delete a model serving endpoint
   */
  async deleteEndpoint(endpointId: string): Promise<{ message: string }> {
    return this.request<{ message: string }>(`/api/v1/serving/endpoints/${endpointId}`, {
      method: 'DELETE',
    });
  }

  /**
   * Get detailed metrics for an endpoint
   */
  async getEndpointMetrics(endpointId: string): Promise<EndpointMetrics> {
    return this.request<EndpointMetrics>(`/api/v1/serving/endpoints/${endpointId}/metrics`);
  }

  // ============================================================================
  // Scaling
  // ============================================================================

  /**
   * Manually scale an endpoint
   */
  async scaleEndpoint(
    endpointId: string,
    targetReplicas: number
  ): Promise<{ message: string; endpoint_id: string; current_replicas: number }> {
    return this.request(`/api/v1/serving/endpoints/${endpointId}/scale`, {
      method: 'POST',
      body: JSON.stringify({ target_replicas: targetReplicas }),
    });
  }

  /**
   * Trigger auto-scaling check for an endpoint
   */
  async triggerAutoscale(
    endpointId: string
  ): Promise<{ message: string; endpoint_id: string; current_replicas: number }> {
    return this.request(`/api/v1/serving/endpoints/${endpointId}/autoscale`, {
      method: 'POST',
    });
  }

  // ============================================================================
  // Predictions
  // ============================================================================

  /**
   * Make a prediction using the specified endpoint
   */
  async predict(endpointId: string, request: PredictRequest): Promise<PredictResponse> {
    return this.request<PredictResponse>(`/api/v1/serving/endpoints/${endpointId}/predict`, {
      method: 'POST',
      body: JSON.stringify({
        input_data: request.input_data,
        timeout_seconds: request.timeout_seconds ?? 30.0,
      }),
    });
  }

  /**
   * Make a prediction using model name and version
   */
  async predictByModel(
    modelName: string,
    version: number,
    request: PredictRequest
  ): Promise<PredictResponse> {
    return this.request<PredictResponse>(`/api/v1/serving/predict/${modelName}/v${version}`, {
      method: 'POST',
      body: JSON.stringify({
        input_data: request.input_data,
        timeout_seconds: request.timeout_seconds ?? 30.0,
      }),
    });
  }

  /**
   * Make batch predictions
   */
  async batchPredict(
    endpointId: string,
    request: BatchPredictRequest
  ): Promise<BatchPredictResponse> {
    return this.request<BatchPredictResponse>(
      `/api/v1/serving/endpoints/${endpointId}/batch-predict`,
      {
        method: 'POST',
        body: JSON.stringify({
          inputs: request.inputs,
          timeout_seconds: request.timeout_seconds ?? 60.0,
        }),
      }
    );
  }

  // ============================================================================
  // Health & Status
  // ============================================================================

  /**
   * Check model serving health
   */
  async getHealth(): Promise<ServingHealthResponse> {
    return this.request<ServingHealthResponse>('/api/v1/serving/health');
  }

  /**
   * Start background tasks for auto-scaling and health checks
   */
  async startBackgroundTasks(): Promise<{ message: string }> {
    return this.request('/api/v1/serving/start-background-tasks', {
      method: 'POST',
    });
  }

  /**
   * Stop background tasks
   */
  async stopBackgroundTasks(): Promise<{ message: string }> {
    return this.request('/api/v1/serving/stop-background-tasks', {
      method: 'POST',
    });
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

export const modelServingClient = new ModelServingClient();

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Create an endpoint and wait for it to be ready
 */
export async function createAndWaitForEndpoint(
  client: ModelServingClient,
  request: CreateEndpointRequest,
  maxWaitMs: number = 60000,
  pollIntervalMs: number = 1000
): Promise<EndpointResponse> {
  const endpoint = await client.createEndpoint(request);
  const startTime = Date.now();

  while (Date.now() - startTime < maxWaitMs) {
    const status = await client.getEndpoint(endpoint.endpoint_id);
    if (status.status === 'ready') {
      return status;
    }
    if (status.status === 'error') {
      throw new Error(`Endpoint ${endpoint.endpoint_id} failed to start`);
    }
    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }

  throw new Error(`Endpoint ${endpoint.endpoint_id} did not become ready within ${maxWaitMs}ms`);
}

/**
 * Get or create an endpoint for a model
 */
export async function getOrCreateEndpoint(
  client: ModelServingClient,
  modelName: string,
  version: number,
  options?: Omit<CreateEndpointRequest, 'model_name' | 'version'>
): Promise<EndpointResponse> {
  const endpoints = await client.listEndpoints();
  const existing = endpoints.find(
    (ep) => ep.model_name === modelName && ep.version === version
  );

  if (existing) {
    return existing;
  }

  return client.createEndpoint({
    model_name: modelName,
    version,
    ...options,
  });
}

/**
 * Calculate endpoint utilization percentage
 */
export function calculateUtilization(metrics: EndpointMetrics): number {
  const { replicas } = metrics;
  if (replicas.current === 0) return 0;
  return (replicas.busy / replicas.current) * 100;
}

/**
 * Check if endpoint is healthy
 */
export function isEndpointHealthy(endpoint: EndpointResponse): boolean {
  return endpoint.status === 'ready' && endpoint.replicas > 0;
}

/**
 * Format latency for display
 */
export function formatLatency(latencyMs: number): string {
  if (latencyMs < 1) {
    return `${(latencyMs * 1000).toFixed(0)}μs`;
  }
  if (latencyMs < 1000) {
    return `${latencyMs.toFixed(1)}ms`;
  }
  return `${(latencyMs / 1000).toFixed(2)}s`;
}
