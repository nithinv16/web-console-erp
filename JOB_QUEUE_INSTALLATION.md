# Job Queue System - Installation Guide

## Prerequisites

- PostgreSQL database (Supabase)
- Next.js 14+ application
- Node.js 18+ (for background worker)
- TypeScript configured

## Installation Steps

### Step 1: Database Setup

#### Option A: Using Supabase SQL Editor

1. Open your Supabase project dashboard
2. Navigate to SQL Editor
3. Create a new query
4. Copy the contents of `sql/job_queue_migration.sql`
5. Execute the query
6. Verify tables created:
   - `job_queue`
   - `job_progress`

#### Option B: Using psql Command Line

```bash
# Connect to your database
psql -h your-db-host -U your-user -d your-database

# Run the migration
\i sql/job_queue_migration.sql

# Verify tables
\dt job_*
```

#### Option C: Using Supabase CLI

```bash
# Link your project
supabase link --project-ref your-project-ref

# Apply migration
supabase db push

# Or create a new migration
supabase migration new job_queue
# Then copy contents of sql/job_queue_migration.sql to the new migration file
supabase db push
```

### Step 2: Verify Database Setup

Run these queries to verify:

```sql
-- Check tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_name IN ('job_queue', 'job_progress');

-- Check functions exist
SELECT routine_name 
FROM information_schema.routines 
WHERE routine_name LIKE '%job%';

-- Check RLS is enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE tablename IN ('job_queue', 'job_progress');
```

Expected results:
- 2 tables found
- 4+ functions found
- RLS enabled on both tables

### Step 3: Install Dependencies

The job queue system uses existing dependencies. Verify they're installed:

```bash
npm install
# or
yarn install
```

Required packages (should already be in package.json):
- `@supabase/supabase-js`
- `@mui/material`
- `@mui/icons-material`
- `date-fns`

### Step 4: Configure Environment Variables

Ensure your `.env.local` has Supabase credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

### Step 5: Set Up Job Processing

Choose one of the following options:

#### Option A: API Route (Recommended for Vercel/Serverless)

1. Create `app/api/jobs/process/route.ts`:

```typescript
import { NextResponse } from 'next/server'
import { jobQueueService } from '@/lib/services/job-queue'
import { 
  handleReportGeneration,
  handleBulkImport,
  handleBulkExport,
  handleEmailBatch,
  handleBackup,
  handleDataSync,
  handleInventoryCalculation,
  handlePayrollProcessing,
  handleInvoiceGeneration
} from '@/lib/services/job-processor'

export async function POST(request: Request) {
  try {
    const job = await jobQueueService.getNextJob()
    
    if (!job) {
      return NextResponse.json({ message: 'No jobs to process' })
    }

    await jobQueueService.updateJobStatus(job.id, 'processing')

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
      case 'email_batch':
        result = await handleEmailBatch(job)
        break
      case 'backup':
        result = await handleBackup(job)
        break
      case 'data_sync':
        result = await handleDataSync(job)
        break
      case 'inventory_calculation':
        result = await handleInventoryCalculation(job)
        break
      case 'payroll_processing':
        result = await handlePayrollProcessing(job)
        break
      case 'invoice_generation':
        result = await handleInvoiceGeneration(job)
        break
      default:
        throw new Error(`Unknown job type: ${job.job_type}`)
    }

    await jobQueueService.updateJobStatus(job.id, 'completed', { result })

    return NextResponse.json({ success: true, jobId: job.id })
  } catch (error: any) {
    console.error('Job processing error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
```

2. Set up Vercel Cron Jobs in `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/jobs/process",
      "schedule": "*/5 * * * *"
    }
  ]
}
```

Or use external cron service:

```bash
# Using cron (Linux/Mac)
*/5 * * * * curl -X POST https://your-app.com/api/jobs/process

# Using GitHub Actions (create .github/workflows/job-processor.yml)
name: Process Jobs
on:
  schedule:
    - cron: '*/5 * * * *'
jobs:
  process:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger job processing
        run: curl -X POST https://your-app.com/api/jobs/process
```

#### Option B: Background Worker (For Dedicated Servers)

1. Create `scripts/job-worker.ts`:

```typescript
import { jobProcessor, initializeJobProcessor } from '@/lib/services/job-processor'

console.log('Starting job worker...')

// Initialize with default handlers
initializeJobProcessor()

// Start processing jobs (poll every 5 seconds)
jobProcessor.start(5000)

console.log('Job worker started successfully')

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully...')
  jobProcessor.stop()
  process.exit(0)
})

process.on('SIGINT', () => {
  console.log('Received SIGINT, shutting down gracefully...')
  jobProcessor.stop()
  process.exit(0)
})
```

2. Add script to `package.json`:

```json
{
  "scripts": {
    "job-worker": "ts-node scripts/job-worker.ts"
  }
}
```

3. Run the worker:

```bash
npm run job-worker
```

4. Set up process manager (PM2):

```bash
# Install PM2
npm install -g pm2

# Start worker
pm2 start npm --name "job-worker" -- run job-worker

# Save PM2 configuration
pm2 save

# Set up auto-start on system boot
pm2 startup
```

Or use systemd (Linux):

```ini
# /etc/systemd/system/job-worker.service
[Unit]
Description=ERP Job Worker
After=network.target

[Service]
Type=simple
User=your-user
WorkingDirectory=/path/to/your/app
ExecStart=/usr/bin/npm run job-worker
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

```bash
# Enable and start service
sudo systemctl enable job-worker
sudo systemctl start job-worker

# Check status
sudo systemctl status job-worker
```

### Step 6: Test the Installation

1. Create a test job:

```typescript
import { jobQueueService } from '@/lib/services/job-queue'

const testJob = await jobQueueService.createJob({
  company_id: 'your-company-id',
  job_type: 'report_generation',
  payload: {
    reportType: 'test',
    parameters: {}
  },
  priority: 'normal',
  created_by: 'your-user-id'
})

console.log('Test job created:', testJob.id)
```

2. Check job status:

```typescript
const job = await jobQueueService.getJob(testJob.id)
console.log('Job status:', job.status)
```

3. Monitor in UI:
   - Navigate to `/settings/jobs`
   - Verify the test job appears
   - Check it processes successfully

### Step 7: Configure Cleanup

Set up automatic cleanup of old jobs:

#### Option A: Database Scheduled Job (PostgreSQL)

```sql
-- Create a scheduled job to clean up old jobs daily
-- (Requires pg_cron extension)
SELECT cron.schedule(
  'cleanup-old-jobs',
  '0 2 * * *', -- Run at 2 AM daily
  $$SELECT cleanup_old_jobs(30)$$
);
```

#### Option B: Application-Level Cleanup

Create a scheduled job:

```typescript
// Create a cleanup job that runs daily
await jobQueueService.createJob({
  company_id: 'system',
  job_type: 'maintenance',
  payload: {
    action: 'cleanup',
    daysToKeep: 30
  },
  scheduled_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  priority: 'low',
  created_by: 'system'
})
```

## Verification Checklist

- [ ] Database tables created (`job_queue`, `job_progress`)
- [ ] Database functions created (4+ functions)
- [ ] RLS policies enabled and working
- [ ] Indexes created for performance
- [ ] Job processor running (API route or worker)
- [ ] Test job created and processed successfully
- [ ] Job monitor UI accessible at `/settings/jobs`
- [ ] Real-time updates working
- [ ] Cleanup scheduled

## Troubleshooting

### Tables Not Created

```sql
-- Check for errors in migration
SELECT * FROM pg_stat_activity WHERE state = 'active';

-- Manually create tables if needed
-- Copy and paste sections from sql/job_queue_migration.sql
```

### RLS Blocking Access

```sql
-- Temporarily disable RLS for testing
ALTER TABLE job_queue DISABLE ROW LEVEL SECURITY;
ALTER TABLE job_progress DISABLE ROW LEVEL SECURITY;

-- Re-enable after fixing policies
ALTER TABLE job_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_progress ENABLE ROW LEVEL SECURITY;
```

### Jobs Not Processing

1. Check if processor is running:
   ```bash
   # For API route
   curl -X POST http://localhost:3000/api/jobs/process
   
   # For worker
   pm2 status
   ```

2. Check logs:
   ```bash
   # API route logs
   vercel logs
   
   # Worker logs
   pm2 logs job-worker
   ```

3. Check database:
   ```sql
   -- Check for pending jobs
   SELECT * FROM job_queue WHERE status = 'pending';
   
   -- Check for stuck jobs
   SELECT * FROM job_queue 
   WHERE status = 'processing' 
     AND started_at < NOW() - INTERVAL '1 hour';
   ```

### Permission Errors

```sql
-- Grant necessary permissions
GRANT ALL ON job_queue TO your_user;
GRANT ALL ON job_progress TO your_user;
GRANT EXECUTE ON FUNCTION get_next_job_for_processing() TO your_user;
```

## Performance Tuning

### Database Optimization

```sql
-- Analyze tables for query optimization
ANALYZE job_queue;
ANALYZE job_progress;

-- Check index usage
SELECT schemaname, tablename, indexname, idx_scan
FROM pg_stat_user_indexes
WHERE tablename IN ('job_queue', 'job_progress')
ORDER BY idx_scan;
```

### Worker Optimization

```typescript
// Adjust polling interval based on load
jobProcessor.start(2000) // Poll every 2 seconds for high load
jobProcessor.start(10000) // Poll every 10 seconds for low load
```

### Connection Pooling

Configure Supabase connection pooling:
- Transaction mode for short-lived connections
- Session mode for long-lived connections

## Monitoring Setup

### Application Monitoring

```typescript
// Add monitoring to job processor
jobProcessor.on('job:completed', (job) => {
  console.log(`Job ${job.id} completed in ${job.duration}ms`)
  // Send to monitoring service (e.g., Sentry, DataDog)
})

jobProcessor.on('job:failed', (job, error) => {
  console.error(`Job ${job.id} failed:`, error)
  // Alert on failures
})
```

### Database Monitoring

```sql
-- Monitor job queue depth
SELECT status, COUNT(*) 
FROM job_queue 
GROUP BY status;

-- Monitor processing times
SELECT 
  job_type,
  AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) as avg_duration_seconds
FROM job_queue
WHERE status = 'completed'
  AND completed_at > NOW() - INTERVAL '24 hours'
GROUP BY job_type;
```

## Security Considerations

1. **API Route Protection**: Add authentication to `/api/jobs/process`
2. **RLS Policies**: Verify users can only access their company's jobs
3. **Payload Validation**: Validate job payloads before processing
4. **Error Messages**: Don't expose sensitive information in errors
5. **Rate Limiting**: Limit job creation per user/company

## Next Steps

1. Review the [Quick Start Guide](JOB_QUEUE_QUICK_START.md)
2. Read the [Full Documentation](lib/services/JOB_QUEUE_README.md)
3. Implement custom job handlers for your needs
4. Set up monitoring and alerting
5. Configure backup and disaster recovery

## Support

For issues during installation:
1. Check this guide's troubleshooting section
2. Review database logs for errors
3. Verify environment variables
4. Check Supabase dashboard for RLS issues
5. Test with a simple job first

## Rollback

If you need to remove the job queue system:

```sql
-- Drop tables
DROP TABLE IF EXISTS job_progress CASCADE;
DROP TABLE IF EXISTS job_queue CASCADE;

-- Drop functions
DROP FUNCTION IF EXISTS update_job_queue_updated_at() CASCADE;
DROP FUNCTION IF EXISTS auto_retry_failed_job() CASCADE;
DROP FUNCTION IF EXISTS get_next_job_for_processing() CASCADE;
DROP FUNCTION IF EXISTS cleanup_old_jobs(INTEGER) CASCADE;
DROP FUNCTION IF EXISTS get_job_statistics(UUID, TIMESTAMPTZ, TIMESTAMPTZ) CASCADE;
```

Then remove the code files:
- `lib/services/job-queue.ts`
- `lib/services/job-processor.ts`
- `components/common/JobMonitor.tsx`
- `app/settings/jobs/page.tsx`
- `app/api/jobs/process/route.ts` (if created)
