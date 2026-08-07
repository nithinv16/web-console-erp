# CDN Quick Reference

Quick reference for CDN utilities and components.

## Import Statements

```typescript
// Core utilities
import { 
  getCDNUrl, 
  getOptimizedImageUrl, 
  generateSrcSet,
  getCacheControlHeader,
  getImageWithPreset,
  IMAGE_PRESETS 
} from '@/lib/utils/cdn'

// CDN Manager
import { cdnManager } from '@/lib/services/cdn-manager'

// Components
import OptimizedImage, {
  OptimizedAvatar,
  OptimizedProductImage,
  OptimizedHeroImage
} from '@/components/common/OptimizedImage'
```

## Common Functions

### Get CDN URL

```typescript
// Basic
const url = getCDNUrl('/images/logo.png')

// Without version
const url = getCDNUrl('/images/logo.png', { version: false })

// With optimization
const url = getCDNUrl('/images/product.jpg', {
  width: 800,
  quality: 80,
  format: 'webp'
})
```

### Optimize Image

```typescript
// Basic optimization
const url = getOptimizedImageUrl('/images/product.jpg', {
  width: 800,
  quality: 80
})

// With format
const url = getOptimizedImageUrl('/images/product.jpg', {
  width: 800,
  quality: 80,
  format: 'webp'
})
```

### Use Preset

```typescript
const url = getImageWithPreset('/images/product.jpg', 'medium')
const url = getImageWithPreset('/images/hero.jpg', 'hero', 'webp')
```

### Generate Srcset

```typescript
const srcset = generateSrcSet('/images/hero.jpg')
const srcset = generateSrcSet('/images/hero.jpg', [640, 1080, 1920])
const srcset = generateSrcSet('/images/hero.jpg', [640, 1080], {
  quality: 80,
  format: 'webp'
})
```

## React Components

### Basic Image

```tsx
<OptimizedImage
  src="/images/product.jpg"
  alt="Product"
  preset="medium"
/>
```

### Product Image

```tsx
<OptimizedProductImage
  src="/images/product.jpg"
  alt="Product Name"
  variant="card"  // or "detail"
/>
```

### Avatar

```tsx
<OptimizedAvatar
  src="/images/avatar.jpg"
  alt="User Name"
  size={128}
/>
```

### Hero Image

```tsx
<OptimizedHeroImage
  src="/images/hero.jpg"
  alt="Hero Banner"
/>
```

### With Custom Props

```tsx
<OptimizedImage
  src="/images/product.jpg"
  alt="Product"
  width={600}
  height={400}
  quality={85}
  showSkeleton={true}
  fallbackSrc="/images/placeholder.png"
  priority={false}
  loading="lazy"
/>
```

## CDN Manager

### Upload File

```typescript
const file = event.target.files[0]
const asset = await cdnManager.uploadAsset(file, {
  bucket: 'assets',
  folder: 'products',
  optimize: true
})
console.log(asset.cdnUrl)
```

### Upload Multiple

```typescript
const files = Array.from(event.target.files)
const assets = await cdnManager.uploadMultipleAssets(files, {
  folder: 'products'
})
```

### Delete Asset

```typescript
await cdnManager.deleteAsset('products/image.jpg', 'assets')
```

### List Assets

```typescript
const assets = await cdnManager.listAssets('products', 'assets')
```

### Purge Cache

```typescript
await cdnManager.purgeCDNCache([
  '/images/product.jpg',
  '/images/banner.png'
])
```

## Image Presets

| Preset | Width | Height | Quality |
|--------|-------|--------|---------|
| thumbnail | 150 | 150 | 80 |
| small | 300 | - | 80 |
| medium | 600 | - | 75 |
| large | 1200 | - | 75 |
| hero | 1920 | - | 80 |
| avatar | 128 | 128 | 85 |
| productCard | 400 | 400 | 80 |
| productDetail | 800 | 800 | 85 |

## Cache Headers

```typescript
// Static assets (1 year)
const header = getCacheControlHeader('static')
// "public, max-age=31536000, immutable"

// Dynamic content (1 hour)
const header = getCacheControlHeader('dynamic')
// "public, max-age=3600, stale-while-revalidate=7200"

// API responses (5 minutes)
const header = getCacheControlHeader('api')
// "public, max-age=300, stale-while-revalidate=600"

// No cache
const header = getCacheControlHeader('html')
// "no-cache, no-store, must-revalidate"

// Custom duration
const header = getCacheControlHeader('custom', 7200)
// "public, max-age=7200, stale-while-revalidate=14400"
```

## Environment Variables

```env
# CDN URL
NEXT_PUBLIC_CDN_URL=https://cdn.yourdomain.com

# CDN Domain
NEXT_PUBLIC_CDN_DOMAIN=cdn.yourdomain.com

# Asset Version
NEXT_PUBLIC_ASSET_VERSION=v1

# Image Quality
NEXT_PUBLIC_IMAGE_QUALITY=75
```

## Next.js Image

```tsx
import Image from 'next/image'

// Automatically uses CDN
<Image
  src="/images/product.jpg"
  alt="Product"
  width={600}
  height={400}
  quality={75}
  priority={false}
  loading="lazy"
/>
```

## Common Patterns

### Responsive Image

```tsx
<OptimizedImage
  src="/images/hero.jpg"
  alt="Hero"
  fill
  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
  priority
/>
```

### Image with Fallback

```tsx
<OptimizedImage
  src="/images/product.jpg"
  alt="Product"
  preset="medium"
  fallbackSrc="/images/placeholder.png"
  onError={() => console.log('Image failed to load')}
/>
```

### Lazy Loaded Image

```tsx
<OptimizedImage
  src="/images/product.jpg"
  alt="Product"
  preset="medium"
  loading="lazy"
  showSkeleton={true}
/>
```

### Priority Image

```tsx
<OptimizedImage
  src="/images/hero.jpg"
  alt="Hero"
  preset="hero"
  priority
  loading="eager"
/>
```

## Troubleshooting

### Images not from CDN?
```typescript
// Check CDN URL
console.log(process.env.NEXT_PUBLIC_CDN_URL)

// Check generated URL
console.log(getCDNUrl('/images/test.jpg'))
```

### Cache not working?
```typescript
// Check cache header
console.log(getCacheControlHeader('static'))

// Update version
// In .env.local: NEXT_PUBLIC_ASSET_VERSION=v2
```

### TypeScript errors?
```bash
npm run build
```

## Performance Tips

1. Use appropriate presets
2. Enable lazy loading
3. Use WebP/AVIF formats
4. Implement responsive images
5. Preload critical assets
6. Monitor cache hit rates

## Best Practices

✅ Use `OptimizedImage` for all images
✅ Choose appropriate presets
✅ Enable lazy loading for below-fold
✅ Use priority for above-fold
✅ Provide alt text
✅ Use fallback images
✅ Version assets for cache busting
✅ Monitor CDN performance

❌ Don't use raw `<img>` tags
❌ Don't serve oversized images
❌ Don't skip lazy loading
❌ Don't forget alt text
❌ Don't ignore cache headers

## Links

- [Full Guide](./CDN_CONFIGURATION_GUIDE.md)
- [Quick Start](./CDN_QUICK_START.md)
- [Installation](./CDN_INSTALLATION.md)
- [Service Docs](./lib/services/CDN_SERVICE_README.md)
