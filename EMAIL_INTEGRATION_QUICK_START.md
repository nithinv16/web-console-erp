# Email Integration Quick Start Guide

Automatically process invoice attachments from emails sent to a designated address.

## Quick Setup (5 minutes)

### 1. Configure Environment

Add to `.env.local`:

```env
OCR_EMAIL_ADDRESS=invoices@yourdomain.com
OCR_WEBHOOK_SECRET=your-secret-key-here
EMAIL_PROVIDER=sendgrid
```

### 2. Run Database Migration

```bash
psql -h your-db-host -U your-db-user -d your-db-name -f sql/ocr_email_integration_migration.sql
```

### 3. Set Up Email Provider

**SendGrid (Recommended):**

1. Go to SendGrid > Settings > Inbound Parse
2. Add domain: `yourdomain.com`
3. Set hostname: `invoices.yourdomain.com`
4. Set URL: `https://your-app.com/api/ocr/email-webhook`
5. Update DNS:
   ```
   Type: MX
   Host: invoices.yourdomain.com
   Value: mx.sendgrid.net
   Priority: 10
   ```

### 4. Test It

Send an email with an invoice attachment to `invoices@yourdomain.com`

## Usage

### Send Invoice via Email

```
To: invoices@yourdomain.com
Subject: Invoice from Vendor XYZ
Attachments: invoice.pdf
```

The system will automatically:
- ✅ Extract attachments
- ✅ Process with OCR
- ✅ Extract invoice data
- ✅ Store in database
- ✅ Send notifications (if configured)

### View Results

```sql
-- Recent processed emails
SELECT * FROM ocr_email_processing 
ORDER BY received_at DESC 
LIMIT 10;

-- Extracted invoices
SELECT 
  filename,
  vendor_name,
  invoice_number,
  total_amount,
  confidence_score
FROM ocr_email_attachments
WHERE is_invoice = true
ORDER BY created_at DESC;
```

## Configuration Options

### Restrict Senders

```env
# Allow specific emails
OCR_ALLOWED_SENDERS=vendor1@example.com,vendor2@example.com

# Or allow domains
OCR_ALLOWED_DOMAINS=trusted-vendor.com
```

### Adjust Limits

```env
# Max attachment size (default: 10MB)
OCR_MAX_ATTACHMENT_SIZE=20971520

# Auto-process (default: true)
OCR_AUTO_PROCESS=true
```

### Enable Notifications

```env
OCR_NOTIFY_SUCCESS=true
OCR_NOTIFY_FAILURE=true
OCR_NOTIFICATION_EMAIL=admin@yourdomain.com
```

## Supported Formats

- ✅ PDF (`.pdf`)
- ✅ JPEG (`.jpg`, `.jpeg`)
- ✅ PNG (`.png`)
- ✅ TIFF (`.tiff`, `.tif`)
- ✅ BMP (`.bmp`)

## Troubleshooting

### Email not being received?

1. Check DNS records: `dig MX invoices.yourdomain.com`
2. Verify webhook URL: `curl https://your-app.com/api/ocr/email-webhook`
3. Check email provider logs

### Low accuracy?

1. Ensure images are high quality (300+ DPI)
2. Check OCR provider configuration
3. Enable image enhancement (already enabled by default)

### Attachments rejected?

1. Check file size limit
2. Verify file format is supported
3. Ensure filename contains invoice keywords

## Next Steps

1. ✅ Set up email provider
2. ✅ Test with sample invoices
3. ⏭️ Configure sender whitelist
4. ⏭️ Set up monitoring dashboard
5. ⏭️ Enable notifications
6. ⏭️ Fine-tune confidence thresholds

## API Endpoint

**Webhook URL:** `https://your-app.com/api/ocr/email-webhook`

**Health Check:**
```bash
curl https://your-app.com/api/ocr/email-webhook
```

**Response:**
```json
{
  "status": "ok",
  "service": "OCR Email Integration",
  "designatedEmail": "invoices@yourdomain.com"
}
```

## Full Documentation

See [EMAIL_INTEGRATION_README.md](./lib/services/ocr/EMAIL_INTEGRATION_README.md) for complete documentation.

## Task Completion

✅ **Task 21.10: Implement email integration**
- Auto-extract from email attachments
- Process forwarded invoices
- Designated email address
- Requirements: 22.9

## Related Features

- [OCR Infrastructure](./lib/services/ocr/README.md)
- [Batch Processing](./lib/services/ocr/BATCH_PROCESSING_README.md)
- [Invoice Extraction](./lib/services/ocr/INVOICE_EXTRACTION_QUICK_START.md)
- [GSTIN Validation](./lib/services/ocr/GSTIN_VALIDATION_README.md)
