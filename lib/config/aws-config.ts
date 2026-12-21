/**
 * AWS Configuration for Real AI Integration
 * 
 * This module provides centralized configuration for all AWS services
 * used in the ERP system's AI features.
 */

export interface AWSConfig {
  // Core AWS credentials
  accessKeyId: string;
  secretAccessKey: string;
  region: string;

  // AWS Bedrock configuration
  bedrock: {
    apiKey: string;
    modelId: string;
    endpoint: string;
    enabled: boolean;
  };

  // AWS S3 configuration
  s3: {
    bucket: string;
    region: string;
  };

  // AWS DynamoDB configuration
  dynamodb: {
    tableName: string;
    region: string;
  };

  // Redis configuration for caching
  redis: {
    url: string;
    token?: string;
  };

  // Cost control settings
  costControl: {
    monthlyBudget: number;
    dailyBudget: number;
    warningThreshold: number;
    criticalThreshold: number;
  };

  // Service enablement flags
  services: {
    bedrock: boolean;
    translate: boolean;
    transcribe: boolean;
    polly: boolean;
    comprehend: boolean;
    forecast: boolean;
    sagemaker: boolean;
  };

  // Rollout configuration
  rollout: {
    percentage: number;
  };
}

/** True while `next build` runs (Next.js sets NEXT_PHASE for the build and its page-data workers). */
export function isNextBuildPhase(): boolean {
  return process.env.NEXT_PHASE === 'phase-production-build';
}

/**
 * Load AWS configuration from environment variables
 */
export function loadAWSConfig(): AWSConfig {
  // Validate required environment variables
  const requiredVars = [
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'AWS_REGION',
  ];

  const missing = requiredVars.filter((varName) => !process.env[varName]);
  // `next build` imports every route to collect page data, and some AI admin routes
  // build their AWS clients at module load. Build machines (AWS Amplify reserves the
  // AWS_ prefix) have no AWS keys, so throwing here failed the whole deploy. During the
  // build only, return a config with every AWS service disabled; at runtime a missing
  // key still throws, so a misconfigured AI route fails loudly rather than silently.
  if (missing.length > 0 && !isNextBuildPhase()) {
    throw new Error(`Missing required environment variable: ${missing[0]}`);
  }
  const disabled = missing.length > 0;

  return {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    region: process.env.AWS_REGION || 'ap-south-1',

    bedrock: {
      apiKey: process.env.AWS_BEDROCK_API_KEY || '',
      modelId: process.env.AWS_BEDROCK_MODEL_ID || 'anthropic.claude-v2',
      endpoint: process.env.AWS_BEDROCK_ENDPOINT || `https://bedrock-runtime.${process.env.AWS_REGION}.amazonaws.com`,
      enabled: !disabled && process.env.ENABLE_AWS_BEDROCK === 'true',
    },

    s3: {
      bucket: process.env.AWS_S3_BUCKET || 'dukaaon-erp-ai-data',
      region: process.env.AWS_S3_REGION || process.env.AWS_REGION || 'ap-south-1',
    },

    dynamodb: {
      tableName: process.env.AWS_DYNAMODB_TABLE_NAME || 'erp-ai-cache',
      region: process.env.AWS_DYNAMODB_REGION || process.env.AWS_REGION || 'ap-south-1',
    },

    redis: {
      url: process.env.REDIS_URL || 'redis://localhost:6379',
      token: process.env.REDIS_TOKEN,
    },

    costControl: {
      monthlyBudget: parseFloat(process.env.AI_MONTHLY_BUDGET || '300'),
      dailyBudget: parseFloat(process.env.AI_DAILY_BUDGET || '10'),
      warningThreshold: parseFloat(process.env.AI_BUDGET_WARNING_THRESHOLD || '80'),
      criticalThreshold: parseFloat(process.env.AI_BUDGET_CRITICAL_THRESHOLD || '95'),
    },

    services: {
      bedrock: !disabled && process.env.ENABLE_AWS_BEDROCK === 'true',
      translate: !disabled && process.env.ENABLE_AWS_TRANSLATE === 'true',
      transcribe: !disabled && process.env.ENABLE_AWS_TRANSCRIBE === 'true',
      polly: !disabled && process.env.ENABLE_AWS_POLLY === 'true',
      comprehend: !disabled && process.env.ENABLE_AWS_COMPREHEND === 'true',
      forecast: !disabled && process.env.ENABLE_AWS_FORECAST === 'true',
      sagemaker: !disabled && process.env.ENABLE_AWS_SAGEMAKER === 'true',
    },

    rollout: {
      percentage: parseInt(process.env.AI_ROLLOUT_PERCENTAGE || '10', 10),
    },
  };
}

/**
 * Get AWS credentials for SDK clients
 */
export function getAWSCredentials() {
  const config = loadAWSConfig();
  return {
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
  };
}

/**
 * Get AWS region
 */
export function getAWSRegion(): string {
  return process.env.AWS_REGION || 'ap-south-1';
}

/**
 * Check if a specific AWS service is enabled
 * Returns false if AWS config is not available (graceful fallback)
 */
export function isServiceEnabled(service: keyof AWSConfig['services']): boolean {
  try {
    const config = loadAWSConfig();
    return config.services[service];
  } catch (error) {
    // If AWS config is not available (missing credentials), return false
    // This allows the app to continue without AWS services
    console.debug(`AWS service ${service} not available:`, error);
    return false;
  }
}

/**
 * Get cost control settings
 */
export function getCostControlSettings() {
  const config = loadAWSConfig();
  return config.costControl;
}

/**
 * Singleton instance of AWS configuration
 */
let cachedConfig: AWSConfig | null = null;

export function getAWSConfig(): AWSConfig {
  if (!cachedConfig) {
    cachedConfig = loadAWSConfig();
  }
  return cachedConfig;
}

/**
 * Reset cached configuration (useful for testing)
 */
export function resetAWSConfig(): void {
  cachedConfig = null;
}
