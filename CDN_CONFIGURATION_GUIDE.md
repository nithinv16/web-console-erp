# CDN Configuration Guide

This guide explains how to configure and use the CDN (Content Delivery Network) system for optimal asset delivery and performance.

## Overview

The CDN system provides:
- **Fast Asset Delivery**: Serve static assets from edge locations worldwide
- **Image Optimization**: Automatic image resizing, format conversion, and quality optimization
- **Asset Versioning**: Cache busting with version control
- **Cache Headers**: Intelligent caching strategies for different asset types
- **Performance**: Reduced server load and improved page load times

## Table of Contents

1. [Quick Start](#quick-start)
2. [Configuration](#configuration)
3. [CDN Providers](#cdn-providers)
4. [Usage Examples](#usage-examples)
5. [Image Optimization](#image-optimization)
6. [Cache Management](#cache-management)
7. [Best Practices](#best-practices)
8. [Troubleshooting](#troubleshooting)

## Quick Start

### 1. Configure Environment Variables

Copy the CDN environment template:

```bash
cp .env.cdn.example .env.local
```

Edit `.env.local` and add your CDN URL:

```env
NEXT_PUBLIC_CDN_URL=https://cdn.yourdomain.com
NEXT_PUBLIC_CDN_DOMAIN=cdn.yourdomain.com
NEXT_PUBLIC_ASSET_VERSION=v1
```

### 2. Deploy Static Assets

Build your application:

```bash
npm run build
```

Upload the `.next/static` folder to your CDN provider.

### 3. Verify Configuration

Check that assets are being served from CDN:

```javascript
import { getCDNUrl } from '@/lib/utils/cdn'

const imageUrl = getCDNUrl('/images/logo.png')
console.log(imageUrl) // Should output: https://cdn.yourdomain.com/images/logo.png?v=v1
```

## Configuration

### Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `NEXT_PUBLIC_CDN_URL` | Base URL of your CDN | `https://cdn.example.com` |
| `NEXT_PUBLIC_CDN_DOMAIN` | CDN domain for image optimization | `cdn.example.com` |
| `NEXT_PUBLIC_ASSET_VERSION` | Version string for cache busting | `v1`, `v2`, `2024-01` |
| `NEXT_PUBLIC_IMAGE_QUALITY` | Default image quality (1-100) | `75` |

### Next.js Configuration

The CDN is configured in `next.config.js`:

```javascript
const nextConfig = {
  // CDN asset prefix
  assetPrefix: process.env.NEXT_PUBLIC_CDN_URL || '',
  
  // Image optimization
  images: {
    loader: 'custom',
    loaderFile: './lib/utils/image-loader.ts',
  },
}
```

## CDN Providers

### Vercel CDN (Recommended for Vercel Deployments)

Vercel automatically provides CDN for all deployments. No additional configuration needed.

**Pros:**
- Zero configuration
- Automatic cache invalidation
- Global edge network
- Built-in image optimization

**Setup:**
```env
# No CDN URL needed - Vercel handles it automatically
NEXT_PUBLIC_ASSET_VERSION=v1
```

### Cloudflare CDN

**Pros:**
- Free tier available
- Global network
- Advanced caching rules
- DDoS protection

**Setup:**

1. Add your domain to Cloudflare
2. Configure DNS to point to your origin server
3. Enable CDN caching in Cloudflare dashboard
4. Set environment variables:

```env
NEXT_PUBLIC_CDN_URL=https://cdn.yourdomain.com
CLOUDFLARE_ZONE_ID=your_zone_id
CLOUDFLARE_API_TOKEN=your_api_token
```

5. Configure cache rules in Cloudflare:
   - Cache static assets: `/_next/static/*`
   - Cache images: `/images/*`
   - Cache fonts: `/fonts/*`

### AWS CloudFront

**Pros:**
- Integrates with S3
- Pay-as-you-go pricing
- Advanced features

**Setup:**

1. Create S3 bucket for static assets
2. Create CloudFront distribution
3. Configure origin to point to S3 bucket
4. Set environment variables:

```env
NEXT_PUBLIC_CDN_URL=https://d1234567890.cloudfront.net
AWS_CLOUDFRONT_DISTRIBUTION_ID=E1234567890ABC
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
```

### Custom CDN

For other CDN providers (Fastly, Akamai, etc.):

1. Configure your CDN to pull from your origin server
2. Set the CDN URL in environment variables
3. Configure cache rules according to provider documentation

## Usage Examples

### Basic Asset URL

```typescript
import { getCDNUrl } from '@/lib/utils/cdn'

// Get CDN URL for any asset
const logoUrl = getCDNUrl('/images/logo.png')
// Output: https://cdn.yourdomain.com/images/logo.png?v=v1

// Without version
const logoUrlNoVersion = getCDNUrl('/images/logo.png', { version: false })
// Output: https://cdn.yourdomain.com/images/logo.png
```

### Optimized Images

```typescript
import { getOptimizedImageUrl } from '@/lib/utils/cdn'

// Get optimized image URL
const optimizedUrl = getOptimizedImageUrl('/images/product.jpg', {
  width: 800,
  quality: 80,
  format: 'webp'
})
// Output: https://cdn.yourdomain.com/images/product.jpg?w=800&q=80&f=webp&v=v1
```

### Using Image Presets

```typescript
import { getImageWithPreset } from '@/lib/utils/cdn'

// Use predefined presets
const thumbnailUrl = getImageWithPreset('/images/product.jpg', 'thumbnail')
const heroUrl = getImageWithPreset('/images/banner.jpg', 'hero', 'webp')
```

### React Components

```tsx
import OptimizedImage from '@/components/common/OptimizedImage'
import { OptimizedProductImage, OptimizedAvatar } from '@/components/common/OptimizedImage'

// Basic optimized image
<OptimizedImage
  src="/images/product.jpg"
  alt="Product"
  preset="medium"
/>

// Product image
<OptimizedProductImage
  src="/images/product.jpg"
  alt="Product"
  variant="card"
/>

// Avatar image
<OptimizedAvatar
  src="/images/avatar.jpg"
  alt="User"
  size={128}
/>
```

### Responsive Images

```typescript
import { generateSrcSet } from '@/lib/utils/cdn'

// Generate srcset for responsive images
const srcset = generateSrcSet('/images/hero.jpg', [640, 1080, 1920])
// Output: https://cdn.yourdomain.com/images/hero.jpg?w=640&... 640w, ...
```

## Image Optimization

### Automatic Optimization

The system automatically optimizes images:

1. **Format Conversion**: Converts to WebP/AVIF for modern browsers
2. **Resizing**: Generates multiple sizes for responsive images
3. **Quality Optimization**: Reduces file size while maintaining quality
4. **Lazy Loading**: Loads images only when needed

### Image Presets

Available presets:

| Preset | Width | Height | Quality | Use Case |
|--------|-------|--------|---------|----------|
| `thumbnail` | 150 | 150 | 80 | Small thumbnails |
| `small` | 300 | - | 80 | Small images |
| `medium` | 600 | - | 75 | Medium images |
| `large` | 1200 | - | 75 | Large images |
| `hero` | 1920 | - | 80 | Hero banners |
| `avatar` | 128 | 128 | 85 | User avatars |
| `productCard` | 400 | 400 | 80 | Product cards |
| `productDetail` | 800 | 800 | 85 | Product details |

### Custom Optimization

```typescript
import { getOptimizedImageUrl } from '@/lib/utils/cdn'

const customUrl = getOptimizedImageUrl('/images/custom.jpg', {
  width: 1000,
  height: 600,
  quality: 90,
  format: 'webp'
})
```

## Cache Management

### Cache Headers

The system automatically sets appropriate cache headers:

| Asset Type | Cache Duration | Header |
|------------|----------------|--------|
| Static Assets | 1 year | `public, max-age=31536000, immutable` |
| Dynamic Content | 1 hour | `public, max-age=3600, stale-while-revalidate=7200` |
| API Responses | 5 minutes | `public, max-age=300, stale-while-revalidate=600` |
| HTML Pages | No cache | `no-cache, no-store, must-revalidate` |

### Cache Invalidation

#### Update Asset Version

To invalidate all cached assets:

```env
# Update version in .env.local
NEXT_PUBLIC_ASSET_VERSION=v2
```

Rebuild and redeploy:

```bash
npm run build
```

#### Purge CDN Cache

For Cloudflare:

```typescript
import { cdnManager } from '@/lib/services/cdn-manager'

// Purge specific files
await cdnManager.purgeCDNCache([
  '/images/product.jpg',
  '/images/banner.png'
])
```

### Cache Strategies

1. **Immutable Assets**: Static files with version in URL
   - Never change
   - Cache forever
   - Example: `/_next/static/chunks/main-abc123.js`

2. **Versioned Assets**: Assets with version parameter
   - Change when version updates
   - Long cache duration
   - Example: `/images/logo.png?v=v2`

3. **Dynamic Content**: Frequently changing content
   - Short cache duration
   - Stale-while-revalidate
   - Example: `/api/products`

## Best Practices

### 1. Use Appropriate Image Formats

```tsx
// Good: Use modern formats
<OptimizedImage src="/image.jpg" alt="..." />

// Better: Specify format
<OptimizedImage 
  src="/image.jpg" 
  alt="..." 
  format="webp"
/>
```

### 2. Implement Lazy Loading

```tsx
// Images below the fold should be lazy loaded
<OptimizedImage 
  src="/image.jpg" 
  alt="..." 
  loading="lazy"
/>

// Above the fold images should be prioritized
<OptimizedImage 
  src="/hero.jpg" 
  alt="..." 
  priority
/>
```

### 3. Use Responsive Images

```tsx
<OptimizedImage 
  src="/image.jpg" 
  alt="..." 
  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
/>
```

### 4. Optimize Image Quality

```typescript
// Use appropriate quality for use case
const thumbnail = getOptimizedImageUrl('/image.jpg', { quality: 70 })
const hero = getOptimizedImageUrl('/hero.jpg', { quality: 85 })
```

### 5. Version Your Assets

```typescript
// Always include version for cache busting
const url = getCDNUrl('/image.jpg', { version: true })
```

### 6. Preload Critical Assets

```tsx
// In your layout or page
<link 
  rel="preload" 
  href={getCDNUrl('/fonts/main.woff2')} 
  as="font" 
  type="font/woff2" 
  crossOrigin="anonymous"
/>
```

## Troubleshooting

### Images Not Loading from CDN

**Problem**: Images still loading from origin server

**Solutions**:
1. Check `NEXT_PUBLIC_CDN_URL` is set correctly
2. Verify CDN is configured to pull from origin
3. Check browser network tab for actual URLs
4. Clear browser cache

### Stale Content

**Problem**: Old content still showing after update

**Solutions**:
1. Update `NEXT_PUBLIC_ASSET_VERSION`
2. Purge CDN cache
3. Check cache headers
4. Verify CDN configuration

### Slow Image Loading

**Problem**: Images loading slowly

**Solutions**:
1. Check image file sizes
2. Use appropriate image presets
3. Enable lazy loading
4. Verify CDN is working
5. Check network waterfall

### CORS Errors

**Problem**: CORS errors when loading assets

**Solutions**:
1. Configure CORS headers on CDN
2. Add CDN domain to `next.config.js`
3. Check `crossOrigin` attribute on images

### Cache Not Working

**Problem**: Assets not being cached

**Solutions**:
1. Check cache headers in network tab
2. Verify CDN cache rules
3. Check for cache-busting parameters
4. Review CDN configuration

## Performance Monitoring

### Metrics to Track

1. **Page Load Time**: Measure with Lighthouse
2. **Image Load Time**: Check network waterfall
3. **Cache Hit Rate**: Monitor CDN analytics
4. **Bandwidth Usage**: Track CDN bandwidth
5. **Error Rate**: Monitor failed requests

### Tools

- **Chrome DevTools**: Network tab, Lighthouse
- **WebPageTest**: Detailed performance analysis
- **CDN Analytics**: Provider-specific dashboards
- **Real User Monitoring**: Track actual user experience

## Additional Resources

- [Next.js Image Optimization](https://nextjs.org/docs/basic-features/image-optimization)
- [Web.dev Image Optimization](https://web.dev/fast/#optimize-your-images)
- [CDN Best Practices](https://web.dev/content-delivery-networks/)

## Support

For issues or questions:
1. Check this documentation
2. Review CDN provider documentation
3. Check application logs
4. Contact development team

---

**Last Updated**: 2024
**Version**: 1.0.0
