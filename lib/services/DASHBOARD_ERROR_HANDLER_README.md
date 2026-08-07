# Dashboard Error Handler

Centralized error handling and retry logic for dashboard operations with exponential backoff strategy.

## Overview

The `DashboardErrorHandler` class provides:
- **Context-specific error messages** for better user experience
- **Exponential backoff retry logic** for transient failures
- **Error type detection** (network, auth, permission, timeout)
- **User-friendly error notifications** via toast messages
- **Automatic redirect** for authentication errors

## Features

### 1. Error Type Detection

The handler automatically detects and handles different error types:

- **Network Errors**: Connection issues, fetch failures
- **Authentication Errors**: Expired sessions, invalid tokens
- **Permission Errors**: Access denied, forbidden resources
- **Timeout Errors**: Request timeouts

### 2. Retry with Exponential Backoff

Implements a retry strategy with exponential backoff:
- Default: 3 retry attempts
- Delay formula: `2^attempt × baseDelay` (default 1000ms)
- Delays: 1s, 2s, 4s for attempts 1, 2, 3

### 3. Context-Specific Messages

Provides tailored error messages based on operation context:
- `dashboard_stats`: Dashboard statistics loading
- `recent_orders`: Recent orders loading
- `quick_add_products`: Product catalog loading
- `essential_data`: Combined dashboard data
- `pagination`: Loading more products
- `prefetch`: Background data prefetching

## Usage

### Basic Error Handling

```typescript
import { DashboardErrorHandler } from '@/lib/services/dashboard-error-handler';

try {
  const data = await fetchData();
} catch (error) {
  await DashboardErrorHandler.handleFetchError(
    error as Error,
    'dashboard_stats'
  );
}
```

### Retry with Backoff

```typescript
import { DashboardErrorHandler } from '@/lib/services/dashboard-error-handler';

try {
  const data = await DashboardErrorHandler.retryWithBackoff(
    () => fetchData(),
    {
      maxRetries: 3,
      baseDelay: 1000,
      onRetry: (attempt, error) => {
        console.log(`Retry attempt ${attempt}`, error);
      }
    }
  );
} catch (error) {
  // All retries failed
  console.error('Failed after retries:', error);
}
```

### Retry with User Feedback

```typescript
import { DashboardErrorHandler } from '@/lib/services/dashboard-error-handler';

try {
  const data = await DashboardErrorHandler.retryWithFeedback(
    () => fetchData(),
    'essential_data',
    {
      maxRetries: 3,
      baseDelay: 1000
    }
  );
} catch (error) {
  // Error already handled with user feedback
}
```

## Integration with Hooks

### useDashboardData Hook

```typescript
const fetchData = useCallback(async () => {
  try {
    setLoading(true);
    setError(null);

    // Fetch with retry logic
    const data = await DashboardErrorHandler.retryWithBackoff(
      () => dashboardService.fetchEssentialData(user.id),
      {
        maxRetries: 3,
        baseDelay: 1000
      }
    );
    
    setStats(data.stats);
    setRecentOrders(data.recentOrders);
  } catch (err) {
    setError(err as Error);
    await DashboardErrorHandler.handleFetchError(err as Error, 'essential_data');
  } finally {
    setLoading(false);
  }
}, [user, dashboardService]);
```

### useQuickAddProducts Hook

```typescript
const loadProducts = useCallback(async (pageNum: number) => {
  try {
    setLoading(true);
    setError(null);

    const context = pageNum > 0 ? 'pagination' : 'quick_add_products';
    
    const result = await DashboardErrorHandler.retryWithBackoff(
      () => dashboardService.fetchQuickAddProducts({ page: pageNum }),
      { maxRetries: 3 }
    );
    
    setProducts(result.products);
  } catch (err) {
    setError(err as Error);
    const context = pageNum > 0 ? 'pagination' : 'quick_add_products';
    await DashboardErrorHandler.handleFetchError(err as Error, context);
  } finally {
    setLoading(false);
  }
}, [dashboardService]);
```

## API Reference

### Methods

#### `handleFetchError(error: Error, context: ErrorContext): Promise<void>`

Handles errors with context-specific messages and appropriate actions.

**Parameters:**
- `error`: The error that occurred
- `context`: The operation context (see ErrorContext type)

**Behavior:**
- Detects error type (network, auth, permission, timeout)
- Shows appropriate toast notification
- Redirects to login for auth errors
- Logs error to console

#### `retryWithBackoff<T>(fn: () => Promise<T>, options?: RetryOptions): Promise<T>`

Retries a function with exponential backoff.

**Parameters:**
- `fn`: Async function to retry
- `options`: Retry configuration
  - `maxRetries`: Maximum retry attempts (default: 3)
  - `baseDelay`: Base delay in ms (default: 1000)
  - `onRetry`: Callback for retry attempts

**Returns:** Promise resolving to function result

**Throws:** Last error if all retries fail

#### `retryWithFeedback<T>(fn: () => Promise<T>, context: ErrorContext, options?: RetryOptions): Promise<T>`

Retries with user feedback via toast notifications.

**Parameters:**
- `fn`: Async function to retry
- `context`: Operation context for error messages
- `options`: Retry configuration

**Returns:** Promise resolving to function result

#### `formatErrorMessage(error: Error, context: ErrorContext): string`

Creates user-friendly error message.

**Parameters:**
- `error`: The error to format
- `context`: Operation context

**Returns:** Formatted error message string

#### `isRetryableError(error: Error): boolean`

Checks if an error should be retried.

**Parameters:**
- `error`: The error to check

**Returns:** `true` if error is retryable (network/timeout), `false` for auth/permission errors

## Error Types

### ErrorContext

```typescript
type ErrorContext = 
  | 'dashboard_stats'
  | 'recent_orders'
  | 'quick_add_products'
  | 'essential_data'
  | 'pagination'
  | 'prefetch';
```

### RetryOptions

```typescript
interface RetryOptions {
  maxRetries?: number;      // Default: 3
  baseDelay?: number;       // Default: 1000ms
  onRetry?: (attempt: number, error: Error) => void;
}
```

## Error Detection Logic

### Network Errors
- Message contains: 'network', 'fetch', 'connection', 'offline'
- Error name: 'NetworkError'
- TypeError with 'failed to fetch'

### Authentication Errors
- Message contains: 'auth', 'unauthorized', '401', 'session expired', 'invalid token'

### Permission Errors
- Message contains: 'permission', 'forbidden', '403', 'access denied'

### Timeout Errors
- Message contains: 'timeout', 'timed out', '408'
- Error name: 'TimeoutError'

## Best Practices

1. **Use retry for transient failures**: Network and timeout errors
2. **Don't retry auth errors**: Redirect to login instead
3. **Provide context**: Always specify the operation context
4. **Handle errors gracefully**: Show user-friendly messages
5. **Log for debugging**: Console logs help troubleshoot issues
6. **Use appropriate retry counts**: 
   - Critical operations: 3 retries
   - Background operations: 1-2 retries
   - Prefetch operations: 1-2 retries

## Examples

### Dashboard Stats with Retry

```typescript
try {
  const stats = await DashboardErrorHandler.retryWithBackoff(
    () => DashboardQueries.getBusinessStats(supabase, userId),
    { maxRetries: 3, baseDelay: 1000 }
  );
} catch (error) {
  await DashboardErrorHandler.handleFetchError(error, 'dashboard_stats');
}
```

### Pagination with Feedback

```typescript
const loadMore = async () => {
  try {
    const result = await DashboardErrorHandler.retryWithFeedback(
      () => fetchNextPage(),
      'pagination',
      { maxRetries: 2 }
    );
    setProducts(prev => [...prev, ...result.products]);
  } catch (error) {
    // Error already handled with user feedback
  }
};
```

### Prefetch (Silent Failure)

```typescript
try {
  await DashboardErrorHandler.retryWithBackoff(
    () => prefetchData(),
    { maxRetries: 1, baseDelay: 500 }
  );
} catch (error) {
  // Silently fail - prefetch is non-critical
  console.warn('Prefetch failed:', error);
}
```

## Testing

The error handler can be tested by simulating different error conditions:

```typescript
// Simulate network error
const networkError = new Error('Failed to fetch');
await DashboardErrorHandler.handleFetchError(networkError, 'dashboard_stats');

// Simulate auth error
const authError = new Error('Unauthorized: Invalid token');
await DashboardErrorHandler.handleFetchError(authError, 'essential_data');

// Test retry logic
let attempts = 0;
const result = await DashboardErrorHandler.retryWithBackoff(
  async () => {
    attempts++;
    if (attempts < 3) throw new Error('Temporary failure');
    return 'success';
  },
  { maxRetries: 3 }
);
```

## Requirements Satisfied

- **5.3**: User-friendly error messages with retry option
- **5.4**: Network connectivity detection and offline handling
- **5.5**: Automatic error message dismissal on success

## Related Files

- `lib/services/dashboard-data.ts` - Dashboard data service
- `hooks/useDashboardData.ts` - Dashboard data hook
- `hooks/useQuickAddProducts.ts` - Quick Add products hook
- `lib/services/dashboard-queries.ts` - Database queries
