// @ts-nocheck
/**
 * Feature Flags Usage Examples
 * 
 * This file demonstrates how to use the feature flag system
 * for AWS AI services rollout.
 */

import { getFeatureFlagManager } from './feature-flag-manager';
import { createAIServiceSelector, AIServices } from './ai-service-selector';
import { createRolloutManager } from './rollout-manager';

// Mock services (existing implementations)
const mockServices: AIServices = {
  nlp: {
    processQuery: async (query: any) => {
      return { intent: 'mock', response: 'Mock NLP response' };
    },
  },
  translate: {
    translate: async (text: string, from: string, to: string) => {
      return { translatedText: `Mock translation of: ${text}` };
    },
  },
  voice: {
    transcribe: async (audio: any) => {
      return { transcript: 'Mock transcription' };
    },
    synthesize: async (text: string) => {
      return new ArrayBuffer(0);
    },
  },
  comprehend: {
    analyzeDocument: async (text: string) => {
      return { entities: [], sentiment: 'neutral' };
    },
  },
  creditScoring: {
    scoreCustomer: async (customerId: string) => {
      return { score: 75, riskLevel: 'medium' };
    },
  },
  forecast: {
    getForecast: async (productId: string) => {
      return { forecasts: [] };
    },
  },
  personalize: {
    getRecommendations: async (userId: string) => {
      return { recommendations: [] };
    },
  },
  fraudDetector: {
    detectFraud: async (transaction: any) => {
      return { fraudScore: 0.1, isFraud: false };
    },
  },
};

// Real AWS services (to be implemented)
const realServices: AIServices = {
  nlp: null as any, // Import from bedrock-client.ts
  translate: null as any, // Import from translate-client.ts
  voice: null as any, // Import from voice-service-real.ts
  comprehend: null as any, // Import from comprehend-client.ts
  creditScoring: null as any, // Import from sagemaker-client.ts
  forecast: null as any, // Import from forecast-service.ts
  personalize: null as any, // To be implemented
  fraudDetector: null as any, // To be implemented
};

/**
 * Example 1: Basic Feature Flag Check
 */
export function example1_BasicCheck() {
  const featureFlags = getFeatureFlagManager();

  const context = {
    tenantId: 'tenant-123',
    userId: 'user-456',
  };

  // Check if AWS Bedrock NLP is enabled for this user
  const isEnabled = featureFlags.isEnabled(
    'aws-bedrock-nlp',
    context.tenantId,
    context.userId
  );

  console.log(`AWS Bedrock NLP enabled: ${isEnabled}`);

  // Get all enabled services
  const serviceSelector = createAIServiceSelector(
    featureFlags,
    mockServices,
    realServices
  );

  const enabledServices = serviceSelector.getEnabledServices(context);
  console.log('Enabled AWS services:', enabledServices);
}

/**
 * Example 2: Using Service Selector
 */
export async function example2_ServiceSelector() {
  const featureFlags = getFeatureFlagManager();
  const serviceSelector = createAIServiceSelector(
    featureFlags,
    mockServices,
    realServices
  );

  const context = {
    tenantId: 'tenant-123',
    userId: 'user-456',
  };

  // Get NLP service (automatically selects mock or real based on flags)
  const nlpService = serviceSelector.getNLPService(context);

  // Use the service (same interface for both mock and real)
  const result = await nlpService.processQuery({
    text: 'kitna stock hai?',
    language: 'hi',
  });

  console.log('NLP Result:', result);

  // Get metrics
  const metrics = serviceSelector.getMetrics();
  console.log('Service selection metrics:', metrics);
}

/**
 * Example 3: Managing Rollout
 */
export function example3_ManageRollout() {
  const featureFlags = getFeatureFlagManager();
  const rolloutManager = createRolloutManager(featureFlags);

  // Start rollout for AWS Bedrock NLP
  rolloutManager.startRollout('aws-bedrock-nlp');
  console.log('Started rollout at 10%');

  // After monitoring for a week, advance to next phase
  const metrics = {
    successRate: 98,
    errorRate: 1.5,
    averageLatency: 450,
    cacheHitRate: 75,
  };

  const advanced = rolloutManager.advancePhase('aws-bedrock-nlp', metrics);
  if (advanced) {
    console.log('Advanced to 25%');
  } else {
    console.log('Success criteria not met, staying at 10%');
  }

  // Get rollout status
  const status = rolloutManager.getRolloutStatus('aws-bedrock-nlp');
  console.log('Rollout status:', status);
}

/**
 * Example 4: Beta Testing with Whitelist
 */
export function example4_BetaTesting() {
  const featureFlags = getFeatureFlagManager();

  // Add beta tenants to whitelist
  const betaTenants = ['beta-tenant-1', 'beta-tenant-2', 'beta-tenant-3'];

  betaTenants.forEach(tenantId => {
    featureFlags.addToWhitelist('aws-bedrock-nlp', tenantId);
  });

  console.log('Added beta tenants to whitelist');

  // These tenants will always get AWS Bedrock, regardless of rollout %
  const isBetaEnabled = featureFlags.isEnabled(
    'aws-bedrock-nlp',
    'beta-tenant-1',
    'any-user'
  );

  console.log(`Beta tenant enabled: ${isBetaEnabled}`); // true

  // Regular tenant still subject to rollout %
  const isRegularEnabled = featureFlags.isEnabled(
    'aws-bedrock-nlp',
    'regular-tenant',
    'any-user'
  );

  console.log(`Regular tenant enabled: ${isRegularEnabled}`); // depends on rollout %
}

/**
 * Example 5: A/B Testing
 */
export function example5_ABTesting() {
  const featureFlags = getFeatureFlagManager();
  const rolloutManager = createRolloutManager(featureFlags);

  // Start A/B test: 50% mock vs 50% real
  const testId = rolloutManager.startABTest({
    name: 'NLP Performance Comparison',
    flagName: 'aws-bedrock-nlp',
    controlGroup: 'mock',
    treatmentGroup: 'real',
    splitPercentage: 50,
    startDate: new Date(),
  });

  console.log(`Started A/B test: ${testId}`);

  // Simulate collecting metrics over time
  rolloutManager.updateABTestMetrics(testId, 'control', {
    totalRequests: 1000,
    successfulRequests: 980,
    failedRequests: 20,
    averageLatency: 200,
    totalCost: 0,
    userSatisfaction: 4.2,
  });

  rolloutManager.updateABTestMetrics(testId, 'treatment', {
    totalRequests: 1000,
    successfulRequests: 990,
    failedRequests: 10,
    averageLatency: 450,
    totalCost: 5.5,
    userSatisfaction: 4.5,
  });

  // Complete test and get results
  const results = rolloutManager.completeABTest(testId);
  console.log('A/B Test Results:', results);
  console.log(`Winner: ${results?.winner}`);
  console.log(`Improvement: ${results?.improvement}%`);
  console.log(`Recommendation: ${results?.recommendation}`);
}

/**
 * Example 6: Emergency Rollback
 */
export function example6_EmergencyRollback() {
  const featureFlags = getFeatureFlagManager();
  const rolloutManager = createRolloutManager(featureFlags);

  // If critical issue detected, rollback specific service
  console.log('Critical issue detected with AWS Bedrock!');
  rolloutManager.rollback('aws-bedrock-nlp', true);
  console.log('Rolled back AWS Bedrock - all users now using mock');

  // Or rollback all AWS services
  console.log('Multiple AWS services having issues!');
  rolloutManager.emergencyRollback();
  console.log('Emergency rollback complete - all AWS services disabled');
}

/**
 * Example 7: Blacklisting Problematic Tenants
 */
export function example7_Blacklisting() {
  const featureFlags = getFeatureFlagManager();

  // If a specific tenant has issues with AWS service
  const problematicTenant = 'tenant-with-issues';

  featureFlags.addToBlacklist('aws-bedrock-nlp', problematicTenant);
  console.log(`Blacklisted tenant: ${problematicTenant}`);

  // This tenant will now use mock implementation
  const isEnabled = featureFlags.isEnabled(
    'aws-bedrock-nlp',
    problematicTenant,
    'any-user'
  );

  console.log(`Blacklisted tenant enabled: ${isEnabled}`); // false

  // Remove from blacklist when issue is resolved
  featureFlags.removeFromBlacklist('aws-bedrock-nlp', problematicTenant);
  console.log('Removed from blacklist');
}

/**
 * Example 8: Monitoring Metrics
 */
export function example8_MonitoringMetrics() {
  const featureFlags = getFeatureFlagManager();
  const serviceSelector = createAIServiceSelector(
    featureFlags,
    mockServices,
    realServices
  );
  const rolloutManager = createRolloutManager(featureFlags);

  // Get feature flag metrics
  const flagMetrics = featureFlags.getMetrics('aws-bedrock-nlp');
  console.log('Feature Flag Metrics:', {
    totalChecks: flagMetrics?.totalChecks,
    enabledCount: flagMetrics?.enabledCount,
    disabledCount: flagMetrics?.disabledCount,
    enablementRate: flagMetrics
      ? (flagMetrics.enabledCount / flagMetrics.totalChecks) * 100
      : 0,
  });

  // Get service selection metrics
  const selectionMetrics = serviceSelector.getMetrics();
  console.log('Service Selection Metrics:', {
    totalSelections: selectionMetrics.totalSelections,
    mockPercentage: serviceSelector.getMockRealRatio().mock,
    realPercentage: serviceSelector.getMockRealRatio().real,
  });

  // Get rollout history
  const history = rolloutManager.getRolloutHistory('aws-bedrock-nlp');
  console.log('Recent rollout events:', history.slice(-5));

  // Get all rollout plans
  const plans = rolloutManager.getAllRolloutPlans();
  console.log('Active rollout plans:', plans.filter(p => p.status === 'in_progress'));
}

/**
 * Example 9: Gradual Rollout Workflow
 */
export async function example9_GradualRolloutWorkflow() {
  const featureFlags = getFeatureFlagManager();
  const rolloutManager = createRolloutManager(featureFlags);

  console.log('=== Week 1: Beta Testing (10%) ===');
  rolloutManager.startRollout('aws-translate');

  // Monitor for a week...
  const week1Metrics = {
    successRate: 97,
    errorRate: 2.5,
    averageLatency: 280,
    cacheHitRate: 85,
  };

  console.log('=== Week 2: Early Adopters (25%) ===');
  if (rolloutManager.advancePhase('aws-translate', week1Metrics)) {
    console.log('Advanced to 25%');
  }

  // Monitor for another week...
  const week2Metrics = {
    successRate: 98.5,
    errorRate: 1.2,
    averageLatency: 270,
    cacheHitRate: 88,
  };

  console.log('=== Week 3: Full Rollout (100%) ===');
  if (rolloutManager.advancePhase('aws-translate', week2Metrics)) {
    console.log('Advanced to 100% - rollout complete!');
  }

  const finalStatus = rolloutManager.getRolloutStatus('aws-translate');
  console.log('Final status:', finalStatus?.status);
}

/**
 * Example 10: Export/Import Configuration
 */
export function example10_BackupRestore() {
  const featureFlags = getFeatureFlagManager();

  // Export current configuration
  const config = featureFlags.exportConfig();
  console.log('Exported configuration:', Object.keys(config));

  // Save to file or database
  const configJson = JSON.stringify(config, null, 2);
  console.log('Configuration backup created');

  // Later, restore from backup
  const restoredConfig = JSON.parse(configJson);
  featureFlags.importConfig(restoredConfig);
  console.log('Configuration restored from backup');
}

// Run all examples
export function runAllExamples() {
  console.log('\n=== Example 1: Basic Check ===');
  example1_BasicCheck();

  console.log('\n=== Example 3: Manage Rollout ===');
  example3_ManageRollout();

  console.log('\n=== Example 4: Beta Testing ===');
  example4_BetaTesting();

  console.log('\n=== Example 5: A/B Testing ===');
  example5_ABTesting();

  console.log('\n=== Example 7: Blacklisting ===');
  example7_Blacklisting();

  console.log('\n=== Example 8: Monitoring ===');
  example8_MonitoringMetrics();

  console.log('\n=== Example 10: Backup/Restore ===');
  example10_BackupRestore();
}
