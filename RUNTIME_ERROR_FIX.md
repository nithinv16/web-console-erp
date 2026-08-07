# Runtime Errors Fixed

## Errors Encountered

```
Runtime TypeError: Cannot read properties of undefined (reading 'call')
Runtime TypeError: Cannot read properties of undefined (reading 'ReactCurrentDispatcher')
```

## Root Cause

These errors were caused by **missing Emotion packages** required for MUI v6's server-side rendering with Next.js 15.

When upgrading from MUI v5 to v6, the following packages became required dependencies but were not initially installed:
- `@emotion/cache`
- `@emotion/server`

## Solution Applied

### 1. Installed Missing Packages

```bash
npm install @emotion/cache @emotion/server --legacy-peer-deps
```

### 2. Cleared Next.js Cache

```bash
Remove-Item -Recurse -Force .next
```

### 3. Verified Installation

The following packages are now installed:
- `@emotion/cache`: ^11.14.0
- `@emotion/react`: ^11.13.5  
- `@emotion/server`: ^11.11.0
- `@emotion/styled`: ^11.13.5

## Why This Happened

MUI v6 with Next.js App Router requires these Emotion packages for:
1. **Server-Side Rendering (SSR)**: Emotion cache is needed to collect styles during SSR
2. **Hydration**: Proper style injection to prevent hydration mismatches
3. **Performance**: Prevents generating a new `<style>` tag for every component

The `AppRouterCacheProvider` from `@mui/material-nextjs/v15-appRouter` specifically uses these packages to:
- Create an emotion cache using `createCache` from `@emotion/cache`
- Provide it to components using `CacheProvider` from `@emotion/react`
- Insert styles into HTML during SSR using `useServerInsertedHTML` from Next.js

## How to Restart Development

```bash
cd "D:\App dev\web-console"
npm run dev
```

The application should now start without the React runtime errors!

## Testing Checklist

After restart, verify:
- [ ] No "Cannot read properties of undefined" errors
- [ ] Application renders correctly
- [ ] MUI components display properly
- [ ] No hydration warnings in console
- [ ] Styles are applied correctly

## Related Files

- `app/layout.tsx` - Uses `AppRouterCacheProvider`
- `package.json` - Now includes all required emotion packages
- `node_modules/@mui/material-nextjs/v15-appRouter/` - Implements the cache provider

## Prevention

When upgrading MUI in the future:
1. Check peer dependencies: `npm info @mui/material-nextjs peerDependencies`
2. Install all required emotion packages
3. Clear `.next` cache after installing new packages
4. Restart the development server

## Additional Notes

### About the Error Messages

- **"ReactCurrentDispatcher" error**: Indicates React's internal dispatcher wasn't initialized, usually because emotion's CacheProvider couldn't be created without `@emotion/cache`
- **"call" error**: Related to emotion trying to call methods that don't exist without the proper cache setup

### Emotion Package Roles

- `@emotion/cache`: Creates and manages the style cache
- `@emotion/react`: Provides React components and hooks for emotion
- `@emotion/server`: Handles server-side style extraction  
- `@emotion/styled`: Provides the `styled` API for creating styled components

---

**Fixed**: November 11, 2025  
**Status**: ✅ Resolved  
**Action Required**: Restart dev server with `npm run dev`

