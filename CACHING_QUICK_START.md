# Caching Strategy - Quick Start Guide

## Installation

The caching system uses React Query (TanStack Query). Install the required dependencies:

```bash
npm install @tanstack/react-query @tanstack/react-query-devtools
```

## Setup

### 1. Wrap Your App with QueryProvider

Update your root layout to include the QueryProvider:

```typescript
// app/layout.tsx
import { QueryProvider } from '@/components/common/QueryProvider'

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <QueryProvider>
          {children}
        </QueryProvider>
      </body>
    </html>
  )
}
```

### 2. Use Cached Queries in Components

Replace direct Supabase calls with cached hooks:

```typescript
// Before
import { createClient } from '@/lib/supabase'

function ProductList() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  
  useEffect(() => {
    const fetchProducts = async () => {
      const supabase = createClient()
      const { data } = await supabase
        .from('erp_products')
        .select('*')
        .eq('company_id', companyId)
      setProducts(data)
      setLoading(false)
    }
    fetchProducts()
  }, [companyId])
  
  if (loading) return <Loading />
  return <ProductTable products={products} />
}

// After
import { useProducts } from '@/hooks/useCache'

function ProductList() {
  const { data: products, isLoading } = useProducts(companyId)
  
  if (isLoading) return <Loading />
  return <ProductTable products={products} />
}
```

### 3. Invalidate Cache After Mutations

```typescript
import { useInvalidateCache } from '@/hooks/useCache'
import { useMutation } from '@tanstack/react-query'

function CreateProduct() {
  const { invalidateProducts } = useInvalidateCache()
  
  const mutation = useMutation({
    mutationFn: async (newProduct) => {
      // Your create logic
      const response = await fetch('/api/products', {
        method: 'POST',
        body: JSON.stringify(newProduct),
      })
      return response.json()
    },
    onSuccess: (data) => {
      // Invalidate cache to refetch
      invalidateProducts(companyId, data.id)
    }
  })
  
  return (
    <form onSubmit={(e) => {
      e.preventDefault()
      mutation.mutate(formData)
    }}>
      {/* Form fields */}
    </form>
  )
}
```

## Common Use Cases

### Fetching List Data

```typescript
import { useProducts } from '@/hooks/useCache'

function ProductList({ companyId }) {
  const { data, isLoading, error } = useProducts(companyId, {
    status: 'active',
    search: 'laptop'
  })
  
  if (isLoading) return <CircularProgress />
  if (error) return <Alert severity="error">{error.message}</Alert>
  
  return (
    <List>
      {data?.map(product => (
        <ListItem key={product.id}>{product.name}</ListItem>
      ))}
    </List>
  )
}
```

### Fetching Single Item

```typescript
import { useProduct } from '@/hooks/useCache'

function ProductDetail({ productId }) {
  const { data: product, isLoading } = useProduct(productId)
  
  if (isLoading) return <Skeleton variant="rectangular" height={200} />
  
  return (
    <Card>
      <CardContent>
        <Typography variant="h5">{product.name}</Typography>
        <Typography>{product.description}</Typography>
      </CardContent>
    </Card>
  )
}
```

### Creating Data

```typescript
import { useMutation } from '@tanstack/react-query'
import { useInvalidateCache } from '@/hooks/useCache'

function CreateCustomer({ companyId }) {
  const { invalidateCustomers } = useInvalidateCache()
  
  const mutation = useMutation({
    mutationFn: createCustomer,
    onSuccess: () => {
      invalidateCustomers(companyId)
      toast.success('Customer created successfully')
    },
    onError: (error) => {
      toast.error('Failed to create customer')
    }
  })
  
  return <CustomerForm onSubmit={mutation.mutate} />
}
```

### Updating Data

```typescript
import { useMutation } from '@tanstack/react-query'
import { useInvalidateCache } from '@/hooks/useCache'

function UpdateProduct({ productId, companyId }) {
  const { invalidateProducts } = useInvalidateCache()
  
  const mutation = useMutation({
    mutationFn: (updates) => updateProduct(productId, updates),
    onSuccess: () => {
      invalidateProducts(companyId, productId)
      toast.success('Product updated successfully')
    }
  })
  
  return <ProductForm onSubmit={mutation.mutate} />
}
```

### Deleting Data

```typescript
import { useMutation } from '@tanstack/react-query'
import { useInvalidateCache } from '@/hooks/useCache'

function DeleteProduct({ productId, companyId }) {
  const { invalidateProducts } = useInvalidateCache()
  
  const mutation = useMutation({
    mutationFn: () => deleteProduct(productId),
    onSuccess: () => {
      invalidateProducts(companyId)
      toast.success('Product deleted successfully')
    }
  })
  
  return (
    <Button 
      onClick={() => {
        if (confirm('Are you sure?')) {
          mutation.mutate()
        }
      }}
      disabled={mutation.isLoading}
    >
      Delete
    </Button>
  )
}
```

### Real-time Dashboard

```typescript
import { useDashboard } from '@/hooks/useCache'

function SalesDashboard({ companyId }) {
  const { data, isLoading } = useDashboard('sales', companyId, 'today')
  
  // Data automatically refetches every minute
  
  if (isLoading) return <DashboardSkeleton />
  
  return (
    <Grid container spacing={3}>
      <Grid item xs={12} md={3}>
        <MetricCard 
          title="Total Sales" 
          value={data.totalSales} 
        />
      </Grid>
      {/* More metrics */}
    </Grid>
  )
}
```

## Cache Invalidation Patterns

### After Creating

```typescript
// Invalidate list cache
invalidateProducts(companyId)
invalidateCustomers(companyId)
invalidateSalesOrders(companyId)
```

### After Updating

```typescript
// Invalidate both item and list cache
invalidateProducts(companyId, productId)
invalidateCustomers(companyId, customerId)
```

### After Deleting

```typescript
// Invalidate list cache
invalidateProducts(companyId)
```

### Related Data

```typescript
// When creating a sales order
invalidateSalesOrders(companyId, orderId)
invalidateInventory(companyId) // Stock reserved
invalidateDashboards(companyId) // Update metrics

// When receiving goods
invalidatePurchaseOrders(companyId, orderId)
invalidateInventory(companyId) // Stock increased
invalidateSuppliers(companyId, supplierId) // Performance updated
```

## Monitoring Cache

### View Cache Statistics

Navigate to `/settings/cache-monitor` to see:
- Total queries in cache
- Active queries
- Stale queries
- Cache size
- Health score

### Clear Cache

```typescript
import { getCacheInvalidator } from '@/lib/services/cache'

const invalidator = getCacheInvalidator()

// Clear all caches
await invalidator.clearAll()

// Clear specific cache
await invalidator.invalidateProducts(companyId)
```

## Development Tools

React Query Devtools are automatically enabled in development mode:

1. Look for the React Query icon in the bottom-right corner
2. Click to open the devtools panel
3. View all queries, their state, and data
4. Manually refetch or invalidate queries
5. Monitor query timeline

## Performance Tips

### 1. Use Appropriate Stale Times

```typescript
// Static data (settings, roles) - 1 hour
staleTime: CACHE_CONFIG.STALE_TIME.STATIC

// Reference data (products, customers) - 30 minutes
staleTime: CACHE_CONFIG.STALE_TIME.REFERENCE

// Transactional data (orders) - 5 minutes
staleTime: CACHE_CONFIG.STALE_TIME.TRANSACTIONAL

// Real-time data (dashboards) - 30 seconds
staleTime: CACHE_CONFIG.STALE_TIME.REALTIME
```

### 2. Prefetch on Hover

```typescript
import { useQueryClient } from '@tanstack/react-query'
import { cacheKeys } from '@/lib/services/cache'

function ProductListItem({ product }) {
  const queryClient = useQueryClient()
  
  return (
    <ListItem
      onMouseEnter={() => {
        // Prefetch product details
        queryClient.prefetchQuery({
          queryKey: cacheKeys.product(product.id),
        })
      }}
    >
      {product.name}
    </ListItem>
  )
}
```

### 3. Warm Cache on Login

```typescript
import { getCacheWarmer } from '@/lib/services/cache'

async function onLogin(companyId, userId) {
  const warmer = getCacheWarmer()
  
  // Prefetch common data
  await warmer.warmCompanyCache(companyId, userId)
}
```

## Troubleshooting

### Data Not Updating

**Problem:** Cache shows old data after mutation

**Solution:** Ensure cache invalidation is called:
```typescript
onSuccess: () => {
  invalidateProducts(companyId, productId)
}
```

### Too Many Requests

**Problem:** API called too frequently

**Solution:** Increase stale time:
```typescript
staleTime: CACHE_CONFIG.STALE_TIME.REFERENCE // 30 minutes
```

### Stale Data

**Problem:** Data is outdated

**Solution:** Reduce stale time or add refetch interval:
```typescript
staleTime: CACHE_CONFIG.STALE_TIME.REALTIME, // 30 seconds
refetchInterval: 60000, // Refetch every minute
```

## Next Steps

1. Read the full [Caching Strategy Guide](./CACHING_STRATEGY_GUIDE.md)
2. Explore cache keys in `lib/services/cache.ts`
3. Add custom hooks in `hooks/useCache.ts`
4. Monitor cache health at `/settings/cache-monitor`
5. Review React Query documentation: https://tanstack.com/query/latest

## Support

For issues or questions:
1. Check React Query Devtools
2. Review cache statistics
3. Check console for errors
4. Refer to the full documentation
