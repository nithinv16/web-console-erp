// @ts-nocheck
/**
 * Feature Flag Manager for AWS AI Services
 * 
 * Manages feature flags for gradual rollout of AWS AI services.
 * Supports per-tenant enablement, rollout percentages, and quick rollback.
 */

export interface FeatureFlag {
  name: string;
  enabled: boolean;
  rolloutPercentage: number;
  tenantWhitelist: string[];
  tenantBlacklist: string[];
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface FeatureFlagConfig {
  name: string;
  enabled?: boolean;
  rolloutPercentage?: number;
  tenantWhitelist?: string[];
  tenantBlacklist?: string[];
  description?: string;
}

export class FeatureFlagManager {
  private flags: Map<string, FeatureFlag>;
  private metricsCollector: Map<string, FeatureFlagMetrics>;

  constructor() {
    this.flags = new Map();
    this.metricsCollector = new Map();
    this.initializeDefaultFlags();
  }

  /**
   * Initialize default feature flags for AWS AI services
   */
  private initializeDefaultFlags(): void {
    const defaultFlags: FeatureFlagConfig[] = [
      {
        name: 'aws-bedrock-nlp',
        enabled: true,
        rolloutPercentage: 10,
        description: 'AWS Bedrock NLP for natural language processing',
      },
      {
        name: 'aws-translate',
        enabled: true,
        rolloutPercentage: 25,
        description: 'AWS Translate for multilingual support',
      },
      {
        name: 'aws-transcribe',
        enabled: true,
        rolloutPercentage: 10,
        description: 'AWS Transcribe for speech-to-text',
      },
      {
        name: 'aws-polly',
        enabled: true,
        rolloutPercentage: 10,
        description: 'AWS Polly for text-to-speech',
      },
      {
        name: 'aws-comprehend',
        enabled: true,
        rolloutPercentage: 15,
        description: 'AWS Comprehend for document analysis',
      },
      {
        name: 'aws-sagemaker-credit',
        enabled: false,
        rolloutPercentage: 0,
        description: 'AWS SageMaker for credit scoring',
      },
      {
        name: 'aws-forecast',
        enabled: false,
        rolloutPercentage: 0,
        description: 'AWS Forecast for demand prediction',
      },
      {
        name: 'aws-personalize',
        enabled: false,
        rolloutPercentage: 0,
        description: 'AWS Personalize for product recommendations',
      },
      {
        name: 'aws-fraud-detector',
        enabled: false,
        rolloutPercentage: 0,
        description: 'AWS Fraud Detector for transaction security',
      },
    ];

    defaultFlags.forEach(config => this.createFlag(config));
  }

  /**
   * Create a new feature flag
   */
  createFlag(config: FeatureFlagConfig): FeatureFlag {
    const flag: FeatureFlag = {
      name: config.name,
      enabled: config.enabled ?? false,
      rolloutPercentage: config.rolloutPercentage ?? 0,
      tenantWhitelist: config.tenantWhitelist ?? [],
      tenantBlacklist: config.tenantBlacklist ?? [],
      description: config.description ?? '',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.flags.set(config.name, flag);
    this.metricsCollector.set(config.name, {
      flagName: config.name,
      totalChecks: 0,
      enabledCount: 0,
      disabledCount: 0,
      whitelistHits: 0,
      blacklistHits: 0,
      rolloutHits: 0,
    });

    return flag;
  }

  /**
   * Check if a feature is enabled for a specific tenant and user
   */
  isEnabled(flagName: string, tenantId: string, userId: string): boolean {
    const flag = this.flags.get(flagName);
    if (!flag) {
      console.warn(`Feature flag "${flagName}" not found`);
      return false;
    }

    // Track metrics
    const metrics = this.metricsCollector.get(flagName)!;
    metrics.totalChecks++;

    // Check if globally disabled
    if (!flag.enabled) {
      metrics.disabledCount++;
      return false;
    }

    // Check blacklist first (highest priority)
    if (flag.tenantBlacklist.includes(tenantId)) {
      metrics.blacklistHits++;
      metrics.disabledCount++;
      return false;
    }

    // Check whitelist (second priority)
    if (flag.tenantWhitelist.includes(tenantId)) {
      metrics.whitelistHits++;
      metrics.enabledCount++;
      return true;
    }

    // Check rollout percentage (lowest priority)
    const hash = this.hashString(`${tenantId}-${userId}-${flagName}`);
    const percentage = hash % 100;
    const enabled = percentage < flag.rolloutPercentage;

    if (enabled) {
      metrics.rolloutHits++;
      metrics.enabledCount++;
    } else {
      metrics.disabledCount++;
    }

    return enabled;
  }

  /**
   * Update an existing feature flag
   */
  updateFlag(flagName: string, updates: Partial<FeatureFlagConfig>): FeatureFlag | null {
    const flag = this.flags.get(flagName);
    if (!flag) {
      console.warn(`Feature flag "${flagName}" not found`);
      return null;
    }

    const updatedFlag: FeatureFlag = {
      ...flag,
      ...updates,
      updatedAt: new Date(),
    };

    this.flags.set(flagName, updatedFlag);
    return updatedFlag;
  }

  /**
   * Enable a feature flag globally
   */
  enableFlag(flagName: string): boolean {
    return this.updateFlag(flagName, { enabled: true }) !== null;
  }

  /**
   * Disable a feature flag globally (quick rollback)
   */
  disableFlag(flagName: string): boolean {
    return this.updateFlag(flagName, { enabled: false }) !== null;
  }

  /**
   * Set rollout percentage for gradual rollout
   */
  setRolloutPercentage(flagName: string, percentage: number): boolean {
    if (percentage < 0 || percentage > 100) {
      console.error('Rollout percentage must be between 0 and 100');
      return false;
    }
    return this.updateFlag(flagName, { rolloutPercentage: percentage }) !== null;
  }

  /**
   * Add tenant to whitelist for beta testing
   */
  addToWhitelist(flagName: string, tenantId: string): boolean {
    const flag = this.flags.get(flagName);
    if (!flag) return false;

    if (!flag.tenantWhitelist.includes(tenantId)) {
      flag.tenantWhitelist.push(tenantId);
      flag.updatedAt = new Date();
      this.flags.set(flagName, flag);
    }
    return true;
  }

  /**
   * Remove tenant from whitelist
   */
  removeFromWhitelist(flagName: string, tenantId: string): boolean {
    const flag = this.flags.get(flagName);
    if (!flag) return false;

    flag.tenantWhitelist = flag.tenantWhitelist.filter(id => id !== tenantId);
    flag.updatedAt = new Date();
    this.flags.set(flagName, flag);
    return true;
  }

  /**
   * Add tenant to blacklist (emergency disable)
   */
  addToBlacklist(flagName: string, tenantId: string): boolean {
    const flag = this.flags.get(flagName);
    if (!flag) return false;

    if (!flag.tenantBlacklist.includes(tenantId)) {
      flag.tenantBlacklist.push(tenantId);
      flag.updatedAt = new Date();
      this.flags.set(flagName, flag);
    }
    return true;
  }

  /**
   * Remove tenant from blacklist
   */
  removeFromBlacklist(flagName: string, tenantId: string): boolean {
    const flag = this.flags.get(flagName);
    if (!flag) return false;

    flag.tenantBlacklist = flag.tenantBlacklist.filter(id => id !== tenantId);
    flag.updatedAt = new Date();
    this.flags.set(flagName, flag);
    return true;
  }

  /**
   * Get a specific feature flag
   */
  getFlag(flagName: string): FeatureFlag | null {
    return this.flags.get(flagName) || null;
  }

  /**
   * Get all feature flags
   */
  getAllFlags(): FeatureFlag[] {
    return Array.from(this.flags.values());
  }

  /**
   * Get metrics for a specific feature flag
   */
  getMetrics(flagName: string): FeatureFlagMetrics | null {
    return this.metricsCollector.get(flagName) || null;
  }

  /**
   * Get metrics for all feature flags
   */
  getAllMetrics(): FeatureFlagMetrics[] {
    return Array.from(this.metricsCollector.values());
  }

  /**
   * Reset metrics for a feature flag
   */
  resetMetrics(flagName: string): void {
    const metrics = this.metricsCollector.get(flagName);
    if (metrics) {
      metrics.totalChecks = 0;
      metrics.enabledCount = 0;
      metrics.disabledCount = 0;
      metrics.whitelistHits = 0;
      metrics.blacklistHits = 0;
      metrics.rolloutHits = 0;
    }
  }

  /**
   * Quick rollback - disable all AWS AI features
   */
  emergencyRollback(): void {
    console.warn('EMERGENCY ROLLBACK: Disabling all AWS AI features');
    this.flags.forEach((flag, name) => {
      if (name.startsWith('aws-')) {
        this.disableFlag(name);
      }
    });
  }

  /**
   * Hash function for consistent user bucketing
   */
  private hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash);
  }

  /**
   * Export flags configuration for backup
   */
  exportConfig(): Record<string, FeatureFlag> {
    const config: Record<string, FeatureFlag> = {};
    this.flags.forEach((flag, name) => {
      config[name] = { ...flag };
    });
    return config;
  }

  /**
   * Import flags configuration from backup
   */
  importConfig(config: Record<string, FeatureFlag>): void {
    Object.entries(config).forEach(([name, flag]) => {
      this.flags.set(name, flag);
    });
  }
}

export interface FeatureFlagMetrics {
  flagName: string;
  totalChecks: number;
  enabledCount: number;
  disabledCount: number;
  whitelistHits: number;
  blacklistHits: number;
  rolloutHits: number;
}

// Singleton instance
let featureFlagManagerInstance: FeatureFlagManager | null = null;

export function getFeatureFlagManager(): FeatureFlagManager {
  if (!featureFlagManagerInstance) {
    featureFlagManagerInstance = new FeatureFlagManager();
  }
  return featureFlagManagerInstance;
}
