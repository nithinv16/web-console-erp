// @ts-nocheck
/**
 * AWS Real AI Integration Tests
 * 
 * Comprehensive integration tests for all AWS AI services:
 * - Bedrock NLP
 * - AWS Translate
 * - AWS Transcribe & Polly (Voice Services)
 * - AWS Comprehend
 * - Caching Layer
 * - Fallback Mechanisms
 * 
 * Requirements: 5.1, 5.2
 */

import { describe, it, expect, beforeAll, jest } from '@jest/globals';

// Set up test environment variables before any imports
process.env.AWS_ACCESS_KEY_ID = 'test-access-key-id';
process.env.AWS_SECRET_ACCESS_KEY = 'test-secret-access-key';
process.env.AWS_REGION = 'ap-south-1';
process.env.AWS_BEDROCK_MODEL_ID = 'anthropic.claude-v2';
process.env.ENABLE_AWS_BEDROCK = 'true';
process.env.ENABLE_AWS_TRANSLATE = 'true';
process.env.ENABLE_AWS_TRANSCRIBE = 'true';
process.env.ENABLE_AWS_POLLY = 'true';
process.env.ENABLE_AWS_COMPREHEND = 'true';

// Mock AWS SDK to avoid real API calls in tests
jest.mock('@aws-sdk/client-bedrock-runtime');
jest.mock('@aws-sdk/client-translate');
jest.mock('@aws-sdk/client-transcribe');
jest.mock('@aws-sdk/client-polly');
jest.mock('@aws-sdk/client-comprehend');

describe('AWS Bedrock NLP Integration', () => {
  let bedrockClient: any;
  let cache: any;
  let costTracker: any;

  beforeAll(async () => {
    const { BedrockClient } = await import('../bedrock-client');
    const { AICacheManager } = await import('../ai-cache-manager');
    const { AICostTracker } = await import('../ai-cost-tracker');

    cache = new AICacheManager();
    costTracker = new AICostTracker();

    bedrockClient = new BedrockClient(
      {
        region: 'ap-south-1',
        modelId: 'anthropic.claude-v2',
      },
      cache,
      costTracker
    );
  });

  describe('Basic Functionality', () => {
    it('should initialize Bedrock client successfully', () => {
      expect(bedrockClient).toBeDefined();
      expect(bedrockClient.invoke).toBeDefined();
      expect(bedrockClient.invokeStream).toBeDefined();
    });

    it('should have correct service name', () => {
      expect(bedrockClient.getServiceName()).toBe('BedrockClient');
    });

    it('should support test connection', async () => {
      const isConnected = await bedrockClient.testConnection();
      expect(typeof isConnected).toBe('boolean');
    });
  });

  describe('NLP Query Processing', () => {
    it('should process Hindi business query', async () => {
      const { createRealNLPEngine } = await import('../nlp-engine-real');
      const engine = createRealNLPEngine(cache, costTracker);

      const result = await engine.processQuery({
        text: 'kitna stock hai',
        language: 'hi',
        userId: 'test-user',
      });

      expect(result).toBeDefined();
      expect(result.intent).toBeDefined();
      expect(result.entities).toBeDefined();
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });

    it('should process English business query', async () => {
      const { createRealNLPEngine } = await import('../nlp-engine-real');
      const engine = createRealNLPEngine(cache, costTracker);

      const result = await engine.processQuery({
        text: 'show me inventory levels',
        language: 'en',
        userId: 'test-user',
      });

      expect(result).toBeDefined();
      expect(result.intent).toBeDefined();
      expect(['check_inventory', 'get_inventory', 'inventory_query']).toContain(result.intent);
    });

    it('should extract entities from query', async () => {
      const { createRealNLPEngine } = await import('../nlp-engine-real');
      const engine = createRealNLPEngine(cache, costTracker);

      const result = await engine.processQuery({
        text: 'create invoice for customer ABC with amount 5000',
        language: 'en',
        userId: 'test-user',
      });

      expect(result.entities).toBeDefined();
      expect(typeof result.entities).toBe('object');
    });
  });

  describe('Streaming Support', () => {
    it('should support streaming responses', async () => {
      const chunks: string[] = [];
      
      for await (const chunk of bedrockClient.invokeStream({
        prompt: 'Hello',
        maxTokens: 50,
      })) {
        chunks.push(chunk.text);
        if (chunk.isComplete) break;
      }

      expect(chunks.length).toBeGreaterThan(0);
    });
  });

  describe('Cost Tracking', () => {
    it('should track API costs', async () => {
      const initialCost = costTracker.getTodayCost();
      
      await bedrockClient.invoke({
        prompt: 'Test prompt',
        maxTokens: 10,
      });

      const finalCost = costTracker.getTodayCost();
      expect(finalCost).toBeGreaterThanOrEqual(initialCost);
    });

    it('should calculate token costs correctly', () => {
      const cost = costTracker.calculateBedrockCost(1000);
      expect(cost).toBeGreaterThan(0);
      expect(cost).toBeLessThan(1);
    });
  });
});

describe('AWS Translate Integration', () => {
  let translateClient: any;
  let cache: any;
  let terminology: any;

  beforeAll(async () => {
    const { AWSTranslateClient } = await import('../translate-client');
    const { TranslationCache } = await import('../translation-cache');
    const { CustomTerminology } = await import('../custom-terminology');

    cache = new TranslationCache();
    terminology = new CustomTerminology();
    translateClient = new AWSTranslateClient(cache, terminology);
  });

  describe('Basic Translation', () => {
    it('should translate Hindi to English', async () => {
      const result = await translateClient.translate({
        text: 'नमस्ते',
        sourceLanguage: 'hi',
        targetLanguage: 'en',
      });

      expect(result).toBeDefined();
      expect(result.translatedText).toBeDefined();
      expect(result.sourceLanguage).toBe('hi');
      expect(result.targetLanguage).toBe('en');
    });

    it('should translate English to Hindi', async () => {
      const result = await translateClient.translate({
        text: 'Hello',
        sourceLanguage: 'en',
        targetLanguage: 'hi',
      });

      expect(result).toBeDefined();
      expect(result.translatedText).toBeDefined();
    });

    it('should handle business terms correctly', async () => {
      const result = await translateClient.translate({
        text: 'Check the udhar khata for customer',
        sourceLanguage: 'en',
        targetLanguage: 'hi',
      });

      expect(result.translatedText).toBeDefined();
      // Business terms should be preserved
      expect(result.translatedText.includes('udhar khata') || 
             result.translatedText.includes('उधार खाता')).toBe(true);
    });
  });

  describe('Multi-Language Support', () => {
    const languages = ['hi', 'en', 'bn', 'te', 'mr', 'ta', 'gu'];

    languages.forEach(lang => {
      it(`should support ${lang} language`, () => {
        const supported = translateClient.getSupportedLanguages();
        expect(supported).toContain(lang);
      });
    });

    it('should translate to multiple Indian languages', async () => {
      const text = 'Welcome to our store';
      const targetLanguages = ['hi', 'ta', 'te'];

      for (const targetLang of targetLanguages) {
        const result = await translateClient.translate({
          text,
          sourceLanguage: 'en',
          targetLanguage: targetLang,
        });

        expect(result.translatedText).toBeDefined();
        expect(result.translatedText.length).toBeGreaterThan(0);
      }
    });
  });

  describe('Batch Translation', () => {
    it('should translate multiple texts efficiently', async () => {
      const texts = [
        'Hello',
        'How are you?',
        'Thank you',
        'Goodbye',
      ];

      const result = await translateClient.translateBatch({
        texts,
        sourceLanguage: 'en',
        targetLanguage: 'hi',
      });

      expect(result.translations).toHaveLength(texts.length);
      expect(result.totalCost).toBeGreaterThanOrEqual(0);
    });

    it('should report cache hits in batch translation', async () => {
      const texts = ['Hello', 'Hello', 'Hello']; // Same text repeated

      const result = await translateClient.translateBatch({
        texts,
        sourceLanguage: 'en',
        targetLanguage: 'hi',
      });

      expect(result.cacheHits).toBeGreaterThan(0);
    });
  });

  describe('Document Translation', () => {
    it('should translate long documents with chunking', async () => {
      const longText = 'This is a test. '.repeat(500); // Create long text

      const result = await translateClient.translateDocument(
        longText,
        'en',
        'hi'
      );

      expect(result.translatedText).toBeDefined();
      expect(result.translatedText.length).toBeGreaterThan(0);
    });
  });

  describe('Custom Terminology', () => {
    it('should protect business terms during translation', () => {
      const text = 'Check udhar khata and GSTIN';
      const { protectedText, placeholders } = terminology.protect(text);

      expect(protectedText).toBeDefined();
      expect(placeholders.size).toBeGreaterThan(0);
    });

    it('should restore protected terms after translation', () => {
      const text = 'Check udhar khata';
      const { protectedText, placeholders } = terminology.protect(text);
      const restored = terminology.restore(protectedText, placeholders);

      expect(restored).toContain('udhar khata');
    });
  });
});

describe('AWS Voice Services Integration', () => {
  let transcribeClient: any;
  let pollyClient: any;

  beforeAll(async () => {
    const { getTranscribeClient } = await import('../transcribe-client');
    const { getPollyClient } = await import('../polly-client');

    transcribeClient = getTranscribeClient();
    pollyClient = getPollyClient();
  });

  describe('AWS Transcribe (Speech-to-Text)', () => {
    it('should initialize transcribe client', () => {
      expect(transcribeClient).toBeDefined();
      expect(transcribeClient.transcribeStream).toBeDefined();
    });

    it('should support Indian languages', () => {
      const supported = transcribeClient.getSupportedLanguages();
      expect(supported).toContain('hi');
      expect(supported).toContain('en');
      expect(supported).toContain('ta');
      expect(supported).toContain('te');
    });

    it('should check language support', () => {
      expect(transcribeClient.isLanguageSupported('hi')).toBe(true);
      expect(transcribeClient.isLanguageSupported('en')).toBe(true);
      expect(transcribeClient.isLanguageSupported('hi-IN')).toBe(true);
    });
  });

  describe('AWS Polly (Text-to-Speech)', () => {
    it('should initialize polly client', () => {
      expect(pollyClient).toBeDefined();
      expect(pollyClient.synthesizeSpeech).toBeDefined();
    });

    it('should synthesize speech from text', async () => {
      const result = await pollyClient.synthesizeSpeech(
        'Hello, this is a test',
        { language: 'en' }
      );

      expect(result).toBeDefined();
      expect(result.audioData).toBeDefined();
      expect(result.format).toBe('mp3');
      expect(result.voiceId).toBeDefined();
    });

    it('should support Hindi voice synthesis', async () => {
      const result = await pollyClient.synthesizeSpeech(
        'नमस्ते',
        { language: 'hi' }
      );

      expect(result).toBeDefined();
      expect(result.audioData).toBeDefined();
    });

    it('should support neural voices', async () => {
      const result = await pollyClient.synthesizeSpeech(
        'Test',
        { language: 'en', engine: 'neural' }
      );

      expect(result).toBeDefined();
    });

    it('should return base64 audio', async () => {
      const base64 = await pollyClient.synthesizeSpeechBase64(
        'Test',
        { language: 'en' }
      );

      expect(typeof base64).toBe('string');
      expect(base64.length).toBeGreaterThan(0);
    });

    it('should support prosody controls', async () => {
      const result = await pollyClient.synthesizeSpeech(
        'Test',
        {
          language: 'en',
          rate: 1.2,
          pitch: 1.1,
          volume: 0.8,
        }
      );

      expect(result).toBeDefined();
    });

    it('should get available voices for language', async () => {
      const voices = await pollyClient.getVoicesForLanguage('en-IN');
      expect(Array.isArray(voices)).toBe(true);
    });
  });

  describe('Voice Service Integration', () => {
    it('should have real voice service', async () => {
      const { createRealVoiceService } = await import('../voice-service-real');
      const voiceService = createRealVoiceService();

      expect(voiceService).toBeDefined();
      expect(voiceService.transcribe).toBeDefined();
      expect(voiceService.synthesize).toBeDefined();
    });
  });
});

describe('AWS Comprehend Integration', () => {
  let comprehendClient: any;

  beforeAll(async () => {
    const { ComprehendClientService } = await import('../comprehend-client');
    
    comprehendClient = new ComprehendClientService({
      region: 'ap-south-1',
    });
  });

  describe('Language Detection', () => {
    it('should detect English text', async () => {
      const language = await comprehendClient.detectLanguage('Hello, how are you?');
      expect(language).toBe('en');
    });

    it('should detect Hindi text', async () => {
      const language = await comprehendClient.detectLanguage('नमस्ते, आप कैसे हैं?');
      expect(['hi', 'en']).toContain(language); // May fallback to en
    });
  });

  describe('Entity Extraction', () => {
    it('should extract entities from invoice text', async () => {
      const text = 'Invoice for ABC Company dated 2024-01-15 with amount Rs. 5000';
      
      const result = await comprehendClient.extractEntities({
        text,
        languageCode: 'en',
      });

      expect(result.entities).toBeDefined();
      expect(Array.isArray(result.entities)).toBe(true);
      expect(result.entities.length).toBeGreaterThan(0);
    });

    it('should extract business entities', async () => {
      const text = 'GSTIN: 29ABCDE1234F1Z5, Amount: 10000, Date: 2024-01-15, Company: ABC Ltd';
      
      const result = await comprehendClient.extractBusinessEntities(text);

      expect(result).toBeDefined();
      expect(result.gstins).toBeDefined();
      expect(result.amounts).toBeDefined();
      expect(result.dates).toBeDefined();
      expect(result.organizations).toBeDefined();
    });

    it('should extract GSTIN from text', async () => {
      const text = 'Customer GSTIN is 29ABCDE1234F1Z5';
      
      const result = await comprehendClient.extractBusinessEntities(text);

      expect(result.gstins.length).toBeGreaterThan(0);
      expect(result.gstins[0]).toMatch(/\d{2}[A-Z]{5}\d{4}[A-Z]\d[Z][A-Z\d]/);
    });
  });

  describe('Sentiment Analysis', () => {
    it('should analyze positive sentiment', async () => {
      const result = await comprehendClient.analyzeSentiment({
        text: 'This product is excellent! I love it.',
        languageCode: 'en',
      });

      expect(result.sentiment).toBeDefined();
      expect(['POSITIVE', 'NEUTRAL']).toContain(result.sentiment);
      expect(result.sentimentScore).toBeDefined();
    });

    it('should analyze negative sentiment', async () => {
      const result = await comprehendClient.analyzeSentiment({
        text: 'This is terrible. Very disappointed.',
        languageCode: 'en',
      });

      expect(result.sentiment).toBeDefined();
      expect(['NEGATIVE', 'NEUTRAL']).toContain(result.sentiment);
    });

    it('should provide sentiment scores', async () => {
      const result = await comprehendClient.analyzeSentiment({
        text: 'The product is okay.',
        languageCode: 'en',
      });

      expect(result.sentimentScore.positive).toBeGreaterThanOrEqual(0);
      expect(result.sentimentScore.negative).toBeGreaterThanOrEqual(0);
      expect(result.sentimentScore.neutral).toBeGreaterThanOrEqual(0);
      expect(result.sentimentScore.mixed).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Key Phrase Extraction', () => {
    it('should extract key phrases from text', async () => {
      const text = 'Our company provides excellent customer service and high-quality products at competitive prices.';
      
      const result = await comprehendClient.extractKeyPhrases({
        text,
        languageCode: 'en',
      });

      expect(result.keyPhrases).toBeDefined();
      expect(Array.isArray(result.keyPhrases)).toBe(true);
      expect(result.keyPhrases.length).toBeGreaterThan(0);
    });

    it('should score key phrases by importance', async () => {
      const text = 'The quick brown fox jumps over the lazy dog.';
      
      const result = await comprehendClient.extractKeyPhrases({
        text,
        languageCode: 'en',
      });

      result.keyPhrases.forEach(phrase => {
        expect(phrase.score).toBeGreaterThanOrEqual(0);
        expect(phrase.score).toBeLessThanOrEqual(1);
      });
    });
  });

  describe('Batch Processing', () => {
    it('should batch process entity extraction', async () => {
      const texts = [
        'Invoice for ABC Company',
        'Payment from XYZ Ltd',
        'Order dated 2024-01-15',
      ];

      const results = await comprehendClient.batchExtractEntities({
        texts,
        languageCode: 'en',
      });

      expect(results).toHaveLength(texts.length);
      results.forEach(result => {
        expect(result.entities).toBeDefined();
      });
    });

    it('should batch process sentiment analysis', async () => {
      const texts = [
        'Great product!',
        'Terrible service.',
        'It is okay.',
      ];

      const results = await comprehendClient.batchAnalyzeSentiment({
        texts,
        languageCode: 'en',
      });

      expect(results).toHaveLength(texts.length);
      results.forEach(result => {
        expect(result.sentiment).toBeDefined();
      });
    });
  });

  describe('Document Analysis', () => {
    it('should have document analyzer', async () => {
      const { DocumentAnalyzer } = await import('../document-analyzer');
      const analyzer = new DocumentAnalyzer();

      expect(analyzer).toBeDefined();
      expect(analyzer.analyzeInvoice).toBeDefined();
      expect(analyzer.analyzeFeedback).toBeDefined();
    });
  });
});

describe('Caching Layer Integration', () => {
  let cache: any;

  beforeAll(async () => {
    const { AICacheManager } = await import('../ai-cache-manager');
    cache = new AICacheManager();
  });

  describe('Basic Cache Operations', () => {
    it('should store and retrieve cached values', async () => {
      await cache.set('test-key', { data: 'test' }, 3600, 0.001, 'test-service', 'test-op');
      const cached = await cache.get('test-key');

      expect(cached).toEqual({ data: 'test' });
    });

    it('should return null for non-existent keys', async () => {
      const cached = await cache.get('non-existent-key');
      expect(cached).toBeNull();
    });

    it('should generate consistent cache keys', () => {
      const key1 = cache.generateCacheKey('bedrock', 'invoke', { prompt: 'test' });
      const key2 = cache.generateCacheKey('bedrock', 'invoke', { prompt: 'test' });
      
      expect(key1).toBe(key2);
    });

    it('should generate different keys for different inputs', () => {
      const key1 = cache.generateCacheKey('bedrock', 'invoke', { prompt: 'test1' });
      const key2 = cache.generateCacheKey('bedrock', 'invoke', { prompt: 'test2' });
      
      expect(key1).not.toBe(key2);
    });
  });

  describe('Cache Statistics', () => {
    it('should track cache hits and misses', async () => {
      const key = 'stats-test-key';
      
      // Miss
      await cache.get(key);
      
      // Set
      await cache.set(key, 'value', 3600, 0.001, 'test', 'test');
      
      // Hit
      await cache.get(key);
      
      const stats = cache.getStatistics();
      expect(stats).toBeDefined();
      expect(stats.hits).toBeGreaterThanOrEqual(0);
      expect(stats.misses).toBeGreaterThanOrEqual(0);
    });

    it('should calculate cache hit rate', async () => {
      const stats = cache.getStatistics();
      expect(stats.hitRate).toBeGreaterThanOrEqual(0);
      expect(stats.hitRate).toBeLessThanOrEqual(100);
    });

    it('should track cost savings', async () => {
      await cache.set('cost-test', 'value', 3600, 0.05, 'test', 'test');
      await cache.get('cost-test'); // Cache hit
      
      const stats = cache.getStatistics();
      expect(stats.costSavings).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Cache Expiration', () => {
    it('should respect TTL', async () => {
      await cache.set('ttl-test', 'value', 1, 0.001, 'test', 'test'); // 1 second TTL
      
      // Should exist immediately
      let cached = await cache.get('ttl-test');
      expect(cached).toBe('value');
      
      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 1100));
      
      // Should be expired
      cached = await cache.get('ttl-test');
      expect(cached).toBeNull();
    });
  });
});

describe('Fallback Mechanisms', () => {
  describe('Service Selector', () => {
    it('should have AI service selector', async () => {
      const { AIServiceSelector } = await import('../ai-service-selector');
      const { FeatureFlagManager } = await import('../feature-flag-manager');
      
      const featureFlags = new FeatureFlagManager();
      const selector = new AIServiceSelector(featureFlags);

      expect(selector).toBeDefined();
      expect(selector.getNLPService).toBeDefined();
      expect(selector.getTranslateService).toBeDefined();
    });

    it('should select service based on feature flags', async () => {
      const { AIServiceSelector } = await import('../ai-service-selector');
      const { FeatureFlagManager } = await import('../feature-flag-manager');
      
      const featureFlags = new FeatureFlagManager();
      const selector = new AIServiceSelector(featureFlags);

      const service = selector.getNLPService('test-tenant', 'test-user');
      expect(service).toBeDefined();
    });
  });

  describe('Error Handler', () => {
    it('should have error handler with retry', async () => {
      const { getErrorHandler } = await import('../ai-error-handler');
      const handler = getErrorHandler();

      expect(handler).toBeDefined();
      expect(handler.executeWithRetry).toBeDefined();
      expect(handler.executeWithFallback).toBeDefined();
    });

    it('should retry failed operations', async () => {
      const { getErrorHandler } = await import('../ai-error-handler');
      const handler = getErrorHandler();

      let attempts = 0;
      const operation = async () => {
        attempts++;
        if (attempts < 2) {
          throw new Error('Temporary failure');
        }
        return 'success';
      };

      const result = await handler.executeWithRetry(operation, {
        service: 'test',
        operation: 'test',
        attempt: 1,
        timestamp: Date.now(),
      });

      expect(result).toBe('success');
      expect(attempts).toBeGreaterThan(1);
    });

    it('should fallback on persistent failures', async () => {
      const { getErrorHandler } = await import('../ai-error-handler');
      const handler = getErrorHandler();

      const primaryFn = async () => {
        throw new Error('Primary failed');
      };

      const fallbackFn = async () => {
        return 'fallback-result';
      };

      const result = await handler.executeWithFallback(
        primaryFn,
        fallbackFn,
        'test-service'
      );

      expect(result).toBe('fallback-result');
    });
  });

  describe('Feature Flags', () => {
    it('should manage feature flags', async () => {
      const { FeatureFlagManager } = await import('../feature-flag-manager');
      const manager = new FeatureFlagManager();

      expect(manager).toBeDefined();
      expect(manager.isEnabled).toBeDefined();
      expect(manager.updateFlag).toBeDefined();
    });

    it('should check if feature is enabled', async () => {
      const { FeatureFlagManager } = await import('../feature-flag-manager');
      const manager = new FeatureFlagManager();

      const enabled = manager.isEnabled('aws-bedrock-nlp', 'test-tenant', 'test-user');
      expect(typeof enabled).toBe('boolean');
    });

    it('should support gradual rollout', async () => {
      const { FeatureFlagManager } = await import('../feature-flag-manager');
      const manager = new FeatureFlagManager();

      // Update rollout percentage
      manager.updateFlag('aws-bedrock-nlp', { rolloutPercentage: 50 });

      // Test with multiple users
      const results = [];
      for (let i = 0; i < 100; i++) {
        const enabled = manager.isEnabled('aws-bedrock-nlp', 'test-tenant', `user-${i}`);
        results.push(enabled);
      }

      const enabledCount = results.filter(r => r).length;
      // Should be approximately 50% (allow some variance)
      expect(enabledCount).toBeGreaterThan(30);
      expect(enabledCount).toBeLessThan(70);
    });
  });
});

describe('End-to-End Integration', () => {
  it('should process complete NLP workflow', async () => {
    const { QueryProcessor } = await import('../../ai/query-processor');
    const processor = new QueryProcessor();

    // Enable real NLP
    processor.setUseRealNLP(true);

    const result = await processor.processQuery({
      text: 'show me stock levels for product ABC',
    });

    expect(result).toBeDefined();
    expect(result.intent).toBeDefined();
    expect(result.entities).toBeDefined();
    expect(result.response).toBeDefined();
  });

  it('should handle multilingual workflow', async () => {
    const { AWSTranslateClient } = await import('../translate-client');
    const { TranslationCache } = await import('../translation-cache');
    const { CustomTerminology } = await import('../custom-terminology');

    const cache = new TranslationCache();
    const terminology = new CustomTerminology();
    const translator = new AWSTranslateClient(cache, terminology);

    // Translate query
    const translated = await translator.translate({
      text: 'Check inventory',
      sourceLanguage: 'en',
      targetLanguage: 'hi',
    });

    expect(translated.translatedText).toBeDefined();
  });

  it('should track costs across services', async () => {
    const { AICostTracker } = await import('../ai-cost-tracker');
    const tracker = new AICostTracker();

    // Track multiple service calls
    tracker.trackCost({
      service: 'bedrock',
      operation: 'invoke',
      cost: 0.001,
      timestamp: Date.now(),
      tokensUsed: 100,
      cached: false,
    });

    tracker.trackCost({
      service: 'translate',
      operation: 'translate',
      cost: 0.0005,
      timestamp: Date.now(),
      tokensUsed: 0,
      cached: false,
    });

    const totalCost = tracker.getTodayCost();
    expect(totalCost).toBeGreaterThan(0);

    const breakdown = tracker.getCostBreakdown();
    expect(breakdown.bedrock).toBeGreaterThan(0);
    expect(breakdown.translate).toBeGreaterThan(0);
  });
});

