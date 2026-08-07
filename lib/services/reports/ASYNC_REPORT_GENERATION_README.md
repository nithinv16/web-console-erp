# Async Report Generation

## Overview

The async report generation system allows users to generate large reports in the background without blocking the UI. Reports are queued, processed asynchronously, and users are notified when they're ready for download.

**Requirements:** 16.5

## Features

- ✅ Queue reports for async generation
- ✅ Real-time progress tracking
- ✅ Multiple export formats (JSON, CSV, Excel, PDF)
- ✅ Email notifications on completion
- ✅ Report generation history
- ✅ Cancel pending reports
- ✅ Automatic cleanup of old reports

## Architecture

```
┌─────────────┐
│   Client    │
│   (React)   │
└──────┬──────┘
       │
       │ POST /api/reports/async/generate
       ▼
┌─────────────────────────────────┐
│  AsyncReportGenerator Service   │
│  - Queue report job              │
│  - Track progress                │
│  - Generate file                 │
│  - Upload to storage             │
│  - Send email notification       │
└─────────────┬───────────────────┘
              │
              ▼
┌─────────────────────────────────┐
│      Job Queue Service           │
│  - Manage job lifecycle          │
│  - Track status & progress       │
│  - Handle retries                │
└─────────────┬───────────────────┘
              │
              ▼
┌─────────────────────────────────┐
│      Supabase Storage            │
│  - Store generated files         │
│  - Provide download URLs         │
└──────────────────────────────────┘
```

## Usage

### 1. Queue a Report for Generation

```typescript
import { asyncReportGenerator } from '@/lib/services/reports/async-report-generator'

const jobId = await asyncReportGenerator.queueReport({
  reportId: 'sales-summary',
  reportName: 'Sales Summary Report',
  parameters: {
    startDate: '2024-01-01',
    endDate: '2024-12-31'
  },
  filters: {
    dateRange: {
      field: 'invoice_date',
      from: '2024-01-01',
      to: '2024-12-31'
    }
  },
  companyId: 'company-123',
  userId: 'user-456',
  format: 'excel',
  emailOnComplete: true,
  emailTo: 'user@example.com'
})

console.log('Report queued with job ID:', jobId)
```

### 2. Check Report Status

```typescript
const status = await asyncReportGenerator.getReportStatus(jobId)

console.log('Status:', status.status)
console.log('Progress:', status.progress + '%')
console.log('Message:', status.message)

if (status.status === 'completed') {
  console.log('Download URL:', status.downloadUrl)
}
```

### 3. Get Report History

```typescript
const history = await asyncReportGenerator.getUserReportHistory(
  'user-456',
  'company-123',
  20 // limit
)

history.forEach(report => {
  console.log(`${report.jobId}: ${report.status} (${report.progress}%)`)
})
```

### 4. Cancel a Report

```typescript
await asyncReportGenerator.cancelReport(jobId)
```

## API Endpoints

### POST /api/reports/async/generate

Queue a report for async generation.

**Request Body:**
```json
{
  "reportId": "sales-summary",
  "reportName": "Sales Summary Report",
  "parameters": {
    "startDate": "2024-01-01",
    "endDate": "2024-12-31"
  },
  "filters": {
    "dateRange": {
      "field": "invoice_date",
      "from": "2024-01-01",
      "to": "2024-12-31"
    }
  },
  "companyId": "company-123",
  "userId": "user-456",
  "format": "excel",
  "emailOnComplete": true,
  "emailTo": "user@example.com"
}
```

**Response:**
```json
{
  "success": true,
  "jobId": "job-789",
  "message": "Report queued for generation"
}
```

### GET /api/reports/async/status/[jobId]

Get the status of a report generation job.

**Response:**
```json
{
  "jobId": "job-789",
  "status": "processing",
  "progress": 45,
  "message": "Processing 5000 rows...",
  "createdAt": "2024-01-15T10:00:00Z"
}
```

### GET /api/reports/async/history

Get user's report generation history.

**Query Parameters:**
- `userId` (required): User ID
- `companyId` (required): Company ID
- `limit` (optional): Number of records to return (default: 20)

**Response:**
```json
[
  {
    "jobId": "job-789",
    "status": "completed",
    "progress": 100,
    "downloadUrl": "https://storage.example.com/reports/...",
    "createdAt": "2024-01-15T10:00:00Z",
    "completedAt": "2024-01-15T10:05:00Z"
  }
]
```

### POST /api/reports/async/cancel/[jobId]

Cancel a pending report generation.

**Response:**
```json
{
  "success": true,
  "message": "Report generation cancelled"
}
```

## React Components

### AsyncReportProgress

Display progress of a report generation job with real-time updates.

```tsx
import AsyncReportProgress from '@/components/reports/AsyncReportProgress'

<AsyncReportProgress
  jobId="job-789"
  reportName="Sales Summary Report"
  autoRefresh={true}
  refreshInterval={2000}
  onComplete={(downloadUrl) => {
    console.log('Report ready:', downloadUrl)
  }}
  onError={(error) => {
    console.error('Report failed:', error)
  }}
/>
```

### AsyncReportHistory

Display user's report generation history.

```tsx
import AsyncReportHistory from '@/components/reports/AsyncReportHistory'

<AsyncReportHistory
  userId="user-456"
  companyId="company-123"
  onViewDetails={(jobId) => {
    // Navigate to job details
  }}
/>
```

## Database Schema

### job_queue Table

```sql
CREATE TABLE job_queue (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id),
  job_type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'cancelled', 'retrying')),
  priority TEXT NOT NULL CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  payload JSONB NOT NULL,
  result JSONB,
  error TEXT,
  retry_count INTEGER DEFAULT 0,
  max_retries INTEGER DEFAULT 3,
  scheduled_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_job_queue_status ON job_queue(status);
CREATE INDEX idx_job_queue_company ON job_queue(company_id);
CREATE INDEX idx_job_queue_type ON job_queue(job_type);
CREATE INDEX idx_job_queue_created_by ON job_queue(created_by);
```

### job_progress Table

```sql
CREATE TABLE job_progress (
  job_id UUID PRIMARY KEY REFERENCES job_queue(id) ON DELETE CASCADE,
  progress_percentage INTEGER NOT NULL CHECK (progress_percentage >= 0 AND progress_percentage <= 100),
  current_step TEXT,
  total_steps INTEGER,
  message TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

## Storage Configuration

Reports are stored in Supabase Storage in the `report-files` bucket.

**Bucket Structure:**
```
report-files/
  reports/
    {company_id}/
      {job_id}.csv
      {job_id}.xlsx
      {job_id}.pdf
```

**Storage Policies:**
- Files are accessible only to authenticated users of the same company
- Files are automatically deleted after 7 days
- Maximum file size: 50MB

## Background Worker

For production deployment, you should set up a background worker to process queued jobs:

```typescript
// worker.ts
import { asyncReportGenerator } from '@/lib/services/reports/async-report-generator'
import { jobQueueService } from '@/lib/services/job-queue'

async function processJobs() {
  while (true) {
    try {
      // Get next pending job
      const job = await jobQueueService.getNextJob()
      
      if (job && job.job_type === 'report_generation') {
        await asyncReportGenerator.processReportJob(job.id)
      } else {
        // No jobs available, wait before checking again
        await new Promise(resolve => setTimeout(resolve, 5000))
      }
    } catch (error) {
      console.error('Error processing job:', error)
      await new Promise(resolve => setTimeout(resolve, 10000))
    }
  }
}

// Start worker
processJobs()
```

## Performance Considerations

1. **Large Reports**: Reports with >10,000 rows are automatically queued for async generation
2. **Concurrent Jobs**: Maximum 5 concurrent report generation jobs per company
3. **Timeout**: Jobs timeout after 10 minutes
4. **Retry Logic**: Failed jobs are retried up to 2 times with exponential backoff
5. **Cleanup**: Old completed jobs are cleaned up after 7 days

## Email Notifications

When `emailOnComplete` is enabled, users receive an email when their report is ready:

**Email Template:**
```
Subject: Your Report is Ready

Hi {user_name},

Your report "{report_name}" has been generated successfully.

Total Rows: {row_count}
Format: {format}

Download your report: {download_url}

This link will expire in 7 days.

Thanks,
Your ERP Team
```

## Error Handling

Common errors and their handling:

1. **Report Query Timeout**: Job is retried with increased timeout
2. **Storage Upload Failed**: Job is retried up to 2 times
3. **Email Send Failed**: Job is marked as completed but email failure is logged
4. **Invalid Parameters**: Job fails immediately with validation error

## Monitoring

Track these metrics for async report generation:

- Average generation time by report type
- Success rate
- Queue depth
- Failed job rate
- Storage usage

## Future Enhancements

- [ ] Support for scheduled recurring reports
- [ ] Report templates with saved parameters
- [ ] Batch report generation
- [ ] Report sharing with other users
- [ ] Advanced progress tracking with sub-steps
- [ ] Report generation analytics dashboard
