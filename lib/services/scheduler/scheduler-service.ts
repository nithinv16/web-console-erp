// @ts-nocheck
/**
 * Scheduler Service
 * 
 * Manages scheduled jobs for automated tasks:
 * - Daily Summary (8 AM)
 * - Payment Reminders (10 AM)
 * - Stock Alerts (6 AM)
 * 
 * Uses node-cron for local scheduling, or can be triggered via API for serverless.
 */

import { dailySummaryService } from '../whatsapp/daily-summary';
import { paymentRemindersService } from '../whatsapp/payment-reminders';
import { StockoutAlertSystem } from '../forecasting/stockout-alert-system';
import { criticalAlertsService } from '../ai/critical-alerts';
import { morningSummaryService } from '../ai/morning-summary';

// Job definition
interface ScheduledJob {
    name: string;
    schedule: string;  // cron expression
    handler: () => Promise<void>;
    enabled: boolean;
    lastRun?: Date;
    lastResult?: 'success' | 'error';
    lastError?: string;
}

// Job execution result
interface JobResult {
    job: string;
    success: boolean;
    duration: number;
    error?: string;
    timestamp: Date;
}

/**
 * Scheduler Service
 */
export class SchedulerService {
    private jobs: Map<string, ScheduledJob> = new Map();
    private isRunning: boolean = false;
    private cronIntervals: Map<string, NodeJS.Timeout> = new Map();

    constructor() {
        this.registerDefaultJobs();
    }

    /**
     * Register default scheduled jobs
     */
    private registerDefaultJobs(): void {
        // Daily Summary - 8 AM IST
        this.registerJob({
            name: 'daily-summary',
            schedule: '0 8 * * *',  // 8:00 AM every day
            handler: async () => {
                console.log('[Scheduler] Running daily summary...');
                await dailySummaryService.scheduleDailySummaries();
            },
            enabled: true,
        });

        // Payment Reminders - 10 AM IST
        this.registerJob({
            name: 'payment-reminders',
            schedule: '0 10 * * *',  // 10:00 AM every day
            handler: async () => {
                console.log('[Scheduler] Running payment reminders...');
                await paymentRemindersService.processReminders();
            },
            enabled: true,
        });

        // Stock Alerts - 6 AM IST
        this.registerJob({
            name: 'stock-alerts',
            schedule: '0 6 * * *',  // 6:00 AM every day
            handler: async () => {
                console.log('[Scheduler] Running stock alerts...');
                const stockoutSystem = new StockoutAlertSystem();
                // This would need an org ID - for now, process all orgs
                // await stockoutSystem.monitorStockoutRisks(orgId);
            },
            enabled: true,
        });

        // GST Deadline Alerts - 9 AM every Monday
        this.registerJob({
            name: 'gst-deadline-alerts',
            schedule: '0 9 * * 1',  // 9:00 AM every Monday
            handler: async () => {
                console.log('[Scheduler] Running GST deadline alerts...');
                // Will be implemented with criticalAlertsService
            },
            enabled: true,
        });

        // Morning Summary - 7:30 AM IST (for owners/managers)
        this.registerJob({
            name: 'morning-summary',
            schedule: '30 7 * * *',  // 7:30 AM every day
            handler: async () => {
                console.log('[Scheduler] Running morning summary...');
                await morningSummaryService.scheduleMorningSummaries();
            },
            enabled: true,
        });
    }

    /**
     * Register a new job
     */
    registerJob(job: ScheduledJob): void {
        this.jobs.set(job.name, job);
        console.log(`[Scheduler] Registered job: ${job.name} (${job.schedule})`);
    }

    /**
     * Execute a specific job manually
     */
    async executeJob(jobName: string): Promise<JobResult> {
        const job = this.jobs.get(jobName);

        if (!job) {
            return {
                job: jobName,
                success: false,
                duration: 0,
                error: `Job not found: ${jobName}`,
                timestamp: new Date(),
            };
        }

        const startTime = Date.now();

        try {
            await job.handler();

            const duration = Date.now() - startTime;
            job.lastRun = new Date();
            job.lastResult = 'success';

            console.log(`[Scheduler] Job ${jobName} completed in ${duration}ms`);

            return {
                job: jobName,
                success: true,
                duration,
                timestamp: new Date(),
            };
        } catch (error) {
            const duration = Date.now() - startTime;
            job.lastRun = new Date();
            job.lastResult = 'error';
            job.lastError = error instanceof Error ? error.message : 'Unknown error';

            console.error(`[Scheduler] Job ${jobName} failed:`, error);

            return {
                job: jobName,
                success: false,
                duration,
                error: job.lastError,
                timestamp: new Date(),
            };
        }
    }

    /**
     * Start all scheduled jobs using simple intervals
     * (For production, consider using node-cron or a proper job queue)
     */
    startScheduler(): void {
        if (this.isRunning) {
            console.log('[Scheduler] Already running');
            return;
        }

        this.isRunning = true;
        console.log('[Scheduler] Starting scheduler...');

        // For each job, calculate when to run next and set up interval
        // This is a simplified version - production should use node-cron
        this.jobs.forEach((job, name) => {
            if (!job.enabled) return;

            // For now, check every minute if it's time to run
            // This is a fallback - the API endpoints should be the primary trigger
            const checkInterval = setInterval(() => {
                if (this.shouldRunNow(job.schedule)) {
                    this.executeJob(name);
                }
            }, 60000);  // Check every minute

            this.cronIntervals.set(name, checkInterval);
        });

        console.log('[Scheduler] Scheduler started');
    }

    /**
     * Stop all scheduled jobs
     */
    stopScheduler(): void {
        this.isRunning = false;

        this.cronIntervals.forEach((interval) => {
            clearInterval(interval);
        });
        this.cronIntervals.clear();

        console.log('[Scheduler] Scheduler stopped');
    }

    /**
     * Check if a job should run now based on cron expression
     * Simplified check - only handles HH:MM format for now
     */
    private shouldRunNow(schedule: string): boolean {
        const now = new Date();
        const [minute, hour] = schedule.split(' ');

        const currentMinute = now.getMinutes();
        const currentHour = now.getHours();

        // Only run at exact time (check once per minute)
        if (minute === '*' || parseInt(minute) === currentMinute) {
            if (hour === '*' || parseInt(hour) === currentHour) {
                // Check day of week if specified
                const parts = schedule.split(' ');
                if (parts.length >= 5 && parts[4] !== '*') {
                    const dayOfWeek = parseInt(parts[4]);
                    if (now.getDay() !== dayOfWeek) {
                        return false;
                    }
                }
                return true;
            }
        }

        return false;
    }

    /**
     * Get all registered jobs
     */
    getJobs(): Array<{
        name: string;
        schedule: string;
        enabled: boolean;
        lastRun?: Date;
        lastResult?: string;
    }> {
        return Array.from(this.jobs.values()).map(job => ({
            name: job.name,
            schedule: job.schedule,
            enabled: job.enabled,
            lastRun: job.lastRun,
            lastResult: job.lastResult,
        }));
    }

    /**
     * Enable or disable a job
     */
    setJobEnabled(jobName: string, enabled: boolean): boolean {
        const job = this.jobs.get(jobName);
        if (job) {
            job.enabled = enabled;
            return true;
        }
        return false;
    }

    /**
     * Get job status
     */
    getJobStatus(jobName: string): ScheduledJob | undefined {
        return this.jobs.get(jobName);
    }
}

// Export singleton instance
export const schedulerService = new SchedulerService();
