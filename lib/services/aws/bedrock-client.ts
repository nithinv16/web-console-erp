// @ts-nocheck
/**
 * AWS Bedrock Client
 * 
 * Provides interface to AWS Bedrock for foundation model inference
 * Supports both synchronous and streaming responses
 * Implements caching and cost tracking
 */

import { BedrockRuntimeClient, InvokeModelCommand, InvokeModelWithResponseStreamCommand } from '@aws-sdk/client-bedrock-runtime';
import { BaseAWSAIService, AIServiceMetrics } from './base-aws-ai-service';
import { getErrorHandler } from './ai-error-handler';
import { AICacheManager } from './ai-cache-manager';
import { AICostTracker } from './ai-cost-tracker';

export interface BedrockConfig {
  region: string;
  modelId: string;
  endpoint?: string;
}

export interface BedrockRequest {
  prompt: string;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  stopSequences?: string[];
  stream?: boolean;
}

export interface BedrockResponse {
  text: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  finishReason: string;
  modelId: string;
}

export interface StreamChunk {
  text: string;
  isComplete: boolean;
}

/**
 * AWS Bedrock Client for LLM inference
 */
export class BedrockClient extends BaseAWSAIService {
  private client: BedrockRuntimeClient;
  private modelId: string;
  private cache: AICacheManager;
  private costTracker: AICostTracker;
  private errorHandler: ReturnType<typeof getErrorHandler>;

  constructor(config: BedrockConfig, cache: AICacheManager, costTracker: AICostTracker) {
    super({
      serviceName: 'BedrockClient',
      region: config.region,
      enableCache: true,
      enableCostTracking: true,
      enableMonitoring: true,
    });

    this.validateCredentials();

    this.client = new BedrockRuntimeClient({
      region: this.region,
      credentials: this.credentials,
      endpoint: config.endpoint,
    });

    this.modelId = config.modelId;
    this.cache = cache;
    this.costTracker = costTracker;
    this.errorHandler = getErrorHandler();
  }

  /**
   * Invoke Bedrock model with caching and error handling
   */
  async invoke(request: BedrockRequest): Promise<BedrockResponse> {
    const metrics = this.createMetrics('invoke');
    const cacheKey = this.generateCacheKey('invoke', { ...request, modelId: this.modelId });

    try {
      // Check cache first
      if (this.config.enableCache) {
        const cached = await this.cache.get(cacheKey);
        if (cached) {
          const response = cached as BedrockResponse;
          this.logMetrics(this.completeMetrics(metrics, true, undefined, true));
          return response;
        }
      }

      // Execute with retry and error handling
      const response = await this.errorHandler.executeWithRetry(
        () => this.executeInvoke(request),
        {
          service: 'BedrockClient',
          operation: 'invoke',
          attempt: 1,
          timestamp: Date.now(),
        }
      );

      // Cache response
      if (this.config.enableCache) {
        const cost = this.calculateCost(response.usage.totalTokens);
        await this.cache.set(cacheKey, response, 3600, cost); // Cache for 1 hour
      }

      // Track cost
      if (this.config.enableCostTracking) {
        const cost = this.calculateCost(response.usage.totalTokens);
        this.costTracker.trackCost({
          service: 'bedrock',
          operation: 'invoke',
          tokensUsed: response.usage.totalTokens,
          cost,
          timestamp: Date.now(),
          cached: false,
        });
      }

      this.logMetrics(
        this.completeMetrics(
          metrics,
          true,
          undefined,
          false,
          this.calculateCost(response.usage.totalTokens),
          response.usage.totalTokens
        )
      );

      return response;
    } catch (error) {
      this.logMetrics(this.completeMetrics(metrics, false, error as Error));
      throw error;
    }
  }

  /**
   * Execute Bedrock invoke command
   */
  private async executeInvoke(request: BedrockRequest): Promise<BedrockResponse> {
    const command = new InvokeModelCommand({
      modelId: this.modelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify(this.formatRequestBody(request)),
    });

    const response = await this.client.send(command);
    const result = JSON.parse(new TextDecoder().decode(response.body));

    return this.parseResponse(result);
  }

  /**
   * Invoke Bedrock model with streaming
   */
  async *invokeStream(request: BedrockRequest): AsyncGenerator<StreamChunk> {
    const metrics = this.createMetrics('invokeStream');

    try {
      const command = new InvokeModelWithResponseStreamCommand({
        modelId: this.modelId,
        contentType: 'application/json',
        accept: 'application/json',
        body: JSON.stringify(this.formatRequestBody(request)),
      });

      const response = await this.client.send(command);

      let totalTokens = 0;
      let fullText = '';

      for await (const event of response.body!) {
        if (event.chunk) {
          const chunk = JSON.parse(new TextDecoder().decode(event.chunk.bytes));
          const text = this.extractTextFromChunk(chunk);
          
          if (text) {
            fullText += text;
            yield {
              text,
              isComplete: false,
            };
          }

          // Track tokens if available
          if (chunk.usage) {
            totalTokens = chunk.usage.total_tokens || totalTokens;
          }
        }
      }

      // Final chunk
      yield {
        text: '',
        isComplete: true,
      };

      // Track cost for streaming
      if (this.config.enableCostTracking && totalTokens > 0) {
        const cost = this.calculateCost(totalTokens);
        this.costTracker.trackCost({
          service: 'bedrock',
          operation: 'invokeStream',
          tokensUsed: totalTokens,
          cost,
          timestamp: Date.now(),
          cached: false,
        });
      }

      this.logMetrics(
        this.completeMetrics(
          metrics,
          true,
          undefined,
          false,
          this.calculateCost(totalTokens),
          totalTokens
        )
      );
    } catch (error) {
      this.logMetrics(this.completeMetrics(metrics, false, error as Error));
      throw error;
    }
  }

  /**
   * Format request body based on model type
   */
  private formatRequestBody(request: BedrockRequest): any {
    // Different models have different request formats
    // This handles Claude and GPT-style models
    
    if (this.modelId.includes('claude')) {
      // Claude format
      return {
        prompt: `\n\nHuman: ${request.prompt}\n\nAssistant:`,
        max_tokens_to_sample: request.maxTokens || 1000,
        temperature: request.temperature || 0.7,
        top_p: request.topP || 0.9,
        stop_sequences: request.stopSequences || ['\n\nHuman:'],
      };
    } else if (this.modelId.includes('gpt') || this.modelId.includes('openai')) {
      // OpenAI GPT format
      return {
        prompt: request.prompt,
        max_tokens: request.maxTokens || 1000,
        temperature: request.temperature || 0.7,
        top_p: request.topP || 0.9,
        stop: request.stopSequences || [],
      };
    } else {
      // Generic format
      return {
        prompt: request.prompt,
        max_tokens: request.maxTokens || 1000,
        temperature: request.temperature || 0.7,
        top_p: request.topP || 0.9,
        stop_sequences: request.stopSequences || [],
      };
    }
  }

  /**
   * Parse response based on model type
   */
  private parseResponse(result: any): BedrockResponse {
    let text = '';
    let usage = {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    };
    let finishReason = 'complete';

    // Handle different response formats
    if (result.completion) {
      // Claude format
      text = result.completion;
      finishReason = result.stop_reason || 'complete';
    } else if (result.text) {
      // Generic format
      text = result.text;
      finishReason = result.finish_reason || 'complete';
    } else if (result.choices && result.choices[0]) {
      // OpenAI format
      text = result.choices[0].text || result.choices[0].message?.content || '';
      finishReason = result.choices[0].finish_reason || 'complete';
    }

    // Extract usage information
    if (result.usage) {
      usage = {
        promptTokens: result.usage.prompt_tokens || result.usage.input_tokens || 0,
        completionTokens: result.usage.completion_tokens || result.usage.output_tokens || 0,
        totalTokens: result.usage.total_tokens || 0,
      };
      
      // Calculate total if not provided
      if (usage.totalTokens === 0) {
        usage.totalTokens = usage.promptTokens + usage.completionTokens;
      }
    } else {
      // Estimate tokens if not provided (rough estimate: 1 token ≈ 4 characters)
      usage.completionTokens = Math.ceil(text.length / 4);
      usage.totalTokens = usage.completionTokens;
    }

    return {
      text,
      usage,
      finishReason,
      modelId: this.modelId,
    };
  }

  /**
   * Extract text from streaming chunk
   */
  private extractTextFromChunk(chunk: any): string {
    if (chunk.completion) {
      return chunk.completion;
    } else if (chunk.text) {
      return chunk.text;
    } else if (chunk.delta?.text) {
      return chunk.delta.text;
    } else if (chunk.choices && chunk.choices[0]?.delta?.content) {
      return chunk.choices[0].delta.content;
    }
    return '';
  }

  /**
   * Calculate cost based on tokens
   * Using GPT-4 pricing as baseline: $0.03 per 1K prompt tokens, $0.06 per 1K completion tokens
   * Average: $0.045 per 1K tokens
   */
  private calculateCost(tokens: number): number {
    const costPer1KTokens = 0.045; // $0.045 per 1K tokens
    return (tokens / 1000) * costPer1KTokens;
  }

  /**
   * Get service name
   */
  getServiceName(): string {
    return 'BedrockClient';
  }

  /**
   * Test connection to Bedrock
   */
  async testConnection(): Promise<boolean> {
    try {
      const response = await this.invoke({
        prompt: 'Hello, this is a test.',
        maxTokens: 10,
        temperature: 0.1,
      });
      return response.text.length > 0;
    } catch (error) {
      console.error('Bedrock connection test failed:', error);
      return false;
    }
  }
}
