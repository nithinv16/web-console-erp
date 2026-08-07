# Notification Service Documentation

## Overview

The Notification Service provides a comprehensive automated notification system supporting multiple delivery channels (in-app, email, SMS, push notifications). It includes template management, user preferences, scheduling, and delivery tracking.

**Requirements Fulfilled:** 20.1, 20.2, 20.3, 20.4, 20.7

## Features

### Core Capabilities

1. **Multi-Channel Notifications**
   - In-app notifications with real-time updates
   - Email notifications with templates
   - SMS notifications (integration ready)
   - Push notifications (integration ready)

2. **Notification Templates**
   - Reusable templates with variable substitution
   - Support for multiple notification types
   - Template versioning and management
   - Default templates for common scenarios

3. **User Preferences**
   - Per-category notification settings
   - Channel-specific enable/disable
   - Delivery frequency control (immediate, hourly, daily, weekly)
   - Quiet hours configuration

4. **Scheduling & Delivery**
   - Immediate delivery
   - Scheduled notifications
   - Retry logic for failed deliveries
   - Delivery status tracking

5. **Notification History**
   - Complete audit trail
   - Read/unread tracking
   - Filtering and search
   - Automatic cleanup of old notifications

## Database Schema

### Tables

#### notification_templates
Stores reusable notification templates.

```sql
- id: UUID (PK)
- company_id: UUID (FK to companies)
- template_code: VARCHAR(100)
- template_name: VARCHAR(255)
- notification_type: VARCHAR(50) (email, sms, in_app, push)
- subject: VARCHAR(500)
- body_template: TEXT
- variables: JSONB
- is_active: BOOLEAN
```

#### notifications
Stores all notifications sent to users.

```sql
- id: UUID (PK)
- company_id: UUID (FK to companies)
- user_id: UUID (FK to profiles)
- notification_type: VARCHAR(50)
- priority: VARCHAR(20) (low, normal, high, urgent)
- category: VARCHAR(100)
- title: VARCHAR(500)
- message: TEXT
- data: JSONB
- is_read: BOOLEAN
- read_at: TIMESTAMP
- sent_at: TIMESTAMP
- delivery_status: VARCHAR(50) (pending, sent, delivered, failed, cancelled)
- error_message: TEXT
- retry_count: INTEGER
- max_retries: INTEGER
- scheduled_for: TIMESTAMP
- expires_at: TIMESTAMP
- reference_type: VARCHAR(100)
- reference_id: UUID
```

#### notification_preferences
Stores user notification preferences.

```sql
- id: UUID (PK)
- user_id: UUID (FK to profiles)
- company_id: UUID (FK to companies)
- category: VARCHAR(100)
- email_enabled: BOOLEAN
- sms_enabled: BOOLEAN
- in_app_enabled: BOOLEAN
- push_enabled: BOOLEAN
- frequency: VARCHAR(50) (immediate, hourly, daily, weekly, never)
- quiet_hours_start: TIME
- quiet_hours_end: TIME
```

#### notification_subscriptions
Stores push notification subscriptions.

```sql
- id: UUID (PK)
- user_id: UUID (FK to profiles)
- company_id: UUID (FK to companies)
- subscription_type: VARCHAR(100)
- endpoint: TEXT
- keys: JSONB
- is_active: BOOLEAN
```

#### notification_logs
Audit trail for notification events.

```sql
- id: UUID (PK)
- notification_id: UUID (FK to notifications)
- event_type: VARCHAR(50)
- event_data: JSONB
```

## Usage Examples

### Creating a Simple Notification

```typescript
import { notificationService } from '@/lib/services/notification';

// Create an in-app notification
await notificationService.createNotification({
  company_id: 'company-uuid',
  user_id: 'user-uuid',
  notification_type: 'in_app',
  priority: 'normal',
  category: 'order_status',
  title: 'Order Shipped',
  message: 'Your order #12345 has been shipped',
  reference_type: 'sales_order',
  reference_id: 'order-uuid',
});
```

### Sending Notification from Template

```typescript
// Send notification using a template
await notificationService.sendNotificationFromTemplate({
  company_id: 'company-uuid',
  user_id: 'user-uuid',
  template_code: 'approval_required',
  variables: {
    approver_name: 'John Doe',
    entity_type: 'Purchase Order',
    entity_number: 'PO-2024-001',
    amount: '$5,000',
    requester_name: 'Jane Smith',
    request_date: '2024-01-15',
  },
  priority: 'high',
  reference_type: 'purchase_order',
  reference_id: 'po-uuid',
});
```

### Getting User Notifications

```typescript
// Get unread notifications
const notifications = await notificationService.getUserNotifications(
  userId,
  companyId,
  {
    unreadOnly: true,
    limit: 20,
  }
);

// Get unread count
const count = await notificationService.getUnreadCount(userId, companyId);

// Get notification summary
const summary = await notificationService.getNotificationSummary(userId, companyId);
```

### Managing User Preferences

```typescript
// Get user preferences for a category
const preferences = await notificationService.getUserPreferences(
  userId,
  companyId,
  'low_stock_alert'
);

// Save user preferences
await notificationService.saveUserPreferences({
  user_id: userId,
  company_id: companyId,
  category: 'low_stock_alert',
  email_enabled: true,
  sms_enabled: false,
  in_app_enabled: true,
  push_enabled: true,
  frequency: 'immediate',
  quiet_hours_start: '22:00',
  quiet_hours_end: '08:00',
});
```

### Marking Notifications as Read

```typescript
// Mark single notification as read
await notificationService.markAsRead(notificationId);

// Mark all notifications as read
const markedCount = await notificationService.markAllAsRead(userId, companyId);
```

## Default Notification Templates

The system includes the following default templates:

1. **approval_required** - Approval request notifications
2. **low_stock_alert** - Low inventory alerts
3. **expiry_alert** - Product expiry warnings
4. **payment_overdue** - Overdue payment reminders

## Integration with Other Modules

### Approval Workflow Integration

```typescript
// In workflow service
import { notificationService } from '@/lib/services/notification';

// Send approval notification
await notificationService.sendNotificationFromTemplate({
  company_id: companyId,
  user_id: approverId,
  template_code: 'approval_required',
  variables: {
    approver_name: approverName,
    entity_type: 'Purchase Order',
    entity_number: poNumber,
    amount: formatCurrency(amount),
    requester_name: requesterName,
    request_date: formatDate(new Date()),
  },
  priority: 'high',
  reference_type: 'purchase_order',
  reference_id: poId,
});
```

### Inventory Alert Integration

```typescript
// In reorder service
import { notificationService } from '@/lib/services/notification';

// Send low stock alert
await notificationService.sendNotificationFromTemplate({
  company_id: companyId,
  user_id: managerId,
  template_code: 'low_stock_alert',
  variables: {
    user_name: managerName,
    product_name: product.name,
    product_sku: product.sku,
    current_quantity: currentStock.toString(),
    reorder_point: product.reorder_point.toString(),
    warehouse_name: warehouse.name,
  },
  priority: 'high',
  reference_type: 'product',
  reference_id: productId,
});
```

### Expiry Alert Integration

```typescript
// In expiry service
import { notificationService } from '@/lib/services/notification';

// Send expiry alert
await notificationService.sendNotificationFromTemplate({
  company_id: companyId,
  user_id: managerId,
  template_code: 'expiry_alert',
  variables: {
    user_name: managerName,
    product_name: product.name,
    batch_number: batch.batch_number,
    expiry_date: formatDate(batch.expiry_date),
    days_until_expiry: daysUntilExpiry.toString(),
    quantity: batch.quantity.toString(),
    warehouse_name: warehouse.name,
  },
  priority: daysUntilExpiry <= 7 ? 'urgent' : 'high',
  reference_type: 'batch',
  reference_id: batchId,
});
```

### Payment Reminder Integration

```typescript
// In accounts receivable service
import { notificationService } from '@/lib/services/notification';

// Send overdue payment reminder
await notificationService.sendNotificationFromTemplate({
  company_id: companyId,
  user_id: customerId,
  template_code: 'payment_overdue',
  variables: {
    customer_name: customer.name,
    invoice_number: invoice.invoice_number,
    invoice_date: formatDate(invoice.invoice_date),
    due_date: formatDate(invoice.due_date),
    amount: formatCurrency(invoice.balance_amount),
    days_overdue: daysOverdue.toString(),
  },
  priority: daysOverdue > 30 ? 'urgent' : 'high',
  reference_type: 'invoice',
  reference_id: invoiceId,
});
```

## UI Components

### NotificationCenter Component

Add to your layout to display notifications:

```typescript
import NotificationCenter from '@/components/common/NotificationCenter';

// In your layout or header
<NotificationCenter
  onNotificationClick={(notification) => {
    // Handle notification click
    console.log('Notification clicked:', notification);
  }}
/>
```

### Notification Preferences Page

Navigate users to `/settings/notifications` to configure their preferences.

### Notification History Page

Navigate users to `/notifications` to view all notifications.

## Background Processing

### Scheduled Notifications

Set up a cron job or background worker to process scheduled notifications:

```typescript
// In a cron job or background worker
import { notificationService } from '@/lib/services/notification';

// Process scheduled notifications every minute
setInterval(async () => {
  const processed = await notificationService.processScheduledNotifications();
  console.log(`Processed ${processed} scheduled notifications`);
}, 60000);
```

### Cleanup Old Notifications

Set up a daily job to clean up old notifications:

```typescript
// In a daily cron job
import { notificationService } from '@/lib/services/notification';

// Clean up notifications older than 90 days
const deleted = await notificationService.cleanupOldNotifications(90);
console.log(`Deleted ${deleted} old notifications`);
```

## Real-time Updates

The notification system supports real-time updates using Supabase Realtime:

```typescript
// Subscribe to new notifications
const supabase = createClient();

const subscription = supabase
  .channel('notifications')
  .on(
    'postgres_changes',
    {
      event: 'INSERT',
      schema: 'public',
      table: 'notifications',
      filter: `user_id=eq.${userId}`,
    },
    (payload) => {
      console.log('New notification:', payload.new);
      // Update UI
    }
  )
  .subscribe();

// Cleanup
subscription.unsubscribe();
```

## External Service Integration

### Email Service Integration

To integrate with an email service (SendGrid, AWS SES, etc.):

1. Update `deliverEmailNotification` method in `notification.ts`
2. Add email service credentials to environment variables
3. Implement email sending logic

```typescript
private async deliverEmailNotification(notification: Notification): Promise<void> {
  // Get user email
  const { data: user } = await this.supabase
    .from('profiles')
    .select('email')
    .eq('id', notification.user_id)
    .single();

  if (!user?.email) {
    throw new Error('User email not found');
  }

  // Send email using your email service
  await emailService.send({
    to: user.email,
    subject: notification.title,
    html: notification.message,
  });
}
```

### SMS Service Integration

To integrate with an SMS service (Twilio, AWS SNS, etc.):

1. Update `deliverSMSNotification` method in `notification.ts`
2. Add SMS service credentials to environment variables
3. Implement SMS sending logic

```typescript
private async deliverSMSNotification(notification: Notification): Promise<void> {
  // Get user phone
  const { data: user } = await this.supabase
    .from('profiles')
    .select('phone_number')
    .eq('id', notification.user_id)
    .single();

  if (!user?.phone_number) {
    throw new Error('User phone number not found');
  }

  // Send SMS using your SMS service
  await smsService.send({
    to: user.phone_number,
    message: notification.message,
  });
}
```

### Push Notification Integration

To integrate with a push notification service (Firebase, OneSignal, etc.):

1. Update `deliverPushNotification` method in `notification.ts`
2. Add push service credentials to environment variables
3. Implement push notification logic

```typescript
private async deliverPushNotification(notification: Notification): Promise<void> {
  // Get user subscriptions
  const { data: subscriptions } = await this.supabase
    .from('notification_subscriptions')
    .select('*')
    .eq('user_id', notification.user_id)
    .eq('is_active', true);

  if (!subscriptions || subscriptions.length === 0) {
    throw new Error('No active push subscriptions found');
  }

  // Send push notification to all subscriptions
  for (const subscription of subscriptions) {
    await pushService.send({
      endpoint: subscription.endpoint,
      keys: subscription.keys,
      title: notification.title,
      body: notification.message,
      data: notification.data,
    });
  }
}
```

## Best Practices

1. **Use Templates**: Create reusable templates for common notification scenarios
2. **Respect Preferences**: Always check user preferences before sending notifications
3. **Set Priorities**: Use appropriate priority levels to help users focus on important notifications
4. **Add Context**: Include reference_type and reference_id to link notifications to entities
5. **Handle Failures**: Implement retry logic and error handling for external services
6. **Clean Up**: Regularly clean up old notifications to maintain performance
7. **Monitor**: Track delivery rates and failures to identify issues
8. **Test**: Test notification delivery across all channels before production use

## Troubleshooting

### Notifications Not Appearing

1. Check user preferences - ensure the notification type is enabled
2. Verify quiet hours settings
3. Check delivery_status in the database
4. Review error_message field for failed notifications

### Email/SMS Not Sending

1. Verify external service credentials
2. Check service integration implementation
3. Review notification logs for errors
4. Ensure user has valid email/phone number

### Performance Issues

1. Add indexes on frequently queried columns
2. Implement pagination for large result sets
3. Use background workers for bulk operations
4. Clean up old notifications regularly

## API Reference

See the `NotificationService` class in `lib/services/notification.ts` for complete API documentation.

## Migration

Run the migration script to set up the database:

```bash
psql -d your_database -f sql/notification_system_migration.sql
```

## Testing

```typescript
// Example test
import { notificationService } from '@/lib/services/notification';

describe('NotificationService', () => {
  it('should create a notification', async () => {
    const notification = await notificationService.createNotification({
      company_id: 'test-company',
      user_id: 'test-user',
      notification_type: 'in_app',
      title: 'Test Notification',
      message: 'This is a test',
    });

    expect(notification).toBeDefined();
    expect(notification.title).toBe('Test Notification');
  });
});
```

## Support

For issues or questions, please refer to the main ERP documentation or contact the development team.
