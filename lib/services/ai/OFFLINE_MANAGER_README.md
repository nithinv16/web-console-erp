# Offline Manager - Comprehensive Offline-First Functionality

## Overview

The Offline Manager provides a complete offline-first solution for the ERP system, enabling users to work seamlessly even with poor or no internet connectivity. It implements data compression, smart sync prioritization, conflict resolution, and automatic retry with exponential backoff.

## Requirements Coverage

This implementation addresses the following requirements:

- **Requirement 25.1**: All core operations (billing, inventory, payments) work completely offline
- **Requirement 25.2**: Data stored locally and synced automatically when online
- **Requirement 25.3**: Clear online/offline status indicators
- **Requirement 25.4**: Smart conflict resolution with user override
- **Requirement 25.5**: Priority syncing of critical data (invoices, payments)
- **Requirement 25.6**: Data compression for efficient syncing over slow connections
- **Requirement 25.7**: Manual sync trigger with progress indication

## Architecture

### Components

1. **OfflineManager** (`lib/services/ai/offline-manager.ts`)
   - Main orchestrator for offline functionality
   - Handles data compression and decompression
   - Manages sync prioritization
   - Implements conflict resolution

2. **OfflineStorage** (`lib/services/offline-storage.ts`)
   - IndexedDB wrapper for local data storage
   - Manages multiple object stores
   - Handles pending actions queue
   - Tracks sync metadata

3. **OfflineSync** (`lib/services/offline-sync.ts`)
   - Synchronization engine
   - Implements retry logic with exponential backoff
   - Handles conflict detection
   - Manages batch syncing

4. **UI Components**
   - `SyncStatusIndicator`: Shows sync status with detailed popup
   - `OnlineOfflineIndicator`: Clear online/offline status display
   - `ConflictResolutionDialog`: Manual conflict resolution UI

## Features

### 1. Data Compression

The system automatically compresses data before storage and syncing to optimize bandwidth usage:

```typescript
import { offlineManager } from '@/lib/services/ai/offline-manager';

// Configure compression
offlineManager.setCompressionOptions({
  enabled: true,
  threshold: 1024, // Compress data larger than 1KB
  level: 6, // Compression level (1-9)
});
```

**Compression Algorithm**: LZ-based compression with base64 encoding for safe storage. Falls back to CompressionStream API when available in modern browsers.

### 2. Smart Sync Prioritization

Data is synced based on priority levels:

- **Critical**: Invoices, Payments (synced immediately when online)
- **High**: Customers, Suppliers, Orders
- **Medium**: Products, Inventory
- **Low**: Reports, Analytics

```typescript
// Save data offline with automatic prioritization
await offlineManager.saveOffline('invoice', invoiceData, 'create');
// This will be synced with critical priority
```

### 3. Automatic Sync with Retry Logic

The system automatically syncs pending changes when online:

```typescript
// Enable auto-sync (default: every 5 minutes)
offlineManager.setAutoSync(true, 5 * 60 * 1000);

// Manual sync
const result = await offlineManager.syncToServer({
  retryAttempts: 3,
  retryDelay: 1000, // Initial delay
  exponentialBackoff: true, // 1s, 2s, 4s, 8s...
});
```

### 4. Conflict Resolution

When conflicts occur, the system uses smart resolution:

**Default Strategy**: Most recent changes win

```typescript
// Automatic conflict resolution
const resolutions = await offlineManager.resolveConflicts(conflicts);

// Manual resolution via UI
<ConflictResolutionDialog
  open={true}
  conflict={conflictData}
  onResolve={(resolution, data) => {
    // Handle resolution: 'local', 'server', or 'merge'
  }}
/>
```

**Resolution Strategies**:
- **Local Wins**: Keep your offline changes
- **Server Wins**: Discard local changes, use server data
- **Merge**: Combine both (local changes take priority for user fields)
- **Manual**: User chooses via UI dialog

### 5. Online/Offline Indicators

Clear visual indicators show connection status:

```typescript
// Banner style (full width at top/bottom)
<OnlineOfflineIndicator
  position="top"
  variant="banner"
  showNotifications={true}
  persistent={false}
/>

// Chip style (compact)
<OnlineOfflineIndicator
  variant="chip"
  showNotifications={true}
/>

// Detailed sync status with popup
<SyncStatusIndicator
  showDetails={true}
  autoSync={true}
  syncInterval={5 * 60 * 1000}
/>
```

## Usage Examples

### Basic Offline Operations

```typescript
import { offlineManager } from '@/lib/services/ai/offline-manager';

// Initialize (happens automatically on client side)
await offlineManager.initialize();

// Save invoice offline
const invoiceId = await offlineManager.saveOffline(
  'invoice',
  {
    id: 'inv-123',
    customer_id: 'cust-456',
    amount: 10000,
    items: [...],
  },
  'create'
);

// Save payment offline
await offlineManager.saveOffline(
  'payment',
  {
    id: 'pay-789',
    invoice_id: 'inv-123',
    amount: 10000,
    method: 'cash',
  },
  'create'
);

// Check pending sync items
const pending = await offlineManager.getPendingSyncItems();
console.log(`${pending.length} items pending sync`);

// Get offline statistics
const stats = await offlineManager.getOfflineStats();
console.log('Total size:', stats.totalSize);
console.log('Pending sync:', stats.pendingSync);
console.log('Compression ratio:', stats.compressionRatio);
```

### Using with React Hooks

```typescript
import { useOfflineData } from '@/hooks/useOfflineData';
import { STORES } from '@/lib/services/offline-storage';

function InvoiceComponent({ invoiceId }) {
  const {
    data: invoice,
    loading,
    error,
    isOnline,
    isCached,
    refresh,
    save,
    addPendingAction,
  } = useOfflineData(invoiceId, {
    storeName: STORES.ORDERS,
    fetchOnline: async (id) => {
      // Fetch from API
      const response = await fetch(`/api/invoices/${id}`);
      return response.json();
    },
    ttl: 24 * 60 * 60 * 1000, // 24 hours
    autoSync: true,
  });

  const handleUpdate = async (updatedData) => {
    // Save locally
    await save(updatedData, invoiceId);
    
    // Add to sync queue
    await addPendingAction('update', 'invoices', updatedData);
  };

  return (
    <div>
      {isCached && <Chip label="Cached" size="small" />}
      {!isOnline && <Chip label="Offline" color="warning" size="small" />}
      {/* Render invoice data */}
    </div>
  );
}
```

### Handling Conflicts

```typescript
import { offlineSync } from '@/lib/services/offline-sync';
import { ConflictResolutionDialog } from '@/components/ai';

function SyncManager() {
  const [conflicts, setConflicts] = useState([]);
  const [currentConflict, setCurrentConflict] = useState(null);

  useEffect(() => {
    // Subscribe to conflict notifications
    const unsubscribe = offlineSync.onConflict((conflict) => {
      setConflicts((prev) => [...prev, conflict]);
      setCurrentConflict(conflict);
    });

    return unsubscribe;
  }, []);

  const handleResolve = async (resolution, resolvedData) => {
    // Apply resolution
    // ... update data based on resolution strategy
    
    // Remove from conflicts list
    setConflicts((prev) => prev.filter((c) => c.id !== currentConflict.id));
    setCurrentConflict(null);
  };

  return (
    <ConflictResolutionDialog
      open={currentConflict !== null}
      conflict={currentConflict}
      onResolve={handleResolve}
      onClose={() => setCurrentConflict(null)}
    />
  );
}
```

## Data Flow

```
User Action (Create/Update/Delete)
         ↓
Save to IndexedDB (with compression if needed)
         ↓
Add to Pending Actions Queue
         ↓
Add to Sync Queue (with priority)
         ↓
[If Online & Critical Priority] → Immediate Sync
[If Online & Auto-Sync Enabled] → Scheduled Sync
[If Offline] → Wait for Online Event
         ↓
Sync Process:
  1. Prioritize items (Critical → High → Medium → Low)
  2. Decompress data if compressed
  3. Check for conflicts
  4. Resolve conflicts (auto or manual)
  5. Execute action with retry logic
  6. Update sync status
  7. Clean up completed items
```

## Performance Considerations

### Storage Limits

IndexedDB typically allows:
- **Desktop**: 50% of available disk space
- **Mobile**: 10-50 MB (varies by browser)

Monitor storage usage:

```typescript
const stats = await offlineManager.getOfflineStats();
console.log('Storage used:', (stats.totalSize / 1024 / 1024).toFixed(2), 'MB');
```

### Compression Benefits

- **Text data**: 60-70% size reduction
- **JSON data**: 50-60% size reduction
- **Already compressed data**: Minimal benefit

### Sync Performance

- **Batch size**: 10 items per batch (configurable)
- **Retry delays**: 1s, 2s, 4s, 8s (exponential backoff)
- **Max retries**: 3 attempts (configurable)

## Error Handling

```typescript
try {
  const result = await offlineManager.syncToServer();
  
  if (!result.success) {
    console.error('Sync failed:', result.errors);
    
    // Show user-friendly message
    if (result.conflicts > 0) {
      alert(`${result.conflicts} conflicts need resolution`);
    }
    
    if (result.failed > 0) {
      alert(`${result.failed} items failed to sync`);
    }
  }
} catch (error) {
  console.error('Sync error:', error);
  // Handle critical errors
}
```

## Testing

### Simulating Offline Mode

```typescript
// In browser console
window.dispatchEvent(new Event('offline'));

// Or use Chrome DevTools:
// 1. Open DevTools (F12)
// 2. Go to Network tab
// 3. Select "Offline" from throttling dropdown
```

### Testing Conflict Resolution

```typescript
// Create conflict scenario
// 1. Go offline
// 2. Modify data locally
// 3. Modify same data on server (via another device)
// 4. Go online
// 5. Trigger sync
// 6. Conflict dialog should appear
```

## Best Practices

1. **Always check online status** before showing sync-dependent features
2. **Show clear indicators** when user is offline
3. **Inform users** about pending sync items
4. **Handle conflicts gracefully** with clear UI
5. **Compress large data** to save bandwidth
6. **Prioritize critical data** for immediate sync
7. **Clean up old data** periodically to free storage
8. **Test offline scenarios** thoroughly

## Troubleshooting

### Sync Not Working

1. Check online status: `pwaService.isOnline()`
2. Check pending items: `offlineManager.getPendingSyncItems()`
3. Check sync stats: `offlineSync.getSyncStats()`
4. Check browser console for errors

### Storage Full

```typescript
// Clear old data
await offlineStorage.clearAll();

// Or clear specific stores
await offlineStorage.clear(STORES.PRODUCTS);
```

### Conflicts Not Resolving

1. Check conflict resolution strategy
2. Verify data timestamps
3. Use manual resolution dialog
4. Check server data consistency

## API Reference

### OfflineManager

```typescript
class OfflineManager {
  initialize(): Promise<void>
  saveOffline(type, data, operation): Promise<string>
  syncToServer(options?): Promise<SyncResult>
  resolveConflicts(conflicts): Promise<ConflictResolution[]>
  getPendingSyncItems(): Promise<SyncItem[]>
  compressDataForSync(items): Promise<Blob>
  prioritizeSyncItems(items): Promise<SyncQueueItem[]>
  getOfflineStats(): Promise<OfflineStats>
  setCompressionOptions(options): void
  setAutoSync(enabled, intervalMs?): void
  clearAllData(): Promise<void>
  cleanup(): void
}
```

### OfflineStorage

```typescript
class OfflineStorageService {
  initialize(): Promise<void>
  get<T>(storeName, id): Promise<CachedData<T> | null>
  getAll<T>(storeName): Promise<CachedData<T>[]>
  getByIndex<T>(storeName, indexName, value): Promise<CachedData<T>[]>
  put<T>(storeName, id, data, ttl?): Promise<void>
  putBulk<T>(storeName, items, ttl?): Promise<void>
  delete(storeName, id): Promise<void>
  clear(storeName): Promise<void>
  clearAll(): Promise<void>
  getSize(): Promise<number>
  addPendingAction(action): Promise<string>
  getPendingActions(): Promise<PendingAction[]>
  getSyncQueue(): Promise<SyncQueueItem[]>
  updateSyncQueueStatus(id, status, error?): Promise<void>
  removeCompletedActions(): Promise<void>
  updateSyncMetadata(entity, status, error?): Promise<void>
  getSyncMetadata(entity): Promise<SyncMetadata | null>
  close(): void
}
```

### OfflineSync

```typescript
class OfflineSyncService {
  sync(options?): Promise<SyncResult>
  syncEntity(entity, companyId?): Promise<void>
  isSyncInProgress(): boolean
  onSyncStatusChange(callback): () => void
  onConflict(callback): () => void
  getSyncStats(): Promise<SyncStats>
}
```

## Future Enhancements

1. **Differential sync**: Only sync changed fields
2. **Conflict prediction**: Warn before conflicts occur
3. **Sync scheduling**: User-defined sync times
4. **Bandwidth optimization**: Adaptive compression based on connection speed
5. **Offline analytics**: Track offline usage patterns
6. **Multi-device sync**: Coordinate across multiple devices

## Support

For issues or questions:
1. Check browser console for errors
2. Review this documentation
3. Check IndexedDB in DevTools (Application → Storage → IndexedDB)
4. Contact development team

## License

Internal use only - DukaaOn ERP System
