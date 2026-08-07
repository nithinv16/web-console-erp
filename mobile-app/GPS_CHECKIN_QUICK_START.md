# GPS Check-In/Check-Out - Quick Start Guide

## Overview

The GPS check-in/check-out feature enables field sales representatives to track their customer visits with precise location data. This ensures accountability, helps verify visit authenticity, and provides valuable insights into field operations.

## Features

### 1. Location Tracking
- **Real-time GPS coordinates**: Captures precise latitude and longitude
- **Location accuracy**: Displays accuracy radius (±meters)
- **Refresh location**: Manual refresh button to update current position
- **Permission handling**: Requests and manages location permissions

### 2. Customer Location Verification
- **Distance calculation**: Shows distance from customer's registered location
- **Proximity alerts**: Warns if more than 500m away from customer
- **Override capability**: Allows check-in even when far (with confirmation)
- **Visual indicators**: Color-coded distance chips (green <500m, orange >500m)

### 3. Visit Logging
- **Check-in tracking**: Records exact time and GPS coordinates
- **Check-out tracking**: Captures exit time and location
- **Visit duration**: Automatically calculates time spent at customer location
- **Visit notes**: Add observations, follow-up actions, or meeting notes
- **Visit history**: View all past visits with search and filter

### 4. Offline Support
- **Local storage**: All visits stored in SQLite database
- **Sync queue**: Automatic queuing for server sync when online
- **Sync status**: Visual indicators (synced, pending, failed)
- **Retry logic**: Automatic retry for failed syncs

## User Flow

### Starting a Visit

1. **Navigate to Visit History**
   - Tap "New Visit" FAB button
   - Or navigate from customer list

2. **Select Customer**
   - Choose customer from list
   - Search by name, phone, or email
   - View customer details and location

3. **Check In**
   - App requests location permission (first time)
   - Current GPS coordinates displayed
   - Distance from customer shown (if customer has location)
   - Tap "Check In" button
   - Confirmation if >500m away
   - Visit created and stored locally

4. **During Visit**
   - Visit marked as "Active"
   - Can add notes about the visit
   - Can create orders for the customer
   - Can capture photos

5. **Check Out**
   - Return to check-in screen
   - Tap "Check Out" button
   - Exit time and location recorded
   - Visit marked as "Completed"

### Viewing Visit History

1. **Visit List**
   - Shows all visits (most recent first)
   - Filter by status (All, Active, Completed)
   - Search by customer name or visit ID
   - Pull to refresh and sync

2. **Visit Details**
   - Customer information
   - Check-in time and location
   - Check-out time and location (if completed)
   - Visit duration
   - Visit notes
   - Sync status
   - Open locations in maps app

## Screens

### 1. VisitCheckInScreen
**Purpose**: Check in/out at customer location

**Features**:
- Customer information card
- Current GPS location display
- Distance from customer
- Check-in/check-out buttons
- Location refresh
- Proximity warnings

**Navigation**:
- From: Customer Select, Visit History
- To: Product Catalog, Order List

### 2. VisitHistoryScreen
**Purpose**: View all past visits

**Features**:
- Visit list with customer names
- Search and filter
- Status indicators (Active/Completed)
- Sync status icons
- Pull to refresh
- FAB for new visit

**Navigation**:
- From: Main navigation
- To: Visit Detail, Customer Select

### 3. VisitDetailScreen
**Purpose**: View detailed visit information

**Features**:
- Complete visit information
- Check-in/check-out details
- Visit duration calculation
- Location coordinates
- Open in maps integration
- Visit notes editor
- Sync status

**Navigation**:
- From: Visit History
- To: Maps app (external)

## Database Schema

### visits Table

```sql
CREATE TABLE visits (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  check_in_time TEXT NOT NULL,
  check_in_latitude REAL NOT NULL,
  check_in_longitude REAL NOT NULL,
  check_out_time TEXT,
  check_out_latitude REAL,
  check_out_longitude REAL,
  status TEXT CHECK(status IN ('checked_in', 'checked_out')),
  notes TEXT,
  sync_status TEXT DEFAULT 'draft',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id)
);

CREATE INDEX idx_visits_customer ON visits(customer_id);
CREATE INDEX idx_visits_status ON visits(status);
CREATE INDEX idx_visits_check_in_time ON visits(check_in_time);
```

## API Integration

### Sync Endpoints

**Upload Visit (POST /api/mobile/visits)**
```json
{
  "customer_id": "cust_123",
  "check_in_time": "2024-01-15T10:30:00Z",
  "check_in_latitude": 19.0760,
  "check_in_longitude": 72.8777,
  "check_out_time": "2024-01-15T11:45:00Z",
  "check_out_latitude": 19.0762,
  "check_out_longitude": 72.8779,
  "status": "checked_out",
  "notes": "Discussed new product requirements"
}
```

**Response**
```json
{
  "success": true,
  "visit_id": "visit_server_123",
  "synced_at": "2024-01-15T11:46:00Z"
}
```

## Location Permissions

### Android (app.json)
```json
{
  "android": {
    "permissions": [
      "ACCESS_FINE_LOCATION",
      "ACCESS_COARSE_LOCATION"
    ]
  }
}
```

### iOS (app.json)
```json
{
  "ios": {
    "infoPlist": {
      "NSLocationWhenInUseUsageDescription": "This app needs access to your location to track customer visits.",
      "NSLocationAlwaysUsageDescription": "This app needs access to your location to track customer visits even when the app is in the background."
    }
  }
}
```

## Distance Calculation

Uses Haversine formula for accurate distance calculation:

```typescript
const calculateDistance = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number => {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // Distance in meters
};
```

## Best Practices

### For Field Representatives

1. **Enable Location Services**: Always keep GPS enabled for accurate tracking
2. **Check Distance**: Verify you're at the correct customer location
3. **Add Notes**: Document important visit details immediately
4. **Check Out**: Always check out when leaving to track visit duration
5. **Sync Regularly**: Pull to refresh to sync visits with server

### For Managers

1. **Monitor Active Visits**: Track which reps are currently with customers
2. **Review Visit Duration**: Analyze time spent per customer
3. **Verify Locations**: Check GPS coordinates for visit authenticity
4. **Read Visit Notes**: Review rep observations and follow-ups

## Troubleshooting

### Location Permission Denied
**Problem**: App can't access GPS
**Solution**: 
- Go to device Settings > Apps > ERP Mobile > Permissions
- Enable Location permission
- Restart the app

### Inaccurate Location
**Problem**: GPS shows wrong location
**Solution**:
- Ensure you're outdoors or near windows
- Wait for GPS to acquire satellites (may take 30-60 seconds)
- Tap refresh button to update location
- Check location accuracy indicator

### Can't Check In
**Problem**: Check-in button disabled
**Solution**:
- Ensure location permission is granted
- Wait for GPS to acquire location
- Check if already checked in at another customer
- Verify internet connection for customer data

### Visit Not Syncing
**Problem**: Visit shows "Pending Sync"
**Solution**:
- Check internet connection
- Pull to refresh on visit history
- Wait for automatic sync (runs every 5 minutes)
- Check sync status in visit details

## Performance Considerations

### Battery Optimization
- Location tracking only active during check-in/check-out
- No background location tracking
- GPS turned off when not needed
- Efficient database queries with indexes

### Data Usage
- Minimal data transfer (only coordinates and timestamps)
- Batch sync to reduce API calls
- Offline-first architecture reduces network dependency

## Security & Privacy

### Data Protection
- GPS coordinates encrypted in transit (HTTPS)
- Local database secured
- No location tracking when not on visit
- User consent required for location access

### Compliance
- GDPR compliant (location data with consent)
- Data retention policies enforced
- User can view/delete their location history
- Audit trail for all location access

## Future Enhancements

### Planned Features
- [ ] Geofencing alerts (notify when entering/leaving customer area)
- [ ] Route optimization (suggest optimal visit sequence)
- [ ] Background location tracking (optional, for delivery tracking)
- [ ] Visit scheduling (plan visits in advance)
- [ ] Heatmap visualization (show visit density on map)
- [ ] Automatic check-out (after X hours of inactivity)
- [ ] Visit templates (pre-fill notes for common visit types)
- [ ] Photo attachment to visits
- [ ] Voice notes for visits
- [ ] Integration with calendar apps

## Testing Checklist

### Manual Testing
- [ ] Request location permission on first use
- [ ] Display current GPS coordinates
- [ ] Calculate distance from customer location
- [ ] Check in at customer location
- [ ] Add notes to active visit
- [ ] Check out from customer location
- [ ] View visit in history
- [ ] Search visits by customer name
- [ ] Filter visits by status
- [ ] Open location in maps app
- [ ] Sync visits with server
- [ ] Handle offline scenario
- [ ] Handle location permission denial
- [ ] Handle GPS unavailable scenario

### Edge Cases
- [ ] Check in >500m from customer
- [ ] Check in without customer location
- [ ] Multiple check-ins without check-out
- [ ] Check out without check-in
- [ ] Location permission revoked during visit
- [ ] App killed during active visit
- [ ] Network loss during sync
- [ ] Concurrent visits (should prevent)

## Support

For issues or questions:
- Check troubleshooting section above
- Contact IT support team
- Submit bug report through app

## Version History

### v1.0.0 (Current)
- Initial GPS check-in/check-out implementation
- Visit history and details
- Location verification
- Offline support
- Sync with server

---

**Last Updated**: January 2024
**Maintained By**: Development Team
