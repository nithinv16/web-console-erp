# Implementation Plan: Hydration Error Fix

## Overview
This implementation plan addresses React hydration errors in the Next.js application by ensuring server-client rendering consistency, particularly in the MainLayout component and MUI/Emotion configuration.

## Current State Analysis
- ✅ Theme configuration exists at `theme/index.ts` - SSR-compatible (no 'use client' directive)
- ✅ EmotionCacheProvider is implemented using `@mui/material-nextjs/v15-appRouter`
- ✅ MainLayout uses SSR-safe hooks (useMediaQuerySSR) for hydration safety
- ✅ SSR-safe utility hooks implemented (useIsClient, useMediaQuerySSR, useMountedState)
- ✅ ClientOnly wrapper component implemented
- ✅ Hydration error monitoring/logging implemented
- ✅ All unit tests for hooks and components completed
- ✅ Property-based tests for Emotion cache consistency completed
- ✅ Integration tests for MainLayout completed
- ⚠️ Missing comprehensive integration tests for full page hydration
- ⚠️ Missing property-based tests for HTML consistency and state initialization
- ⚠️ Documentation needs to be created

## Tasks

- [x] 1. Fix theme configuration for proper SSR support
  - Remove 'use client' directive from theme/index.ts (theme should be SSR-compatible)
  - Ensure theme object is created without client-side dependencies
  - Verify theme works correctly on both server and client
  - _Requirements: 3.1, 3.2, 3.4_

- [x] 2. Create SSR-safe utility hooks
  - _Requirements: 4.1, 4.2, 4.3_

- [x] 2.1 Implement useIsClient hook
  - Create `hooks/useIsClient.ts`
  - Hook returns false during SSR, true after hydration
  - Use useState and useEffect to track mounted state
  - _Requirements: 4.1_

- [x] 2.2 Implement useMediaQuerySSR hook
  - Create `hooks/useMediaQuerySSR.ts`
  - Wrap MUI's useMediaQuery with SSR-safe logic
  - Return default value during SSR, actual value after mount
  - Accept options for SSR default value
  - _Requirements: 4.1, 4.2_

- [x] 2.3 Implement useMountedState hook
  - Create `hooks/useMountedState.ts`
  - Track component mounted state
  - Prevent state updates on unmounted components
  - _Requirements: 4.2_

- [x] 2.4 Write unit tests for SSR-safe hooks
  - Test useIsClient returns false on server, true on client
  - Test useMediaQuerySSR doesn't access window during SSR
  - Test useMountedState tracks mount state correctly
  - _Requirements: 4.1, 4.2, 4.3_

- [x] 3. Create ClientOnly wrapper component
  - Create `components/common/ClientOnly.tsx`
  - Component renders nothing on server
  - Component renders children only after hydration
  - Support optional fallback prop for loading state
  - _Requirements: 4.1, 4.4_

- [x] 3.1 Write unit tests for ClientOnly component
  - Test renders nothing on server
  - Test renders children on client
  - Test fallback rendering
  - _Requirements: 4.4_

- [x] 4. Enhance MainLayout hydration safety
  - Update `components/layout/MainLayout.tsx`
  - Replace useMediaQuery with useMediaQuerySSR hook
  - Ensure all state initialization is SSR-safe
  - Add proper TypeScript types for all props
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 4.3_

- [x] 4.1 Write integration tests for MainLayout
  - Test sidebar state consistency
  - Test media query evaluation
  - Test menu interactions after hydration
  - _Requirements: 2.1, 2.5_

- [x] 5. Verify and enhance Emotion cache configuration
  - Review `components/providers/EmotionCacheProvider.tsx`
  - Ensure cache key is consistent between server and client
  - Verify AppRouterCacheProvider is properly configured
  - Test that styles are extracted on server and reused on client
  - _Requirements: 3.1, 3.2, 3.3_

- [x] 5.1 Write property-based tests for Emotion cache consistency
  - **Property 2: Emotion Cache Consistency**
  - For any MUI component, verify emotion cache produces consistent styles
  - Test with various component props
  - _Requirements: 3.3_
  - **Validates: Requirements 3.3**

- [x] 6. Add hydration error monitoring
  - Create `lib/utils/hydration-monitor.ts`
  - Implement error detection in development mode
  - Add error logging for production (integrate with existing monitoring)
  - Provide detailed error information with component traces
  - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [x] 6.1 Integrate hydration monitoring into root layout
  - Update `app/layout.tsx` to include hydration error boundary
  - Add error logging to console in development
  - Configure production error reporting
  - _Requirements: 6.1, 6.3_

- [x] 6.2 Write tests for hydration error monitoring
  - Test error detection in development
  - Test error logging functionality
  - Test component trace extraction
  - _Requirements: 6.1, 6.2, 6.4_

- [x] 7. Checkpoint - Verify hydration fixes
  - Run application in development mode
  - Check browser console for hydration errors
  - Test navigation to dashboard and other pages
  - Verify sidebar behavior on mobile and desktop
  - Test in multiple browsers (Chrome, Firefox, Safari, Edge)
  - Ensure all tests pass, ask the user if questions arise
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [ ] 8. Create comprehensive integration tests
  - Create `lib/__tests__/integration/hydration.test.ts`
  - Test full page hydration for dashboard
  - Test MainLayout hydration across different routes
  - Test interactive elements work post-hydration
  - Verify no hydration errors in test environment
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [ ] 8.1 Write property-based test for server-client HTML consistency
  - **Property 1: Server-Client HTML Consistency**
  - For any component, verify server HTML matches initial client render
  - Test with various props and state combinations
  - Use fast-check to generate random component props
  - _Requirements: 2.1_
  - **Validates: Requirements 2.1**

- [ ] 8.2 Write property-based test for state initialization consistency
  - **Property 4: State Initialization Consistency**
  - For any component with dynamic state, verify initial state is identical on server and client
  - Test with various initial conditions
  - Use fast-check to generate random initial states
  - _Requirements: 4.3_
  - **Validates: Requirements 4.3**

- [ ] 8.3 Write property-based test for hydration error absence
  - **Property 5: Hydration Error Absence**
  - For any page navigation, verify application completes hydration without errors
  - Test multiple navigation paths
  - Use fast-check to generate random navigation sequences
  - _Requirements: 5.1, 5.4_
  - **Validates: Requirements 5.1, 5.4**

- [ ] 9. Documentation and cleanup
  - Create `docs/hydration-fixes.md` documenting all fixes
  - Add inline comments explaining SSR-safe patterns in key files
  - Create `docs/troubleshooting/hydration-errors.md` guide
  - Audit codebase for any suppressHydrationWarning flags and remove if unnecessary
  - Update README.md with hydration best practices
  - _Requirements: 6.4_

## Notes

- Core hydration fixes are complete and tested
- Remaining tasks focus on comprehensive integration testing and documentation
- Property-based tests should run minimum 100 iterations as specified in design
- All existing tests are passing
- Focus on completing integration tests to validate end-to-end hydration behavior
- Documentation will help prevent future hydration issues
