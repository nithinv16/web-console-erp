// @ts-nocheck
/**
 * Base AI Service Class
 * 
 * Provides common functionality for all AI services including:
 * - Error handling with fallback mechanisms
 * - Logging and monitoring
 * - Model loading and caching
 * - Performance tracking
 * - Retry logic
 */

import { supabase } from '@/lib/supabase';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface AIServiceConfig {
  serviceName: string;
  modelType?: string;
  enableLogging?: boolean;
  enableMonitoring?: boolean;
  retryAttempts?: number;
  retryDelay?: number;
  timeout?: number;
  fallbackEnabled?: boolean;
}

export interface AIModelMetadata {
  id: string;
  name: string;
  version: string;
  modelType: string;
  filePath: string;
  hyperparameters: Record<string, any>;
  status: 'training' | 'active' | 'deprecated' | 'failed';
}

export interface AIPredictionInput {
  data: Record<string, any>;
  context?: Record<string, any>;
  userId?: string;
  companyId?: string;
}

export interface AIPredictionOutput {
  prediction: any;
  confidence: number;
  metadata?: Record<string, any>;
  executionTime?: number;
}

export interface AIServiceError {
  code: string;
  message: string;
  details?: any;
  timestamp: Date;
  serviceName: string;
  operation: string;
}

export interface AIServiceLog {
  serviceName: string;
  operation: string;
  status: 'success' | 'error' | 'warning';
  executionTimeMs: number;
  errorMessage?: string;
  errorStack?: string;
  requestData?: Record<string, any>;
  responseData?: Record<string, any>;
  userId?: string;
  companyId?: string;
}

// ============================================================================
// Base AI Service Class
// ============================================================================

export abstract class BaseAIService {
  protected config: Required<AIServiceConfig>;
  protected model: any = null;
  protected modelMetadata: AIModelMetadata | null = null;
  protected isInitialized: boolean = false;

  constructor(config: AIServiceConfig) {
    this.config = {
      serviceName: config.serviceName,
      modelType: config.modelType || '',
      enableLogging: config.enableLogging ?? true,
      enableMonitoring: config.enableMonitoring ?? true,
      retryAttempts: config.retryAttempts ?? 3,
      retryDelay: config.retryDelay ?? 1000,
      timeout: config.timeout ?? 30000,
      fallbackEnabled: config.fallbackEnabled ?? true,
    };
  }

  // ============================================================================
  // Abstract Methods (must be implemented by subclasses)
  // ============================================================================

  /**
   * Initialize the AI service (load models, setup connections, etc.)
   */
  protected abstract initialize(): Promise<void>;

  /**
   * Execute the main AI operation
   */
  protected abstract execute(input: AIPredictionInput): Promise<AIPredictionOutput>;

  /**
   * Fallback logic when main execution fails
   */
  protected abstract fallback(input: AIPredictionInput, error: Error): Promise<AIPredictionOutput>;

  // ============================================================================
  // Public Methods
  // ============================================================================

  /**
   * Main entry point for AI service operations
   */
  async predict(input: AIPredictionInput): Promise<AIPredictionOutput> {
    const startTime = Date.now();
    const operation = 'predict';

    try {
      // Ensure service is initialized
      if (!this.isInitialized) {
        await this.initializeWithRetry();
      }

      // Validate input
      this.validateInput(input);

      // Execute with timeout
      const result = await this.executeWithTimeout(input);

      // Log success
      const executionTime = Date.now() - startTime;
      if (this.config.enableLogging) {
        await this.logOperation({
          serviceName: this.config.serviceName,
          operation,
          status: 'success',
          executionTimeMs: executionTime,
          requestData: this.sanitizeData(input.data),
          responseData: this.sanitizeData(result),
          userId: input.userId,
          companyId: input.companyId,
        });
      }

      // Log prediction for audit trail
      if (this.modelMetadata && input.companyId) {
        await this.logPrediction(
          this.modelMetadata.id,
          input,
          result,
          input.userId,
          input.companyId
        );
      }

      return {
        ...result,
        executionTime,
      };
    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Log error
      if (this.config.enableLogging) {
        await this.logOperation({
          serviceName: this.config.serviceName,
          operation,
          status: 'error',
          executionTimeMs: executionTime,
          errorMessage: error instanceof Error ? error.message : String(error),
          errorStack: error instanceof Error ? error.stack : undefined,
          requestData: this.sanitizeData(input.data),
          userId: input.userId,
          companyId: input.companyId,
        });
      }

      // Try fallback if enabled
      if (this.config.fallbackEnabled) {
        try {
          const fallbackResult = await this.fallback(input, error as Error);
          return {
            ...fallbackResult,
            executionTime,
            metadata: {
              ...fallbackResult.metadata,
              usedFallback: true,
              originalError: error instanceof Error ? error.message : String(error),
            },
          };
        } catch (fallbackError) {
          throw this.createServiceError(
            'FALLBACK_FAILED',
            'Both primary and fallback execution failed',
            { originalError: error, fallbackError }
          );
        }
      }

      throw this.createServiceError(
        'EXECUTION_FAILED',
        error instanceof Error ? error.message : String(error),
        error
      );
    }
  }

  /**
   * Get current model metadata
   */
  async getModelMetadata(): Promise<AIModelMetadata | null> {
    if (!this.modelMetadata && this.config.modelType) {
      await this.loadModelMetadata();
    }
    return this.modelMetadata;
  }

  /**
   * Reload the model (useful for model updates)
   */
  async reloadModel(): Promise<void> {
    this.isInitialized = false;
    this.model = null;
    this.modelMetadata = null;
    await this.initializeWithRetry();
  }

  // ============================================================================
  // Protected Helper Methods
  // ============================================================================

  /**
   * Initialize with retry logic
   */
  protected async initializeWithRetry(): Promise<void> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.config.retryAttempts; attempt++) {
      try {
        await this.initialize();
        this.isInitialized = true;
        return;
      } catch (error) {
        lastError = error as Error;
        
        if (attempt < this.config.retryAttempts) {
          await this.delay(this.config.retryDelay * attempt);
        }
      }
    }

    throw this.createServiceError(
      'INITIALIZATION_FAILED',
      `Failed to initialize after ${this.config.retryAttempts} attempts`,
      lastError
    );
  }

  /**
   * Execute with timeout protection
   */
  protected async executeWithTimeout(input: AIPredictionInput): Promise<AIPredictionOutput> {
    return Promise.race([
      this.execute(input),
      this.createTimeoutPromise(this.config.timeout),
    ]);
  }

  /**
   * Load model metadata from database
   */
  protected async loadModelMetadata(): Promise<void> {
    if (!this.config.modelType) {
      return;
    }

    try {
      const { data, error } = await supabase
        .rpc('get_active_ai_model', { p_model_type: this.config.modelType });

      if (error) throw error;

      if (data && data.length > 0) {
        this.modelMetadata = {
          id: data[0].id,
          name: data[0].name,
          version: data[0].version,
          modelType: this.config.modelType,
          filePath: data[0].file_path,
          hyperparameters: data[0].hyperparameters,
          status: 'active',
        };
      }
    } catch (error) {
      console.error('Failed to load model metadata:', error);
      // Don't throw - allow service to continue without metadata
    }
  }

  /**
   * Log operation to database
   */
  protected async logOperation(log: AIServiceLog): Promise<void> {
    try {
      await supabase.from('ai_service_logs').insert({
        service_name: log.serviceName,
        operation: log.operation,
        status: log.status,
        execution_time_ms: log.executionTimeMs,
        error_message: log.errorMessage,
        error_stack: log.errorStack,
        request_data: log.requestData,
        response_data: log.responseData,
        user_id: log.userId,
        company_id: log.companyId,
      });
    } catch (error) {
      // Silently fail logging to not disrupt main operation
      console.error('Failed to log operation:', error);
    }
  }

  /**
   * Log prediction to audit trail
   */
  protected async logPrediction(
    modelId: string,
    input: AIPredictionInput,
    output: AIPredictionOutput,
    userId?: string,
    companyId?: string
  ): Promise<void> {
    try {
      await supabase.rpc('log_ai_prediction', {
        p_model_id: modelId,
        p_prediction_type: this.config.modelType,
        p_input_data: this.sanitizeData(input.data),
        p_prediction_output: this.sanitizeData(output.prediction),
        p_confidence_score: output.confidence,
        p_user_id: userId,
        p_company_id: companyId,
      });
    } catch (error) {
      console.error('Failed to log prediction:', error);
    }
  }

  /**
   * Validate input data
   */
  protected validateInput(input: AIPredictionInput): void {
    if (!input || !input.data) {
      throw this.createServiceError(
        'INVALID_INPUT',
        'Input data is required',
        { input }
      );
    }
  }

  /**
   * Sanitize data for logging (remove sensitive information)
   */
  protected sanitizeData(data: any): any {
    if (!data) return data;

    const sensitiveFields = ['password', 'token', 'secret', 'apiKey', 'creditCard'];
    const sanitized = JSON.parse(JSON.stringify(data));

    const sanitizeObject = (obj: any): void => {
      if (typeof obj !== 'object' || obj === null) return;

      for (const key in obj) {
        if (sensitiveFields.some(field => key.toLowerCase().includes(field.toLowerCase()))) {
          obj[key] = '***REDACTED***';
        } else if (typeof obj[key] === 'object') {
          sanitizeObject(obj[key]);
        }
      }
    };

    sanitizeObject(sanitized);
    return sanitized;
  }

  /**
   * Create standardized service error
   */
  protected createServiceError(code: string, message: string, details?: any): AIServiceError {
    return {
      code,
      message,
      details,
      timestamp: new Date(),
      serviceName: this.config.serviceName,
      operation: 'unknown',
    };
  }

  /**
   * Create timeout promise
   */
  protected createTimeoutPromise(ms: number): Promise<never> {
    return new Promise((_, reject) => {
      setTimeout(() => {
        reject(
          this.createServiceError(
            'TIMEOUT',
            `Operation timed out after ${ms}ms`,
            { timeout: ms }
          )
        );
      }, ms);
    });
  }

  /**
   * Delay helper for retry logic
   */
  protected delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Calculate confidence score based on various factors
   */
  protected calculateConfidence(factors: {
    dataQuality?: number;
    modelAccuracy?: number;
    sampleSize?: number;
    recency?: number;
  }): number {
    const weights = {
      dataQuality: 0.3,
      modelAccuracy: 0.4,
      sampleSize: 0.2,
      recency: 0.1,
    };

    let confidence = 0;
    let totalWeight = 0;

    for (const [key, value] of Object.entries(factors)) {
      if (value !== undefined) {
        confidence += value * weights[key as keyof typeof weights];
        totalWeight += weights[key as keyof typeof weights];
      }
    }

    return totalWeight > 0 ? Math.round((confidence / totalWeight) * 100) / 100 : 0.5;
  }

  /**
   * Check if feature is enabled for user/company
   */
  protected async isFeatureEnabled(featureName: string, companyId?: string, userId?: string): Promise<boolean> {
    try {
      const { data, error } = await supabase
        .from('ai_feature_flags')
        .select('*')
        .eq('feature_name', featureName)
        .eq('is_enabled', true)
        .single();

      if (error || !data) return false;

      // Check rollout percentage
      if (data.rollout_percentage < 100) {
        const hash = this.hashString(companyId || userId || '');
        if (hash % 100 >= data.rollout_percentage) {
          return false;
        }
      }

      // Check target companies
      if (data.target_companies && data.target_companies.length > 0 && companyId) {
        if (!data.target_companies.includes(companyId)) {
          return false;
        }
      }

      // Check target users
      if (data.target_users && data.target_users.length > 0 && userId) {
        if (!data.target_users.includes(userId)) {
          return false;
        }
      }

      return true;
    } catch (error) {
      console.error('Failed to check feature flag:', error);
      return false;
    }
  }

  /**
   * Simple hash function for rollout percentage
   */
  protected hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash);
  }

  /**
   * Get service health status
   */
  async getHealthStatus(): Promise<{
    healthy: boolean;
    initialized: boolean;
    modelLoaded: boolean;
    lastError?: string;
  }> {
    return {
      healthy: this.isInitialized && this.model !== null,
      initialized: this.isInitialized,
      modelLoaded: this.model !== null,
    };
  }
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Create a simple rule-based AI service (no ML model required)
 */
export abstract class RuleBasedAIService extends BaseAIService {
  protected async initialize(): Promise<void> {
    // Rule-based services don't need model loading
    this.isInitialized = true;
  }

  protected async fallback(input: AIPredictionInput, error: Error): Promise<AIPredictionOutput> {
    // Default fallback returns low confidence result
    return {
      prediction: null,
      confidence: 0,
      metadata: {
        error: error.message,
        fallbackUsed: true,
      },
    };
  }
}

/**
 * Create a hybrid AI service (combines rules and ML)
 */
export abstract class HybridAIService extends BaseAIService {
  protected abstract executeRuleBased(input: AIPredictionInput): Promise<AIPredictionOutput>;
  protected abstract executeMLBased(input: AIPredictionInput): Promise<AIPredictionOutput>;

  protected async execute(input: AIPredictionInput): Promise<AIPredictionOutput> {
    // Try ML-based first, fall back to rule-based
    try {
      return await this.executeMLBased(input);
    } catch (error) {
      console.warn('ML execution failed, using rule-based fallback:', error);
      return await this.executeRuleBased(input);
    }
  }

  protected async fallback(input: AIPredictionInput, error: Error): Promise<AIPredictionOutput> {
    // Fallback to rule-based execution
    return await this.executeRuleBased(input);
  }
}

export default BaseAIService;
