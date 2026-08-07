# Cache Invalidation Examples

This document provides practical examples of using the `useDashboardCacheInvalidation` hook in various scenarios throughout the application.

## Example 1: Product Management Page

When adding, updating, or deleting products, invalidate the products and stats caches:

```tsx
'use client';

import { useDashboardCacheInvalidation } from '@/hooks/useDashboardCacheInvalidation';
import { createClient } from '@/lib/supabase';
import { toast } from 'react-hot-toast';

export default function ProductsPage() {
  const supabase = createClient();
  const { invalidateProducts, invalidateStats } = useDashboardCacheInvalidation();

  // Add new product
  const handleAddProduct = async (productData) => {
    try {
      const { error } = await supabase
        .from('products')
        .insert(productData);

      if (error) throw error;

      toast.success('Product added successfully');
      
      // Invalidate caches
      invalidateProducts();
      invalidateStats();
    } catch (error) {
      toast.error('Failed to add product');
    }
  };

  // Update product
  const handleUpdateProduct = async (productId, updates) => {
    try {
      const { error } = await supabase
        .from('products')
        .update(updates)
        .eq('id', productId);

      if (error) throw error;

      toast.success('Product updated successfully');
      
      // Invalidate caches
      invalidateProducts();
      invalidateStats();
    } catch (error) {
      toast.error('Failed to update product');
    }
  };

  // Delete product
  const handleDeleteProduct = async (productId) => {
    try {
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', productId);

      if (error) throw error;

      toast.success('Product deleted successfully');
      
      // Invalidate caches
      invalidateProducts();
      invalidateStats();
    } catch (error) {
      toast.error('Failed to delete product');
    }
  };

  return (
    <div>
      {/* Product management UI */}
    </div>
  );
}
```

## Example 2: Order Management Page

When creating or updating orders, invalidate the orders and stats caches:

```tsx
'use client';

import { useDashboardCacheInvalidation } from '@/hooks/useDashboardCacheInvalidation';
import { createClient } from '@/lib/supabase';
import { toast } from 'react-hot-toast';

export default function OrdersPage() {
  const supabase = createClient();
  const { invalidateOrders, invalidateStats } = useDashboardCacheInvalidation();

  // Create new order
  const handleCreateOrder = async (orderData) => {
    try {
      const { error } = await supabase
        .from('orders')
        .insert(orderData);

      if (error) throw error;

      toast.success('Order created successfully');
      
      // Invalidate caches
      invalidateOrders();
      invalidateStats();
    } catch (error) {
      toast.error('Failed to create order');
    }
  };

  // Update order status
  const handleUpdateOrderStatus = async (orderId, status) => {
    try {
      const { error } = await supabase
        .from('orders')
        .update({ status })
        .eq('id', orderId);

      if (error) throw error;

      toast.success('Order status updated');
      
      // Invalidate caches
      invalidateOrders();
      invalidateStats();
    } catch (error) {
      toast.error('Failed to update order status');
    }
  };

  // Cancel order
  const handleCancelOrder = async (orderId) => {
    try {
      const { error } = await supabase
        .from('orders')
        .update({ status: 'cancelled' })
        .eq('id', orderId);

      if (error) throw error;

      toast.success('Order cancelled');
      
      // Invalidate caches
      invalidateOrders();
      invalidateStats();
    } catch (error) {
      toast.error('Failed to cancel order');
    }
  };

  return (
    <div>
      {/* Order management UI */}
    </div>
  );
}
```

## Example 3: Inventory Management Page

When updating stock levels, invalidate the products and stats caches:

```tsx
'use client';

import { useDashboardCacheInvalidation } from '@/hooks/useDashboardCacheInvalidation';
import { createClient } from '@/lib/supabase';
import { toast } from 'react-hot-toast';

export default function InventoryPage() {
  const supabase = createClient();
  const { invalidateProducts, invalidateStats } = useDashboardCacheInvalidation();

  // Update stock
  const handleUpdateStock = async (productId, newStock) => {
    try {
      const { error } = await supabase
        .from('products')
        .update({ stock_available: newStock })
        .eq('id', productId);

      if (error) throw error;

      toast.success('Stock updated successfully');
      
      // Invalidate caches (stock affects low stock count in stats)
      invalidateProducts();
      invalidateStats();
    } catch (error) {
      toast.error('Failed to update stock');
    }
  };

  // Bulk stock update
  const handleBulkStockUpdate = async (updates) => {
    try {
      // Perform bulk update
      await Promise.all(
        updates.map(({ productId, stock }) =>
          supabase
            .from('products')
            .update({ stock_available: stock })
            .eq('id', productId)
        )
      );

      toast.success('Bulk stock update completed');
      
      // Invalidate caches
      invalidateProducts();
      invalidateStats();
    } catch (error) {
      toast.error('Failed to update stock');
    }
  };

  return (
    <div>
      {/* Inventory management UI */}
    </div>
  );
}
```

## Example 4: Dashboard with Manual Refresh

Combine cache invalidation with manual refresh:

```tsx
'use client';

import { useDashboardData } from '@/hooks/useDashboardData';
import { useDashboardCacheInvalidation } from '@/hooks/useDashboardCacheInvalidation';
import { Button } from '@mui/material';
import { Refresh } from '@mui/icons-material';

export default function DashboardPage() {
  const { stats, recentOrders, loading, refresh } = useDashboardData();
  const { clearAllCache } = useDashboardCacheInvalidation();

  // Manual refresh - clear all cache and fetch fresh data
  const handleManualRefresh = async () => {
    clearAllCache();
    await refresh();
  };

  return (
    <div>
      <Button
        startIcon={<Refresh />}
        onClick={handleManualRefresh}
        disabled={loading}
      >
        Refresh Dashboard
      </Button>
      
      {/* Dashboard content */}
    </div>
  );
}
```

## Example 5: Quick Add Products (Already Implemented)

The Quick Add functionality in the dashboard already implements cache invalidation:

```tsx
// From app/dashboard/page_new.tsx
const handleQuickAdd = useCallback(async (products: QuickAddProduct[]) => {
  // ... product addition logic ...

  try {
    // Insert new products
    const { error: insertError } = await supabase
      .from('products')
      .insert(newProducts);

    if (insertError) throw insertError;

    toast.success(`Successfully added ${newProducts.length} products`);
    
    // Invalidate cache and refresh dashboard
    dashboardService.invalidateCache(['stats', 'quickAddProducts']);
    refresh();
    
    handleCloseQuickAddModal();
  } catch (error) {
    toast.error('Failed to add products');
  }
}, [/* dependencies */]);
```

## Example 6: Settings Page with Cache Management

Allow users to manually clear cache from settings:

```tsx
'use client';

import { useDashboardCacheInvalidation } from '@/hooks/useDashboardCacheInvalidation';
import { Button, Card, CardContent, Typography } from '@mui/material';
import { DeleteSweep } from '@mui/icons-material';
import { toast } from 'react-hot-toast';

export default function SettingsPage() {
  const { clearAllCache } = useDashboardCacheInvalidation();

  const handleClearCache = () => {
    clearAllCache();
    toast.success('Cache cleared successfully');
  };

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Cache Management
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          Clear cached dashboard data to force a refresh from the database.
          This can help if you're seeing outdated information.
        </Typography>
        <Button
          variant="outlined"
          startIcon={<DeleteSweep />}
          onClick={handleClearCache}
        >
          Clear Dashboard Cache
        </Button>
      </CardContent>
    </Card>
  );
}
```

## Example 7: API Route with Cache Invalidation

For API routes that modify data, you can invalidate cache on the client side after the API call:

```tsx
'use client';

import { useDashboardCacheInvalidation } from '@/hooks/useDashboardCacheInvalidation';
import { toast } from 'react-hot-toast';

export default function BulkOperationsPage() {
  const { invalidateCache } = useDashboardCacheInvalidation();

  const handleBulkOperation = async (operation) => {
    try {
      // Call API route
      const response = await fetch('/api/bulk-operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(operation)
      });

      if (!response.ok) throw new Error('Operation failed');

      toast.success('Bulk operation completed');
      
      // Invalidate all relevant caches
      invalidateCache(['stats', 'recentOrders', 'quickAddProducts']);
    } catch (error) {
      toast.error('Bulk operation failed');
    }
  };

  return (
    <div>
      {/* Bulk operations UI */}
    </div>
  );
}
```

## Example 8: Real-time Updates with Cache Invalidation

Combine Supabase real-time subscriptions with cache invalidation:

```tsx
'use client';

import { useEffect } from 'react';
import { useDashboardCacheInvalidation } from '@/hooks/useDashboardCacheInvalidation';
import { useDashboardData } from '@/hooks/useDashboardData';
import { createClient } from '@/lib/supabase';

export default function RealtimeDashboard() {
  const supabase = createClient();
  const { invalidateOrders, invalidateStats } = useDashboardCacheInvalidation();
  const { refresh } = useDashboardData();

  useEffect(() => {
    // Subscribe to order changes
    const subscription = supabase
      .channel('orders-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders'
        },
        (payload) => {
          console.log('Order changed:', payload);
          
          // Invalidate caches
          invalidateOrders();
          invalidateStats();
          
          // Optionally refresh immediately
          refresh();
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, invalidateOrders, invalidateStats, refresh]);

  return (
    <div>
      {/* Dashboard with real-time updates */}
    </div>
  );
}
```

## Best Practices Summary

1. **Always invalidate after successful operations:**
   ```tsx
   try {
     await modifyData();
     invalidateCache(['relevant', 'caches']); // ✅
   } catch (error) {
     // Don't invalidate on error
   }
   ```

2. **Invalidate only affected caches:**
   ```tsx
   // Product update - only affects products and stats
   invalidateProducts();
   invalidateStats();
   
   // Don't clear everything unnecessarily
   // clearAllCache(); // ❌
   ```

3. **Combine with refresh for immediate updates:**
   ```tsx
   invalidateStats();
   await refresh(); // Show updated data immediately
   ```

4. **Use specific methods for clarity:**
   ```tsx
   invalidateStats(); // ✅ Clear intent
   invalidateCache(['stats']); // ❌ Less clear
   ```

5. **Handle errors gracefully:**
   ```tsx
   try {
     await operation();
     invalidateCache(['stats']);
   } catch (error) {
     console.error('Operation failed:', error);
     toast.error('Operation failed');
     // Don't invalidate cache on error
   }
   ```
