/**
 * API endpoint for rollback operations
 */

import { NextRequest, NextResponse } from 'next/server';
import { RollbackManager } from '@/lib/services/aws/rollback-procedures';
import { getFeatureFlagManager } from '@/lib/services/aws/feature-flag-manager';
import { getAlertManager } from '@/lib/services/aws/alert-manager';
import { getCacheManager } from '@/lib/services/aws/ai-cache-manager';
import { publicErrorMessage } from '@/lib/middleware/error-response';

const featureFlags = getFeatureFlagManager();
const alertManager = getAlertManager();
const cacheManager = getCacheManager();

const rollbackManager = new RollbackManager(
  featureFlags,
  alertManager,
  cacheManager
);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { serviceName, reason, triggeredBy = 'admin' } = body;

    if (!serviceName) {
      return NextResponse.json(
        {
          success: false,
          error: 'Service name is required',
        },
        { status: 400 }
      );
    }

    if (!reason) {
      return NextResponse.json(
        {
          success: false,
          error: 'Reason is required',
        },
        { status: 400 }
      );
    }

    // Execute rollback
    const report = await rollbackManager.executeRollback(
      serviceName,
      reason,
      triggeredBy
    );

    return NextResponse.json({
      success: report.success,
      message: report.success
        ? `Successfully rolled back ${serviceName}`
        : `Rollback failed for ${serviceName}`,
      data: report,
    });
  } catch (error) {
    console.error('Error executing rollback:', error);
    return NextResponse.json(
      {
        success: false,
        error: publicErrorMessage(error, 'Unknown error')
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const serviceName = searchParams.get('service');

    // Get rollback history
    const history = rollbackManager.getRollbackHistory(serviceName || undefined);

    return NextResponse.json({
      success: true,
      data: history,
    });
  } catch (error) {
    console.error('Error fetching rollback history:', error);
    return NextResponse.json(
      {
        success: false,
        error: publicErrorMessage(error, 'Unknown error')
      },
      { status: 500 }
    );
  }
}
