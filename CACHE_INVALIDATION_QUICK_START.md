# Cache Invalidation Quick Start Guide

## Overview

The dashboard cache invalidation system ensures that cached data is refreshed when you modify data in your application. This guide will help you get started quickly.

## Installation

The cache invalidation hook is already available in your project. No installation needed!

## Basic Usage

### 1. Import the Hook

```typescript
import { useDashboardCacheInvalidation } from '@/hooks/useDashboardCacheInvalidation';
```

### 2. Use in Your Component

```typescript
function MyComponent() {
  const { invalidateStats, invalidateProducts } = useDashboardCacheInvalidation();
  
  const handleAddProduct = async (productData) => {
    // Add product to database
    await addProduct(productData);
    
    // Invalidate relevant caches
    invalidateProducts();
    invalidateStats();
  };
  
  return <button onClick={handleAddProduct}>Add Product</button>;
}
```

## Common Scenarios

### When Adding Products

```typescript
const { invalidateProducts, invalidateStats } = useDashboardCacheInvalidation();

// After adding products
await addProducts(data);
invalidateProducts();
invalidateStats();
```

### When Creating Orders

```typescript
const { invalidateOrders, invalidateStats } = useDashboardCacheInvalidation();

// After creating an order
await createOrder(data);
invalidateOrders();
invalidateStats();
```

### When Updating Inventory

```typescript
const { invalidateProducts, invalidateStats } = useDashboardCacheInvalidation();

// After updating stock
await updateStock(productId, newStock);
invalidateProducts();
invalidateStats();
```

### Manual Refresh

```typescript
const { clearAllCache } = useDashboardCacheInvalidation();
const { refresh } = useDashboardData();

// Clear all cache and refresh
const handleRefresh = async () => {
  clearAllCache();
  await refresh();
};
```

## Available Methods

| Method | Description | Use When |
|--------|-------------|----------|
| `invalidateStats()` | Invalidate business statistics | Orders or products change |
| `invalidateOrders()` | Invalidate recent orders | Orders are created/updated |
| `invalidateProducts()` | Invalidate product catalog | Products are added/updated |
| `clearAllCache()` | Clear all cached data | Manual refresh needed |
| `invalidateCache(keys)` | Invalidate specific caches | Custom invalidation |

## Best Practices

### ✅ DO

- Invalidate cache immediately after successful data modification
- Invalidate only the caches affected by your operation
- Handle errors before invalidating cache
- Combine with refresh for immediate updates when needed

### ❌ DON'T

- Don't invalidate cache if the operation failed
- Don't clear all cache when only specific caches are affected
- Don't forget to invalidate stats when modifying orders or products

## Example: Complete Product Management

```typescript
'use client';

import { useDashboardCacheInvalidation } from '@/hooks/useDashboardCacheInvalidation';
import { createClient } from '@/lib/supabase';
import { toast } from 'react-hot-toast';

export default function ProductsPage() {
  const supabase = createClient();
  const { invalidateProducts, invalidateStats } = useDashboardCacheInvalidation();

  const handleAddProduct = async (productData) => {
    try {
      const { error } = await supabase
        .from('products')
        .insert(productData);

      if (error) throw error;

      toast.success('Product added');
      
      // Invalidate caches
      invalidateProducts();
      invalidateStats();
    } catch (error) {
      toast.error('Failed to add product');
    }
  };

  return (
    <div>
      {/* Your UI */}
    </div>
  );
}
```

## Need More Help?

- **Detailed Documentation:** See `hooks/CACHE_INVALIDATION_README.md`
- **More Examples:** See `hooks/CACHE_INVALIDATION_EXAMPLES.md`
- **Dashboard Hooks:** See `hooks/DASHBOARD_HOOKS_README.md`

## Summary

1. Import `useDashboardCacheInvalidation`
2. Call appropriate invalidation method after data modifications
3. Optionally refresh dashboard for immediate updates
4. That's it! Your cache will stay fresh automatically.
