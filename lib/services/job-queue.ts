// @ts-nocheck
/**
 * Job Queue Service
 * 
 * Handles asynchronous processing of heavy operations including:
 * - Report generation
 * - Bulk data imports/exports
 * - Email sending
 * - Backup operations
 * - Data synchronization
 * 
 * Requirements: 16.3 - Async processing for heavy operations
 */

import { createClient } from '@/lib/supabase'

export type JobType = 
  | 'report_generation'
  | 'bulk_import'
  | 'bulk_export'
  | 'email_batch'
  | 'backup'
  | 'data_sync'
  | 'inventory_calculation'
  | 'payroll_processing'
  | 'invoice_generation'

export type JobStatus = 
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'retrying'

export type JobPriority = 'low' | 'normal' | 'high' | 'urgent'

export interface Job {
  id: string
  company_id: string
  job_type: JobType
  status: JobStatus
  priority: JobPriority
  payload: Record<string, any>
  result?: Record<string, any>
  error?: string
  retry_count: number
  max_retries: number
  scheduled_at?: string
  started_at?: string
  completed_at?: string
  created_by: string
  created_at: string
  updated_at: string
}

export interface JobProgress {
  job_id: string
  progress_percentage: number
  current_step?: string
  total_steps?: number
  message?: string
  updated_at: string
}

export interface CreateJobParams {
  company_id: string
  job_type: JobType
  payload: Record<string, any>
  priority?: JobPriority
  max_retries?: number
  scheduled_at?: string
  created_by: string
}

export interface JobFilter {
  company_id?: string
  job_type?: JobType
  status?: JobStatus
  priority?: JobPriority
  created_by?: string
  date_from?: string
  date_to?: string
}

export class JobQueueService {
  private supabase = createClient()

  /**
   * Create a new job
   */
  async createJob(params: CreateJobParams): Promise<Job> {
    const { data, error } = await this.supabase
      .from('job_queue')
      .insert({
        company_id: params.company_id,
        job_type: params.job_type,
        status: params.scheduled_at ? 'pending' : 'pending',
        priority: params.priority || 'normal',
        payload: params.payload,
        retry_count: 0,
        max_retries: params.max_retries || 3,
        scheduled_at: params.scheduled_at,
        created_by: params.created_by
      })
      .select()
      .single()

    if (error) throw error
    return data
  }

  /**
   * Get job by ID
   */
  async getJob(jobId: string): Promise<Job | null> {
    const { data, error } = await this.supabase
      .from('job_queue')
      .select('*')
      .eq('id', jobId)
      .single()

    if (error) {
      if (error.code === 'PGRST116') return null
      throw error
    }
    return data
  }

  /**
   * Get jobs with filters
   */
  async getJobs(filter: JobFilter = {}, limit = 50, offset = 0): Promise<Job[]> {
    let query = this.supabase
      .from('job_queue')
      .select('*')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (filter.company_id) {
      query = query.eq('company_id', filter.company_id)
    }
    if (filter.job_type) {
      query = query.eq('job_type', filter.job_type)
    }
    if (filter.status) {
      query = query.eq('status', filter.status)
    }
    if (filter.priority) {
      query = query.eq('priority', filter.priority)
    }
    if (filter.created_by) {
      query = query.eq('created_by', filter.created_by)
    }
    if (filter.date_from) {
      query = query.gte('created_at', filter.date_from)
    }
    if (filter.date_to) {
      query = query.lte('created_at', filter.date_to)
    }

    const { data, error } = await query

    if (error) throw error
    return data || []
  }

  /**
   * Get next pending job to process
   */
  async getNextJob(): Promise<Job | null> {
    const now = new Date().toISOString()

    const { data, error } = await this.supabase
      .from('job_queue')
      .select('*')
      .eq('status', 'pending')
      .or(`scheduled_at.is.null,scheduled_at.lte.${now}`)
      .order('priority', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(1)
      .single()

    if (error) {
      if (error.code === 'PGRST116') return null
      throw error
    }
    return data
  }

  /**
   * Update job status
   */
  async updateJobStatus(
    jobId: string,
    status: JobStatus,
    updates: Partial<{
      result: Record<string, any>
      error: string
      retry_count: number
      started_at: string
      completed_at: string
    }> = {}
  ): Promise<Job> {
    const updateData: any = {
      status,
      updated_at: new Date().toISOString(),
      ...updates
    }

    if (status === 'processing' && !updates.started_at) {
      updateData.started_at = new Date().toISOString()
    }

    if ((status === 'completed' || status === 'failed') && !updates.completed_at) {
      updateData.completed_at = new Date().toISOString()
    }

    const { data, error } = await this.supabase
      .from('job_queue')
      .update(updateData)
      .eq('id', jobId)
      .select()
      .single()

    if (error) throw error
    return data
  }

  /**
   * Update job progress
   */
  async updateJobProgress(
    jobId: string,
    progress: number,
    message?: string,
    currentStep?: string,
    totalSteps?: number
  ): Promise<void> {
    const { error } = await this.supabase
      .from('job_progress')
      .upsert({
        job_id: jobId,
        progress_percentage: Math.min(100, Math.max(0, progress)),
        message,
        current_step: currentStep,
        total_steps: totalSteps,
        updated_at: new Date().toISOString()
      })

    if (error) throw error
  }

  /**
   * Get job progress
   */
  async getJobProgress(jobId: string): Promise<JobProgress | null> {
    const { data, error } = await this.supabase
      .from('job_progress')
      .select('*')
      .eq('job_id', jobId)
      .single()

    if (error) {
      if (error.code === 'PGRST116') return null
      throw error
    }
    return data
  }

  /**
   * Retry a failed job
   */
  async retryJob(jobId: string): Promise<Job> {
    const job = await this.getJob(jobId)
    if (!job) throw new Error('Job not found')

    if (job.retry_count >= job.max_retries) {
      throw new Error('Maximum retry attempts reached')
    }

    return await this.updateJobStatus(jobId, 'pending', {
      retry_count: job.retry_count + 1,
      error: undefined
    })
  }

  /**
   * Cancel a job
   */
  async cancelJob(jobId: string): Promise<Job> {
    const job = await this.getJob(jobId)
    if (!job) throw new Error('Job not found')

    if (job.status === 'processing') {
      throw new Error('Cannot cancel a job that is currently processing')
    }

    return await this.updateJobStatus(jobId, 'cancelled')
  }

  /**
   * Delete old completed jobs
   */
  async cleanupOldJobs(daysToKeep = 30): Promise<number> {
    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep)

    const { data, error } = await this.supabase
      .from('job_queue')
      .delete()
      .in('status', ['completed', 'cancelled'])
      .lt('completed_at', cutoffDate.toISOString())
      .select('id')

    if (error) throw error
    return data?.length || 0
  }

  /**
   * Get job statistics
   */
  async getJobStats(companyId: string, dateFrom?: string, dateTo?: string) {
    let query = this.supabase
      .from('job_queue')
      .select('status, job_type, count')
      .eq('company_id', companyId)

    if (dateFrom) {
      query = query.gte('created_at', dateFrom)
    }
    if (dateTo) {
      query = query.lte('created_at', dateTo)
    }

    const { data, error } = await query

    if (error) throw error

    // Aggregate statistics
    const stats = {
      total: 0,
      by_status: {} as Record<JobStatus, number>,
      by_type: {} as Record<JobType, number>,
      success_rate: 0
    }

    data?.forEach((row: any) => {
      stats.total += row.count
      stats.by_status[row.status as JobStatus] = (stats.by_status[row.status as JobStatus] || 0) + row.count
      stats.by_type[row.job_type as JobType] = (stats.by_type[row.job_type as JobType] || 0) + row.count
    })

    const completed = stats.by_status.completed || 0
    const failed = stats.by_status.failed || 0
    stats.success_rate = completed + failed > 0 ? (completed / (completed + failed)) * 100 : 0

    return stats
  }

  /**
   * Subscribe to job status changes
   */
  subscribeToJob(jobId: string, callback: (job: Job) => void) {
    return this.supabase
      .channel(`job:${jobId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'job_queue',
          filter: `id=eq.${jobId}`
        },
        (payload) => {
          callback(payload.new as Job)
        }
      )
      .subscribe()
  }

  /**
   * Subscribe to job progress changes
   */
  subscribeToJobProgress(jobId: string, callback: (progress: JobProgress) => void) {
    return this.supabase
      .channel(`job_progress:${jobId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'job_progress',
          filter: `job_id=eq.${jobId}`
        },
        (payload) => {
          callback(payload.new as JobProgress)
        }
      )
      .subscribe()
  }
}

export const jobQueueService = new JobQueueService()
