# Report Scheduler Service - Quick Reference Card

## Import

```typescript
import { reportSchedulerService } from '@/lib/services/report-scheduler';
```

## Common Operations

### Create Daily Schedule
```typescript
const schedule = await reportSchedulerService.createSchedule({
  company_id: user.company_id,
  report_id: 'report-uuid',
  name: 'Daily Sales Report',
  frequency: 'daily',
  schedule_time: '09:00:00',
  timezone: 'Asia/Kolkata',
  format: 'pdf',
  parameters: {},
  is_active: true,
  created_by: user.id,
});
```

### Create Weekly Schedule (Every Monday)
```typescript
const schedule = await reportSchedulerService.createSchedule({
  company_id: user.company_id,
  report_id: 'report-uuid',
  name: 'Weekly Summary',
  frequency: 'weekly',
  schedule_day_of_week: 1, // Monday
  schedule_time: '09:00:00',
  timezone: 'Asia/Kolkata',
  format: 'excel',
  parameters: {},
  is_active: true,
  created_by: user.id,
});
```

### Create Monthly Schedule (15th of each month)
```typescript
const schedule = await reportSchedulerService.createSchedule({
  company_id: user.company_id,
  report_id: 'report-uuid',
  name: 'Monthly Report',
  frequency: 'monthly',
  schedule_day_of_month: 15,
  schedule_time: '09:00:00',
  timezone: 'Asia/Kolkata',
  format: 'pdf',
  parameters: {},
  is_active: true,
  created_by: user.id,
});
```

### Add Recipients
```typescript
await reportSchedulerService.addScheduleRecipients(schedule.id, [
  { type: 'email', value: 'manager@company.com' },
  { type: 'email', value: 'ceo@company.com' },
]);
```

### Create Distribution List
```typescript
const list = await reportSchedulerService.createDistributionList({
  company_id: user.company_id,
  name: 'Management Team',
  description: 'All managers and executives',
  recipients: [
    { email: 'manager1@company.com', name: 'John Doe', type: 'to' },
    { email: 'manager2@company.com', name: 'Jane Smith', type: 'to' },
    { email: 'ceo@company.com', name: 'CEO', type: 'cc' },
  ],
  created_by: user.id,
});
```

### Use Distribution List in Schedule
```typescript
await reportSchedulerService.addScheduleRecipients(schedule.id, [
  { type: 'distribution_list', value: list.id },
]);
```

### Queue Report Manually
```typescript
const queueItem = await reportSchedulerService.queueReportGeneration(
  'report-uuid',
  user.company_id,
  user.id,
  'pdf',
  { date_range: 'last_30_days' },
  undefined, // No schedule_id
  1 // High priority
);
```

### Run Schedule Now
```typescript
await reportSchedulerService.runScheduleNow(schedule.id, user.id);
```

### Toggle Schedule
```typescript
// Deactivate
await reportSchedulerService.toggleSchedule(schedule.id, false);

// Activate
await reportSchedulerService.toggleSchedule(schedule.id, true);
```

### Get Queue Statistics
```typescript
const stats = await reportSchedulerService.getQueueStatistics(user.company_id);
console.log(`Pending: ${stats.pending}`);
console.log(`Processing: ${stats.processing}`);
console.log(`Completed Today: ${stats.completed_today}`);
```

### Get Report History
```typescript
// All history
const history = await reportSchedulerService.getReportHistory(user.company_id);

// Filter by report
const reportHistory = await reportSchedulerService.getReportHistory(
  user.company_id,
  { reportId: 'report-uuid' }
);

// Filter by date range
const recentHistory = await reportSchedulerService.getReportHistory(
  user.company_id,
  { startDate: '2024-01-01', endDate: '2024-01-31' }
);
```

### Validate Schedule
```typescript
const result = reportSchedulerService.validateSchedule({
  name: 'My Schedule',
  report_id: 'report-uuid',
  frequency: 'daily',
  schedule_time: '09:00:00',
  format: 'pdf',
});

if (!result.valid) {
  console.error('Validation errors:', result.errors);
}
```

## Frequency Types

| Frequency | Required Fields | Example |
|-----------|----------------|---------|
| `once` | `schedule_date`, `schedule_time` | One-time on 2024-12-31 at 23:59 |
| `daily` | `schedule_time` | Every day at 09:00 |
| `weekly` | `schedule_day_of_week`, `schedule_time` | Every Monday at 09:00 |
| `monthly` | `schedule_day_of_month`, `schedule_time` | 15th of each month at 09:00 |
| `quarterly` | `schedule_day_of_month`, `schedule_time` | 1st day of quarter at 09:00 |
| `yearly` | `schedule_month`, `schedule_day_of_month`, `schedule_time` | January 1st at 00:00 |

## Day of Week Values

- `0` = Sunday
- `1` = Monday
- `2` = Tuesday
- `3` = Wednesday
- `4` = Thursday
- `5` = Friday
- `6` = Saturday

## Report Formats

- `pdf` - Best for printing and formal distribution
- `excel` - Best for data analysis
- `csv` - Best for data import/export
- `json` - Best for API integration

## Priority Levels

- `1-3` = High priority (critical reports)
- `4-6` = Normal priority (regular reports)
- `7-10` = Low priority (background reports)

## Common Timezones

```typescript
const timezones = reportSchedulerService.getTimezones();
// Returns: [
//   { value: 'UTC', label: 'UTC', offset: '+00:00' },
//   { value: 'Asia/Kolkata', label: 'India Standard Time', offset: '+05:30' },
//   { value: 'America/New_York', label: 'Eastern Time (US)', offset: '-05:00' },
//   ...
// ]
```

## Queue Status Values

- `pending` - Waiting to be processed
- `processing` - Currently being generated
- `completed` - Successfully generated
- `failed` - Generation failed
- `cancelled` - Manually cancelled

## Error Handling

```typescript
try {
  const schedule = await reportSchedulerService.createSchedule({...});
} catch (error) {
  if (error.code === 'DATABASE_ERROR') {
    console.error('Database error:', error.message);
  } else {
    console.error('Unexpected error:', error);
  }
}
```

## Background Worker Pattern

```typescript
async function processQueue() {
  while (true) {
    const items = await reportSchedulerService.getQueueItems(
      companyId,
      'pending',
      1
    );

    if (items.length > 0) {
      await processQueueItem(items[0]);
    }

    await sleep(5000); // Wait 5 seconds
  }
}
```

## Cleanup Expired Reports

```typescript
// Run daily via cron
const deletedCount = await reportSchedulerService.cleanupExpiredReports();
console.log(`Cleaned up ${deletedCount} expired reports`);
```

## Database Functions

### Queue Report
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

### Get Due Schedules
```sql
SELECT * FROM get_due_schedules();
```

### Calculate Next Run
```sql
SELECT calculate_next_run_time(
  'daily',             -- frequency
  '09:00:00',         -- schedule_time
  NULL,               -- schedule_day_of_week
  NULL,               -- schedule_day_of_month
  NULL,               -- schedule_month
  NULL,               -- schedule_date
  'Asia/Kolkata',     -- timezone
  CURRENT_TIMESTAMP   -- from_time
);
```

## Best Practices

1. ✅ Use distribution lists for reusable recipient groups
2. ✅ Set appropriate priorities (1-3 for critical, 4-6 for normal)
3. ✅ Always specify timezone for schedules
4. ✅ Validate schedules before creating
5. ✅ Monitor queue statistics regularly
6. ✅ Clean up expired reports periodically
7. ✅ Test schedules with "Run Now" before activating
8. ✅ Use meaningful names for schedules and lists

## Common Patterns

### Create Schedule with Recipients
```typescript
// 1. Create schedule
const schedule = await reportSchedulerService.createSchedule({...});

// 2. Add recipients
await reportSchedulerService.addScheduleRecipients(schedule.id, [
  { type: 'email', value: 'user@example.com' },
]);

// 3. Activate
await reportSchedulerService.toggleSchedule(schedule.id, true);
```

### Update Schedule Time
```typescript
await reportSchedulerService.updateSchedule(schedule.id, {
  schedule_time: '10:00:00',
  timezone: 'America/New_York',
});
```

### Monitor Queue Health
```typescript
const stats = await reportSchedulerService.getQueueStatistics(companyId);

if (stats.pending > 100) {
  console.warn('Queue backlog detected!');
}

if (stats.failed_today > 10) {
  console.error('High failure rate!');
}
```

## Links

- Full Documentation: `lib/services/REPORT_SCHEDULER_README.md`
- Quick Start Guide: `REPORT_SCHEDULING_QUICK_START.md`
- Task Summary: `TASK_59_COMPLETION_SUMMARY.md`
