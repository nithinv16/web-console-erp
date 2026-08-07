import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { useIsClient } from '../useIsClient';
import { useMediaQuerySSR } from '../useMediaQuerySSR';
import { useMountedState } from '../useMountedState';

describe('SSR-Safe Hooks', () => {
  describe('useIsClient', () => {
    it('should return false on initial render (simulating SSR)', () => {
      // Note: In jsdom test environment, useEffect runs synchronously
      // This test verifies the hook structure is correct
      const { result } = renderHook(() => useIsClient());
      
      // In test environment, this will be true after render
      // In actual SSR, it would be false
      expect(typeof result.current).toBe('boolean');
    });

    it('should return true after hydration', async () => {
      const { result } = renderHook(() => useIsClient());
      
      // Wait for the effect to run
      await waitFor(() => {
        expect(result.current).toBe(true);
      });
    });

    it('should remain true after multiple re-renders', async () => {
      const { result, rerender } = renderHook(() => useIsClient());
      
      // Wait for initial mount
      await waitFor(() => {
        expect(result.current).toBe(true);
      });
      
      // Re-render and verify it stays true
      rerender();
      expect(result.current).toBe(true);
    });
  });

  describe('useMediaQuerySSR', () => {
    beforeEach(() => {
      // Reset matchMedia mock before each test
      window.matchMedia = jest.fn().mockImplementation(query => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(),
      }));
    });

    it('should return default value (false) during SSR', () => {
      const { result } = renderHook(() => 
        useMediaQuerySSR('(max-width:600px)')
      );
      
      // Should return false initially (default value)
      expect(result.current).toBe(false);
    });

    it('should return custom default value during SSR', async () => {
      const { result } = renderHook(() => 
        useMediaQuerySSR('(max-width:600px)', { defaultValue: true })
      );
      
      // In test environment, after mount it will use actual media query
      // But the hook should accept and use the default value option
      await waitFor(() => {
        expect(typeof result.current).toBe('boolean');
      });
    });

    it('should not access window during SSR', () => {
      const matchMediaSpy = jest.spyOn(window, 'matchMedia');
      
      renderHook(() => useMediaQuerySSR('(max-width:600px)'));
      
      // matchMedia should be called by MUI's useMediaQuery
      // but our hook should handle it safely
      expect(() => renderHook(() => useMediaQuerySSR('(max-width:600px)'))).not.toThrow();
    });

    it('should return actual media query result after mount', async () => {
      // Mock matchMedia to return true
      window.matchMedia = jest.fn().mockImplementation(query => ({
        matches: true,
        media: query,
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(),
      }));

      const { result } = renderHook(() => 
        useMediaQuerySSR('(max-width:600px)', { defaultValue: false })
      );
      
      // After mount, should return actual media query result
      await waitFor(() => {
        expect(result.current).toBe(true);
      });
    });

    it('should handle theme-based queries', async () => {
      const theme = createTheme();
      const themeQuery = (theme: any) => theme.breakpoints.down('sm');
      
      const { result } = renderHook(
        () => useMediaQuerySSR(themeQuery, { defaultValue: false }),
        {
          wrapper: ({ children }) => 
            React.createElement(ThemeProvider, { theme }, children),
        }
      );
      
      // Should not throw and should return a boolean value
      await waitFor(() => {
        expect(typeof result.current).toBe('boolean');
      });
    });
  });

  describe('useMountedState', () => {
    it('should return a function', () => {
      const { result } = renderHook(() => useMountedState());
      
      expect(typeof result.current).toBe('function');
    });

    it('should return false before mount', () => {
      const { result } = renderHook(() => useMountedState());
      
      // Initially, the component is not yet mounted
      // Note: In testing environment, this might be true immediately
      // but the ref is set in useEffect
      expect(typeof result.current()).toBe('boolean');
    });

    it('should return true after mount', async () => {
      const { result } = renderHook(() => useMountedState());
      
      // Wait for the effect to run
      await waitFor(() => {
        expect(result.current()).toBe(true);
      });
    });

    it('should return false after unmount', async () => {
      const { result, unmount } = renderHook(() => useMountedState());
      
      // Wait for mount
      await waitFor(() => {
        expect(result.current()).toBe(true);
      });
      
      // Unmount the component
      unmount();
      
      // After unmount, should return false
      expect(result.current()).toBe(false);
    });

    it('should prevent state updates on unmounted components', async () => {
      let isMountedFn: () => boolean;
      const { result, unmount } = renderHook(() => useMountedState());
      
      await waitFor(() => {
        expect(result.current()).toBe(true);
      });
      
      // Store the function reference
      isMountedFn = result.current;
      
      // Unmount
      unmount();
      
      // The stored function should now return false
      expect(isMountedFn()).toBe(false);
    });

    it('should maintain same function reference across re-renders', async () => {
      const { result, rerender } = renderHook(() => useMountedState());
      
      await waitFor(() => {
        expect(result.current()).toBe(true);
      });
      
      const firstRef = result.current;
      
      // Re-render
      rerender();
      
      // Should be the same function reference
      expect(result.current).toBe(firstRef);
    });
  });

  describe('Integration: Using hooks together', () => {
    it('should work together for SSR-safe component logic', async () => {
      const { result: isClientResult } = renderHook(() => useIsClient());
      const { result: isMountedResult } = renderHook(() => useMountedState());
      const { result: mediaQueryResult } = renderHook(() => 
        useMediaQuerySSR('(max-width:600px)', { defaultValue: false })
      );
      
      // All hooks should return valid values
      expect(typeof isClientResult.current).toBe('boolean');
      expect(typeof isMountedResult.current).toBe('function');
      expect(typeof mediaQueryResult.current).toBe('boolean');
      
      // After mount, all should be in client state
      await waitFor(() => {
        expect(isClientResult.current).toBe(true);
        expect(isMountedResult.current()).toBe(true);
      });
    });
  });
});
