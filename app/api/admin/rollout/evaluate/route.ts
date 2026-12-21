/**
 * API endpoint for evaluating rollout phase success criteria
 */

import { NextRequest, NextResponse } from 'next/server';
import { GradualRolloutManager } from '@/lib/services/aws/gradual-rollout';
import { getFeatureFlagManager } from '@/lib/services/aws/feature-flag-manager';
import { getPerformanceMonitor } from '@/lib/services/aws/performance-monitor';
import { getCostMonitor } from '@/lib/services/aws/cost-monitor';
import { getAlertManager } from '@/lib/services/aws/alert-manager';
import { publicErrorMessage } from '@/lib/middleware/error-response';

const featureFlags = getFeatureFlagManager();
const performanceMonitor = getPerformanceMonitor();
const costMonitor = getCostMonitor();
const alertManager = getAlertManager();

const rolloutManager = new GradualRolloutManager(
  featureFlags,
  performanceMonitor,
  costMonitor,
  alertManager
);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { serviceName } = body;

    if (!serviceName) {
      return NextResponse.json(
        {
          success: false,
          error: 'Service name is required',
        },
        { status: 400 }
      );
    }

    // Evaluate current phase
    const evaluation = await rolloutManager.evaluatePhase(serviceName);

    return NextResponse.json({
      success: true,
      data: {
        passed: evaluation.success,
        metrics: evaluation.metrics,
        failures: evaluation.failures,
        recommendation: evaluation.success
          ? 'Phase is meeting success criteria. Safe to advance.'
          : 'Phase is not meeting success criteria. Consider rollback or investigation.',
      },
    });
  } catch (error) {
    console.error('Error evaluating rollout phase:', error);
    return NextResponse.json(
      {
        success: false,
        error: publicErrorMessage(error, 'Unknown error')
      },
      { status: 500 }
    );
  }
}
