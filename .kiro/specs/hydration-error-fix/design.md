# Design Document: Hydration Error Fix

## Overview

This design addresses React hydration errors occurring in the Next.js application, specifically related to MUI components (LinearProgress, Box) within the MainLayout component. The errors stem from mismatches between server-rendered HTML and client-side React rendering, primarily caused by:

1. Inconsistent initial state between server and client
2. Potential emotion/MUI SSR configuration issues
3. Client-only code executing during server-side rendering
4. Browser-specific APIs accessed during SSR

## Architecture

### Current Architecture Issues

The application uses:
- Next.js 15 App Router with SSR
- MUI v5 with Emotion styling
- `AppRouterCacheProvider` from `@mui/material-nextjs/v15-appRouter`
- Client components marked with `'use client'`

**Identified Problems:**
1. **MainLayout.tsx**: Uses `useMediaQuery` which accesses `window.matchMedia` during SSR
2. **Sidebar state initialization**: Initial state may differ between server and client
3. **Emotion cache**: May not be properly shared between server and client
4. **Theme configuration**: Missing or improperly configured theme file

### Proposed Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Root Layout (SSR)                     │
│  ┌────────────────────────────────────────────────────┐ │
│  │         Emotion Cache Provider (SSR)               │ │
│  │  ┌──────────────────────────────────────────────┐ │ │
│  │  │      Theme Provider (SSR-safe)               │ │ │
│  │  │  ┌────────────────────────────────────────┐ │ │ │
│  │  │  │   Client Components (Hydration-safe)  │ │ │ │
│  │  │  │   - MainLayout                         │ │ │ │
│  │  │  │   - Dashboard                          │ │ │ │
│  │  │  └────────────────────────────────────────┘ │ │ │
│  │  └──────────────────────────────────────────────┘ │ │
│  └────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

## Components and Interfaces

### 1. Enhanced Emotion Cache Provider

**Purpose**: Ensure consistent emotion cache between server and client

**Interface**:
```typescript
interface EmotionCacheProviderProps {
  children: React.ReactNode;
  options?: {
    key: string;
    prepend?: boolean;
  };
}
```

**Implementation Strategy**:
- Use `@mui/material-nextjs/v15-appRouter` AppRouterCacheProvider
- Ensure cache key is consistent
- Extract critical CSS on server
- Inject styles into document head

### 2. Theme Configuration

**Purpose**: Provide consistent MUI theme across SSR and CSR

**Interface**:
```typescript
import { createTheme, Theme } from '@mui/material/styles';

const theme: Theme = createTheme({
  // Theme configuration
});

export default theme;
```

**File Location**: `theme.ts` or `lib/theme.ts`

### 3. Hydration-Safe MainLayout

**Purpose**: Fix hydration mismatches in MainLayout component

**Key Changes**:
1. **Sidebar State Management**:
   - Initialize with SSR-safe default value
   - Update state after hydration using `useEffect`
   - Prevent flash of incorrect state

2. **Media Query Handling**:
   - Use `useMediaQuery` with `noSsr` option
   - Or defer media query evaluation until after mount

**Implementation**:
```typescript
const [sidebarOpen, setSidebarOpen] = useState(true); // SSR-safe default
const [mounted, setMounted] = useState(false);

useEffect(() => {
  setMounted(true);
  setSidebarOpen(!isMobile);
}, [isMobile]);
```

### 4. Client-Only Wrapper Component

**Purpose**: Safely render client-only components

**Interface**:
```typescript
interface ClientOnlyProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function ClientOnly({ children, fallback = null }: ClientOnlyProps): JSX.Element;
```

**Usage**:
```typescript
<ClientOnly fallback={<LoadingSkeleton />}>
  <ComponentWithBrowserAPIs />
</ClientOnly>
```

### 5. SSR-Safe Hooks

**Purpose**: Provide hooks that work correctly during SSR

**Hooks to Create**:
- `useIsClient()`: Returns true only after hydration
- `useMediaQuerySSR()`: SSR-safe media query hook
- `useMountedState()`: Track mounted state

## Data Models

### Hydration State

```typescript
interface HydrationState {
  isClient: boolean;
  isMounted: boolean;
  hasHydrated: boolean;
}
```

### Theme Configuration

```typescript
interface ThemeConfig {
  palette: {
    mode: 'light' | 'dark';
    primary: PaletteColor;
    secondary: PaletteColor;
    // ... other colors
  };
  typography: TypographyOptions;
  breakpoints: BreakpointsOptions;
  components: ComponentsOverrides;
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Server-Client HTML Consistency
*For any* component rendered on the server, the initial client-side render should produce HTML identical to the server-rendered HTML
**Validates: Requirements 2.1**

### Property 2: Emotion Cache Consistency
*For any* MUI component, the emotion cache used on the server should be reused on the client without causing style mismatches
**Validates: Requirements 3.3**

### Property 3: Client-Only Code Isolation
*For any* browser-specific API access, the code should be guarded with client-side checks and not execute during SSR
**Validates: Requirements 2.4, 4.1**

### Property 4: State Initialization Consistency
*For any* component with dynamic state, the initial state should evaluate identically on server and client
**Validates: Requirements 4.3**

### Property 5: Hydration Error Absence
*For any* page navigation, the application should complete hydration without throwing errors
**Validates: Requirements 5.1, 5.4**

## Error Handling

### Hydration Error Detection

**Development Mode**:
- React will log detailed hydration errors to console
- Component stack traces will identify mismatch locations
- Suppress errors only after fixing root cause

**Production Mode**:
- Log hydration errors to monitoring service (e.g., Sentry)
- Track error frequency and affected components
- Alert on error rate thresholds

### Error Recovery Strategies

1. **Graceful Degradation**:
   - Render fallback UI if hydration fails
   - Allow user to continue using app
   - Log error for investigation

2. **Client-Side Re-render**:
   - Force client-side only rendering for problematic components
   - Use `dynamic` import with `ssr: false`

3. **State Synchronization**:
   - Ensure state is synchronized after hydration
   - Use `useEffect` to update state post-mount

## Testing Strategy

### Unit Testing

**Test Cases**:
1. **Emotion Cache Provider**:
   - Verify cache is created with correct options
   - Test cache key consistency
   - Verify styles are extracted on server

2. **Theme Configuration**:
   - Test theme object structure
   - Verify all required theme properties exist
   - Test theme consistency across renders

3. **ClientOnly Component**:
   - Test renders nothing on server
   - Test renders children on client
   - Test fallback rendering

4. **SSR-Safe Hooks**:
   - Test `useIsClient` returns false on server, true on client
   - Test `useMediaQuerySSR` doesn't access window during SSR
   - Test `useMountedState` tracks mount state correctly

### Integration Testing

**Test Scenarios**:
1. **Full Page Hydration**:
   - Render page on server
   - Hydrate on client
   - Verify no hydration errors
   - Verify UI matches expected state

2. **MainLayout Hydration**:
   - Test sidebar state consistency
   - Test media query evaluation
   - Test menu interactions after hydration

3. **Dashboard Page Hydration**:
   - Test all components hydrate correctly
   - Test data loading states
   - Test interactive elements work post-hydration

### Property-Based Testing

**Library**: `@fast-check/jest` or `jsverify`

**Properties to Test**:

1. **Property 1: Server-Client HTML Consistency**
   ```typescript
   // For any component props, server and client HTML should match
   fc.assert(
     fc.property(fc.record({...}), (props) => {
       const serverHTML = renderToString(<Component {...props} />);
       const clientHTML = renderToString(<Component {...props} />);
       return serverHTML === clientHTML;
     })
   );
   ```

2. **Property 2: Emotion Cache Consistency**
   ```typescript
   // For any MUI component, styles should be consistent
   fc.assert(
     fc.property(fc.record({...}), (props) => {
       const serverStyles = extractCriticalToChunks(serverHTML);
       const clientStyles = extractCriticalToChunks(clientHTML);
       return deepEqual(serverStyles, clientStyles);
     })
   );
   ```

### Manual Testing Checklist

- [ ] Navigate to dashboard - no hydration errors in console
- [ ] Resize browser window - sidebar responds correctly
- [ ] Open/close sidebar - no visual glitches
- [ ] Refresh page - consistent initial render
- [ ] Test in different browsers (Chrome, Firefox, Safari, Edge)
- [ ] Test with React DevTools - no hydration warnings
- [ ] Test with slow network - no FOUC (Flash of Unstyled Content)

## Implementation Notes

### Critical Path

1. **Fix Theme Configuration** (Highest Priority)
   - Create missing `theme.ts` file
   - Import and use in layout

2. **Fix MainLayout Hydration** (High Priority)
   - Update sidebar state initialization
   - Fix media query usage
   - Add mounted state tracking

3. **Enhance Emotion Cache** (Medium Priority)
   - Verify cache configuration
   - Add SSR style extraction if missing

4. **Add Monitoring** (Low Priority)
   - Integrate error tracking
   - Add hydration error logging

### Performance Considerations

- **Minimize Re-renders**: Use `React.memo` for expensive components
- **Lazy Load**: Use dynamic imports for heavy components
- **Code Splitting**: Split MUI components into separate chunks
- **Cache Optimization**: Ensure emotion cache is reused efficiently

### Browser Compatibility

- **Modern Browsers**: Full support (Chrome 90+, Firefox 88+, Safari 14+, Edge 90+)
- **Legacy Browsers**: Graceful degradation with polyfills
- **Mobile Browsers**: Test on iOS Safari and Chrome Android

### Accessibility

- **Keyboard Navigation**: Ensure all interactive elements are keyboard accessible
- **Screen Readers**: Test with NVDA/JAWS/VoiceOver
- **Focus Management**: Maintain focus during hydration
- **ARIA Attributes**: Ensure ARIA attributes are consistent between server and client

## Migration Strategy

### Phase 1: Preparation (Day 1)
1. Audit current codebase for hydration issues
2. Create theme configuration file
3. Set up testing infrastructure

### Phase 2: Core Fixes (Days 2-3)
1. Fix MainLayout hydration issues
2. Enhance Emotion cache provider
3. Create SSR-safe utility hooks

### Phase 3: Testing (Day 4)
1. Run unit tests
2. Run integration tests
3. Manual testing across browsers

### Phase 4: Monitoring (Day 5)
1. Add error tracking
2. Deploy to staging
3. Monitor for hydration errors

### Phase 5: Production (Day 6)
1. Deploy to production
2. Monitor error rates
3. Address any remaining issues

## Dependencies

### Required Packages
- `@mui/material` (existing)
- `@mui/material-nextjs` (existing)
- `@emotion/react` (existing)
- `@emotion/cache` (existing)
- `@emotion/server` (may need to add)

### Development Dependencies
- `@testing-library/react` (for testing)
- `@fast-check/jest` (for property-based testing)
- `@sentry/nextjs` (for error monitoring)

## Rollback Plan

If hydration errors persist after implementation:

1. **Immediate Rollback**:
   - Revert to previous working version
   - Disable SSR for affected components using `dynamic` import

2. **Temporary Workaround**:
   - Force client-side rendering for MainLayout
   - Add suppressHydrationWarning (temporary only)

3. **Investigation**:
   - Collect detailed error logs
   - Reproduce in isolated environment
   - Identify root cause

4. **Alternative Approach**:
   - Consider using different MUI SSR approach
   - Evaluate switching to styled-components
   - Consult MUI documentation and community

## Success Criteria

1. **Zero Hydration Errors**: No hydration errors in console during normal usage
2. **Consistent Rendering**: Server and client HTML match exactly
3. **Performance**: No degradation in page load times
4. **User Experience**: No visual glitches or FOUC
5. **Browser Compatibility**: Works across all supported browsers
6. **Monitoring**: Error tracking in place and showing zero hydration errors
