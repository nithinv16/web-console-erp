# PWA Quick Start Guide

Quick guide to get started with the Progressive Web App features.

## Installation

### 1. Install Dependencies

```bash
npm install
```

### 2. Generate App Icons

Create icons in `public/icons/` directory. You need these sizes:
- 72x72, 96x96, 128x128, 144x144, 152x152, 192x192, 384x384, 512x512

**Quick Icon Generation:**

Using ImageMagick:
```bash
# From a source image (e.g., logo.png)
for size in 72 96 128 144 152 192 384 512; do
  convert logo.png -resize ${size}x${size} public/icons/icon-${size}x${size}.png
done
```

Or use online tools:
- https://realfavicongenerator.net/
- https://www.pwabuilder.com/imageGenerator

### 3. Build and Test

```bash
# Build for production
npm run build

# Start production server
npm start
```

**Important**: PWA features are disabled in development mode!

## Testing PWA Features

### Test Service Worker

1. Open `http://localhost:3000` in Chrome
2. Open DevTools (F12)
3. Go to Application > Service Workers
4. Verify service worker is registered and active

### Test Offline Mode

1. Open DevTools > Network tab
2. Check "Offline" checkbox
3. Navigate to different pages
4. Verify cached pages load
5. Verify offline page shows for uncached routes

### Test Install Prompt

**Desktop:**
1. Visit the app in Chrome/Edge
2. Wait 5 seconds for install prompt (snackbar)
3. Click "Install" button
4. App opens in standalone window

**Android:**
1. Visit app in Chrome
2. Tap "Add to Home Screen" banner
3. App icon appears on home screen
4. Tap icon to open in fullscreen

**iOS:**
1. Visit app in Safari
2. Tap Share button (square with arrow)
3. Select "Add to Home Screen"
4. App icon appears on home screen

## Using PWA Features in Code

### Check Install Status

```typescript
import { pwaService } from '@/lib/services/pwa';

// Check if app can be installed
if (pwaService.canInstall()) {
  console.log('App can be installed');
}

// Check if app is already installed
if (pwaService.isInstalled()) {
  console.log('App is installed');
}
```

### Show Install Prompt Programmatically

```typescript
import { pwaService } from '@/lib/services/pwa';

const handleInstall = async () => {
  const installed = await pwaService.showInstallPrompt();
  if (installed) {
    console.log('App installed successfully');
  }
};
```

### Monitor Online Status

```typescript
import { pwaService } from '@/lib/services/pwa';

// Check current status
const isOnline = pwaService.isOnline();

// Subscribe to changes
const unsubscribe = pwaService.onOnlineStatusChange((online) => {
  if (online) {
    console.log('Back online');
  } else {
    console.log('Gone offline');
  }
});

// Cleanup
unsubscribe();
```

### Add Install Prompt to Your Page

```tsx
import PWAInstallPrompt from '@/components/common/PWAInstallPrompt';

export default function MyPage() {
  return (
    <div>
      {/* Your content */}
      
      {/* Snackbar variant (bottom of screen) */}
      <PWAInstallPrompt variant="snackbar" autoShow delay={5000} />
      
      {/* Or dialog variant (modal) */}
      <PWAInstallPrompt variant="dialog" autoShow={false} />
    </div>
  );
}
```

### Add Online Status Indicator

```tsx
import OnlineStatusIndicator from '@/components/common/OnlineStatusIndicator';

export default function MyPage() {
  return (
    <div>
      {/* Your content */}
      
      {/* Shows snackbar on status change + persistent indicator when offline */}
      <OnlineStatusIndicator showSnackbar persistent />
    </div>
  );
}
```

## Customization

### Change App Name and Colors

Edit `public/manifest.json`:

```json
{
  "name": "Your App Name",
  "short_name": "App",
  "theme_color": "#your-color",
  "background_color": "#your-color"
}
```

### Modify Caching Strategy

Edit `public/sw.js`:

```javascript
// Change cache name (increment version)
const CACHE_NAME = 'your-app-v2';

// Add more static assets
const STATIC_ASSETS = [
  '/',
  '/offline',
  '/your-page',
];
```

### Customize Install Prompt Timing

In `app/layout.tsx`:

```tsx
<PWAInstallPrompt 
  variant="snackbar" 
  autoShow 
  delay={10000}  // Show after 10 seconds
/>
```

## Common Issues

### Install Prompt Not Showing

**Checklist:**
- [ ] Using HTTPS (or localhost)
- [ ] All icons exist in `public/icons/`
- [ ] Manifest is valid JSON
- [ ] Testing in production build
- [ ] Using supported browser (Chrome/Edge)
- [ ] App not already installed

### Service Worker Not Working

**Solutions:**
1. Clear browser cache
2. Unregister old service workers (DevTools > Application > Service Workers)
3. Hard refresh (Ctrl+Shift+R)
4. Check console for errors

### Offline Page Not Showing

**Solutions:**
1. Verify `/offline` route exists
2. Check service worker is active
3. Clear cache and reload
4. Test with DevTools offline mode

## Verification Checklist

Before deploying:

- [ ] Icons generated (all 8 sizes)
- [ ] Manifest.json configured
- [ ] Service worker registered
- [ ] Offline page created
- [ ] Install prompt tested
- [ ] Offline mode tested
- [ ] HTTPS enabled (production)
- [ ] Tested on mobile devices
- [ ] Tested on different browsers

## Next Steps

1. **Generate Real Icons**: Replace placeholder icons with your app logo
2. **Test on Devices**: Test install and offline on real mobile devices
3. **Monitor Usage**: Track PWA install rate and offline usage
4. **Add Features**: Implement push notifications, background sync
5. **Optimize Caching**: Fine-tune what gets cached for better performance

## Resources

- Full documentation: `PWA_IMPLEMENTATION_README.md`
- Icon guidelines: `public/icons/README.md`
- Service worker: `public/sw.js`
- PWA service: `lib/services/pwa.ts`

## Support

For detailed information, see `PWA_IMPLEMENTATION_README.md`.
