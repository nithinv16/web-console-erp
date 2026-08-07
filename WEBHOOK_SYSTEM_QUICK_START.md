# Webhook System - Quick Start Guide

## Overview

The Webhook System allows external applications to receive real-time notifications about events in the ERP system. This guide will help you get started with webhooks in 5 minutes.

## Prerequisites

1. Run the webhook migration:
```bash
# Apply the webhook system migration
psql -h your-db-host -U your-user -d your-database -f sql/webhook_system_migration.sql
```

2. Import the webhook service in your code:
```typescript
import { webhookService } from '@/lib/services/webhook';
```

## Quick Start

### Step 1: Register a Webhook (2 minutes)

```typescript
const webhook = await webhookService.registerWebhook({
  company_id: 'your-company-id',
  name: 'My First Webhook',
  url: 'https://your-app.com/webhooks/erp',
  events: ['order.created', 'order.confirmed'],
  description: 'Receive order notifications',
});

// Save the secret key - you'll need it to verify signatures
console.log('Secret Key:', webhook.secret_key);
```

### Step 2: Create a Webhook Endpoint (2 minutes)

Create a file `app/api/webhooks/erp/route.ts`:

```typescript
import { webhookService } from '@/lib/services/webhook';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    // Get signature from header
    const signature = request.headers.get('X-Webhook-Signature');
    if (!signature) {
      return NextResponse.json({ error: 'Missing signature' }, { status: 401 });
    }

    // Parse payload
    const payload = await request.json();

    // Verify signature
    const secretKey = process.env.WEBHOOK_SECRET_KEY!;
    const isValid = webhookService.verifySignature(payload, signature, secretKey);

    if (!isValid) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    // Process the webhook
    console.log('Received webhook:', payload.event_type);
    console.log('Data:', payload.data);

    // Your business logic here
    switch (payload.event_type) {
      case 'order.created':
        // Handle new order
        break;
      case 'order.confirmed':
        // Handle order confirmation
        break;
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Webhook error:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
```

### Step 3: Trigger a Webhook (1 minute)

```typescript
// In your order creation code
await webhookService.triggerEvent({
  company_id: 'your-company-id',
  event_type: 'order.created',
  event_data: {
    order_id: 'order-123',
    customer_id: 'customer-456',
    total_amount: 1500.00,
    status: 'pending',
  },
});
```

That's it! Your webhook is now set up and will receive notifications.

## Common Use Cases

### 1. Order Notifications

```typescript
// Register webhook for order events
const webhook = await webhookService.registerWebhook({
  company_id: companyId,
  name: 'Order Notifications',
  url: 'https://your-app.com/webhooks/orders',
  events: [
    'order.created',
    'order.confirmed',
    'order.shipped',
    'order.delivered',
  ],
});

// Trigger when order is created
await webhookService.triggerEvent({
  company_id: companyId,
  event_type: 'order.created',
  event_data: { order_id, customer_id, total_amount },
});
```

### 2. Inventory Alerts

```typescript
// Register webhook for inventory events
const webhook = await webhookService.registerWebhook({
  company_id: companyId,
  name: 'Inventory Alerts',
  url: 'https://your-app.com/webhooks/inventory',
  events: [
    'inventory.low_stock',
    'inventory.out_of_stock',
  ],
});

// Trigger when stock is low
await webhookService.triggerEvent({
  company_id: companyId,
  event_type: 'inventory.low_stock',
  event_data: {
    product_id,
    product_name,
    current_quantity,
    reorder_point,
  },
});
```

### 3. Payment Notifications

```typescript
// Register webhook for payment events
const webhook = await webhookService.registerWebhook({
  company_id: companyId,
  name: 'Payment Notifications',
  url: 'https://your-app.com/webhooks/payments',
  events: [
    'payment.received',
    'payment.failed',
    'invoice.overdue',
  ],
});

// Trigger when payment is received
await webhookService.triggerEvent({
  company_id: companyId,
  event_type: 'payment.received',
  event_data: {
    payment_id,
    invoice_id,
    amount,
    payment_method,
  },
});
```

## Testing Your Webhook

### Test Webhook Endpoint

```typescript
const result = await webhookService.testWebhook(webhookId);

if (result.success) {
  console.log('✅ Webhook test successful');
  console.log('Status:', result.status_code);
} else {
  console.error('❌ Webhook test failed:', result.error);
}
```

### View Webhook Statistics

```typescript
const stats = await webhookService.getWebhookStatistics(companyId, webhookId);

console.log('Total events:', stats.total_events);
console.log('Success rate:', stats.success_rate + '%');
console.log('Failed events:', stats.failed_events);
```

### View Webhook History

```typescript
const events = await webhookService.getWebhookEvents(webhookId, {
  limit: 10,
  status: 'failed', // or 'sent', 'pending'
});

events.forEach(event => {
  console.log(`${event.event_type}: ${event.status}`);
  if (event.error_message) {
    console.log('Error:', event.error_message);
  }
});
```

## Available Event Types

### Orders
- `order.created` - New order created
- `order.confirmed` - Order confirmed
- `order.cancelled` - Order cancelled
- `order.shipped` - Order shipped
- `order.delivered` - Order delivered

### Inventory
- `inventory.low_stock` - Stock below reorder point
- `inventory.out_of_stock` - Stock at zero
- `inventory.adjusted` - Manual adjustment
- `inventory.transferred` - Stock transferred

### Payments
- `payment.received` - Payment received
- `payment.failed` - Payment failed
- `invoice.created` - Invoice created
- `invoice.overdue` - Invoice overdue

### Customers
- `customer.created` - New customer
- `customer.updated` - Customer updated

### Purchase Orders
- `purchase_order.created` - PO created
- `purchase_order.approved` - PO approved
- `purchase_order.received` - Goods received

### Production
- `production.started` - Production started
- `production.completed` - Production completed

### Shipments
- `shipment.created` - Shipment created
- `shipment.in_transit` - In transit
- `shipment.delivered` - Delivered

## Webhook Payload Format

All webhooks follow this format:

```json
{
  "event_id": "uuid",
  "event_type": "order.created",
  "timestamp": "2024-01-15T10:30:00Z",
  "data": {
    "order_id": "order-123",
    "customer_id": "customer-456",
    "total_amount": 1500.00
  }
}
```

## Security

### Verify Signatures

Always verify webhook signatures:

```typescript
const signature = request.headers.get('X-Webhook-Signature');
const payload = await request.json();
const secretKey = process.env.WEBHOOK_SECRET_KEY;

const isValid = webhookService.verifySignature(payload, signature, secretKey);

if (!isValid) {
  return new Response('Invalid signature', { status: 401 });
}
```

### Store Secret Keys Securely

Add to your `.env.local`:

```bash
WEBHOOK_SECRET_KEY=your-secret-key-here
```

Never commit secret keys to version control!

## Troubleshooting

### Webhook Not Firing

1. Check webhook is active:
```typescript
const webhook = await webhookService.getWebhook(webhookId);
console.log('Active:', webhook.is_active);
```

2. Verify event type is subscribed:
```typescript
console.log('Subscribed events:', webhook.events);
```

### Webhook Failing

1. Check error messages:
```typescript
const events = await webhookService.getWebhookEvents(webhookId, {
  status: 'failed',
  limit: 5,
});

events.forEach(e => console.log(e.error_message));
```

2. Test endpoint:
```typescript
const result = await webhookService.testWebhook(webhookId);
console.log('Test result:', result);
```

### Retry Failed Webhook

```typescript
await webhookService.retryWebhookEvent(eventId);
```

## Best Practices

1. **Respond Quickly** - Return 200 OK within 5 seconds
2. **Process Async** - Queue heavy processing for background jobs
3. **Be Idempotent** - Handle duplicate deliveries gracefully
4. **Verify Signatures** - Always verify webhook signatures
5. **Log Everything** - Log all webhook deliveries for debugging
6. **Monitor Health** - Check webhook statistics regularly

## Next Steps

1. Read the [full documentation](lib/services/WEBHOOK_SERVICE_README.md)
2. Explore [API documentation](docs/API_DOCUMENTATION.md)
3. Set up monitoring for webhook health
4. Implement error handling and retry logic
5. Add webhook management UI

## Support

For help:
- Check webhook event logs in database
- Review error messages in failed events
- Test webhook endpoint manually
- Contact support with webhook ID

## Example: Complete Integration

Here's a complete example integrating webhooks with order management:

```typescript
// 1. Register webhook (one-time setup)
const webhook = await webhookService.registerWebhook({
  company_id: 'company-123',
  name: 'Order Management System',
  url: 'https://oms.example.com/webhooks/erp',
  events: ['order.created', 'order.confirmed', 'order.shipped'],
  headers: {
    'Authorization': 'Bearer your-api-token',
  },
});

// 2. Trigger webhook when order is created
async function createOrder(orderData: any) {
  const order = await db.orders.create(orderData);
  
  await webhookService.triggerEvent({
    company_id: order.company_id,
    event_type: 'order.created',
    event_data: {
      order_id: order.id,
      order_number: order.order_number,
      customer_id: order.customer_id,
      total_amount: order.total_amount,
      items: order.items,
      created_at: order.created_at,
    },
  });
  
  return order;
}

// 3. Receive webhook (in your external system)
// app/api/webhooks/erp/route.ts
export async function POST(request: NextRequest) {
  const signature = request.headers.get('X-Webhook-Signature')!;
  const payload = await request.json();
  
  // Verify signature
  if (!webhookService.verifySignature(payload, signature, SECRET_KEY)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }
  
  // Process event
  if (payload.event_type === 'order.created') {
    await processNewOrder(payload.data);
  }
  
  return NextResponse.json({ success: true });
}
```

That's it! You're now ready to use webhooks in your ERP system.
