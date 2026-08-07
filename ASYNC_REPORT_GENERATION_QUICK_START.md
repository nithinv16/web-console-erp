# Async Report Generation - Quick Start Guide

## Overview

Generate large reports asynchronously without blocking the UI. Get real-time progress updates and download when ready.

## Quick Start

### 1. Queue a Report

```typescript
import { asyncReportGenerator } from '@/lib/services/reports/async-report-generator'

// Queue report for generation
const jobId = await asyncReportGenerator.queueReport({
  reportId: 'sales-summary',
  reportName: 'Sales Summary Report',
  parameters: { year: 2024 },
  companyId: 'your-company-id',
  userId: 'your-user-id',
  format: 'excel', // or 'csv', 'pdf', 'json'
  emailOnComplete: true,
  emailTo: 'user@example.com'
})

console.log('Report queued:', jobId)
```

### 2. Track Progress

```tsx
import AsyncReportProgress from '@/components/reports/AsyncReportProgress'

<AsyncReportProgress
  jobId={jobId}
  reportName="Sales Summary Report"
  autoRefresh={true}
  onComplete={(url) => {
    // Download or open report
    window.open(url, '_blank')
  }}
/>
```

### 3. View History

```tsx
import AsyncReportHistory from '@/components/reports/AsyncReportHistory'

<AsyncReportHistory
  userId="your-user-id"
  companyId="your-company-id"
  onViewDetails={(jobId) => {
    // Navigate to job details
  }}
/>
```

## API Endpoints

### Queue Report
```bash
POST /api/reports/async/generate
Content-Type: application/json

{
  "reportId": "sales-summary",
  "reportName": "Sales Summary Report",
  "parameters": { "year": 2024 },
  "companyId": "company-123",
  "userId": "user-456",
  "format": "excel"
}
```

### Check Status
```bash
GET /api/reports/async/status/{jobId}
```

### Get History
```bash
GET /api/reports/async/history?userId=user-456&companyId=company-123
```

### Cancel Report
```bash
POST /api/reports/async/cancel/{jobId}
```

## Features

✅ **Async Processing** - Generate reports in background  
✅ **Progress Tracking** - Real-time progress updates  
✅ **Multiple Formats** - CSV, Excel, PDF, JSON  
✅ **Email Notifications** - Get notified when ready  
✅ **Report History** - View all past reports  
✅ **Cancel Jobs** - Cancel pending reports  
✅ **Auto Cleanup** - Old reports deleted after 7 days  

## When to Use Async Reports

Use async generation for:
- Reports with >10,000 rows
- Complex calculations or aggregations
- Multiple export formats
- Reports that take >10 seconds

Use synchronous generation for:
- Small reports (<1,000 rows)
- Quick queries
- Real-time dashboards

## Progress Stages

1. **Queued (0%)** - Report added to queue
2. **Query Execution (10-40%)** - Running database query
3. **Data Processing (40-60%)** - Processing results
4. **File Generation (60-80%)** - Creating export file
5. **Finalization (80-100%)** - Uploading and notifying
6. **Completed (100%)** - Ready for download

## Error Handling

Reports automatically retry on failure:
- **Retry 1**: After 30 seconds
- **Retry 2**: After 2 minutes
- **Failed**: After 2 retries

Common errors:
- Query timeout → Increase timeout or optimize query
- Storage upload failed → Check storage permissions
- Email send failed → Check email configuration

## Best Practices

1. **Use Filters**: Apply filters to reduce data size
2. **Limit Rows**: Set reasonable row limits
3. **Schedule Off-Peak**: Generate large reports during off-peak hours
4. **Monitor Progress**: Use auto-refresh for real-time updates
5. **Clean Up**: Delete old reports you don't need

## Configuration

### Storage Setup

```sql
-- Create storage bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('report-files', 'report-files', true);
```

### Environment Variables

```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

## Troubleshooting

### Report Stuck in Processing

```typescript
// Check job status
const status = await asyncReportGenerator.getReportStatus(jobId)
console.log(status)

// Cancel if needed
await asyncReportGenerator.cancelReport(jobId)
```

### Download Link Not Working

- Check if file exists in storage
- Verify storage permissions
- Check if file has expired (>7 days)

### Email Not Received

- Verify email address is correct
- Check spam folder
- Verify email service is configured

## Support

For issues or questions:
- Check documentation: `lib/services/reports/ASYNC_REPORT_GENERATION_README.md`
- View completion summary: `TASK_16.5_ASYNC_REPORT_GENERATION_COMPLETION.md`
- Contact support team

## Next Steps

- ✅ Task 16.5: Async Report Generation (Complete)
- ⏳ Task 16.6: Interactive Dashboards
- ⏳ Task 16.7: Trend Analysis
- ⏳ Task 16.8: Scheduled Reports
