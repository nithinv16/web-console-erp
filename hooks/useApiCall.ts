/**
 * useApiCall Hook
 * 
 * Provides a convenient way to make API calls with built-in error handling,
 * loading states, and retry logic
 * 
 * Requirements: 11.3, 11.5
 */

import { useState, useCallback } from 'react';
import { apiCall, RetryOptions, ErrorHandlerOptions } from '../lib/utils/error-handler';

interface UseApiCallOptions {
  context?: string;
  retry?: boolean;
  retryOptions?: RetryOptions;
  errorOptions?: ErrorHandlerOptions;
  onSuccess?: (data: any) => void;
  onError?: (error: any) => void;
}

interface UseApiCallResult<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
  execute: (...args: any[]) => Promise<T | null>;
  reset: () => void;
}

/**
 * Hook for making API calls with error handling
 */
export function useApiCall<T = any>(
  apiFn: (...args: any[]) => Promise<T>,
  options: UseApiCallOptions = {}
): UseApiCallResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const execute = useCallback(
    async (...args: any[]): Promise<T | null> => {
      try {
        setLoading(true);
        setError(null);

        const result = await apiCall(
          () => apiFn(...args),
          {
            context: options.context,
            retry: options.retry,
            retryOptions: options.retryOptions,
            errorOptions: options.errorOptions
          }
        );

        setData(result);
        
        if (options.onSuccess) {
          options.onSuccess(result);
        }

        return result;
      } catch (err) {
        const error = err as Error;
        setError(error);
        
        if (options.onError) {
          options.onError(error);
        }

        return null;
      } finally {
        setLoading(false);
      }
    },
    [apiFn, options]
  );

  const reset = useCallback(() => {
    setData(null);
    setError(null);
    setLoading(false);
  }, []);

  return {
    data,
    loading,
    error,
    execute,
    reset
  };
}

/**
 * Hook for making API calls that execute immediately
 */
export function useApiCallImmediate<T = any>(
  apiFn: () => Promise<T>,
  options: UseApiCallOptions = {},
  dependencies: any[] = []
): UseApiCallResult<T> {
  const result = useApiCall(apiFn, options);

  // Execute on mount and when dependencies change
  React.useEffect(() => {
    result.execute();
  }, dependencies);

  return result;
}

/**
 * Hook for making multiple API calls in parallel
 */
export function useApiCallBatch<T = any>(
  apiFns: Array<() => Promise<T>>,
  options: UseApiCallOptions = {}
): {
  data: (T | null)[];
  loading: boolean;
  errors: (Error | null)[];
  execute: () => Promise<(T | null)[]>;
  reset: () => void;
} {
  const [data, setData] = useState<(T | null)[]>([]);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<(Error | null)[]>([]);

  const execute = useCallback(async (): Promise<(T | null)[]> => {
    try {
      setLoading(true);
      setErrors([]);

      const results = await Promise.allSettled(
        apiFns.map(fn =>
          apiCall(fn, {
            context: options.context,
            retry: options.retry,
            retryOptions: options.retryOptions,
            errorOptions: {
              ...options.errorOptions,
              showToast: false // Don't show toast for batch calls
            }
          })
        )
      );

      const dataResults: (T | null)[] = [];
      const errorResults: (Error | null)[] = [];

      results.forEach(result => {
        if (result.status === 'fulfilled') {
          dataResults.push(result.value);
          errorResults.push(null);
        } else {
          dataResults.push(null);
          errorResults.push(result.reason);
        }
      });

      setData(dataResults);
      setErrors(errorResults);

      // Show summary toast if there were errors
      const errorCount = errorResults.filter(e => e !== null).length;
      if (errorCount > 0 && options.errorOptions?.showToast !== false) {
        toast.error(`${errorCount} of ${apiFns.length} requests failed`);
      }

      return dataResults;
    } catch (err) {
      const error = err as Error;
      setErrors([error]);
      return [];
    } finally {
      setLoading(false);
    }
  }, [apiFns, options]);

  const reset = useCallback(() => {
    setData([]);
    setErrors([]);
    setLoading(false);
  }, []);

  return {
    data,
    loading,
    errors,
    execute,
    reset
  };
}

// Re-export for convenience
import React from 'react';
import { toast } from 'react-hot-toast';
