// @ts-nocheck
/**
 * AI Service Selector
 * 
 * Dynamically selects between mock and real AWS AI implementations
 * based on feature flags and user context.
 */

import { FeatureFlagManager } from './feature-flag-manager';

export interface AIServiceContext {
  tenantId: string;
  userId: string;
  requestId?: string;
}

export interface AIServices {
  nlp: any;
  translate: any;
  voice: any;
  comprehend: any;
  creditScoring: any;
  forecast: any;
  personalize: any;
  fraudDetector: any;
}

export class AIServiceSelector {
  private featureFlags: FeatureFlagManager;
  private mockServices: AIServices;
  private realServices: AIServices;
  private metricsCollector: ServiceSelectionMetrics;

  constructor(
    featureFlags: FeatureFlagManager,
    mockServices: AIServices,
    realServices: AIServices
  ) {
    this.featureFlags = featureFlags;
    this.mockServices = mockServices;
    this.realServices = realServices;
    this.metricsCollector = {
      totalSelections: 0,
      mockSelections: 0,
      realSelections: 0,
      serviceBreakdown: {},
    };
  }

  /**
   * Get NLP service (Bedrock or mock)
   */
  getNLPService(context: AIServiceContext): any {
    const useMock = !this.featureFlags.isEnabled(
      'aws-bedrock-nlp',
      context.tenantId,
      context.userId
    );

    this.trackSelection('nlp', useMock);

    if (useMock) {
      console.log(`[NLP] Using mock service for tenant ${context.tenantId}`);
      return this.mockServices.nlp;
    }

    console.log(`[NLP] Using AWS Bedrock for tenant ${context.tenantId}`);
    return this.realServices.nlp;
  }

  /**
   * Get Translation service (AWS Translate or mock)
   */
  getTranslateService(context: AIServiceContext): any {
    const useMock = !this.featureFlags.isEnabled(
      'aws-translate',
      context.tenantId,
      context.userId
    );

    this.trackSelection('translate', useMock);

    if (useMock) {
      console.log(`[Translate] Using mock service for tenant ${context.tenantId}`);
      return this.mockServices.translate;
    }

    console.log(`[Translate] Using AWS Translate for tenant ${context.tenantId}`);
    return this.realServices.translate;
  }

  /**
   * Get Voice service (AWS Transcribe/Polly or mock)
   */
  getVoiceService(context: AIServiceContext): any {
    const useTranscribe = this.featureFlags.isEnabled(
      'aws-transcribe',
      context.tenantId,
      context.userId
    );
    const usePolly = this.featureFlags.isEnabled(
      'aws-polly',
      context.tenantId,
      context.userId
    );

    const useMock = !useTranscribe && !usePolly;

    this.trackSelection('voice', useMock);

    if (useMock) {
      console.log(`[Voice] Using mock service for tenant ${context.tenantId}`);
      return this.mockServices.voice;
    }

    console.log(`[Voice] Using AWS Transcribe/Polly for tenant ${context.tenantId}`);
    return this.realServices.voice;
  }

  /**
   * Get Document Analysis service (AWS Comprehend or mock)
   */
  getComprehendService(context: AIServiceContext): any {
    const useMock = !this.featureFlags.isEnabled(
      'aws-comprehend',
      context.tenantId,
      context.userId
    );

    this.trackSelection('comprehend', useMock);

    if (useMock) {
      console.log(`[Comprehend] Using mock service for tenant ${context.tenantId}`);
      return this.mockServices.comprehend;
    }

    console.log(`[Comprehend] Using AWS Comprehend for tenant ${context.tenantId}`);
    return this.realServices.comprehend;
  }

  /**
   * Get Credit Scoring service (SageMaker or mock)
   */
  getCreditScoringService(context: AIServiceContext): any {
    const useMock = !this.featureFlags.isEnabled(
      'aws-sagemaker-credit',
      context.tenantId,
      context.userId
    );

    this.trackSelection('creditScoring', useMock);

    if (useMock) {
      console.log(`[Credit] Using mock service for tenant ${context.tenantId}`);
      return this.mockServices.creditScoring;
    }

    console.log(`[Credit] Using AWS SageMaker for tenant ${context.tenantId}`);
    return this.realServices.creditScoring;
  }

  /**
   * Get Forecast service (AWS Forecast or mock)
   */
  getForecastService(context: AIServiceContext): any {
    const useMock = !this.featureFlags.isEnabled(
      'aws-forecast',
      context.tenantId,
      context.userId
    );

    this.trackSelection('forecast', useMock);

    if (useMock) {
      console.log(`[Forecast] Using mock service for tenant ${context.tenantId}`);
      return this.mockServices.forecast;
    }

    console.log(`[Forecast] Using AWS Forecast for tenant ${context.tenantId}`);
    return this.realServices.forecast;
  }

  /**
   * Get Personalization service (AWS Personalize or mock)
   */
  getPersonalizeService(context: AIServiceContext): any {
    const useMock = !this.featureFlags.isEnabled(
      'aws-personalize',
      context.tenantId,
      context.userId
    );

    this.trackSelection('personalize', useMock);

    if (useMock) {
      console.log(`[Personalize] Using mock service for tenant ${context.tenantId}`);
      return this.mockServices.personalize;
    }

    console.log(`[Personalize] Using AWS Personalize for tenant ${context.tenantId}`);
    return this.realServices.personalize;
  }

  /**
   * Get Fraud Detection service (AWS Fraud Detector or mock)
   */
  getFraudDetectorService(context: AIServiceContext): any {
    const useMock = !this.featureFlags.isEnabled(
      'aws-fraud-detector',
      context.tenantId,
      context.userId
    );

    this.trackSelection('fraudDetector', useMock);

    if (useMock) {
      console.log(`[Fraud] Using mock service for tenant ${context.tenantId}`);
      return this.mockServices.fraudDetector;
    }

    console.log(`[Fraud] Using AWS Fraud Detector for tenant ${context.tenantId}`);
    return this.realServices.fraudDetector;
  }

  /**
   * Get all services for a context (convenience method)
   */
  getAllServices(context: AIServiceContext): AIServices {
    return {
      nlp: this.getNLPService(context),
      translate: this.getTranslateService(context),
      voice: this.getVoiceService(context),
      comprehend: this.getComprehendService(context),
      creditScoring: this.getCreditScoringService(context),
      forecast: this.getForecastService(context),
      personalize: this.getPersonalizeService(context),
      fraudDetector: this.getFraudDetectorService(context),
    };
  }

  /**
   * Check if any AWS service is enabled for a context
   */
  hasAnyAWSServiceEnabled(context: AIServiceContext): boolean {
    const flags = [
      'aws-bedrock-nlp',
      'aws-translate',
      'aws-transcribe',
      'aws-polly',
      'aws-comprehend',
      'aws-sagemaker-credit',
      'aws-forecast',
      'aws-personalize',
      'aws-fraud-detector',
    ];

    return flags.some(flag =>
      this.featureFlags.isEnabled(flag, context.tenantId, context.userId)
    );
  }

  /**
   * Get list of enabled AWS services for a context
   */
  getEnabledServices(context: AIServiceContext): string[] {
    const services: { flag: string; name: string }[] = [
      { flag: 'aws-bedrock-nlp', name: 'NLP (Bedrock)' },
      { flag: 'aws-translate', name: 'Translation' },
      { flag: 'aws-transcribe', name: 'Speech-to-Text' },
      { flag: 'aws-polly', name: 'Text-to-Speech' },
      { flag: 'aws-comprehend', name: 'Document Analysis' },
      { flag: 'aws-sagemaker-credit', name: 'Credit Scoring' },
      { flag: 'aws-forecast', name: 'Demand Forecasting' },
      { flag: 'aws-personalize', name: 'Recommendations' },
      { flag: 'aws-fraud-detector', name: 'Fraud Detection' },
    ];

    return services
      .filter(service =>
        this.featureFlags.isEnabled(service.flag, context.tenantId, context.userId)
      )
      .map(service => service.name);
  }

  /**
   * Track service selection for metrics
   */
  private trackSelection(serviceName: string, useMock: boolean): void {
    this.metricsCollector.totalSelections++;

    if (useMock) {
      this.metricsCollector.mockSelections++;
    } else {
      this.metricsCollector.realSelections++;
    }

    if (!this.metricsCollector.serviceBreakdown[serviceName]) {
      this.metricsCollector.serviceBreakdown[serviceName] = {
        mock: 0,
        real: 0,
      };
    }

    if (useMock) {
      this.metricsCollector.serviceBreakdown[serviceName].mock++;
    } else {
      this.metricsCollector.serviceBreakdown[serviceName].real++;
    }
  }

  /**
   * Get selection metrics
   */
  getMetrics(): ServiceSelectionMetrics {
    return { ...this.metricsCollector };
  }

  /**
   * Reset metrics
   */
  resetMetrics(): void {
    this.metricsCollector = {
      totalSelections: 0,
      mockSelections: 0,
      realSelections: 0,
      serviceBreakdown: {},
    };
  }

  /**
   * Get mock/real ratio for monitoring
   */
  getMockRealRatio(): { mock: number; real: number } {
    const total = this.metricsCollector.totalSelections;
    if (total === 0) {
      return { mock: 0, real: 0 };
    }

    return {
      mock: (this.metricsCollector.mockSelections / total) * 100,
      real: (this.metricsCollector.realSelections / total) * 100,
    };
  }
}

export interface ServiceSelectionMetrics {
  totalSelections: number;
  mockSelections: number;
  realSelections: number;
  serviceBreakdown: Record<string, { mock: number; real: number }>;
}

// Factory function to create service selector with dependencies
export function createAIServiceSelector(
  featureFlags: FeatureFlagManager,
  mockServices: AIServices,
  realServices: AIServices
): AIServiceSelector {
  return new AIServiceSelector(featureFlags, mockServices, realServices);
}
