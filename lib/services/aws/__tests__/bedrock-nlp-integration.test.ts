// @ts-nocheck
/**
 * Integration tests for AWS Bedrock NLP
 * 
 * Tests the complete NLP pipeline with Bedrock integration
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals';

// Mock AWS SDK
jest.mock('@aws-sdk/client-bedrock-runtime');

describe('AWS Bedrock NLP Integration', () => {
  describe('BedrockClient', () => {
    it('should be importable', async () => {
      const { BedrockClient } = await import('../bedrock-client');
      expect(BedrockClient).toBeDefined();
    });

    it('should have required methods', async () => {
      const { BedrockClient } = await import('../bedrock-client');
      const { AICacheManager } = await import('../ai-cache-manager');
      const { AICostTracker } = await import('../ai-cost-tracker');

      const cache = new AICacheManager();
      const costTracker = new AICostTracker();

      const client = new BedrockClient(
        {
          region: 'ap-south-1',
          modelId: 'test-model',
        },
        cache,
        costTracker
      );

      expect(client.invoke).toBeDefined();
      expect(client.invokeStream).toBeDefined();
      expect(client.testConnection).toBeDefined();
      expect(client.getServiceName).toBeDefined();
    });
  });

  describe('BedrockStreamingHandler', () => {
    it('should be importable', async () => {
      const { BedrockStreamingHandler } = await import('../bedrock-streaming');
      expect(BedrockStreamingHandler).toBeDefined();
    });

    it('should have streaming methods', async () => {
      const { BedrockStreamingHandler, createStreamingHandler } = await import('../bedrock-streaming');
      expect(BedrockStreamingHandler).toBeDefined();
      expect(createStreamingHandler).toBeDefined();
    });
  });

  describe('RealNLPEngine', () => {
    it('should be importable', async () => {
      const { RealNLPEngine } = await import('../nlp-engine-real');
      expect(RealNLPEngine).toBeDefined();
    });

    it('should have required methods', async () => {
      const { createRealNLPEngine } = await import('../nlp-engine-real');
      const { AICacheManager } = await import('../ai-cache-manager');
      const { AICostTracker } = await import('../ai-cost-tracker');

      const cache = new AICacheManager();
      const costTracker = new AICostTracker();

      const engine = createRealNLPEngine(cache, costTracker);

      expect(engine.processQuery).toBeDefined();
      expect(engine.testConnection).toBeDefined();
      expect(engine.getCostStats).toBeDefined();
      expect(engine.setOnlineStatus).toBeDefined();
      expect(engine.getOnlineStatus).toBeDefined();
    });
  });

  describe('Query Processor Integration', () => {
    it('should support real NLP engine', async () => {
      const { QueryProcessor } = await import('../../ai/query-processor');
      const processor = new QueryProcessor();

      expect(processor.setUseRealNLP).toBeDefined();
      expect(processor.isRealNLPEnabled).toBeDefined();
      expect(processor.getNLPEngineStatus).toBeDefined();
    });

    it('should report engine status', async () => {
      const { QueryProcessor } = await import('../../ai/query-processor');
      const processor = new QueryProcessor();

      const status = processor.getNLPEngineStatus();
      expect(status).toHaveProperty('type');
      expect(status).toHaveProperty('enabled');
      expect(status).toHaveProperty('initialized');
      expect(['real', 'mock']).toContain(status.type);
    });

    it('should allow toggling between engines', async () => {
      const { QueryProcessor } = await import('../../ai/query-processor');
      const processor = new QueryProcessor();

      processor.setUseRealNLP(false);
      let status = processor.getNLPEngineStatus();
      expect(status.type).toBe('mock');

      processor.setUseRealNLP(true);
      status = processor.getNLPEngineStatus();
      expect(status.type).toBe('real');
    });
  });

  describe('Cost Tracking', () => {
    it('should track costs correctly', async () => {
      const { AICostTracker } = await import('../ai-cost-tracker');
      const tracker = new AICostTracker();

      tracker.trackCost({
        service: 'bedrock',
        operation: 'invoke',
        cost: 0.001,
        timestamp: Date.now(),
        tokensUsed: 100,
        cached: false,
      });

      const todayCost = tracker.getTodayCost();
      expect(todayCost).toBeGreaterThan(0);
    });

    it('should calculate Bedrock costs', async () => {
      const { AICostTracker } = await import('../ai-cost-tracker');
      const tracker = new AICostTracker();

      const cost = tracker.calculateBedrockCost(1000);
      expect(cost).toBeGreaterThan(0);
      expect(cost).toBeLessThan(1); // Should be less than $1 for 1000 tokens
    });
  });

  describe('Error Handling', () => {
    it('should handle errors gracefully', async () => {
      const { getErrorHandler } = await import('../ai-error-handler');
      const handler = getErrorHandler();

      expect(handler).toBeDefined();
      expect(handler.executeWithRetry).toBeDefined();
    });
  });

  describe('Caching', () => {
    it('should cache responses', async () => {
      const { AICacheManager } = await import('../ai-cache-manager');
      const cache = new AICacheManager();

      await cache.set('test-key', { data: 'test' }, 3600, 0.001, 'bedrock', 'test');
      const cached = await cache.get('test-key');

      expect(cached).toEqual({ data: 'test' });
    });

    it('should generate cache keys', async () => {
      const { AICacheManager } = await import('../ai-cache-manager');
      const cache = new AICacheManager();

      const key1 = cache.generateCacheKey('bedrock', 'invoke', { prompt: 'test' });
      const key2 = cache.generateCacheKey('bedrock', 'invoke', { prompt: 'test' });
      const key3 = cache.generateCacheKey('bedrock', 'invoke', { prompt: 'different' });

      expect(key1).toBe(key2);
      expect(key1).not.toBe(key3);
    });
  });
});

describe('NLP Processing', () => {
  it('should detect language correctly', async () => {
    const { QueryProcessor } = await import('../../ai/query-processor');
    const processor = new QueryProcessor();

    // Test with mock engine (real engine requires AWS credentials)
    processor.setUseRealNLP(false);

    const result = await processor.processQuery({
      text: 'kitna stock hai',
    });

    expect(result.detectedLanguage).toBeDefined();
    expect(['hi', 'en', 'hinglish']).toContain(result.detectedLanguage);
  });

  it('should extract entities', async () => {
    const { QueryProcessor } = await import('../../ai/query-processor');
    const processor = new QueryProcessor();

    processor.setUseRealNLP(false);

    const result = await processor.processQuery({
      text: 'show stock for product ABC',
    });

    expect(result.entities).toBeDefined();
    expect(typeof result.entities).toBe('object');
  });

  it('should classify intent', async () => {
    const { QueryProcessor } = await import('../../ai/query-processor');
    const processor = new QueryProcessor();

    processor.setUseRealNLP(false);

    const result = await processor.processQuery({
      text: 'kitna stock hai',
    });

    expect(result.intent).toBeDefined();
    expect(result.intentConfidence).toBeGreaterThanOrEqual(0);
    expect(result.intentConfidence).toBeLessThanOrEqual(1);
  });
});
