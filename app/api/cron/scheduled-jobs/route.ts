// @ts-nocheck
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

// Secret key for cron endpoint protection
const CRON_SECRET = process.env.CRON_SECRET;

export async function GET(request: NextRequest) {
    try {
        // Verify cron secret (optional but recommended)
        const authHeader = request.headers.get('authorization');
        if (CRON_SECRET && authHeader !== `Bearer ${CRON_SECRET}`) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const { searchParams } = new URL(request.url);
        const jobName = searchParams.get('job');

        if (!jobName) {
            // Return list of available jobs
            const jobs = schedulerService.getJobs();
            return NextResponse.json({
                message: 'Specify a job to run using ?job=<name>',
                availableJobs: jobs.map(j => j.name),
                jobs,
            });
        }

        if (jobName === 'all') {
            // Run all enabled jobs
            const jobs = schedulerService.getJobs().filter(j => j.enabled);
            const results = await Promise.all(
                jobs.map(j => schedulerService.executeJob(j.name))
            );

            return NextResponse.json({
                success: true,
                message: `Executed ${results.length} jobs`,
                results,
            });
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
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}

// POST endpoint for more complex job triggering
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { job, secret, options } = body;

        // Verify secret
        if (CRON_SECRET && secret !== CRON_SECRET) {
            return NextResponse.json(
                { error: 'Invalid secret' },
                { status: 401 }
            );
        }

        if (!job) {
            return NextResponse.json(
                { error: 'Missing job name in request body' },
                { status: 400 }
            );
        }

        const result = await schedulerService.executeJob(job);

        return NextResponse.json({
            success: result.success,
            message: result.success ? `Job '${job}' executed` : result.error,
            result,
        });

    } catch (error) {
        console.error('[Cron] Error:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}
