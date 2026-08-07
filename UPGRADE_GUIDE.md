# Next.js 15 Upgrade Guide

## Overview
This project has been upgraded from **Next.js 14.0.3** to **Next.js 15.1.4** along with updates to React, MUI, and other dependencies.

## What Changed

### Major Version Updates

#### Next.js (14.0.3 → 15.1.4)
- **Turbopack Dev**: Turbopack is now stable for development mode
- **Caching Changes**: Default caching behavior for GET requests has changed
- **Async Request APIs**: Some request APIs are now async
- **Form Actions**: Improved server actions support
- **Performance**: Better build times and runtime performance

#### React (18.2.0 → 18.3.1)
- Bug fixes and performance improvements
- Better TypeScript support
- Preparation for React 19 features

#### Material-UI (v5 → v6)
- **@mui/material**: 5.14.18 → 6.3.2
- **@mui/icons-material**: 5.14.18 → 6.3.2
- **@mui/material-nextjs**: 7.2.0 → 6.3.2 (updated import path)
- **@mui/x-*** packages: v6 → v7
- Improved performance and smaller bundle sizes
- Better TypeScript support
- New components and features

#### Other Notable Updates
- **next-intl**: 4.3.12 → 3.27.2 (major version update)
- **date-fns**: 2.30.0 → 4.1.0 (major version update)
- **TypeScript**: 5.2.2 → 5.7.2
- **Supabase**: Updated to latest versions
- **Testing libraries**: Updated to latest versions

## Breaking Changes & Required Actions

### 1. Install Updated Dependencies

```bash
npm install
```

or if you encounter issues:

```bash
rm -rf node_modules package-lock.json
npm install
```

### 2. MUI Integration Update

The MUI Next.js integration import path has been updated in `app/layout.tsx`:

```typescript
// Old (Next.js 14)
import { AppRouterCacheProvider } from '@mui/material-nextjs/v14-appRouter'

// New (Next.js 15)
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter'
```

### 3. Next.js Config Updates

The `experimental.optimizePackageImports` feature has graduated from experimental:

```javascript
// Old
experimental: {
  optimizePackageImports: [...]
}

// New
optimizePackageImports: [...]
```

### 4. Caching Behavior Changes

Next.js 15 changes the default caching behavior:

- **GET requests** are no longer cached by default
- You may need to explicitly opt into caching where needed
- Check your data fetching logic and add `cache: 'force-cache'` if needed

Example:
```typescript
// Explicitly cache if needed
fetch('https://api.example.com/data', {
  cache: 'force-cache'
})
```

### 5. Async Request APIs

Some Next.js APIs are now async in Next.js 15:

- `cookies()`
- `headers()`
- `draftMode()`
- `params` in pages
- `searchParams` in pages

Update your code to await these:

```typescript
// Old
const cookieStore = cookies()

// New
const cookieStore = await cookies()
```

### 6. Date-fns v4 Changes

If you're using date-fns extensively, check the [migration guide](https://date-fns.org/docs/Migration-Guides#v3-to-v4) as there are breaking changes in v4.

### 7. next-intl Changes

The next-intl library has different version numbering. Review your internationalization code if you encounter issues.

## Testing Checklist

After upgrading, test the following:

- [ ] Application starts without errors (`npm run dev`)
- [ ] All pages load correctly
- [ ] Authentication flows work
- [ ] Data fetching and caching work as expected
- [ ] Forms and server actions work
- [ ] MUI components render correctly
- [ ] Date formatting works correctly
- [ ] Internationalization works (if used)
- [ ] Build succeeds (`npm run build`)
- [ ] Production build runs (`npm run start`)

## Known Issues & Solutions

### Issue 1: Module Resolution Errors
**Error**: Cannot find module '@mui/material-nextjs/v15-appRouter'

**Solution**: 
```bash
npm install --force
```

### Issue 2: TypeScript Errors
**Error**: Type errors after upgrade

**Solution**:
1. Delete `.next` folder
2. Run `npm run dev` to regenerate types
3. Restart your TypeScript server in your IDE

### Issue 3: Date-fns Breaking Changes
**Error**: Function signatures changed

**Solution**: Check the date-fns v4 migration guide and update function calls accordingly.

## Performance Improvements

You should see improvements in:

1. **Development Mode**
   - Faster hot module replacement with Turbopack
   - Quicker initial page load

2. **Build Time**
   - Optimized package imports
   - Better tree-shaking

3. **Runtime Performance**
   - Smaller bundle sizes with MUI v6
   - Improved React rendering

## Turbopack (Optional)

Next.js 15 includes stable Turbopack support for development. To use it:

```bash
npm run dev --turbo
```

Or add to package.json:
```json
{
  "scripts": {
    "dev": "next dev --turbo"
  }
}
```

## Resources

- [Next.js 15 Upgrade Guide](https://nextjs.org/docs/app/guides/upgrading/version-15)
- [MUI v6 Migration Guide](https://mui.com/material-ui/migration/upgrade-to-v6/)
- [React 18.3 Release Notes](https://react.dev/blog/2024/04/25/react-19)
- [Date-fns v4 Migration](https://date-fns.org/docs/Migration-Guides)

## Rollback Instructions

If you need to rollback:

1. Checkout the previous version of `package.json`
2. Run `npm install`
3. Clear `.next` folder
4. Restart development server

```bash
git checkout HEAD~1 package.json
rm -rf node_modules package-lock.json .next
npm install
npm run dev
```

## Support

If you encounter issues after upgrading:

1. Check this guide for known issues
2. Clear your `.next` folder and `node_modules`
3. Review the official Next.js and MUI migration guides
4. Check for console errors and warnings

---

**Note**: This upgrade was performed on November 11, 2025. The specific versions mentioned are the latest stable versions available at that time.

