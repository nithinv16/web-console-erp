/**
 * API endpoint for advancing rollout phases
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

    // Advance to next phase
    await rolloutManager.advancePhase(serviceName);

    // Get updated status
    const status = rolloutManager.getRolloutStatus(serviceName);

    return NextResponse.json({
      success: true,
      message: `Advanced ${serviceName} to next phase`,
      data: status,
    });
  } catch (error) {
    console.error('Error advancing rollout phase:', error);
    return NextResponse.json(
      {
        success: false,
        error: publicErrorMessage(error, 'Unknown error')
      },
      { status: 500 }
    );
  }
}
