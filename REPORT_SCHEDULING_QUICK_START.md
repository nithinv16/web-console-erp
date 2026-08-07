# Report Scheduling & Distribution - Quick Start Guide

## Overview

The Report Scheduling & Distribution module provides automated report generation and distribution capabilities for the ERP system. This module allows users to schedule reports to run automatically and distribute them to specified recipients via email.

**Requirements Fulfilled:** 11.7, 11.8, 20.8

## Features

### 1. Report Scheduling
- **Flexible Frequencies**: Once, Daily, Weekly, Monthly, Quarterly, Yearly
- **Time Configuration**: Specify exact time and timezone for report generation
- **Automatic Execution**: Reports run automatically based on schedule
- **Manual Triggers**: Run any schedule immediately on demand
- **Active/Inactive Toggle**: Enable or disable schedules without deleting them

### 2. Distribution Lists
- **Reusable Lists**: Create distribution lists for common recipient groups
- **Multiple Recipients**: Add unlimited recipients to each list
- **Recipient Types**: Support for To, CC, and BCC recipients
- **Easy Management**: Edit and delete distribution lists as needed

### 3. Report Generation Queue
- **Async Processing**: Reports generate in background without blocking UI
- **Priority System**: 1-10 priority levels (1 = highest priority)
- **Status Tracking**: Monitor pending, processing, completed, and failed reports
- **Queue Statistics**: View real-time queue metrics and performance
- **Error Handling**: Failed reports logged with error messages

### 4. Report History & Archiving
- **90-Day Archive**: Generated reports stored for 90 days
- **Download Access**: Download previously generated reports
- **Metadata Tracking**: File size, row count, generation time tracked
- **Automatic Cleanup**: Expired reports automatically removed
- **Audit Trail**: Complete history of who generated what and when

## Database Schema

### Tables Created

1. **report_schedules**: Stores schedule configurations
2. **distribution_lists**: Stores reusable recipient lists
3. **schedule_recipients**: Links schedules to recipients
4. **report_generation_queue**: Async report generation queue
5. **report_history**: Archives generated reports

## Installation

### 1. Run Database Migration

```bash
# Apply the migration
psql -h your-db-host -U your-user -d your-database -f sql/report_scheduling_migration.sql
```

Or use Supabase dashboard:
1. Go to SQL Editor
2. Copy contents of `sql/report_scheduling_migration.sql`
3. Execute the script

### 2. Verify Installation

Check that all tables were created:

```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN (
  'report_schedules',
  'distribution_lists',
  'schedule_recipients',
  'report_generation_queue',
  'report_history'
);
```

## Usage Guide

### Creating a Report Schedule

```typescript
import { reportSchedulerService } from '@/lib/services/report-scheduler';

// Create a daily schedule
const schedule = await reportSchedulerService.createSchedule({
  company_id: 'company-uuid',
  report_id: 'report-uuid',
  name: 'Daily Sales Report',
  description: 'Sales summary sent every morning',
  frequency: 'daily',
  schedule_time: '09:00:00',
  timezone: 'Asia/Kolkata',
  format: 'pdf',
  parameters: {},
  is_active: true,
  created_by: 'user-uuid',
});

// Add recipients
await reportSchedulerService.addScheduleRecipients(schedule.id, [
  { type: 'email', value: 'manager@company.com' },
  { type: 'email', value: 'ceo@company.com' },
]);
```

### Creating a Distribution List

```typescript
// Create a distribution list
const list = await reportSchedulerService.createDistributionList({
  company_id: 'company-uuid',
  name: 'Management Team',
  description: 'All managers and executives',
  recipients: [
    { email: 'manager1@company.com', name: 'John Doe', type: 'to' },
    { email: 'manager2@company.com', name: 'Jane Smith', type: 'to' },
    { email: 'ceo@company.com', name: 'CEO', type: 'cc' },
  ],
  created_by: 'user-uuid',
});

// Use in schedule
await reportSchedulerService.addScheduleRecipients(schedule.id, [
  { type: 'distribution_list', value: list.id },
]);
```

### Queuing a Report Manually

```typescript
// Queue a report for immediate generation
const queueItem = await reportSchedulerService.queueReportGeneration(
  'report-uuid',
  'company-uuid',
  'user-uuid',
  'pdf',
  { date_range: 'last_30_days' },
  undefined, // No schedule_id for manual runs
  1 // High priority
);
```

### Viewing Queue Status

```typescript
// Get queue items
const queueItems = await reportSchedulerService.getQueueItems('company-uuid');

// Get queue statistics
const stats = await reportSchedulerService.getQueueStatistics('company-uuid');
console.log(`Pending: ${stats.pending}`);
console.log(`Processing: ${stats.processing}`);
console.log(`Completed Today: ${stats.completed_today}`);
console.log(`Avg Time: ${stats.avg_processing_time_ms}ms`);
```

### Accessing Report History

```typescript
// Get all history
const history = await reportSchedulerService.getReportHistory('company-uuid');

// Filter by report
const reportHistory = await reportSchedulerService.getReportHistory(
  'company-uuid',
  { reportId: 'report-uuid' }
);

// Filter by date range
const recentHistory = await reportSchedulerService.getReportHistory(
  'company-uuid',
  {
    startDate: '2024-01-01',
    endDate: '2024-01-31',
  }
);
```

## Schedule Frequency Examples

### Once (One-time)
```typescript
{
  frequency: 'once',
  schedule_date: '2024-12-31',
  schedule_time: '23:59:00',
}
```

### Daily
```typescript
{
  frequency: 'daily',
  schedule_time: '09:00:00',
  timezone: 'Asia/Kolkata',
}
```

### Weekly (Every Monday)
```typescript
{
  frequency: 'weekly',
  schedule_day_of_week: 1, // 0 = Sunday, 1 = Monday, etc.
  schedule_time: '09:00:00',
}
```

### Monthly (15th of each month)
```typescript
{
  frequency: 'monthly',
  schedule_day_of_month: 15,
  schedule_time: '09:00:00',
}
```

### Quarterly (1st day of quarter)
```typescript
{
  frequency: 'quarterly',
  schedule_day_of_month: 1,
  schedule_time: '09:00:00',
}
```

### Yearly (January 1st)
```typescript
{
  frequency: 'yearly',
  schedule_month: 1,
  schedule_day_of_month: 1,
  schedule_time: '00:00:00',
}
```

## Report Formats

Supported formats:
- **PDF**: Best for printing and formal distribution
- **Excel**: Best for data analysis and manipulation
- **CSV**: Best for data import/export
- **JSON**: Best for API integration

## Background Processing

The report generation queue is designed for background processing. To implement the processor:

```typescript
// Example background worker (pseudo-code)
async function processReportQueue() {
  while (true) {
    // Get next pending item
    const items = await reportSchedulerService.getQueueItems(
      'company-uuid',
      'pending',
      1
    );

    if (items.length === 0) {
      await sleep(5000); // Wait 5 seconds
      continue;
    }

    const item = items[0];

    try {
      // Update status to processing
      await reportSchedulerService.updateQueueItem(item.id, {
        status: 'processing',
        processing_started_at: new Date().toISOString(),
      });

      // Generate report
      const report = await reportBuilderService.getReport(item.report_id);
      const data = await reportBuilderService.executeReport(report, {
        export_format: item.format,
      });

      // Upload to storage
      const fileUrl = await uploadToStorage(data, item.format);

      // Update status to completed
      await reportSchedulerService.updateQueueItem(item.id, {
        status: 'completed',
        file_url: fileUrl,
        file_size_bytes: data.length,
        processing_completed_at: new Date().toISOString(),
      });

      // Archive the report
      await reportSchedulerService.archiveReport(
        item.id,
        fileUrl,
        data.length,
        processingTime,
        rowCount,
        recipients
      );

      // Send email to recipients
      await sendReportEmail(item, fileUrl);

    } catch (error) {
      // Update status to failed
      await reportSchedulerService.updateQueueItem(item.id, {
        status: 'failed',
        error_message: error.message,
        processing_completed_at: new Date().toISOString(),
      });
    }
  }
}
```

## Maintenance

### Cleanup Expired Reports

Run periodically (e.g., daily cron job):

```typescript
const deletedCount = await reportSchedulerService.cleanupExpiredReports();
console.log(`Cleaned up ${deletedCount} expired reports`);
```

### Monitor Queue Health

```typescript
const stats = await reportSchedulerService.getQueueStatistics('company-uuid');

if (stats.pending > 100) {
  console.warn('Queue backlog detected!');
}

if (stats.failed_today > 10) {
  console.error('High failure rate detected!');
}
```

## Best Practices

1. **Use Distribution Lists**: Create reusable lists instead of adding individual emails
2. **Set Appropriate Priorities**: Reserve priority 1-3 for critical reports
3. **Monitor Queue**: Regularly check queue statistics for issues
4. **Test Schedules**: Use "Run Now" to test before activating
5. **Timezone Awareness**: Always specify timezone for schedules
6. **Archive Management**: Regularly review and cleanup old reports
7. **Error Handling**: Monitor failed reports and investigate causes

## Troubleshooting

### Schedule Not Running

1. Check if schedule is active: `is_active = true`
2. Verify `next_run_at` is in the future
3. Check timezone configuration
4. Ensure report still exists

### Reports Stuck in Queue

1. Check queue statistics for processing items
2. Verify background worker is running
3. Check for errors in failed items
4. Restart background worker if needed

### Recipients Not Receiving Reports

1. Verify recipients are added to schedule
2. Check distribution list configuration
3. Verify email service is working
4. Check spam folders

## API Reference

See `lib/services/report-scheduler.ts` for complete API documentation.

## Support

For issues or questions:
1. Check this documentation
2. Review `lib/services/REPORT_SCHEDULER_README.md`
3. Check database logs for errors
4. Contact system administrator

## Next Steps

1. Implement background worker for queue processing
2. Set up email service integration
3. Configure file storage for generated reports
4. Set up monitoring and alerting
5. Create user documentation and training materials
