# Job Queue System - Quick Start Guide

## Overview

The Job Queue System enables asynchronous processing of heavy operations like report generation, bulk imports/exports, email batches, and backups.

## Installation

### 1. Run Database Migration

```bash
# Apply the job queue migration
psql -h your-db-host -U your-user -d your-database -f sql/job_queue_migration.sql
```

Or use Supabase SQL Editor to run the contents of `sql/job_queue_migration.sql`.

### 2. Verify Tables Created

Check that these tables exist:
- `job_queue`
- `job_progress`

## Basic Usage

### Creating a Job

```typescript
import { jobQueueService } from '@/lib/services/job-queue'

// Example: Create a report generation job
const job = await jobQueueService.createJob({
  company_id: user.company_id,
  job_type: 'report_generation',
  payload: {
    reportType: 'sales_summary',
    parameters: {
      dateFrom: '2024-01-01',
      dateTo: '2024-12-31'
    }
  },
  priority: 'normal',
  created_by: user.id
})

console.log('Job created with ID:', job.id)
```

### Monitoring a Job

```typescript
// Check job status
const job = await jobQueueService.getJob(jobId)
console.log('Status:', job.status)

// Get progress (for running jobs)
const progress = await jobQueueService.getJobProgress(jobId)
console.log('Progress:', progress?.progress_percentage + '%')
```

### Real-time Updates

```typescript
// Subscribe to job updates
const subscription = jobQueueService.subscribeToJob(jobId, (updatedJob) => {
  console.log('Job status changed to:', updatedJob.status)
  
  if (updatedJob.status === 'completed') {
    console.log('Result:', updatedJob.result)
  }
})

// Don't forget to unsubscribe
subscription.unsubscribe()
```

## Common Job Types

### 1. Report Generation

```typescript
await jobQueueService.createJob({
  company_id: user.company_id,
  job_type: 'report_generation',
  payload: {
    reportType: 'inventory_valuation',
    format: 'pdf',
    parameters: { warehouseId: 'warehouse-uuid' }
  },
  priority: 'high',
  created_by: user.id
})
```

### 2. Bulk Import

```typescript
await jobQueueService.createJob({
  company_id: user.company_id,
  job_type: 'bulk_import',
  payload: {
    fileUrl: 'https://storage.example.com/import.csv',
    entityType: 'products',
    mappings: {
      'SKU': 'sku',
      'Name': 'name',
      'Price': 'selling_price'
    }
  },
  created_by: user.id
})
```

### 3. Bulk Export

```typescript
await jobQueueService.createJob({
  company_id: user.company_id,
  job_type: 'bulk_export',
  payload: {
    entityType: 'customers',
    format: 'excel',
    filters: { status: 'active' }
  },
  created_by: user.id
})
```

### 4. Email Batch

```typescript
await jobQueueService.createJob({
  company_id: user.company_id,
  job_type: 'email_batch',
  payload: {
    template: 'invoice_reminder',
    recipients: ['customer1@example.com', 'customer2@example.com'],
    data: { dueDate: '2024-12-31' }
  },
  created_by: user.id
})
```

### 5. Scheduled Backup

```typescript
await jobQueueService.createJob({
  company_id: user.company_id,
  job_type: 'backup',
  payload: {
    backupType: 'full',
    includeFiles: true
  },
  scheduled_at: '2024-12-31T23:00:00Z', // Run at specific time
  priority: 'high',
  created_by: user.id
})
```

## Setting Up Job Processing

### Option 1: API Route (Recommended for Vercel/Serverless)

Create `app/api/jobs/process/route.ts`:

```typescript
import { NextResponse } from 'next/server'
import { jobQueueService } from '@/lib/services/job-queue'
import { handleReportGeneration, handleBulkImport, handleBulkExport } from '@/lib/services/job-processor'

export async function POST(request: Request) {
  try {
    // Get next job
    const job = await jobQueueService.getNextJob()
    
    if (!job) {
      return NextResponse.json({ message: 'No jobs to process' })
    }

    // Mark as processing
    await jobQueueService.updateJobStatus(job.id, 'processing')

    // Process based on type
    let result
    switch (job.job_type) {
      case 'report_generation':
        result = await handleReportGeneration(job)
        break
      case 'bulk_import':
        result = await handleBulkImport(job)
        break
      case 'bulk_export':
        result = await handleBulkExport(job)
        break
      default:
        throw new Error(`Unknown job type: ${job.job_type}`)
    }

    // Mark as completed
    await jobQueueService.updateJobStatus(job.id, 'completed', { result })

    return NextResponse.json({ success: true, jobId: job.id })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
```

Then set up a cron job to call this endpoint:
```bash
# Using cron (Linux/Mac)
*/5 * * * * curl -X POST https://your-app.com/api/jobs/process

# Or use Vercel Cron Jobs in vercel.json
{
  "crons": [{
    "path": "/api/jobs/process",
    "schedule": "*/5 * * * *"
  }]
}
```

### Option 2: Background Worker (For dedicated servers)

Create `scripts/job-worker.ts`:

```typescript
import { jobProcessor, initializeJobProcessor } from '@/lib/services/job-processor'

// Initialize handlers
initializeJobProcessor()

// Start processing
jobProcessor.start(5000) // Poll every 5 seconds

console.log('Job worker started')

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('Shutting down job worker...')
  jobProcessor.stop()
  process.exit(0)
})
```

Run with:
```bash
ts-node scripts/job-worker.ts
```

## Monitoring Jobs

### Web Interface

Navigate to `/settings/jobs` to view:
- Job statistics (total, completed, failed, success rate)
- List of all jobs with status and progress
- Filter by status and job type
- Retry failed jobs
- Cancel pending jobs
- View job details and results

### Programmatic Monitoring

```typescript
// Get job statistics
const stats = await jobQueueService.getJobStats(companyId)
console.log('Total jobs:', stats.total)
console.log('Success rate:', stats.success_rate + '%')

// Get failed jobs
const failedJobs = await jobQueueService.getJobs({
  company_id: companyId,
  status: 'failed'
})

// Retry failed jobs
for (const job of failedJobs) {
  if (job.retry_count < job.max_retries) {
    await jobQueueService.retryJob(job.id)
  }
}
```

## Implementing Custom Job Handlers

### 1. Define Your Handler

```typescript
// lib/services/my-custom-handler.ts
import { Job } from '@/lib/services/job-queue'
import { jobQueueService } from '@/lib/services/job-queue'

export async function handleMyCustomJob(job: Job): Promise<any> {
  const { param1, param2 } = job.payload

  // Step 1
  await jobQueueService.updateJobProgress(job.id, 25, 'Step 1: Initializing')
  const data = await fetchData(param1)

  // Step 2
  await jobQueueService.updateJobProgress(job.id, 50, 'Step 2: Processing')
  const processed = await processData(data, param2)

  // Step 3
  await jobQueueService.updateJobProgress(job.id, 75, 'Step 3: Saving results')
  await saveResults(processed)

  // Complete
  await jobQueueService.updateJobProgress(job.id, 100, 'Completed')

  return {
    recordsProcessed: processed.length,
    completedAt: new Date().toISOString()
  }
}
```

### 2. Register the Handler

```typescript
import { jobProcessor } from '@/lib/services/job-processor'
import { handleMyCustomJob } from './my-custom-handler'

jobProcessor.registerHandler('my_custom_job', handleMyCustomJob)
```

### 3. Add Job Type to Database

```sql
-- Update the job_type constraint
ALTER TABLE job_queue DROP CONSTRAINT valid_job_type;
ALTER TABLE job_queue ADD CONSTRAINT valid_job_type CHECK (job_type IN (
  'report_generation',
  'bulk_import',
  'bulk_export',
  'email_batch',
  'backup',
  'data_sync',
  'inventory_calculation',
  'payroll_processing',
  'invoice_generation',
  'my_custom_job'  -- Add your custom type
));
```

## Maintenance

### Clean Up Old Jobs

```typescript
// Delete completed jobs older than 30 days
const deletedCount = await jobQueueService.cleanupOldJobs(30)
console.log(`Cleaned up ${deletedCount} old jobs`)
```

Set up a scheduled job to run this regularly:

```typescript
// Create a cleanup job that runs daily
await jobQueueService.createJob({
  company_id: 'system',
  job_type: 'maintenance',
  payload: { action: 'cleanup_old_jobs', daysToKeep: 30 },
  scheduled_at: '2024-12-31T00:00:00Z',
  priority: 'low',
  created_by: 'system'
})
```

## Troubleshooting

### Jobs Stuck in "Processing"

If a job gets stuck (e.g., worker crashed), manually update it:

```sql
-- Reset stuck jobs (processing for more than 1 hour)
UPDATE job_queue
SET status = 'failed',
    error = 'Job timed out'
WHERE status = 'processing'
  AND started_at < NOW() - INTERVAL '1 hour';
```

### High Failure Rate

1. Check error messages in job details
2. Review job handler implementation
3. Verify external service availability
4. Check database connection and permissions

### Slow Processing

1. Increase polling frequency
2. Optimize job handler logic
3. Add database indexes
4. Scale horizontally with multiple workers

## Best Practices

1. **Set Appropriate Priorities**: Reserve 'urgent' for truly critical jobs
2. **Update Progress Regularly**: Keep users informed during long operations
3. **Handle Errors Gracefully**: Provide clear error messages
4. **Use Transactions**: Ensure data consistency in job handlers
5. **Monitor Job Queue**: Set up alerts for high failure rates
6. **Clean Up Regularly**: Remove old completed jobs
7. **Test Handlers**: Ensure they can recover from failures
8. **Log Important Events**: Use console.log or proper logging

## Next Steps

- Review the full documentation in `lib/services/JOB_QUEUE_README.md`
- Implement custom job handlers for your specific needs
- Set up monitoring and alerting
- Configure automated cleanup
- Integrate with your existing workflows

## Support

For issues or questions:
1. Check the full documentation
2. Review error messages in job details
3. Check database logs
4. Verify RLS policies and permissions
