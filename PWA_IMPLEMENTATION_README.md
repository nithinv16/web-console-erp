# Progressive Web App (PWA) Implementation

This document describes the PWA implementation for the DukaaOn ERP System.

## Overview

The application has been configured as a Progressive Web App (PWA) with the following features:

- **Installable**: Users can install the app on their devices
- **Offline Support**: Core functionality works without internet connection
- **Service Worker**: Caches assets and handles offline requests
- **App Manifest**: Defines app metadata and appearance
- **Install Prompt**: Custom UI to prompt users to install the app
- **Online/Offline Detection**: Visual indicators for connection status

## Components

### 1. Service Worker (`public/sw.js`)

The service worker handles:
- **Caching Strategy**: Network-first with cache fallback
- **Static Asset Caching**: Caches essential files on install
- **Dynamic Caching**: Caches responses as users navigate
- **Offline Fallback**: Shows offline page when network fails
- **Background Sync**: Syncs data when connection is restored
- **Push Notifications**: Supports push notification delivery

### 2. Web App Manifest (`public/manifest.json`)

Defines:
- App name and description
- Icons for various sizes
- Display mode (standalone)
- Theme colors
- Start URL
- App shortcuts

### 3. PWA Service (`lib/services/pwa.ts`)

Provides programmatic access to PWA features:

```typescript
import { pwaService } from '@/lib/services/pwa';

// Check if app can be installed
const canInstall = pwaService.canInstall();

// Show install prompt
await pwaService.showInstallPrompt();

// Check if app is installed
const isInstalled = pwaService.isInstalled();

// Check online status
const isOnline = pwaService.isOnline();

// Subscribe to install prompt changes
const unsubscribe = pwaService.onInstallPromptChange((canInstall) => {
  console.log('Can install:', canInstall);
});

// Subscribe to online status changes
const unsubscribe = pwaService.onOnlineStatusChange((isOnline) => {
  console.log('Online:', isOnline);
});

// Cache specific URLs
await pwaService.cacheUrls(['/dashboard', '/inventory']);

// Get cache size
const size = await pwaService.getCacheSize();

// Clear all caches
await pwaService.clearCaches();
```

### 4. Install Prompt Component (`components/common/PWAInstallPrompt.tsx`)

React component that shows install prompt:

```tsx
import PWAInstallPrompt from '@/components/common/PWAInstallPrompt';

// Snackbar variant (default)
<PWAInstallPrompt variant="snackbar" autoShow delay={5000} />

// Dialog variant
<PWAInstallPrompt variant="dialog" autoShow={false} />
```

Props:
- `variant`: 'dialog' | 'snackbar' (default: 'snackbar')
- `autoShow`: boolean (default: true)
- `delay`: number in milliseconds (default: 3000)

### 5. Online Status Indicator (`components/common/OnlineStatusIndicator.tsx`)

Shows connection status:

```tsx
import OnlineStatusIndicator from '@/components/common/OnlineStatusIndicator';

<OnlineStatusIndicator showSnackbar persistent />
```

Props:
- `persistent`: boolean - Show persistent indicator when offline
- `showSnackbar`: boolean - Show snackbar on status change

### 6. Offline Page (`app/offline/page.tsx`)

Fallback page shown when user is offline and requested page is not cached.

## Configuration

### Next.js Configuration (`next.config.js`)

```javascript
const withPWA = require('next-pwa')({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  register: true,
  skipWaiting: true,
  sw: 'sw.js',
  buildExcludes: [/middleware-manifest\.json$/],
});

module.exports = withNextIntl(withPWA(nextConfig));
```

### Root Layout (`app/layout.tsx`)

Added PWA meta tags and components:
- Manifest link
- Apple mobile web app meta tags
- Theme color
- Viewport settings
- PWA components (install prompt, online status)

## Installation

### 1. Install Dependencies

```bash
npm install
```

The `next-pwa` package is already included in `package.json`.

### 2. Generate Icons

Create app icons in `public/icons/` directory:
- icon-72x72.png
- icon-96x96.png
- icon-128x128.png
- icon-144x144.png
- icon-152x152.png
- icon-192x192.png
- icon-384x384.png
- icon-512x512.png

See `public/icons/README.md` for icon generation tools.

### 3. Build and Deploy

```bash
npm run build
npm start
```

**Note**: PWA features are disabled in development mode. Test in production build.

## Testing

### Local Testing

1. Build the application:
   ```bash
   npm run build
   npm start
   ```

2. Open in browser: `http://localhost:3000`

3. Open DevTools > Application > Service Workers
   - Verify service worker is registered
   - Check cache storage

4. Test offline:
   - DevTools > Network > Offline checkbox
   - Navigate to different pages
   - Verify offline page appears for uncached routes

### Install Testing

#### Desktop (Chrome/Edge)

1. Visit the app in browser
2. Look for install icon in address bar
3. Click to install
4. App opens in standalone window

#### Mobile (Android)

1. Visit the app in Chrome
2. Tap "Add to Home Screen" prompt
3. App icon appears on home screen
4. Opens in fullscreen mode

#### Mobile (iOS)

1. Visit the app in Safari
2. Tap Share button
3. Select "Add to Home Screen"
4. App icon appears on home screen

## Features

### Offline Capabilities

**What Works Offline:**
- Previously visited pages (cached)
- Static assets (CSS, JS, images)
- Cached API responses
- Offline page

**What Requires Connection:**
- New API requests
- Real-time updates
- File uploads
- Authentication

### Caching Strategy

**Network First:**
- Tries network request first
- Falls back to cache if network fails
- Updates cache with successful responses

**Cache First (for static assets):**
- Serves from cache immediately
- Updates cache in background

### Background Sync

When connection is restored:
- Pending actions are synced
- Offline data is uploaded
- Cache is updated

## Customization

### Modify Manifest

Edit `public/manifest.json`:
- Change app name
- Update theme colors
- Add/remove shortcuts
- Modify icons

### Modify Service Worker

Edit `public/sw.js`:
- Change cache name (increment version)
- Modify caching strategy
- Add custom offline logic
- Configure background sync

### Customize Install Prompt

Edit `components/common/PWAInstallPrompt.tsx`:
- Change prompt timing
- Modify UI/UX
- Add custom messaging

## Browser Support

### Full Support
- Chrome 67+ (Desktop & Android)
- Edge 79+
- Samsung Internet 8.2+
- Opera 54+

### Partial Support
- Safari 11.1+ (iOS & macOS)
  - No install prompt
  - Manual "Add to Home Screen"
  - Limited service worker features

### No Support
- Internet Explorer
- Older browsers

## Best Practices

### Performance

1. **Minimize Cache Size**
   - Only cache essential assets
   - Set cache expiration
   - Clean up old caches

2. **Optimize Service Worker**
   - Keep service worker small
   - Use efficient caching strategies
   - Avoid blocking operations

3. **Lazy Load Resources**
   - Cache on demand
   - Prioritize critical assets

### User Experience

1. **Clear Communication**
   - Inform users about offline status
   - Show sync progress
   - Provide feedback for actions

2. **Graceful Degradation**
   - Disable features requiring connection
   - Show cached data with indicators
   - Queue actions for later sync

3. **Install Prompt Timing**
   - Don't show immediately
   - Wait for user engagement
   - Respect user dismissal

### Security

1. **HTTPS Required**
   - PWA requires HTTPS
   - Use valid SSL certificate
   - Secure all API endpoints

2. **Content Security Policy**
   - Configure CSP headers
   - Restrict script sources
   - Validate cached content

## Troubleshooting

### Service Worker Not Registering

1. Check HTTPS (required except localhost)
2. Verify `sw.js` is in `public/` directory
3. Check browser console for errors
4. Clear browser cache and reload

### Install Prompt Not Showing

1. Verify manifest.json is valid
2. Check all required icons exist
3. Ensure HTTPS is enabled
4. Test in supported browser
5. Check if already installed

### Offline Page Not Showing

1. Verify offline page is cached
2. Check service worker fetch handler
3. Test with DevTools offline mode
4. Clear cache and re-register service worker

### Cache Not Updating

1. Increment cache version in `sw.js`
2. Clear old caches in activate event
3. Force update service worker
4. Check cache storage in DevTools

## Monitoring

### Service Worker Status

```javascript
// Check registration
navigator.serviceWorker.getRegistration().then((reg) => {
  console.log('Service Worker:', reg);
});

// Check controller
console.log('Controller:', navigator.serviceWorker.controller);
```

### Cache Inspection

```javascript
// List all caches
caches.keys().then((names) => {
  console.log('Caches:', names);
});

// Inspect cache contents
caches.open('cache-name').then((cache) => {
  cache.keys().then((keys) => {
    console.log('Cached URLs:', keys);
  });
});
```

### Analytics

Track PWA metrics:
- Install rate
- Offline usage
- Cache hit rate
- Service worker errors
- User engagement

## Resources

### Documentation
- [MDN PWA Guide](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps)
- [web.dev PWA](https://web.dev/progressive-web-apps/)
- [Next.js PWA](https://github.com/shadowwalker/next-pwa)

### Tools
- [Lighthouse](https://developers.google.com/web/tools/lighthouse) - PWA audit
- [PWA Builder](https://www.pwabuilder.com/) - PWA testing and packaging
- [Workbox](https://developers.google.com/web/tools/workbox) - Service worker library

### Testing
- [Chrome DevTools](https://developer.chrome.com/docs/devtools/) - Debug PWA
- [Maskable.app](https://maskable.app/) - Test maskable icons
- [Manifest Validator](https://manifest-validator.appspot.com/) - Validate manifest

## Maintenance

### Regular Tasks

1. **Update Service Worker**
   - Increment cache version
   - Test new caching strategies
   - Monitor performance

2. **Update Manifest**
   - Keep app info current
   - Update screenshots
   - Add new shortcuts

3. **Monitor Metrics**
   - Track install rate
   - Monitor offline usage
   - Analyze cache performance

4. **Test Regularly**
   - Test on different devices
   - Verify offline functionality
   - Check install process

## Future Enhancements

### Planned Features

1. **Advanced Offline Support**
   - IndexedDB for offline data
   - Conflict resolution
   - Optimistic UI updates

2. **Push Notifications**
   - Real-time alerts
   - Background updates
   - User preferences

3. **Background Sync**
   - Automatic data sync
   - Retry failed requests
   - Queue management

4. **App Shortcuts**
   - Quick actions
   - Deep links
   - Context menus

5. **Share Target**
   - Receive shared content
   - File handling
   - Integration with OS

## Support

For issues or questions:
1. Check browser console for errors
2. Review service worker logs
3. Test in different browsers
4. Consult documentation
5. Contact development team
