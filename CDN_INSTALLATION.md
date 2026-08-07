# CDN Installation Guide

Complete installation guide for setting up CDN configuration in the ERP system.

## Prerequisites

- Next.js 14+ application
- Node.js 18+ installed
- CDN provider account (optional but recommended)
- Domain configured (optional)

## Installation Steps

### Step 1: Verify Files

Ensure all CDN files are present:

```bash
# Core utilities
lib/utils/cdn.ts
lib/utils/image-loader.ts

# Services
lib/services/cdn-manager.ts

# Middleware
lib/middleware/cache-headers.ts

# Components
components/common/OptimizedImage.tsx

# Configuration
next.config.js (updated)
.env.cdn.example
```

### Step 2: Configure Environment Variables

1. Copy the example environment file:

```bash
cp .env.cdn.example .env.local
```

2. Edit `.env.local` and configure your CDN:

```env
# For Vercel (automatic CDN)
NEXT_PUBLIC_ASSET_VERSION=v1

# For custom CDN (Cloudflare, AWS, etc.)
NEXT_PUBLIC_CDN_URL=https://cdn.yourdomain.com
NEXT_PUBLIC_CDN_DOMAIN=cdn.yourdomain.com
NEXT_PUBLIC_ASSET_VERSION=v1
```

### Step 3: Install Dependencies (if needed)

All dependencies should already be installed. Verify:

```bash
npm install
```

### Step 4: Build Application

```bash
npm run build
```

### Step 5: Deploy Static Assets

#### Option A: Vercel Deployment

If deploying to Vercel, CDN is automatic:

```bash
vercel deploy
```

#### Option B: Cloudflare CDN

1. Add domain to Cloudflare
2. Configure DNS records
3. Enable CDN caching
4. Deploy application
5. Configure cache rules:
   - `/_next/static/*` → Cache Everything, Edge TTL: 1 year
   - `/images/*` → Cache Everything, Edge TTL: 1 year
   - `/fonts/*` → Cache Everything, Edge TTL: 1 year

#### Option C: AWS CloudFront

1. Create S3 bucket for static assets
2. Upload `.next/static` to S3
3. Create CloudFront distribution
4. Point distribution to S3 bucket
5. Update environment variables with CloudFront URL

### Step 6: Verify Installation

1. Start development server:

```bash
npm run dev
```

2. Open browser and check:
   - Images load correctly
   - CDN URLs are generated (check Network tab)
   - Cache headers are set
   - Optimized images work

3. Test CDN utilities:

```typescript
import { getCDNUrl } from '@/lib/utils/cdn'

console.log(getCDNUrl('/images/test.jpg'))
// Should output CDN URL if configured
```

### Step 7: Test Image Optimization

Create a test page:

```tsx
// app/test-cdn/page.tsx
import OptimizedImage from '@/components/common/OptimizedImage'

export default function TestCDN() {
  return (
    <div>
      <h1>CDN Test</h1>
      
      <OptimizedImage
        src="/images/test.jpg"
        alt="Test"
        preset="medium"
      />
    </div>
  )
}
```

Visit `/test-cdn` and verify:
- Image loads from CDN
- Optimization parameters applied
- Loading skeleton appears
- Cache headers present

## Configuration Options

### Basic Configuration (Vercel)

```env
# Minimal configuration for Vercel
NEXT_PUBLIC_ASSET_VERSION=v1
```

### Advanced Configuration (Custom CDN)

```env
# Full configuration for custom CDN
NEXT_PUBLIC_CDN_URL=https://cdn.yourdomain.com
NEXT_PUBLIC_CDN_DOMAIN=cdn.yourdomain.com
NEXT_PUBLIC_ASSET_VERSION=v1
NEXT_PUBLIC_IMAGE_QUALITY=75
NEXT_PUBLIC_IMAGE_FORMATS=webp,avif
NEXT_PUBLIC_CACHE_STATIC_ASSETS=31536000
NEXT_PUBLIC_CACHE_DYNAMIC_CONTENT=3600
NEXT_PUBLIC_CACHE_API_RESPONSES=300
```

### Cloudflare Configuration

```env
NEXT_PUBLIC_CDN_URL=https://cdn.yourdomain.com
NEXT_PUBLIC_CDN_DOMAIN=cdn.yourdomain.com
NEXT_PUBLIC_ASSET_VERSION=v1
CLOUDFLARE_ZONE_ID=your_zone_id
CLOUDFLARE_API_TOKEN=your_api_token
```

### AWS CloudFront Configuration

```env
NEXT_PUBLIC_CDN_URL=https://d1234567890.cloudfront.net
NEXT_PUBLIC_CDN_DOMAIN=d1234567890.cloudfront.net
NEXT_PUBLIC_ASSET_VERSION=v1
AWS_CLOUDFRONT_DISTRIBUTION_ID=E1234567890ABC
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=us-east-1
```

## Post-Installation

### 1. Update Existing Images

Replace existing `<img>` tags with optimized components:

```tsx
// Before
<img src="/images/product.jpg" alt="Product" />

// After
import OptimizedImage from '@/components/common/OptimizedImage'

<OptimizedImage
  src="/images/product.jpg"
  alt="Product"
  preset="medium"
/>
```

### 2. Update Next.js Image Components

Next.js Image components will automatically use CDN:

```tsx
import Image from 'next/image'

// Automatically uses CDN loader
<Image
  src="/images/product.jpg"
  alt="Product"
  width={600}
  height={400}
/>
```

### 3. Configure Cache Rules

Set up cache rules in your CDN provider:

**Static Assets** (1 year):
- `/_next/static/*`
- `/images/*`
- `/fonts/*`
- `/public/*`

**Dynamic Content** (1 hour):
- `/api/products`
- `/api/inventory`

**No Cache**:
- `/api/auth/*`
- `/dashboard/*`
- `/settings/*`

### 4. Set Up Monitoring

Monitor CDN performance:
- Cache hit rate (target: 90%+)
- Bandwidth usage
- Error rate
- Response times

### 5. Test Performance

Use these tools:
- Chrome DevTools Lighthouse
- WebPageTest
- GTmetrix
- CDN provider analytics

## Troubleshooting

### Issue: Images not loading from CDN

**Solution:**
1. Check `NEXT_PUBLIC_CDN_URL` is set correctly
2. Verify CDN is configured to pull from origin
3. Check browser console for errors
4. Try incognito mode to bypass cache

### Issue: TypeScript errors

**Solution:**
```bash
# Rebuild TypeScript
npm run build
```

### Issue: Cache not working

**Solution:**
1. Check cache headers in Network tab
2. Verify CDN cache rules
3. Update asset version
4. Clear browser cache

### Issue: CORS errors

**Solution:**
1. Add CDN domain to `next.config.js`:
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

2. Configure CORS on CDN provider

### Issue: Slow image loading

**Solution:**
1. Check image file sizes
2. Use appropriate presets
3. Enable lazy loading
4. Verify CDN is working

## Verification Checklist

- [ ] Environment variables configured
- [ ] Application builds successfully
- [ ] CDN URLs generated correctly
- [ ] Images load from CDN
- [ ] Cache headers present
- [ ] Optimization parameters applied
- [ ] Loading skeletons work
- [ ] Error fallbacks work
- [ ] Responsive images work
- [ ] Security headers present
- [ ] Performance improved

## Next Steps

1. Read [CDN Quick Start Guide](./CDN_QUICK_START.md)
2. Review [CDN Configuration Guide](./CDN_CONFIGURATION_GUIDE.md)
3. Check [CDN Service Documentation](./lib/services/CDN_SERVICE_README.md)
4. Set up monitoring and alerts
5. Optimize cache rules
6. Test with real traffic

## Support

For issues or questions:
1. Check documentation files
2. Review CDN provider documentation
3. Check application logs
4. Contact development team

## Additional Resources

- [Next.js Image Optimization](https://nextjs.org/docs/basic-features/image-optimization)
- [Web.dev Performance](https://web.dev/fast/)
- [CDN Best Practices](https://web.dev/content-delivery-networks/)

---

**Installation Complete!** 🎉

Your CDN is now configured and ready to use. Start using optimized images and enjoy faster asset delivery!
