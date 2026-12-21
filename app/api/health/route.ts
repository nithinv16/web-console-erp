/**
 * Health Check API Endpoints
 *
 * Requirements: 12.9
 *
 * Previously this route always returned HTTP 200, even when checks reported
 * UNHEALTHY. Container health checks, docker-compose and the CI post-deploy step
 * all treat "200" as healthy, so a broken database could still pass as ready.
 *
 * Now:
 *  - `?probe=live`  -> liveness: is the process up at all (no dependencies).
 *  - default        -> readiness: dependency checks, 503 when not serving.
 */

import { NextRequest, NextResponse } from 'next/server';
import { healthChecker } from '@/lib/services/health-checker';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  // Liveness probe: deliberately dependency-free so a dependency outage does not
  // cause the orchestrator to kill an otherwise healthy process.
  if (request.nextUrl.searchParams.get('probe') === 'live') {
    return NextResponse.json({
      status: 'HEALTHY',
      probe: 'live',
      timestamp: new Date().toISOString(),
    });
  }

  try {
    // Readiness probe
    const results = await healthChecker.runAllChecks();

    const hasUnhealthy = results.some(r => r.status === 'UNHEALTHY');
    const hasDegraded = results.some(r => r.status === 'DEGRADED');

    const overallStatus = hasUnhealthy ? 'UNHEALTHY' :
                         hasDegraded ? 'DEGRADED' : 'HEALTHY';

    // UNHEALTHY must not be reported as a 2xx: that is what made the readiness
    // signal meaningless. DEGRADED still serves traffic, so it stays 200.
    const httpStatus = hasUnhealthy ? 503 : 200;

    return NextResponse.json(
      {
        status: overallStatus,
        probe: 'ready',
        timestamp: new Date().toISOString(),
        checks: results,
      },
      { status: httpStatus }
    );
  } catch (error) {
    console.error('Health check failed:', error);
    return NextResponse.json(
      {
        status: 'UNHEALTHY',
        probe: 'ready',
        timestamp: new Date().toISOString(),
        error: 'Health check failed',
      },
      { status: 503 }
    );
  }
}
