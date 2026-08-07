# CDN Quick Start Guide

Get your CDN up and running in 5 minutes.

## Prerequisites

- Next.js application deployed
- CDN provider account (Vercel, Cloudflare, AWS CloudFront, etc.)
- Domain configured (optional but recommended)

## Step 1: Configure Environment Variables

Create or update `.env.local`:

```env
# CDN Base URL
NEXT_PUBLIC_CDN_URL=https://cdn.yourdomain.com

# CDN Domain
NEXT_PUBLIC_CDN_DOMAIN=cdn.yourdomain.com

# Asset Version
NEXT_PUBLIC_ASSET_VERSION=v1
```

## Step 2: Build Your Application

```bash
npm run build
```

## Step 3: Deploy Static Assets

### Option A: Vercel (Automatic)

If deploying to Vercel, CDN is automatic. No additional steps needed!

### Option B: Cloudflare

1. Add your domain to Cloudflare
2. Configure DNS
3. Enable CDN caching
4. Deploy your application

### Option C: AWS CloudFront

1. Upload `.next/static` to S3 bucket
2. Create CloudFront distribution
3. Point distribution to S3 bucket
4. Update environment variables

## Step 4: Use CDN in Your Code

### Basic Usage

```typescript
import { getCDNUrl } from '@/lib/utils/cdn'

const imageUrl = getCDNUrl('/images/logo.png')
```

### React Components

```tsx
import OptimizedImage from '@/components/common/OptimizedImage'

<OptimizedImage
  src="/images/product.jpg"
  alt="Product"
  preset="medium"
/>
```

### Next.js Image Component

```tsx
import Image from 'next/image'

<Image
  src="/images/product.jpg"
  alt="Product"
  width={600}
  height={400}
/>
```

The custom image loader will automatically use CDN URLs.

## Step 5: Verify CDN is Working

1. Open your application in browser
2. Open DevTools Network tab
3. Check image URLs - they should start with your CDN URL
4. Verify cache headers are set correctly

## Common Use Cases

### Product Images

```tsx
import { OptimizedProductImage } from '@/components/common/OptimizedImage'

<OptimizedProductImage
  src="/images/product.jpg"
  alt="Product Name"
  variant="card"
/>
```

### User Avatars

```tsx
import { OptimizedAvatar } from '@/components/common/OptimizedImage'

<OptimizedAvatar
  src="/images/avatar.jpg"
  alt="User Name"
  size={64}
/>
```

### Hero Images

```tsx
import { OptimizedHeroImage } from '@/components/common/OptimizedImage'

<OptimizedHeroImage
  src="/images/hero.jpg"
  alt="Hero Banner"
/>
```

## Cache Invalidation

When you update assets, increment the version:

```env
# In .env.local
NEXT_PUBLIC_ASSET_VERSION=v2
```

Then rebuild and redeploy:

```bash
npm run build
```

## Troubleshooting

### Images not loading from CDN?

Check:
1. `NEXT_PUBLIC_CDN_URL` is set correctly
2. CDN is configured to pull from origin
3. Browser cache (try incognito mode)

### Stale content?

Update asset version:
```env
NEXT_PUBLIC_ASSET_VERSION=v2
```

### CORS errors?

Add CDN domain to `next.config.js`:
```javascript
images: {
  remotePatterns: [
    {
      protocol: 'https',
      hostname: 'cdn.yourdomain.com',
    },
  ],
}
```

## Next Steps

- Read the [full CDN Configuration Guide](./CDN_CONFIGURATION_GUIDE.md)
- Configure cache rules for your CDN provider
- Set up monitoring and analytics
- Optimize image quality settings

## Performance Tips

1. **Use WebP/AVIF formats** for better compression
2. **Enable lazy loading** for below-the-fold images
3. **Use appropriate image sizes** - don't serve 4K images for thumbnails
4. **Preload critical assets** like fonts and hero images
5. **Monitor CDN analytics** to optimize cache hit rates

## Support

For detailed documentation, see [CDN_CONFIGURATION_GUIDE.md](./CDN_CONFIGURATION_GUIDE.md)

---

**Quick Reference**

```typescript
// Get CDN URL
import { getCDNUrl } from '@/lib/utils/cdn'
const url = getCDNUrl('/images/logo.png')

// Optimized image
import { getOptimizedImageUrl } from '@/lib/utils/cdn'
const url = getOptimizedImageUrl('/image.jpg', { width: 800, quality: 80 })

// React component
import OptimizedImage from '@/components/common/OptimizedImage'
<OptimizedImage src="/image.jpg" alt="..." preset="medium" />
```
