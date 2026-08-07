# Report Scheduler Service - Technical Documentation

## Overview

The Report Scheduler Service provides comprehensive report scheduling and distribution capabilities for the ERP system. It manages automated report generation, email distribution, queue processing, and report archiving.

**Requirements:** 11.7, 11.8, 20.8

## Architecture

### Service Components

1. **Schedule Management**: Create and manage report schedules
2. **Distribution Lists**: Manage reusable recipient lists
3. **Queue Management**: Handle async report generation
4. **History & Archiving**: Store and manage generated reports
5. **Background Processing**: Process queued reports

### Database Schema

```
report_schedules
├── id (UUID, PK)
├── company_id (UUID, FK → companies)
├── report_id (UUID, FK → custom_reports)
├── name (VARCHAR)
├── frequency (VARCHAR: once|daily|weekly|monthly|quarterly|yearly)
├── schedule_time (TIME)
├── schedule_day_of_week (INTEGER 0-6)
├── schedule_day_of_month (INTEGER 1-31)
├── schedule_month (INTEGER 1-12)
├── schedule_date (DATE)
├── timezone (VARCHAR)
├── format (VARCHAR: pdf|excel|csv|json)
├── parameters (JSONB)
├── is_active (BOOLEAN)
├── last_run_at (TIMESTAMP)
├── next_run_at (TIMESTAMP) -- Auto-calculated
└── created_by (UUID, FK → profiles)

distribution_lists
├── id (UUID, PK)
├── company_id (UUID, FK → companies)
├── name (VARCHAR)
├── description (TEXT)
├── recipients (JSONB) -- Array of {email, name, type}
└── created_by (UUID, FK → profiles)

schedule_recipients
├── id (UUID, PK)
├── schedule_id (UUID, FK → report_schedules)
├── recipient_type (VARCHAR: email|user|distribution_list)
└── recipient_value (TEXT)

report_generation_queue
├── id (UUID, PK)
├── schedule_id (UUID, FK → report_schedules, nullable)
├── report_id (UUID, FK → custom_reports)
├── company_id (UUID, FK → companies)
├── requested_by (UUID, FK → profiles)
├── format (VARCHAR)
├── parameters (JSONB)
├── status (VARCHAR: pending|processing|completed|failed|cancelled)
├── priority (INTEGER 1-10)
├── file_url (TEXT)
├── file_size_bytes (BIGINT)
├── error_message (TEXT)
├── processing_started_at (TIMESTAMP)
├── processing_completed_at (TIMESTAMP)
└── expires_at (TIMESTAMP)

report_history
├── id (UUID, PK)
├── schedule_id (UUID, FK → report_schedules, nullable)
├── report_id (UUID, FK → custom_reports)
├── company_id (UUID, FK → companies)
├── report_name (VARCHAR)
├── format (VARCHAR)
├── file_url (TEXT)
├── file_size_bytes (BIGINT)
├── generated_by (UUID, FK → profiles)
├── generation_time_ms (INTEGER)
├── row_count (INTEGER)
├── parameters (JSONB)
├── recipients (JSONB)
├── sent_at (TIMESTAMP)
├── archived_at (TIMESTAMP)
└── expires_at (TIMESTAMP)
```

## API Reference

### Schedule Management

#### createSchedule()
Creates a new report schedule.

```typescript
async createSchedule(
  schedule: Omit<ReportSchedule, 'id' | 'created_at' | 'updated_at' | 'last_run_at' | 'next_run_at'>
): Promise<ReportSchedule>
```

**Example:**
```typescript
const schedule = await reportSchedulerService.createSchedule({
  company_id: 'uuid',
  report_id: 'uuid',
  name: 'Daily Sales Report',
  frequency: 'daily',
  schedule_time: '09:00:00',
  timezone: 'Asia/Kolkata',
  format: 'pdf',
  parameters: {},
  is_active: true,
  created_by: 'uuid',
});
```

#### updateSchedule()
Updates an existing schedule.

```typescript
async updateSchedule(
  scheduleId: string,
  updates: Partial<ReportSchedule>
): Promise<ReportSchedule>
```

#### deleteSchedule()
Deletes a schedule.

```typescript
async deleteSchedule(scheduleId: string): Promise<void>
```

#### getSchedules()
Gets all schedules for a company.

```typescript
async getSchedules(
  companyId: string,
  activeOnly?: boolean
): Promise<ScheduleWithDetails[]>
```

#### getSchedule()
Gets a single schedule with details.

```typescript
async getSchedule(scheduleId: string): Promise<ScheduleWithDetails>
```

#### toggleSchedule()
Activates or deactivates a schedule.

```typescript
async toggleSchedule(
  scheduleId: string,
  isActive: boolean
): Promise<ReportSchedule>
```

#### runScheduleNow()
Manually triggers a schedule to run immediately.

```typescript
async runScheduleNow(
  scheduleId: string,
  userId: string
): Promise<ReportQueueItem>
```

### Recipient Management

#### addScheduleRecipients()
Adds recipients to a schedule.

```typescript
async addScheduleRecipients(
  scheduleId: string,
  recipients: Array<{ type: RecipientType; value: string }>
): Promise<ScheduleRecipient[]>
```

**Example:**
```typescript
await reportSchedulerService.addScheduleRecipients(scheduleId, [
  { type: 'email', value: 'user@example.com' },
  { type: 'distribution_list', value: 'list-uuid' },
]);
```

#### removeScheduleRecipient()
Removes a recipient from a schedule.

```typescript
async removeScheduleRecipient(recipientId: string): Promise<void>
```

#### getScheduleRecipients()
Gets all recipients for a schedule.

```typescript
async getScheduleRecipients(
  scheduleId: string
): Promise<ScheduleRecipient[]>
```

### Distribution List Management

#### createDistributionList()
Creates a new distribution list.

```typescript
async createDistributionList(
  list: Omit<DistributionList, 'id' | 'created_at' | 'updated_at'>
): Promise<DistributionList>
```

**Example:**
```typescript
const list = await reportSchedulerService.createDistributionList({
  company_id: 'uuid',
  name: 'Management Team',
  description: 'All managers',
  recipients: [
    { email: 'manager@example.com', name: 'Manager', type: 'to' },
  ],
  created_by: 'uuid',
});
```

#### updateDistributionList()
Updates a distribution list.

```typescript
async updateDistributionList(
  listId: string,
  updates: Partial<DistributionList>
): Promise<DistributionList>
```

#### deleteDistributionList()
Deletes a distribution list.

```typescript
async deleteDistributionList(listId: string): Promise<void>
```

#### getDistributionLists()
Gets all distribution lists for a company.

```typescript
async getDistributionLists(
  companyId: string
): Promise<DistributionList[]>
```

#### getDistributionList()
Gets a single distribution list.

```typescript
async getDistributionList(listId: string): Promise<DistributionList>
```

### Queue Management

#### queueReportGeneration()
Queues a report for generation.

```typescript
async queueReportGeneration(
  reportId: string,
  companyId: string,
  requestedBy: string,
  format: ReportFormat,
  parameters?: Record<string, any>,
  scheduleId?: string,
  priority?: number
): Promise<ReportQueueItem>
```

**Example:**
```typescript
const queueItem = await reportSchedulerService.queueReportGeneration(
  'report-uuid',
  'company-uuid',
  'user-uuid',
  'pdf',
  { date_range: 'last_30_days' },
  undefined,
  5 // Normal priority
);
```

#### getQueueItems()
Gets queue items for a company.

```typescript
async getQueueItems(
  companyId: string,
  status?: QueueStatus,
  limit?: number
): Promise<ReportQueueItem[]>
```

#### updateQueueItem()
Updates a queue item.

```typescript
async updateQueueItem(
  queueId: string,
  updates: Partial<ReportQueueItem>
): Promise<ReportQueueItem>
```

#### cancelQueueItem()
Cancels a queued report.

```typescript
async cancelQueueItem(queueId: string): Promise<void>
```

#### getQueueStatistics()
Gets queue statistics.

```typescript
async getQueueStatistics(
  companyId: string
): Promise<QueueStatistics>
```

**Returns:**
```typescript
{
  pending: number;
  processing: number;
  completed_today: number;
  failed_today: number;
  avg_processing_time_ms: number;
}
```

### History & Archiving

#### getReportHistory()
Gets report history with optional filters.

```typescript
async getReportHistory(
  companyId: string,
  filters?: {
    reportId?: string;
    scheduleId?: string;
    startDate?: string;
    endDate?: string;
  },
  limit?: number
): Promise<ReportHistoryItem[]>
```

**Example:**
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
  { startDate: '2024-01-01', endDate: '2024-01-31' }
);
```

#### archiveReport()
Archives a completed report.

```typescript
async archiveReport(
  queueId: string,
  fileUrl: string,
  fileSizeBytes: number,
  generationTimeMs: number,
  rowCount: number,
  recipients: any[]
): Promise<string>
```

#### cleanupExpiredReports()
Cleans up expired reports.

```typescript
async cleanupExpiredReports(): Promise<number>
```

### Utility Methods

#### getTimezones()
Gets available timezones.

```typescript
getTimezones(): Array<{ value: string; label: string; offset: string }>
```

#### getFrequencyOptions()
Gets frequency options.

```typescript
getFrequencyOptions(): Array<{
  value: ScheduleFrequency;
  label: string;
  description: string;
}>
```

#### getFormatOptions()
Gets format options.

```typescript
getFormatOptions(): Array<{
  value: ReportFormat;
  label: string;
  icon: string;
}>
```

#### validateSchedule()
Validates schedule configuration.

```typescript
validateSchedule(
  schedule: Partial<ReportSchedule>
): { valid: boolean; errors: string[] }
```

## Database Functions

### calculate_next_run_time()
Calculates the next run time for a schedule.

```sql
SELECT calculate_next_run_time(
  'daily',              -- frequency
  '09:00:00',          -- schedule_time
  NULL,                -- schedule_day_of_week
  NULL,                -- schedule_day_of_month
  NULL,                -- schedule_month
  NULL,                -- schedule_date
  'Asia/Kolkata',      -- timezone
  CURRENT_TIMESTAMP    -- from_time
);
```

### queue_report_generation()
Queues a report for generation.

```sql
SELECT queue_report_generation(
  NULL,                -- schedule_id
  'report-uuid',       -- report_id
  'company-uuid',      -- company_id
  'user-uuid',         -- requested_by
  'pdf',               -- format
  '{}'::jsonb,         -- parameters
  5                    -- priority
);
```

### archive_report()
Archives a completed report.

```sql
SELECT archive_report(
  'queue-uuid',        -- queue_id
  'https://...',       -- file_url
  1024000,             -- file_size_bytes
  5000,                -- generation_time_ms
  100,                 -- row_count
  '[]'::jsonb          -- recipients
);
```

### cleanup_expired_reports()
Cleans up expired reports.

```sql
SELECT cleanup_expired_reports();
```

### get_due_schedules()
Gets schedules that are due for execution.

```sql
SELECT * FROM get_due_schedules();
```

## Background Worker Implementation

### Basic Worker Pattern

```typescript
class ReportQueueWorker {
  private isRunning = false;
  private pollInterval = 5000; // 5 seconds

  async start() {
    this.isRunning = true;
    while (this.isRunning) {
      await this.processNextItem();
      await this.sleep(this.pollInterval);
    }
  }

  stop() {
    this.isRunning = false;
  }

  private async processNextItem() {
    try {
      // Get next pending item with highest priority
      const items = await reportSchedulerService.getQueueItems(
        this.companyId,
        'pending',
        1
      );

      if (items.length === 0) return;

      const item = items[0];
      await this.processQueueItem(item);
    } catch (error) {
      console.error('Worker error:', error);
    }
  }

  private async processQueueItem(item: ReportQueueItem) {
    const startTime = Date.now();

    try {
      // Update to processing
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
      const fileUrl = await this.uploadToStorage(data, item.format);
      const fileSize = data.length;

      // Update to completed
      await reportSchedulerService.updateQueueItem(item.id, {
        status: 'completed',
        file_url: fileUrl,
        file_size_bytes: fileSize,
        processing_completed_at: new Date().toISOString(),
      });

      // Archive
      const generationTime = Date.now() - startTime;
      await reportSchedulerService.archiveReport(
        item.id,
        fileUrl,
        fileSize,
        generationTime,
        data.rows?.length || 0,
        []
      );

      // Send emails
      await this.sendReportEmails(item, fileUrl);

    } catch (error) {
      // Update to failed
      await reportSchedulerService.updateQueueItem(item.id, {
        status: 'failed',
        error_message: error.message,
        processing_completed_at: new Date().toISOString(),
      });
    }
  }

  private async uploadToStorage(data: any, format: string): Promise<string> {
    // Implementation depends on storage provider
    // Example with Supabase Storage:
    const fileName = `reports/${Date.now()}.${format}`;
    const { data: uploadData, error } = await supabase.storage
      .from('reports')
      .upload(fileName, data);
    
    if (error) throw error;
    
    return supabase.storage.from('reports').getPublicUrl(fileName).data.publicUrl;
  }

  private async sendReportEmails(item: ReportQueueItem, fileUrl: string) {
    // Get recipients
    if (item.schedule_id) {
      const recipients = await reportSchedulerService.getScheduleRecipients(
        item.schedule_id
      );
      
      // Send emails to each recipient
      for (const recipient of recipients) {
        await this.sendEmail(recipient.recipient_value, fileUrl);
      }
    }
  }

  private async sendEmail(to: string, fileUrl: string) {
    // Implementation depends on email provider
    // Example with SendGrid, AWS SES, etc.
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Start worker
const worker = new ReportQueueWorker();
worker.start();
```

### Cron Job for Scheduled Reports

```typescript
// Run every minute to check for due schedules
cron.schedule('* * * * *', async () => {
  try {
    const { data: dueSchedules } = await supabase.rpc('get_due_schedules');
    
    for (const schedule of dueSchedules) {
      // Queue the report
      await reportSchedulerService.queueReportGeneration(
        schedule.report_id,
        schedule.company_id,
        'system', // System user
        schedule.format,
        schedule.parameters,
        schedule.schedule_id,
        3 // Medium-high priority for scheduled reports
      );
      
      // Update last_run_at
      await reportSchedulerService.updateSchedule(schedule.schedule_id, {
        last_run_at: new Date().toISOString(),
      });
    }
  } catch (error) {
    console.error('Cron error:', error);
  }
});
```

## Security Considerations

1. **Row Level Security**: All tables have RLS policies
2. **User Isolation**: Users can only access their company's data
3. **File Access**: Generated reports should use signed URLs with expiration
4. **Email Validation**: Validate email addresses before sending
5. **Rate Limiting**: Implement rate limiting on queue operations
6. **Priority Abuse**: Monitor for priority manipulation

## Performance Optimization

1. **Indexes**: All foreign keys and frequently queried columns are indexed
2. **Queue Processing**: Use priority and created_at for efficient ordering
3. **Batch Processing**: Process multiple queue items in parallel
4. **Caching**: Cache distribution lists and schedule configurations
5. **Cleanup**: Regular cleanup of expired reports prevents table bloat

## Monitoring & Alerting

### Key Metrics to Monitor

1. **Queue Depth**: Number of pending items
2. **Processing Time**: Average time to generate reports
3. **Failure Rate**: Percentage of failed reports
4. **Storage Usage**: Total size of archived reports
5. **Email Delivery**: Success rate of email sending

### Alert Conditions

- Queue depth > 100 items
- Failure rate > 10%
- Average processing time > 60 seconds
- Storage usage > 80% of quota

## Testing

### Unit Tests

```typescript
describe('ReportSchedulerService', () => {
  it('should create a schedule', async () => {
    const schedule = await reportSchedulerService.createSchedule({
      // ... schedule data
    });
    expect(schedule.id).toBeDefined();
  });

  it('should validate schedule configuration', () => {
    const result = reportSchedulerService.validateSchedule({
      name: '',
      frequency: 'daily',
    });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Schedule name is required');
  });
});
```

### Integration Tests

```typescript
describe('Report Queue Processing', () => {
  it('should process queued report', async () => {
    const queueItem = await reportSchedulerService.queueReportGeneration(
      // ... parameters
    );
    
    // Simulate worker processing
    await worker.processQueueItem(queueItem);
    
    const updated = await reportSchedulerService.getQueueItems(
      companyId,
      'completed'
    );
    expect(updated[0].status).toBe('completed');
  });
});
```

## Troubleshooting

### Common Issues

1. **Schedule not running**
   - Check `is_active` flag
   - Verify `next_run_at` is calculated correctly
   - Check cron job is running

2. **Reports stuck in queue**
   - Check worker is running
   - Look for errors in failed items
   - Verify database connections

3. **Email not sending**
   - Check email service configuration
   - Verify recipient addresses
   - Check spam folders

4. **Storage errors**
   - Verify storage bucket exists
   - Check permissions
   - Monitor storage quota

## Future Enhancements

1. **Conditional Scheduling**: Run reports only if conditions are met
2. **Report Chaining**: Trigger one report after another completes
3. **Custom Templates**: Email templates with branding
4. **Webhook Integration**: Send reports to external systems
5. **Real-time Notifications**: WebSocket updates for queue status
6. **Advanced Filtering**: More complex history filtering options
7. **Report Comparison**: Compare current vs previous runs
8. **Scheduling Conflicts**: Detect and resolve scheduling conflicts

## Support

For technical support:
1. Check this documentation
2. Review database logs
3. Check worker logs
4. Contact development team
