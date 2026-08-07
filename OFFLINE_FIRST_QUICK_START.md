# Offline-First Functionality - Quick Start Guide

## Overview

The ERP system now supports complete offline-first functionality, allowing users to work seamlessly even without internet connectivity. All core operations (billing, inventory, payments) work offline and sync automatically when online.

## Key Features

✅ **Complete Offline Support** - All core operations work without internet
✅ **Automatic Sync** - Data syncs automatically when connection is restored
✅ **Data Compression** - Efficient syncing over slow 2G/3G connections
✅ **Smart Prioritization** - Critical data (invoices, payments) synced first
✅ **Conflict Resolution** - Smart handling of data conflicts with user override
✅ **Clear Indicators** - Always know your online/offline status
✅ **Manual Sync** - Trigger sync anytime with progress indication

## Quick Start

### 1. Add Online/Offline Indicator

Add to your layout or navigation bar:

```tsx
import { OnlineOfflineIndicator } from '@/components/ai';

export default function Layout({ children }) {
  return (
    <div>
      {/* Banner style - shows at top when offline */}
      <OnlineOfflineIndicator
        position="top"
        variant="banner"
        showNotifications={true}
      />
      
      {/* Your content */}
      {children}
    </div>
  );
}
```

### 2. Add Sync Status Indicator

Add to your navigation bar or header:

```tsx
import SyncStatusIndicator from '@/components/common/SyncStatusIndicator';

export default function Header() {
  return (
    <header>
      <h1>My App</h1>
      
      {/* Shows sync status with detailed popup */}
      <SyncStatusIndicator
        showDetails={true}
        autoSync={true}
        syncInterval={5 * 60 * 1000} // 5 minutes
      />
    </header>
  );
}
```

### 3. Use Offline Data in Components

```tsx
import { useOfflineData } from '@/hooks/useOfflineData';
import { STORES } from '@/lib/services/offline-storage';

function InvoiceView({ invoiceId }) {
  const {
    data: invoice,
    loading,
    isOnline,
    isCached,
    save,
    addPendingAction,
  } = useOfflineData(invoiceId, {
    storeName: STORES.ORDERS,
    fetchOnline: async (id) => {
      const res = await fetch(`/api/invoices/${id}`);
      return res.json();
    },
    autoSync: true,
  });

  const handleUpdate = async (updatedData) => {
    // Save locally
    await save(updatedData, invoiceId);
    
    // Queue for sync
    await addPendingAction('update', 'invoices', updatedData);
  };

  return (
    <div>
      {!isOnline && (
        <Alert severity="warning">
          You are offline. Changes will sync when online.
        </Alert>
      )}
      
      {isCached && (
        <Chip label="Viewing cached data" size="small" />
      )}
      
      {/* Your invoice UI */}
    </div>
  );
}
```

### 4. Save Data Offline

```tsx
import { offlineManager } from '@/lib/services/ai/offline-manager';

async function createInvoice(invoiceData) {
  try {
    // Save offline (works whether online or offline)
    const invoiceId = await offlineManager.saveOffline(
      'invoice',
      invoiceData,
      'create'
    );
    
    // If online and critical priority, syncs immediately
    // If offline, queues for sync when online
    
    return invoiceId;
  } catch (error) {
    console.error('Failed to save invoice:', error);
    throw error;
  }
}
```

## Common Scenarios

### Scenario 1: Creating Invoice Offline

```tsx
function CreateInvoice() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const handleSubmit = async (formData) => {
    // Works offline!
    const invoiceId = await offlineManager.saveOffline(
      'invoice',
      formData,
      'create'
    );
    
    if (!isOnline) {
      toast.success('Invoice saved offline. Will sync when online.');
    } else {
      toast.success('Invoice created and synced!');
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {!isOnline && (
        <Alert severity="info">
          Working offline. Invoice will sync automatically when online.
        </Alert>
      )}
      {/* Form fields */}
    </form>
  );
}
```

### Scenario 2: Viewing Cached Data

```tsx
function ProductList() {
  const {
    data: products,
    loading,
    isCached,
    refresh,
  } = useOfflineList({
    storeName: STORES.PRODUCTS,
    fetchOnline: async () => {
      const res = await fetch('/api/products');
      return res.json();
    },
    autoSync: true,
  });

  return (
    <div>
      {isCached && (
        <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
          <Chip label="Viewing cached data" size="small" />
          <Button size="small" onClick={refresh}>
            Refresh
          </Button>
        </Box>
      )}
      
      {products.map(product => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
```

### Scenario 3: Manual Sync

```tsx
function SyncButton() {
  const [syncing, setSyncing] = useState(false);

  const handleSync = async () => {
    setSyncing(true);
    
    try {
      const result = await offlineManager.syncToServer();
      
      if (result.success) {
        toast.success(`Synced ${result.synced} items`);
      } else {
        toast.error(`Sync failed: ${result.failed} items`);
      }
    } catch (error) {
      toast.error('Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Button
      onClick={handleSync}
      disabled={syncing || !navigator.onLine}
      startIcon={syncing ? <CircularProgress size={20} /> : <SyncIcon />}
    >
      {syncing ? 'Syncing...' : 'Sync Now'}
    </Button>
  );
}
```

### Scenario 4: Handling Conflicts

```tsx
function ConflictManager() {
  const [conflicts, setConflicts] = useState([]);
  const [currentConflict, setCurrentConflict] = useState(null);

  useEffect(() => {
    // Listen for conflicts
    const unsubscribe = offlineSync.onConflict((conflict) => {
      setConflicts(prev => [...prev, conflict]);
      setCurrentConflict(conflict);
    });

    return unsubscribe;
  }, []);

  const handleResolve = (resolution, resolvedData) => {
    // Apply resolution
    console.log('Resolved with:', resolution, resolvedData);
    
    // Remove from list
    setConflicts(prev => prev.filter(c => c.id !== currentConflict.id));
    setCurrentConflict(null);
  };

  return (
    <>
      {conflicts.length > 0 && (
        <Alert severity="warning">
          {conflicts.length} conflict(s) need resolution
        </Alert>
      )}
      
      <ConflictResolutionDialog
        open={currentConflict !== null}
        conflict={currentConflict}
        onResolve={handleResolve}
        onClose={() => setCurrentConflict(null)}
      />
    </>
  );
}
```

## Configuration

### Compression Settings

```tsx
import { offlineManager } from '@/lib/services/ai/offline-manager';

// Configure compression
offlineManager.setCompressionOptions({
  enabled: true,
  threshold: 1024, // Compress data > 1KB
  level: 6, // Compression level (1-9)
});
```

### Auto-Sync Settings

```tsx
// Enable auto-sync every 5 minutes
offlineManager.setAutoSync(true, 5 * 60 * 1000);

// Disable auto-sync
offlineManager.setAutoSync(false);
```

### Sync Options

```tsx
const result = await offlineManager.syncToServer({
  retryAttempts: 3,
  retryDelay: 1000, // Initial delay in ms
  exponentialBackoff: true, // 1s, 2s, 4s, 8s...
  conflictResolution: 'server-wins', // or 'client-wins', 'merge', 'manual'
  batchSize: 10, // Items per batch
});
```

## Monitoring

### Check Offline Stats

```tsx
const stats = await offlineManager.getOfflineStats();

console.log('Total storage:', stats.totalSize);
console.log('Items stored:', stats.itemCount);
console.log('Pending sync:', stats.pendingSync);
console.log('Last sync:', stats.lastSync);
console.log('Compression ratio:', stats.compressionRatio);
```

### Check Sync Status

```tsx
const syncStats = await offlineSync.getSyncStats();

console.log('Pending:', syncStats.pending);
console.log('Syncing:', syncStats.syncing);
console.log('Failed:', syncStats.failed);
console.log('Completed:', syncStats.completed);
```

## Best Practices

### 1. Always Show Online/Offline Status

```tsx
// Add to your main layout
<OnlineOfflineIndicator position="top" variant="banner" />
```

### 2. Inform Users About Offline Mode

```tsx
{!isOnline && (
  <Alert severity="info">
    You are offline. Changes will sync automatically when online.
  </Alert>
)}
```

### 3. Show Cached Data Indicator

```tsx
{isCached && (
  <Chip label="Cached" size="small" color="default" />
)}
```

### 4. Handle Sync Errors Gracefully

```tsx
try {
  await offlineManager.syncToServer();
} catch (error) {
  // Show user-friendly message
  toast.error('Sync failed. Will retry automatically.');
}
```

### 5. Provide Manual Sync Option

```tsx
<Button onClick={() => offlineManager.syncToServer()}>
  Sync Now
</Button>
```

## Testing Offline Mode

### In Chrome DevTools

1. Open DevTools (F12)
2. Go to Network tab
3. Select "Offline" from throttling dropdown
4. Test your app functionality

### Programmatically

```tsx
// Simulate offline
window.dispatchEvent(new Event('offline'));

// Simulate online
window.dispatchEvent(new Event('online'));
```

## Troubleshooting

### Data Not Syncing

1. Check online status: `navigator.onLine`
2. Check pending items: `await offlineManager.getPendingSyncItems()`
3. Check browser console for errors
4. Try manual sync

### Storage Full

```tsx
// Clear all offline data
await offlineManager.clearAllData();

// Or clear specific store
await offlineStorage.clear(STORES.PRODUCTS);
```

### Conflicts Not Resolving

1. Check conflict resolution strategy
2. Use manual resolution dialog
3. Verify data timestamps

## Support

For detailed documentation, see:
- `lib/services/ai/OFFLINE_MANAGER_README.md`
- `lib/services/offline-storage.ts`
- `lib/services/offline-sync.ts`

## Requirements Met

✅ **25.1** - All core operations work offline
✅ **25.2** - Data stored locally and synced automatically
✅ **25.3** - Clear online/offline indicators
✅ **25.4** - Smart conflict resolution with user override
✅ **25.5** - Priority syncing of critical data
✅ **25.6** - Data compression for slow connections
✅ **25.7** - Manual sync with progress indication

## Next Steps

1. Add offline indicators to your layout
2. Use `useOfflineData` hook in components
3. Test offline scenarios thoroughly
4. Configure compression and sync settings
5. Implement conflict resolution UI
6. Monitor offline usage and storage

Happy offline coding! 🚀
