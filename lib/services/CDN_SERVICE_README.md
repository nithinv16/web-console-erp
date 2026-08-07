# CDN Service Documentation

## Overview

The CDN (Content Delivery Network) service provides utilities for managing, optimizing, and delivering static assets through a CDN. It includes automatic image optimization, cache management, and asset versioning.

## Features

- ✅ **CDN URL Generation**: Automatic CDN URL generation for all assets
- ✅ **Image Optimization**: Resize, compress, and convert images on-the-fly
- ✅ **Asset Versioning**: Cache busting with version control
- ✅ **Cache Headers**: Intelligent caching strategies
- ✅ **Upload Management**: Upload and manage assets in Supabase Storage
- ✅ **Multiple Formats**: Support for WebP, AVIF, JPEG, PNG
- ✅ **Responsive Images**: Generate srcset for responsive images
- ✅ **React Components**: Pre-built optimized image components

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Application Layer                        │
│  React Components, Pages, API Routes                         │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      CDN Utilities                           │
│  getCDNUrl, getOptimizedImageUrl, generateSrcSet            │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    CDN Manager Service                       │
│  Upload, Delete, List, Purge Cache                          │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                   Storage & CDN Provider                     │
│  Supabase Storage, Cloudflare, AWS CloudFront, Vercel      │
└─────────────────────────────────────────────────────────────┘
```

## Files

### Core Utilities

- **`lib/utils/cdn.ts`**: Core CDN utilities
  - `getCDNUrl()`: Get CDN URL for any asset
  - `getOptimizedImageUrl()`: Get optimized image URL
  - `generateSrcSet()`: Generate responsive image srcset
  - `getCacheControlHeader()`: Get cache control headers
  - `IMAGE_PRESETS`: Predefined image optimization presets

- **`lib/utils/image-loader.ts`**: Custom Next.js image loader
  - Integrates with Next.js Image component
  - Automatic CDN URL generation
  - Image optimization parameters

### Services

- **`lib/services/cdn-manager.ts`**: CDN management service
  - `uploadAsset()`: Upload files to storage
  - `deleteAsset()`: Delete files from storage
  - `listAssets()`: List files in storage
  - `purgeCDNCache()`: Purge CDN cache

### Middleware

- **`lib/middleware/cache-headers.ts`**: Cache headers middleware
  - Automatic cache header setting
  - Route-based cache configuration
  - Security headers

### Components

- **`components/common/OptimizedImage.tsx`**: Optimized image components
  - `OptimizedImage`: General purpose optimized image
  - `OptimizedAvatar`: Avatar images
  - `OptimizedProductImage`: Product images
  - `OptimizedHeroImage`: Hero banner images

## Usage Examples

### Basic CDN URL

```typescript
import { getCDNUrl } from '@/lib/utils/cdn'

// Get CDN URL for any asset
const logoUrl = getCDNUrl('/images/logo.png')
// https://cdn.yourdomain.com/images/logo.png?v=v1

// Without version
const url = getCDNUrl('/images/logo.png', { version: false })
// https://cdn.yourdomain.com/images/logo.png
```

### Optimized Images

```typescript
import { getOptimizedImageUrl } from '@/lib/utils/cdn'

// Basic optimization
const url = getOptimizedImageUrl('/images/product.jpg', {
  width: 800,
  quality: 80
})

// With format conversion
const webpUrl = getOptimizedImageUrl('/images/product.jpg', {
  width: 800,
  quality: 80,
  format: 'webp'
})
```

### Image Presets

```typescript
import { getImageWithPreset, IMAGE_PRESETS } from '@/lib/utils/cdn'

// Use predefined presets
const thumbnailUrl = getImageWithPreset('/images/product.jpg', 'thumbnail')
const heroUrl = getImageWithPreset('/images/banner.jpg', 'hero')

// Available presets
console.log(IMAGE_PRESETS)
// {
//   thumbnail: { width: 150, height: 150, quality: 80 },
//   small: { width: 300, quality: 80 },
//   medium: { width: 600, quality: 75 },
//   large: { width: 1200, quality: 75 },
//   hero: { width: 1920, quality: 80 },
//   avatar: { width: 128, height: 128, quality: 85 },
//   productCard: { width: 400, height: 400, quality: 80 },
//   productDetail: { width: 800, height: 800, quality: 85 },
// }
```

### React Components

```tsx
import OptimizedImage from '@/components/common/OptimizedImage'
import { 
  OptimizedAvatar, 
  OptimizedProductImage, 
  OptimizedHeroImage 
} from '@/components/common/OptimizedImage'

// Basic optimized image
<OptimizedImage
  src="/images/product.jpg"
  alt="Product"
  preset="medium"
  showSkeleton={true}
/>

// Product image
<OptimizedProductImage
  src="/images/product.jpg"
  alt="Product Name"
  variant="card"
/>

// Avatar
<OptimizedAvatar
  src="/images/avatar.jpg"
  alt="User Name"
  size={128}
/>

// Hero image
<OptimizedHeroImage
  src="/images/hero.jpg"
  alt="Hero Banner"
/>
```

### Upload Assets

```typescript
import { cdnManager } from '@/lib/services/cdn-manager'

// Upload single file
const file = event.target.files[0]
const asset = await cdnManager.uploadAsset(file, {
  bucket: 'assets',
  folder: 'products',
  optimize: true
})

console.log(asset.cdnUrl) // CDN URL of uploaded file

// Upload multiple files
const files = Array.from(event.target.files)
const assets = await cdnManager.uploadMultipleAssets(files, {
  folder: 'products'
})
```

### Delete Assets

```typescript
import { cdnManager } from '@/lib/services/cdn-manager'

// Delete single asset
await cdnManager.deleteAsset('products/image.jpg', 'assets')

// List assets
const assets = await cdnManager.listAssets('products', 'assets')
console.log(assets)
```

### Cache Management

```typescript
import { getCacheControlHeader } from '@/lib/utils/cdn'

// Get cache header for different asset types
const staticHeader = getCacheControlHeader('static')
// "public, max-age=31536000, immutable"

const dynamicHeader = getCacheControlHeader('dynamic')
// "public, max-age=3600, stale-while-revalidate=7200"

const apiHeader = getCacheControlHeader('api')
// "public, max-age=300, stale-while-revalidate=600"

// Custom cache duration
const customHeader = getCacheControlHeader('custom', 7200)
// "public, max-age=7200, stale-while-revalidate=14400"
```

### Purge CDN Cache

```typescript
import { cdnManager } from '@/lib/services/cdn-manager'

// Purge specific files
await cdnManager.purgeCDNCache([
  '/images/product.jpg',
  '/images/banner.png'
])
```

### Responsive Images

```typescript
import { generateSrcSet } from '@/lib/utils/cdn'

// Generate srcset for responsive images
const srcset = generateSrcSet('/images/hero.jpg', [640, 1080, 1920], {
  quality: 80,
  format: 'webp'
})

// Use in img tag
<img
  src={getCDNUrl('/images/hero.jpg')}
  srcSet={srcset}
  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
  alt="Hero"
/>
```

## Configuration

### Environment Variables

```env
# CDN Base URL
NEXT_PUBLIC_CDN_URL=https://cdn.yourdomain.com

# CDN Domain
NEXT_PUBLIC_CDN_DOMAIN=cdn.yourdomain.com

# Asset Version
NEXT_PUBLIC_ASSET_VERSION=v1

# Image Quality
NEXT_PUBLIC_IMAGE_QUALITY=75
```

### Next.js Configuration

```javascript
// next.config.js
const nextConfig = {
  assetPrefix: process.env.NEXT_PUBLIC_CDN_URL || '',
  images: {
    loader: 'custom',
    loaderFile: './lib/utils/image-loader.ts',
  },
}
```

## API Reference

### getCDNUrl(path, options?)

Get CDN URL for an asset.

**Parameters:**
- `path` (string): Asset path
- `options` (object, optional):
  - `version` (boolean): Include version parameter (default: true)
  - `width` (number): Image width
  - `height` (number): Image height
  - `quality` (number): Image quality (1-100)
  - `format` ('webp' | 'avif' | 'jpeg' | 'png'): Image format

**Returns:** string - CDN URL

### getOptimizedImageUrl(src, options?)

Get optimized image URL.

**Parameters:**
- `src` (string): Image source path
- `options` (object, optional):
  - `width` (number): Image width
  - `height` (number): Image height
  - `quality` (number): Image quality (default: 75)
  - `format` ('webp' | 'avif' | 'jpeg' | 'png'): Image format

**Returns:** string - Optimized image URL

### generateSrcSet(src, widths?, options?)

Generate srcset for responsive images.

**Parameters:**
- `src` (string): Image source path
- `widths` (number[]): Array of widths (default: [640, 750, 828, 1080, 1200, 1920])
- `options` (object, optional):
  - `quality` (number): Image quality
  - `format` ('webp' | 'avif' | 'jpeg' | 'png'): Image format

**Returns:** string - srcset string

### getCacheControlHeader(type, customDuration?)

Get cache control header value.

**Parameters:**
- `type` ('static' | 'dynamic' | 'api' | 'html' | 'custom'): Asset type
- `customDuration` (number, optional): Custom cache duration in seconds

**Returns:** string - Cache-Control header value

## Best Practices

1. **Use Appropriate Presets**: Choose the right preset for your use case
2. **Enable Lazy Loading**: Use lazy loading for below-the-fold images
3. **Optimize Quality**: Balance quality and file size
4. **Version Assets**: Always version assets for cache busting
5. **Use Modern Formats**: Prefer WebP/AVIF for better compression
6. **Responsive Images**: Use srcset for responsive images
7. **Preload Critical Assets**: Preload fonts and hero images

## Performance

### Metrics

- **Image Load Time**: Reduced by 50-70% with CDN
- **Page Load Time**: Improved by 30-50%
- **Bandwidth**: Reduced by 40-60% with optimization
- **Cache Hit Rate**: Target 90%+ for static assets

### Monitoring

```typescript
import { cdnManager } from '@/lib/services/cdn-manager'

// Get CDN statistics
const stats = await cdnManager.getCDNStats()
console.log(stats)
// {
//   totalAssets: 1234,
//   totalSize: 567890123,
//   bandwidth: 12345678,
//   requests: 98765
// }
```

## Troubleshooting

### Images Not Loading

1. Check `NEXT_PUBLIC_CDN_URL` is set
2. Verify CDN configuration
3. Check browser console for errors
4. Verify asset exists in storage

### Stale Content

1. Update `NEXT_PUBLIC_ASSET_VERSION`
2. Purge CDN cache
3. Clear browser cache

### CORS Errors

1. Configure CORS on CDN
2. Add CDN domain to `next.config.js`
3. Check `crossOrigin` attribute

## Related Documentation

- [CDN Configuration Guide](../../CDN_CONFIGURATION_GUIDE.md)
- [CDN Quick Start](../../CDN_QUICK_START.md)
- [Next.js Image Optimization](https://nextjs.org/docs/basic-features/image-optimization)

## Support

For issues or questions, refer to the main documentation or contact the development team.
