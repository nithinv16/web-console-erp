/**
 * API endpoint for rollout status monitoring
 */

import { NextRequest, NextResponse } from 'next/server';
import { GradualRolloutManager } from '@/lib/services/aws/gradual-rollout';
import { getFeatureFlagManager } from '@/lib/services/aws/feature-flag-manager';
import { getPerformanceMonitor } from '@/lib/services/aws/performance-monitor';
import { getCostMonitor } from '@/lib/services/aws/cost-monitor';
import { getAlertManager } from '@/lib/services/aws/alert-manager';
import { publicErrorMessage } from '@/lib/middleware/error-response';

// Get singleton instances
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

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const serviceName = searchParams.get('service');

    if (serviceName) {
      // Get status for specific service
      const status = rolloutManager.getRolloutStatus(serviceName);
      
      return NextResponse.json({
        success: true,
        data: status,
      });
    } else {
      // Get all rollout statuses
      const allStatuses = rolloutManager.getAllRolloutStatuses();
      const statusArray = Array.from(allStatuses.entries()).map(([name, status]) => ({
        serviceName: name,
        ...status,
      }));

      return NextResponse.json({
        success: true,
        data: statusArray,
      });
    }
  } catch (error) {
    console.error('Error fetching rollout status:', error);
    return NextResponse.json(
      {
        success: false,
        error: publicErrorMessage(error, 'Unknown error')
      },
      { status: 500 }
    );
  }
}
