// @ts-nocheck
/**
 * Feature Flags Admin API
 * 
 * API endpoints for managing AWS AI feature flags
 */

import { NextRequest, NextResponse } from 'next/server';
import { getFeatureFlagManager } from '@/lib/services/aws/feature-flag-manager';
import { createRolloutManager } from '@/lib/services/aws/rollout-manager';

/**
 * GET /api/admin/feature-flags
 * Get all feature flags and their status
 */
export async function GET(request: NextRequest) {
  try {
    const featureFlags = getFeatureFlagManager();
    const rolloutManager = createRolloutManager(featureFlags);

    const searchParams = request.nextUrl.searchParams;
    const action = searchParams.get('action');

    // Get specific flag
    if (action === 'get-flag') {
      const flagName = searchParams.get('flagName');
      if (!flagName) {
        return NextResponse.json(
          { error: 'flagName is required' },
          { status: 400 }
        );
      }

      const flag = featureFlags.getFlag(flagName);
      const metrics = featureFlags.getMetrics(flagName);
      const rolloutStatus = rolloutManager.getRolloutStatus(flagName);

      return NextResponse.json({
        flag,
        metrics,
        rolloutStatus,
      });
    }

    // Get all flags
    if (action === 'get-all' || !action) {
      const flags = featureFlags.getAllFlags();
      const metrics = featureFlags.getAllMetrics();
      const rolloutPlans = rolloutManager.getAllRolloutPlans();

      return NextResponse.json({
        flags,
        metrics,
        rolloutPlans,
      });
    }

    // Get rollout history
    if (action === 'get-history') {
      const flagName = searchParams.get('flagName');
      const history = rolloutManager.getRolloutHistory(flagName || undefined);

      return NextResponse.json({ history });
    }

    // Get A/B tests
    if (action === 'get-ab-tests') {
      const activeTests = rolloutManager.getActiveABTests();

      return NextResponse.json({ activeTests });
    }

    return NextResponse.json(
      { error: 'Invalid action' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Error in feature flags GET:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/admin/feature-flags
 * Update feature flags
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, flagName, ...params } = body;

    const featureFlags = getFeatureFlagManager();
    const rolloutManager = createRolloutManager(featureFlags);

    // Enable flag
    if (action === 'enable') {
      const success = featureFlags.enableFlag(flagName);
      return NextResponse.json({ success, message: `Flag ${flagName} enabled` });
    }

    // Disable flag
    if (action === 'disable') {
      const success = featureFlags.disableFlag(flagName);
      return NextResponse.json({ success, message: `Flag ${flagName} disabled` });
    }

    // Set rollout percentage
    if (action === 'set-percentage') {
      const { percentage } = params;
      const success = featureFlags.setRolloutPercentage(flagName, percentage);
      return NextResponse.json({
        success,
        message: `Rollout percentage set to ${percentage}%`,
      });
    }

    // Add to whitelist
    if (action === 'add-whitelist') {
      const { tenantId } = params;
      const success = featureFlags.addToWhitelist(flagName, tenantId);
      return NextResponse.json({
        success,
        message: `Tenant ${tenantId} added to whitelist`,
      });
    }

    // Remove from whitelist
    if (action === 'remove-whitelist') {
      const { tenantId } = params;
      const success = featureFlags.removeFromWhitelist(flagName, tenantId);
      return NextResponse.json({
        success,
        message: `Tenant ${tenantId} removed from whitelist`,
      });
    }

    // Add to blacklist
    if (action === 'add-blacklist') {
      const { tenantId } = params;
      const success = featureFlags.addToBlacklist(flagName, tenantId);
      return NextResponse.json({
        success,
        message: `Tenant ${tenantId} added to blacklist`,
      });
    }

    // Remove from blacklist
    if (action === 'remove-blacklist') {
      const { tenantId } = params;
      const success = featureFlags.removeFromBlacklist(flagName, tenantId);
      return NextResponse.json({
        success,
        message: `Tenant ${tenantId} removed from blacklist`,
      });
    }

    // Start rollout
    if (action === 'start-rollout') {
      const success = rolloutManager.startRollout(flagName);
      return NextResponse.json({
        success,
        message: `Rollout started for ${flagName}`,
      });
    }

    // Advance phase
    if (action === 'advance-phase') {
      const { metrics } = params;
      const success = rolloutManager.advancePhase(flagName, metrics);
      return NextResponse.json({
        success,
        message: success
          ? 'Advanced to next phase'
          : 'Success criteria not met',
      });
    }

    // Pause rollout
    if (action === 'pause-rollout') {
      const success = rolloutManager.pauseRollout(flagName);
      return NextResponse.json({
        success,
        message: `Rollout paused for ${flagName}`,
      });
    }

    // Resume rollout
    if (action === 'resume-rollout') {
      const success = rolloutManager.resumeRollout(flagName);
      return NextResponse.json({
        success,
        message: `Rollout resumed for ${flagName}`,
      });
    }

    // Rollback
    if (action === 'rollback') {
      const { complete } = params;
      const success = rolloutManager.rollback(flagName, complete);
      return NextResponse.json({
        success,
        message: complete
          ? `Complete rollback for ${flagName}`
          : `Rolled back to previous phase`,
      });
    }

    // Emergency rollback
    if (action === 'emergency-rollback') {
      rolloutManager.emergencyRollback();
      return NextResponse.json({
        success: true,
        message: 'Emergency rollback completed - all AWS services disabled',
      });
    }

    // Start A/B test
    if (action === 'start-ab-test') {
      const { name, controlGroup, treatmentGroup, splitPercentage } = params;
      const testId = rolloutManager.startABTest({
        name,
        flagName,
        controlGroup,
        treatmentGroup,
        splitPercentage,
        startDate: new Date(),
      });
      return NextResponse.json({
        success: true,
        testId,
        message: `A/B test started: ${name}`,
      });
    }

    // Update A/B test metrics
    if (action === 'update-ab-test') {
      const { testId, group, metrics } = params;
      const success = rolloutManager.updateABTestMetrics(testId, group, metrics);
      return NextResponse.json({
        success,
        message: `A/B test metrics updated`,
      });
    }

    // Complete A/B test
    if (action === 'complete-ab-test') {
      const { testId } = params;
      const results = rolloutManager.completeABTest(testId);
      return NextResponse.json({
        success: true,
        results,
        message: `A/B test completed`,
      });
    }

    // Reset metrics
    if (action === 'reset-metrics') {
      featureFlags.resetMetrics(flagName);
      return NextResponse.json({
        success: true,
        message: `Metrics reset for ${flagName}`,
      });
    }

    // Export configuration
    if (action === 'export-config') {
      const config = featureFlags.exportConfig();
      return NextResponse.json({
        success: true,
        config,
        timestamp: new Date().toISOString(),
      });
    }

    // Import configuration
    if (action === 'import-config') {
      const { config } = params;
      featureFlags.importConfig(config);
      return NextResponse.json({
        success: true,
        message: 'Configuration imported successfully',
      });
    }

    return NextResponse.json(
      { error: 'Invalid action' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Error in feature flags POST:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/admin/feature-flags
 * Update feature flag configuration
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { flagName, updates } = body;

    if (!flagName || !updates) {
      return NextResponse.json(
        { error: 'flagName and updates are required' },
        { status: 400 }
      );
    }

    const featureFlags = getFeatureFlagManager();
    const updatedFlag = featureFlags.updateFlag(flagName, updates);

    if (!updatedFlag) {
      return NextResponse.json(
        { error: 'Flag not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      flag: updatedFlag,
      message: `Flag ${flagName} updated`,
    });
  } catch (error) {
    console.error('Error in feature flags PUT:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
