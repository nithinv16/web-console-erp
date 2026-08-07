// @ts-nocheck
/**
 * Schedule Worker Service
 * 
 * Background worker that executes scheduled reports
 * 
 * Requirements: 16.8
 */

import { createClient } from '@supabase/supabase-js';
import { reportSchedulerService, type ReportSchedule } from '../report-scheduler';
import { reportBuilderService } from './report-service';
import { reportExportService } from './report-export';
import { reportEmailService } from './report-email';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export class ScheduleWorkerService {
  private isRunning = false;
  private intervalId: NodeJS.Timeout | null = null;

  /**
   * Start the schedule worker
   * Requirement 16.8: Run reports automatically
   */
  start(intervalMs: number = 60000): void {
    if (this.isRunning) {
      console.log('Schedule worker is already running');
      return;
    }

    console.log('Starting schedule worker...');
    this.isRunning = true;

    // Run immediately
    this.processSchedules();

    // Then run at intervals
    this.intervalId = setInterval(() => {
      this.processSchedules();
    }, intervalMs);
  }

  /**
   * Stop the schedule worker
   */
  stop(): void {
    if (!this.isRunning) {
      return;
    }

    console.log('Stopping schedule worker...');
    this.isRunning = false;

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /**
   * Process all due schedules
   */
  private async processSchedules(): Promise<void> {
    try {
      // Get all active schedules that are due
      const dueSchedules = await this.getDueSchedules();

      console.log(`Found ${dueSchedules.length} due schedules`);

      // Process each schedule
      for (const schedule of dueSchedules) {
        try {
          await this.executeSchedule(schedule);
        } catch (error) {
          console.error(`Error executing schedule ${schedule.id}:`, error);
          // Continue with other schedules
        }
      }
    } catch (error) {
      console.error('Error processing schedules:', error);
    }
  }

  /**
   * Get schedules that are due for execution
   */
  private async getDueSchedules(): Promise<ReportSchedule[]> {
    try {
      const { data, error } = await supabase
        .from('report_schedules')
        .select('*')
        .eq('is_active', true)
        .lte('next_run_at', new Date().toISOString());

      if (error) throw error;

      return data as ReportSchedule[];
    } catch (error) {
      console.error('Error fetching due schedules:', error);
      return [];
    }
  }


  /**
   * Execute a single schedule
   */
  private async executeSchedule(schedule: ReportSchedule): Promise<void> {
    console.log(`Executing schedule: ${schedule.name} (${schedule.id})`);

    const startTime = Date.now();

    try {
      // Queue the report for generation
      const queueItem = await reportSchedulerService.queueReportGeneration(
        schedule.report_id,
        schedule.company_id,
        'system', // System user for scheduled reports
        schedule.format,
        schedule.parameters,
        schedule.id,
        5 // Normal priority
      );

      // Update queue item to processing
      await reportSchedulerService.updateQueueItem(queueItem.id, {
        status: 'processing',
        processing_started_at: new Date().toISOString(),
      });

      // Generate the report
      const report = await reportBuilderService.getReport(schedule.report_id);
      const reportData = await reportBuilderService.executeReport(
        schedule.report_id,
        schedule.company_id,
        schedule.parameters
      );

      // Export the report
      let fileUrl: string;
      let fileSizeBytes: number;

      if (schedule.format === 'pdf') {
        const pdfBuffer = await reportExportService.exportToPDF(reportData, report.name);
        const uploadResult = await this.uploadFile(
          pdfBuffer,
          `${report.name}-${Date.now()}.pdf`,
          'application/pdf',
          schedule.company_id
        );
        fileUrl = uploadResult.url;
        fileSizeBytes = pdfBuffer.length;
      } else if (schedule.format === 'excel') {
        const excelBuffer = await reportExportService.exportToExcel(reportData, report.name);
        const uploadResult = await this.uploadFile(
          excelBuffer,
          `${report.name}-${Date.now()}.xlsx`,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          schedule.company_id
        );
        fileUrl = uploadResult.url;
        fileSizeBytes = excelBuffer.length;
      } else if (schedule.format === 'csv') {
        const csvContent = await reportExportService.exportToCSV(reportData);
        const csvBuffer = Buffer.from(csvContent, 'utf-8');
        const uploadResult = await this.uploadFile(
          csvBuffer,
          `${report.name}-${Date.now()}.csv`,
          'text/csv',
          schedule.company_id
        );
        fileUrl = uploadResult.url;
        fileSizeBytes = csvBuffer.length;
      } else {
        throw new Error(`Unsupported format: ${schedule.format}`);
      }

      // Get recipients
      const recipients = await reportSchedulerService.getScheduleRecipients(schedule.id);

      // Send email to recipients
      const emailRecipients = await this.resolveRecipients(recipients);
      
      if (emailRecipients.length > 0) {
        await reportEmailService.sendReportEmail({
          recipients: emailRecipients,
          subject: `Scheduled Report: ${report.name}`,
          reportName: report.name,
          reportUrl: fileUrl,
          format: schedule.format,
          generatedAt: new Date(),
        });
      }

      // Update queue item to completed
      const endTime = Date.now();
      await reportSchedulerService.updateQueueItem(queueItem.id, {
        status: 'completed',
        file_url: fileUrl,
        file_size_bytes: fileSizeBytes,
        processing_completed_at: new Date().toISOString(),
      });

      // Archive the report
      await reportSchedulerService.archiveReport(
        queueItem.id,
        fileUrl,
        fileSizeBytes,
        endTime - startTime,
        reportData.rows.length,
        emailRecipients
      );

      // Update schedule's last run and next run times
      await this.updateScheduleRunTimes(schedule);

      console.log(`Schedule executed successfully: ${schedule.name}`);
    } catch (error) {
      console.error(`Error executing schedule ${schedule.id}:`, error);

      // Update queue item to failed
      const queueItems = await reportSchedulerService.getQueueItems(schedule.company_id);
      const failedItem = queueItems.find(
        item => item.schedule_id === schedule.id && item.status === 'processing'
      );

      if (failedItem) {
        await reportSchedulerService.updateQueueItem(failedItem.id, {
          status: 'failed',
          error_message: error instanceof Error ? error.message : 'Unknown error',
          processing_completed_at: new Date().toISOString(),
        });
      }

      throw error;
    }
  }

  /**
   * Upload file to storage
   */
  private async uploadFile(
    buffer: Buffer,
    filename: string,
    contentType: string,
    companyId: string
  ): Promise<{ url: string; path: string }> {
    const path = `reports/${companyId}/${filename}`;

    const { data, error } = await supabase.storage
      .from('report-files')
      .upload(path, buffer, {
        contentType,
        upsert: false,
      });

    if (error) throw error;

    const { data: urlData } = supabase.storage
      .from('report-files')
      .getPublicUrl(path);

    return {
      url: urlData.publicUrl,
      path: data.path,
    };
  }

  /**
   * Resolve recipients from schedule recipients
   */
  private async resolveRecipients(scheduleRecipients: any[]): Promise<any[]> {
    const resolved: any[] = [];

    for (const recipient of scheduleRecipients) {
      if (recipient.recipient_type === 'email') {
        resolved.push({
          email: recipient.recipient_value,
          type: 'to',
        });
      } else if (recipient.recipient_type === 'user') {
        // Fetch user email from database
        const { data: user } = await supabase
          .from('profiles')
          .select('email, full_name')
          .eq('id', recipient.recipient_value)
          .single();

        if (user) {
          resolved.push({
            email: user.email,
            name: user.full_name,
            type: 'to',
          });
        }
      } else if (recipient.recipient_type === 'distribution_list') {
        // Fetch distribution list
        const list = await reportSchedulerService.getDistributionList(recipient.recipient_value);
        if (list && list.recipients) {
          resolved.push(...list.recipients);
        }
      }
    }

    return resolved;
  }

  /**
   * Update schedule run times
   */
  private async updateScheduleRunTimes(schedule: ReportSchedule): Promise<void> {
    const now = new Date();
    const nextRun = this.calculateNextRun(schedule, now);

    await reportSchedulerService.updateSchedule(schedule.id, {
      last_run_at: now.toISOString(),
      next_run_at: nextRun.toISOString(),
    });
  }

  /**
   * Calculate next run time based on frequency
   */
  private calculateNextRun(schedule: ReportSchedule, from: Date): Date {
    const next = new Date(from);

    switch (schedule.frequency) {
      case 'once':
        // One-time schedules don't have a next run
        return new Date('9999-12-31');

      case 'daily':
        next.setDate(next.getDate() + 1);
        break;

      case 'weekly':
        next.setDate(next.getDate() + 7);
        break;

      case 'monthly':
        next.setMonth(next.getMonth() + 1);
        break;

      case 'quarterly':
        next.setMonth(next.getMonth() + 3);
        break;

      case 'yearly':
        next.setFullYear(next.getFullYear() + 1);
        break;
    }

    // Set the time from schedule
    const [hours, minutes] = schedule.schedule_time.split(':');
    next.setHours(parseInt(hours), parseInt(minutes), 0, 0);

    return next;
  }
}

// Export singleton instance
export const scheduleWorkerService = new ScheduleWorkerService();
