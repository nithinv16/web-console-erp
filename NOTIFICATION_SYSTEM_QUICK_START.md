# Smart Notification System - Quick Start Guide

## Overview

The Smart Notification System provides intelligent, multi-channel notifications with support for critical alerts, morning summaries, unusual activity detection, and user preferences.

## Quick Setup

### 1. Import Services

```typescript
import { notificationManager } from '@/lib/services/ai/notification-manager';
import { criticalAlertsService } from '@/lib/services/ai/critical-alerts';
import { morningSummaryService } from '@/lib/services/ai/morning-summary';
import { unusualActivityAlertsService } from '@/lib/services/ai/unusual-activity-alerts';
```

### 2. Send Your First Notification

```typescript
// Simple notification
await notificationManager.sendNotification({
  id: 'notif_001',
  type: 'alert',
  priority: 'high',
  category: 'inventory',
  title: 'Low Stock Alert',
  message: 'Product ABC stock is low - 5 units remaining',
  actionLabel: 'Place Order',
  actionUrl: '/inventory/products/abc',
  channels: ['app', 'whatsapp'],
  language: 'en',
  userId: 'user_123',
  createdAt: new Date()
});
```

### 3. Send Critical Alerts

```typescript
// Low stock alert
await criticalAlertsService.sendLowStockAlert({
  productId: 'prod_123',
  productName: 'Widget A',
  currentStock: 5,
  reorderPoint: 10,
  unit: 'pieces'
}, 'user_123');

// Payment due alert
await criticalAlertsService.sendPaymentDueAlert({
  customerId: 'cust_456',
  customerName: 'John Doe',
  invoiceId: 'inv_789',
  amount: 50000,
  dueDate: new Date('2024-01-15'),
  daysOverdue: 7
}, 'user_123');

// GST deadline alert
await criticalAlertsService.sendGSTDeadlineAlert({
  period: '012024',
  returnType: 'GSTR1',
  dueDate: new Date('2024-02-11'),
  daysRemaining: 3,
  status: 'not_started'
}, 'user_123');
```

### 4. Generate Morning Summary

```typescript
// Generate and send morning summary for a user
await morningSummaryService.generateAndSendMorningSummary('user_123');
```

### 5. Monitor Unusual Activity

```typescript
// Monitor transaction in real-time
await unusualActivityAlertsService.monitorTransaction({
  id: 'trans_123',
  type: 'sale',
  amount: 150000,
  discountPercentage: 25,
  customerId: 'cust_789',
  employeeName: 'Jane Smith'
}, 'user_123');
```

## Common Use Cases

### Use Case 1: Inventory Management

```typescript
// Check inventory and send alerts
const products = await getProducts();

for (const product of products) {
  if (product.currentStock <= product.reorderPoint) {
    await criticalAlertsService.sendLowStockAlert({
      productId: product.id,
      productName: product.name,
      currentStock: product.currentStock,
      reorderPoint: product.reorderPoint,
      unit: product.unit
    }, userId);
  }
}
```

### Use Case 2: Payment Reminders

```typescript
// Check overdue payments and send reminders
const overdueInvoices = await getOverdueInvoices();

for (const invoice of overdueInvoices) {
  const daysOverdue = calculateDaysOverdue(invoice.dueDate);
  
  // Send reminders at 7, 15, 30 days
  if ([7, 15, 30].includes(daysOverdue)) {
    await criticalAlertsService.sendPaymentDueAlert({
      customerId: invoice.customerId,
      customerName: invoice.customerName,
      invoiceId: invoice.id,
      amount: invoice.amount,
      dueDate: invoice.dueDate,
      daysOverdue
    }, userId);
  }
}
```

### Use Case 3: GST Compliance

```typescript
// Check upcoming GST deadlines
const deadlines = [
  { returnType: 'GSTR1', dueDate: new Date('2024-02-11') },
  { returnType: 'GSTR3B', dueDate: new Date('2024-02-20') }
];

for (const deadline of deadlines) {
  const daysRemaining = calculateDaysRemaining(deadline.dueDate);
  
  // Alert at 7, 3, 1 days before deadline
  if ([7, 3, 1].includes(daysRemaining)) {
    await criticalAlertsService.sendGSTDeadlineAlert({
      period: getCurrentPeriod(),
      returnType: deadline.returnType,
      dueDate: deadline.dueDate,
      daysRemaining,
      status: 'not_started'
    }, userId);
  }
}
```

### Use Case 4: Fraud Detection

```typescript
// Monitor for unusual discounts
const recentOrders = await getRecentOrders();

for (const order of recentOrders) {
  if (order.discountPercentage > 20) {
    await unusualActivityAlertsService.monitorTransaction({
      id: order.id,
      type: 'sale',
      amount: order.amount,
      discountPercentage: order.discountPercentage,
      customerId: order.customerId,
      customerName: order.customerName,
      employeeId: order.employeeId,
      employeeName: order.employeeName
    }, userId);
  }
}
```

## User Preferences

### Configure Notification Settings

Users can configure their notification preferences at `/settings/ai-notifications`:

1. **Channels**: Choose app, SMS, WhatsApp, or email
2. **Categories**: Enable/disable specific notification types
3. **Frequency**: Set realtime, hourly, daily, or weekly delivery
4. **Quiet Hours**: Define times to avoid non-critical notifications

### Programmatic Configuration

```typescript
await notificationManager.updatePreferences('user_123', {
  channels: {
    app: true,
    sms: false,
    whatsapp: true,
    email: false
  },
  quietHours: {
    enabled: true,
    start: '22:00',
    end: '07:00'
  },
  categories: {
    inventory: true,
    payments: true,
    gst: true,
    insights: true,
    unusual_activity: true,
    general: false
  }
});
```

## Scheduled Jobs

### Setup Cron Jobs

```bash
# Morning summary (8 AM daily)
0 8 * * * node scripts/send-morning-summaries.js

# Critical alerts monitoring (every 5 minutes)
*/5 * * * * node scripts/monitor-critical-alerts.js

# Unusual activity monitoring (every 15 minutes)
*/15 * * * * node scripts/monitor-unusual-activity.js
```

### Example Scripts

**scripts/send-morning-summaries.js**
```javascript
import { morningSummaryService } from '@/lib/services/ai/morning-summary';

async function main() {
  await morningSummaryService.scheduleMorningSummaries();
}

main().catch(console.error);
```

**scripts/monitor-critical-alerts.js**
```javascript
import { criticalAlertsService } from '@/lib/services/ai/critical-alerts';

async function main() {
  const users = await getAllActiveUsers();
  
  for (const user of users) {
    await criticalAlertsService.monitorLowStock(user.id);
    await criticalAlertsService.monitorPaymentsDue(user.id);
    await criticalAlertsService.monitorGSTDeadlines(user.id);
  }
}

main().catch(console.error);
```

## Notification Actions

### Snooze Notification

```typescript
// Snooze for 1 hour
await notificationManager.snoozeNotification('notif_123', 3600000);

// Snooze for 4 hours
await notificationManager.snoozeNotification('notif_123', 14400000);

// Snooze until tomorrow
await notificationManager.snoozeNotification('notif_123', 86400000);
```

### Mark as Done

```typescript
await notificationManager.markAsDone('notif_123');
```

### Get Pending Notifications

```typescript
const pending = await notificationManager.getPendingNotifications('user_123');
console.log(`${pending.length} pending notifications`);
```

## Multilingual Support

### Hindi Notifications

```typescript
await notificationManager.sendNotification({
  id: 'notif_hi_001',
  type: 'alert',
  priority: 'high',
  category: 'inventory',
  title: 'Stock Kam Hai',
  message: 'Product ABC ka stock kam hai - 5 units bacha hai',
  actionLabel: 'Order Karein',
  actionUrl: '/inventory/products/abc',
  channels: ['app', 'whatsapp'],
  language: 'hi', // Hindi
  userId: 'user_123',
  createdAt: new Date()
});
```

### English Notifications

```typescript
await notificationManager.sendNotification({
  id: 'notif_en_001',
  type: 'alert',
  priority: 'high',
  category: 'inventory',
  title: 'Low Stock Alert',
  message: 'Product ABC stock is low - 5 units remaining',
  actionLabel: 'Place Order',
  actionUrl: '/inventory/products/abc',
  channels: ['app', 'whatsapp'],
  language: 'en', // English
  userId: 'user_123',
  createdAt: new Date()
});
```

## Testing

### Test Notification Delivery

```typescript
// Test app notification
await notificationManager.sendNotification({
  id: 'test_app',
  type: 'alert',
  priority: 'medium',
  category: 'general',
  title: 'Test Notification',
  message: 'This is a test notification',
  channels: ['app'],
  language: 'en',
  userId: 'test_user',
  createdAt: new Date()
});

// Test WhatsApp notification
await notificationManager.sendNotification({
  id: 'test_whatsapp',
  type: 'alert',
  priority: 'medium',
  category: 'general',
  title: 'Test Notification',
  message: 'This is a test WhatsApp notification',
  channels: ['whatsapp'],
  language: 'en',
  userId: 'test_user',
  createdAt: new Date()
});
```

### Test Critical Alerts

```typescript
// Test low stock alert
await criticalAlertsService.sendLowStockAlert({
  productId: 'test_prod',
  productName: 'Test Product',
  currentStock: 3,
  reorderPoint: 10,
  unit: 'pieces'
}, 'test_user');
```

## Troubleshooting

### Notifications Not Received

1. Check user preferences - category might be disabled
2. Verify quiet hours settings
3. Check channel configuration
4. Review notification logs

### Wrong Language

1. Verify user language preference
2. Check template availability
3. Ensure fallback to English

### Duplicate Notifications

1. Check notification grouping settings
2. Verify scheduled jobs aren't running multiple times
3. Review notification ID generation

## Next Steps

1. Configure notification channels (SMS, WhatsApp, Email)
2. Set up scheduled jobs for monitoring
3. Customize alert thresholds
4. Test with real users
5. Monitor delivery rates and engagement
6. Optimize based on user feedback

## Support

For detailed documentation, see:
- [Notification System README](./lib/services/ai/NOTIFICATION_SYSTEM_README.md)
- [API Documentation](./docs/API_DOCUMENTATION.md)

## Requirements Covered

✓ Requirement 24.1: Critical alerts for low stock, payment due, GST deadlines
✓ Requirement 24.2: Simple, actionable language
✓ Requirement 24.3: Snooze and mark done actions
✓ Requirement 24.4: Morning summary with daily agenda
✓ Requirement 24.5: Unusual activity alerts
✓ Requirement 24.6: Notification grouping
✓ Requirement 24.7: User-configurable preferences
