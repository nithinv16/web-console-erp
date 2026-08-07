# WhatsApp Business API Integration - Quick Start Guide

## Overview

This guide will help you set up WhatsApp Business API integration for your ERP system in under 30 minutes.

## Prerequisites

- Active WhatsApp Business Account
- Verified business phone number
- Meta Business Manager access
- Supabase database access

## Step 1: Register with WhatsApp Business API (10 minutes)

### Option A: Meta Cloud API (Recommended)

1. Go to [Meta for Developers](https://developers.facebook.com/)
2. Create a new app or use existing app
3. Add "WhatsApp" product to your app
4. Follow the setup wizard:
   - Select "Business" as app type
   - Add your business details
   - Verify your business phone number
   - Get your test phone number

### Option B: Third-Party Provider

Popular providers:
- **Twilio**: https://www.twilio.com/whatsapp
- **MessageBird**: https://messagebird.com/whatsapp
- **Gupshup**: https://www.gupshup.io/whatsapp-business-api

## Step 2: Get API Credentials (5 minutes)

From your WhatsApp Business API dashboard, collect:

1. **Phone Number ID**
   - Found in: WhatsApp > API Setup > Phone Numbers
   - Example: `123456789012345`

2. **Access Token**
   - Found in: WhatsApp > API Setup > Temporary Access Token
   - For production, create a System User token
   - Example: `EAABsbCS1iHgBAO7ZC9FZCxbqn...`

3. **Business Account ID**
   - Found in: WhatsApp > API Setup
   - Example: `123456789012345`

4. **Create Webhook Verify Token**
   - Create a random string (you choose this)
   - Example: `my_secure_verify_token_12345`

## Step 3: Configure Environment Variables (2 minutes)

Add to your `.env.local` file:

```bash
# WhatsApp Business API Configuration
WHATSAPP_PHONE_NUMBER_ID=123456789012345
WHATSAPP_ACCESS_TOKEN=EAABsbCS1iHgBAO7ZC9FZCxbqn...
WHATSAPP_BUSINESS_ACCOUNT_ID=123456789012345
WHATSAPP_WEBHOOK_VERIFY_TOKEN=my_secure_verify_token_12345
WHATSAPP_API_VERSION=v18.0
```

## Step 4: Run Database Migration (2 minutes)

Execute the SQL migration:

```bash
# Using Supabase CLI
supabase db push

# Or directly with psql
psql -d your_database -f sql/whatsapp_integration_migration.sql
```

This creates:
- `whatsapp_messages` - Outgoing messages
- `whatsapp_incoming_messages` - Incoming messages
- `whatsapp_templates` - Message templates
- `whatsapp_config` - Configuration per company
- `whatsapp_message_queue` - Message queue

## Step 5: Set Up Webhooks (5 minutes)

1. **Deploy your application** (if not already deployed)

2. **Configure webhook in Meta Dashboard**:
   - Go to WhatsApp > Configuration > Webhook
   - Callback URL: `https://yourdomain.com/api/whatsapp/webhook`
   - Verify Token: (same as `WHATSAPP_WEBHOOK_VERIFY_TOKEN`)
   - Click "Verify and Save"

3. **Subscribe to webhook fields**:
   - ✅ messages
   - ✅ message_status

## Step 6: Create Message Templates (10 minutes)

WhatsApp requires pre-approved templates. Create these essential templates:

### Template 1: Invoice Share

**Name**: `invoice_share`
**Category**: UTILITY
**Language**: English

```
Hi {{1}},

Your invoice #{{2}} for ₹{{3}} is ready.

View and download: {{4}}

Thank you for your business!
```

### Template 2: Payment Reminder

**Name**: `payment_reminder`
**Category**: UTILITY
**Language**: English

```
Hi {{1}},

Reminder: Payment of ₹{{2}} is due on {{3}}.

Pay now: {{4}}

Thank you!
```

### Template 3: Order Confirmation

**Name**: `order_confirmation`
**Category**: UTILITY
**Language**: English

```
Hi {{1}},

Your order #{{2}} has been confirmed!

Expected delivery: {{3}}

Track your order: {{4}}
```

### Template 4: Payment Confirmation

**Name**: `payment_confirmation`
**Category**: UTILITY
**Language**: English

```
Hi {{1}},

Payment received! ₹{{2}} for invoice #{{3}}

Payment date: {{4}}

Thank you for your business!
```

**Note**: Template approval takes 1-24 hours. You can test with pre-approved templates in sandbox mode.

## Step 7: Test the Integration (5 minutes)

### Test 1: Send a Text Message

```typescript
import { whatsappAPI } from '@/lib/services/whatsapp/whatsapp-business-api';

// Send test message
const result = await whatsappAPI.sendTextMessage(
  '919876543210', // Your test number
  'Hello! This is a test message from your ERP system.'
);

console.log(result);
```

### Test 2: Send a Template Message

```typescript
import { whatsappAPI } from '@/lib/services/whatsapp/whatsapp-business-api';
import { invoiceTemplate } from '@/lib/services/whatsapp/message-templates';

const template = invoiceTemplate(
  'Test User',
  'INV-TEST-001',
  '₹1,000',
  'https://example.com/invoice.pdf'
);

const result = await whatsappAPI.sendTemplateMessage(
  '919876543210',
  template
);

console.log(result);
```

### Test 3: Verify Webhook

```bash
curl "https://yourdomain.com/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=my_secure_verify_token_12345&hub.challenge=test123"
```

Expected response: `test123`

## Step 8: Configure Company Settings (2 minutes)

Add WhatsApp configuration for your company:

```sql
INSERT INTO whatsapp_config (
  company_id,
  phone_number_id,
  business_account_id,
  is_active,
  auto_invoice_sharing,
  auto_payment_reminders,
  auto_order_confirmations,
  daily_summary_enabled,
  daily_summary_time
) VALUES (
  'your-company-uuid',
  '123456789012345',
  '123456789012345',
  true,
  true,  -- Enable auto invoice sharing
  true,  -- Enable payment reminders
  true,  -- Enable order confirmations
  true,  -- Enable daily summary
  '09:00:00'  -- Send at 9 AM
);
```

## Usage Examples

### Send Invoice to Customer

```typescript
// In your invoice creation code
import { whatsappAPI } from '@/lib/services/whatsapp/whatsapp-business-api';
import { invoiceTemplate } from '@/lib/services/whatsapp/message-templates';

async function shareInvoiceViaWhatsApp(invoice: Invoice, customer: Customer) {
  // Generate invoice PDF URL
  const pdfUrl = await generateInvoicePDF(invoice);
  
  // Create template message
  const template = invoiceTemplate(
    customer.name,
    invoice.invoice_number,
    `₹${invoice.total_amount.toLocaleString('en-IN')}`,
    pdfUrl
  );
  
  // Send via WhatsApp
  const result = await whatsappAPI.sendTemplateMessage(
    customer.phone,
    template
  );
  
  if (result.success) {
    console.log('Invoice sent via WhatsApp:', result.messageId);
  }
}
```

### Send Payment Reminder

```typescript
import { whatsappAPI } from '@/lib/services/whatsapp/whatsapp-business-api';
import { paymentReminderTemplate } from '@/lib/services/whatsapp/message-templates';

async function sendPaymentReminder(invoice: Invoice, customer: Customer) {
  const template = paymentReminderTemplate(
    customer.name,
    `₹${invoice.balance_due.toLocaleString('en-IN')}`,
    invoice.due_date.toLocaleDateString('en-IN'),
    `https://yourdomain.com/pay/${invoice.id}`
  );
  
  await whatsappAPI.sendTemplateMessage(customer.phone, template);
}
```

### Send Order Confirmation

```typescript
import { whatsappAPI } from '@/lib/services/whatsapp/whatsapp-business-api';
import { orderConfirmationTemplate } from '@/lib/services/whatsapp/message-templates';

async function confirmOrder(order: Order, customer: Customer) {
  const template = orderConfirmationTemplate(
    customer.name,
    order.order_number,
    order.expected_delivery_date.toLocaleDateString('en-IN')
  );
  
  await whatsappAPI.sendTemplateMessage(customer.phone, template);
}
```

## Monitoring and Tracking

### View Message Status

```sql
-- Check recent messages
SELECT 
  recipient,
  message_type,
  status,
  sent_at,
  delivered_at,
  read_at
FROM whatsapp_messages
ORDER BY sent_at DESC
LIMIT 10;
```

### View Incoming Messages

```sql
-- Check incoming messages
SELECT 
  from_number,
  message_type,
  received_at,
  processed
FROM whatsapp_incoming_messages
ORDER BY received_at DESC
LIMIT 10;
```

### Check Daily Usage

```sql
-- Check daily message count
SELECT 
  company_id,
  messages_sent_today,
  messages_per_day,
  last_reset_date
FROM whatsapp_config;
```

## Troubleshooting

### Issue: Messages not sending

**Solution**:
1. Check phone number format (must be E.164: +919876543210)
2. Verify access token is valid
3. Check rate limits in `whatsapp_config`
4. Ensure template is approved

### Issue: Webhook not receiving updates

**Solution**:
1. Verify webhook URL is publicly accessible (HTTPS required)
2. Check verify token matches
3. Ensure webhook subscriptions are active
4. Check server logs for errors

### Issue: Template rejected

**Solution**:
1. Review WhatsApp template guidelines
2. Avoid promotional language in UTILITY templates
3. Use proper variable placeholders {{1}}, {{2}}, etc.
4. Resubmit with corrections

## Next Steps

1. ✅ **Implement automated invoice sharing** (Task 15.2)
2. ✅ **Set up payment reminders** (Task 15.3)
3. ✅ **Build order placement via WhatsApp** (Task 15.4)
4. ✅ **Add order status queries** (Task 15.5)
5. ✅ **Implement daily business summary** (Task 15.6)

## Production Checklist

Before going live:

- [ ] Replace temporary access token with permanent System User token
- [ ] All templates approved by WhatsApp
- [ ] Webhook URL is HTTPS and publicly accessible
- [ ] Rate limits configured appropriately
- [ ] Error handling and logging in place
- [ ] Opt-out mechanism implemented
- [ ] Privacy policy updated
- [ ] User consent obtained
- [ ] Tested with real customers
- [ ] Monitoring and alerts configured

## Support

- **WhatsApp API Issues**: Check [Meta Developer Docs](https://developers.facebook.com/docs/whatsapp)
- **Template Approval**: Contact WhatsApp Business Support
- **Technical Issues**: Check application logs and database

## Resources

- [WhatsApp Cloud API Documentation](https://developers.facebook.com/docs/whatsapp/cloud-api)
- [Message Templates Guide](https://developers.facebook.com/docs/whatsapp/message-templates)
- [Webhook Reference](https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks)
- [Business Policy](https://www.whatsapp.com/legal/business-policy)

---

**Estimated Setup Time**: 30-45 minutes
**Template Approval Time**: 1-24 hours
**Ready for Production**: After template approval
