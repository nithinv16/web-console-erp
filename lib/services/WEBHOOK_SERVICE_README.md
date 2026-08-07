# Webhook Service Documentation

## Overview

The Webhook Service provides a comprehensive system for managing webhook registrations, triggering events, delivering webhooks with retry logic, and verifying webhook signatures. This enables external systems to receive real-time notifications about events occurring in the ERP system.

**Requirements:** 14.3

## Features

- ✅ Webhook registration and management
- ✅ Event-based webhook triggers
- ✅ Automatic delivery queue processing
- ✅ Retry logic with exponential backoff
- ✅ HMAC signature verification for security
- ✅ Webhook statistics and monitoring
- ✅ Test webhook functionality
- ✅ Support for multiple event types
- ✅ Custom headers and timeout configuration

## Database Schema

### Tables

1. **webhook_registrations** - Stores webhook endpoint configurations
2. **webhook_events** - Logs all webhook delivery attempts
3. **webhook_event_types** - Catalog of available event types

### Key Fields

**webhook_registrations:**
- `url` - Webhook endpoint URL
- `secret_key` - Secret for HMAC signature generation
- `events` - Array of subscribed event types
- `retry_config` - Retry configuration (max_retries, retry_delay_seconds)
- `timeout_seconds` - Request timeout
- `headers` - Custom headers to include

**webhook_events:**
- `status` - pending, sent, failed, cancelled
- `retry_count` - Number of delivery attempts
- `next_retry_at` - Timestamp for next retry
- `http_status_code` - Response status code
- `error_message` - Error details if failed

## Usage Examples

### 1. Register a Webhook

```typescript
import { webhookService } from '@/lib/services/webhook';

const webhook = await webhookService.registerWebhook({
  company_id: 'company-uuid',
  name: 'Order Notifications',
  url: 'https://api.example.com/webhooks/orders',
  events: ['order.created', 'order.confirmed', 'order.shipped'],
  description: 'Receive notifications for order events',
  headers: {
    'Authorization': 'Bearer your-api-token',
  },
  retry_config: {
    max_retries: 3,
    retry_delay_seconds: 60,
  },
  timeout_seconds: 30,
  created_by: 'user-uuid',
});

console.log('Webhook registered:', webhook.id);
console.log('Secret key:', webhook.secret_key); // Save this for signature verification
```

### 2. Update Webhook

```typescript
const updated = await webhookService.updateWebhook(webhookId, {
  events: ['order.created', 'order.confirmed', 'order.shipped', 'order.delivered'],
  is_active: true,
});
```

### 3. Trigger Webhook Event

```typescript
// Trigger when an order is created
const events = await webhookService.triggerEvent({
  company_id: 'company-uuid',
  event_type: 'order.created',
  event_data: {
    order_id: 'order-123',
    customer_id: 'customer-456',
    total_amount: 1500.00,
    items: [
      { product_id: 'prod-1', quantity: 2, price: 500 },
      { product_id: 'prod-2', quantity: 1, price: 500 },
    ],
    created_at: new Date().toISOString(),
  },
});

console.log(`Triggered ${events.length} webhooks`);
```

### 4. Get Webhook Statistics

```typescript
const stats = await webhookService.getWebhookStatistics(
  'company-uuid',
  webhookId,
  30 // last 30 days
);

console.log('Total events:', stats.total_events);
console.log('Success rate:', stats.success_rate + '%');
console.log('Failed events:', stats.failed_events);
```

### 5. Test Webhook

```typescript
const result = await webhookService.testWebhook(webhookId);

if (result.success) {
  console.log('Webhook test successful');
  console.log('Status code:', result.status_code);
} else {
  console.error('Webhook test failed:', result.error);
}
```

### 6. Get Available Event Types

```typescript
// Get all event types
const allEvents = await webhookService.getEventTypes();

// Get events by category
const orderEvents = await webhookService.getEventTypes('order');
const inventoryEvents = await webhookService.getEventTypes('inventory');
```

### 7. Verify Webhook Signature (Receiver Side)

```typescript
// On the receiving end of the webhook
import { webhookService } from '@/lib/services/webhook';

export async function POST(request: Request) {
  const signature = request.headers.get('X-Webhook-Signature');
  const payload = await request.json();
  
  // Get the secret key for this webhook (stored securely)
  const secretKey = process.env.WEBHOOK_SECRET_KEY;
  
  // Verify signature
  const isValid = webhookService.verifySignature(payload, signature, secretKey);
  
  if (!isValid) {
    return new Response('Invalid signature', { status: 401 });
  }
  
  // Process the webhook
  console.log('Received event:', payload.event_type);
  console.log('Event data:', payload.data);
  
  return new Response('OK', { status: 200 });
}
```

### 8. Process Pending Webhooks (Background Job)

```typescript
// This should be run by a cron job or background worker
const processed = await webhookService.processWebhookEvents();
console.log(`Processed ${processed} webhook events`);
```

### 9. Retry Failed Webhook

```typescript
await webhookService.retryWebhookEvent(eventId);
```

### 10. Cleanup Old Events

```typescript
// Delete events older than 90 days
const deleted = await webhookService.cleanupOldEvents(90);
console.log(`Deleted ${deleted} old webhook events`);
```

## Available Event Types

### Order Events
- `order.created` - New order created
- `order.confirmed` - Order confirmed
- `order.cancelled` - Order cancelled
- `order.shipped` - Order shipped
- `order.delivered` - Order delivered

### Inventory Events
- `inventory.low_stock` - Stock below reorder point
- `inventory.out_of_stock` - Stock reached zero
- `inventory.adjusted` - Manual inventory adjustment
- `inventory.transferred` - Stock transferred between warehouses

### Customer Events
- `customer.created` - New customer created
- `customer.updated` - Customer information updated

### Payment Events
- `payment.received` - Payment received
- `payment.failed` - Payment failed
- `invoice.created` - Invoice created
- `invoice.overdue` - Invoice overdue

### Purchase Order Events
- `purchase_order.created` - Purchase order created
- `purchase_order.approved` - Purchase order approved
- `purchase_order.received` - Goods received

### Production Events
- `production.started` - Production started
- `production.completed` - Production completed

### Shipment Events
- `shipment.created` - Shipment created
- `shipment.in_transit` - Shipment in transit
- `shipment.delivered` - Shipment delivered

## Webhook Payload Format

All webhooks are delivered with the following structure:

```json
{
  "event_id": "uuid",
  "event_type": "order.created",
  "timestamp": "2024-01-15T10:30:00Z",
  "data": {
    // Event-specific data
  }
}
```

## Webhook Headers

All webhook requests include these headers:

- `Content-Type: application/json`
- `X-Webhook-Signature` - HMAC SHA256 signature
- `X-Webhook-Event` - Event type
- `X-Webhook-ID` - Event ID
- `User-Agent: DukaaOn-Webhook/1.0`
- Custom headers (if configured)

## Signature Verification

Webhooks are signed using HMAC SHA256. To verify:

1. Get the signature from `X-Webhook-Signature` header
2. Compute HMAC SHA256 of the request body using your secret key
3. Compare the computed signature with the received signature

```typescript
import crypto from 'crypto';

function verifyWebhook(payload: string, signature: string, secret: string): boolean {
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(payload);
  const expectedSignature = hmac.digest('hex');
  
  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expectedSignature)
  );
}
```

## Retry Logic

Failed webhooks are automatically retried with exponential backoff:

- **Retry 1:** After 60 seconds (1x delay)
- **Retry 2:** After 120 seconds (2x delay)
- **Retry 3:** After 240 seconds (4x delay)

After max retries (default: 3), the event is marked as `failed`.

## Best Practices

### 1. Webhook Endpoint Implementation

```typescript
// Your webhook endpoint should:
// - Respond quickly (< 5 seconds)
// - Return 2xx status code for success
// - Return 4xx/5xx for errors (will trigger retry)
// - Verify signature before processing
// - Be idempotent (handle duplicate deliveries)

export async function POST(request: Request) {
  try {
    // 1. Verify signature
    const signature = request.headers.get('X-Webhook-Signature');
    const payload = await request.json();
    
    if (!verifySignature(payload, signature)) {
      return new Response('Invalid signature', { status: 401 });
    }
    
    // 2. Check for duplicate (using event_id)
    const isDuplicate = await checkDuplicate(payload.event_id);
    if (isDuplicate) {
      return new Response('Already processed', { status: 200 });
    }
    
    // 3. Process quickly or queue for background processing
    await queueForProcessing(payload);
    
    // 4. Return success immediately
    return new Response('OK', { status: 200 });
  } catch (error) {
    console.error('Webhook processing error:', error);
    return new Response('Internal error', { status: 500 });
  }
}
```

### 2. Security

- Always use HTTPS in production
- Verify webhook signatures
- Store secret keys securely (environment variables)
- Implement rate limiting on webhook endpoints
- Log all webhook deliveries for audit

### 3. Monitoring

```typescript
// Monitor webhook health
const stats = await webhookService.getWebhookStatistics(companyId);

if (stats.success_rate < 90) {
  // Alert: Webhook success rate is low
  console.warn('Webhook success rate below threshold:', stats.success_rate);
}

if (stats.pending_events > 100) {
  // Alert: Too many pending events
  console.warn('High number of pending webhook events:', stats.pending_events);
}
```

### 4. Testing

```typescript
// Test webhook before going live
const testResult = await webhookService.testWebhook(webhookId);

if (!testResult.success) {
  console.error('Webhook test failed:', testResult.error);
  // Fix the issue before activating
}
```

## Integration Examples

### Example 1: Notify External System on Order Creation

```typescript
// In your order creation code
import { webhookService } from '@/lib/services/webhook';

async function createOrder(orderData: any) {
  // Create order in database
  const order = await orderService.create(orderData);
  
  // Trigger webhook
  await webhookService.triggerEvent({
    company_id: order.company_id,
    event_type: 'order.created',
    event_data: {
      order_id: order.id,
      order_number: order.order_number,
      customer_id: order.customer_id,
      total_amount: order.total_amount,
      status: order.status,
      created_at: order.created_at,
    },
  });
  
  return order;
}
```

### Example 2: Inventory Alert Integration

```typescript
// Trigger webhook when inventory is low
async function checkInventoryLevels() {
  const lowStockItems = await inventoryService.getLowStockItems();
  
  for (const item of lowStockItems) {
    await webhookService.triggerEvent({
      company_id: item.company_id,
      event_type: 'inventory.low_stock',
      event_data: {
        product_id: item.product_id,
        product_name: item.product_name,
        warehouse_id: item.warehouse_id,
        current_quantity: item.quantity,
        reorder_point: item.reorder_point,
        suggested_order_quantity: item.suggested_order_quantity,
      },
    });
  }
}
```

### Example 3: Payment Gateway Integration

```typescript
// Notify when payment is received
async function recordPayment(paymentData: any) {
  const payment = await paymentService.create(paymentData);
  
  await webhookService.triggerEvent({
    company_id: payment.company_id,
    event_type: 'payment.received',
    event_data: {
      payment_id: payment.id,
      invoice_id: payment.invoice_id,
      amount: payment.amount,
      payment_method: payment.payment_method,
      transaction_id: payment.transaction_id,
      received_at: payment.received_at,
    },
  });
  
  return payment;
}
```

## Troubleshooting

### Webhook Not Firing

1. Check if webhook is active: `webhook.is_active === true`
2. Verify event type is in subscribed events: `webhook.events.includes(eventType)`
3. Check webhook registration exists for the company
4. Review application logs for errors

### Webhook Delivery Failing

1. Check webhook URL is accessible
2. Verify endpoint returns 2xx status code
3. Check timeout settings (increase if needed)
4. Review error messages in webhook_events table
5. Test webhook endpoint manually

### Signature Verification Failing

1. Ensure secret key matches on both sides
2. Verify payload is not modified before verification
3. Check signature is computed from raw request body
4. Ensure timing-safe comparison is used

## API Reference

### WebhookService Methods

- `registerWebhook(input)` - Register new webhook
- `updateWebhook(id, input)` - Update webhook
- `deleteWebhook(id)` - Delete webhook
- `getWebhook(id)` - Get webhook by ID
- `getWebhooks(companyId)` - Get all webhooks
- `triggerEvent(input)` - Trigger webhook event
- `processWebhookEvents()` - Process pending events
- `testWebhook(id)` - Test webhook endpoint
- `getWebhookEvents(id, options)` - Get webhook delivery history
- `getWebhookStatistics(companyId, webhookId, days)` - Get statistics
- `getEventTypes(category)` - Get available event types
- `generateSignature(payload, secret)` - Generate HMAC signature
- `verifySignature(payload, signature, secret)` - Verify signature
- `retryWebhookEvent(eventId)` - Retry failed event
- `cleanupOldEvents(days)` - Cleanup old events

## Related Documentation

- [API Documentation](../../docs/API_DOCUMENTATION.md)
- [Integration Guide](../../docs/INTEGRATION_GUIDE.md)
- [Security Best Practices](../../docs/SECURITY.md)

## Support

For issues or questions:
- Check the troubleshooting section above
- Review webhook event logs in the database
- Contact support with webhook ID and event ID
