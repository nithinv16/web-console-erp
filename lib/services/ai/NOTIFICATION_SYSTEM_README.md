# Smart Notification System

## Overview

The Smart Notification System provides intelligent, multi-channel notifications with user preferences, quiet hours, notification grouping, and actionable alerts. It supports critical alerts for low stock, payment due, GST deadlines, unusual activities, and daily morning summaries.

## Features

### 1. Multi-Channel Support
- **In-App Notifications**: Push notifications within the application
- **SMS**: Text message notifications for critical alerts
- **WhatsApp**: Business API integration for rich notifications
- **Email**: Email notifications for detailed reports

### 2. Notification Categories
- **Inventory**: Low stock, reorder points, expiry alerts
- **Payments**: Payment due, overdue, received notifications
- **GST & Compliance**: Filing deadlines, compliance reminders
- **Business Insights**: Daily summaries, trends, recommendations
- **Unusual Activity**: Large discounts, high-value transactions, fraud alerts
- **General**: System updates, announcements, tips

### 3. Smart Features
- **Notification Grouping**: Prevents notification fatigue by grouping similar alerts
- **Quiet Hours**: Respects user-defined quiet hours (default 10 PM - 7 AM)
- **Priority-Based Delivery**: Critical alerts bypass quiet hours
- **Frequency Control**: Realtime, hourly, daily, or weekly delivery
- **Snooze & Mark Done**: Actionable buttons on notifications
- **Morning Summary**: Daily agenda at 8 AM with personalized content

### 4. Critical Alerts
- **Low Stock Alerts**: Automatic alerts when inventory reaches reorder point
- **Payment Due Alerts**: Reminders for overdue payments (7, 15, 30 days)
- **GST Deadline Alerts**: Reminders at 7, 3, 1 days before deadline
- **Unusual Activity Alerts**: Real-time detection of suspicious activities

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│              Notification Manager                        │
│  - Multi-channel routing                                │
│  - Preference management                                │
│  - Quiet hours enforcement                              │
│  - Notification grouping                                │
└─────────────────────────────────────────────────────────┘
                          │
        ┌─────────────────┼─────────────────┐
        │                 │                 │
┌───────▼──────┐  ┌──────▼──────┐  ┌──────▼──────┐
│   Critical   │  │   Morning   │  │  Unusual    │
│    Alerts    │  │   Summary   │  │  Activity   │
└──────────────┘  └─────────────┘  └─────────────┘
```

## Usage

### Basic Notification

```typescript
import { notificationManager } from '@/lib/services/ai/notification-manager';

// Send a simple notification
await notificationManager.sendNotification({
  id: 'notif_123',
  type: 'alert',
  priority: 'high',
  category: 'inventory',
  title: 'Low Stock Alert',
  message: 'Product XYZ stock is low - 5 units remaining',
  actionLabel: 'Place Order',
  actionUrl: '/inventory/products/xyz',
  channels: ['app', 'whatsapp'],
  language: 'en',
  userId: 'user_123',
  createdAt: new Date()
});
```

### Critical Alerts

```typescript
import { criticalAlertsService } from '@/lib/services/ai/critical-alerts';

// Send low stock alert
await criticalAlertsService.sendLowStockAlert({
  productId: 'prod_123',
  productName: 'Widget A',
  currentStock: 5,
  reorderPoint: 10,
  unit: 'pieces',
  supplierId: 'sup_456',
  supplierName: 'ABC Suppliers'
}, 'user_123');

// Send payment due alert
await criticalAlertsService.sendPaymentDueAlert({
  customerId: 'cust_789',
  customerName: 'John Doe',
  invoiceId: 'inv_101',
  amount: 50000,
  dueDate: new Date('2024-01-15'),
  daysOverdue: 7
}, 'user_123');

// Send GST deadline alert
await criticalAlertsService.sendGSTDeadlineAlert({
  period: '012024',
  returnType: 'GSTR1',
  dueDate: new Date('2024-02-11'),
  daysRemaining: 3,
  status: 'not_started'
}, 'user_123');
```

### Morning Summary

```typescript
import { morningSummaryService } from '@/lib/services/ai/morning-summary';

// Generate and send morning summary
await morningSummaryService.generateAndSendMorningSummary('user_123');

// Schedule for all users (run daily at 8 AM)
await morningSummaryService.scheduleMorningSummaries();
```

### Unusual Activity Monitoring

```typescript
import { unusualActivityAlertsService } from '@/lib/services/ai/unusual-activity-alerts';

// Monitor transaction in real-time
await unusualActivityAlertsService.monitorTransaction({
  id: 'trans_123',
  type: 'sale',
  amount: 150000,
  discountPercentage: 25,
  customerId: 'cust_789',
  customerName: 'John Doe',
  employeeId: 'emp_456',
  employeeName: 'Jane Smith'
}, 'user_123');

// Run periodic monitoring
await unusualActivityAlertsService.monitorLargeDiscounts('user_123');
await unusualActivityAlertsService.monitorHighValueTransactions('user_123');
await unusualActivityAlertsService.monitorInventoryDiscrepancies('user_123');
```

### User Preferences

```typescript
import { notificationManager } from '@/lib/services/ai/notification-manager';

// Update user preferences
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
  },
  frequency: {
    inventory: 'realtime',
    payments: 'realtime',
    gst: 'realtime',
    insights: 'daily',
    unusual_activity: 'realtime',
    general: 'daily'
  }
});
```

### Snooze and Mark Done

```typescript
import { notificationManager } from '@/lib/services/ai/notification-manager';

// Snooze notification for 1 hour
await notificationManager.snoozeNotification('notif_123', 3600000);

// Mark notification as done
await notificationManager.markAsDone('notif_123');
```

## Notification Templates

### Hindi Templates

```typescript
const hindiTemplates = {
  low_stock: {
    title: 'Stock Kam Hai',
    message: '{{product}} ka stock kam hai - {{quantity}} {{unit}} bacha hai',
    actionLabel: 'Order Karein'
  },
  payment_due: {
    title: 'Payment Due',
    message: '{{customer}} ka ₹{{amount}} payment {{days}} din se due hai',
    actionLabel: 'Reminder Bhejein'
  },
  gst_deadline: {
    title: 'GST Return Deadline',
    message: '{{returnType}} for {{period}} {{days}} din mein bharna hai',
    actionLabel: 'Return Taiyar Karein'
  }
};
```

### English Templates

```typescript
const englishTemplates = {
  low_stock: {
    title: 'Low Stock Alert',
    message: '{{product}} stock is low - {{quantity}} {{unit}} remaining',
    actionLabel: 'Place Order'
  },
  payment_due: {
    title: 'Payment Overdue',
    message: '₹{{amount}} payment from {{customer}} is {{days}} days overdue',
    actionLabel: 'Send Reminder'
  },
  gst_deadline: {
    title: 'GST Return Deadline',
    message: '{{returnType}} for {{period}} due in {{days}} days',
    actionLabel: 'Prepare Return'
  }
};
```

## Configuration

### Alert Thresholds

```typescript
// Low stock threshold
const lowStockThreshold = 10; // Alert when stock below 10 units

// Payment overdue thresholds
const paymentAlertDays = [7, 15, 30]; // Alert at these intervals

// GST deadline alerts
const gstAlertDays = [7, 3, 1]; // Alert before deadline

// High-value transaction threshold
const highValueThreshold = 100000; // ₹1 lakh

// Large discount threshold
const largeDiscountThreshold = 20; // 20%

// Inventory discrepancy threshold
const discrepancyThreshold = 5; // 5%
```

### Default Preferences

```typescript
const defaultPreferences = {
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
    general: true
  },
  frequency: {
    inventory: 'realtime',
    payments: 'realtime',
    gst: 'realtime',
    insights: 'daily',
    unusual_activity: 'realtime',
    general: 'realtime'
  }
};
```

## Database Schema

### Notifications Table

```sql
CREATE TABLE notifications (
  id VARCHAR(255) PRIMARY KEY,
  user_id VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL,
  priority VARCHAR(20) NOT NULL,
  category VARCHAR(50) NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_label VARCHAR(255),
  action_url VARCHAR(500),
  channels JSONB NOT NULL,
  language VARCHAR(10) NOT NULL,
  metadata JSONB,
  created_at TIMESTAMP NOT NULL,
  scheduled_time TIMESTAMP,
  sent_at TIMESTAMP,
  read_at TIMESTAMP,
  snoozed_until TIMESTAMP,
  marked_done BOOLEAN DEFAULT FALSE,
  INDEX idx_user_id (user_id),
  INDEX idx_created_at (created_at),
  INDEX idx_sent_at (sent_at)
);
```

### Notification Preferences Table

```sql
CREATE TABLE notification_preferences (
  user_id VARCHAR(255) PRIMARY KEY,
  channels JSONB NOT NULL,
  quiet_hours JSONB NOT NULL,
  categories JSONB NOT NULL,
  frequency JSONB NOT NULL,
  updated_at TIMESTAMP NOT NULL
);
```

## Scheduled Jobs

### Morning Summary (Daily at 8 AM)

```typescript
// Run via cron job or scheduler
import { morningSummaryService } from '@/lib/services/ai/morning-summary';

// Schedule: 0 8 * * * (8 AM daily)
await morningSummaryService.scheduleMorningSummaries();
```

### Critical Alerts Monitoring (Every 5 minutes)

```typescript
import { criticalAlertsService } from '@/lib/services/ai/critical-alerts';

// Schedule: */5 * * * * (Every 5 minutes)
const users = await getAllActiveUsers();
for (const user of users) {
  await criticalAlertsService.monitorLowStock(user.id);
  await criticalAlertsService.monitorPaymentsDue(user.id);
  await criticalAlertsService.monitorGSTDeadlines(user.id);
}
```

### Unusual Activity Monitoring (Every 15 minutes)

```typescript
import { unusualActivityAlertsService } from '@/lib/services/ai/unusual-activity-alerts';

// Schedule: */15 * * * * (Every 15 minutes)
const users = await getAllActiveUsers();
for (const user of users) {
  await unusualActivityAlertsService.monitorLargeDiscounts(user.id);
  await unusualActivityAlertsService.monitorHighValueTransactions(user.id);
  await unusualActivityAlertsService.monitorInventoryDiscrepancies(user.id);
  await unusualActivityAlertsService.monitorRapidTransactions(user.id);
}
```

## Testing

```typescript
// Test notification delivery
import { notificationManager } from '@/lib/services/ai/notification-manager';

const testNotification = {
  id: 'test_123',
  type: 'alert' as const,
  priority: 'high' as const,
  category: 'general' as const,
  title: 'Test Notification',
  message: 'This is a test notification',
  channels: ['app'] as const,
  language: 'en',
  userId: 'test_user',
  createdAt: new Date()
};

await notificationManager.sendNotification(testNotification);
```

## Best Practices

1. **Use Appropriate Priority**: Reserve 'critical' for truly urgent matters
2. **Respect Quiet Hours**: Only bypass for genuine emergencies
3. **Group Similar Notifications**: Prevent notification fatigue
4. **Provide Clear Actions**: Always include actionable buttons
5. **Use Simple Language**: Avoid technical jargon
6. **Bilingual Support**: Provide Hindi and English versions
7. **Test Thoroughly**: Test all notification channels before production
8. **Monitor Delivery**: Track delivery rates and user engagement
9. **Optimize Frequency**: Don't overwhelm users with too many notifications
10. **Personalize Content**: Tailor notifications based on user role

## Troubleshooting

### Notifications Not Delivered

1. Check user preferences - category might be disabled
2. Verify quiet hours settings
3. Check channel configuration (SMS/WhatsApp credentials)
4. Review notification logs for errors

### Duplicate Notifications

1. Check notification grouping settings
2. Verify scheduled job isn't running multiple times
3. Review notification ID generation

### Wrong Language

1. Verify user language preference in database
2. Check template availability for language
3. Ensure fallback to English if translation missing

## Requirements Mapping

- **Requirement 24.1**: Critical alerts for low stock, payment due, GST deadlines ✓
- **Requirement 24.2**: Simple, actionable language in alerts ✓
- **Requirement 24.3**: Snooze and mark done actions ✓
- **Requirement 24.4**: Morning summary with daily agenda ✓
- **Requirement 24.5**: Unusual activity alerts ✓
- **Requirement 24.6**: Notification grouping to prevent fatigue ✓
- **Requirement 24.7**: User-configurable preferences ✓

## Future Enhancements

1. **AI-Powered Timing**: Learn optimal notification times per user
2. **Smart Grouping**: ML-based notification clustering
3. **Predictive Alerts**: Predict issues before they occur
4. **Voice Notifications**: Text-to-speech for critical alerts
5. **Rich Media**: Images and videos in notifications
6. **Interactive Actions**: Complete actions directly from notification
7. **Analytics Dashboard**: Track notification effectiveness
8. **A/B Testing**: Test different notification strategies
