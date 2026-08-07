# Scheduled Reports - Quick Start Guide

## Overview

The Scheduled Reports feature allows you to automatically generate and email reports on a recurring schedule (daily, weekly, monthly, etc.). This eliminates manual report generation and ensures stakeholders receive timely updates.

**Requirements:** 16.8

## Features

### 1. Report Scheduling
- **Frequencies**: Once, Daily, Weekly, Monthly, Quarterly, Yearly
- **Time Configuration**: Set specific time and timezone for execution
- **Format Options**: PDF, Excel, CSV, JSON
- **Active/Inactive**: Toggle schedules on/off without deleting

### 2. Distribution Lists
- **Recipient Management**: Add multiple recipients with To/CC/BCC options
- **Email Validation**: Automatic validation of email addresses
- **Reusable Lists**: Create distribution lists for common recipient groups

### 3. Report Queue
- **Priority System**: Control execution order (1-10, 1 = highest)
- **Status Tracking**: Monitor pending, processing, completed, failed reports
- **Performance Metrics**: Track average processing time and completion rates

### 4. Report History
- **30-Day Retention**: Reports available for download for 30 days
- **Audit Trail**: Complete history of generated reports
- **File Management**: Automatic cleanup of expired reports

## Getting Started

### Step 1: Create a Distribution List (Optional)

1. Navigate to **Reports → Schedules**
2. Click the **Distribution Lists** tab
3. Click **New Distribution List**
4. Fill in:
   - **List Name**: e.g., "Management Team"
   - **Description**: Optional description
   - **Recipients**: Add email addresses with To/CC/BCC types
5. Click **Create List**

### Step 2: Create a Schedule

1. Navigate to **Reports → Schedules**
2. Click **New Schedule**
3. Fill in the form:

#### Basic Information
- **Schedule Name**: Descriptive name (e.g., "Daily Sales Report")
- **Description**: Optional details about the schedule
- **Report**: Select the report to run
- **Format**: Choose output format (PDF, Excel, CSV, JSON)

#### Schedule Configuration
- **Frequency**: How often to run (Daily, Weekly, Monthly, etc.)
- **Time**: What time to run (24-hour format)
- **Timezone**: Timezone for execution (default: Asia/Kolkata)
- **Day/Date**: Additional fields based on frequency:
  - **Weekly**: Select day of week
  - **Monthly/Quarterly/Yearly**: Select day of month
  - **Yearly**: Also select month
  - **Once**: Select specific date

#### Recipients
- Add individual email addresses
- Or select from distribution lists
- Or add user IDs from the system

4. Toggle **Active** to enable the schedule
5. Click **Create Schedule**

### Step 3: Monitor Execution

#### View Queue
- Click the **Queue** tab to see:
  - Pending reports waiting to be generated
  - Currently processing reports
  - Completed reports today
  - Average processing time

#### View History
- Click the **History** tab to see:
  - All generated reports
  - File sizes and row counts
  - Download links (valid for 30 days)
  - Generation timestamps

### Step 4: Manual Execution

To run a schedule immediately:
1. Find the schedule in the list
2. Click the **Play** icon (▶️)
3. Report will be queued and processed
4. Recipients will receive email when complete

## Email Template

Recipients receive an email with:
- Report name and description
- Generation timestamp
- Format information
- Download link (valid for 30 days)
- Professional HTML formatting

## Frequency Examples

### Daily Report
- **Frequency**: Daily
- **Time**: 09:00
- **Result**: Runs every day at 9:00 AM

### Weekly Report
- **Frequency**: Weekly
- **Day of Week**: Monday
- **Time**: 08:00
- **Result**: Runs every Monday at 8:00 AM

### Monthly Report
- **Frequency**: Monthly
- **Day of Month**: 1
- **Time**: 07:00
- **Result**: Runs on the 1st of every month at 7:00 AM

### Quarterly Report
- **Frequency**: Quarterly
- **Day of Month**: 15
- **Time**: 10:00
- **Result**: Runs on the 15th of Jan, Apr, Jul, Oct at 10:00 AM

### Yearly Report
- **Frequency**: Yearly
- **Month**: December
- **Day of Month**: 31
- **Time**: 23:59
- **Result**: Runs on December 31st at 11:59 PM

## Background Processing

### Cron Job Setup

For production deployment, set up a cron job to trigger schedule processing:

```bash
# Run every minute
* * * * * curl -X POST https://your-domain.com/api/reports/schedules/process \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

Or use a service like:
- **Vercel Cron**: Add to `vercel.json`
- **AWS EventBridge**: Schedule Lambda function
- **GitHub Actions**: Scheduled workflow

### Environment Variables

Add to your `.env` file:

```env
# Cron job secret for securing the processing endpoint
CRON_SECRET=your-secure-random-string

# Email service configuration (if using external service)
EMAIL_SERVICE_API_KEY=your-email-service-key
EMAIL_FROM_ADDRESS=reports@your-domain.com
EMAIL_FROM_NAME=Your Company Reports
```

## Database Schema

The feature uses these tables:

### report_schedules
- Stores schedule configuration
- Tracks last run and next run times
- Manages active/inactive status

### schedule_recipients
- Links schedules to recipients
- Supports email, user, and distribution list types

### distribution_lists
- Stores reusable recipient groups
- Includes recipient details and types

### report_generation_queue
- Manages report generation queue
- Tracks status and priority
- Stores file URLs and metadata

### report_history
- Archives generated reports
- Maintains 30-day retention
- Tracks file sizes and row counts

## API Endpoints

### Create Schedule
```typescript
POST /api/reports/schedules
Body: {
  name: string;
  report_id: string;
  frequency: 'daily' | 'weekly' | 'monthly' | ...;
  schedule_time: string; // HH:MM:SS
  timezone: string;
  format: 'pdf' | 'excel' | 'csv' | 'json';
  recipients: Array<{type: string, value: string}>;
}
```

### Update Schedule
```typescript
PUT /api/reports/schedules/:id
Body: Partial<Schedule>
```

### Delete Schedule
```typescript
DELETE /api/reports/schedules/:id
```

### Run Schedule Now
```typescript
POST /api/reports/schedules/:id/run
```

### Process Due Schedules (Cron)
```typescript
POST /api/reports/schedules/process
Headers: {
  Authorization: Bearer CRON_SECRET
}
```

## Best Practices

### 1. Schedule Timing
- Avoid peak business hours for large reports
- Stagger multiple schedules to prevent overload
- Consider timezone differences for global teams

### 2. Recipients
- Use distribution lists for common groups
- Keep recipient lists up to date
- Use BCC for large recipient lists

### 3. Report Size
- Monitor file sizes in history
- Consider splitting large reports
- Use CSV for very large datasets

### 4. Monitoring
- Check queue regularly for failed reports
- Review processing times for optimization
- Monitor email delivery rates

### 5. Maintenance
- Clean up inactive schedules
- Update distribution lists regularly
- Archive old reports manually if needed

## Troubleshooting

### Schedule Not Running
1. Check if schedule is **Active**
2. Verify **next_run_at** time is in the future
3. Check cron job is running
4. Review error logs in queue

### Email Not Received
1. Check spam/junk folder
2. Verify recipient email addresses
3. Check email service configuration
4. Review email service logs

### Report Generation Failed
1. Check queue for error message
2. Verify report configuration
3. Test report manually
4. Check database connectivity

### Large File Issues
1. Consider using CSV instead of Excel
2. Add filters to reduce data size
3. Increase timeout limits
4. Use async processing

## Support

For issues or questions:
1. Check the queue for error messages
2. Review the report history
3. Test the report manually
4. Contact system administrator

## Future Enhancements

Planned features:
- Conditional scheduling (only if data changes)
- Report templates with parameters
- Slack/Teams integration
- Mobile push notifications
- Advanced filtering options
- Report comparison (vs previous period)
