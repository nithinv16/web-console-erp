# Offline Sync Mechanism - Complete Guide

## Overview

The Enhanced Offline Sync Mechanism provides robust synchronization between the mobile app and server with advanced features including:

- **Automatic Background Sync**: Syncs data automatically when online
- **Manual Sync Trigger**: Users can manually trigger sync anytime
- **Conflict Resolution**: Intelligent handling of data conflicts
- **Real-time Status Updates**: Live sync progress and status
- **Retry Logic**: Automatic retry with exponential backoff
- **Batch Processing**: Efficient batch sync for better performance

## Architecture

### Components

```
┌─────────────────────────────────────────────────────────┐
│                  Mobile App UI                           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │ Sync Status  │  │ Sync Settings│  │  Conflict    │  │
│  │  Indicator   │  │    Screen    │  │  Resolution  │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
└─────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────┐
│              Offline Sync Manager                        │
│  ┌──────────────────────────────────────────────────┐   │
│  │ • Auto Sync Scheduler                            │   │
│  │ • Manual Sync Trigger                            │   │
│  │ • Conflict Detection & Resolution                │   │
│  │ • Status Broadcasting                            │   │
│  │ • Network Monitoring                             │   │
│  └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────┐
│                  Sync Service                            │
│  ┌──────────────────────────────────────────────────┐   │
│  │ • Sync Queue Management                          │   │
│  │ • Batch Processing                               │   │
│  │ • Retry Logic                                    │   │
│  │ • Master Data Download                           │   │
│  └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────┐
│                  Local Database                          │
│  ┌──────────────────────────────────────────────────┐   │
│  │ • Orders, Visits, Photos                         │   │
│  │ • Sync Queue                                     │   │
│  │ • Sync Conflicts                                 │   │
│  │ • Master Data Cache                              │   │
│  └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
```

## Features

### 1. Automatic Background Sync

**How it works:**
- Monitors network connectivity
- Automatically syncs when device comes online
- Configurable sync interval (1, 5, 15, 30, 60 minutes)
- Runs in background without blocking UI

**Configuration:**
```typescript
await offlineSyncManager.updateConfig({
  autoSync: true,
  syncInterval: 5 // minutes
});

await offlineSyncManager.startAutoSync();
```

### 2. Manual Sync Trigger

**How it works:**
- Users can manually trigger sync anytime
- Shows real-time progress
- Provides detailed status messages
- Handles errors gracefully

**Usage:**
```typescript
try {
  await offlineSyncManager.manualSync();
  console.log('Sync completed successfully');
} catch (error) {
  console.error('Sync failed:', error.message);
}
```

### 3. Conflict Resolution

**Conflict Types:**
- **Update Conflicts**: Local and server versions differ
- **Delete Conflicts**: Item deleted on one side but modified on other

**Resolution Strategies:**

#### Server Wins (Default)
- Always uses server data
- Local changes are discarded
- Best for: Multi-user environments

```typescript
await offlineSyncManager.updateConfig({
  conflictResolution: 'server_wins'
});
```

#### Client Wins
- Always uses local data
- Server data is overwritten
- Best for: Single-user scenarios

```typescript
await offlineSyncManager.updateConfig({
  conflictResolution: 'client_wins'
});
```

#### Manual Resolution
- User reviews and resolves conflicts
- Can choose local, server, or merge
- Best for: Critical data

```typescript
await offlineSyncManager.updateConfig({
  conflictResolution: 'manual'
});

// Resolve conflict manually
await offlineSyncManager.resolveConflictManually(
  conflictId,
  'use_local' // or 'use_server' or 'merge'
);
```

### 4. Real-time Status Updates

**Status Types:**
- `idle`: No sync in progress
- `syncing`: Sync in progress
- `success`: Sync completed successfully
- `error`: Sync failed

**Subscribe to updates:**
```typescript
const unsubscribe = offlineSyncManager.onStatusUpdate(update => {
  console.log('Status:', update.status);
  console.log('Progress:', update.progress);
  console.log('Message:', update.message);
});

// Unsubscribe when done
unsubscribe();
```

### 5. Sync Statistics

**Available Stats:**
- Last sync time
- Pending items count
- Failed items count
- Conflict items count
- Total synced items

**Get stats:**
```typescript
const stats = await offlineSyncManager.getSyncStats();
console.log('Last sync:', stats.lastSync);
console.log('Pending:', stats.pendingItems);
console.log('Failed:', stats.failedItems);
console.log('Conflicts:', stats.conflictItems);
console.log('Total synced:', stats.totalSynced);
```

## UI Components

### SyncStatusIndicator

Shows current sync status with visual feedback.

**Usage:**
```tsx
import { SyncStatusIndicator } from '../components/SyncStatusIndicator';

<SyncStatusIndicator
  onPress={() => navigation.navigate('SyncSettings')}
  showDetails={true}
/>
```

**Features:**
- Color-coded status (blue=syncing, green=success, red=error)
- Progress bar during sync
- Pending/failed/conflict counts
- Tap to open settings

### SyncSettingsScreen

Complete sync configuration interface.

**Features:**
- Manual sync trigger
- Auto-sync toggle
- Sync interval selection
- Conflict resolution strategy
- Sync statistics
- Clear sync data

**Navigation:**
```tsx
navigation.navigate('SyncSettings');
```

### ConflictResolutionScreen

Manual conflict resolution interface.

**Features:**
- List of pending conflicts
- Side-by-side comparison
- Use local/server options
- Conflict details view

**Navigation:**
```tsx
navigation.navigate('ConflictResolution');
```

## Database Schema

### sync_conflicts Table

```sql
CREATE TABLE sync_conflicts (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  local_data TEXT NOT NULL,      -- JSON
  server_data TEXT NOT NULL,     -- JSON
  conflict_type TEXT NOT NULL,   -- 'update' or 'delete'
  resolved INTEGER DEFAULT 0,
  resolved_at TEXT,
  created_at TEXT NOT NULL
);
```

## API Integration

### Required Backend Endpoints

The sync mechanism requires the following API endpoints:

#### Master Data Download
```
GET /api/mobile/products
GET /api/mobile/customers
GET /api/mobile/price-lists
GET /api/mobile/schemes
```

#### Entity Sync
```
POST   /api/mobile/orders
PUT    /api/mobile/orders/:id
DELETE /api/mobile/orders/:id
GET    /api/mobile/orders/:id

POST   /api/mobile/visits
PUT    /api/mobile/visits/:id

POST   /api/mobile/photos (multipart/form-data)
```

## Best Practices

### 1. Sync Frequency

**Recommendations:**
- **High Activity**: 1-5 minutes
- **Normal Activity**: 5-15 minutes
- **Low Activity**: 15-30 minutes
- **Battery Saving**: 30-60 minutes

### 2. Conflict Resolution

**Choose strategy based on:**
- **Server Wins**: Multi-user, collaborative data
- **Client Wins**: Single-user, field data collection
- **Manual**: Critical business data, financial records

### 3. Error Handling

**Always handle sync errors:**
```typescript
try {
  await offlineSyncManager.manualSync();
} catch (error) {
  if (error.message.includes('offline')) {
    // Show offline message
  } else if (error.message.includes('authentication')) {
    // Redirect to login
  } else {
    // Show generic error
  }
}
```

### 4. User Experience

**Best practices:**
- Show sync status prominently
- Allow manual sync trigger
- Provide clear error messages
- Don't block UI during sync
- Show progress for long syncs

## Troubleshooting

### Sync Not Working

**Check:**
1. Network connectivity
2. Authentication token validity
3. API endpoint availability
4. Sync queue not empty

**Debug:**
```typescript
const status = await offlineSyncManager.getCurrentStatus();
const stats = await offlineSyncManager.getSyncStats();
console.log('Status:', status);
console.log('Stats:', stats);
```

### Conflicts Not Resolving

**Check:**
1. Conflict resolution strategy
2. Manual conflicts pending
3. Server response format

**Debug:**
```typescript
const conflicts = await offlineSyncManager.getPendingConflicts();
console.log('Pending conflicts:', conflicts);
```

### Performance Issues

**Optimize:**
1. Reduce sync interval
2. Decrease batch size
3. Limit master data size
4. Add database indexes

**Configuration:**
```typescript
await offlineSyncManager.updateConfig({
  batchSize: 10,  // Reduce from 20
  syncInterval: 15 // Increase from 5
});
```

## Testing

### Manual Testing

1. **Offline Mode:**
   - Turn off network
   - Create orders
   - Turn on network
   - Verify sync

2. **Conflict Creation:**
   - Modify order locally
   - Modify same order on server
   - Trigger sync
   - Verify conflict detection

3. **Auto Sync:**
   - Enable auto sync
   - Wait for interval
   - Verify automatic sync

### Automated Testing

```typescript
// Test sync service
import { offlineSyncManager } from './services/offlineSyncManager';

describe('Offline Sync', () => {
  it('should sync pending items', async () => {
    await offlineSyncManager.manualSync();
    const stats = await offlineSyncManager.getSyncStats();
    expect(stats.pendingItems).toBe(0);
  });

  it('should detect conflicts', async () => {
    // Create conflict scenario
    const conflicts = await offlineSyncManager.getPendingConflicts();
    expect(conflicts.length).toBeGreaterThan(0);
  });
});
```

## Performance Metrics

### Target Metrics

- **Sync Time**: < 5 seconds for 100 items
- **Conflict Detection**: < 1 second
- **UI Responsiveness**: No blocking
- **Battery Impact**: < 5% per hour with auto-sync

### Monitoring

```typescript
const startTime = Date.now();
await offlineSyncManager.manualSync();
const duration = Date.now() - startTime;
console.log(`Sync completed in ${duration}ms`);
```

## Security Considerations

### Data Protection

1. **Encryption**: All sensitive data encrypted at rest
2. **Authentication**: JWT tokens for API calls
3. **Validation**: Server-side validation of all synced data
4. **Audit Trail**: All sync operations logged

### Best Practices

- Never store passwords locally
- Encrypt sensitive fields
- Validate data before sync
- Use HTTPS for all API calls
- Implement rate limiting

## Future Enhancements

### Planned Features

1. **Delta Sync**: Only sync changed fields
2. **Compression**: Compress large payloads
3. **Priority Queue**: Prioritize critical data
4. **Selective Sync**: Choose what to sync
5. **Sync Analytics**: Detailed sync metrics

## Support

For issues or questions:
- Check troubleshooting section
- Review console logs
- Contact development team

## License

Proprietary - All rights reserved
