# WhatsApp Business API Integration

This module provides integration with WhatsApp Business API for sending messages, managing templates, and handling webhooks.

## Features

- ✅ Send text messages
- ✅ Send template messages (pre-approved)
- ✅ Send documents (PDFs, invoices, etc.)
- ✅ Webhook handling for message status updates
- ✅ Webhook handling for incoming messages
- ✅ Message tracking and logging
- ✅ Template management
- ✅ Rate limiting support

## Setup

### 1. Register with WhatsApp Business API

You need to register with a WhatsApp Business Solution Provider (BSP). Options include:

- **Meta Cloud API** (Recommended for small-medium businesses)
  - Free tier available
  - Easy setup
  - Direct integration with Meta
  - URL: https://developers.facebook.com/docs/whatsapp/cloud-api

- **Third-party BSPs** (For enterprise)
  - Twilio
  - MessageBird
  - Gupshup
  - Kaleyra

### 2. Get API Credentials

After registration, you'll receive:

1. **Phone Number ID**: Your WhatsApp Business phone number ID
2. **Access Token**: API access token
3. **Business Account ID**: Your WhatsApp Business Account ID
4. **Webhook Verify Token**: Token for webhook verification (you create this)

### 3. Configure Environment Variables

Add the following to your `.env.local` file:

```bash
# WhatsApp Business API Configuration
WHATSAPP_PHONE_NUMBER_ID=your_phone_number_id
WHATSAPP_ACCESS_TOKEN=your_access_token
WHATSAPP_BUSINESS_ACCOUNT_ID=your_business_account_id
WHATSAPP_WEBHOOK_VERIFY_TOKEN=your_webhook_verify_token
WHATSAPP_API_VERSION=v18.0
```

### 4. Set Up Webhooks

1. In your WhatsApp Business API dashboard, configure the webhook URL:
   ```
   https://yourdomain.com/api/whatsapp/webhook
   ```

2. Set the verify token (same as `WHATSAPP_WEBHOOK_VERIFY_TOKEN`)

3. Subscribe to the following webhook fields:
   - `messages` - For incoming messages
   - `message_status` - For delivery status updates

### 5. Run Database Migration

Execute the SQL migration to create required tables:

```bash
psql -d your_database -f sql/whatsapp_integration_migration.sql
```

Or use Supabase migration:

```bash
supabase db push
```

### 6. Create and Approve Message Templates

WhatsApp requires all template messages to be pre-approved. Create templates in the WhatsApp Business Manager:

1. Go to WhatsApp Business Manager
2. Navigate to Message Templates
3. Create templates for:
   - Invoice sharing
   - Payment reminders
   - Order confirmations
   - Payment confirmations
   - Daily summaries

Example template structure:

**Template Name**: `invoice_share`
**Category**: UTILITY
**Language**: English
**Content**:
```
Hi {{1}},

Your invoice #{{2}} for ₹{{3}} is ready.

View and download your invoice here: {{4}}

Thank you for your business!
```

## Usage

### Send Text Message

```typescript
import { whatsappAPI } from '@/lib/services/whatsapp/whatsapp-business-api';

const result = await whatsappAPI.sendTextMessage(
  '919876543210', // Phone number in E.164 format
  'Hello! Your order has been confirmed.'
);

if (result.success) {
  console.log('Message sent:', result.messageId);
} else {
  console.error('Error:', result.error);
}
```

### Send Template Message

```typescript
import { whatsappAPI } from '@/lib/services/whatsapp/whatsapp-business-api';
import { invoiceTemplate } from '@/lib/services/whatsapp/message-templates';

const template = invoiceTemplate(
  'John Doe',
  'INV-001',
  '₹5,000',
  'https://yourdomain.com/invoices/INV-001.pdf'
);

const result = await whatsappAPI.sendTemplateMessage(
  '919876543210',
  template
);
```

### Send Document (Invoice PDF)

```typescript
import { whatsappAPI } from '@/lib/services/whatsapp/whatsapp-business-api';

const result = await whatsappAPI.sendDocument(
  '919876543210',
  'https://yourdomain.com/invoices/INV-001.pdf',
  'Invoice_INV-001.pdf',
  'Your invoice for order #12345'
);
```

### Using the API Endpoint

```typescript
// Send via API
const response = await fetch('/api/whatsapp/send-message', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    to: '919876543210',
    type: 'template',
    template: {
      name: 'invoice_share',
      language: 'en',
      params: {
        customerName: 'John Doe',
        invoiceNumber: 'INV-001',
        amount: '₹5,000',
        invoiceLink: 'https://yourdomain.com/invoices/INV-001.pdf'
      }
    }
  })
});

const data = await response.json();
```

## Message Templates

Pre-defined templates are available in `message-templates.ts`:

- `invoiceTemplate` - Share invoice with customer
- `paymentReminderTemplate` - Send payment reminder
- `paymentConfirmationTemplate` - Confirm payment received
- `orderConfirmationTemplate` - Confirm order placement
- `orderStatusTemplate` - Update order status
- `lowStockAlertTemplate` - Alert about low stock
- `dailySummaryTemplate` - Daily business summary
- `welcomeTemplate` - Welcome new customer

## Webhook Handling

Webhooks are automatically handled by the `/api/whatsapp/webhook` endpoint:

- **Message Status Updates**: Automatically updates message status in database
- **Incoming Messages**: Logs incoming messages for processing
- **Verification**: Handles WhatsApp webhook verification

## Database Schema

### whatsapp_messages
Stores all outgoing messages with delivery status tracking.

### whatsapp_incoming_messages
Stores all incoming messages from customers.

### whatsapp_templates
Stores approved message templates.

### whatsapp_config
Stores WhatsApp configuration per company.

### whatsapp_message_queue
Queue for scheduled or failed messages.

## Rate Limiting

The system tracks daily message limits per company:

- Default: 1000 messages per day
- Configurable in `whatsapp_config` table
- Automatically resets daily

## Error Handling

All API calls include error handling:

```typescript
const result = await whatsappAPI.sendTextMessage(to, message);

if (!result.success) {
  // Handle error
  console.error('WhatsApp error:', result.error);
  
  // Common errors:
  // - Invalid phone number format
  // - Rate limit exceeded
  // - Template not approved
  // - Network timeout
}
```

## Testing

### Test in Sandbox Mode

WhatsApp provides a test phone number for development:

1. Add test numbers in WhatsApp Business Manager
2. Use test phone numbers for development
3. Test all message types before going live

### Verify Webhook

Test webhook verification:

```bash
curl "https://yourdomain.com/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=your_token&hub.challenge=test123"
```

Should return: `test123`

## Best Practices

1. **Always use E.164 format** for phone numbers: `+919876543210`
2. **Get template approval** before using in production
3. **Handle rate limits** gracefully
4. **Log all messages** for audit trail
5. **Respect opt-outs** - Don't message users who opted out
6. **Use templates** for marketing messages
7. **Keep messages concise** - WhatsApp is for quick communication
8. **Test thoroughly** in sandbox before production

## Compliance

- Follow WhatsApp Business Policy
- Get user consent before messaging
- Provide opt-out mechanism
- Don't send spam or promotional messages without consent
- Respect user privacy

## Troubleshooting

### Message not delivered

1. Check phone number format (E.164)
2. Verify recipient has WhatsApp
3. Check rate limits
4. Verify template is approved
5. Check API credentials

### Webhook not receiving updates

1. Verify webhook URL is publicly accessible
2. Check webhook verify token matches
3. Ensure HTTPS is enabled
4. Check webhook subscriptions in dashboard

### Template rejected

1. Review WhatsApp template guidelines
2. Avoid promotional language in UTILITY templates
3. Use proper variable placeholders
4. Resubmit with corrections

## Support

For issues with:
- **API Integration**: Check Meta documentation
- **Template Approval**: Contact WhatsApp support
- **Rate Limits**: Upgrade your WhatsApp Business account
- **Technical Issues**: Check logs in database

## Resources

- [WhatsApp Cloud API Documentation](https://developers.facebook.com/docs/whatsapp/cloud-api)
- [Message Templates Guide](https://developers.facebook.com/docs/whatsapp/message-templates)
- [Webhook Reference](https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks)
- [Business Policy](https://www.whatsapp.com/legal/business-policy)
