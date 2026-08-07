# Webhook System - Installation Guide

## Overview

This guide will walk you through installing and configuring the webhook system in your ERP application.

## Prerequisites

- PostgreSQL database (via Supabase)
- Node.js 18+ with TypeScript
- Access to database migration tools
- Admin access to the ERP system

## Installation Steps

### Step 1: Run Database Migration

Apply the webhook system migration to create the necessary tables and functions:

```bash
# Using psql
psql -h your-supabase-host \
     -U postgres \
     -d your-database \
     -f sql/webhook_system_migration.sql

# Or using Supabase CLI
supabase db push
```

**What this creates:**
- `webhook_registrations` table
- `webhook_events` table
- `webhook_event_types` table
- Database functions for webhook processing
- Row-level security policies
- 23 predefined event types

### Step 2: Verify Migration

Check that tables were created successfully:

```sql
-- Check tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_name LIKE 'webhook%';

-- Check event types were seeded
SELECT COUNT(*) FROM webhook_event_types;
-- Should return 23

-- Check functions exist
SELECT routine_name 
FROM information_schema.routines 
WHERE routine_name LIKE '%webhook%';
```

### Step 3: Configure Environment Variables

Add webhook configuration to your `.env.local`:

```bash
# Webhook Configuration
WEBHOOK_SECRET_KEY=your-secret-key-here
WEBHOOK_PROCESSING_ENABLED=true
WEBHOOK_PROCESSING_INTERVAL=60000  # 60 seconds
WEBHOOK_MAX_RETRIES=3
WEBHOOK_RETRY_DELAY=60  # seconds
```

### Step 4: Import Webhook Service

The webhook service is already created at `lib/services/webhook.ts`. Import it in your code:

```typescript
import { webhookService } from '@/lib/services/webhook';
```

### Step 5: Test Installation

Create a test script to verify the installation:

```typescript
// scripts/test-webhook-installation.ts
import { webhookService } from '@/lib/services/webhook';

async function testInstallation() {
  try {
    console.log('Testing webhook installation...\n');

    // Test 1: Get event types
    console.log('1. Fetching event types...');
    const eventTypes = await webhookService.getEventTypes();
    console.log(`✅ Found ${eventTypes.length} event types\n`);

    // Test 2: Register a test webhook
    console.log('2. Registering test webhook...');
    const webhook = await webhookService.registerWebhook({
      company_id: 'test-company-id',
      name: 'Test Webhook',
      url: 'https://webhook.site/unique-id', // Use webhook.site for testing
      events: ['order.created'],
      description: 'Test webhook for installation verification',
    });
    console.log(`✅ Webhook registered: ${webhook.id}`);
    console.log(`   Secret key: ${webhook.secret_key}\n`);

    // Test 3: Trigger a test event
    console.log('3. Triggering test event...');
    const events = await webhookService.triggerEvent({
      company_id: 'test-company-id',
      event_type: 'order.created',
      event_data: {
        order_id: 'test-order-123',
        test: true,
      },
    });
    console.log(`✅ Triggered ${events.length} webhook(s)\n`);

    // Test 4: Get webhook statistics
    console.log('4. Fetching webhook statistics...');
    const stats = await webhookService.getWebhookStatistics('test-company-id');
    console.log(`✅ Statistics retrieved:`);
    console.log(`   Total events: ${stats.total_events}`);
    console.log(`   Success rate: ${stats.success_rate}%\n`);

    // Test 5: Cleanup
    console.log('5. Cleaning up test webhook...');
    await webhookService.deleteWebhook(webhook.id);
    console.log('✅ Test webhook deleted\n');

    console.log('🎉 Installation test completed successfully!');
  } catch (error) {
    console.error('❌ Installation test failed:', error);
    process.exit(1);
  }
}

testInstallation();
```

Run the test:

```bash
npx tsx scripts/test-webhook-installation.ts
```

### Step 6: Set Up Background Processing (Optional)

For production, set up a background worker to process webhook events:

#### Option A: Using Node.js Cron

```typescript
// lib/workers/webhook-processor.ts
import cron from 'node-cron';
import { webhookService } from '@/lib/services/webhook';

// Process webhooks every minute
cron.schedule('* * * * *', async () => {
  try {
    const processed = await webhookService.processWebhookEvents();
    console.log(`Processed ${processed} webhook events`);
  } catch (error) {
    console.error('Error processing webhooks:', error);
  }
});

// Cleanup old events daily at 2 AM
cron.schedule('0 2 * * *', async () => {
  try {
    const deleted = await webhookService.cleanupOldEvents(90);
    console.log(`Cleaned up ${deleted} old webhook events`);
  } catch (error) {
    console.error('Error cleaning up webhooks:', error);
  }
});
```

#### Option B: Using Vercel Cron Jobs

Create `app/api/cron/webhooks/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { webhookService } from '@/lib/services/webhook';

export async function GET(request: NextRequest) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const processed = await webhookService.processWebhookEvents();
    return NextResponse.json({ 
      success: true, 
      processed 
    });
  } catch (error) {
    console.error('Error processing webhooks:', error);
    return NextResponse.json({ 
      success: false, 
      error: 'Processing failed' 
    }, { status: 500 });
  }
}
```

Add to `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/webhooks",
      "schedule": "* * * * *"
    }
  ]
}
```

#### Option C: Using Supabase Edge Functions

Create a Supabase Edge Function:

```typescript
// supabase/functions/process-webhooks/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

serve(async (req) => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  const { data, error } = await supabase.rpc('get_pending_webhook_events', {
    p_limit: 100,
  });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
    });
  }

  // Process events...
  
  return new Response(JSON.stringify({ processed: data.length }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
```

### Step 7: Configure Monitoring (Optional)

Set up monitoring for webhook health:

```typescript
// lib/monitoring/webhook-monitor.ts
import { webhookService } from '@/lib/services/webhook';

export async function monitorWebhookHealth(companyId: string) {
  const stats = await webhookService.getWebhookStatistics(companyId);

  // Alert if success rate is low
  if (stats.success_rate < 90) {
    console.warn(`⚠️ Webhook success rate is low: ${stats.success_rate}%`);
    // Send alert to monitoring service
  }

  // Alert if too many pending events
  if (stats.pending_events > 100) {
    console.warn(`⚠️ High number of pending webhook events: ${stats.pending_events}`);
    // Send alert to monitoring service
  }

  // Alert if too many failed events
  if (stats.failed_events > 50) {
    console.warn(`⚠️ High number of failed webhook events: ${stats.failed_events}`);
    // Send alert to monitoring service
  }

  return stats;
}
```

## Post-Installation

### 1. Create Your First Webhook

```typescript
import { webhookService } from '@/lib/services/webhook';

const webhook = await webhookService.registerWebhook({
  company_id: 'your-company-id',
  name: 'Production Webhook',
  url: 'https://your-app.com/webhooks/erp',
  events: ['order.created', 'order.confirmed'],
  headers: {
    'Authorization': 'Bearer your-api-token',
  },
});

console.log('Webhook ID:', webhook.id);
console.log('Secret Key:', webhook.secret_key); // Save this!
```

### 2. Test Your Webhook

```typescript
const result = await webhookService.testWebhook(webhook.id);

if (result.success) {
  console.log('✅ Webhook is working!');
} else {
  console.error('❌ Webhook test failed:', result.error);
}
```

### 3. Integrate with Your Code

Add webhook triggers to your business logic:

```typescript
// In your order creation code
async function createOrder(orderData: any) {
  const order = await db.orders.create(orderData);
  
  // Trigger webhook
  await webhookService.triggerEvent({
    company_id: order.company_id,
    event_type: 'order.created',
    event_data: {
      order_id: order.id,
      customer_id: order.customer_id,
      total_amount: order.total_amount,
    },
  });
  
  return order;
}
```

## Verification Checklist

- [ ] Database migration completed successfully
- [ ] All tables created (webhook_registrations, webhook_events, webhook_event_types)
- [ ] 23 event types seeded
- [ ] Database functions created
- [ ] RLS policies applied
- [ ] Environment variables configured
- [ ] Test webhook registered successfully
- [ ] Test event triggered successfully
- [ ] Webhook statistics retrieved
- [ ] Background processing configured (if needed)
- [ ] Monitoring set up (if needed)

## Troubleshooting

### Migration Fails

**Error:** Table already exists
```
Solution: Drop existing tables or use IF NOT EXISTS (already in migration)
```

**Error:** Permission denied
```
Solution: Ensure you have admin/superuser access to the database
```

### Webhook Registration Fails

**Error:** Invalid URL
```
Solution: Ensure URL is valid and uses HTTPS in production
```

**Error:** Invalid event types
```
Solution: Check that event types exist in webhook_event_types table
```

### Webhook Delivery Fails

**Error:** Connection timeout
```
Solution: Increase timeout_seconds in webhook configuration
```

**Error:** Invalid signature
```
Solution: Verify secret key matches on both sides
```

### Background Processing Not Working

**Error:** Events not being processed
```
Solution: 
1. Check that background worker is running
2. Verify WEBHOOK_PROCESSING_ENABLED=true
3. Check logs for errors
```

## Uninstallation

To remove the webhook system:

```sql
-- Drop tables (cascades to related data)
DROP TABLE IF EXISTS webhook_events CASCADE;
DROP TABLE IF EXISTS webhook_registrations CASCADE;
DROP TABLE IF EXISTS webhook_event_types CASCADE;

-- Drop functions
DROP FUNCTION IF EXISTS get_pending_webhook_events;
DROP FUNCTION IF EXISTS update_webhook_event_status;
DROP FUNCTION IF EXISTS increment_webhook_retry_count;
DROP FUNCTION IF EXISTS get_webhook_statistics;
DROP FUNCTION IF EXISTS cleanup_old_webhook_events;
DROP FUNCTION IF EXISTS update_webhook_updated_at;
```

## Support

For help with installation:
- Review the [Quick Start Guide](WEBHOOK_SYSTEM_QUICK_START.md)
- Check the [Full Documentation](lib/services/WEBHOOK_SERVICE_README.md)
- Review database logs for errors
- Contact support with error details

## Next Steps

After installation:
1. Read the [Quick Start Guide](WEBHOOK_SYSTEM_QUICK_START.md)
2. Review [Usage Examples](lib/services/WEBHOOK_SERVICE_README.md)
3. Set up webhook management UI
4. Configure monitoring and alerts
5. Integrate webhooks into your workflows

## Security Notes

- Always use HTTPS in production
- Store secret keys securely (environment variables)
- Verify webhook signatures on receiving end
- Implement rate limiting on webhook endpoints
- Monitor webhook activity for suspicious patterns
- Rotate secret keys periodically

## Performance Notes

- Background processing recommended for production
- Consider using job queue for high-volume webhooks
- Monitor webhook delivery latency
- Set appropriate timeout values
- Clean up old events regularly

---

**Installation Complete!** 🎉

Your webhook system is now ready to use. Start by registering your first webhook and triggering test events.
