/**
 * Centralized Error Handling Utility
 * 
 * Provides user-friendly error messages and retry mechanisms
 * Requirements: 11.3, 11.5
 */

import { toast } from 'react-hot-toast';

export interface ErrorHandlerOptions {
  showToast?: boolean;
  logError?: boolean;
  retryable?: boolean;
  fallbackMessage?: string;
  context?: string;
}

export interface RetryOptions {
  maxRetries?: number;
  retryDelay?: number;
  exponentialBackoff?: boolean;
  onRetry?: (attempt: number) => void;
}

/**
 * Error types for better categorization
 */
export enum ErrorType {
  NETWORK = 'NETWORK',
  AUTHENTICATION = 'AUTHENTICATION',
  AUTHORIZATION = 'AUTHORIZATION',
  VALIDATION = 'VALIDATION',
  NOT_FOUND = 'NOT_FOUND',
  SERVER = 'SERVER',
  DATABASE = 'DATABASE',
  UNKNOWN = 'UNKNOWN'
}

/**
 * User-friendly error messages
 */
const ERROR_MESSAGES: Record<ErrorType, string> = {
  [ErrorType.NETWORK]: 'Unable to connect to the server. Please check your internet connection and try again.',
  [ErrorType.AUTHENTICATION]: 'Your session has expired. Please log in again.',
  [ErrorType.AUTHORIZATION]: 'You don\'t have permission to perform this action.',
  [ErrorType.VALIDATION]: 'Please check your input and try again.',
  [ErrorType.NOT_FOUND]: 'The requested resource was not found.',
  [ErrorType.SERVER]: 'Something went wrong on our end. Please try again later.',
  [ErrorType.DATABASE]: 'Unable to access data. Please try again.',
  [ErrorType.UNKNOWN]: 'An unexpected error occurred. Please try again.'
};

/**
 * Determine error type from error object
 */
export function getErrorType(error: any): ErrorType {
  if (!error) return ErrorType.UNKNOWN;

  // Network errors
  if (error.message?.includes('fetch') || error.message?.includes('network')) {
    return ErrorType.NETWORK;
  }

  // HTTP status codes
  if (error.status || error.statusCode) {
    const status = error.status || error.statusCode;
    if (status === 401) return ErrorType.AUTHENTICATION;
    if (status === 403) return ErrorType.AUTHORIZATION;
    if (status === 404) return ErrorType.NOT_FOUND;
    if (status >= 400 && status < 500) return ErrorType.VALIDATION;
    if (status >= 500) return ErrorType.SERVER;
  }

  // Supabase errors
  if (error.code) {
    if (error.code === 'PGRST301') return ErrorType.AUTHENTICATION;
    if (error.code === 'PGRST116') return ErrorType.NOT_FOUND;
    if (error.code?.startsWith('23')) return ErrorType.DATABASE; // PostgreSQL constraint violations
  }

  // Database errors
  if (error.message?.includes('database') || error.message?.includes('query')) {
    return ErrorType.DATABASE;
  }

  return ErrorType.UNKNOWN;
}

/**
 * Get user-friendly error message
 */
export function getUserFriendlyMessage(error: any, context?: string): string {
  const errorType = getErrorType(error);
  let message = ERROR_MESSAGES[errorType];

  // Add context if provided
  if (context) {
    message = `${context}: ${message}`;
  }

  // Add specific details for validation errors
  if (errorType === ErrorType.VALIDATION && error.message) {
    message += ` (${error.message})`;
  }

  return message;
}

/**
 * Handle error with user-friendly message and optional retry
 */
export function handleError(
  error: any,
  options: ErrorHandlerOptions = {}
): void {
  const {
    showToast = true,
    logError = true,
    fallbackMessage,
    context
  } = options;

  // Log error for debugging
  if (logError) {
    console.error(`[Error Handler] ${context || 'Error'}:`, error);
  }

  // Get user-friendly message
  const message = fallbackMessage || getUserFriendlyMessage(error, context);

  // Show toast notification
  if (showToast) {
    const errorType = getErrorType(error);
    
    if (errorType === ErrorType.AUTHENTICATION) {
      toast.error(message, {
        duration: 5000,
        icon: '🔒'
      });
    } else if (errorType === ErrorType.NETWORK) {
      toast.error(message, {
        duration: 4000,
        icon: '📡'
      });
    } else {
      toast.error(message, {
        duration: 4000
      });
    }
  }
}

/**
 * Retry a function with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxRetries = 3,
    retryDelay = 1000,
    exponentialBackoff = true,
    onRetry
  } = options;

  let lastError: any;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      // Don't retry on certain error types
      const errorType = getErrorType(error);
      if (
        errorType === ErrorType.AUTHENTICATION ||
        errorType === ErrorType.AUTHORIZATION ||
        errorType === ErrorType.VALIDATION
      ) {
        throw error;
      }

      // If this was the last attempt, throw the error
      if (attempt === maxRetries) {
        throw error;
      }

      // Calculate delay with exponential backoff
      const delay = exponentialBackoff
        ? retryDelay * Math.pow(2, attempt)
        : retryDelay;

      // Notify about retry
      if (onRetry) {
        onRetry(attempt + 1);
      }

      // Wait before retrying
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}

/**
 * Wrap an async function with error handling
 */
export function withErrorHandling<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  options: ErrorHandlerOptions = {}
): T {
  return (async (...args: any[]) => {
    try {
      return await fn(...args);
    } catch (error) {
      handleError(error, options);
      throw error;
    }
  }) as T;
}

/**
 * Wrap an async function with retry logic
 */
export function withRetry<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  retryOptions: RetryOptions = {},
  errorOptions: ErrorHandlerOptions = {}
): T {
  return (async (...args: any[]) => {
    try {
      return await retryWithBackoff(
        () => fn(...args),
        retryOptions
      );
    } catch (error) {
      handleError(error, errorOptions);
      throw error;
    }
  }) as T;
}

/**
 * API call wrapper with error handling and retry
 */
export async function apiCall<T>(
  fn: () => Promise<T>,
  options: {
    context?: string;
    retry?: boolean;
    retryOptions?: RetryOptions;
    errorOptions?: ErrorHandlerOptions;
  } = {}
): Promise<T> {
  const {
    context,
    retry = false,
    retryOptions = {},
    errorOptions = {}
  } = options;

  const errorOpts: ErrorHandlerOptions = {
    context,
    ...errorOptions
  };

  try {
    if (retry) {
      return await retryWithBackoff(fn, {
        onRetry: (attempt) => {
          toast.loading(`Retrying... (Attempt ${attempt})`, {
            duration: 1000
          });
        },
        ...retryOptions
      });
    } else {
      return await fn();
    }
  } catch (error) {
    handleError(error, errorOpts);
    throw error;
  }
}

/**
 * Check if error is retryable
 */
export function isRetryableError(error: any): boolean {
  const errorType = getErrorType(error);
  return (
    errorType === ErrorType.NETWORK ||
    errorType === ErrorType.SERVER ||
    errorType === ErrorType.DATABASE
  );
}

/**
 * Format error for logging/reporting
 */
export function formatErrorForLogging(error: any, context?: string): {
  type: ErrorType;
  message: string;
  context?: string;
  stack?: string;
  timestamp: string;
} {
  return {
    type: getErrorType(error),
    message: error.message || String(error),
    context,
    stack: error.stack,
    timestamp: new Date().toISOString()
  };
}

/**
 * Error boundary fallback component props
 */
export interface ErrorFallbackProps {
  error: Error;
  resetErrorBoundary: () => void;
}

/**
 * Default error fallback UI
 */
export function DefaultErrorFallback({ error, resetErrorBoundary }: ErrorFallbackProps) {
  const errorType = getErrorType(error);
  const message = getUserFriendlyMessage(error);

  return (
    <div style={{
      padding: '2rem',
      textAlign: 'center',
      maxWidth: '600px',
      margin: '2rem auto'
    }}>
      <h2 style={{ color: '#d32f2f', marginBottom: '1rem' }}>
        Oops! Something went wrong
      </h2>
      <p style={{ marginBottom: '1.5rem', color: '#666' }}>
        {message}
      </p>
      <button
        onClick={resetErrorBoundary}
        style={{
          padding: '0.75rem 1.5rem',
          backgroundColor: '#1976d2',
          color: 'white',
          border: 'none',
          borderRadius: '4px',
          cursor: 'pointer',
          fontSize: '1rem'
        }}
      >
        Try Again
      </button>
      {process.env.NODE_ENV === 'development' && (
        <details style={{ marginTop: '2rem', textAlign: 'left' }}>
          <summary style={{ cursor: 'pointer', color: '#666' }}>
            Error Details (Development Only)
          </summary>
          <pre style={{
            marginTop: '1rem',
            padding: '1rem',
            backgroundColor: '#f5f5f5',
            borderRadius: '4px',
            overflow: 'auto',
            fontSize: '0.875rem'
          }}>
            {error.stack}
          </pre>
        </details>
      )}
    </div>
  );
}
