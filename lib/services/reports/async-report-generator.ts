// @ts-nocheck
/**
 * Async Report Generator Service
 * 
 * Handles asynchronous generation of large reports with progress tracking
 * Requirements: 16.5
 */

import { jobQueueService, JobType } from '../job-queue'
import { reportService, ReportExecutionParams, ReportResult } from './report-service'
import { reportExportService } from './report-export'
import { createClient } from '@/lib/supabase'
import { sendEmail } from '@/lib/services/email-sender'

export interface AsyncReportRequest {
  reportId: string
  reportName: string
  parameters: Record<string, any>
  filters?: any
  companyId: string
  userId: string
  format: 'json' | 'csv' | 'excel' | 'pdf'
  emailOnComplete?: boolean
  emailTo?: string
}

export interface AsyncReportStatus {
  jobId: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  progress: number
  message?: string
  downloadUrl?: string
  error?: string
  createdAt: Date
  completedAt?: Date
}

export class AsyncReportGenerator {
  private supabase = createClient()

  /**
   * Queue a report for async generation
   */
  async queueReport(request: AsyncReportRequest): Promise<string> {
    // Create job in queue
    const job = await jobQueueService.createJob({
      company_id: request.companyId,
      job_type: 'report_generation' as JobType,
      payload: {
        reportId: request.reportId,
        reportName: request.reportName,
        parameters: request.parameters,
        filters: request.filters,
        format: request.format,
        emailOnComplete: request.emailOnComplete,
        emailTo: request.emailTo,
        userId: request.userId
      },
      priority: 'normal',
      max_retries: 2,
      created_by: request.userId
    })

    return job.id
  }

  /**
   * Process a report generation job
   * This would typically be called by a background worker
   */
  async processReportJob(jobId: string): Promise<void> {
    try {
      // Update job status to processing
      await jobQueueService.updateJobStatus(jobId, 'processing')
      await jobQueueService.updateJobProgress(jobId, 0, 'Starting report generation...')

      // Get job details
      const job = await jobQueueService.getJob(jobId)
      if (!job) throw new Error('Job not found')

      const payload = job.payload

      // Step 1: Execute report query (30% progress)
      await jobQueueService.updateJobProgress(
        jobId,
        10,
        'Executing report query...',
        '1',
        '4'
      )

      const reportResult = await reportService.executeReport({
        reportId: payload.reportId,
        parameters: payload.parameters,
        filters: payload.filters,
        companyId: job.company_id,
        format: 'json'
      })

      await jobQueueService.updateJobProgress(
        jobId,
        40,
        `Processing ${reportResult.totalRows} rows...`,
        '2',
        '4'
      )

      // Step 2: Format and export report (60% progress)
      let downloadUrl: string | undefined
      let fileBuffer: Buffer | undefined

      if (payload.format !== 'json') {
        await jobQueueService.updateJobProgress(
          jobId,
          60,
          `Generating ${payload.format.toUpperCase()} file...`,
          '3',
          '4'
        )

        if (payload.format === 'csv') {
          fileBuffer = await reportExportService.exportToCSV(reportResult)
        } else if (payload.format === 'excel') {
          fileBuffer = await reportExportService.exportToExcel(reportResult)
        } else if (payload.format === 'pdf') {
          fileBuffer = await reportExportService.exportToPDF(reportResult)
        }

        // Upload file to storage
        if (fileBuffer) {
          const fileName = `reports/${job.company_id}/${jobId}.${payload.format}`
          const { data, error } = await this.supabase.storage
            .from('report-files')
            .upload(fileName, fileBuffer, {
              contentType: this.getContentType(payload.format),
              upsert: true
            })

          if (error) throw error

          // Get public URL
          const { data: urlData } = this.supabase.storage
            .from('report-files')
            .getPublicUrl(fileName)

          downloadUrl = urlData.publicUrl
        }
      }

      await jobQueueService.updateJobProgress(
        jobId,
        80,
        'Finalizing report...',
        '4',
        '4'
      )

      // Step 3: Send email notification if requested
      // The report itself is done; record honestly whether the email went.
      let emailSent: boolean | undefined
      let emailError: string | undefined
      if (payload.emailOnComplete && payload.emailTo) {
        try {
          await this.sendReportEmail(
            payload.emailTo,
            payload.reportName,
            downloadUrl,
            reportResult
          )
          emailSent = true
        } catch (emailErr: any) {
          emailSent = false
          emailError = emailErr?.message || 'Email not sent'
          console.error('Report email not sent:', emailError)
        }
      }

      // Step 4: Complete job
      await jobQueueService.updateJobProgress(jobId, 100, 'Report generation completed')
      await jobQueueService.updateJobStatus(jobId, 'completed', {
        result: {
          downloadUrl,
          totalRows: reportResult.totalRows,
          format: payload.format,
          generatedAt: new Date().toISOString(),
          ...(emailSent !== undefined ? { emailSent, emailError } : {})
        }
      })

    } catch (error: any) {
      console.error('Error processing report job:', error)
      await jobQueueService.updateJobStatus(jobId, 'failed', {
        error: error.message || 'Report generation failed'
      })
      throw error
    }
  }

  /**
   * Get report generation status
   */
  async getReportStatus(jobId: string): Promise<AsyncReportStatus> {
    const job = await jobQueueService.getJob(jobId)
    if (!job) {
      throw new Error('Report job not found')
    }

    const progress = await jobQueueService.getJobProgress(jobId)

    return {
      jobId: job.id,
      status: job.status as any,
      progress: progress?.progress_percentage || 0,
      message: progress?.message,
      downloadUrl: job.result?.downloadUrl,
      error: job.error,
      createdAt: new Date(job.created_at),
      completedAt: job.completed_at ? new Date(job.completed_at) : undefined
    }
  }

  /**
   * Get user's report history
   */
  async getUserReportHistory(
    userId: string,
    companyId: string,
    limit = 20
  ): Promise<AsyncReportStatus[]> {
    const jobs = await jobQueueService.getJobs(
      {
        company_id: companyId,
        job_type: 'report_generation' as JobType,
        created_by: userId
      },
      limit
    )

    return Promise.all(
      jobs.map(job => this.getReportStatus(job.id))
    )
  }

  /**
   * Cancel a pending report generation
   */
  async cancelReport(jobId: string): Promise<void> {
    await jobQueueService.cancelJob(jobId)
  }

  /**
   * Delete old report files
   */
  async cleanupOldReports(daysToKeep = 7): Promise<number> {
    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep)

    // Get old completed jobs
    const jobs = await jobQueueService.getJobs({
      job_type: 'report_generation' as JobType,
      status: 'completed',
      date_to: cutoffDate.toISOString()
    }, 1000)

    let deletedCount = 0

    for (const job of jobs) {
      if (job.result?.downloadUrl) {
        try {
          // Extract file path from URL
          const fileName = `reports/${job.company_id}/${job.id}.${job.payload.format}`
          await this.supabase.storage
            .from('report-files')
            .remove([fileName])
          deletedCount++
        } catch (error) {
          console.error('Error deleting report file:', error)
        }
      }
    }

    // Clean up old jobs from queue
    await jobQueueService.cleanupOldJobs(daysToKeep)

    return deletedCount
  }

  /**
   * Send email notification with report
   */
  private async sendReportEmail(
    emailTo: string,
    reportName: string,
    downloadUrl?: string,
    reportResult?: ReportResult
  ): Promise<void> {
    // Throws NotConfiguredError when no email provider is configured.
    const safeUrl = downloadUrl && /^https?:\/\//i.test(downloadUrl) ? downloadUrl : undefined
    await sendEmail({
      to: emailTo,
      subject: `Report Ready: ${reportName}`,
      text:
        `Your report "${reportName}" is ready` +
        (reportResult?.totalRows !== undefined ? ` (${reportResult.totalRows} rows)` : '') +
        '.\n' +
        (safeUrl ? `Download: ${safeUrl}\n` : 'Open the Reports page to download it.\n'),
    })
  }
  /**
   * Get content type for file format
   */
  private getContentType(format: string): string {
    const contentTypes: Record<string, string> = {
      csv: 'text/csv',
      excel: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      pdf: 'application/pdf',
      json: 'application/json'
    }
    return contentTypes[format] || 'application/octet-stream'
  }
}

export const asyncReportGenerator = new AsyncReportGenerator()
