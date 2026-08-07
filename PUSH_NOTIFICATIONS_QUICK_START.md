# Push Notifications - Quick Start Guide

## Overview

The Push Notifications system enables real-time notifications to be delivered to users even when the application is closed. It uses the Web Push API and Service Workers to provide a native app-like notification experience.

**Status:** ✅ COMPLETE

**Requirements:** 13.7

## Features

### Core Functionality
- ✅ Push notification service with subscription management
- ✅ Permission request handling
- ✅ Notification payload customization
- ✅ Notification click actions and deep linking
- ✅ Multiple device support per user
- ✅ Subscription lifecycle management

### Service Worker Integration
- ✅ Push event handling
- ✅ Notification display with custom options
- ✅ Click action routing
- ✅ Deep linking to specific pages
- ✅ Background notification processing

### User Interface
- ✅ Push notification manager component
- ✅ Permission request UI
- ✅ Subscription toggle
- ✅ Test notification functionality
- ✅ Status indicators

## Database Schema

### Tables

#### `push_subscriptions`
Stores Web Push API subscriptions for users.

```sql
CREATE TABLE push_subscriptions (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  company_id UUID REFERENCES companies(id),
  endpoint TEXT NOT NULL,
  keys JSONB NOT NULL,
  user_agent TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  UNIQUE(user_id, company_id, endpoint)
);
```

**Key Fields:**
- `endpoint` - Push service endpoint URL
- `keys` - Encryption keys (p256dh and auth)
- `user_agent` - Browser information for debugging
- `is_active` - Subscription status

## Installation

### 1. Run Database Migration

```bash
# Apply the push notifications migration
psql -h your-db-host -U your-user -d your-database -f sql/push_notifications_migration.sql
```

### 2. Configure VAPID Keys

Push notifications require VAPID (Voluntary Application Server Identification) keys for authentication.

#### Generate VAPID Keys

You can generate VAPID keys using the `web-push` npm package:

```bash
npm install -g web-push
web-push generate-vapid-keys
```

This will output:
```
Public Key: BEl62iUYgUivxIkv69yViEuiBIa-Ib37J8xYjEB6LdoeKTHBWMi3PJl7-qGTVA3_gqE4ZGqn8S4PbmH0VJle6iU
Private Key: [your-private-key]
```

#### Add to Environment Variables

Add the public key to your `.env.local`:

```env
NEXT_PUBLIC_VAPID_PUBLIC_KEY=your-public-key-here
VAPID_PRIVATE_KEY=your-private-key-here
VAPID_SUBJECT=mailto:your-email@example.com
```

**Important:** 
- The public key is safe to expose in client-side code
- The private key must be kept secret and only used server-side
- The subject should be a mailto: or https: URL identifying your application

### 3. Verify Service Worker

Ensure the service worker is properly registered in your app. This should already be done if you completed Task 67 (PWA Implementation).

Check `lib/services/pwa.ts` is initialized in your app layout.

## Usage

### Basic Setup

#### 1. Add Push Notification Manager to Settings

```tsx
// app/settings/notifications/page.tsx
import PushNotificationManager from '@/components/common/PushNotificationManager';

export default function NotificationSettingsPage() {
  return (
    <Container>
      <Typography variant="h4" gutterBottom>
        Notification Settings
      </Typography>
      
      {/* Other notification settings */}
      
      <Box mt={3}>
        <PushNotificationManager />
      </Box>
    </Container>
  );
}
```

#### 2. Initialize Push Service

The push notification service auto-initializes on the client side. You can also manually initialize:

```typescript
import { pushNotificationService } from '@/lib/services/push-notification';

// Initialize (usually done automatically)
await pushNotificationService.initialize();

// Check if supported
if (pushNotificationService.isSupported()) {
  console.log('Push notifications are supported');
}
```

### Subscribing to Push Notifications

```typescript
import { pushNotificationService } from '@/lib/services/push-notification';

// Request permission and subscribe
async function enablePushNotifications(userId: string, companyId: string) {
  try {
    // Request permission
    const permission = await pushNotificationService.requestPermission();
    
    if (permission === 'granted') {
      // Subscribe
      const subscription = await pushNotificationService.subscribe(userId, companyId);
      console.log('Subscribed:', subscription);
      
      // Register default click handlers
      pushNotificationService.registerDefaultHandlers();
    }
  } catch (error) {
    console.error('Failed to enable push notifications:', error);
  }
}
```

### Unsubscribing

```typescript
// Unsubscribe from push notifications
await pushNotificationService.unsubscribe(userId, companyId);
```

### Checking Subscription Status

```typescript
// Check if user is subscribed
const isSubscribed = await pushNotificationService.isSubscribed(userId, companyId);

// Get current subscription
const subscription = await pushNotificationService.getSubscription(userId, companyId);
```

### Sending Notifications

#### From Notification Service

The notification service automatically handles push notifications when creating notifications:

```typescript
import { notificationService } from '@/lib/services/notification';

// Create a push notification
await notificationService.createNotification({
  company_id: 'company-id',
  user_id: 'user-id',
  notification_type: 'push',
  priority: 'high',
  title: 'New Order Received',
  message: 'Order #12345 has been placed',
  data: {
    reference_type: 'sales_order',
    reference_id: 'order-id',
  },
});
```

#### Test Notification

```typescript
// Send a test notification
await pushNotificationService.sendTestNotification();
```

#### Custom Local Notification

```typescript
// Show a local notification
await pushNotificationService.showNotification({
  title: 'Custom Notification',
  body: 'This is a custom notification',
  icon: '/icons/icon-192x192.png',
  badge: '/icons/icon-72x72.png',
  data: {
    url: '/dashboard',
  },
  actions: [
    { action: 'view', title: 'View' },
    { action: 'dismiss', title: 'Dismiss' },
  ],
  vibrate: [200, 100, 200],
});
```

### Handling Notification Clicks

#### Default Handlers

The service provides default handlers for common actions:

```typescript
pushNotificationService.registerDefaultHandlers();
```

Default actions:
- `view` - Focus the app window
- `dismiss` - Close the notification
- `open_dashboard` - Navigate to dashboard
- `open_notifications` - Navigate to notifications page

#### Custom Handlers

```typescript
import { NotificationClickAction } from '@/lib/services/push-notification';

const customActions: Record<string, NotificationClickAction> = {
  approve_order: {
    action: 'approve_order',
    url: '/procurement/approvals',
  },
  view_invoice: {
    action: 'view_invoice',
    handler: () => {
      // Custom logic
      console.log('View invoice clicked');
      window.location.href = '/finance/invoices';
    },
  },
};

pushNotificationService.setupNotificationClickHandler(customActions);
```

### Deep Linking

Notifications can automatically deep link to specific pages based on reference type:

```typescript
// Notification with reference
await notificationService.createNotification({
  company_id: 'company-id',
  user_id: 'user-id',
  notification_type: 'push',
  title: 'Invoice Due',
  message: 'Invoice #INV-001 is due tomorrow',
  reference_type: 'invoice',
  reference_id: 'invoice-id',
});

// When clicked, automatically navigates to /finance/invoices/invoice-id
```

Supported reference types:
- `sales_order` → `/sales/orders/{id}`
- `purchase_order` → `/procurement/purchase-orders/{id}`
- `invoice` → `/finance/invoices/{id}`
- `quotation` → `/sales/quotations/{id}`
- `customer` → `/sales/customers/{id}`
- `supplier` → `/procurement/suppliers/{id}`
- `product` → `/inventory/products/{id}`
- `production_order` → `/manufacturing/production-orders/{id}`
- `support_ticket` → `/crm/support/{id}`
- `employee` → `/hr/employees/{id}`

## Server-Side Push Delivery

For production use, you need a backend service to send push notifications. Here's an example using Node.js and `web-push`:

### Setup

```bash
npm install web-push
```

### Send Push Notification

```typescript
import webpush from 'web-push';

// Configure VAPID details
webpush.setVapidDetails(
  process.env.VAPID_SUBJECT!,
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

// Send push notification
async function sendPushNotification(subscription: any, payload: any) {
  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: subscription.keys,
      },
      JSON.stringify(payload)
    );
    console.log('Push notification sent');
  } catch (error) {
    console.error('Failed to send push notification:', error);
    
    // Handle expired subscriptions
    if (error.statusCode === 410) {
      // Subscription expired, deactivate it
      await deactivateSubscription(subscription.id);
    }
  }
}

// Example payload
const payload = {
  title: 'New Order',
  body: 'Order #12345 has been placed',
  icon: '/icons/icon-192x192.png',
  badge: '/icons/icon-72x72.png',
  data: {
    reference_type: 'sales_order',
    reference_id: 'order-id',
    url: '/sales/orders/order-id',
  },
  actions: [
    { action: 'view', title: 'View Order' },
    { action: 'dismiss', title: 'Dismiss' },
  ],
};
```

### API Endpoint Example

```typescript
// app/api/push/send/route.ts
import { NextRequest, NextResponse } from 'next/server';
import webpush from 'web-push';
import { createClient } from '@/lib/api/client';

export async function POST(request: NextRequest) {
  try {
    const { userId, companyId, payload } = await request.json();
    
    // Get user's subscriptions
    const supabase = createClient();
    const { data: subscriptions } = await supabase
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', userId)
      .eq('company_id', companyId)
      .eq('is_active', true);
    
    if (!subscriptions || subscriptions.length === 0) {
      return NextResponse.json(
        { error: 'No active subscriptions' },
        { status: 404 }
      );
    }
    
    // Send to all subscriptions
    const results = await Promise.allSettled(
      subscriptions.map(sub =>
        webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          JSON.stringify(payload)
        )
      )
    );
    
    return NextResponse.json({
      sent: results.filter(r => r.status === 'fulfilled').length,
      failed: results.filter(r => r.status === 'rejected').length,
    });
  } catch (error) {
    console.error('Push send error:', error);
    return NextResponse.json(
      { error: 'Failed to send push notification' },
      { status: 500 }
    );
  }
}
```

## Testing

### Browser Testing

1. **Open the app in a supported browser** (Chrome, Firefox, Edge)
2. **Navigate to notification settings** (`/settings/notifications`)
3. **Click "Grant Permission"** when prompted
4. **Enable push notifications** using the toggle
5. **Click "Send Test Notification"** to verify it works
6. **Close the browser** and send another notification to test background delivery

### Testing Notification Clicks

1. Send a notification with a reference type
2. Click the notification
3. Verify it navigates to the correct page
4. Test different actions (view, dismiss, etc.)

### Testing Multiple Devices

1. Subscribe on multiple devices/browsers
2. Send a notification
3. Verify it appears on all subscribed devices

### Testing Permission States

1. **Granted:** Normal operation
2. **Denied:** Show instructions to enable
3. **Default:** Show permission request button

## Troubleshooting

### Notifications Not Appearing

1. **Check browser support:**
   ```typescript
   console.log('Supported:', pushNotificationService.isSupported());
   ```

2. **Check permission:**
   ```typescript
   console.log('Permission:', Notification.permission);
   ```

3. **Check subscription:**
   ```typescript
   const sub = await pushNotificationService.getSubscription(userId, companyId);
   console.log('Subscription:', sub);
   ```

4. **Check service worker:**
   - Open DevTools → Application → Service Workers
   - Verify service worker is active
   - Check for errors in console

### Permission Denied

If permission is denied, users must manually enable it in browser settings:

**Chrome:**
1. Click the lock icon in address bar
2. Find "Notifications"
3. Change to "Allow"
4. Refresh the page

**Firefox:**
1. Click the lock icon in address bar
2. Click "More Information"
3. Go to "Permissions" tab
4. Find "Receive Notifications"
5. Change to "Allow"

### Subscription Fails

1. **Check VAPID key is configured:**
   ```typescript
   console.log('VAPID Key:', process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
   ```

2. **Check service worker is registered:**
   ```typescript
   const registration = await navigator.serviceWorker.getRegistration();
   console.log('Registration:', registration);
   ```

3. **Check for errors in console**

### Notifications Not Clickable

1. Verify service worker has `notificationclick` event listener
2. Check notification data includes proper URL or reference
3. Verify click handlers are registered

## Best Practices

### 1. Request Permission at the Right Time

Don't request permission immediately on page load. Wait for a user action:

```typescript
// ❌ Bad - immediate request
useEffect(() => {
  pushNotificationService.requestPermission();
}, []);

// ✅ Good - user-initiated
<Button onClick={() => pushNotificationService.requestPermission()}>
  Enable Notifications
</Button>
```

### 2. Provide Clear Value

Explain why notifications are useful before requesting permission:

```tsx
<Alert severity="info">
  Enable push notifications to receive real-time updates about:
  <ul>
    <li>New orders and quotations</li>
    <li>Inventory alerts</li>
    <li>Approval requests</li>
    <li>Important system updates</li>
  </ul>
</Alert>
```

### 3. Handle All Permission States

```typescript
switch (permission) {
  case 'granted':
    // Show subscription toggle
    break;
  case 'denied':
    // Show instructions to enable
    break;
  case 'default':
    // Show permission request button
    break;
}
```

### 4. Use Appropriate Priority

```typescript
// Urgent - requires interaction
await notificationService.createNotification({
  priority: 'urgent',
  title: 'Critical: System Down',
  // ...
});

// Normal - standard notification
await notificationService.createNotification({
  priority: 'normal',
  title: 'New Order Received',
  // ...
});

// Low - can be batched
await notificationService.createNotification({
  priority: 'low',
  title: 'Daily Report Ready',
  // ...
});
```

### 5. Include Actionable Buttons

```typescript
await pushNotificationService.showNotification({
  title: 'Approval Required',
  body: 'Purchase Order #PO-123 needs your approval',
  actions: [
    { action: 'approve', title: 'Approve' },
    { action: 'reject', title: 'Reject' },
    { action: 'view', title: 'View Details' },
  ],
});
```

### 6. Clean Up Inactive Subscriptions

Run periodic cleanup:

```typescript
// Clean up subscriptions older than 90 days
await pushNotificationService.cleanupInactiveSubscriptions(90);
```

### 7. Handle Subscription Expiry

Monitor for 410 Gone responses and deactivate expired subscriptions:

```typescript
try {
  await sendPushNotification(subscription, payload);
} catch (error) {
  if (error.statusCode === 410) {
    await deactivateSubscription(subscription.id);
  }
}
```

## Security Considerations

### 1. VAPID Keys

- **Never expose private key** in client-side code
- Store private key securely (environment variables, secrets manager)
- Rotate keys periodically

### 2. Subscription Validation

- Verify user owns the subscription before sending
- Implement rate limiting on subscription endpoints
- Validate subscription data before storing

### 3. Content Security

- Sanitize notification content
- Don't include sensitive data in notifications
- Use deep links instead of embedding data

### 4. User Privacy

- Allow users to unsubscribe easily
- Respect quiet hours and preferences
- Don't send excessive notifications

## Performance Optimization

### 1. Batch Notifications

Instead of sending individual notifications, batch them:

```typescript
// Send digest notification
await pushNotificationService.showNotification({
  title: 'You have 5 new notifications',
  body: 'Click to view all notifications',
  data: { url: '/notifications' },
});
```

### 2. Use Notification Tags

Group related notifications:

```typescript
await pushNotificationService.showNotification({
  title: 'New Order',
  body: 'Order #12345',
  tag: 'orders', // Replaces previous 'orders' notification
});
```

### 3. Limit Subscription Checks

Cache subscription status:

```typescript
const [isSubscribed, setIsSubscribed] = useState(false);

useEffect(() => {
  checkSubscription();
}, []);

// Don't check on every render
```

## Integration Examples

### With Order System

```typescript
// When new order is created
async function onOrderCreated(order: SalesOrder) {
  await notificationService.createNotification({
    company_id: order.company_id,
    user_id: order.sales_rep_id,
    notification_type: 'push',
    priority: 'high',
    title: 'New Order Received',
    message: `Order #${order.so_number} from ${order.customer_name}`,
    reference_type: 'sales_order',
    reference_id: order.id,
  });
}
```

### With Approval Workflow

```typescript
// When approval is needed
async function onApprovalRequired(po: PurchaseOrder) {
  await notificationService.createNotification({
    company_id: po.company_id,
    user_id: po.approver_id,
    notification_type: 'push',
    priority: 'high',
    title: 'Approval Required',
    message: `Purchase Order #${po.po_number} needs approval`,
    reference_type: 'purchase_order',
    reference_id: po.id,
  });
}
```

### With Inventory Alerts

```typescript
// When stock is low
async function onLowStock(product: Product) {
  const managers = await getWarehouseManagers(product.warehouse_id);
  
  for (const manager of managers) {
    await notificationService.createNotification({
      company_id: product.company_id,
      user_id: manager.id,
      notification_type: 'push',
      priority: 'normal',
      title: 'Low Stock Alert',
      message: `${product.name} is below reorder point`,
      reference_type: 'product',
      reference_id: product.id,
    });
  }
}
```

## Next Steps

1. **Configure VAPID keys** for your production environment
2. **Implement backend push service** for server-side delivery
3. **Add push notifications** to key workflows (orders, approvals, alerts)
4. **Monitor subscription metrics** and engagement
5. **Optimize notification content** based on user feedback
6. **Implement advanced features:**
   - Notification grouping
   - Rich media notifications
   - Custom notification sounds
   - Notification scheduling

## Resources

- [Web Push API Documentation](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)
- [Notifications API](https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API)
- [Service Worker API](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API)
- [web-push Library](https://github.com/web-push-libs/web-push)
- [VAPID Specification](https://datatracker.ietf.org/doc/html/rfc8292)

## Support

For issues or questions:
1. Check browser console for errors
2. Verify service worker is active
3. Check notification permission status
4. Review this documentation
5. Contact development team

---

**Implementation Status:** ✅ COMPLETE
**Last Updated:** Current
**Requirements Fulfilled:** 13.7

