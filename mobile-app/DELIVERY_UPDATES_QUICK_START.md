# Real-Time Delivery Updates - Quick Start Guide

## Overview

The Real-Time Delivery Updates feature provides customers with live tracking and notifications about their delivery status via SMS and WhatsApp. This feature includes:

- **Automated Notifications**: SMS/WhatsApp updates at key delivery milestones
- **Estimated Delivery Time**: Dynamic ETA calculation based on real-time location
- **Live Tracking**: Real-time distance and status updates
- **Delivery Confirmation**: Proof of delivery with signature and photo

## Features

### 1. Delivery Status Notifications

Customers receive automatic notifications at these stages:

1. **Order Dispatched**: When order leaves the warehouse
2. **Out for Delivery**: When delivery partner starts the route
3. **Nearby**: When delivery partner is within 10 minutes
4. **Delivered**: When delivery is completed successfully
5. **Delivery Failed**: If delivery attempt fails

### 2. Estimated Delivery Time (ETA)

- Calculated based on:
  - Current location of delivery partner
  - Destination location
  - Average speed (30 km/h default)
  - 20% buffer for traffic and stops
- Updates automatically as delivery partner moves
- Displayed in both mobile app and customer notifications

### 3. Real-Time Tracking

- GPS-based location tracking every 10 seconds or 50 meters
- Distance calculation to destination
- "Nearby" notification triggered automatically when within 10 minutes
- Visual progress indicator in mobile app

## Setup Instructions

### 1. Database Migration

Run the delivery notifications migration:

```bash
# Apply the migration
psql -d your_database -f sql/delivery_notifications_migration.sql
```

This creates:
- `delivery_notifications` table
- Helper functions for ETA calculation
- RLS policies for security
- Indexes for performance

### 2. Mobile App Configuration

The mobile app is already configured with:
- `deliveryNotificationService.ts` - Notification service
- `DeliveryTracker.tsx` - Real-time tracking component
- Updated delivery screens with notification integration

### 3. SMS/WhatsApp Integration

Configure your SMS and WhatsApp providers in `app/api/deliveries/[id]/notifications/route.ts`:

```typescript
// Replace with your SMS gateway (e.g., Twilio, MSG91)
async function sendSMS(phone: string, message: string): Promise<boolean> {
  // Your SMS gateway integration
  const response = await fetch('https://api.your-sms-provider.com/send', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${process.env.SMS_API_KEY}` },
    body: JSON.stringify({ to: phone, message }),
  });
  return response.ok;
}

// Replace with your WhatsApp Business API
async function sendWhatsApp(phone: string, message: string): Promise<boolean> {
  // Your WhatsApp Business API integration
  const response = await fetch('https://api.whatsapp.com/send', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${process.env.WHATSAPP_API_KEY}` },
    body: JSON.stringify({ to: phone, message }),
  });
  return response.ok;
}
```

### 4. Environment Variables

Add to your `.env.local`:

```env
# SMS Gateway
SMS_API_KEY=your_sms_api_key
SMS_SENDER_ID=your_sender_id

# WhatsApp Business API
WHATSAPP_API_KEY=your_whatsapp_api_key
WHATSAPP_PHONE_NUMBER=your_whatsapp_business_number
```

## Usage

### For Delivery Personnel (Mobile App)

1. **Start Delivery**:
   - Open delivery list
   - Tap "Start Delivery" on an order
   - System automatically sends "Out for Delivery" notification

2. **During Delivery**:
   - App tracks location automatically
   - When within 10 minutes, "Nearby" notification sent automatically
   - Real-time ETA displayed on screen

3. **Complete Delivery**:
   - Tap "Complete Delivery"
   - Capture customer signature
   - Take delivery photo
   - GPS location recorded automatically
   - "Delivered" notification sent to customer

### For Customers

Customers receive notifications like:

```
Order Dispatched:
"Your order #12345 has been dispatched and is on the way! 
Estimated delivery: 2:30 PM"

Out for Delivery:
"Your order #12345 is out for delivery! Our delivery partner 
is on the way. Estimated arrival: 2:30 PM"

Nearby:
"Your order #12345 will arrive in approximately 8 minutes. 
Please be available to receive it."

Delivered:
"Your order #12345 has been delivered successfully at 2:25 PM. 
Thank you for your business!"
```

## API Reference

### Send Delivery Notification

```typescript
POST /api/deliveries/[id]/notifications

Body:
{
  "status": "in_transit",
  "message": "Your order is on the way!",
  "estimated_delivery_time": "2024-01-15T14:30:00Z",
  "customer_phone": "+919876543210",
  "sms_enabled": true,
  "whatsapp_enabled": true,
  "current_lat": 12.9716,
  "current_lng": 77.5946
}

Response:
{
  "success": true,
  "notifications": [
    { "type": "sms", "sent": true, "timestamp": "..." },
    { "type": "whatsapp", "sent": true, "timestamp": "..." }
  ],
  "notification_id": "uuid"
}
```

### Get Notification History

```typescript
GET /api/deliveries/[id]/notifications

Response:
{
  "notifications": [
    {
      "id": "uuid",
      "order_id": "uuid",
      "status": "delivered",
      "message": "Your order has been delivered...",
      "sent_at": "2024-01-15T14:25:00Z",
      "notification_type": "both"
    }
  ]
}
```

## Mobile App Service Usage

### Calculate ETA

```typescript
import { deliveryNotificationService } from './services/deliveryNotificationService';

const estimatedTime = await deliveryNotificationService.calculateEstimatedDeliveryTime(
  { latitude: 12.9716, longitude: 77.5946 }, // Current location
  { latitude: 12.9352, longitude: 77.6245 }, // Destination
  30 // Average speed in km/h (optional, default: 30)
);

console.log('ETA:', estimatedTime);
```

### Send Notifications

```typescript
// Order Dispatched
await deliveryNotificationService.notifyOrderDispatched(
  orderId,
  customerPhone,
  estimatedDeliveryTime
);

// Out for Delivery
await deliveryNotificationService.notifyOutForDelivery(
  orderId,
  customerPhone,
  estimatedDeliveryTime,
  currentLocation
);

// Nearby (within 10 minutes)
await deliveryNotificationService.notifyNearby(
  orderId,
  customerPhone,
  minutesAway,
  currentLocation
);

// Delivered
await deliveryNotificationService.notifyDelivered(
  orderId,
  customerPhone,
  deliveryTime
);

// Delivery Failed
await deliveryNotificationService.notifyDeliveryFailed(
  orderId,
  customerPhone,
  reason
);
```

## Component Usage

### DeliveryTracker Component

```typescript
import DeliveryTracker from './components/DeliveryTracker';

<DeliveryTracker
  orderId={12345}
  currentStatus="in_transit"
  estimatedDeliveryTime={new Date('2024-01-15T14:30:00Z')}
  currentLocation={{ latitude: 12.9716, longitude: 77.5946 }}
  destinationLocation={{ latitude: 12.9352, longitude: 77.6245 }}
/>
```

## Troubleshooting

### Notifications Not Sending

1. Check SMS/WhatsApp API credentials in environment variables
2. Verify customer phone number format (+91XXXXXXXXXX)
3. Check API logs for error messages
4. Ensure sync queue is processing correctly

### ETA Not Updating

1. Verify location permissions are granted
2. Check GPS signal strength
3. Ensure location tracking is enabled in DeliveryRouteScreen
4. Verify database has customer location coordinates

### "Nearby" Notification Sent Multiple Times

The system prevents duplicate "nearby" notifications by checking the database. If you're seeing duplicates:

1. Check `shouldSendNearbyNotification` function
2. Verify database query is working correctly
3. Ensure sync is not creating duplicate records

## Performance Considerations

- Location updates: Every 10 seconds or 50 meters (configurable)
- Notification throttling: "Nearby" sent only once per delivery
- Database indexes: Optimized for fast notification queries
- Offline support: Notifications queued when offline, sent when online

## Security

- RLS policies ensure users only see their company's notifications
- Customer phone numbers encrypted in transit
- GPS coordinates stored with delivery proof
- Audit trail maintained for all notifications

## Future Enhancements

- [ ] Customer-facing tracking page (web)
- [ ] Push notifications in addition to SMS/WhatsApp
- [ ] Multi-language support for notifications
- [ ] Delivery time slot preferences
- [ ] Route optimization based on traffic data
- [ ] Customer feedback collection post-delivery

## Support

For issues or questions:
- Check logs in mobile app console
- Review API logs in backend
- Contact support with order ID and timestamp
