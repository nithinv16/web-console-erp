# Push Notification Service

## Overview

The Push Notification Service provides a comprehensive solution for sending Web Push Notifications to users. It handles subscription management, permission requests, notification delivery, and click actions.

**Requirements:** 13.7

## Features

- ✅ Push notification subscription management
- ✅ Permission request handling
- ✅ Notification payload customization
- ✅ Click action handling with deep linking
- ✅ Multiple device support per user
- ✅ VAPID key management
- ✅ Subscription lifecycle management
- ✅ Test notification functionality

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Client Application                        │
├─────────────────────────────────────────────────────────────┤
│  PushNotificationManager Component                          │
│  - Permission UI                                            │
│  - Subscription Toggle                                      │
│  - Test Notifications                                       │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│           Push Notification Service                          │
├─────────────────────────────────────────────────────────────┤
│  - initialize()                                             │
│  - requestPermission()                                      │
│  - subscribe()                                              │
│  - unsubscribe()                                            │
│  - showNotification()                                       │
│  - setupNotificationClickHandler()                          │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                  Service Worker                              │
├─────────────────────────────────────────────────────────────┤
│  - Push Event Handler                                       │
│  - Notification Click Handler                               │
│  - Deep Link Routing                                        │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                    Database                                  │
├─────────────────────────────────────────────────────────────┤
│  push_subscriptions table                                   │
│  - Subscription storage                                     │
│  - Multi-device support                                     │
│  - Lifecycle management                                     │
└─────────────────────────────────────────────────────────────┘
```

## API Reference

### PushNotificationService

#### Methods

##### `initialize(): Promise<void>`
Initializes the push notification service. Automatically called on client-side.

```typescript
await pushNotificationService.initialize();
```

##### `requestPermission(): Promise<NotificationPermission>`
Requests notification permission from the user.

```typescript
const permission = await pushNotificationService.requestPermission();
// Returns: 'granted', 'denied', or 'default'
```

##### `subscribe(userId: string, companyId: string): Promise<PushSubscription>`
Subscribes the user to push notifications.

```typescript
const subscription = await pushNotificationService.subscribe(
  'user-id',
  'company-id'
);
```

##### `unsubscribe(userId: string, companyId: string): Promise<void>`
Unsubscribes the user from push notifications.

```typescript
await pushNotificationService.unsubscribe('user-id', 'company-id');
```

##### `isSubscribed(userId: string, companyId: string): Promise<boolean>`
Checks if the user is subscribed.

```typescript
const subscribed = await pushNotificationService.isSubscribed(
  'user-id',
  'company-id'
);
```

##### `getSubscription(userId: string, companyId: string): Promise<PushSubscription | null>`
Gets the current subscription for a user.

```typescript
const subscription = await pushNotificationService.getSubscription(
  'user-id',
  'company-id'
);
```

##### `sendTestNotification(): Promise<void>`
Sends a test notification to verify functionality.

```typescript
await pushNotificationService.sendTestNotification();
```

##### `showNotification(payload: PushNotificationPayload): Promise<void>`
Shows a local notification.

```typescript
await pushNotificationService.showNotification({
  title: 'Notification Title',
  body: 'Notification body text',
  icon: '/icons/icon-192x192.png',
  badge: '/icons/icon-72x72.png',
  data: { url: '/dashboard' },
  actions: [
    { action: 'view', title: 'View' },
    { action: 'dismiss', title: 'Dismiss' },
  ],
  vibrate: [200, 100, 200],
});
```

##### `setupNotificationClickHandler(actions: Record<string, NotificationClickAction>): void`
Sets up custom click handlers for notification actions.

```typescript
pushNotificationService.setupNotificationClickHandler({
  approve: {
    action: 'approve',
    url: '/approvals',
  },
  reject: {
    action: 'reject',
    handler: () => {
      console.log('Rejected');
    },
  },
});
```

##### `registerDefaultHandlers(): void`
Registers default click handlers for common actions.

```typescript
pushNotificationService.registerDefaultHandlers();
```

##### `isSupported(): boolean`
Checks if push notifications are supported in the current browser.

```typescript
if (pushNotificationService.isSupported()) {
  // Push notifications are supported
}
```

##### `isPermissionGranted(): boolean`
Checks if notification permission is granted.

```typescript
if (pushNotificationService.isPermissionGranted()) {
  // Permission is granted
}
```

##### `getPermissionStatus(): NotificationPermission`
Gets the current permission status.

```typescript
const status = pushNotificationService.getPermissionStatus();
// Returns: 'granted', 'denied', or 'default'
```

### Types

#### `PushSubscription`
```typescript
interface PushSubscription {
  id: string;
  user_id: string;
  company_id: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  user_agent?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
```

#### `PushNotificationPayload`
```typescript
interface PushNotificationPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  image?: string;
  data?: Record<string, any>;
  actions?: Array<{
    action: string;
    title: string;
    icon?: string;
  }>;
  tag?: string;
  requireInteraction?: boolean;
  silent?: boolean;
  vibrate?: number[];
}
```

#### `NotificationClickAction`
```typescript
interface NotificationClickAction {
  action: string;
  url?: string;
  handler?: () => void;
}
```

## Usage Examples

### Basic Subscription Flow

```typescript
import { pushNotificationService } from '@/lib/services/push-notification';

async function enableNotifications(userId: string, companyId: string) {
  // Check if supported
  if (!pushNotificationService.isSupported()) {
    console.error('Push notifications not supported');
    return;
  }

  // Request permission
  const permission = await pushNotificationService.requestPermission();
  
  if (permission === 'granted') {
    // Subscribe
    await pushNotificationService.subscribe(userId, companyId);
    
    // Register handlers
    pushNotificationService.registerDefaultHandlers();
    
    console.log('Push notifications enabled');
  }
}
```

### Sending Notifications

```typescript
// Via notification service (recommended)
import { notificationService } from '@/lib/services/notification';

await notificationService.createNotification({
  company_id: 'company-id',
  user_id: 'user-id',
  notification_type: 'push',
  priority: 'high',
  title: 'New Order',
  message: 'Order #12345 has been placed',
  reference_type: 'sales_order',
  reference_id: 'order-id',
});

// Direct local notification
await pushNotificationService.showNotification({
  title: 'Local Notification',
  body: 'This is shown immediately',
  data: { url: '/dashboard' },
});
```

### Custom Click Handlers

```typescript
// Setup custom handlers
pushNotificationService.setupNotificationClickHandler({
  approve_order: {
    action: 'approve_order',
    handler: async () => {
      // Custom approval logic
      await approveOrder(orderId);
      window.location.href = '/orders';
    },
  },
  view_details: {
    action: 'view_details',
    url: '/orders/123',
  },
});

// Send notification with custom actions
await pushNotificationService.showNotification({
  title: 'Order Approval Required',
  body: 'Order #12345 needs your approval',
  actions: [
    { action: 'approve_order', title: 'Approve' },
    { action: 'view_details', title: 'View Details' },
    { action: 'dismiss', title: 'Dismiss' },
  ],
});
```

### Checking Subscription Status

```typescript
// Check if user is subscribed
const isSubscribed = await pushNotificationService.isSubscribed(
  userId,
  companyId
);

if (isSubscribed) {
  console.log('User is subscribed to push notifications');
} else {
  console.log('User is not subscribed');
}

// Get subscription details
const subscription = await pushNotificationService.getSubscription(
  userId,
  companyId
);

if (subscription) {
  console.log('Subscription endpoint:', subscription.endpoint);
  console.log('Created at:', subscription.created_at);
}
```

### Unsubscribing

```typescript
// Unsubscribe user
await pushNotificationService.unsubscribe(userId, companyId);
console.log('User unsubscribed from push notifications');
```

## Integration with Notification Service

The push notification service integrates seamlessly with the main notification service:

```typescript
// notification.ts automatically handles push delivery
import { notificationService } from '@/lib/services/notification';

// This will automatically send a push notification if user is subscribed
await notificationService.createNotification({
  company_id: 'company-id',
  user_id: 'user-id',
  notification_type: 'push', // Specify push type
  title: 'Notification Title',
  message: 'Notification message',
  priority: 'high',
  reference_type: 'sales_order',
  reference_id: 'order-id',
});
```

## Service Worker Integration

The service worker (`public/sw.js`) handles:

1. **Push Events**: Receives push messages and displays notifications
2. **Notification Clicks**: Routes clicks to appropriate pages
3. **Deep Linking**: Automatically navigates to referenced resources

### Push Event Handler

```javascript
self.addEventListener('push', (event) => {
  const payload = event.data.json();
  
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      data: payload.data,
      actions: payload.actions,
    })
  );
});
```

### Notification Click Handler

```javascript
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  
  const url = getUrlForReference(
    event.notification.data.reference_type,
    event.notification.data.reference_id
  );
  
  event.waitUntil(
    clients.openWindow(url)
  );
});
```

## Database Schema

### `push_subscriptions` Table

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

### Database Functions

#### `cleanup_inactive_push_subscriptions(days_old INTEGER)`
Cleans up inactive subscriptions older than specified days.

```sql
SELECT cleanup_inactive_push_subscriptions(90);
```

#### `get_user_push_subscription_count(user_id UUID, company_id UUID)`
Gets the count of active subscriptions for a user.

```sql
SELECT get_user_push_subscription_count('user-id', 'company-id');
```

#### `deactivate_push_subscription(user_id UUID, company_id UUID, endpoint TEXT)`
Deactivates a specific subscription.

```sql
SELECT deactivate_push_subscription('user-id', 'company-id', 'endpoint');
```

## Configuration

### Environment Variables

```env
# VAPID Public Key (client-side)
NEXT_PUBLIC_VAPID_PUBLIC_KEY=your-public-key

# VAPID Private Key (server-side only)
VAPID_PRIVATE_KEY=your-private-key

# VAPID Subject (mailto: or https: URL)
VAPID_SUBJECT=mailto:your-email@example.com
```

### Generating VAPID Keys

```bash
npm install -g web-push
web-push generate-vapid-keys
```

## Testing

### Test Notification

```typescript
// Send a test notification
await pushNotificationService.sendTestNotification();
```

### Test Subscription Flow

```typescript
// 1. Check support
console.log('Supported:', pushNotificationService.isSupported());

// 2. Request permission
const permission = await pushNotificationService.requestPermission();
console.log('Permission:', permission);

// 3. Subscribe
const subscription = await pushNotificationService.subscribe(userId, companyId);
console.log('Subscription:', subscription);

// 4. Check subscription
const isSubscribed = await pushNotificationService.isSubscribed(userId, companyId);
console.log('Is subscribed:', isSubscribed);

// 5. Send test
await pushNotificationService.sendTestNotification();

// 6. Unsubscribe
await pushNotificationService.unsubscribe(userId, companyId);
```

## Troubleshooting

### Common Issues

#### 1. Notifications Not Appearing

**Check browser support:**
```typescript
if (!pushNotificationService.isSupported()) {
  console.error('Push notifications not supported');
}
```

**Check permission:**
```typescript
const permission = pushNotificationService.getPermissionStatus();
console.log('Permission:', permission);
```

**Check service worker:**
```typescript
const registration = await navigator.serviceWorker.getRegistration();
console.log('Service Worker:', registration);
```

#### 2. Subscription Fails

**Check VAPID key:**
```typescript
console.log('VAPID Key:', process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
```

**Check service worker registration:**
```typescript
if (!navigator.serviceWorker.controller) {
  console.error('Service worker not controlling page');
}
```

#### 3. Permission Denied

Users must manually enable in browser settings:
- Chrome: Click lock icon → Notifications → Allow
- Firefox: Click lock icon → More Information → Permissions → Notifications → Allow

## Best Practices

### 1. Request Permission Appropriately

```typescript
// ❌ Bad - immediate request
useEffect(() => {
  pushNotificationService.requestPermission();
}, []);

// ✅ Good - user-initiated
<Button onClick={handleEnableNotifications}>
  Enable Notifications
</Button>
```

### 2. Handle All Permission States

```typescript
const permission = pushNotificationService.getPermissionStatus();

switch (permission) {
  case 'granted':
    // Show subscription toggle
    break;
  case 'denied':
    // Show instructions
    break;
  case 'default':
    // Show permission request
    break;
}
```

### 3. Provide Clear Value

Explain benefits before requesting permission:
- Real-time order updates
- Inventory alerts
- Approval notifications
- Important system updates

### 4. Use Appropriate Priority

```typescript
// Urgent - requires interaction
priority: 'urgent',
requireInteraction: true

// Normal - standard notification
priority: 'normal',
requireInteraction: false

// Low - can be silent
priority: 'low',
silent: true
```

### 5. Clean Up Regularly

```typescript
// Run periodic cleanup
await pushNotificationService.cleanupInactiveSubscriptions(90);
```

## Security

### VAPID Keys

- Never expose private key in client code
- Store securely (environment variables, secrets manager)
- Rotate periodically

### Subscription Validation

- Verify user owns subscription
- Implement rate limiting
- Validate subscription data

### Content Security

- Sanitize notification content
- Don't include sensitive data
- Use deep links instead of embedding data

## Performance

### Optimization Tips

1. **Batch notifications** instead of sending individually
2. **Use notification tags** to group related notifications
3. **Cache subscription status** to avoid repeated checks
4. **Implement retry logic** for failed deliveries
5. **Monitor subscription metrics** and clean up inactive ones

## Resources

- [Web Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)
- [Notifications API](https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API)
- [Service Worker API](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API)
- [web-push Library](https://github.com/web-push-libs/web-push)
- [VAPID Specification](https://datatracker.ietf.org/doc/html/rfc8292)

---

**Status:** ✅ COMPLETE
**Requirements:** 13.7
**Last Updated:** Current

