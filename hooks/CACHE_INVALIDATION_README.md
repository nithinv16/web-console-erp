# Dashboard Cache Invalidation Hook

## Overview

The `useDashboardCacheInvalidation` hook provides a convenient way to invalidate dashboard cache when data-modifying actions occur in your application. This ensures that cached data is refreshed and users see up-to-date information.

## Installation

The hook is already available in your project at `hooks/useDashboardCacheInvalidation.ts`.

## Usage

### Basic Usage

```tsx
import { useDashboardCacheInvalidation } from '@/hooks/useDashboardCacheInvalidation';

function MyComponent() {
  const { invalidateStats, invalidateProducts } = useDashboardCacheInvalidation();
  
  const handleAddProduct = async (productData) => {
    // Add product to database
    await addProduct(productData);
    
    // Invalidate relevant caches
    invalidateProducts();
    invalidateStats();
  };
  
  return (
    <button onClick={handleAddProduct}>Add Product</button>
  );
}
```

### Available Methods

#### `invalidateCache(keys: CacheKey[])`

Invalidate specific cache entries by providing an array of cache keys.

```tsx
const { invalidateCache } = useDashboardCacheInvalidation();

// Invalidate multiple caches at once
invalidateCache(['stats', 'quickAddProducts']);
```

**Cache Keys:**
- `'stats'` - Business statistics (orders, revenue, products count)
- `'recentOrders'` - Recent orders list
- `'quickAddProducts'` - Quick Add products catalog

#### `clearAllCache()`

Clear all cached data. Use this for manual refresh or when user logs out.

```tsx
const { clearAllCache } = useDashboardCacheInvalidation();

const handleRefresh = () => {
  clearAllCache();
  // Fetch fresh data
};
```

#### `invalidateStats()`

Invalidate only the business statistics cache. Use after operations that affect stats:
- Creating/updating/deleting orders
- Adding/removing products
- Customer changes

```tsx
const { invalidateStats } = useDashboardCacheInvalidation();

const handleCreateOrder = async (orderData) => {
  await createOrder(orderData);
  invalidateStats(); // Stats will be refreshed on next fetch
};
```

#### `invalidateOrders()`

Invalidate only the recent orders cache. Use after operations that affect orders:
- Creating new orders
- Updating order status
- Cancelling orders

```tsx
const { invalidateOrders } = useDashboardCacheInvalidation();

const handleUpdateOrderStatus = async (orderId, status) => {
  await updateOrderStatus(orderId, status);
  invalidateOrders();
};
```

#### `invalidateProducts()`

Invalidate only the products cache. Use after operations that affect products:
- Adding new products
- Updating product information
- Deleting products

```tsx
const { invalidateProducts } = useDashboardCacheInvalidation();

const handleDeleteProduct = async (productId) => {
  await deleteProduct(productId);
  invalidateProducts();
};
```

## Common Use Cases

### 1. Adding Products to Inventory

When adding products, invalidate both products and stats caches:

```tsx
const { invalidateProducts, invalidateStats } = useDashboardCacheInvalidation();

const handleQuickAdd = async (selectedProducts) => {
  await addProductsToInventory(selectedProducts);
  
  // Invalidate caches
  invalidateProducts();
  invalidateStats();
  
  // Optionally refresh dashboard data
  await refreshDashboard();
};
```

### 2. Creating Orders

When creating orders, invalidate stats and orders caches:

```tsx
const { invalidateStats, invalidateOrders } = useDashboardCacheInvalidation();

const handleCreateOrder = async (orderData) => {
  await createOrder(orderData);
  
  invalidateStats();
  invalidateOrders();
};
```

### 3. Updating Order Status

When updating order status, invalidate orders cache:

```tsx
const { invalidateOrders } = useDashboardCacheInvalidation();

const handleConfirmOrder = async (orderId) => {
  await confirmOrder(orderId);
  invalidateOrders();
};
```

### 4. Manual Refresh

For manual refresh buttons, clear all cache:

```tsx
const { clearAllCache } = useDashboardCacheInvalidation();
const { refresh } = useDashboardData();

const handleManualRefresh = async () => {
  clearAllCache();
  await refresh();
};
```

### 5. Bulk Operations

For bulk operations, invalidate multiple caches at once:

```tsx
const { invalidateCache } = useDashboardCacheInvalidation();

const handleBulkUpdate = async (updates) => {
  await performBulkUpdate(updates);
  
  // Invalidate all relevant caches
  invalidateCache(['stats', 'recentOrders', 'quickAddProducts']);
};
```

## Integration with useDashboardData

The cache invalidation hook works seamlessly with `useDashboardData`:

```tsx
import { useDashboardData } from '@/hooks/useDashboardData';
import { useDashboardCacheInvalidation } from '@/hooks/useDashboardCacheInvalidation';

function Dashboard() {
  const { stats, recentOrders, loading, refresh } = useDashboardData();
  const { invalidateStats, invalidateOrders } = useDashboardCacheInvalidation();
  
  const handleDataModification = async () => {
    // Modify data
    await modifyData();
    
    // Invalidate cache
    invalidateStats();
    invalidateOrders();
    
    // Optionally trigger immediate refresh
    await refresh();
  };
  
  return (
    <div>
      {/* Dashboard content */}
    </div>
  );
}
```

## Best Practices

### 1. Invalidate Immediately After Data Modification

Always invalidate cache right after successful data modification:

```tsx
try {
  await addProduct(productData);
  invalidateProducts(); // ✅ Invalidate immediately
  invalidateStats();
} catch (error) {
  // Don't invalidate on error
  console.error('Failed to add product:', error);
}
```

### 2. Invalidate Only Relevant Caches

Only invalidate caches that are affected by the operation:

```tsx
// ✅ Good - Only invalidate affected caches
const handleUpdateProductPrice = async (productId, price) => {
  await updatePrice(productId, price);
  invalidateProducts(); // Only products cache affected
};

// ❌ Bad - Invalidating unnecessary caches
const handleUpdateProductPrice = async (productId, price) => {
  await updatePrice(productId, price);
  clearAllCache(); // Clears everything unnecessarily
};
```

### 3. Combine with Refresh for Immediate Updates

For critical operations, combine cache invalidation with immediate refresh:

```tsx
const { refresh } = useDashboardData();
const { invalidateStats } = useDashboardCacheInvalidation();

const handleCriticalUpdate = async () => {
  await performCriticalUpdate();
  invalidateStats();
  await refresh(); // Fetch fresh data immediately
};
```

### 4. Use Specific Methods for Clarity

Use specific invalidation methods instead of generic `invalidateCache`:

```tsx
// ✅ Good - Clear intent
invalidateStats();
invalidateOrders();

// ❌ Less clear
invalidateCache(['stats', 'recentOrders']);
```

## Performance Considerations

### Cache TTL

The dashboard cache has a 5-minute TTL (Time To Live). After invalidation:
- Next fetch will get fresh data from the database
- Fresh data will be cached for another 5 minutes
- Subsequent fetches within 5 minutes will use cached data

### Automatic Refresh

Cache invalidation does NOT automatically trigger a data refresh. To refresh data immediately:

```tsx
const { refresh } = useDashboardData();
const { invalidateStats } = useDashboardCacheInvalidation();

// Invalidate and refresh
invalidateStats();
await refresh();
```

### Background Operations

For non-critical background operations, you can invalidate cache without immediate refresh:

```tsx
// Cache will be refreshed on next natural fetch
invalidateProducts();
```

## Troubleshooting

### Cache Not Refreshing

If cache doesn't seem to refresh after invalidation:

1. **Check if you're calling the right method:**
   ```tsx
   // Make sure you're calling the method
   invalidateStats(); // ✅
   // Not just getting the reference
   const { invalidateStats } = useDashboardCacheInvalidation(); // ❌ Not called
   ```

2. **Verify the operation succeeded:**
   ```tsx
   try {
     await modifyData();
     invalidateCache(['stats']); // Only invalidate on success
   } catch (error) {
     // Don't invalidate on error
   }
   ```

3. **Check if you need immediate refresh:**
   ```tsx
   invalidateStats();
   await refresh(); // Add this for immediate update
   ```

### Multiple Components Invalidating Cache

If multiple components are modifying data, ensure each invalidates the appropriate caches:

```tsx
// Component A - Adds products
const ComponentA = () => {
  const { invalidateProducts, invalidateStats } = useDashboardCacheInvalidation();
  // ... invalidate after adding products
};

// Component B - Creates orders
const ComponentB = () => {
  const { invalidateOrders, invalidateStats } = useDashboardCacheInvalidation();
  // ... invalidate after creating orders
};
```

## Related Hooks

- **`useDashboardData`** - Fetches and manages dashboard data with caching
- **`useQuickAddProducts`** - Manages Quick Add products with pagination

## Requirements

This hook implements **Requirement 3.4** from the Dashboard Performance Fix specification:
- Invalidate stats cache when orders are modified
- Invalidate products cache when products are added
- Clear all cache on manual refresh
