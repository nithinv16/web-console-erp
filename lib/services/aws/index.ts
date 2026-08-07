// @ts-nocheck
/**
 * AWS AI Services - Base Infrastructure
 * 
 * This module exports the base infrastructure components for AWS AI services:
 * - Base AI Service class with common functionality
 * - Cache Manager for multi-tier caching
 * - Cost Tracker for budget monitoring
 * - Error Handler with retry logic and circuit breaker
 */

// Base service
export {
  BaseAWSAIService,
  withMonitoring,
  isDevelopment,
  isProduction,
  type AIServiceConfig,
  type AIServiceMetrics,
  type RetryConfig,
} from './base-aws-ai-service';

// Cache manager
export {
  AICacheManager,
  getCacheManager,
  resetCacheManager,
  type CacheConfig,
  type CacheEntry,
  type CacheStats,
} from './ai-cache-manager';

// Cost tracker
export {
  AICostTracker,
  getCostTracker,
  resetCostTracker,
  trackOperationCost,
  type CostEntry,
  type CostSummary,
  type BudgetAlert,
  type ServicePricing,
} from './ai-cost-tracker';

// Error handler
export {
  AIErrorHandler,
  getErrorHandler,
  resetErrorHandler,
  executeWithErrorHandling,
  type RetryConfig as ErrorRetryConfig,
  type FallbackConfig,
  type CircuitBreakerConfig,
  type ErrorContext,
  type AIError,
} from './ai-error-handler';

// AWS Comprehend
export {
  ComprehendClientService,
  type ComprehendConfig,
  type EntityExtractionRequest,
  type EntityExtractionResponse,
  type ExtractedEntity,
  type SentimentAnalysisRequest,
  type SentimentAnalysisResponse,
  type KeyPhraseExtractionRequest,
  type KeyPhraseExtractionResponse,
  type ExtractedKeyPhrase,
  type BatchEntityRequest,
  type BatchSentimentRequest,
  type BatchKeyPhraseRequest,
} from './comprehend-client';

// Document Analyzer
export {
  DocumentAnalyzerService,
  type DocumentAnalysisRequest,
  type DocumentAnalysisResult,
  type BusinessDataExtraction,
  type InvoiceAnalysisResult,
  type FeedbackAnalysisResult,
  type BatchDocumentRequest,
  type BatchDocumentResult,
} from './document-analyzer';
