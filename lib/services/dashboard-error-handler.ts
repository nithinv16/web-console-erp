// @ts-nocheck
/**
 * Dashboard Error Handler
 * 
 * Provides centralized error handling and retry logic for dashboard operations.
 * Implements exponential backoff retry strategy and context-specific error messages.
 * 
 * Requirements: 5.3, 5.4, 5.5
 */

import toast from 'react-hot-toast';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface RetryOptions {
  maxRetries?: number;
  baseDelay?: number;
  onRetry?: (attempt: number, error: Error) => void;
}

export type ErrorContext = 
  | 'dashboard_stats'
  | 'recent_orders'
  | 'quick_add_products'
  | 'essential_data'
  | 'pagination'
  | 'prefetch';

// ============================================================================
// Dashboard Error Handler Class
// ============================================================================

export class DashboardErrorHandler {
  /**
   * Handle fetch errors with context-specific messages
   * Detects error types and provides appropriate user feedback
   * 
   * @param error - The error that occurred
   * @param context - The context where the error occurred
   * @returns Promise that resolves after handling the error
   */
  static async handleFetchError(error: Error, context: ErrorContext): Promise<void> {
    console.error(`Dashboard error in ${context}:`, error);

    // Check if it's a network error
    if (this.isNetworkError(error)) {
      toast.error('Network error. Please check your connection and try again.');
      return;
    }

    // Check if it's an authentication error
    if (this.isAuthError(error)) {
      toast.error('Session expired. Please log in again.');
      // Redirect to login after a short delay
      setTimeout(() => {
        window.location.href = '/login';
      }, 2000);
      return;
    }

    // Check if it's a permission error
    if (this.isPermissionError(error)) {
      toast.error('You do not have permission to access this data.');
      return;
    }

    // Check if it's a timeout error
    if (this.isTimeoutError(error)) {
      toast.error('Request timed out. Please try again.');
      return;
    }

    // Context-specific error messages
    const contextMessages: Record<ErrorContext, string> = {
      dashboard_stats: 'Failed to load dashboard statistics',
      recent_orders: 'Failed to load recent orders',
      quick_add_products: 'Failed to load products',
      essential_data: 'Failed to load dashboard data',
      pagination: 'Failed to load more products',
      prefetch: 'Failed to prefetch data'
    };

    const message = contextMessages[context] || 'An error occurred';
    toast.error(`${message}. Please try again.`);
  }

  /**
   * Retry a function with exponential backoff
   * Implements 2^n * baseDelay retry strategy
   * 
   * @param fn - The async function to retry
   * @param options - Retry configuration options
   * @returns Promise that resolves with the function result or rejects with the last error
   */
  static async retryWithBackoff<T>(
    fn: () => Promise<T>,
    options: RetryOptions = {}
  ): Promise<T> {
    const {
      maxRetries = 3,
      baseDelay = 1000,
      onRetry
    } = options;

    let lastError: Error | null = null;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        // Attempt to execute the function
        return await fn();
      } catch (error) {
        lastError = error as Error;

        // If this was the last attempt, throw the error
        if (attempt === maxRetries - 1) {
          break;
        }

        // Calculate exponential backoff delay: 2^attempt * baseDelay
        const delay = Math.pow(2, attempt) * baseDelay;

        // Call retry callback if provided
        if (onRetry) {
          onRetry(attempt + 1, lastError);
        }

        // Log retry attempt
        console.warn(
          `Retry attempt ${attempt + 1}/${maxRetries} after ${delay}ms delay`,
          lastError.message
        );

        // Wait before retrying
        await this.delay(delay);
      }
    }

    // All retries failed, throw the last error
    throw lastError!;
  }

  /**
   * Retry a function with user feedback
   * Shows toast notifications for retry attempts
   * 
   * @param fn - The async function to retry
   * @param context - The context for error messages
   * @param options - Retry configuration options
   * @returns Promise that resolves with the function result
   */
  static async retryWithFeedback<T>(
    fn: () => Promise<T>,
    context: ErrorContext,
    options: RetryOptions = {}
  ): Promise<T> {
    try {
      return await this.retryWithBackoff(fn, {
        ...options,
        onRetry: (attempt, error) => {
          // Show retry notification
          toast.loading(`Retrying... (Attempt ${attempt}/${options.maxRetries || 3})`, {
            duration: 1000
          });

          // Call custom onRetry if provided
          if (options.onRetry) {
            options.onRetry(attempt, error);
          }
        }
      });
    } catch (error) {
      // Handle the final error after all retries failed
      await this.handleFetchError(error as Error, context);
      throw error;
    }
  }

  // ==========================================================================
  // Error Detection Methods
  // ==========================================================================

  /**
   * Check if error is a network error
   */
  private static isNetworkError(error: Error): boolean {
    const message = error.message.toLowerCase();
    return (
      message.includes('network') ||
      message.includes('fetch') ||
      message.includes('connection') ||
      message.includes('offline') ||
      error.name === 'NetworkError' ||
      error.name === 'TypeError' && message.includes('failed to fetch')
    );
  }

  /**
   * Check if error is an authentication error
   */
  private static isAuthError(error: Error): boolean {
    const message = error.message.toLowerCase();
    return (
      message.includes('auth') ||
      message.includes('unauthorized') ||
      message.includes('401') ||
      message.includes('unauthenticated') ||
      message.includes('session expired') ||
      message.includes('invalid token')
    );
  }

  /**
   * Check if error is a permission error
   */
  private static isPermissionError(error: Error): boolean {
    const message = error.message.toLowerCase();
    return (
      message.includes('permission') ||
      message.includes('forbidden') ||
      message.includes('403') ||
      message.includes('access denied')
    );
  }

  /**
   * Check if error is a timeout error
   */
  private static isTimeoutError(error: Error): boolean {
    const message = error.message.toLowerCase();
    return (
      message.includes('timeout') ||
      message.includes('timed out') ||
      message.includes('408') ||
      error.name === 'TimeoutError'
    );
  }

  // ==========================================================================
  // Utility Methods
  // ==========================================================================

  /**
   * Delay execution for a specified duration
   * @param ms - Milliseconds to delay
   */
  private static delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Create a user-friendly error message from an error object
   * @param error - The error to format
   * @param context - The context where the error occurred
   * @returns Formatted error message
   */
  static formatErrorMessage(error: Error, context: ErrorContext): string {
    if (this.isNetworkError(error)) {
      return 'Network connection issue. Please check your internet connection.';
    }

    if (this.isAuthError(error)) {
      return 'Your session has expired. Please log in again.';
    }

    if (this.isPermissionError(error)) {
      return 'You do not have permission to perform this action.';
    }

    if (this.isTimeoutError(error)) {
      return 'The request took too long. Please try again.';
    }

    const contextMessages: Record<ErrorContext, string> = {
      dashboard_stats: 'Unable to load dashboard statistics',
      recent_orders: 'Unable to load recent orders',
      quick_add_products: 'Unable to load products',
      essential_data: 'Unable to load dashboard data',
      pagination: 'Unable to load more products',
      prefetch: 'Unable to prefetch data'
    };

    return contextMessages[context] || 'An unexpected error occurred';
  }

  /**
   * Check if an error is retryable
   * Some errors (like auth errors) should not be retried
   * 
   * @param error - The error to check
   * @returns True if the error is retryable
   */
  static isRetryableError(error: Error): boolean {
    // Don't retry auth or permission errors
    if (this.isAuthError(error) || this.isPermissionError(error)) {
      return false;
    }

    // Retry network and timeout errors
    return this.isNetworkError(error) || this.isTimeoutError(error);
  }
}
