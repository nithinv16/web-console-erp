# Report Export Service

## Overview

The Report Export Service provides comprehensive functionality for exporting reports to multiple formats (PDF, Excel, CSV) and automatic email delivery.

**Requirements:** 16.4

## Features

### Export Formats

1. **PDF Export**
   - Customizable page size (A4, Letter, Legal)
   - Portrait or landscape orientation
   - Professional formatting with headers and footers
   - Automatic page breaks
   - Summary sections

2. **Excel Export**
   - XLSX format with proper formatting
   - Auto-sized columns
   - Header row styling
   - Summary sheets
   - Compatible with Microsoft Excel and Google Sheets

3. **CSV Export**
   - Standard comma-separated values
   - Proper escaping of special characters
   - UTF-8 encoding
   - Compatible with all spreadsheet applications

### Email Delivery

- Send reports directly to recipients
- Support for multiple recipients (To, CC, BCC)
- Custom email subject and body
- HTML-formatted emails
- Attachment support for all export formats
- Delivery tracking and logging

### Scheduled Delivery

- Schedule automatic report generation and delivery
- Daily, weekly, or monthly schedules
- Timezone support
- Multiple recipient lists
- Active/inactive schedule management

## Usage

### Basic Export

```typescript
import { reportService } from '@/lib/services/reports/report-service'
import { reportExportService } from '@/lib/services/reports/report-export'

// Execute report
const report = await reportService.executeReport({
  reportId: 'sales-summary',
  parameters: { month: '2024-01' },
  companyId: 'company-123',
})

// Export to PDF
const pdfResult = await reportExportService.exportReport(report, {
  format: 'pdf',
  orientation: 'landscape',
  pageSize: 'A4',
  includeHeaders: true,
  includeFooter: true,
})

// Export to Excel
const excelResult = await reportExportService.exportReport(report, {
  format: 'excel',
  filename: 'sales-report.xlsx',
})

// Export to CSV
const csvResult = await reportExportService.exportReport(report, {
  format: 'csv',
  includeHeaders: true,
})
```

### Email Delivery

```typescript
import { reportEmailService } from '@/lib/services/reports/report-email'

// Send report via email
await reportEmailService.sendReport({
  to: ['manager@company.com', 'cfo@company.com'],
  cc: ['accountant@company.com'],
  subject: 'Monthly Sales Report',
  body: '<p>Please find attached the monthly sales report.</p>',
  attachments: [pdfResult],
})
```

### Schedule Automatic Delivery

```typescript
// Schedule daily report at 9 AM
await reportEmailService.scheduleReportEmail(
  'sales-summary',
  {
    type: 'daily',
    config: {
      time: '09:00',
      timezone: 'Asia/Kolkata',
    },
  },
  ['manager@company.com']
)

// Schedule weekly report on Monday
await reportEmailService.scheduleReportEmail(
  'weekly-inventory',
  {
    type: 'weekly',
    config: {
      dayOfWeek: 1, // Monday
      time: '08:00',
      timezone: 'Asia/Kolkata',
    },
  },
  ['warehouse@company.com']
)

// Schedule monthly report on 1st of month
await reportEmailService.scheduleReportEmail(
  'monthly-financials',
  {
    type: 'monthly',
    config: {
      dayOfMonth: 1,
      time: '10:00',
      timezone: 'Asia/Kolkata',
    },
  },
  ['cfo@company.com', 'accountant@company.com']
)
```

## API Endpoints

### Export Report

**POST** `/api/reports/export`

Export a report to the specified format.

**Request Body:**
```json
{
  "reportId": "sales-summary",
  "parameters": {
    "startDate": "2024-01-01",
    "endDate": "2024-01-31"
  },
  "filters": {
    "customerId": "customer-123"
  },
  "companyId": "company-123",
  "format": "pdf",
  "exportOptions": {
    "orientation": "landscape",
    "pageSize": "A4",
    "includeHeaders": true,
    "includeFooter": true
  },
  "emailDelivery": {
    "enabled": true,
    "recipients": ["manager@company.com"],
    "subject": "Sales Report",
    "body": "Please find attached the sales report."
  }
}
```

**Response (Download):**
- Content-Type: application/pdf | application/vnd.openxmlformats-officedocument.spreadsheetml.sheet | text/csv
- Content-Disposition: attachment; filename="report.pdf"
- Binary file data

**Response (Email):**
```json
{
  "success": true,
  "message": "Report exported and emailed successfully",
  "emailDelivery": {
    "success": true,
    "messageId": "msg_123456",
    "sentAt": "2024-01-15T10:30:00Z"
  },
  "filename": "sales-report.pdf",
  "size": 245678
}
```

### Schedule Email Delivery

**POST** `/api/reports/schedule-email`

Schedule automatic report email delivery.

**Request Body:**
```json
{
  "reportId": "sales-summary",
  "schedule": {
    "type": "daily",
    "config": {
      "time": "09:00",
      "timezone": "Asia/Kolkata"
    }
  },
  "recipients": ["manager@company.com"]
}
```

**Response:**
```json
{
  "success": true,
  "message": "Report email scheduled successfully"
}
```

**GET** `/api/reports/schedule-email?reportId=sales-summary`

Get scheduled email deliveries.

**Response:**
```json
{
  "success": true,
  "schedules": [
    {
      "id": "schedule-123",
      "report_id": "sales-summary",
      "schedule_type": "daily",
      "schedule_config": {
        "time": "09:00",
        "timezone": "Asia/Kolkata"
      },
      "recipients": ["manager@company.com"],
      "is_active": true,
      "created_at": "2024-01-01T00:00:00Z"
    }
  ]
}
```

**DELETE** `/api/reports/schedule-email?scheduleId=schedule-123`

Cancel a scheduled email delivery.

**Response:**
```json
{
  "success": true,
  "message": "Scheduled email cancelled successfully"
}
```

## React Component

Use the `ReportExport` component for a complete export UI:

```tsx
import { ReportExport } from '@/components/reports/ReportExport'

function ReportPage() {
  const [exportOpen, setExportOpen] = useState(false)

  return (
    <>
      <Button onClick={() => setExportOpen(true)}>
        Export Report
      </Button>

      <ReportExport
        reportId="sales-summary"
        reportName="Sales Summary"
        parameters={{ month: '2024-01' }}
        companyId="company-123"
        open={exportOpen}
        onOpenChange={setExportOpen}
      />
    </>
  )
}
```

## Database Schema

### Scheduled Report Emails

```sql
CREATE TABLE scheduled_report_emails (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id TEXT NOT NULL,
  schedule_type TEXT NOT NULL CHECK (schedule_type IN ('daily', 'weekly', 'monthly')),
  schedule_config JSONB NOT NULL,
  recipients TEXT[] NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_scheduled_emails_report ON scheduled_report_emails(report_id);
CREATE INDEX idx_scheduled_emails_active ON scheduled_report_emails(is_active);
```

### Email Delivery Log

```sql
CREATE TABLE report_email_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  recipients TEXT[] NOT NULL,
  subject TEXT NOT NULL,
  message_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
  error_message TEXT,
  sent_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_email_log_status ON report_email_log(status);
CREATE INDEX idx_email_log_sent_at ON report_email_log(sent_at);
```

## Dependencies

Add these packages to your `package.json`:

```json
{
  "dependencies": {
    "xlsx": "^0.18.5",
    "pdfkit": "^0.13.0",
    "@types/pdfkit": "^0.12.12"
  }
}
```

## Email Service Integration

The service is designed to work with popular email providers. Configure your preferred provider:

### Resend (Recommended)

```typescript
// .env
RESEND_API_KEY=re_xxxxx

// lib/services/reports/report-email.ts
import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY)

private async sendEmail(payload: any): Promise<string> {
  const { data } = await resend.emails.send({
    from: 'reports@yourcompany.com',
    ...payload,
  })
  return data.id
}
```

### SendGrid

```typescript
// .env
SENDGRID_API_KEY=SG.xxxxx

// lib/services/reports/report-email.ts
import sgMail from '@sendgrid/mail'

sgMail.setApiKey(process.env.SENDGRID_API_KEY!)

private async sendEmail(payload: any): Promise<string> {
  const [response] = await sgMail.send({
    from: 'reports@yourcompany.com',
    ...payload,
  })
  return response.headers['x-message-id']
}
```

### AWS SES

```typescript
// .env
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=xxxxx
AWS_SECRET_ACCESS_KEY=xxxxx

// lib/services/reports/report-email.ts
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses'

const ses = new SESClient({ region: process.env.AWS_REGION })

private async sendEmail(payload: any): Promise<string> {
  const command = new SendEmailCommand({
    Source: 'reports@yourcompany.com',
    Destination: {
      ToAddresses: payload.to,
    },
    Message: {
      Subject: { Data: payload.subject },
      Body: { Html: { Data: payload.html } },
    },
  })
  const response = await ses.send(command)
  return response.MessageId!
}
```

## Error Handling

The service includes comprehensive error handling:

- **Validation Errors**: Invalid email addresses, missing required fields
- **Export Errors**: Failed PDF/Excel/CSV generation
- **Email Errors**: Failed email delivery, invalid recipients
- **Database Errors**: Failed to save schedules or logs

All errors are logged and returned with appropriate error codes.

## Performance Considerations

- **Large Reports**: Consider implementing async generation for reports with >10,000 rows
- **Email Attachments**: Limit attachment size to 10MB
- **Scheduled Jobs**: Use a job queue (e.g., Bull, BullMQ) for scheduled email delivery
- **Caching**: Cache frequently generated reports to improve performance

## Security

- **Email Validation**: All email addresses are validated before sending
- **Access Control**: Ensure users have permission to export reports
- **Data Privacy**: Sensitive data should be masked or excluded from exports
- **Rate Limiting**: Implement rate limiting on export endpoints

## Testing

```typescript
// Test export functionality
describe('ReportExportService', () => {
  it('should export report to PDF', async () => {
    const result = await reportExportService.exportReport(mockReport, {
      format: 'pdf',
    })
    expect(result.mimeType).toBe('application/pdf')
    expect(result.data).toBeInstanceOf(Buffer)
  })

  it('should export report to Excel', async () => {
    const result = await reportExportService.exportReport(mockReport, {
      format: 'excel',
    })
    expect(result.filename).toMatch(/\.xlsx$/)
  })

  it('should send report via email', async () => {
    const result = await reportEmailService.sendReport({
      to: ['test@example.com'],
      subject: 'Test Report',
      body: 'Test body',
      attachments: [mockExportResult],
    })
    expect(result.success).toBe(true)
  })
})
```

## Troubleshooting

### PDF Generation Issues

- Ensure pdfkit is properly installed
- Check for memory issues with large reports
- Verify font availability for special characters

### Excel Export Issues

- Ensure xlsx library is installed
- Check for data type compatibility
- Verify column width calculations

### Email Delivery Issues

- Verify email service credentials
- Check spam filters and email reputation
- Ensure proper DNS configuration (SPF, DKIM, DMARC)

## Future Enhancements

- [ ] Support for custom templates
- [ ] Watermark support for PDFs
- [ ] Chart and graph embedding
- [ ] Multi-sheet Excel exports
- [ ] Compressed ZIP exports for multiple reports
- [ ] Report preview before export
- [ ] Export history and analytics
