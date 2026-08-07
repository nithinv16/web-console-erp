# Email Integration for Invoice OCR

Automatically extract invoice data from email attachments sent to a designated email address.

## Overview

The email integration feature allows users to forward invoices to a designated email address, and the system will automatically:

1. Receive the email and extract attachments
2. Validate attachments (file type, size, content)
3. Process invoices using OCR
4. Extract structured data (vendor, amounts, line items, etc.)
5. Store results in the database
6. Send notifications on success/failure

## Setup

### 1. Configure Environment Variables

Add these variables to your `.env.local` file:

```env
# Designated email address for receiving invoices
OCR_EMAIL_ADDRESS=invoices@yourdomain.com

# Allowed senders (comma-separated, optional)
OCR_ALLOWED_SENDERS=vendor1@example.com,vendor2@example.com

# Allowed domains (comma-separated, optional)
OCR_ALLOWED_DOMAINS=example.com,trusted-vendor.com

# Max attachment size in bytes (default: 10MB)
OCR_MAX_ATTACHMENT_SIZE=10485760

# Auto-process emails (default: true)
OCR_AUTO_PROCESS=true

# Notification settings
OCR_NOTIFY_SUCCESS=false
OCR_NOTIFY_FAILURE=true
OCR_NOTIFICATION_EMAIL=admin@yourdomain.com

# Webhook security
OCR_WEBHOOK_SECRET=your-webhook-secret-key

# Email provider (sendgrid, mailgun, ses, etc.)
EMAIL_PROVIDER=sendgrid
```

### 2. Set Up Email Provider

Choose one of the following email providers:

#### Option A: SendGrid Inbound Parse

1. **Create SendGrid Account**
   - Go to [SendGrid](https://sendgrid.com/)
   - Create account and verify domain

2. **Configure Inbound Parse**
   - Go to Settings > Inbound Parse
   - Add your domain (e.g., `yourdomain.com`)
   - Set hostname: `invoices.yourdomain.com`
   - Set destination URL: `https://your-app.com/api/ocr/email-webhook`
   - Enable "POST the raw, full MIME message"

3. **Update DNS Records**
   ```
   Type: MX
   Host: invoices.yourdomain.com
   Value: mx.sendgrid.net
   Priority: 10
   ```

#### Option B: Mailgun Routes

1. **Create Mailgun Account**
   - Go to [Mailgun](https://www.mailgun.com/)
   - Add and verify your domain

2. **Create Route**
   - Go to Sending > Routes
   - Create new route
   - Match recipient: `invoices@yourdomain.com`
   - Forward to URL: `https://your-app.com/api/ocr/email-webhook`
   - Store and notify

3. **Update DNS Records**
   ```
   Type: MX
   Host: yourdomain.com
   Value: mxa.mailgun.org
   Priority: 10
   
   Type: MX
   Host: yourdomain.com
   Value: mxb.mailgun.org
   Priority: 10
   ```

#### Option C: AWS SES + Lambda

1. **Set Up SES**
   - Verify domain in AWS SES
   - Create receipt rule set
   - Add rule to forward to Lambda

2. **Create Lambda Function**
   ```javascript
   exports.handler = async (event) => {
     const axios = require('axios');
     
     // Parse SES event
     const message = event.Records[0].ses.mail;
     
     // Forward to webhook
     await axios.post('https://your-app.com/api/ocr/email-webhook', {
       from: message.source,
       to: message.destination[0],
       subject: message.commonHeaders.subject,
       // ... parse attachments
     });
   };
   ```

3. **Update DNS Records**
   ```
   Type: MX
   Host: yourdomain.com
   Value: inbound-smtp.us-east-1.amazonaws.com
   Priority: 10
   ```

### 3. Run Database Migration

```bash
# Apply the migration
psql -h your-db-host -U your-db-user -d your-db-name -f sql/ocr_email_integration_migration.sql

# Or using Supabase CLI
supabase db push
```

### 4. Test the Integration

Send a test email with an invoice attachment:

```bash
# Using curl to simulate webhook
curl -X POST https://your-app.com/api/ocr/email-webhook \
  -H "Content-Type: application/json" \
  -H "x-webhook-signature: your-signature" \
  -d '{
    "from": "vendor@example.com",
    "to": "invoices@yourdomain.com",
    "subject": "Invoice #12345",
    "attachments": {
      "invoice.pdf": {
        "type": "application/pdf",
        "content": "base64-encoded-content",
        "encoding": "base64"
      }
    }
  }'
```

## Usage

### Sending Invoices via Email

Users can forward invoices to the designated email address:

```
To: invoices@yourdomain.com
Subject: Invoice from Vendor XYZ
Attachments: invoice.pdf
```

The system will:
1. Validate the sender (if whitelist is configured)
2. Extract and validate attachments
3. Process invoices using OCR
4. Store extracted data in database
5. Send notification (if configured)

### Supported File Formats

- PDF (`.pdf`)
- JPEG (`.jpg`, `.jpeg`)
- PNG (`.png`)
- TIFF (`.tiff`, `.tif`)
- BMP (`.bmp`)

### File Size Limits

- Default: 10MB per attachment
- Configurable via `OCR_MAX_ATTACHMENT_SIZE`

### Sender Restrictions

Configure allowed senders in two ways:

1. **Whitelist specific emails:**
   ```env
   OCR_ALLOWED_SENDERS=vendor1@example.com,vendor2@example.com
   ```

2. **Whitelist domains:**
   ```env
   OCR_ALLOWED_DOMAINS=example.com,trusted-vendor.com
   ```

If neither is configured, all senders are allowed.

## API Reference

### POST /api/ocr/email-webhook

Webhook endpoint for incoming emails.

**Headers:**
- `Content-Type: application/json`
- `x-webhook-signature: <signature>` (optional, for security)
- `x-email-provider: <provider>` (optional, defaults to sendgrid)

**Request Body:**
```json
{
  "from": "vendor@example.com",
  "to": "invoices@yourdomain.com",
  "subject": "Invoice #12345",
  "text": "Email body text",
  "timestamp": "2024-01-15T10:30:00Z",
  "attachments": {
    "invoice.pdf": {
      "type": "application/pdf",
      "content": "base64-encoded-content",
      "encoding": "base64"
    }
  }
}
```

**Response:**
```json
{
  "success": true,
  "emailId": "email_1234567890",
  "processedAttachments": 1,
  "invoicesExtracted": 1,
  "results": [
    {
      "filename": "invoice.pdf",
      "processed": true,
      "isInvoice": true,
      "needsReview": false
    }
  ]
}
```

### GET /api/ocr/email-webhook

Health check endpoint.

**Response:**
```json
{
  "status": "ok",
  "service": "OCR Email Integration",
  "designatedEmail": "invoices@yourdomain.com"
}
```

## Programmatic Usage

### Process Email Directly

```typescript
import { emailIntegrationService, IncomingEmail } from '@/lib/services/ocr/email-integration';

const email: IncomingEmail = {
  id: 'email_123',
  from: 'vendor@example.com',
  to: 'invoices@yourdomain.com',
  subject: 'Invoice #12345',
  body: 'Please find attached invoice',
  receivedAt: new Date(),
  attachments: [
    {
      filename: 'invoice.pdf',
      contentType: 'application/pdf',
      size: 102400,
      content: Buffer.from('...'),
    },
  ],
};

const result = await emailIntegrationService.processIncomingEmail(email);

console.log(`Processed ${result.processedAttachments} attachments`);
console.log(`Extracted ${result.invoicesExtracted} invoices`);

for (const attachment of result.results) {
  if (attachment.isInvoice && attachment.data) {
    console.log(`Invoice #${attachment.data.invoiceNumber}`);
    console.log(`Vendor: ${attachment.data.vendorName}`);
    console.log(`Amount: ${attachment.data.totalAmount}`);
  }
}
```

### Configure Allowed Senders

```typescript
import { emailIntegrationService } from '@/lib/services/ocr/email-integration';

// Add allowed sender
emailIntegrationService.addAllowedSender('vendor@example.com');

// Add allowed domain
emailIntegrationService.addAllowedDomain('trusted-vendor.com');

// Remove allowed sender
emailIntegrationService.removeAllowedSender('old-vendor@example.com');

// Update configuration
emailIntegrationService.updateConfig({
  maxAttachmentSize: 20 * 1024 * 1024, // 20MB
  notifyOnSuccess: true,
  notificationEmail: 'admin@yourdomain.com',
});
```

## Database Schema

### ocr_email_processing

Stores email processing records.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| email_id | TEXT | Unique email identifier |
| from_email | TEXT | Sender email address |
| subject | TEXT | Email subject |
| received_at | TIMESTAMPTZ | When email was received |
| total_attachments | INTEGER | Total number of attachments |
| processed_attachments | INTEGER | Successfully processed attachments |
| invoices_extracted | INTEGER | Number of invoices extracted |
| processing_status | TEXT | success, partial, failed, no_invoices |
| batch_id | TEXT | Reference to OCR batch job |

### ocr_email_attachments

Stores individual attachment processing results.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| email_processing_id | UUID | Foreign key to ocr_email_processing |
| filename | TEXT | Attachment filename |
| processed | BOOLEAN | Whether processing succeeded |
| is_invoice | BOOLEAN | Whether attachment is an invoice |
| error_message | TEXT | Error message if failed |
| vendor_name | TEXT | Extracted vendor name |
| vendor_gstin | TEXT | Extracted GSTIN |
| invoice_number | TEXT | Extracted invoice number |
| invoice_date | DATE | Extracted invoice date |
| total_amount | DECIMAL | Extracted total amount |
| confidence_score | DECIMAL | OCR confidence (0-1) |
| needs_review | BOOLEAN | Whether manual review is needed |

## Monitoring

### View Processing History

```sql
-- Recent email processing
SELECT 
  from_email,
  subject,
  received_at,
  total_attachments,
  processed_attachments,
  invoices_extracted,
  processing_status
FROM ocr_email_processing
ORDER BY received_at DESC
LIMIT 100;

-- Attachments needing review
SELECT 
  ep.from_email,
  ep.subject,
  ea.filename,
  ea.vendor_name,
  ea.invoice_number,
  ea.total_amount,
  ea.confidence_score
FROM ocr_email_attachments ea
JOIN ocr_email_processing ep ON ea.email_processing_id = ep.id
WHERE ea.needs_review = true
ORDER BY ep.received_at DESC;

-- Processing statistics
SELECT 
  DATE(received_at) as date,
  COUNT(*) as total_emails,
  SUM(processed_attachments) as total_processed,
  SUM(invoices_extracted) as total_invoices,
  AVG(processed_attachments::float / NULLIF(total_attachments, 0)) as success_rate
FROM ocr_email_processing
WHERE received_at >= NOW() - INTERVAL '30 days'
GROUP BY DATE(received_at)
ORDER BY date DESC;
```

## Troubleshooting

### Email Not Being Processed

1. **Check DNS records**
   ```bash
   dig MX invoices.yourdomain.com
   ```

2. **Verify webhook URL is accessible**
   ```bash
   curl https://your-app.com/api/ocr/email-webhook
   ```

3. **Check webhook logs**
   - SendGrid: Settings > Mail Settings > Inbound Parse > View Logs
   - Mailgun: Logs > Routes
   - AWS SES: CloudWatch Logs

4. **Verify sender is allowed**
   ```typescript
   const config = emailIntegrationService.getConfig();
   console.log('Allowed senders:', config.allowedSenders);
   console.log('Allowed domains:', config.allowedDomains);
   ```

### Low OCR Accuracy

1. **Enable image enhancement**
   - Already enabled by default in batch processor

2. **Check file quality**
   - Minimum 300 DPI recommended
   - Clear, well-lit images
   - No skew or rotation

3. **Try different OCR provider**
   - Google Document AI (best for Indian invoices)
   - Azure Form Recognizer
   - AWS Textract

### Attachments Being Rejected

1. **Check file size**
   ```env
   OCR_MAX_ATTACHMENT_SIZE=20971520  # 20MB
   ```

2. **Check file format**
   - Only PDF and images supported
   - Check `supportedFormats` in config

3. **Check filename**
   - Must contain invoice-related keywords
   - invoice, bill, receipt, etc.

## Security

### Webhook Signature Verification

Enable signature verification to prevent unauthorized access:

```env
OCR_WEBHOOK_SECRET=your-secret-key
```

The webhook will verify the `x-webhook-signature` header using HMAC-SHA256.

### Sender Whitelist

Restrict who can send invoices:

```env
# Only allow specific emails
OCR_ALLOWED_SENDERS=vendor1@example.com,vendor2@example.com

# Or allow entire domains
OCR_ALLOWED_DOMAINS=trusted-vendor.com,partner-company.com
```

### Rate Limiting

Implement rate limiting at the API gateway level to prevent abuse.

## Best Practices

1. **Start with a whitelist**
   - Only allow known vendors initially
   - Gradually expand as needed

2. **Monitor processing results**
   - Review low-confidence extractions
   - Track accuracy per vendor
   - Identify problematic formats

3. **Set up notifications**
   - Enable failure notifications
   - Review failed extractions promptly

4. **Regular backups**
   - Back up email processing records
   - Store original attachments if needed

5. **Test with sample invoices**
   - Test with various formats
   - Verify extraction accuracy
   - Adjust confidence thresholds

## Next Steps

After setting up email integration:

1. ✅ Configure email provider
2. ✅ Set up DNS records
3. ✅ Run database migration
4. ✅ Test with sample emails
5. ⏭️ Monitor processing results
6. ⏭️ Fine-tune confidence thresholds
7. ⏭️ Set up automated workflows

## Related Documentation

- [OCR Infrastructure Setup](./README.md)
- [Invoice Data Extraction](./INVOICE_EXTRACTION_QUICK_START.md)
- [Batch Processing](./BATCH_PROCESSING_README.md)
- [GSTIN Validation](./GSTIN_VALIDATION_README.md)

## Support

For issues or questions:
1. Check this documentation
2. Review email provider logs
3. Check application logs
4. Contact support team
