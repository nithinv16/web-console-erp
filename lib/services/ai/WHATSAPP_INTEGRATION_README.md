# WhatsApp Business API Integration

Complete WhatsApp integration for Indian MSMEs enabling customer communication, order taking, payment reminders, and catalog sharing through WhatsApp.

## Overview

The WhatsApp integration provides:
- **Invoice Sharing**: Send invoices as PDFs with payment links
- **Order Taking**: Parse customer orders from WhatsApp messages using NLP
- **Payment Reminders**: Automated payment reminders with tracking
- **Catalog Sharing**: Share product catalogs in text, PDF, or image format
- **Delivery Tracking**: Track message delivery and read receipts

## Requirements

Implements Requirements 22.1-22.7:
- 22.1: Send invoices, quotations, and payment reminders
- 22.2: Allow customers to place orders via WhatsApp
- 22.3: Send daily business summaries
- 22.4: Support WhatsApp-based customer support
- 22.5: Send automated thank you messages
- 22.6: Share product catalogs
- 22.7: Track delivery and read receipts

## Setup

### 1. WhatsApp Business API Credentials

Set up environment variables:

```bash
WHATSAPP_API_URL=https://graph.facebook.com/v18.0
WHATSAPP_API_KEY=your_api_key
WHATSAPP_PHONE_NUMBER_ID=your_phone_number_id
WHATSAPP_BUSINESS_ACCOUNT_ID=your_business_account_id
BUSINESS_OWNER_WHATSAPP=+919876543210
```

### 2. Initialize Services

```typescript
import {
  whatsappIntegration,
  whatsappInvoiceSharing,
  whatsappOrderTaking,
  whatsappPaymentReminders,
  whatsappCatalogSharing,
} from '@/lib/services/ai';

// Initialize WhatsApp service
await whatsappIntegration.initialize();
```

## Usage Examples

### 1. Send Invoice via WhatsApp

```typescript
import { whatsappInvoiceSharing } from '@/lib/services/ai';

const invoice = {
  id: 'inv_123',
  invoiceNumber: 'INV-2024-001',
  customerId: 'cust_456',
  customerName: 'Rajesh Kumar',
  customerPhone: '+919876543210',
  date: new Date(),
  dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  items: [
    {
      productId: 'prod_1',
      productName: 'Rice',
      hsnCode: '1006',
      quantity: 50,
      unit: 'kg',
      rate: 45,
      discount: 0,
      taxRate: 5,
      amount: 2250,
    },
  ],
  subtotal: 2250,
  taxAmount: 112.50,
  totalAmount: 2362.50,
  currency: 'INR',
};

// Share invoice
const delivery = await whatsappInvoiceSharing.shareInvoice(invoice, {
  includePaymentLink: true,
  language: 'hi',
  sendCopy: true,
});

console.log('Invoice sent:', delivery.messageId);

// Check delivery status
const status = whatsappInvoiceSharing.getDeliveryStatus(invoice.id);
console.log('Status:', status?.status);
```

### 2. Process Customer Orders

```typescript
import { whatsappOrderTaking } from '@/lib/services/ai';

// Incoming message from customer
const message = {
  from: '+919876543210',
  messageId: 'msg_123',
  timestamp: new Date(),
  type: 'text' as const,
  content: '2 किलो चावल और 5 पैकेट बिस्किट चाहिए',
};

// Process order
const order = await whatsappOrderTaking.processOrderMessage(message);

if (order) {
  console.log('Order created:', order.orderNumber);
  console.log('Items:', order.items);
  console.log('Total:', order.totalAmount);
}

// Get order statistics
const stats = whatsappOrderTaking.getOrderStats();
console.log('Total orders:', stats.total);
console.log('Average order value:', stats.averageOrderValue);
```

### 3. Send Payment Reminders

```typescript
import { whatsappPaymentReminders } from '@/lib/services/ai';

// Send single reminder
const reminderId = await whatsappPaymentReminders.sendPaymentReminder({
  invoiceId: 'inv_123',
  invoiceNumber: 'INV-2024-001',
  customerId: 'cust_456',
  customerName: 'Rajesh Kumar',
  customerPhone: '+919876543210',
  amount: 2362.50,
  dueDate: new Date('2024-01-15'),
  daysOverdue: 5,
  reminderType: 'standard',
  language: 'hi',
  includePaymentLink: true,
  scheduledAt: new Date(),
});

// Schedule automatic reminders
await whatsappPaymentReminders.scheduleReminders(
  'inv_123',
  'INV-2024-001',
  'cust_456',
  'Rajesh Kumar',
  '+919876543210',
  2362.50,
  new Date('2024-01-15'),
  'hi'
);

// Record customer response
await whatsappPaymentReminders.recordResponse(
  reminderId,
  'promise_to_pay',
  'Will pay by tomorrow'
);

// Get reminder statistics
const stats = whatsappPaymentReminders.getReminderStats();
console.log('Response rate:', stats.responseRate);
console.log('Conversion rate:', stats.conversionRate);
```

### 4. Share Product Catalog

```typescript
import { whatsappCatalogSharing } from '@/lib/services/ai';

const products = [
  {
    id: 'prod_1',
    name: 'Basmati Rice',
    description: 'Premium quality basmati rice',
    category: 'Grains',
    price: 120,
    unit: 'kg',
    imageUrl: 'https://example.com/rice.jpg',
    inStock: true,
    stockQuantity: 500,
    hsnCode: '1006',
  },
  {
    id: 'prod_2',
    name: 'Parle-G Biscuits',
    description: 'Classic glucose biscuits',
    category: 'Snacks',
    price: 10,
    unit: 'packet',
    imageUrl: 'https://example.com/biscuits.jpg',
    inStock: true,
    stockQuantity: 200,
  },
];

// Share catalog as text
await whatsappCatalogSharing.shareCatalog(
  '+919876543210',
  products,
  {
    title: 'Our Product Catalog',
    description: 'Fresh products at best prices',
    includeOutOfStock: false,
    includeImages: true,
    includePrices: true,
    language: 'hi',
    format: 'text',
  }
);

// Share catalog as PDF
await whatsappCatalogSharing.shareCatalog(
  '+919876543210',
  products,
  {
    title: 'Product Catalog',
    includeOutOfStock: false,
    includeImages: true,
    includePrices: true,
    language: 'en',
    format: 'pdf',
  }
);

// Subscribe customer to catalog updates
await whatsappCatalogSharing.subscribeToCatalog({
  customerId: 'cust_456',
  customerPhone: '+919876543210',
  categories: ['Grains', 'Snacks'],
  frequency: 'weekly',
  active: true,
});

// Send updates to all subscribers
await whatsappCatalogSharing.sendCatalogUpdates(products);
```

### 5. Handle Incoming Messages

```typescript
import { whatsappIntegration } from '@/lib/services/ai';

// Set up webhook endpoint to receive messages
// POST /api/whatsapp/webhook

export async function POST(request: Request) {
  const body = await request.json();
  
  // Verify webhook (first time setup)
  if (body.hub?.mode === 'subscribe') {
    return new Response(body.hub.challenge);
  }
  
  // Process incoming messages
  if (body.entry?.[0]?.changes?.[0]?.value?.messages) {
    const messages = body.entry[0].changes[0].value.messages;
    
    for (const msg of messages) {
      const incomingMessage = {
        from: msg.from,
        messageId: msg.id,
        timestamp: new Date(msg.timestamp * 1000),
        type: msg.type,
        content: msg.text?.body || msg.caption || '',
        mediaUrl: msg.image?.link || msg.document?.link,
      };
      
      await whatsappIntegration.handleIncomingMessage(incomingMessage);
    }
  }
  
  // Process status updates
  if (body.entry?.[0]?.changes?.[0]?.value?.statuses) {
    const statuses = body.entry[0].changes[0].value.statuses;
    
    for (const status of statuses) {
      await whatsappIntegration.updateMessageStatus(
        status.id,
        status.status
      );
    }
  }
  
  return new Response('OK');
}
```

## Message Formats

### Order Messages (Supported Patterns)

The system understands various order formats in Hindi, English, and Hinglish:

```
# Quantity + Unit + Product
"2 किलो चावल"
"2 kg rice"
"5 पैकेट बिस्किट"
"5 packets biscuits"
"10 पीस साबुन"
"10 pieces soap"

# Multiple items
"2 किलो चावल और 5 पैकेट बिस्किट चाहिए"
"I need 2 kg rice and 5 packets biscuits"

# Natural language
"मुझे चावल मंगाना है"
"Please send rice"
```

### Payment Reminder Types

1. **Gentle** (On due date): Friendly reminder
2. **Standard** (7 days overdue): Polite but firm
3. **Urgent** (14 days overdue): Urgent with warning
4. **Final** (21 days overdue): Final notice with legal warning

## Multilingual Support

All services support Hindi and English:

```typescript
// Hindi
await whatsappInvoiceSharing.shareInvoice(invoice, {
  language: 'hi',
});

// English
await whatsappInvoiceSharing.shareInvoice(invoice, {
  language: 'en',
});
```

## Rate Limiting

WhatsApp Business API has rate limits:
- 10 messages per second
- 1000 messages per day (varies by tier)

The services automatically handle rate limiting with batching and delays.

## Error Handling

All services include comprehensive error handling:

```typescript
try {
  await whatsappInvoiceSharing.shareInvoice(invoice);
} catch (error) {
  console.error('Failed to share invoice:', error);
  // Handle error appropriately
}
```

## Monitoring and Analytics

### Get Service Health

```typescript
const health = await whatsappIntegration.getHealthStatus();
console.log('Configured:', health.configured);
console.log('Connected:', health.connected);
console.log('Messages sent:', health.messagesSent);
console.log('Messages delivered:', health.messagesDelivered);
```

### Get Statistics

```typescript
// Invoice delivery stats
const invoiceStats = whatsappInvoiceSharing.getDeliveryStats();

// Order stats
const orderStats = whatsappOrderTaking.getOrderStats();

// Reminder stats
const reminderStats = whatsappPaymentReminders.getReminderStats();

// Catalog stats
const catalogStats = whatsappCatalogSharing.getCatalogStats();
```

## Best Practices

1. **Phone Number Format**: Always use international format (+91XXXXXXXXXX)
2. **Message Templates**: Use approved templates for promotional messages
3. **Response Time**: Respond to customer messages within 24 hours
4. **Opt-out**: Respect customer opt-out requests
5. **Rate Limits**: Don't exceed WhatsApp rate limits
6. **Error Handling**: Always handle errors gracefully
7. **Testing**: Test with WhatsApp Business API test numbers first

## Troubleshooting

### Messages Not Sending

1. Check API credentials
2. Verify phone number format
3. Check WhatsApp Business API status
4. Review rate limits

### Orders Not Parsing

1. Check message format
2. Review NLP confidence scores
3. Add more training data
4. Use structured formats

### Payment Links Not Working

1. Verify payment gateway integration
2. Check link expiration
3. Test payment flow

## Security

- Store API keys securely in environment variables
- Use HTTPS for webhook endpoints
- Verify webhook signatures
- Implement rate limiting on your endpoints
- Log all transactions for audit

## Support

For issues or questions:
1. Check WhatsApp Business API documentation
2. Review error logs
3. Contact WhatsApp Business support
4. Check service health status

## License

Part of the ERP system for Indian MSMEs.
