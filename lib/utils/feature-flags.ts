/**
 * Feature Flags for Gradual Rollout of AWS AI Services
 * 
 * This module provides feature flag functionality to enable gradual rollout
 * of AWS AI services to users, with support for A/B testing and quick rollback.
 */

import { getAWSConfig } from '../config/aws-config';

export interface FeatureFlagConfig {
  enabled: boolean;
  rolloutPercentage: number;
  enabledTenants?: string[];
  disabledTenants?: string[];
}

export type AIService = 
  | 'bedrock'
  | 'translate'
  | 'transcribe'
  | 'polly'
  | 'comprehend'
  | 'forecast'
  | 'sagemaker';

/**
 * Feature flag storage (in-memory for now, can be moved to database)
 */
const featureFlags: Map<AIService, FeatureFlagConfig> = new Map();

/**
 * Initialize feature flags from environment configuration
 */
export function initializeFeatureFlags(): void {
  const config = getAWSConfig();

  const services: AIService[] = [
    'bedrock',
    'translate',
    'transcribe',
    'polly',
    'comprehend',
    'forecast',
    'sagemaker',
  ];

  services.forEach(service => {
    featureFlags.set(service, {
      enabled: config.services[service],
      rolloutPercentage: config.rollout.percentage,
      enabledTenants: [],
      disabledTenants: [],
    });
  });
}

/**
 * Check if a feature is enabled for a specific user/tenant
 * 
 * @param service - The AI service to check
 * @param userId - The user ID (optional)
 * @param tenantId - The tenant ID (optional)
 * @returns true if the feature is enabled for this user/tenant
 */
export function isFeatureEnabled(
  service: AIService,
  userId?: string,
  tenantId?: string
): boolean {
  const flag = featureFlags.get(service);

  if (!flag) {
    // If flag not found, initialize from config
    initializeFeatureFlags();
    return isFeatureEnabled(service, userId, tenantId);
  }

  // If feature is globally disabled, return false
  if (!flag.enabled) {
    return false;
  }

  // Check tenant-specific overrides
  if (tenantId) {
    if (flag.disabledTenants?.includes(tenantId)) {
      return false;
    }
    if (flag.enabledTenants?.includes(tenantId)) {
      return true;
    }
  }

  // Check rollout percentage
  if (userId) {
    return isUserInRollout(userId, flag.rolloutPercentage);
  }

  // Default: enabled if rollout is 100%
  return flag.rolloutPercentage >= 100;
}

/**
 * Determine if a user is in the rollout percentage using consistent hashing
 * 
 * @param userId - The user ID
 * @param percentage - The rollout percentage (0-100)
 * @returns true if the user is in the rollout
 */
function isUserInRollout(userId: string, percentage: number): boolean {
  if (percentage >= 100) return true;
  if (percentage <= 0) return false;

  // Simple hash function for consistent user bucketing
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = ((hash << 5) - hash) + userId.charCodeAt(i);
    hash = hash & hash; // Convert to 32-bit integer
  }

  // Convert to percentage (0-100)
  const bucket = Math.abs(hash % 100);
  return bucket < percentage;
}

/**
 * Enable a feature for a specific tenant
 */
export function enableFeatureForTenant(service: AIService, tenantId: string): void {
  const flag = featureFlags.get(service);
  if (flag) {
    if (!flag.enabledTenants) {
      flag.enabledTenants = [];
    }
    if (!flag.enabledTenants.includes(tenantId)) {
      flag.enabledTenants.push(tenantId);
    }
    // Remove from disabled list if present
    if (flag.disabledTenants) {
      flag.disabledTenants = flag.disabledTenants.filter(id => id !== tenantId);
    }
  }
}

/**
 * Disable a feature for a specific tenant
 */
export function disableFeatureForTenant(service: AIService, tenantId: string): void {
  const flag = featureFlags.get(service);
  if (flag) {
    if (!flag.disabledTenants) {
      flag.disabledTenants = [];
    }
    if (!flag.disabledTenants.includes(tenantId)) {
      flag.disabledTenants.push(tenantId);
    }
    // Remove from enabled list if present
    if (flag.enabledTenants) {
      flag.enabledTenants = flag.enabledTenants.filter(id => id !== tenantId);
    }
  }
}

/**
 * Update rollout percentage for a service
 */
export function updateRolloutPercentage(service: AIService, percentage: number): void {
  const flag = featureFlags.get(service);
  if (flag) {
    flag.rolloutPercentage = Math.max(0, Math.min(100, percentage));
  }
}

/**
 * Enable a service globally
 */
export function enableService(service: AIService): void {
  const flag = featureFlags.get(service);
  if (flag) {
    flag.enabled = true;
  }
}

/**
 * Disable a service globally (quick rollback)
 */
export function disableService(service: AIService): void {
  const flag = featureFlags.get(service);
  if (flag) {
    flag.enabled = false;
  }
}

/**
 * Get current feature flag configuration for a service
 */
export function getFeatureFlag(service: AIService): FeatureFlagConfig | undefined {
  return featureFlags.get(service);
}

/**
 * Get all feature flags
 */
export function getAllFeatureFlags(): Map<AIService, FeatureFlagConfig> {
  return new Map(featureFlags);
}

/**
 * Reset all feature flags (useful for testing)
 */
export function resetFeatureFlags(): void {
  featureFlags.clear();
}

/**
 * A/B Testing: Assign users to variant A or B
 */
export function getABTestVariant(userId: string, testName: string): 'A' | 'B' {
  const combinedId = `${testName}-${userId}`;
  let hash = 0;
  for (let i = 0; i < combinedId.length; i++) {
    hash = ((hash << 5) - hash) + combinedId.charCodeAt(i);
    hash = hash & hash;
  }
  return (Math.abs(hash) % 2) === 0 ? 'A' : 'B';
}

/**
 * Track feature usage metrics (placeholder for future implementation)
 */
export interface FeatureMetrics {
  service: AIService;
  userId: string;
  tenantId?: string;
  timestamp: Date;
  success: boolean;
  latency?: number;
  cost?: number;
}

const metricsBuffer: FeatureMetrics[] = [];

export function trackFeatureUsage(metrics: FeatureMetrics): void {
  metricsBuffer.push(metrics);
  
  // In production, this would send metrics to a monitoring service
  // For now, we just keep them in memory
  if (metricsBuffer.length > 1000) {
    metricsBuffer.shift(); // Remove oldest entry
  }
}

export function getFeatureMetrics(service?: AIService): FeatureMetrics[] {
  if (service) {
    return metricsBuffer.filter(m => m.service === service);
  }
  return [...metricsBuffer];
}

// Initialize feature flags on module load
if (typeof window === 'undefined') {
  // Only initialize on server-side
  try {
    initializeFeatureFlags();
  } catch (error) {
    console.warn('Failed to initialize feature flags:', error);
  }
}
