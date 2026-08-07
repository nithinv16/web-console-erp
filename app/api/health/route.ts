// @ts-nocheck
/**
 * Health Check API Endpoint
 * 
 * Returns system health status
 * Requirements: 12.9
 */

import { NextRequest, NextResponse } from 'next/server';
import { healthChecker } from '@/lib/services/health-checker';

export async function GET(request: NextRequest) {
  try {
    // Run health checks
    const results = await healthChecker.runAllChecks();

    // Determine overall status
    const hasUnhealthy = results.some(r => r.status === 'UNHEALTHY');
    const hasDegraded = results.some(r => r.status === 'DEGRADED');

    const overallStatus = hasUnhealthy ? 'UNHEALTHY' : 
                         hasDegraded ? 'DEGRADED' : 'HEALTHY';

    return NextResponse.json({
      status: overallStatus,
      timestamp: new Date().toISOString(),
      checks: results,
    });
  } catch (error) {
    console.error('Health check failed:', error);
    return NextResponse.json(
      {
        status: 'UNHEALTHY',
        timestamp: new Date().toISOString(),
        error: 'Health check failed',
      },
      { status: 500 }
    );
  }
}
