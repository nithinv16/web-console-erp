# Offline Sync - Quick Start Guide

## Installation

### 1. Install Dependencies

```bash
cd mobile-app
npm install @react-native-community/netinfo
```

### 2. Update Database Schema

The `sync_conflicts` table is automatically created when the app initializes. No manual migration needed.

## Basic Usage

### Start Auto-Sync

```typescript
import { offlineSyncManager } from './src/services/offlineSyncManager';

// In your app initialization (App.tsx or similar)
useEffect(() => {
  offlineSyncManager.startAutoSync();
  
  return () => {
    offlineSyncManager.stopAutoSync();
  };
}, []);
```

### Add Sync Status Indicator

```tsx
import { SyncStatusIndicator } from './src/components/SyncStatusIndicator';

function MyScreen() {
  return (
    <View>
      <SyncStatusIndicator
        onPress={() => navigation.navigate('SyncSettings')}
        showDetails={true}
      />
      {/* Rest of your screen */}
    </View>
  );
}
```

### Manual Sync Button

```tsx
import { Button } from 'react-native-paper';
import { offlineSyncManager } from './src/services/offlineSyncManager';

function MyScreen() {
  const [syncing, setSyncing] = useState(false);

  const handleSync = async () => {
    try {
      setSyncing(true);
      await offlineSyncManager.manualSync();
      Alert.alert('Success', 'Sync completed');
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Button
      mode="contained"
      onPress={handleSync}
      loading={syncing}
    >
      Sync Now
    </Button>
  );
}
```

## Configuration

### Change Sync Interval

```typescript
// Sync every 15 minutes
await offlineSyncManager.updateConfig({
  syncInterval: 15
});
```

### Change Conflict Resolution

```typescript
// Use server data for conflicts
await offlineSyncManager.updateConfig({
  conflictResolution: 'server_wins'
});

// Use local data for conflicts
await offlineSyncManager.updateConfig({
  conflictResolution: 'client_wins'
});

// Manual resolution
await offlineSyncManager.updateConfig({
  conflictResolution: 'manual'
});
```

### Disable Auto-Sync

```typescript
await offlineSyncManager.updateConfig({
  autoSync: false
});
offlineSyncManager.stopAutoSync();
```

## Navigation Setup

### Add Screens to Navigator

```tsx
import { SyncSettingsScreen } from './src/screens/SyncSettingsScreen';
import { ConflictResolutionScreen } from './src/screens/ConflictResolutionScreen';

// In your navigator
<Stack.Screen
  name="SyncSettings"
  component={SyncSettingsScreen}
  options={{ title: 'Sync Settings' }}
/>
<Stack.Screen
  name="ConflictResolution"
  component={ConflictResolutionScreen}
  options={{ title: 'Resolve Conflicts' }}
/>
```

## Monitoring

### Subscribe to Status Updates

```typescript
useEffect(() => {
  const unsubscribe = offlineSyncManager.onStatusUpdate(update => {
    console.log('Status:', update.status);
    console.log('Progress:', update.progress);
    console.log('Message:', update.message);
    
    // Update your UI
    setStatus(update.status);
    setProgress(update.progress);
  });

  return unsubscribe;
}, []);
```

### Get Sync Statistics

```typescript
const stats = await offlineSyncManager.getSyncStats();

console.log('Last sync:', stats.lastSync);
console.log('Pending:', stats.pendingItems);
console.log('Failed:', stats.failedItems);
console.log('Conflicts:', stats.conflictItems);
console.log('Total synced:', stats.totalSynced);
```

## Common Patterns

### Sync After Creating Order

```typescript
async function createOrder(orderData) {
  // Save to local database
  const orderId = await database.execute(
    'INSERT INTO orders (...) VALUES (...)',
    [...]
  );

  // Add to sync queue
  await syncService.addToSyncQueue(
    'order',
    orderId,
    'create',
    orderData
  );

  // Trigger immediate sync if online
  if (await offlineSyncManager.isOnline()) {
    await offlineSyncManager.manualSync();
  }
}
```

### Show Sync Status in Header

```tsx
function AppHeader() {
  const [status, setStatus] = useState('idle');

  useEffect(() => {
    return offlineSyncManager.onStatusUpdate(update => {
      setStatus(update.status);
    });
  }, []);

  return (
    <View style={styles.header}>
      <Text>My App</Text>
      <SyncStatusIndicator />
    </View>
  );
}
```

### Handle Offline State

```tsx
function MyScreen() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsOnline(state.isConnected ?? false);
    });

    return unsubscribe;
  }, []);

  if (!isOnline) {
    return (
      <View style={styles.offlineBanner}>
        <Text>You are offline. Changes will sync when online.</Text>
      </View>
    );
  }

  return <YourNormalUI />;
}
```

## Troubleshooting

### Sync Not Working

```typescript
// Check current status
const { status, progress } = offlineSyncManager.getCurrentStatus();
console.log('Current status:', status, progress);

// Check stats
const stats = await offlineSyncManager.getSyncStats();
console.log('Pending items:', stats.pendingItems);
console.log('Failed items:', stats.failedItems);

// Check network
const online = await offlineSyncManager.isOnline();
console.log('Is online:', online);
```

### Clear Sync Data (Testing)

```typescript
// WARNING: This clears all pending syncs and conflicts
await offlineSyncManager.clearSyncData();
```

### Force Sync Specific Item

```typescript
// Force sync a specific order
await offlineSyncManager.forceSyncEntity('order', orderId);
```

## Best Practices

1. **Always show sync status** - Users should know if data is synced
2. **Handle offline gracefully** - Show clear offline indicators
3. **Don't block UI** - Sync runs in background
4. **Provide manual sync** - Let users trigger sync anytime
5. **Monitor conflicts** - Alert users to pending conflicts
6. **Test offline scenarios** - Always test with network off

## Example App.tsx

```tsx
import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { offlineSyncManager } from './src/services/offlineSyncManager';

export default function App() {
  useEffect(() => {
    // Initialize sync
    const initSync = async () => {
      await offlineSyncManager.startAutoSync();
    };

    initSync();

    // Cleanup
    return () => {
      offlineSyncManager.stopAutoSync();
    };
  }, []);

  return (
    <NavigationContainer>
      {/* Your navigation */}
    </NavigationContainer>
  );
}
```

## Next Steps

- Read the [Complete Guide](./OFFLINE_SYNC_GUIDE.md) for detailed information
- Check [Setup Guide](./SETUP_GUIDE.md) for development environment setup
- Review [README](./README.md) for project overview

## Support

For issues or questions, check the troubleshooting section in the [Complete Guide](./OFFLINE_SYNC_GUIDE.md).
