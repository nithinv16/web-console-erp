# Offline Data Caching System

This document describes the offline data caching implementation for the DukaaOn ERP System using IndexedDB.

## Overview

The offline caching system provides:

- **IndexedDB Storage**: Persistent client-side storage for offline data
- **Automatic Synchronization**: Syncs data when connection is restored
- **Conflict Resolution**: Handles conflicts between local and server data
- **Pending Action Queue**: Queues actions performed offline for later sync
- **Sync Status Indicators**: Visual feedback for sync status
- **React Hooks**: Easy integration with React components

## Architecture

### Components

1. **Offline Storage Service** (`lib/services/offline-storage.ts`)
   - Manages IndexedDB operations
   - Provides CRUD operations for cached data
   - Handles pending action queue

2. **Offline Sync Service** (`lib/services/offline-sync.ts`)
   - Synchronizes offline data with server
   - Handles conflict resolution
   - Manages sync queue and retries

3. **React Hooks** (`hooks/useOfflineData.ts`)
   - `useOfflineData`: Hook for single entity
   - `useOfflineList`: Hook for entity lists

4. **UI Components** (`components/common/SyncStatusIndicator.tsx`)
   - Visual sync status indicator
   - Manual sync trigger
   - Sync progress display

## IndexedDB Schema

### Object Stores

1. **products**: Cached product data
   - Indexes: `timestamp`, `company_id`

2. **customers**: Cached customer data
   - Indexes: `timestamp`, `company_id`

3. **suppliers**: Cached supplier data
   - Indexes: `timestamp`, `company_id`

4. **orders**: Cached order data
   - Indexes: `timestamp`, `company_id`

5. **inventory**: Cached inventory data
   - Indexes: `timestamp`, `warehouse_id`

6. **pending_actions**: Actions performed offline
   - Indexes: `timestamp`, `entity`

7. **sync_queue**: Sync queue with status
   - Indexes: `status`, `timestamp`

8. **metadata**: Sync metadata per entity
   - Indexes: `lastSync`

### Data Structure

```typescript
interface CachedData<T> {
  id: string;
  data: T;
  timestamp: number;
  expiresAt?: number;
  version: number;
}

interface PendingAction {
  id: string;
  type: 'create' | 'update' | 'delete';
  entity: string;
  data: any;
  timestamp: number;
  retryCount: number;
  error?: string;
}

interface SyncQueueItem {
  id: string;
  action: PendingAction;
  status: 'pending' | 'syncing' | 'failed' | 'completed';
  lastAttempt?: number;
  error?: string;
}
```

## Usage

### 1. Using Offline Storage Service

```typescript
import { offlineStorage, STORES } from '@/lib/services/offline-storage';

// Initialize (auto-initialized on client side)
await offlineStorage.initialize();

// Store data
await offlineStorage.put(STORES.PRODUCTS, 'product-123', productData, 3600000); // 1 hour TTL

// Get data
const cachedProduct = await offlineStorage.get(STORES.PRODUCTS, 'product-123');

// Get all data
const allProducts = await offlineStorage.getAll(STORES.PRODUCTS);

// Get by index
const companyProducts = await offlineStorage.getByIndex(
  STORES.PRODUCTS,
  'company_id',
  'company-123'
);

// Store multiple items
await offlineStorage.putBulk(STORES.PRODUCTS, [
  { id: 'product-1', data: product1 },
  { id: 'product-2', data: product2 },
]);

// Delete data
await offlineStorage.delete(STORES.PRODUCTS, 'product-123');

// Clear store
await offlineStorage.clear(STORES.PRODUCTS);

// Add pending action
const actionId = await offlineStorage.addPendingAction({
  type: 'create',
  entity: 'products',
  data: newProduct,
});

// Get pending actions
const pendingActions = await offlineStorage.getPendingActions();

// Get sync queue
const syncQueue = await offlineStorage.getSyncQueue();

// Update sync queue status
await offlineStorage.updateSyncQueueStatus('action-123', 'completed');

// Get storage size
const size = await offlineStorage.getSize();

// Clear all data
await offlineStorage.clearAll();
```

### 2. Using Offline Sync Service

```typescript
import { offlineSync } from '@/lib/services/offline-sync';

// Sync all pending actions
const result = await offlineSync.sync({
  conflictResolution: 'server-wins', // or 'client-wins', 'merge', 'manual'
  batchSize: 10,
  retryAttempts: 3,
  retryDelay: 1000,
});

console.log(`Synced: ${result.synced}, Failed: ${result.failed}, Conflicts: ${result.conflicts}`);

// Sync specific entity
await offlineSync.syncEntity('products', 'company-123');

// Check if syncing
const isSyncing = offlineSync.isSyncInProgress();

// Subscribe to sync status
const unsubscribe = offlineSync.onSyncStatusChange((status) => {
  console.log('Sync status:', status.status);
  console.log('Progress:', status.progress);
});

// Subscribe to conflicts
const unsubscribeConflicts = offlineSync.onConflict((conflict) => {
  console.log('Conflict detected:', conflict);
  // Handle manual conflict resolution
});

// Get sync statistics
const stats = await offlineSync.getSyncStats();
console.log(`Pending: ${stats.pending}, Failed: ${stats.failed}`);
```

### 3. Using React Hooks

#### useOfflineData Hook

```typescript
import { useOfflineData } from '@/hooks/useOfflineData';
import { STORES } from '@/lib/services/offline-storage';

function ProductDetails({ productId }: { productId: string }) {
  const {
    data: product,
    loading,
    error,
    isOnline,
    isCached,
    refresh,
    save,
    remove,
    addPendingAction,
  } = useOfflineData(productId, {
    storeName: STORES.PRODUCTS,
    fetchOnline: async (id) => {
      // Fetch from API
      const response = await fetch(`/api/products/${id}`);
      return response.json();
    },
    ttl: 3600000, // 1 hour
    autoSync: true,
  });

  const handleUpdate = async (updatedProduct: Product) => {
    // Save to cache
    await save(updatedProduct, productId);
    
    // Add to pending actions
    await addPendingAction('update', 'products', updatedProduct);
  };

  const handleDelete = async () => {
    // Remove from cache
    await remove(productId);
    
    // Add to pending actions
    await addPendingAction('delete', 'products', { id: productId });
  };

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;
  if (!product) return <div>Product not found</div>;

  return (
    <div>
      <h1>{product.name}</h1>
      {isCached && <Badge>Cached</Badge>}
      {!isOnline && <Badge color="warning">Offline</Badge>}
      <button onClick={refresh}>Refresh</button>
      <button onClick={() => handleUpdate({ ...product, name: 'Updated' })}>
        Update
      </button>
      <button onClick={handleDelete}>Delete</button>
    </div>
  );
}
```

#### useOfflineList Hook

```typescript
import { useOfflineList } from '@/hooks/useOfflineData';
import { STORES } from '@/lib/services/offline-storage';

function ProductList({ companyId }: { companyId: string }) {
  const {
    data: products,
    loading,
    error,
    isOnline,
    isCached,
    refresh,
    saveBulk,
  } = useOfflineList({
    storeName: STORES.PRODUCTS,
    fetchOnline: async () => {
      // Fetch from API
      const response = await fetch(`/api/products?company_id=${companyId}`);
      return response.json();
    },
    ttl: 3600000, // 1 hour
    autoSync: true,
    indexName: 'company_id',
    indexValue: companyId,
  });

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <div>
      <h1>Products ({products.length})</h1>
      {isCached && <Badge>Cached Data</Badge>}
      {!isOnline && <Badge color="warning">Offline Mode</Badge>}
      <button onClick={refresh}>Refresh</button>
      
      <ul>
        {products.map((product) => (
          <li key={product.id}>{product.name}</li>
        ))}
      </ul>
    </div>
  );
}
```

### 4. Using Sync Status Indicator

```typescript
import SyncStatusIndicator from '@/components/common/SyncStatusIndicator';

function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <header>
        <h1>DukaaOn ERP</h1>
        <SyncStatusIndicator
          showSnackbar={true}
          autoSync={true}
          syncInterval={5 * 60 * 1000} // 5 minutes
        />
      </header>
      <main>{children}</main>
    </div>
  );
}
```

## Conflict Resolution

### Strategies

1. **Server Wins** (default)
   - Server data takes precedence
   - Local changes are discarded
   - Safe for most scenarios

2. **Client Wins**
   - Local data takes precedence
   - Server data is overwritten
   - Use when local changes are critical

3. **Merge**
   - Combines both datasets
   - Simple merge: `{ ...serverData, ...localData }`
   - Can be customized for complex merging

4. **Manual**
   - Notifies application of conflict
   - Application handles resolution
   - Use for critical data

### Example: Manual Conflict Resolution

```typescript
import { offlineSync, ConflictData } from '@/lib/services/offline-sync';

// Subscribe to conflicts
offlineSync.onConflict((conflict: ConflictData) => {
  // Show conflict resolution UI
  showConflictDialog({
    localData: conflict.localData,
    serverData: conflict.serverData,
    onResolve: async (resolvedData) => {
      // Update with resolved data
      await offlineStorage.put(
        STORES.PRODUCTS,
        conflict.id,
        resolvedData
      );
      
      // Add to pending actions
      await offlineStorage.addPendingAction({
        type: 'update',
        entity: conflict.entity,
        data: resolvedData,
      });
      
      // Retry sync
      await offlineSync.sync();
    },
  });
});
```

## Best Practices

### 1. Cache Management

```typescript
// Set appropriate TTL for different data types
const TTL = {
  STATIC: 24 * 60 * 60 * 1000, // 24 hours (products, categories)
  DYNAMIC: 60 * 60 * 1000,      // 1 hour (inventory, orders)
  REALTIME: 5 * 60 * 1000,      // 5 minutes (notifications)
};

// Cache static data with long TTL
await offlineStorage.put(STORES.PRODUCTS, id, product, TTL.STATIC);

// Cache dynamic data with short TTL
await offlineStorage.put(STORES.INVENTORY, id, inventory, TTL.DYNAMIC);
```

### 2. Selective Caching

```typescript
// Only cache essential data
const essentialEntities = ['products', 'customers', 'inventory'];

for (const entity of essentialEntities) {
  await offlineSync.syncEntity(entity, companyId);
}
```

### 3. Periodic Cleanup

```typescript
// Clean up expired data periodically
setInterval(async () => {
  // Get all stores
  const stores = Object.values(STORES);
  
  for (const store of stores) {
    // getAll automatically filters expired data
    await offlineStorage.getAll(store);
  }
}, 60 * 60 * 1000); // Every hour
```

### 4. Error Handling

```typescript
try {
  await offlineStorage.put(STORES.PRODUCTS, id, product);
} catch (error) {
  if (error.name === 'QuotaExceededError') {
    // Storage quota exceeded
    console.error('Storage quota exceeded');
    
    // Clear old data
    await offlineStorage.clear(STORES.PRODUCTS);
    
    // Retry
    await offlineStorage.put(STORES.PRODUCTS, id, product);
  } else {
    console.error('Failed to cache data:', error);
  }
}
```

### 5. Optimistic UI Updates

```typescript
const handleCreateProduct = async (product: Product) => {
  // Optimistically update UI
  setProducts([...products, product]);
  
  try {
    if (isOnline) {
      // Try to create on server
      await createProductAPI(product);
    } else {
      // Add to pending actions
      await offlineStorage.addPendingAction({
        type: 'create',
        entity: 'products',
        data: product,
      });
      
      // Cache locally
      await offlineStorage.put(STORES.PRODUCTS, product.id, product);
    }
  } catch (error) {
    // Revert optimistic update
    setProducts(products.filter((p) => p.id !== product.id));
    throw error;
  }
};
```

## Performance Considerations

### 1. Batch Operations

```typescript
// Use bulk operations for better performance
const items = products.map((product) => ({
  id: product.id,
  data: product,
}));

await offlineStorage.putBulk(STORES.PRODUCTS, items);
```

### 2. Indexed Queries

```typescript
// Use indexes for faster queries
const companyProducts = await offlineStorage.getByIndex(
  STORES.PRODUCTS,
  'company_id',
  companyId
);
```

### 3. Lazy Loading

```typescript
// Load data on demand
const loadProduct = async (id: string) => {
  // Check cache first
  let product = await offlineStorage.get(STORES.PRODUCTS, id);
  
  if (!product && isOnline) {
    // Fetch from server
    product = await fetchProductAPI(id);
    
    // Cache for future use
    await offlineStorage.put(STORES.PRODUCTS, id, product);
  }
  
  return product;
};
```

### 4. Storage Limits

```typescript
// Monitor storage usage
const checkStorageQuota = async () => {
  if ('storage' in navigator && 'estimate' in navigator.storage) {
    const estimate = await navigator.storage.estimate();
    const usage = estimate.usage || 0;
    const quota = estimate.quota || 0;
    const percentUsed = (usage / quota) * 100;
    
    console.log(`Storage: ${percentUsed.toFixed(2)}% used`);
    
    if (percentUsed > 80) {
      console.warn('Storage quota nearly exceeded');
      // Clean up old data
      await offlineStorage.clearAll();
    }
  }
};
```

## Testing

### Unit Tests

```typescript
import { offlineStorage, STORES } from '@/lib/services/offline-storage';

describe('Offline Storage', () => {
  beforeEach(async () => {
    await offlineStorage.initialize();
    await offlineStorage.clearAll();
  });

  it('should store and retrieve data', async () => {
    const product = { id: '123', name: 'Test Product' };
    
    await offlineStorage.put(STORES.PRODUCTS, '123', product);
    const cached = await offlineStorage.get(STORES.PRODUCTS, '123');
    
    expect(cached?.data).toEqual(product);
  });

  it('should handle expired data', async () => {
    const product = { id: '123', name: 'Test Product' };
    
    // Store with 1ms TTL
    await offlineStorage.put(STORES.PRODUCTS, '123', product, 1);
    
    // Wait for expiration
    await new Promise((resolve) => setTimeout(resolve, 10));
    
    const cached = await offlineStorage.get(STORES.PRODUCTS, '123');
    expect(cached).toBeNull();
  });

  it('should add pending actions', async () => {
    const actionId = await offlineStorage.addPendingAction({
      type: 'create',
      entity: 'products',
      data: { name: 'New Product' },
    });
    
    const actions = await offlineStorage.getPendingActions();
    expect(actions).toHaveLength(1);
    expect(actions[0].id).toBe(actionId);
  });
});
```

### Integration Tests

```typescript
import { offlineSync } from '@/lib/services/offline-sync';
import { offlineStorage, STORES } from '@/lib/services/offline-storage';

describe('Offline Sync', () => {
  it('should sync pending actions', async () => {
    // Add pending action
    await offlineStorage.addPendingAction({
      type: 'create',
      entity: 'products',
      data: { id: '123', name: 'Test Product' },
    });
    
    // Sync
    const result = await offlineSync.sync();
    
    expect(result.success).toBe(true);
    expect(result.synced).toBe(1);
    expect(result.failed).toBe(0);
  });

  it('should handle conflicts', async () => {
    // Setup conflict scenario
    // ... test implementation
  });
});
```

## Troubleshooting

### Common Issues

1. **Storage Quota Exceeded**
   ```typescript
   // Clear old data
   await offlineStorage.clearAll();
   
   // Or clear specific store
   await offlineStorage.clear(STORES.PRODUCTS);
   ```

2. **Sync Failures**
   ```typescript
   // Check sync queue
   const queue = await offlineStorage.getSyncQueue();
   const failed = queue.filter((item) => item.status === 'failed');
   
   console.log('Failed syncs:', failed);
   
   // Retry failed syncs
   await offlineSync.sync({ retryAttempts: 5 });
   ```

3. **Database Corruption**
   ```typescript
   // Close and reinitialize
   offlineStorage.close();
   await offlineStorage.initialize();
   ```

4. **Performance Issues**
   ```typescript
   // Check database size
   const size = await offlineStorage.getSize();
   console.log(`Database size: ${(size / 1024 / 1024).toFixed(2)} MB`);
   
   // Clean up if too large
   if (size > 50 * 1024 * 1024) { // 50 MB
     await offlineStorage.clearAll();
   }
   ```

## Browser Support

- Chrome 24+
- Firefox 16+
- Safari 10+
- Edge 12+
- Opera 15+

**Note**: IndexedDB is not supported in private/incognito mode in some browsers.

## Security Considerations

1. **Sensitive Data**: Don't cache sensitive data (passwords, tokens) in IndexedDB
2. **Encryption**: Consider encrypting sensitive cached data
3. **Data Validation**: Validate data before caching and after retrieval
4. **Access Control**: Implement proper access control in your API

## Future Enhancements

1. **Compression**: Compress cached data to save space
2. **Encryption**: Encrypt sensitive cached data
3. **Smart Caching**: ML-based prediction of what to cache
4. **Background Sync API**: Use Background Sync API for better reliability
5. **Differential Sync**: Only sync changed fields
6. **Conflict Resolution UI**: Built-in UI for manual conflict resolution

## Resources

- [IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)
- [Background Sync API](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API)
- [Storage API](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API)

## Support

For issues or questions:
1. Check browser console for errors
2. Verify IndexedDB is supported
3. Check storage quota
4. Review sync queue for failed actions
5. Contact development team
