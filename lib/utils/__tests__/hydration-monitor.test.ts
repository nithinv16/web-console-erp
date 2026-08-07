/**
 * Tests for Hydration Error Monitoring
 * 
 * Requirements tested:
 * - 6.1: Error detection in development
 * - 6.2: Error logging functionality
 * - 6.4: Component trace extraction
 */

import HydrationMonitor, { initHydrationMonitor, getHydrationMonitor } from '../hydration-monitor';

describe('HydrationMonitor', () => {
  let originalConsoleError: typeof console.error;
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    // Save original console.error
    originalConsoleError = console.error;
    
    // Mock console.error
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    
    // Mock fetch for server logging
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      } as Response)
    );

    // Mock window and navigator
    Object.defineProperty(global, 'window', {
      value: {
        location: { href: 'http://localhost:3000/test' },
        addEventListener: jest.fn(),
      },
      writable: true,
    });

    Object.defineProperty(global, 'navigator', {
      value: { userAgent: 'Test Browser' },
      writable: true,
    });
  });

  afterEach(() => {
    // Restore console.error
    console.error = originalConsoleError;
    consoleErrorSpy.mockRestore();
    jest.clearAllMocks();
  });

  describe('Error Detection', () => {
    it('should detect hydration errors from console.error', () => {
      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: false,
        logToServer: false,
      });

      // Trigger a hydration error
      console.error('Hydration failed because the initial UI does not match');

      expect(monitor.hasErrors()).toBe(true);
      expect(monitor.getErrorCount()).toBe(1);
    });

    it('should detect various hydration error patterns', () => {
      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: false,
        logToServer: false,
      });

      const hydrationMessages = [
        'Hydration failed',
        'Text content does not match server-rendered HTML',
        'Expected server HTML to contain',
        'Warning: Did not expect server HTML to contain',
        'suppressHydrationWarning',
      ];

      hydrationMessages.forEach(msg => {
        console.error(msg);
      });

      expect(monitor.getErrorCount()).toBe(hydrationMessages.length);
    });

    it('should not detect non-hydration errors', () => {
      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: false,
        logToServer: false,
      });

      console.error('Regular error message');
      console.error('Network request failed');
      console.error('Undefined variable');

      expect(monitor.hasErrors()).toBe(false);
      expect(monitor.getErrorCount()).toBe(0);
    });
  });

  describe('Error Logging', () => {
    it('should log to console in development mode', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';

      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: true,
        logToServer: false,
      });

      console.error('Hydration error occurred');

      // Check that console.error was called (original + our logging)
      expect(consoleErrorSpy).toHaveBeenCalled();

      process.env.NODE_ENV = originalEnv;
    });

    it('should send errors to server in production mode', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: false,
        logToServer: true,
        serverEndpoint: '/api/monitoring/hydration-errors',
      });

      console.error('Hydration error in production');

      // Wait for async fetch call
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(global.fetch).toHaveBeenCalledWith(
        '/api/monitoring/hydration-errors',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        })
      );

      process.env.NODE_ENV = originalEnv;
    });

    it('should handle server logging failures gracefully', async () => {
      global.fetch = jest.fn(() => Promise.reject(new Error('Network error')));

      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: false,
        logToServer: true,
      });

      // Should not throw
      expect(() => {
        console.error('Hydration error');
      }).not.toThrow();

      await new Promise(resolve => setTimeout(resolve, 100));
    });
  });

  describe('Component Trace Extraction', () => {
    it('should extract component stack from error arguments', () => {
      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: false,
        logToServer: false,
      });

      const componentStack = `
        at MainLayout (components/layout/MainLayout.tsx:45)
        at ThemeProvider
        at App
      `;

      console.error('Hydration error', componentStack);

      const errors = monitor.getErrors();
      expect(errors).toHaveLength(1);
      expect(errors[0].componentStack).toContain('MainLayout');
    });

    it('should handle errors without component stacks', () => {
      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: false,
        logToServer: false,
      });

      console.error('Hydration error without stack');

      const errors = monitor.getErrors();
      expect(errors).toHaveLength(1);
      expect(errors[0].componentStack).toBeUndefined();
    });
  });

  describe('Error Management', () => {
    it('should store error metadata correctly', () => {
      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: false,
        logToServer: false,
      });

      console.error('Hydration test error');

      const errors = monitor.getErrors();
      expect(errors).toHaveLength(1);
      expect(errors[0]).toMatchObject({
        message: expect.stringContaining('Hydration'),
        timestamp: expect.any(Number),
        url: 'http://localhost:3000/test',
        userAgent: 'Test Browser',
      });
    });

    it('should clear errors when requested', () => {
      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: false,
        logToServer: false,
      });

      console.error('Hydration error 1');
      console.error('Hydration error 2');

      expect(monitor.getErrorCount()).toBe(2);

      monitor.clearErrors();

      expect(monitor.getErrorCount()).toBe(0);
      expect(monitor.hasErrors()).toBe(false);
    });

    it('should return a copy of errors array', () => {
      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: false,
        logToServer: false,
      });

      console.error('Hydration error');

      const errors1 = monitor.getErrors();
      const errors2 = monitor.getErrors();

      expect(errors1).not.toBe(errors2); // Different array instances
      expect(errors1).toEqual(errors2); // Same content
    });
  });

  describe('Singleton Pattern', () => {
    it('should create a singleton instance', () => {
      const monitor1 = initHydrationMonitor();
      const monitor2 = initHydrationMonitor();

      expect(monitor1).toBe(monitor2);
    });

    it('should return the singleton instance', () => {
      const monitor = initHydrationMonitor();
      const retrieved = getHydrationMonitor();

      expect(retrieved).toBe(monitor);
    });
  });

  describe('Configuration', () => {
    it('should respect enabled flag', () => {
      const monitor = new HydrationMonitor({
        enabled: false,
        logToConsole: false,
        logToServer: false,
      });

      console.error('Hydration error');

      expect(monitor.hasErrors()).toBe(false);
    });

    it('should use default configuration', () => {
      const monitor = new HydrationMonitor();

      expect(monitor).toBeDefined();
      // Monitor should be initialized with defaults
    });
  });

  describe('Message Sanitization', () => {
    it('should remove ANSI color codes from error messages', () => {
      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: false,
        logToServer: false,
      });

      console.error('\x1b[31mHydration error\x1b[0m');

      const errors = monitor.getErrors();
      expect(errors[0].message).not.toContain('\x1b');
      expect(errors[0].message).toContain('Hydration error');
    });

    it('should trim whitespace from error messages', () => {
      const monitor = new HydrationMonitor({
        enabled: true,
        logToConsole: false,
        logToServer: false,
      });

      console.error('   Hydration error   ');

      const errors = monitor.getErrors();
      expect(errors[0].message).toBe('Hydration error');
    });
  });
});
