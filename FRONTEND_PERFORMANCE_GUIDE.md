# Frontend Performance Optimization Guide

## Overview

This guide covers the frontend performance optimizations implemented in the ERP system to ensure fast load times, smooth interactions, and efficient resource usage.

## Table of Contents

1. [Code Splitting](#code-splitting)
2. [Dynamic Imports](#dynamic-imports)
3. [Virtual Scrolling](#virtual-scrolling)
4. [Image Lazy Loading](#image-lazy-loading)
5. [Pagination](#pagination)
6. [Bundle Optimization](#bundle-optimization)
7. [Performance Monitoring](#performance-monitoring)
8. [Best Practices](#best-practices)

---

## Code Splitting

### Overview

Code splitting breaks down the application bundle into smaller chunks that can be loaded on demand, reducing initial load time.

### Implementation

#### Route-Based Code Splitting

Next.js automatically code-splits by route. Each page in the `app` directory is a separate chunk.

```typescript
// Automatic code splitting - no configuration needed
// app/dashboard/page.tsx
export default function DashboardPage() {
  return <div>Dashboard</div>
}
```

#### Component-Based Code Splitting

Use dynamic imports for heavy components:

```typescript
import { lazyWithRetry } from '@/lib/utils/performance'

// Lazy load heavy chart component
const LineChart = lazyWithRetry(() => import('@/components/charts/LineChart'))

function Dashboard() {
  return (
    <Suspense fallback={<CircularProgress />}>
      <LineChart data={data} />
    </Suspense>
  )
}
```

### Centralized Dynamic Imports

Use the centralized dynamic imports from `lib/utils/dynamic-imports.ts`:

```typescript
import { DynamicLineChart, DynamicDataGrid } from '@/lib/utils/dynamic-imports'

function ReportsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <DynamicLineChart data={salesData} />
      <DynamicDataGrid rows={rows} columns={columns} />
    </Suspense>
  )
}
```

### Preloading Components

Preload components that will likely be needed:

```typescript
import { preloadRouteComponents } from '@/lib/utils/dynamic-imports'

// Preload when user hovers over navigation link
<Link 
  href="/dashboard"
  onMouseEnter={() => preloadRouteComponents('/dashboard')}
>
  Dashboard
</Link>
```

---

## Dynamic Imports

### When to Use Dynamic Imports

Use dynamic imports for:

- Heavy third-party libraries (charts, PDF viewers, Excel exporters)
- Components with large dependencies
- Features used by a subset of users
- Camera/media components
- Rich text editors

### Example: PDF Viewer

```typescript
import { DynamicPDFViewer } from '@/lib/utils/dynamic-imports'

function InvoicePage() {
  const [showPDF, setShowPDF] = useState(false)
  
  return (
    <>
      <Button onClick={() => setShowPDF(true)}>View PDF</Button>
      
      {showPDF && (
        <Suspense fallback={<CircularProgress />}>
          <DynamicPDFViewer url={pdfUrl} />
        </Suspense>
      )}
    </>
  )
}
```

### Retry Logic

The `lazyWithRetry` utility automatically retries failed imports:

```typescript
// Automatically retries 3 times with 1 second delay
const HeavyComponent = lazyWithRetry(
  () => import('./HeavyComponent'),
  3 // number of retries
)
```

---

## Virtual Scrolling

### Overview

Virtual scrolling renders only visible items in large lists, dramatically improving performance for datasets with thousands of items.

### VirtualList Component

```typescript
import { VirtualList } from '@/components/common/VirtualList'

function ProductList({ products }: { products: Product[] }) {
  return (
    <VirtualList
      items={products}
      itemHeight={80}
      containerHeight={600}
      renderItem={(product, index) => (
        <ProductCard key={product.id} product={product} />
      )}
      onEndReached={() => loadMoreProducts()}
      endReachedThreshold={0.8}
    />
  )
}
```

### VirtualGrid Component

For grid layouts:

```typescript
import { VirtualGrid } from '@/components/common/VirtualList'

function ProductGrid({ products }: { products: Product[] }) {
  return (
    <VirtualGrid
      items={products}
      itemWidth={200}
      itemHeight={250}
      containerWidth={1200}
      containerHeight={600}
      gap={16}
      renderItem={(product) => (
        <ProductCard product={product} />
      )}
    />
  )
}
```

### When to Use Virtual Scrolling

- Lists with 100+ items
- Product catalogs
- Transaction histories
- Log viewers
- Any scrollable content with many items

---

## Image Lazy Loading

### LazyImage Component

```typescript
import { LazyImage } from '@/components/common/LazyImage'

function ProductCard({ product }: { product: Product }) {
  return (
    <Card>
      <LazyImage
        src={product.imageUrl}
        alt={product.name}
        width={200}
        height={200}
        placeholder="/placeholder.png"
        blurDataURL={product.thumbnailUrl}
        objectFit="cover"
      />
      <CardContent>
        <Typography>{product.name}</Typography>
      </CardContent>
    </Card>
  )
}
```

### Features

- **Intersection Observer**: Only loads images when they enter viewport
- **Progressive Loading**: Shows blur placeholder while loading
- **Error Handling**: Falls back to placeholder on error
- **Priority Loading**: Skip lazy loading for above-the-fold images

### Priority Images

For images that should load immediately:

```typescript
<LazyImage
  src={heroImage}
  alt="Hero"
  priority={true} // Loads immediately
/>
```

### Background Images

```typescript
import { LazyBackgroundImage } from '@/components/common/LazyImage'

<LazyBackgroundImage
  src={bannerUrl}
  height={400}
  blurDataURL={thumbnailUrl}
>
  <Box sx={{ p: 4 }}>
    <Typography variant="h2">Welcome</Typography>
  </Box>
</LazyBackgroundImage>
```

---

## Pagination

### Server-Side Pagination

For large datasets, use server-side pagination:

```typescript
import { DataTableWithPagination } from '@/components/common/DataTableWithPagination'
import { usePagination } from '@/hooks/usePagination'

function OrdersPage() {
  const pagination = usePagination({
    initialRowsPerPage: 25,
    initialOrderBy: 'created_at',
    initialOrder: 'desc',
  })
  
  const { data, loading } = useOrders(pagination.getQueryParams())
  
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
      onSortChange={pagination.handleSortChange}
      onSearchChange={pagination.handleSearchChange}
      rowKey="id"
    />
  )
}
```

### Client-Side Pagination

For smaller datasets that fit in memory:

```typescript
import { useClientPagination } from '@/hooks/usePagination'

function ProductsPage({ products }: { products: Product[] }) {
  const {
    data,
    totalCount,
    page,
    rowsPerPage,
    handlePageChange,
    handleRowsPerPageChange,
    handleSearchChange,
  } = useClientPagination({
    data: products,
    initialRowsPerPage: 25,
    filterFn: (product, search) =>
      product.name.toLowerCase().includes(search.toLowerCase()),
    sortFn: (a, b, orderBy, order) => {
      const aVal = a[orderBy]
      const bVal = b[orderBy]
      return order === 'asc' ? aVal - bVal : bVal - aVal
    },
  })
  
  return (
    <DataTableWithPagination
      columns={columns}
      data={data}
      totalCount={totalCount}
      page={page}
      rowsPerPage={rowsPerPage}
      onPageChange={handlePageChange}
      onRowsPerPageChange={handleRowsPerPageChange}
      onSearchChange={handleSearchChange}
      rowKey="id"
    />
  )
}
```

### Debounced Search

Search is automatically debounced (500ms) to reduce API calls:

```typescript
// Search triggers after user stops typing for 500ms
<DataTableWithPagination
  onSearchChange={(search) => {
    // This is called after 500ms of no typing
    fetchData({ search })
  }}
/>
```

---

## Bundle Optimization

### Next.js Configuration

The `next.config.js` includes several optimizations:

#### Image Optimization

```javascript
images: {
  formats: ['image/avif', 'image/webp'],
  minimumCacheTTL: 60,
  deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
}
```

#### Package Import Optimization

```javascript
experimental: {
  optimizePackageImports: [
    '@mui/material',
    '@mui/icons-material',
    'recharts',
    'date-fns',
  ],
}
```

#### Webpack Optimizations

- **Tree Shaking**: Removes unused code
- **Code Splitting**: Splits vendor, common, and framework code
- **Chunk Optimization**: Creates separate chunks for MUI and Recharts

### Import Optimization

#### Material-UI Icons

Import icons individually:

```typescript
// ❌ Bad - imports entire icon library
import { Add, Delete, Edit } from '@mui/icons-material'

// ✅ Good - imports only needed icons
import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
```

#### Date-fns

Import functions individually:

```typescript
// ❌ Bad
import * as dateFns from 'date-fns'

// ✅ Good
import { format, parseISO, addDays } from 'date-fns'
```

#### Lodash

Use lodash-es for tree shaking:

```typescript
// ❌ Bad
import _ from 'lodash'

// ✅ Good
import debounce from 'lodash-es/debounce'
import throttle from 'lodash-es/throttle'
```

---

## Performance Monitoring

### Development Monitor

Add the performance monitor in development:

```typescript
// app/layout.tsx
import { PerformanceMonitor } from '@/components/common/PerformanceMonitor'

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        {children}
        <PerformanceMonitor />
      </body>
    </html>
  )
}
```

### Performance Marks

Track custom performance metrics:

```typescript
import { performanceMark, performanceMeasure } from '@/lib/utils/performance'

function DataProcessor() {
  const processData = async () => {
    performanceMark('data-processing-start')
    
    // Process data
    await heavyOperation()
    
    performanceMark('data-processing-end')
    
    const duration = performanceMeasure(
      'data-processing',
      'data-processing-start',
      'data-processing-end'
    )
    
    console.log(`Processing took ${duration}ms`)
  }
  
  return <Button onClick={processData}>Process</Button>
}
```

### Component Render Tracking

Track component renders in development:

```typescript
import { withRenderTracking } from '@/components/common/PerformanceMonitor'

const HeavyComponent = withRenderTracking(
  function HeavyComponent({ data }) {
    // Component logic
    return <div>{data}</div>
  },
  'HeavyComponent'
)
```

### Memory Usage

Monitor memory usage:

```typescript
import { getMemoryUsage } from '@/lib/utils/performance'

const memory = getMemoryUsage()
console.log('Memory:', memory)
// Output: { usedJSHeapSize: '45.2 MB', totalJSHeapSize: '60.5 MB', ... }
```

---

## Best Practices

### 1. Optimize Initial Load

- Keep initial bundle under 200KB (gzipped)
- Use code splitting for routes
- Lazy load heavy components
- Optimize images (WebP, AVIF)
- Enable compression

### 2. Reduce Re-renders

```typescript
// Use React.memo for expensive components
const ExpensiveComponent = React.memo(function ExpensiveComponent({ data }) {
  return <div>{/* Complex rendering */}</div>
})

// Use useCallback for event handlers
const handleClick = useCallback(() => {
  // Handler logic
}, [dependencies])

// Use useMemo for expensive calculations
const processedData = useMemo(() => {
  return expensiveCalculation(data)
}, [data])
```

### 3. Debounce and Throttle

```typescript
import { debounce, throttle } from '@/lib/utils/performance'

// Debounce search input
const debouncedSearch = debounce((value) => {
  fetchResults(value)
}, 500)

// Throttle scroll handler
const throttledScroll = throttle(() => {
  updateScrollPosition()
}, 100)
```

### 4. Virtual Scrolling for Large Lists

Use virtual scrolling for lists with 100+ items:

```typescript
// ❌ Bad - renders all 10,000 items
{products.map(product => <ProductCard key={product.id} product={product} />)}

// ✅ Good - renders only visible items
<VirtualList
  items={products}
  itemHeight={80}
  containerHeight={600}
  renderItem={(product) => <ProductCard product={product} />}
/>
```

### 5. Lazy Load Images

```typescript
// ❌ Bad - loads all images immediately
<img src={product.imageUrl} alt={product.name} />

// ✅ Good - loads images as they enter viewport
<LazyImage
  src={product.imageUrl}
  alt={product.name}
  placeholder="/placeholder.png"
/>
```

### 6. Server-Side Pagination

```typescript
// ❌ Bad - loads all 10,000 records
const { data } = await supabase.from('products').select('*')

// ✅ Good - loads 25 records per page
const { data } = await supabase
  .from('products')
  .select('*', { count: 'exact' })
  .range(offset, offset + limit - 1)
```

### 7. Optimize Bundle Size

- Use dynamic imports for heavy libraries
- Import only what you need
- Enable tree shaking
- Analyze bundle with `npm run build`

### 8. Use Production Build

Always test with production build:

```bash
npm run build
npm start
```

Development mode is slower due to:
- Hot module replacement
- Source maps
- Development warnings
- No minification

---

## Performance Targets

### Load Time
- **First Contentful Paint (FCP)**: < 1.8s
- **Largest Contentful Paint (LCP)**: < 2.5s
- **Time to Interactive (TTI)**: < 3.8s

### Runtime Performance
- **Frame Rate**: 60 FPS
- **Input Delay**: < 100ms
- **Memory Usage**: < 100MB for typical session

### Bundle Size
- **Initial Bundle**: < 200KB (gzipped)
- **Total Bundle**: < 1MB (gzipped)
- **Vendor Chunk**: < 150KB (gzipped)

---

## Troubleshooting

### Slow Page Load

1. Check bundle size: `npm run build`
2. Identify large chunks in build output
3. Use dynamic imports for heavy components
4. Optimize images

### High Memory Usage

1. Check for memory leaks with Chrome DevTools
2. Clean up event listeners in useEffect
3. Avoid storing large objects in state
4. Use pagination for large datasets

### Slow Rendering

1. Use React DevTools Profiler
2. Identify components with many re-renders
3. Use React.memo, useCallback, useMemo
4. Implement virtual scrolling for large lists

### Large Bundle Size

1. Analyze bundle: `npm run build`
2. Check for duplicate dependencies
3. Use dynamic imports
4. Optimize imports (individual vs. barrel)

---

## Tools

### Development
- **React DevTools**: Component profiling
- **Chrome DevTools**: Performance, Memory, Network
- **Performance Monitor**: Built-in development tool

### Build Analysis
- **Next.js Build Output**: Shows chunk sizes
- **Webpack Bundle Analyzer**: Visual bundle analysis

### Testing
- **Lighthouse**: Performance audits
- **WebPageTest**: Real-world performance testing
- **Chrome User Experience Report**: Field data

---

## Additional Resources

- [Next.js Performance](https://nextjs.org/docs/app/building-your-application/optimizing)
- [React Performance](https://react.dev/learn/render-and-commit)
- [Web Vitals](https://web.dev/vitals/)
- [MDN Performance](https://developer.mozilla.org/en-US/docs/Web/Performance)

---

## Summary

This guide covers the essential frontend performance optimizations implemented in the ERP system. By following these practices and using the provided utilities, you can ensure the application remains fast and responsive even as it grows in complexity and data volume.

Key takeaways:
- Use code splitting and dynamic imports for heavy components
- Implement virtual scrolling for large lists
- Lazy load images and media
- Use server-side pagination for large datasets
- Monitor performance in development
- Follow best practices for React optimization
