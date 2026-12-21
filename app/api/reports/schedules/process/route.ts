import { NextRequest, NextResponse } from 'next/server';
import { scheduleWorkerService } from '@/lib/services/reports/schedule-worker';
import { requireCronSecret } from '@/lib/api/route-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * POST /api/reports/schedules/process
 *
 * Trigger processing of due scheduled reports. Called by a cron job.
 *
 * Previously this handler only logged "Processing scheduled reports..." and
 * returned {success:true}, so cron saw success while no report was ever produced.
 * It now invokes the worker and reports the real outcome, returning 500 when any
 * schedule failed so the scheduler can alert instead of silently believing it worked.
 */
export async function POST(request: NextRequest) {
  // Fails closed, including when CRON_SECRET is unset.
  const unauthorized = requireCronSecret(request);
  if (unauthorized) return unauthorized;

  try {
    const summary = await scheduleWorkerService.runOnce();

    return NextResponse.json(
      {
        success: summary.failed === 0,
        due: summary.due,
        succeeded: summary.succeeded,
        failed: summary.failed,
        errors: summary.errors,
        timestamp: new Date().toISOString(),
      },
      { status: summary.failed === 0 ? 200 : 500 }
    );
  } catch (error) {
    console.error('Error processing scheduled reports:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to process scheduled reports',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/reports/schedules/process
 *
 * Report how many schedules are currently due. This is a real status probe
 * rather than an unconditional "ready" claim.
 */
export async function GET(request: NextRequest) {
  const unauthorized = requireCronSecret(request);
  if (unauthorized) return unauthorized;

  try {
    const dueCount = await scheduleWorkerService.countDueSchedules();

    return NextResponse.json({
      status: 'ok',
      dueSchedules: dueCount,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error getting schedule processor status:', error);
    return NextResponse.json(
      { status: 'error', error: 'Failed to get status' },
      { status: 500 }
    );
  }
}
