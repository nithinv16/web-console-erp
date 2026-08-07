// @ts-nocheck
/**
 * Report Scheduler Service
 * 
 * Provides report scheduling and distribution capabilities including:
 * - Scheduled report configuration
 * - Email distribution lists
 * - Report generation queue
 * - Report history and archiving
 * 
 * Requirements: 11.7, 11.8, 20.8
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// ============================================================================
// Types and Interfaces
// ============================================================================

export type ScheduleFrequency = 'once' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export type ReportFormat = 'pdf' | 'excel' | 'csv' | 'json';

export type QueueStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export type RecipientType = 'email' | 'user' | 'distribution_list';

export interface ReportSchedule {
  id: string;
  company_id: string;
  report_id: string;
  name: string;
  description?: string;
  frequency: ScheduleFrequency;
  schedule_time: string; // HH:MM:SS format
  schedule_day_of_week?: number; // 0-6, 0 = Sunday
  schedule_day_of_month?: number; // 1-31
  schedule_month?: number; // 1-12
  schedule_date?: string; // For 'once' frequency
  timezone: string;
  format: ReportFormat;
  parameters: Record<string, any>;
  is_active: boolean;
  last_run_at?: string;
  next_run_at?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface DistributionList {
  id: string;
  company_id: string;
  name: string;
  description?: string;
  recipients: Recipient[];
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Recipient {
  email: string;
  name?: string;
  type: 'to' | 'cc' | 'bcc';
}

export interface ScheduleRecipient {
  id: string;
  schedule_id: string;
  recipient_type: RecipientType;
  recipient_value: string; // Email, user_id, or distribution_list_id
  created_at: string;
}

export interface ReportQueueItem {
  id: string;
  schedule_id?: string;
  report_id: string;
  company_id: string;
  requested_by: string;
  format: ReportFormat;
  parameters: Record<string, any>;
  status: QueueStatus;
  priority: number; // 1-10, 1 = highest
  file_url?: string;
  file_size_bytes?: number;
  error_message?: string;
  processing_started_at?: string;
  processing_completed_at?: string;
  expires_at?: string;
  created_at: string;
}

export interface ReportHistoryItem {
  id: string;
  schedule_id?: string;
  report_id: string;
  company_id: string;
  report_name: string;
  format: ReportFormat;
  file_url: string;
  file_size_bytes?: number;
  generated_by?: string;
  generation_time_ms?: number;
  row_count?: number;
  parameters?: Record<string, any>;
  recipients?: any[];
  sent_at?: string;
  archived_at: string;
  expires_at?: string;
}

export interface ScheduleWithDetails extends ReportSchedule {
  report_name?: string;
  recipients?: ScheduleRecipient[];
  recipient_count?: number;
}

export interface QueueStatistics {
  pending: number;
  processing: number;
  completed_today: number;
  failed_today: number;
  avg_processing_time_ms: number;
}

// ============================================================================
// Report Scheduler Service Class
// ============================================================================

export class ReportSchedulerService {
  /**
   * Create a new report schedule
   * Requirement 11.7: Add scheduled report configuration
   */
  async createSchedule(
    schedule: Omit<ReportSchedule, 'id' | 'created_at' | 'updated_at' | 'last_run_at' | 'next_run_at'>
  ): Promise<ReportSchedule> {
    try {
      const { data, error } = await supabase
        .from('report_schedules')
        .insert({
          company_id: schedule.company_id,
          report_id: schedule.report_id,
          name: schedule.name,
          description: schedule.description,
          frequency: schedule.frequency,
          schedule_time: schedule.schedule_time,
          schedule_day_of_week: schedule.schedule_day_of_week,
          schedule_day_of_month: schedule.schedule_day_of_month,
          schedule_month: schedule.schedule_month,
          schedule_date: schedule.schedule_date,
          timezone: schedule.timezone,
          format: schedule.format,
          parameters: schedule.parameters,
          is_active: schedule.is_active,
          created_by: schedule.created_by,
        })
        .select()
        .single();

      if (error) throw error;

      return data as ReportSchedule;
    } catch (error) {
      console.error('Error creating schedule:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create report schedule',
        { originalError: error }
      );
    }
  }

  /**
   * Update an existing schedule
   */
  async updateSchedule(
    scheduleId: string,
    updates: Partial<ReportSchedule>
  ): Promise<ReportSchedule> {
    try {
      const { data, error } = await supabase
        .from('report_schedules')
        .update(updates)
        .eq('id', scheduleId)
        .select()
        .single();

      if (error) throw error;

      return data as ReportSchedule;
    } catch (error) {
      console.error('Error updating schedule:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update report schedule',
        { originalError: error }
      );
    }
  }

  /**
   * Delete a schedule
   */
  async deleteSchedule(scheduleId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('report_schedules')
        .delete()
        .eq('id', scheduleId);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting schedule:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete report schedule',
        { originalError: error }
      );
    }
  }

  /**
   * Get schedules for a company
   */
  async getSchedules(companyId: string, activeOnly: boolean = false): Promise<ScheduleWithDetails[]> {
    try {
      let query = supabase
        .from('report_schedules')
        .select(`
          *,
          custom_reports!inner(name)
        `)
        .eq('company_id', companyId);

      if (activeOnly) {
        query = query.eq('is_active', true);
      }

      const { data, error } = await query.order('created_at', { ascending: false });

      if (error) throw error;

      // Get recipient counts for each schedule
      const schedules = await Promise.all(
        (data || []).map(async (schedule: any) => {
          const { count } = await supabase
            .from('schedule_recipients')
            .select('*', { count: 'exact', head: true })
            .eq('schedule_id', schedule.id);

          return {
            ...schedule,
            report_name: schedule.custom_reports?.name,
            recipient_count: count || 0,
          };
        })
      );

      return schedules as ScheduleWithDetails[];
    } catch (error) {
      console.error('Error fetching schedules:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch report schedules',
        { originalError: error }
      );
    }
  }

  /**
   * Get a single schedule by ID
   */
  async getSchedule(scheduleId: string): Promise<ScheduleWithDetails> {
    try {
      const { data: schedule, error: scheduleError } = await supabase
        .from('report_schedules')
        .select(`
          *,
          custom_reports!inner(name)
        `)
        .eq('id', scheduleId)
        .single();

      if (scheduleError) throw scheduleError;

      // Get recipients
      const { data: recipients, error: recipientsError } = await supabase
        .from('schedule_recipients')
        .select('*')
        .eq('schedule_id', scheduleId);

      if (recipientsError) throw recipientsError;

      return {
        ...schedule,
        report_name: schedule.custom_reports?.name,
        recipients: recipients as ScheduleRecipient[],
        recipient_count: recipients?.length || 0,
      } as ScheduleWithDetails;
    } catch (error) {
      console.error('Error fetching schedule:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch report schedule',
        { originalError: error }
      );
    }
  }

  /**
   * Toggle schedule active status
   */
  async toggleSchedule(scheduleId: string, isActive: boolean): Promise<ReportSchedule> {
    return this.updateSchedule(scheduleId, { is_active: isActive });
  }

  /**
   * Add recipients to a schedule
   * Requirement 11.7: Create email distribution lists
   */
  async addScheduleRecipients(
    scheduleId: string,
    recipients: Array<{ type: RecipientType; value: string }>
  ): Promise<ScheduleRecipient[]> {
    try {
      const { data, error } = await supabase
        .from('schedule_recipients')
        .insert(
          recipients.map(r => ({
            schedule_id: scheduleId,
            recipient_type: r.type,
            recipient_value: r.value,
          }))
        )
        .select();

      if (error) throw error;

      return data as ScheduleRecipient[];
    } catch (error) {
      console.error('Error adding schedule recipients:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to add schedule recipients',
        { originalError: error }
      );
    }
  }

  /**
   * Remove a recipient from a schedule
   */
  async removeScheduleRecipient(recipientId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('schedule_recipients')
        .delete()
        .eq('id', recipientId);

      if (error) throw error;
    } catch (error) {
      console.error('Error removing schedule recipient:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to remove schedule recipient',
        { originalError: error }
      );
    }
  }

  /**
   * Get recipients for a schedule
   */
  async getScheduleRecipients(scheduleId: string): Promise<ScheduleRecipient[]> {
    try {
      const { data, error } = await supabase
        .from('schedule_recipients')
        .select('*')
        .eq('schedule_id', scheduleId);

      if (error) throw error;

      return data as ScheduleRecipient[];
    } catch (error) {
      console.error('Error fetching schedule recipients:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch schedule recipients',
        { originalError: error }
      );
    }
  }

  /**
   * Create a distribution list
   * Requirement 11.7: Create email distribution lists
   */
  async createDistributionList(
    list: Omit<DistributionList, 'id' | 'created_at' | 'updated_at'>
  ): Promise<DistributionList> {
    try {
      const { data, error } = await supabase
        .from('distribution_lists')
        .insert({
          company_id: list.company_id,
          name: list.name,
          description: list.description,
          recipients: list.recipients,
          created_by: list.created_by,
        })
        .select()
        .single();

      if (error) throw error;

      return data as DistributionList;
    } catch (error) {
      console.error('Error creating distribution list:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create distribution list',
        { originalError: error }
      );
    }
  }

  /**
   * Update a distribution list
   */
  async updateDistributionList(
    listId: string,
    updates: Partial<DistributionList>
  ): Promise<DistributionList> {
    try {
      const { data, error } = await supabase
        .from('distribution_lists')
        .update(updates)
        .eq('id', listId)
        .select()
        .single();

      if (error) throw error;

      return data as DistributionList;
    } catch (error) {
      console.error('Error updating distribution list:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update distribution list',
        { originalError: error }
      );
    }
  }

  /**
   * Delete a distribution list
   */
  async deleteDistributionList(listId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('distribution_lists')
        .delete()
        .eq('id', listId);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting distribution list:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete distribution list',
        { originalError: error }
      );
    }
  }

  /**
   * Get distribution lists for a company
   */
  async getDistributionLists(companyId: string): Promise<DistributionList[]> {
    try {
      const { data, error } = await supabase
        .from('distribution_lists')
        .select('*')
        .eq('company_id', companyId)
        .order('name');

      if (error) throw error;

      return data as DistributionList[];
    } catch (error) {
      console.error('Error fetching distribution lists:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch distribution lists',
        { originalError: error }
      );
    }
  }

  /**
   * Get a single distribution list
   */
  async getDistributionList(listId: string): Promise<DistributionList> {
    try {
      const { data, error } = await supabase
        .from('distribution_lists')
        .select('*')
        .eq('id', listId)
        .single();

      if (error) throw error;

      return data as DistributionList;
    } catch (error) {
      console.error('Error fetching distribution list:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch distribution list',
        { originalError: error }
      );
    }
  }

  /**
   * Queue a report for generation
   * Requirement 11.7: Implement report generation queue
   */
  async queueReportGeneration(
    reportId: string,
    companyId: string,
    requestedBy: string,
    format: ReportFormat,
    parameters: Record<string, any> = {},
    scheduleId?: string,
    priority: number = 5
  ): Promise<ReportQueueItem> {
    try {
      const { data, error } = await supabase.rpc('queue_report_generation', {
        p_schedule_id: scheduleId || null,
        p_report_id: reportId,
        p_company_id: companyId,
        p_requested_by: requestedBy,
        p_format: format,
        p_parameters: parameters,
        p_priority: priority,
      });

      if (error) throw error;

      // Fetch the created queue item
      const { data: queueItem, error: fetchError } = await supabase
        .from('report_generation_queue')
        .select('*')
        .eq('id', data)
        .single();

      if (fetchError) throw fetchError;

      return queueItem as ReportQueueItem;
    } catch (error) {
      console.error('Error queueing report generation:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to queue report generation',
        { originalError: error }
      );
    }
  }

  /**
   * Get queue items for a company
   */
  async getQueueItems(
    companyId: string,
    status?: QueueStatus,
    limit: number = 50
  ): Promise<ReportQueueItem[]> {
    try {
      let query = supabase
        .from('report_generation_queue')
        .select('*')
        .eq('company_id', companyId)
        .order('priority')
        .order('created_at')
        .limit(limit);

      if (status) {
        query = query.eq('status', status);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as ReportQueueItem[];
    } catch (error) {
      console.error('Error fetching queue items:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch queue items',
        { originalError: error }
      );
    }
  }

  /**
   * Update queue item status
   */
  async updateQueueItem(
    queueId: string,
    updates: Partial<ReportQueueItem>
  ): Promise<ReportQueueItem> {
    try {
      const { data, error } = await supabase
        .from('report_generation_queue')
        .update(updates)
        .eq('id', queueId)
        .select()
        .single();

      if (error) throw error;

      return data as ReportQueueItem;
    } catch (error) {
      console.error('Error updating queue item:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update queue item',
        { originalError: error }
      );
    }
  }

  /**
   * Cancel a queued report
   */
  async cancelQueueItem(queueId: string): Promise<void> {
    await this.updateQueueItem(queueId, { status: 'cancelled' });
  }

  /**
   * Get queue statistics
   */
  async getQueueStatistics(companyId: string): Promise<QueueStatistics> {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const { data, error } = await supabase
        .from('report_generation_queue')
        .select('status, processing_started_at, processing_completed_at')
        .eq('company_id', companyId);

      if (error) throw error;

      const stats: QueueStatistics = {
        pending: 0,
        processing: 0,
        completed_today: 0,
        failed_today: 0,
        avg_processing_time_ms: 0,
      };

      let totalProcessingTime = 0;
      let completedCount = 0;

      (data || []).forEach((item: any) => {
        if (item.status === 'pending') stats.pending++;
        if (item.status === 'processing') stats.processing++;
        
        const completedAt = item.processing_completed_at ? new Date(item.processing_completed_at) : null;
        if (completedAt && completedAt >= today) {
          if (item.status === 'completed') stats.completed_today++;
          if (item.status === 'failed') stats.failed_today++;
        }

        if (item.status === 'completed' && item.processing_started_at && item.processing_completed_at) {
          const startTime = new Date(item.processing_started_at).getTime();
          const endTime = new Date(item.processing_completed_at).getTime();
          totalProcessingTime += (endTime - startTime);
          completedCount++;
        }
      });

      if (completedCount > 0) {
        stats.avg_processing_time_ms = Math.round(totalProcessingTime / completedCount);
      }

      return stats;
    } catch (error) {
      console.error('Error fetching queue statistics:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch queue statistics',
        { originalError: error }
      );
    }
  }

  /**
   * Get report history
   * Requirement 11.7: Add report history and archiving
   */
  async getReportHistory(
    companyId: string,
    filters?: {
      reportId?: string;
      scheduleId?: string;
      startDate?: string;
      endDate?: string;
    },
    limit: number = 100
  ): Promise<ReportHistoryItem[]> {
    try {
      let query = supabase
        .from('report_history')
        .select('*')
        .eq('company_id', companyId)
        .order('archived_at', { ascending: false })
        .limit(limit);

      if (filters?.reportId) {
        query = query.eq('report_id', filters.reportId);
      }

      if (filters?.scheduleId) {
        query = query.eq('schedule_id', filters.scheduleId);
      }

      if (filters?.startDate) {
        query = query.gte('archived_at', filters.startDate);
      }

      if (filters?.endDate) {
        query = query.lte('archived_at', filters.endDate);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as ReportHistoryItem[];
    } catch (error) {
      console.error('Error fetching report history:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch report history',
        { originalError: error }
      );
    }
  }

  /**
   * Archive a completed report
   * Requirement 11.7: Add report history and archiving
   */
  async archiveReport(
    queueId: string,
    fileUrl: string,
    fileSizeBytes: number,
    generationTimeMs: number,
    rowCount: number,
    recipients: any[]
  ): Promise<string> {
    try {
      const { data, error } = await supabase.rpc('archive_report', {
        p_queue_id: queueId,
        p_file_url: fileUrl,
        p_file_size_bytes: fileSizeBytes,
        p_generation_time_ms: generationTimeMs,
        p_row_count: rowCount,
        p_recipients: recipients,
      });

      if (error) throw error;

      return data as string;
    } catch (error) {
      console.error('Error archiving report:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to archive report',
        { originalError: error }
      );
    }
  }

  /**
   * Clean up expired reports
   */
  async cleanupExpiredReports(): Promise<number> {
    try {
      const { data, error } = await supabase.rpc('cleanup_expired_reports');

      if (error) throw error;

      return data as number;
    } catch (error) {
      console.error('Error cleaning up expired reports:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to cleanup expired reports',
        { originalError: error }
      );
    }
  }

  /**
   * Run a schedule immediately (manual trigger)
   */
  async runScheduleNow(scheduleId: string, userId: string): Promise<ReportQueueItem> {
    try {
      const schedule = await this.getSchedule(scheduleId);

      return await this.queueReportGeneration(
        schedule.report_id,
        schedule.company_id,
        userId,
        schedule.format,
        schedule.parameters,
        scheduleId,
        1 // High priority for manual runs
      );
    } catch (error) {
      console.error('Error running schedule:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to run schedule',
        { originalError: error }
      );
    }
  }

  /**
   * Get available timezones
   */
  getTimezones(): Array<{ value: string; label: string; offset: string }> {
    return [
      { value: 'UTC', label: 'UTC', offset: '+00:00' },
      { value: 'America/New_York', label: 'Eastern Time (US)', offset: '-05:00' },
      { value: 'America/Chicago', label: 'Central Time (US)', offset: '-06:00' },
      { value: 'America/Denver', label: 'Mountain Time (US)', offset: '-07:00' },
      { value: 'America/Los_Angeles', label: 'Pacific Time (US)', offset: '-08:00' },
      { value: 'Europe/London', label: 'London', offset: '+00:00' },
      { value: 'Europe/Paris', label: 'Paris', offset: '+01:00' },
      { value: 'Asia/Dubai', label: 'Dubai', offset: '+04:00' },
      { value: 'Asia/Kolkata', label: 'India Standard Time', offset: '+05:30' },
      { value: 'Asia/Singapore', label: 'Singapore', offset: '+08:00' },
      { value: 'Asia/Tokyo', label: 'Tokyo', offset: '+09:00' },
      { value: 'Australia/Sydney', label: 'Sydney', offset: '+10:00' },
    ];
  }

  /**
   * Get frequency options
   */
  getFrequencyOptions(): Array<{ value: ScheduleFrequency; label: string; description: string }> {
    return [
      { value: 'once', label: 'Once', description: 'Run once at a specific date and time' },
      { value: 'daily', label: 'Daily', description: 'Run every day at a specific time' },
      { value: 'weekly', label: 'Weekly', description: 'Run once a week on a specific day' },
      { value: 'monthly', label: 'Monthly', description: 'Run once a month on a specific day' },
      { value: 'quarterly', label: 'Quarterly', description: 'Run once every quarter' },
      { value: 'yearly', label: 'Yearly', description: 'Run once a year on a specific date' },
    ];
  }

  /**
   * Get format options
   */
  getFormatOptions(): Array<{ value: ReportFormat; label: string; icon: string }> {
    return [
      { value: 'pdf', label: 'PDF', icon: 'PictureAsPdf' },
      { value: 'excel', label: 'Excel', icon: 'TableChart' },
      { value: 'csv', label: 'CSV', icon: 'Description' },
      { value: 'json', label: 'JSON', icon: 'Code' },
    ];
  }

  /**
   * Validate schedule configuration
   */
  validateSchedule(schedule: Partial<ReportSchedule>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!schedule.name || schedule.name.trim().length === 0) {
      errors.push('Schedule name is required');
    }

    if (!schedule.report_id) {
      errors.push('Report is required');
    }

    if (!schedule.frequency) {
      errors.push('Frequency is required');
    }

    if (!schedule.schedule_time) {
      errors.push('Schedule time is required');
    }

    if (schedule.frequency === 'once' && !schedule.schedule_date) {
      errors.push('Schedule date is required for one-time schedules');
    }

    if (schedule.frequency === 'weekly' && (schedule.schedule_day_of_week === undefined || schedule.schedule_day_of_week === null)) {
      errors.push('Day of week is required for weekly schedules');
    }

    if (['monthly', 'quarterly', 'yearly'].includes(schedule.frequency!) && !schedule.schedule_day_of_month) {
      errors.push('Day of month is required for monthly/quarterly/yearly schedules');
    }

    if (schedule.frequency === 'yearly' && !schedule.schedule_month) {
      errors.push('Month is required for yearly schedules');
    }

    if (!schedule.format) {
      errors.push('Report format is required');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}

// Export singleton instance
export const reportSchedulerService = new ReportSchedulerService();
