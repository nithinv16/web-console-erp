/**
 * Hydration Error Monitoring Utility
 * 
 * Detects and logs React hydration errors in development and production.
 * Provides detailed error information with component traces.
 */

interface HydrationError {
  message: string;
  componentStack?: string;
  timestamp: number;
  url: string;
  userAgent: string;
}

interface HydrationMonitorConfig {
  enabled: boolean;
  logToConsole: boolean;
  logToServer: boolean;
  serverEndpoint?: string;
}

class HydrationMonitor {
  private config: HydrationMonitorConfig;
  private errors: HydrationError[] = [];
  private isClient: boolean;

  constructor(config: Partial<HydrationMonitorConfig> = {}) {
    this.isClient = typeof window !== 'undefined';
    this.config = {
      enabled: true,
      logToConsole: process.env.NODE_ENV === 'development',
      logToServer: process.env.NODE_ENV === 'production',
      serverEndpoint: '/api/monitoring/hydration-errors',
      ...config,
    };

    if (this.isClient && this.config.enabled) {
      this.initialize();
    }
  }

  private originalConsoleError: typeof console.error | null = null;
  private originalConsoleGroup: typeof console.group | null = null;
  private originalConsoleGroupEnd: typeof console.groupEnd | null = null;

  private initialize(): void {
    // Listen for React hydration errors
    if (typeof window !== 'undefined') {
      // Save original console methods
      this.originalConsoleError = console.error;
      this.originalConsoleGroup = console.group;
      this.originalConsoleGroupEnd = console.groupEnd;

      // Capture console errors that contain hydration-related messages
      const originalError = this.originalConsoleError;
      
      // Only override if we have a valid original error function
      if (typeof originalError === 'function') {
        console.error = (...args: any[]) => {
          // Helper to safely serialize arguments (defined before use)
          const seen = new WeakSet();
          const safeSerialize = (arg: any): any => {
            if (arg === null || arg === undefined) return String(arg);
            if (typeof arg === 'string' || typeof arg === 'number' || typeof arg === 'boolean') return arg;
            if (arg instanceof Error) {
              return arg.message || String(arg);
            }
            if (typeof arg === 'object') {
              // Check for circular references
              if (seen.has(arg)) {
                return '[Circular]';
              }
              seen.add(arg);
              
              try {
                // Try to serialize with circular reference handling
                const circularRefs = new WeakSet();
                return JSON.stringify(arg, (key, value) => {
                  if (typeof value === 'object' && value !== null) {
                    if (circularRefs.has(value)) {
                      return '[Circular]';
                    }
                    circularRefs.add(value);
                  }
                  return value;
                });
              } catch (e) {
                return String(arg);
              }
            }
            return String(arg);
          };

          try {
            // Safely serialize error message for hydration check
            let errorMessage = '';
            try {
              errorMessage = args.map(arg => {
                const serialized = safeSerialize(arg);
                return typeof serialized === 'string' ? serialized : String(serialized);
              }).join(' ');
            } catch {
              errorMessage = 'Error occurred while processing error message';
            }
            
            // Check if this is a hydration error
            if (this.isHydrationError(errorMessage)) {
              this.captureHydrationError(errorMessage, args);
            }
          } catch (hydrationCheckError) {
            // Silently fail hydration check to not break error logging
          }

          // Always try to call the original console.error
          // Use the original args, but handle errors gracefully
          // Use a flag to prevent infinite recursion
          let logged = false;
          
          try {
            if (typeof originalError === 'function') {
              // Strategy 1: Try with call and individual args (most reliable, avoids apply issues)
              if (!logged) {
                try {
                  const limitedArgs = args.slice(0, 5);
                  if (limitedArgs.length === 0) {
                    originalError.call(console);
                  } else if (limitedArgs.length === 1) {
                    originalError.call(console, limitedArgs[0]);
                  } else if (limitedArgs.length === 2) {
                    originalError.call(console, limitedArgs[0], limitedArgs[1]);
                  } else if (limitedArgs.length === 3) {
                    originalError.call(console, limitedArgs[0], limitedArgs[1], limitedArgs[2]);
                  } else if (limitedArgs.length === 4) {
                    originalError.call(console, limitedArgs[0], limitedArgs[1], limitedArgs[2], limitedArgs[3]);
                  } else {
                    originalError.call(console, limitedArgs[0], limitedArgs[1], limitedArgs[2], limitedArgs[3], limitedArgs[4]);
                  }
                  logged = true;
                } catch (e) {
                  // Continue to next strategy
                }
              }
              
              // Strategy 2: Try with apply (only if call failed)
              if (!logged) {
                try {
                  originalError.apply(console, args);
                  logged = true;
                } catch (e) {
                  // Continue to next strategy
                }
              }
              
              // Strategy 3: Try with serialized args using call
              if (!logged) {
                try {
                  const safeArgs = args.map(safeSerialize).slice(0, 5);
                  if (safeArgs.length === 0) {
                    originalError.call(console);
                  } else if (safeArgs.length === 1) {
                    originalError.call(console, safeArgs[0]);
                  } else if (safeArgs.length === 2) {
                    originalError.call(console, safeArgs[0], safeArgs[1]);
                  } else if (safeArgs.length === 3) {
                    originalError.call(console, safeArgs[0], safeArgs[1], safeArgs[2]);
                  } else if (safeArgs.length === 4) {
                    originalError.call(console, safeArgs[0], safeArgs[1], safeArgs[2], safeArgs[3]);
                  } else {
                    originalError.call(console, safeArgs[0], safeArgs[1], safeArgs[2], safeArgs[3], safeArgs[4]);
                  }
                  logged = true;
                } catch (e) {
                  // Continue to next strategy
                }
              }
              
              // Strategy 4: Try with just the first arg
              if (!logged) {
                try {
                  const firstArg = safeSerialize(args[0]);
                  originalError.call(console, firstArg || 'Error occurred');
                  logged = true;
                } catch (e) {
                  // Continue to next strategy
                }
              }
              
              // Strategy 5: Try with a simple string message
              if (!logged) {
                try {
                  const errorMsg = args.length > 0 ? String(safeSerialize(args[0])) : 'Error occurred';
                  originalError.call(console, errorMsg);
                  logged = true;
                } catch (e) {
                  // Continue to last resort
                }
              }
            }
            
            // Last resort: Use native console methods (bypass our override)
            if (!logged) {
              try {
                // Try to get native console.error from prototype
                const nativeError = (console.constructor as any).prototype?.error || 
                                   (Object.getPrototypeOf(console) as any)?.error ||
                                   console.error;
                if (typeof nativeError === 'function' && nativeError !== originalError) {
                  try {
                    // Use call with first arg only
                    const firstArg = args.length > 0 ? safeSerialize(args[0]) : 'Error occurred';
                    nativeError.call(console, firstArg);
                  } catch {
                    // If that fails, try with simple message
                    try {
                      nativeError.call(console, 'Error occurred');
                    } catch {
                      // Last resort: use console.log
                      console.log('Error occurred (logging failed)');
                    }
                  }
                } else {
                  // Use console.log as absolute last resort
                  console.log('Error occurred (logging failed)');
                }
                logged = true;
              } catch (e) {
                // Absolute last resort: do nothing
              }
            }
          } catch (logError) {
            // If everything fails, silently fail - don't break the app
            // Don't try to log this error as it could cause infinite recursion
          }
        };
      }

      // Listen for unhandled errors
      window.addEventListener('error', (event) => {
        if (this.isHydrationError(event.message)) {
          this.captureHydrationError(event.message);
        }
      });
    }
  }

  private isHydrationError(message: string): boolean {
    const hydrationKeywords = [
      'hydration',
      'Hydration',
      'server HTML',
      'client-side',
      'did not match',
      'suppressHydrationWarning',
      'Text content does not match',
      'Expected server HTML',
    ];

    return hydrationKeywords.some(keyword => 
      message.toLowerCase().includes(keyword.toLowerCase())
    );
  }

  private captureHydrationError(message: string, args?: any[]): void {
    const error: HydrationError = {
      message: this.sanitizeErrorMessage(message),
      componentStack: this.extractComponentStack(args),
      timestamp: Date.now(),
      url: this.isClient ? window.location.href : '',
      userAgent: this.isClient ? navigator.userAgent : '',
    };

    this.errors.push(error);

    if (this.config.logToConsole) {
      this.logToConsole(error);
    }

    if (this.config.logToServer) {
      this.logToServer(error);
    }
  }

  private sanitizeErrorMessage(message: string): string {
    // Remove ANSI color codes and clean up the message
    return message
      .replace(/\x1b\[[0-9;]*m/g, '')
      .trim();
  }

  private extractComponentStack(args?: any[]): string | undefined {
    if (!args) return undefined;

    // Look for React component stack in the error arguments
    for (const arg of args) {
      if (typeof arg === 'string' && arg.includes('at ')) {
        return arg;
      }
      if (arg && typeof arg === 'object' && arg.componentStack) {
        return arg.componentStack;
      }
    }

    return undefined;
  }

  private logToConsole(error: HydrationError): void {
    // Use original console methods to avoid infinite loop
    const group = this.originalConsoleGroup || console.group;
    // warn, not error: React has already reported this hydration error itself. Re-logging
    // it with console.error made the dev overlay count each one four more times.
    const log = console.warn;
    const groupEnd = this.originalConsoleGroupEnd || console.groupEnd;

    group.call(console, '🔴 Hydration Error Detected');
    log.call(console, 'Message:', error.message);
    log.call(console, 'URL:', error.url);
    log.call(console, 'Timestamp:', new Date(error.timestamp).toISOString());
    
    if (error.componentStack) {
      group.call(console, 'Component Stack:');
      log.call(console, error.componentStack);
      groupEnd.call(console);
    }
    
    groupEnd.call(console);
  }

  private async logToServer(error: HydrationError): Promise<void> {
    if (!this.config.serverEndpoint) return;

    try {
      await fetch(this.config.serverEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(error),
      });
    } catch (err) {
      // Silently fail - don't want monitoring to break the app
      if (process.env.NODE_ENV === 'development') {
        console.warn('Failed to log hydration error to server:', err);
      }
    }
  }

  /**
   * Get all captured hydration errors
   */
  public getErrors(): HydrationError[] {
    return [...this.errors];
  }

  /**
   * Clear all captured errors
   */
  public clearErrors(): void {
    this.errors = [];
  }

  /**
   * Check if any hydration errors have been detected
   */
  public hasErrors(): boolean {
    return this.errors.length > 0;
  }

  /**
   * Get the count of hydration errors
   */
  public getErrorCount(): number {
    return this.errors.length;
  }
}

// Singleton instance
let monitorInstance: HydrationMonitor | null = null;

/**
 * Initialize the hydration monitor
 */
export function initHydrationMonitor(config?: Partial<HydrationMonitorConfig>): HydrationMonitor {
  if (!monitorInstance) {
    monitorInstance = new HydrationMonitor(config);
  }
  return monitorInstance;
}

/**
 * Get the hydration monitor instance
 */
export function getHydrationMonitor(): HydrationMonitor | null {
  return monitorInstance;
}

export default HydrationMonitor;
