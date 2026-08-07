# Offline Data Caching - Quick Start Guide

This guide will help you quickly implement offline data caching in your application.

## Installation

No additional dependencies required! The offline caching system uses built-in browser APIs (IndexedDB).

## Quick Setup

### 1. Add Sync Status Indicator to Layout

Add the sync status indicator to your app layout:

```typescript
// app/layout.tsx
import SyncStatusIndicator from '@/components/common/SyncStatusIndicator';

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <header>
          <nav>
            {/* Your navigation */}
            <SyncStatusIndicator 
              showSnackbar={true}
              autoSync={true}
              syncInterval={5 * 60 * 1000} // 5 minutes
            />
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
```

### 2. Use Offline Data in Components

#### Example: Product List with Offline Support

```typescript
// app/products/page.tsx
'use client';

import { useOfflineList } from '@/hooks/useOfflineData';
import { STORES } from '@/lib/services/offline-storage';
import { supabase } from '@/lib/supabase';

export default function ProductsPage() {
  const {
    data: products,
    loading,
    error,
    isOnline,
    isCached,
    refresh,
  } = useOfflineList({
    storeName: STORES.PRODUCTS,
    fetchOnline: async () => {
      const { data } = await supabase
        .from('erp_products')
        .select('*')
        .order('name');
      return data || [];
    },
    ttl: 60 * 60 * 1000, // 1 hour cache
    autoSync: true,
  });

  if (loading) return <div>Loading products...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <h1>Products ({products.length})</h1>
        <div>
          {isCached && <span>📦 Cached</span>}
          {!isOnline && <span>🔌 Offline</span>}
          <button onClick={refresh}>Refresh</button>
        </div>
      </div>
      
      <ul>
        {products.map((product) => (
          <li key={product.id}>
            {product.name} - ${product.selling_price}
          </li>
        ))}
      </ul>
    </div>
  );
}
```

#### Example: Product Details with Offline Updates

```typescript
// app/products/[id]/page.tsx
'use client';

import { useOfflineData } from '@/hooks/useOfflineData';
import { STORES } from '@/lib/services/offline-storage';
import { supabase } from '@/lib/supabase';

export default function ProductDetailsPage({ params }: { params: { id: string } }) {
  const {
    data: product,
    loading,
    error,
    isOnline,
    isCached,
    save,
    addPendingAction,
  } = useOfflineData(params.id, {
    storeName: STORES.PRODUCTS,
    fetchOnline: async (id) => {
      const { data } = await supabase
        .from('erp_products')
        .select('*')
        .eq('id', id)
        .single();
      return data;
    },
    ttl: 60 * 60 * 1000,
    autoSync: true,
  });

  const handleUpdate = async (updatedProduct: any) => {
    try {
      // Save to cache immediately
      await save(updatedProduct, params.id);
      
      if (isOnline) {
        // Update on server
        await supabase
          .from('erp_products')
          .update(updatedProduct)
          .eq('id', params.id);
      } else {
        // Queue for later sync
        await addPendingAction('update', 'erp_products', updatedProduct);
      }
      
      alert('Product updated!');
    } catch (err) {
      alert('Failed to update product');
    }
  };

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;
  if (!product) return <div>Product not found</div>;

  return (
    <div>
      <h1>{product.name}</h1>
      {isCached && <span>📦 Cached Data</span>}
      {!isOnline && <span>🔌 Offline Mode</span>}
      
      <form onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        handleUpdate({
          ...product,
          name: formData.get('name'),
          selling_price: parseFloat(formData.get('price') as string),
        });
      }}>
        <input name="name" defaultValue={product.name} />
        <input name="price" type="number" defaultValue={product.selling_price} />
        <button type="submit">Update</button>
      </form>
    </div>
  );
}
```

### 3. Manual Sync Control

```typescript
import { offlineSync } from '@/lib/services/offline-sync';

// Trigger manual sync
const handleSync = async () => {
  const result = await offlineSync.sync({
    conflictResolution: 'server-wins',
    batchSize: 10,
    retryAttempts: 3,
  });
  
  console.log(`Synced: ${result.synced}, Failed: ${result.failed}`);
};

// Check sync status
const stats = await offlineSync.getSyncStats();
console.log(`Pending: ${stats.pending}, Failed: ${stats.failed}`);
```

### 4. Pre-cache Essential Data

```typescript
// lib/services/cache-initializer.ts
import { offlineSync } from '@/lib/services/offline-sync';

export async function initializeCache(companyId: string) {
  // Pre-cache essential data
  await Promise.all([
    offlineSync.syncEntity('erp_products', companyId),
    offlineSync.syncEntity('customers', companyId),
    offlineSync.syncEntity('suppliers', companyId),
  ]);
  
  console.log('Cache initialized');
}

// Call on app startup or login
initializeCache(user.company_id);
```

## Common Patterns

### Pattern 1: Optimistic UI Updates

```typescript
const handleCreate = async (newProduct: Product) => {
  // Update UI immediately
  setProducts([...products, newProduct]);
  
  try {
    if (isOnline) {
      await supabase.from('erp_products').insert(newProduct);
    } else {
      await addPendingAction('create', 'erp_products', newProduct);
      await save(newProduct, newProduct.id);
    }
  } catch (error) {
    // Revert on error
    setProducts(products.filter(p => p.id !== newProduct.id));
    throw error;
  }
};
```

### Pattern 2: Offline-First Forms

```typescript
const handleSubmit = async (formData: any) => {
  // Always save to cache first
  await offlineStorage.put(STORES.ORDERS, formData.id, formData);
  
  // Queue for sync
  await offlineStorage.addPendingAction({
    type: 'create',
    entity: 'sales_orders',
    data: formData,
  });
  
  // Show success message
  toast.success('Order saved! Will sync when online.');
  
  // Sync will happen automatically when online
};
```

### Pattern 3: Background Data Refresh

```typescript
useEffect(() => {
  // Refresh data periodically when online
  const interval = setInterval(() => {
    if (isOnline && !loading) {
      refresh();
    }
  }, 5 * 60 * 1000); // Every 5 minutes
  
  return () => clearInterval(interval);
}, [isOnline, loading, refresh]);
```

## Configuration

### Adjust Cache TTL

```typescript
const TTL = {
  SHORT: 5 * 60 * 1000,        // 5 minutes
  MEDIUM: 60 * 60 * 1000,      // 1 hour
  LONG: 24 * 60 * 60 * 1000,   // 24 hours
};

// Use appropriate TTL for different data types
useOfflineData(id, {
  storeName: STORES.PRODUCTS,
  ttl: TTL.LONG, // Products change infrequently
});

useOfflineData(id, {
  storeName: STORES.INVENTORY,
  ttl: TTL.SHORT, // Inventory changes frequently
});
```

### Customize Sync Behavior

```typescript
<SyncStatusIndicator
  showSnackbar={true}        // Show sync notifications
  autoSync={true}            // Auto-sync when online
  syncInterval={5 * 60 * 1000} // Sync every 5 minutes
/>
```

### Conflict Resolution Strategy

```typescript
await offlineSync.sync({
  conflictResolution: 'server-wins', // Options: 'server-wins', 'client-wins', 'merge', 'manual'
});
```

## Testing Offline Mode

### Chrome DevTools

1. Open DevTools (F12)
2. Go to Network tab
3. Select "Offline" from throttling dropdown
4. Test your app functionality

### Application Tab

1. Open DevTools > Application
2. Go to IndexedDB
3. Expand `dukaaon-erp-offline`
4. Inspect cached data

### Clear Cache

```typescript
import { offlineStorage } from '@/lib/services/offline-storage';

// Clear all cached data
await offlineStorage.clearAll();

// Clear specific store
await offlineStorage.clear(STORES.PRODUCTS);
```

## Monitoring

### Check Storage Usage

```typescript
const size = await offlineStorage.getSize();
console.log(`Storage used: ${(size / 1024 / 1024).toFixed(2)} MB`);
```

### View Pending Actions

```typescript
const actions = await offlineStorage.getPendingActions();
console.log(`Pending actions: ${actions.length}`);
actions.forEach(action => {
  console.log(`${action.type} ${action.entity}:`, action.data);
});
```

### View Sync Queue

```typescript
const queue = await offlineStorage.getSyncQueue();
const pending = queue.filter(item => item.status === 'pending');
const failed = queue.filter(item => item.status === 'failed');

console.log(`Pending: ${pending.length}, Failed: ${failed.length}`);
```

## Best Practices

1. **Cache Selectively**: Only cache data users need offline
2. **Set Appropriate TTL**: Balance freshness vs. storage
3. **Handle Errors Gracefully**: Show user-friendly messages
4. **Provide Feedback**: Show sync status and cached data indicators
5. **Test Offline**: Regularly test offline functionality
6. **Monitor Storage**: Keep an eye on storage usage
7. **Clean Up**: Remove old cached data periodically

## Troubleshooting

### Issue: Data not syncing

**Solution**: Check sync queue for errors

```typescript
const queue = await offlineStorage.getSyncQueue();
const failed = queue.filter(item => item.status === 'failed');
console.log('Failed syncs:', failed);
```

### Issue: Storage quota exceeded

**Solution**: Clear old data

```typescript
await offlineStorage.clearAll();
```

### Issue: Conflicts not resolving

**Solution**: Use manual conflict resolution

```typescript
offlineSync.onConflict((conflict) => {
  // Show UI to user for manual resolution
  showConflictDialog(conflict);
});
```

## Next Steps

1. Read the [full documentation](./lib/services/OFFLINE_CACHING_README.md)
2. Implement offline support in your critical features
3. Test thoroughly in offline mode
4. Monitor sync performance
5. Gather user feedback

## Support

For issues or questions:
- Check browser console for errors
- Review IndexedDB in DevTools
- Check sync queue status
- Contact development team

## Resources

- [IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)
- [Service Workers](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API)
- [PWA Documentation](./PWA_IMPLEMENTATION_README.md)
