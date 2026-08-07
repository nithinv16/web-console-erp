# Job Queue System

## Overview

The Job Queue System provides asynchronous processing capabilities for heavy operations in the ERP system. It allows long-running tasks to be executed in the background without blocking the user interface or API requests.

## Features

- **Asynchronous Processing**: Execute heavy operations in the background
- **Job Scheduling**: Schedule jobs to run at specific times
- **Priority Queue**: Process high-priority jobs first
- **Automatic Retry**: Failed jobs are automatically retried with exponential backoff
- **Progress Tracking**: Real-time progress updates for running jobs
- **Job Monitoring**: Web interface to monitor and manage jobs
- **Real-time Updates**: Subscribe to job status and progress changes

## Architecture

### Components

1. **Job Queue Service** (`lib/services/job-queue.ts`)
   - Core service for creating and managing jobs
   - Handles job status updates and progress tracking
   - Provides job filtering and statistics

2. **Job Processor** (`lib/services/job-processor.ts`)
   - Background worker that processes jobs from the queue
   - Registers and executes job handlers
   - Handles error recovery and retry logic

3. **Job Monitor** (`components/common/JobMonitor.tsx`)
   - React component for monitoring jobs
   - Displays job status, progress, and statistics
   - Allows job management (retry, cancel)

4. **Database Tables**
   - `job_queue`: Stores job definitions and status
   - `job_progress`: Tracks real-time job progress

## Job Types

The system supports the following job types:

- `report_generation`: Generate complex reports
- `bulk_import`: Import large datasets
- `bulk_export`: Export data to files
- `email_batch`: Send batch emails
- `backup`: Create system backups
- `data_sync`: Synchronize data with external systems
- `inventory_calculation`: Recalculate inventory values
- `payroll_processing`: Process payroll for multiple employees
- `invoice_generation`: Generate invoices in batch

## Usage

### Creating a Job

```typescript
import { jobQueueService } from '@/lib/services/job-queue'

// Create a report generation job
const job = await jobQueueService.createJob({
  company_id: 'company-uuid',
  job_type: 'report_generation',
  payload: {
    reportType: 'sales_summary',
    parameters: {
      dateFrom: '2024-01-01',
      dateTo: '2024-12-31'
    }
  },
  priority: 'high',
  created_by: 'user-uuid'
})

console.log('Job created:', job.id)
```

### Scheduling a Job

```typescript
// Schedule a job to run at a specific time
const scheduledJob = await jobQueueService.createJob({
  company_id: 'company-uuid',
  job_type: 'backup',
  payload: {
    backupType: 'full',
    tables: ['all']
  },
  scheduled_at: '2024-12-31T23:00:00Z',
  created_by: 'user-uuid'
})
```

### Monitoring Job Progress

```typescript
// Get job status
const job = await jobQueueService.getJob(jobId)
console.log('Job status:', job.status)

// Get job progress
const progress = await jobQueueService.getJobProgress(jobId)
console.log('Progress:', progress.progress_percentage + '%')

// Subscribe to real-time updates
const subscription = jobQueueService.subscribeToJob(jobId, (updatedJob) => {
  console.log('Job updated:', updatedJob.status)
})

// Unsubscribe when done
subscription.unsubscribe()
```

### Implementing a Custom Job Handler

```typescript
import { jobProcessor, Job } from '@/lib/services/job-processor'
import { jobQueueService } from '@/lib/services/job-queue'

// Define your job handler
async function handleCustomJob(job: Job): Promise<any> {
  const { param1, param2 } = job.payload

  // Update progress
  await jobQueueService.updateJobProgress(job.id, 10, 'Starting process')

  // Do some work
  const result = await doSomeWork(param1, param2)

  // Update progress
  await jobQueueService.updateJobProgress(job.id, 50, 'Halfway done')

  // Do more work
  const finalResult = await doMoreWork(result)

  // Update progress
  await jobQueueService.updateJobProgress(job.id, 100, 'Completed')

  // Return result
  return {
    success: true,
    data: finalResult
  }
}

// Register the handler
jobProcessor.registerHandler('custom_job_type', handleCustomJob)
```

### Starting the Job Processor

```typescript
import { jobProcessor, initializeJobProcessor } from '@/lib/services/job-processor'

// Initialize with default handlers
initializeJobProcessor()

// Start processing jobs
jobProcessor.start(5000) // Poll every 5 seconds

// Stop processing (when shutting down)
jobProcessor.stop()
```

## Job Status Flow

```
pending → processing → completed
                    ↓
                  failed → retrying → processing
                                   ↓
                                 cancelled
```

### Status Descriptions

- **pending**: Job is waiting to be processed
- **processing**: Job is currently being executed
- **completed**: Job finished successfully
- **failed**: Job encountered an error
- **retrying**: Job failed but will be retried
- **cancelled**: Job was manually cancelled

## Priority Levels

Jobs are processed based on priority:

1. **urgent**: Highest priority, processed first
2. **high**: High priority
3. **normal**: Default priority
4. **low**: Lowest priority

## Retry Logic

Failed jobs are automatically retried with exponential backoff:

- 1st retry: After 2 minutes (2^0)
- 2nd retry: After 4 minutes (2^1)
- 3rd retry: After 8 minutes (2^2)

Maximum retries can be configured per job (default: 3).

## Database Schema

### job_queue Table

```sql
CREATE TABLE job_queue (
  id UUID PRIMARY KEY,
  company_id UUID NOT NULL,
  job_type VARCHAR(50) NOT NULL,
  status VARCHAR(20) NOT NULL,
  priority VARCHAR(20) NOT NULL,
  payload JSONB NOT NULL,
  result JSONB,
  error TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 3,
  scheduled_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
```

### job_progress Table

```sql
CREATE TABLE job_progress (
  id UUID PRIMARY KEY,
  job_id UUID NOT NULL REFERENCES job_queue(id),
  progress_percentage INTEGER NOT NULL,
  current_step TEXT,
  total_steps INTEGER,
  message TEXT,
  updated_at TIMESTAMPTZ NOT NULL
);
```

## API Reference

### JobQueueService

#### createJob(params)
Creates a new job in the queue.

**Parameters:**
- `company_id`: Company UUID
- `job_type`: Type of job to create
- `payload`: Job input data
- `priority`: Job priority (optional, default: 'normal')
- `max_retries`: Maximum retry attempts (optional, default: 3)
- `scheduled_at`: When to run the job (optional)
- `created_by`: User UUID

**Returns:** Created job object

#### getJob(jobId)
Retrieves a job by ID.

#### getJobs(filter, limit, offset)
Retrieves jobs with optional filtering.

#### updateJobStatus(jobId, status, updates)
Updates job status and related fields.

#### updateJobProgress(jobId, progress, message, currentStep, totalSteps)
Updates job progress information.

#### retryJob(jobId)
Manually retry a failed job.

#### cancelJob(jobId)
Cancel a pending job.

#### getJobStats(companyId, dateFrom, dateTo)
Get job statistics for a company.

#### subscribeToJob(jobId, callback)
Subscribe to real-time job updates.

#### subscribeToJobProgress(jobId, callback)
Subscribe to real-time progress updates.

## Best Practices

1. **Use Appropriate Job Types**: Choose the correct job type for your operation
2. **Set Realistic Priorities**: Don't mark everything as urgent
3. **Update Progress Regularly**: Keep users informed of long-running operations
4. **Handle Errors Gracefully**: Provide meaningful error messages
5. **Clean Up Old Jobs**: Regularly remove completed jobs to maintain performance
6. **Monitor Job Queue**: Keep an eye on failed jobs and processing times
7. **Test Job Handlers**: Ensure handlers can recover from failures
8. **Use Transactions**: Wrap database operations in transactions for consistency

## Monitoring and Maintenance

### View Job Statistics

Navigate to `/settings/jobs` to view:
- Total jobs processed
- Success rate
- Jobs by status
- Jobs by type
- Average processing time

### Clean Up Old Jobs

```typescript
// Delete jobs older than 30 days
const deletedCount = await jobQueueService.cleanupOldJobs(30)
console.log(`Deleted ${deletedCount} old jobs`)
```

### Monitor Failed Jobs

```typescript
// Get all failed jobs
const failedJobs = await jobQueueService.getJobs({
  company_id: 'company-uuid',
  status: 'failed'
})

// Review and retry if needed
for (const job of failedJobs) {
  if (job.retry_count < job.max_retries) {
    await jobQueueService.retryJob(job.id)
  }
}
```

## Troubleshooting

### Jobs Not Processing

1. Check if job processor is running
2. Verify database connection
3. Check for errors in job handler
4. Ensure RLS policies allow access

### Jobs Failing Repeatedly

1. Review error messages in job details
2. Check job payload for invalid data
3. Verify external service availability
4. Increase max_retries if needed

### Slow Job Processing

1. Check database query performance
2. Optimize job handler logic
3. Increase polling frequency
4. Add more job processors (horizontal scaling)

## Security Considerations

- Row Level Security (RLS) ensures users can only access jobs from their company
- Job payloads should not contain sensitive data in plain text
- Job results are stored in the database and should be cleaned up regularly
- API endpoints should validate user permissions before creating jobs

## Performance Optimization

- Jobs are processed in priority order
- Database indexes optimize job retrieval
- Connection pooling reduces database overhead
- Progress updates are throttled to avoid excessive writes
- Old jobs are automatically cleaned up

## Future Enhancements

- [ ] Job dependencies (run job B after job A completes)
- [ ] Job chaining (pipeline of jobs)
- [ ] Parallel job execution
- [ ] Job templates
- [ ] Webhook notifications on job completion
- [ ] Job result caching
- [ ] Distributed job processing across multiple servers

## Requirements Fulfilled

- **16.3**: Async processing for heavy operations
  - Background job processing
  - Job status tracking
  - Job retry logic
  - Job scheduling

## Related Documentation

- [Performance Optimization Guide](../../FRONTEND_PERFORMANCE_GUIDE.md)
- [Database Optimization Guide](../../DATABASE_OPTIMIZATION_GUIDE.md)
- [Caching Strategy Guide](../../CACHING_STRATEGY_GUIDE.md)
