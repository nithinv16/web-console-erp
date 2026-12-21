/**
 * Scheduled Jobs API Endpoint
 * 
 * Endpoint to be called by external schedulers (cron services, GitHub Actions, etc.)
 * 
 * Usage:
 *   GET /api/cron/scheduled-jobs?job=daily-summary
 *   GET /api/cron/scheduled-jobs?job=payment-reminders
 *   GET /api/cron/scheduled-jobs?job=stock-alerts
 *   GET /api/cron/scheduled-jobs?job=all (runs all enabled jobs)
 */

import { NextRequest, NextResponse } from 'next/server';
import { schedulerService } from '@/lib/services/scheduler/scheduler-service';
import { requireCronSecret } from '@/lib/api/route-guard';

/**
 * GET is read-only: it lists jobs. Job execution now requires POST so that
 * scheduled work cannot be triggered by a plain link, prefetch or crawler.
 */
export async function GET(request: NextRequest) {
    try {
        // Fails closed, including when CRON_SECRET is unset.
        const unauthorized = requireCronSecret(request);
        if (unauthorized) return unauthorized;

        const jobs = schedulerService.getJobs();
        return NextResponse.json({
            message: 'Use POST with { "job": "<name>" } to execute a job',
            availableJobs: jobs.map(j => j.name),
            jobs,
        });

    } catch (error) {
        console.error('[Cron] Error listing jobs:', error);
        return NextResponse.json(
            { error: 'Failed to list jobs' },
            { status: 500 }
        );
    }
}

// POST endpoint for job triggering
export async function POST(request: NextRequest) {
    try {
        // Fails closed, including when CRON_SECRET is unset. The secret is only
        // accepted from the Authorization header, never from the JSON body, so it
        // cannot leak into request logs or be sent cross-site by a form post.
        const unauthorized = requireCronSecret(request);
        if (unauthorized) return unauthorized;

        let body: any = {};
        try {
            body = await request.json();
        } catch {
            body = {};
        }

        const jobName = body?.job;

        if (!jobName) {
            return NextResponse.json(
                { error: 'Missing job name in request body' },
                { status: 400 }
            );
        }

        if (jobName === 'all') {
            // Run all enabled jobs. Failures are reported per job rather than
            // rejecting the whole batch.
            const jobs = schedulerService.getJobs().filter(j => j.enabled);
            const settled = await Promise.allSettled(
                jobs.map(j => schedulerService.executeJob(j.name))
            );

            const results = settled.map((outcome, index) =>
                outcome.status === 'fulfilled'
                    ? outcome.value
                    : {
                        success: false,
                        job: jobs[index]?.name,
                        error: outcome.reason instanceof Error
                            ? outcome.reason.message
                            : 'Job threw an unknown error',
                    }
            );

            const failed = results.filter((r: any) => !r?.success);

            return NextResponse.json(
                {
                    success: failed.length === 0,
                    executed: results.length,
                    failed: failed.length,
                    results,
                },
                { status: failed.length === 0 ? 200 : 500 }
            );
        }

        // Run specific job
        const result = await schedulerService.executeJob(jobName);

        if (!result.success) {
            return NextResponse.json(
                { error: result.error, result },
                { status: result.error?.includes('not found') ? 404 : 500 }
            );
        }

        return NextResponse.json({
            success: true,
            message: `Job '${jobName}' executed successfully`,
            result,
        });

    } catch (error) {
        console.error('[Cron] Error executing job:', error);
        return NextResponse.json(
            { error: 'Failed to execute job' },
            { status: 500 }
        );
    }
}
