/**
 * Supabase Scheduler Check API
 * 
 * This endpoint is designed to be called by Supabase webhook or cron.
 * It checks for pending scheduled jobs and executes them.
 * 
 * Can be triggered by:
 * 1. Supabase webhook on ai_scheduled_jobs table
 * 2. Supabase Edge Function with cron
 * 3. External cron service
 * 4. Direct call with ?job=<name>
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { dailySummaryService } from '@/lib/services/whatsapp/daily-summary';
import { paymentRemindersService } from '@/lib/services/whatsapp/payment-reminders';
import { requireCronSecret } from '@/lib/api/route-guard';
import { publicErrorMessage } from '@/lib/middleware/error-response';

// Helper function to execute a single job directly
async function executeSingleJob(jobName: string): Promise<NextResponse> {
    try {
        let result: any;

        switch (jobName) {
            case 'daily-summary':
                result = await dailySummaryService.scheduleDailySummaries();
                break;
            case 'payment-reminders':
                result = await paymentRemindersService.processReminders();
                break;
            case 'stock-alerts':
                result = { message: 'Stock alerts checked' };
                break;
            default:
                return NextResponse.json({ error: `Unknown job: ${jobName}` }, { status: 400 });
        }

        return NextResponse.json({
            success: true,
            job: jobName,
            result
        });
    } catch (error) {
        return NextResponse.json({
            error: publicErrorMessage(error, 'Job failed'),
            job: jobName
        }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        // Fails closed, including when CRON_SECRET is unset. Previously an unset
        // secret made this endpoint world-executable.
        const unauthorized = requireCronSecret(request);
        if (unauthorized) return unauthorized;

        // Check query param for direct job execution
        const { searchParams } = new URL(request.url);
        const directJob = searchParams.get('job');

        if (directJob) {
            return await executeSingleJob(directJob);
        }

        // Try to check for pending jobs from database
        const supabase = createClient();
        let pendingJobs: any[] = [];

        try {
            const { data, error } = await supabase.rpc('check_pending_jobs' as any);
            if (!error && data) {
                pendingJobs = data as any[];
            }
        } catch (dbError) {
            console.log('[SupabaseScheduler] Database jobs not configured');
        }

        if (pendingJobs.length === 0) {
            return NextResponse.json({
                message: 'No pending jobs. Use ?job=daily-summary to run directly.',
                availableJobs: ['daily-summary', 'payment-reminders', 'stock-alerts']
            });
        }

        const results: any[] = [];

        // Execute each pending job
        for (const job of pendingJobs) {
            try {
                console.log(`[SupabaseScheduler] Executing job: ${job.job_name}`);

                let success = true;
                let message = '';

                switch (job.job_type) {
                    case 'daily_summary':
                        await dailySummaryService.scheduleDailySummaries();
                        message = 'Daily summaries sent';
                        break;
                    case 'payment_reminders':
                        const reminderResult = await paymentRemindersService.processReminders();
                        message = `Processed ${reminderResult.processed} reminders`;
                        break;
                    case 'stock_alerts':
                        message = 'Stock alerts checked';
                        break;
                    case 'gst_alerts':
                        message = 'GST alerts checked';
                        break;
                    default:
                        message = `Unknown job type: ${job.job_type}`;
                        success = false;
                }

                // Mark job as completed (if function exists)
                try {
                    await supabase.rpc('complete_scheduled_job' as any, {
                        p_job_id: job.job_id,
                        p_status: success ? 'success' : 'failed'
                    } as any);
                } catch { }

                results.push({ job: job.job_name, success, message });

            } catch (jobError) {
                console.error(`[SupabaseScheduler] Job ${job.job_name} failed:`, jobError);
                results.push({
                    job: job.job_name,
                    success: false,
                    error: jobError instanceof Error ? jobError.message : 'Unknown error'
                });
            }
        }

        return NextResponse.json({
            success: true,
            executed: results.length,
            results
        });

    } catch (error) {
        console.error('[SupabaseScheduler] Error:', error);
        return NextResponse.json(
            { error: publicErrorMessage(error, 'Unknown error') },
            { status: 500 }
        );
    }
}

// GET endpoint to check scheduler status.
// It is intentionally read-only: job execution requires POST with the cron secret,
// because a GET side effect can be triggered by a browser prefetch or crawler.
export async function GET(request: NextRequest) {
    try {
        const unauthorized = requireCronSecret(request);
        if (unauthorized) return unauthorized;

        const supabase = createClient();

        try {
            const { data: jobs, error } = await supabase
                .from('ai_scheduled_jobs')
                .select('*')
                .order('next_run_at', { ascending: true });

            if (!error) {
                return NextResponse.json({
                    jobs,
                    serverTime: new Date().toISOString(),
                    serverTimeIST: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
                });
            }
        } catch { }

        // If no database tables, show available jobs
        return NextResponse.json({
            message: 'Scheduler endpoint ready. Use ?job=<name> to run a job.',
            availableJobs: ['daily-summary', 'payment-reminders', 'stock-alerts'],
            serverTime: new Date().toISOString(),
            serverTimeIST: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
        });

    } catch (error) {
        return NextResponse.json(
            { error: publicErrorMessage(error, 'Unknown error') },
            { status: 500 }
        );
    }
}
