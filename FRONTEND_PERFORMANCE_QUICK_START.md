# Frontend Performance Quick Start

## Quick Implementation Guide

This guide shows you how to quickly implement performance optimizations in your pages.

## 1. Optimize a List Page

### Before (Slow)

```typescript
'use client'

import { useState, useEffect } from 'react'
import { DataGrid } from '@mui/x-data-grid'

export default function ProductsPage() {
  const [products, setProducts] = useState([])
  
  useEffect(() => {
    // Loads ALL products at once
    fetch('/api/products')
      .then(res => res.json())
      .then(setProducts)
  }, [])
  
  return (
    <DataGrid
      rows={products}
      columns={columns}
      // Renders all 10,000 rows
    />
  )
}
```

### After (Fast)

```typescript
'use client'

import { Suspense } from 'react'
import { DataTableWithPagination } from '@/components/common/DataTableWithPagination'
import { usePagination } from '@/hooks/usePagination'
import { DynamicDataGrid } from '@/lib/utils/dynamic-imports'

export default function ProductsPage() {
  const pagination = usePagination({
    initialRowsPerPage: 25,
  })
  
  const { data, loading } = useProducts(pagination.getQueryParams())
  
  return (
    <DataTableWithPagination
      columns={columns}
      data={data.items}
      totalCount={data.totalCount}
      loading={loading}
      page={pagination.page}
      rowsPerPage={pagination.rowsPerPage}
      onPageChange={pagination.handlePageChange}
      onRowsPerPageChange={pagination.handleRowsPerPageChange}
      onSearchChange={pagination.handleSearchChange}
      rowKey="id"
    />
  )
}
```

**Improvements:**
- ✅ Server-side pagination (loads 25 items instead of 10,000)
- ✅ Debounced search
- ✅ Sorting support
- ✅ Loading states

---

## 2. Optimize Image-Heavy Pages

### Before (Slow)

```typescript
export default function ProductGallery({ products }) {
  return (
    <Grid container spacing={2}>
      {products.map(product => (
        <Grid item xs={12} sm={6} md={4} key={product.id}>
          <Card>
            <img 
              src={product.imageUrl} 
              alt={product.name}
              style={{ width: '100%' }}
            />
            <CardContent>
              <Typography>{product.name}</Typography>
            </CardContent>
          </Card>
        </Grid>
      ))}
    </Grid>
  )
}
```

### After (Fast)

```typescript
import { LazyImage } from '@/components/common/LazyImage'
import { VirtualGrid } from '@/components/common/VirtualList'

export default function ProductGallery({ products }) {
  return (
    <VirtualGrid
      items={products}
      itemWidth={300}
      itemHeight={400}
      containerWidth={1200}
      containerHeight={800}
      gap={16}
      renderItem={(product) => (
        <Card>
          <LazyImage
            src={product.imageUrl}
            alt={product.name}
            width={300}
            height={200}
            placeholder="/placeholder.png"
            objectFit="cover"
          />
          <CardContent>
            <Typography>{product.name}</Typography>
          </CardContent>
        </Card>
      )}
    />
  )
}
```

**Improvements:**
- ✅ Virtual scrolling (renders only visible items)
- ✅ Lazy image loading (loads images as they enter viewport)
- ✅ Placeholder images
- ✅ Optimized for large catalogs

---

## 3. Optimize Heavy Components

### Before (Slow)

```typescript
import { LineChart } from 'recharts'
import { DataGrid } from '@mui/x-data-grid'
import PDFViewer from '@/components/PDFViewer'

export default function ReportsPage() {
  return (
    <>
      <LineChart data={salesData} />
      <DataGrid rows={rows} columns={columns} />
      <PDFViewer url={reportUrl} />
    </>
  )
}
```

### After (Fast)

```typescript
import { Suspense } from 'react'
import { CircularProgress } from '@mui/material'
import {
  DynamicLineChart,
  DynamicDataGrid,
  DynamicPDFViewer,
} from '@/lib/utils/dynamic-imports'

export default function ReportsPage() {
  return (
    <>
      <Suspense fallback={<CircularProgress />}>
        <DynamicLineChart data={salesData} />
      </Suspense>
      
      <Suspense fallback={<CircularProgress />}>
        <DynamicDataGrid rows={rows} columns={columns} />
      </Suspense>
      
      <Suspense fallback={<CircularProgress />}>
        <DynamicPDFViewer url={reportUrl} />
      </Suspense>
    </>
  )
}
```

**Improvements:**
- ✅ Code splitting (loads components only when needed)
- ✅ Smaller initial bundle
- ✅ Faster page load
- ✅ Loading states

---

## 4. Optimize Search

### Before (Slow)

```typescript
export default function SearchPage() {
  const [search, setSearch] = useState('')
  const [results, setResults] = useState([])
  
  const handleSearch = (e) => {
    const value = e.target.value
    setSearch(value)
    
    // API call on every keystroke!
    fetch(`/api/search?q=${value}`)
      .then(res => res.json())
      .then(setResults)
  }
  
  return (
    <TextField
      value={search}
      onChange={handleSearch}
      placeholder="Search..."
    />
  )
}
```

### After (Fast)

```typescript
import { useMemo } from 'react'
import { debounce } from '@/lib/utils/performance'

export default function SearchPage() {
  const [search, setSearch] = useState('')
  const [results, setResults] = useState([])
  
  const debouncedSearch = useMemo(
    () => debounce((value: string) => {
      fetch(`/api/search?q=${value}`)
        .then(res => res.json())
        .then(setResults)
    }, 500),
    []
  )
  
  const handleSearch = (e) => {
    const value = e.target.value
    setSearch(value)
    debouncedSearch(value)
  }
  
  return (
    <TextField
      value={search}
      onChange={handleSearch}
      placeholder="Search..."
    />
  )
}
```

**Improvements:**
- ✅ Debounced search (waits 500ms after typing stops)
- ✅ Reduces API calls by 90%+
- ✅ Better user experience

---

## 5. Optimize Re-renders

### Before (Slow)

```typescript
export default function ProductCard({ product, onUpdate }) {
  // Re-renders on every parent update
  return (
    <Card>
      <Typography>{product.name}</Typography>
      <Button onClick={() => onUpdate(product.id)}>
        Update
      </Button>
    </Card>
  )
}
```

### After (Fast)

```typescript
import { memo, useCallback } from 'react'

const ProductCard = memo(function ProductCard({ product, onUpdate }) {
  const handleUpdate = useCallback(() => {
    onUpdate(product.id)
  }, [product.id, onUpdate])
  
  return (
    <Card>
      <Typography>{product.name}</Typography>
      <Button onClick={handleUpdate}>
        Update
      </Button>
    </Card>
  )
})

export default ProductCard
```

**Improvements:**
- ✅ Memoized component (only re-renders when props change)
- ✅ Stable callback reference
- ✅ Better performance with many items

---

## 6. Add Performance Monitoring

### Development Only

```typescript
// app/layout.tsx
import { PerformanceMonitor } from '@/components/common/PerformanceMonitor'

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        {children}
        {/* Shows FPS, memory, load time in development */}
        <PerformanceMonitor />
      </body>
    </html>
  )
}
```

---

## Common Patterns

### Pattern 1: Lazy Load Modal Content

```typescript
import { useState, Suspense } from 'react'
import { DynamicPDFViewer } from '@/lib/utils/dynamic-imports'

function InvoiceButton({ invoiceId }) {
  const [open, setOpen] = useState(false)
  
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        View Invoice
      </Button>
      
      <Dialog open={open} onClose={() => setOpen(false)}>
        {open && (
          <Suspense fallback={<CircularProgress />}>
            <DynamicPDFViewer url={`/api/invoices/${invoiceId}/pdf`} />
          </Suspense>
        )}
      </Dialog>
    </>
  )
}
```

### Pattern 2: Preload on Hover

```typescript
import { preloadRouteComponents } from '@/lib/utils/dynamic-imports'

<Link
  href="/reports"
  onMouseEnter={() => preloadRouteComponents('/reports')}
>
  Reports
</Link>
```

### Pattern 3: Virtual Scrolling with Infinite Load

```typescript
import { VirtualList } from '@/components/common/VirtualList'

function TransactionList() {
  const [transactions, setTransactions] = useState([])
  const [hasMore, setHasMore] = useState(true)
  
  const loadMore = async () => {
    if (!hasMore) return
    
    const newTransactions = await fetchTransactions(transactions.length)
    setTransactions([...transactions, ...newTransactions])
    setHasMore(newTransactions.length > 0)
  }
  
  return (
    <VirtualList
      items={transactions}
      itemHeight={60}
      containerHeight={600}
      renderItem={(transaction) => (
        <TransactionRow transaction={transaction} />
      )}
      onEndReached={loadMore}
      endReachedThreshold={0.8}
    />
  )
}
```

---

## Checklist

Use this checklist when optimizing a page:

### Initial Load
- [ ] Bundle size < 200KB (check with `npm run build`)
- [ ] Use dynamic imports for heavy components
- [ ] Optimize images (WebP/AVIF format)
- [ ] Enable compression

### Lists & Tables
- [ ] Use pagination for > 100 items
- [ ] Use virtual scrolling for > 1000 items
- [ ] Debounce search input
- [ ] Server-side sorting and filtering

### Images
- [ ] Use LazyImage component
- [ ] Provide placeholder images
- [ ] Use appropriate image sizes
- [ ] Enable Next.js image optimization

### Components
- [ ] Use React.memo for expensive components
- [ ] Use useCallback for event handlers
- [ ] Use useMemo for expensive calculations
- [ ] Avoid inline object/array creation in render

### Monitoring
- [ ] Add PerformanceMonitor in development
- [ ] Test with production build
- [ ] Check Lighthouse score
- [ ] Monitor bundle size

---

## Quick Wins

### 1. Enable Next.js Image Optimization

```typescript
// ❌ Before
<img src="/product.jpg" alt="Product" />

// ✅ After
import Image from 'next/image'
<Image src="/product.jpg" alt="Product" width={300} height={300} />
```

### 2. Use Dynamic Imports

```typescript
// ❌ Before
import HeavyComponent from './HeavyComponent'

// ✅ After
const HeavyComponent = dynamic(() => import('./HeavyComponent'))
```

### 3. Add Pagination

```typescript
// ❌ Before
const { data } = await supabase.from('products').select('*')

// ✅ After
const { data } = await supabase
  .from('products')
  .select('*')
  .range(0, 24) // First 25 items
```

### 4. Debounce Search

```typescript
// ❌ Before
onChange={(e) => search(e.target.value)}

// ✅ After
const debouncedSearch = debounce(search, 500)
onChange={(e) => debouncedSearch(e.target.value)}
```

### 5. Memoize Components

```typescript
// ❌ Before
function ListItem({ item }) { ... }

// ✅ After
const ListItem = memo(function ListItem({ item }) { ... })
```

---

## Testing Performance

### 1. Build and Test

```bash
npm run build
npm start
```

### 2. Check Bundle Size

Look for large chunks in build output:

```
Route (app)                              Size     First Load JS
┌ ○ /                                    1.2 kB         100 kB
├ ○ /dashboard                           5.4 kB         150 kB
└ ○ /reports                             45 kB          200 kB  ⚠️ Large!
```

### 3. Run Lighthouse

1. Open Chrome DevTools
2. Go to Lighthouse tab
3. Run audit
4. Target scores:
   - Performance: > 90
   - Accessibility: > 90
   - Best Practices: > 90

---

## Need Help?

- Check the full guide: `FRONTEND_PERFORMANCE_GUIDE.md`
- Review examples in `lib/utils/dynamic-imports.ts`
- Use the PerformanceMonitor component in development
- Test with production build before deploying

---

## Summary

Key optimizations to implement:

1. **Code Splitting**: Use dynamic imports for heavy components
2. **Virtual Scrolling**: For lists with 100+ items
3. **Lazy Loading**: For images and media
4. **Pagination**: For large datasets
5. **Debouncing**: For search and input handlers
6. **Memoization**: For expensive components and calculations

These optimizations will significantly improve your application's performance!
