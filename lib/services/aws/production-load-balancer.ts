// @ts-nocheck
/**
 * Production Load Balancer for AWS AI Services
 * 
 * Distributes AI service requests across multiple endpoints and regions
 * for high availability and performance optimization.
 */

interface LoadBalancerConfig {
  endpoints: ServiceEndpoint[];
  strategy: 'round-robin' | 'least-connections' | 'weighted' | 'latency-based';
  healthCheckInterval: number;
  maxRetries: number;
  timeout: number;
}

interface ServiceEndpoint {
  id: string;
  url: string;
  region: string;
  weight: number;
  maxConnections: number;
  currentConnections: number;
  healthy: boolean;
  averageLatency: number;
  lastHealthCheck: Date;
}

interface RequestMetrics {
  endpointId: string;
  latency: number;
  success: boolean;
  timestamp: Date;
}

export class AIServiceLoadBalancer {
  private config: LoadBalancerConfig;
  private endpoints: Map<string, ServiceEndpoint>;
  private currentIndex: number = 0;
  private metrics: RequestMetrics[] = [];
  private healthCheckTimer?: NodeJS.Timeout;

  constructor(config: LoadBalancerConfig) {
    this.config = config;
    this.endpoints = new Map();
    
    config.endpoints.forEach(endpoint => {
      this.endpoints.set(endpoint.id, {
        ...endpoint,
        currentConnections: 0,
        healthy: true,
        averageLatency: 0,
        lastHealthCheck: new Date(),
      });
    });

    this.startHealthChecks();
  }

  /**
   * Execute a request with load balancing
   */
  async execute<T>(
    requestFn: (endpoint: ServiceEndpoint) => Promise<T>
  ): Promise<T> {
    const maxAttempts = this.config.maxRetries + 1;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const endpoint = this.selectEndpoint();
      
      if (!endpoint) {
        throw new Error('No healthy endpoints available');
      }

      try {
        endpoint.currentConnections++;
        const startTime = Date.now();

        const result = await Promise.race([
          requestFn(endpoint),
          this.timeout(this.config.timeout),
        ]);

        const latency = Date.now() - startTime;
        this.recordMetrics(endpoint.id, latency, true);
        endpoint.currentConnections--;

        return result as T;
      } catch (error) {
        endpoint.currentConnections--;
        const latency = Date.now() - Date.now();
        this.recordMetrics(endpoint.id, latency, false);
        
        lastError = error as Error;
        
        // Mark endpoint as unhealthy if it fails
        if (this.shouldMarkUnhealthy(endpoint.id)) {
          endpoint.healthy = false;
          console.warn(`Endpoint ${endpoint.id} marked as unhealthy`);
        }

        // Continue to next attempt
        if (attempt < maxAttempts - 1) {
          await this.sleep(Math.pow(2, attempt) * 1000); // Exponential backoff
        }
      }
    }

    throw lastError || new Error('All retry attempts failed');
  }

  /**
   * Select the best endpoint based on strategy
   */
  private selectEndpoint(): ServiceEndpoint | null {
    const healthyEndpoints = Array.from(this.endpoints.values())
      .filter(e => e.healthy && e.currentConnections < e.maxConnections);

    if (healthyEndpoints.length === 0) {
      return null;
    }

    switch (this.config.strategy) {
      case 'round-robin':
        return this.roundRobinSelect(healthyEndpoints);
      
      case 'least-connections':
        return this.leastConnectionsSelect(healthyEndpoints);
      
      case 'weighted':
        return this.weightedSelect(healthyEndpoints);
      
      case 'latency-based':
        return this.latencyBasedSelect(healthyEndpoints);
      
      default:
        return healthyEndpoints[0];
    }
  }

  /**
   * Round-robin selection
   */
  private roundRobinSelect(endpoints: ServiceEndpoint[]): ServiceEndpoint {
    const endpoint = endpoints[this.currentIndex % endpoints.length];
    this.currentIndex++;
    return endpoint;
  }

  /**
   * Least connections selection
   */
  private leastConnectionsSelect(endpoints: ServiceEndpoint[]): ServiceEndpoint {
    return endpoints.reduce((min, endpoint) => 
      endpoint.currentConnections < min.currentConnections ? endpoint : min
    );
  }

  /**
   * Weighted selection
   */
  private weightedSelect(endpoints: ServiceEndpoint[]): ServiceEndpoint {
    const totalWeight = endpoints.reduce((sum, e) => sum + e.weight, 0);
    let random = Math.random() * totalWeight;

    for (const endpoint of endpoints) {
      random -= endpoint.weight;
      if (random <= 0) {
        return endpoint;
      }
    }

    return endpoints[0];
  }

  /**
   * Latency-based selection (choose endpoint with lowest average latency)
   */
  private latencyBasedSelect(endpoints: ServiceEndpoint[]): ServiceEndpoint {
    return endpoints.reduce((min, endpoint) => 
      endpoint.averageLatency < min.averageLatency ? endpoint : min
    );
  }

  /**
   * Record request metrics
   */
  private recordMetrics(endpointId: string, latency: number, success: boolean): void {
    this.metrics.push({
      endpointId,
      latency,
      success,
      timestamp: new Date(),
    });

    // Keep only last 1000 metrics
    if (this.metrics.length > 1000) {
      this.metrics = this.metrics.slice(-1000);
    }

    // Update endpoint average latency
    const endpoint = this.endpoints.get(endpointId);
    if (endpoint) {
      const recentMetrics = this.metrics
        .filter(m => m.endpointId === endpointId && m.success)
        .slice(-10);
      
      if (recentMetrics.length > 0) {
        endpoint.averageLatency = 
          recentMetrics.reduce((sum, m) => sum + m.latency, 0) / recentMetrics.length;
      }
    }
  }

  /**
   * Check if endpoint should be marked unhealthy
   */
  private shouldMarkUnhealthy(endpointId: string): boolean {
    const recentMetrics = this.metrics
      .filter(m => m.endpointId === endpointId)
      .slice(-5);

    if (recentMetrics.length < 5) {
      return false;
    }

    const failureRate = recentMetrics.filter(m => !m.success).length / recentMetrics.length;
    return failureRate > 0.6; // Mark unhealthy if >60% failure rate
  }

  /**
   * Start health check monitoring
   */
  private startHealthChecks(): void {
    this.healthCheckTimer = setInterval(async () => {
      for (const endpoint of this.endpoints.values()) {
        try {
          await this.healthCheck(endpoint);
          
          // Mark as healthy if it was unhealthy
          if (!endpoint.healthy) {
            endpoint.healthy = true;
            console.log(`Endpoint ${endpoint.id} is now healthy`);
          }
        } catch (error) {
          endpoint.healthy = false;
          console.warn(`Health check failed for ${endpoint.id}:`, error);
        }
        
        endpoint.lastHealthCheck = new Date();
      }
    }, this.config.healthCheckInterval);
  }

  /**
   * Perform health check on endpoint
   */
  private async healthCheck(endpoint: ServiceEndpoint): Promise<void> {
    // Simple health check - try to connect
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(`${endpoint.url}/health`, {
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Health check failed with status ${response.status}`);
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Get load balancer statistics
   */
  getStats(): {
    endpoints: Array<{
      id: string;
      region: string;
      healthy: boolean;
      currentConnections: number;
      averageLatency: number;
      successRate: number;
    }>;
    totalRequests: number;
    successRate: number;
  } {
    const endpointStats = Array.from(this.endpoints.values()).map(endpoint => {
      const endpointMetrics = this.metrics.filter(m => m.endpointId === endpoint.id);
      const successCount = endpointMetrics.filter(m => m.success).length;
      const successRate = endpointMetrics.length > 0 
        ? successCount / endpointMetrics.length 
        : 0;

      return {
        id: endpoint.id,
        region: endpoint.region,
        healthy: endpoint.healthy,
        currentConnections: endpoint.currentConnections,
        averageLatency: endpoint.averageLatency,
        successRate,
      };
    });

    const totalRequests = this.metrics.length;
    const successCount = this.metrics.filter(m => m.success).length;
    const overallSuccessRate = totalRequests > 0 ? successCount / totalRequests : 0;

    return {
      endpoints: endpointStats,
      totalRequests,
      successRate: overallSuccessRate,
    };
  }

  /**
   * Stop health checks
   */
  stop(): void {
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
    }
  }

  /**
   * Timeout helper
   */
  private timeout(ms: number): Promise<never> {
    return new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Request timeout')), ms)
    );
  }

  /**
   * Sleep helper
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Create production load balancer for AWS AI services
 */
export function createProductionLoadBalancer(): AIServiceLoadBalancer {
  const config: LoadBalancerConfig = {
    endpoints: [
      {
        id: 'primary-mumbai',
        url: process.env.AWS_BEDROCK_ENDPOINT || 'https://bedrock-runtime.ap-south-1.amazonaws.com',
        region: 'ap-south-1',
        weight: 70,
        maxConnections: 100,
        currentConnections: 0,
        healthy: true,
        averageLatency: 0,
        lastHealthCheck: new Date(),
      },
      {
        id: 'secondary-singapore',
        url: 'https://bedrock-runtime.ap-southeast-1.amazonaws.com',
        region: 'ap-southeast-1',
        weight: 30,
        maxConnections: 50,
        currentConnections: 0,
        healthy: true,
        averageLatency: 0,
        lastHealthCheck: new Date(),
      },
    ],
    strategy: process.env.LOAD_BALANCER_STRATEGY as any || 'latency-based',
    healthCheckInterval: 30000, // 30 seconds
    maxRetries: parseInt(process.env.AI_SERVICE_RETRY_ATTEMPTS || '3'),
    timeout: parseInt(process.env.AI_SERVICE_TIMEOUT_MS || '30000'),
  };

  return new AIServiceLoadBalancer(config);
}
