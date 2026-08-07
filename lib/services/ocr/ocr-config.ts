// @ts-nocheck
/**
 * OCR Configuration
 * 
 * Central configuration for OCR providers and settings.
 * Supports Google Cloud Document AI, Azure Form Recognizer, and AWS Textract.
 * 
 * Requirements: 22.1
 */

export interface OCRProviderConfig {
  provider: 'google' | 'azure' | 'aws' | 'tesseract';
  enabled: boolean;
  priority: number; // Lower number = higher priority
  confidenceThreshold: number;
  maxRetries: number;
  timeout: number; // milliseconds
}

export interface GoogleCloudConfig extends OCRProviderConfig {
  provider: 'google';
  projectId: string;
  location: string;
  processorId: string;
  credentials?: {
    clientEmail: string;
    privateKey: string;
  };
}

export interface AzureConfig extends OCRProviderConfig {
  provider: 'azure';
  endpoint: string;
  apiKey: string;
  modelId?: string;
}

export interface AWSConfig extends OCRProviderConfig {
  provider: 'aws';
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  featureTypes?: string[];
}

export interface TesseractConfig extends OCRProviderConfig {
  provider: 'tesseract';
  languages: string[];
  oem?: number; // OCR Engine Mode
  psm?: number; // Page Segmentation Mode
}

export type OCRConfig = GoogleCloudConfig | AzureConfig | AWSConfig | TesseractConfig;

export interface OCRServiceConfig {
  providers: OCRConfig[];
  fallbackEnabled: boolean;
  enhanceImages: boolean;
  cacheResults: boolean;
  cacheTTL: number; // seconds
  batchProcessing: {
    enabled: boolean;
    maxBatchSize: number;
    concurrency: number;
  };
  validation: {
    validateGSTIN: boolean;
    gstinApiEndpoint?: string;
  };
  regionalLanguages: {
    enabled: boolean;
    autoDetect: boolean;
    translateToEnglish: boolean;
    preserveOriginal: boolean;
    supportedLanguages: string[];
  };
}

/**
 * Load OCR configuration from environment variables
 */
export function loadOCRConfig(): OCRServiceConfig {
  const providers: OCRConfig[] = [];

  // Google Cloud Document AI
  if (process.env.GOOGLE_CLOUD_OCR_ENABLED === 'true') {
    providers.push({
      provider: 'google',
      enabled: true,
      priority: parseInt(process.env.GOOGLE_CLOUD_OCR_PRIORITY || '1'),
      confidenceThreshold: parseFloat(process.env.OCR_CONFIDENCE_THRESHOLD || '0.85'),
      maxRetries: parseInt(process.env.OCR_MAX_RETRIES || '3'),
      timeout: parseInt(process.env.OCR_TIMEOUT || '30000'),
      projectId: process.env.GOOGLE_CLOUD_PROJECT_ID || '',
      location: process.env.GOOGLE_CLOUD_LOCATION || 'us',
      processorId: process.env.GOOGLE_CLOUD_PROCESSOR_ID || '',
      credentials: process.env.GOOGLE_CLOUD_CREDENTIALS
        ? JSON.parse(process.env.GOOGLE_CLOUD_CREDENTIALS)
        : undefined,
    });
  }

  // Azure Form Recognizer
  if (process.env.AZURE_OCR_ENABLED === 'true') {
    providers.push({
      provider: 'azure',
      enabled: true,
      priority: parseInt(process.env.AZURE_OCR_PRIORITY || '2'),
      confidenceThreshold: parseFloat(process.env.OCR_CONFIDENCE_THRESHOLD || '0.85'),
      maxRetries: parseInt(process.env.OCR_MAX_RETRIES || '3'),
      timeout: parseInt(process.env.OCR_TIMEOUT || '30000'),
      endpoint: process.env.AZURE_FORM_RECOGNIZER_ENDPOINT || '',
      apiKey: process.env.AZURE_FORM_RECOGNIZER_KEY || '',
      modelId: process.env.AZURE_FORM_RECOGNIZER_MODEL_ID,
    });
  }

  // AWS Textract
  if (process.env.AWS_OCR_ENABLED === 'true') {
    providers.push({
      provider: 'aws',
      enabled: true,
      priority: parseInt(process.env.AWS_OCR_PRIORITY || '3'),
      confidenceThreshold: parseFloat(process.env.OCR_CONFIDENCE_THRESHOLD || '0.85'),
      maxRetries: parseInt(process.env.OCR_MAX_RETRIES || '3'),
      timeout: parseInt(process.env.OCR_TIMEOUT || '30000'),
      region: process.env.AWS_REGION || 'ap-south-1',
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
      featureTypes: process.env.AWS_TEXTRACT_FEATURES?.split(',') || ['TABLES', 'FORMS'],
    });
  }

  // Tesseract (fallback)
  providers.push({
    provider: 'tesseract',
    enabled: true,
    priority: parseInt(process.env.TESSERACT_OCR_PRIORITY || '99'),
    confidenceThreshold: parseFloat(process.env.OCR_CONFIDENCE_THRESHOLD || '0.85'),
    maxRetries: parseInt(process.env.OCR_MAX_RETRIES || '3'),
    timeout: parseInt(process.env.OCR_TIMEOUT || '60000'),
    languages: process.env.TESSERACT_LANGUAGES?.split(',') || [
      'eng', 'hin', 'ben', 'tel', 'tam', 'mar', 'guj', 'kan', 'mal', 'pan', 'ori', 'asm', 'urd'
    ],
    oem: parseInt(process.env.TESSERACT_OEM || '3'),
    psm: parseInt(process.env.TESSERACT_PSM || '3'),
  });

  // Sort providers by priority
  providers.sort((a, b) => a.priority - b.priority);

  return {
    providers,
    fallbackEnabled: process.env.OCR_FALLBACK_ENABLED !== 'false',
    enhanceImages: process.env.OCR_ENHANCE_IMAGES !== 'false',
    cacheResults: process.env.OCR_CACHE_RESULTS !== 'false',
    cacheTTL: parseInt(process.env.OCR_CACHE_TTL || '3600'),
    batchProcessing: {
      enabled: process.env.OCR_BATCH_ENABLED === 'true',
      maxBatchSize: parseInt(process.env.OCR_BATCH_MAX_SIZE || '10'),
      concurrency: parseInt(process.env.OCR_BATCH_CONCURRENCY || '3'),
    },
    validation: {
      validateGSTIN: process.env.OCR_VALIDATE_GSTIN !== 'false',
      gstinApiEndpoint: process.env.GSTIN_VALIDATION_API,
    },
    regionalLanguages: {
      enabled: process.env.OCR_REGIONAL_LANGUAGES_ENABLED !== 'false',
      autoDetect: process.env.OCR_AUTO_DETECT_LANGUAGE !== 'false',
      translateToEnglish: process.env.OCR_TRANSLATE_TO_ENGLISH !== 'false',
      preserveOriginal: process.env.OCR_PRESERVE_ORIGINAL !== 'false',
      supportedLanguages: process.env.OCR_SUPPORTED_LANGUAGES?.split(',') || [
        'hi', 'bn', 'te', 'ta', 'mr', 'gu', 'kn', 'ml', 'pa', 'or', 'as', 'ur', 'en'
      ],
    },
  };
}

/**
 * Get active OCR provider
 */
export function getActiveProvider(config: OCRServiceConfig): OCRConfig | null {
  return config.providers.find(p => p.enabled) || null;
}

/**
 * Get fallback providers
 */
export function getFallbackProviders(config: OCRServiceConfig, currentProvider: string): OCRConfig[] {
  return config.providers.filter(p => p.enabled && p.provider !== currentProvider);
}

/**
 * Validate OCR configuration
 */
export function validateOCRConfig(config: OCRServiceConfig): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (config.providers.length === 0) {
    errors.push('No OCR providers configured');
  }

  const enabledProviders = config.providers.filter(p => p.enabled);
  if (enabledProviders.length === 0) {
    errors.push('No OCR providers enabled');
  }

  for (const provider of config.providers) {
    if (!provider.enabled) continue;

    switch (provider.provider) {
      case 'google':
        if (!provider.projectId) errors.push('Google Cloud: projectId is required');
        if (!provider.processorId) errors.push('Google Cloud: processorId is required');
        break;

      case 'azure':
        if (!provider.endpoint) errors.push('Azure: endpoint is required');
        if (!provider.apiKey) errors.push('Azure: apiKey is required');
        break;

      case 'aws':
        if (!provider.accessKeyId) errors.push('AWS: accessKeyId is required');
        if (!provider.secretAccessKey) errors.push('AWS: secretAccessKey is required');
        break;

      case 'tesseract':
        if (!provider.languages || provider.languages.length === 0) {
          errors.push('Tesseract: at least one language is required');
        }
        break;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// Export singleton config
export const ocrConfig = loadOCRConfig();
