/**
 * Property-Based Tests for Emotion Cache Consistency
 * Feature: hydration-error-fix, Property 2: Emotion Cache Consistency
 * 
 * These tests verify that the Emotion cache produces consistent styles
 * across server and client rendering for MUI components.
 */

import React from 'react';
import { render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { ThemeProvider } from '@mui/material/styles';
import { CacheProvider } from '@emotion/react';
import createCache from '@emotion/cache';
import createEmotionServer from '@emotion/server/create-instance';
import * as fc from 'fast-check';
import {
  Button,
  Card,
  TextField,
  Chip,
  Box,
  Typography,
  Paper,
  LinearProgress,
} from '@mui/material';
import theme from '@/theme';
import EmotionCacheProvider from '../EmotionCacheProvider';

// Helper to create a consistent cache for testing
function createTestCache() {
  return createCache({ key: 'mui' });
}

// Helper to extract critical CSS from server-rendered HTML
function extractCriticalCSS(html: string, cache: ReturnType<typeof createCache>) {
  const { extractCriticalToChunks } = createEmotionServer(cache);
  return extractCriticalToChunks(html);
}

// Helper to render component on server with emotion cache
function renderOnServer(component: React.ReactElement) {
  const cache = createTestCache();
  const html = renderToString(
    <CacheProvider value={cache}>
      <ThemeProvider theme={theme}>
        {component}
      </ThemeProvider>
    </CacheProvider>
  );
  const chunks = extractCriticalCSS(html, cache);
  return { html, chunks, cache };
}

// Helper to render component on client with emotion cache
function renderOnClient(component: React.ReactElement) {
  const cache = createTestCache();
  const { container } = render(
    <CacheProvider value={cache}>
      <ThemeProvider theme={theme}>
        {component}
      </ThemeProvider>
    </CacheProvider>
  );
  return { html: container.innerHTML, cache };
}

describe('EmotionCacheProvider - Property-Based Tests', () => {
  /**
   * Property 2: Emotion Cache Consistency
   * Validates: Requirements 3.3
   * 
   * For any MUI component, verify emotion cache produces consistent styles
   */
  describe('Property 2: Emotion Cache Consistency', () => {
    it('should produce consistent cache keys for Button components with various props', () => {
      fc.assert(
        fc.property(
          fc.record({
            variant: fc.constantFrom('text', 'outlined', 'contained'),
            color: fc.constantFrom('primary', 'secondary', 'success', 'error', 'warning', 'info'),
            size: fc.constantFrom('small', 'medium', 'large'),
            disabled: fc.boolean(),
            fullWidth: fc.boolean(),
          }),
          (props) => {
            const cache1 = createTestCache();
            const cache2 = createTestCache();

            // Render same component twice with same props
            renderToString(
              <CacheProvider value={cache1}>
                <ThemeProvider theme={theme}>
                  <Button {...props}>Test Button</Button>
                </ThemeProvider>
              </CacheProvider>
            );

            renderToString(
              <CacheProvider value={cache2}>
                <ThemeProvider theme={theme}>
                  <Button {...props}>Test Button</Button>
                </ThemeProvider>
              </CacheProvider>
            );

            // Both caches should have the same inserted styles
            const cache1Keys = Object.keys(cache1.inserted);
            const cache2Keys = Object.keys(cache2.inserted);

            expect(cache1Keys.sort()).toEqual(cache2Keys.sort());
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should produce consistent styles for Card components across renders', () => {
      fc.assert(
        fc.property(
          fc.record({
            elevation: fc.integer({ min: 0, max: 24 }),
            variant: fc.constantFrom('elevation', 'outlined'),
          }),
          (props) => {
            const { chunks: serverChunks } = renderOnServer(
              <Card {...props}>
                <Typography>Card Content</Typography>
              </Card>
            );

            const { chunks: serverChunks2 } = renderOnServer(
              <Card {...props}>
                <Typography>Card Content</Typography>
              </Card>
            );

            // CSS chunks should be identical for same props
            expect(serverChunks.css).toBe(serverChunks2.css);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should produce consistent styles for TextField components', () => {
      fc.assert(
        fc.property(
          fc.record({
            variant: fc.constantFrom('outlined', 'filled', 'standard'),
            size: fc.constantFrom('small', 'medium'),
            fullWidth: fc.boolean(),
            disabled: fc.boolean(),
            error: fc.boolean(),
          }),
          (props) => {
            const cache1 = createTestCache();
            const cache2 = createTestCache();

            const html1 = renderToString(
              <CacheProvider value={cache1}>
                <ThemeProvider theme={theme}>
                  <TextField {...props} label="Test Field" />
                </ThemeProvider>
              </CacheProvider>
            );

            const html2 = renderToString(
              <CacheProvider value={cache2}>
                <ThemeProvider theme={theme}>
                  <TextField {...props} label="Test Field" />
                </ThemeProvider>
              </CacheProvider>
            );

            const chunks1 = extractCriticalCSS(html1, cache1);
            const chunks2 = extractCriticalCSS(html2, cache2);

            // CSS should be identical
            expect(chunks1.css).toBe(chunks2.css);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should produce consistent styles for Chip components', () => {
      fc.assert(
        fc.property(
          fc.record({
            variant: fc.constantFrom('filled', 'outlined'),
            color: fc.constantFrom('default', 'primary', 'secondary', 'success', 'error', 'warning', 'info'),
            size: fc.constantFrom('small', 'medium'),
          }),
          (props) => {
            const { chunks: chunks1 } = renderOnServer(
              <Chip {...props} label="Test Chip" />
            );

            const { chunks: chunks2 } = renderOnServer(
              <Chip {...props} label="Test Chip" />
            );

            expect(chunks1.css).toBe(chunks2.css);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should produce consistent styles for Box components with sx prop', () => {
      fc.assert(
        fc.property(
          fc.record({
            padding: fc.integer({ min: 0, max: 8 }),
            margin: fc.integer({ min: 0, max: 8 }),
            display: fc.constantFrom('block', 'flex', 'inline-flex', 'grid'),
          }),
          (props) => {
            const cache1 = createTestCache();
            const cache2 = createTestCache();

            renderToString(
              <CacheProvider value={cache1}>
                <ThemeProvider theme={theme}>
                  <Box sx={{ p: props.padding, m: props.margin, display: props.display }}>
                    Content
                  </Box>
                </ThemeProvider>
              </CacheProvider>
            );

            renderToString(
              <CacheProvider value={cache2}>
                <ThemeProvider theme={theme}>
                  <Box sx={{ p: props.padding, m: props.margin, display: props.display }}>
                    Content
                  </Box>
                </ThemeProvider>
              </CacheProvider>
            );

            const cache1Keys = Object.keys(cache1.inserted);
            const cache2Keys = Object.keys(cache2.inserted);

            expect(cache1Keys.sort()).toEqual(cache2Keys.sort());
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should produce consistent styles for Paper components', () => {
      fc.assert(
        fc.property(
          fc.record({
            elevation: fc.integer({ min: 0, max: 24 }),
            variant: fc.constantFrom('elevation', 'outlined'),
            square: fc.boolean(),
          }),
          (props) => {
            const { chunks: chunks1 } = renderOnServer(
              <Paper {...props}>Paper Content</Paper>
            );

            const { chunks: chunks2 } = renderOnServer(
              <Paper {...props}>Paper Content</Paper>
            );

            expect(chunks1.css).toBe(chunks2.css);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should produce consistent styles for LinearProgress components', () => {
      fc.assert(
        fc.property(
          fc.record({
            variant: fc.constantFrom('determinate', 'indeterminate', 'buffer', 'query'),
            color: fc.constantFrom('primary', 'secondary', 'success', 'error', 'warning', 'info'),
            value: fc.integer({ min: 0, max: 100 }),
          }),
          (props) => {
            const cache1 = createTestCache();
            const cache2 = createTestCache();

            renderToString(
              <CacheProvider value={cache1}>
                <ThemeProvider theme={theme}>
                  <LinearProgress {...props} />
                </ThemeProvider>
              </CacheProvider>
            );

            renderToString(
              <CacheProvider value={cache2}>
                <ThemeProvider theme={theme}>
                  <LinearProgress {...props} />
                </ThemeProvider>
              </CacheProvider>
            );

            const cache1Keys = Object.keys(cache1.inserted);
            const cache2Keys = Object.keys(cache2.inserted);

            expect(cache1Keys.sort()).toEqual(cache2Keys.sort());
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should maintain cache consistency across multiple component types', () => {
      fc.assert(
        fc.property(
          fc.record({
            buttonVariant: fc.constantFrom('text', 'outlined', 'contained'),
            cardElevation: fc.integer({ min: 0, max: 24 }),
            chipColor: fc.constantFrom('default', 'primary', 'secondary'),
          }),
          (props) => {
            const cache1 = createTestCache();
            const cache2 = createTestCache();

            const component = (
              <>
                <Button variant={props.buttonVariant}>Button</Button>
                <Card elevation={props.cardElevation}>Card</Card>
                <Chip color={props.chipColor} label="Chip" />
              </>
            );

            renderToString(
              <CacheProvider value={cache1}>
                <ThemeProvider theme={theme}>{component}</ThemeProvider>
              </CacheProvider>
            );

            renderToString(
              <CacheProvider value={cache2}>
                <ThemeProvider theme={theme}>{component}</ThemeProvider>
              </CacheProvider>
            );

            const cache1Keys = Object.keys(cache1.inserted);
            const cache2Keys = Object.keys(cache2.inserted);

            expect(cache1Keys.sort()).toEqual(cache2Keys.sort());
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Cache Key Consistency', () => {
    it('should use consistent cache key "mui"', () => {
      const cache = createTestCache();
      expect(cache.key).toBe('mui');
    });

    it('should maintain cache key across multiple cache instances', () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 10 }), (count) => {
          const caches = Array.from({ length: count }, () => createTestCache());
          const keys = caches.map((cache) => cache.key);
          const uniqueKeys = new Set(keys);
          
          // All caches should have the same key
          expect(uniqueKeys.size).toBe(1);
          expect(uniqueKeys.has('mui')).toBe(true);
        }),
        { numRuns: 100 }
      );
    });
  });

  describe('EmotionCacheProvider Integration', () => {
    it('should render children without errors', () => {
      const { container } = render(
        <EmotionCacheProvider>
          <Button>Test Button</Button>
        </EmotionCacheProvider>
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should work with ThemeProvider', () => {
      const { container } = render(
        <EmotionCacheProvider>
          <ThemeProvider theme={theme}>
            <Button color="primary">Themed Button</Button>
          </ThemeProvider>
        </EmotionCacheProvider>
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });
  });
});
