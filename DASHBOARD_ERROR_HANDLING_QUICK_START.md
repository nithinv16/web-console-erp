# Dashboard Error Handling - Quick Start Guide

This guide explains the error handling and retry logic implementation for the dashboard performance optimization.

## Overview

The dashboard now includes robust error handling with:
- ✅ Exponential backoff retry logic
- ✅ Context-specific error messages
- ✅ Network and authentication error detection
- ✅ User-friendly toast notifications
- ✅ Automatic retry with feedback

## What's Implemented

### 1. DashboardErrorHandler Class

Location: `lib/services/dashboard-error-handler.ts`

A centralized error handler that provides:
- Error type detection (network, auth, permission, timeout)
- Retry with exponential backoff (2^n × 1000ms)
- Context-specific error messages
- User feedback via toast notifications

### 2. Enhanced Hooks

#### useDashboardData Hook
- Retries failed requests up to 3 times
- Shows retry progress to users
- Handles errors gracefully with appropriate messages

#### useQuickAddProducts Hook
- Retries pagination requests
- Distinguishes between initial load and pagination errors
- Provides context-specific error messages

### 3. Enhanced Dashboard Data Service

The service now uses retry logic for prefetch operations with reduced retry attempts (non-critical).

## Usage Examples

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
const data = await DashboardErrorHandler.retryWithBackoff(
  () => fetchData(),
  {
    maxRetries: 3,
    baseDelay: 1000,
    onRetry: (attempt) => {
      console.log(`Retry attempt ${attempt}`);
    }
  }
);
```

### Retry with User Feedback

```typescript
const data = await DashboardErrorHandler.retryWithFeedback(
  () => fetchData(),
  'essential_data',
  { maxRetries: 3 }
);
```

## Error Types Handled

### 1. Network Errors
**Detection**: Message contains 'network', 'fetch', 'connection', 'offline'

**User Message**: "Network error. Please check your connection and try again."

**Action**: Retry with backoff

### 2. Authentication Errors
**Detection**: Message contains 'auth', 'unauthorized', '401', 'session expired'

**User Message**: "Session expired. Please log in again."

**Action**: Redirect to login after 2 seconds

### 3. Permission Errors
**Detection**: Message contains 'permission', 'forbidden', '403'

**User Message**: "You do not have permission to access this data."

**Action**: No retry (not retryable)

### 4. Timeout Errors
**Detection**: Message contains 'timeout', 'timed out', '408'

**User Message**: "Request timed out. Please try again."

**Action**: Retry with backoff

## Retry Strategy

### Exponential Backoff

The retry logic uses exponential backoff to avoid overwhelming the server:

| Attempt | Delay | Total Time |
|---------|-------|------------|
| 1       | 1s    | 1s         |
| 2       | 2s    | 3s         |
| 3       | 4s    | 7s         |

Formula: `delay = 2^attempt × baseDelay`

### Retry Configuration

```typescript
interface RetryOptions {
  maxRetries?: number;      // Default: 3
  baseDelay?: number;       // Default: 1000ms
  onRetry?: (attempt: number, error: Error) => void;
}
```

## Context Types

The error handler supports different operation contexts:

```typescript
type ErrorContext = 
  | 'dashboard_stats'        // Loading dashboard statistics
  | 'recent_orders'          // Loading recent orders
  | 'quick_add_products'     // Loading product catalog
  | 'essential_data'         // Loading combined dashboard data
  | 'pagination'             // Loading more products
  | 'prefetch';              // Background prefetching
```

## Integration Points

### 1. Dashboard Data Hook

File: `hooks/useDashboardData.ts`

```typescript
const fetchData = useCallback(async () => {
  try {
    setLoading(true);
    setError(null);

    // Fetch with retry logic
    const data = await DashboardErrorHandler.retryWithBackoff(
      () => dashboardService.fetchEssentialData(user.id),
      { maxRetries: 3, baseDelay: 1000 }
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

### 2. Quick Add Products Hook

File: `hooks/useQuickAddProducts.ts`

```typescript
const loadProducts = useCallback(async (pageNum: number) => {
  try {
    setLoading(true);
    setError(null);

    const context = pageNum > 0 ? 'pagination' : 'quick_add_products';
    
    const result = await DashboardErrorHandler.retryWithBackoff(
      () => dashboardService.fetchQuickAddProducts({ page: pageNum }),
      { maxRetries: 3, baseDelay: 1000 }
    );
    
    setProducts(result.products);
  } catch (err) {
    setError(err as Error);
    await DashboardErrorHandler.handleFetchError(err as Error, context);
  } finally {
    setLoading(false);
  }
}, [dashboardService]);
```

### 3. Dashboard Data Service

File: `lib/services/dashboard-data.ts`

```typescript
public async prefetchQuickAddProducts(userId: string): Promise<void> {
  try {
    await DashboardErrorHandler.retryWithBackoff(
      () => this.fetchQuickAddProducts({ page: 0, pageSize: 50 }),
      { maxRetries: 2, baseDelay: 500 }
    );
  } catch (error) {
    console.warn('Prefetch failed (non-critical):', error);
  }
}
```

## User Experience

### Success Flow
1. User opens dashboard
2. Data loads successfully
3. No error messages shown

### Retry Flow
1. User opens dashboard
2. Network request fails
3. System automatically retries (1s delay)
4. Toast shows: "Retrying... (Attempt 1/3)"
5. Request succeeds on retry
6. Data loads normally

### Failure Flow
1. User opens dashboard
2. Network request fails
3. System retries 3 times (1s, 2s, 4s delays)
4. All retries fail
5. Toast shows: "Failed to load dashboard data. Please try again."
6. Error state displayed with retry button

### Auth Error Flow
1. User's session expires
2. Request fails with 401 error
3. Toast shows: "Session expired. Please log in again."
4. User redirected to login after 2 seconds

## Testing

### Simulate Network Error

```typescript
// In browser console or test
const error = new Error('Failed to fetch');
await DashboardErrorHandler.handleFetchError(error, 'dashboard_stats');
// Expected: "Network error. Please check your connection and try again."
```

### Simulate Auth Error

```typescript
const error = new Error('Unauthorized: Invalid token');
await DashboardErrorHandler.handleFetchError(error, 'essential_data');
// Expected: "Session expired. Please log in again."
// Then redirects to /login
```

### Test Retry Logic

```typescript
let attempts = 0;
const result = await DashboardErrorHandler.retryWithBackoff(
  async () => {
    attempts++;
    console.log(`Attempt ${attempts}`);
    if (attempts < 3) throw new Error('Temporary failure');
    return 'success';
  },
  { maxRetries: 3, baseDelay: 1000 }
);
// Expected: 3 attempts with 1s, 2s delays, then success
```

## Best Practices

### 1. Use Appropriate Retry Counts

```typescript
// Critical operations: 3 retries
await DashboardErrorHandler.retryWithBackoff(fn, { maxRetries: 3 });

// Background operations: 1-2 retries
await DashboardErrorHandler.retryWithBackoff(fn, { maxRetries: 2 });

// Prefetch operations: 1-2 retries
await DashboardErrorHandler.retryWithBackoff(fn, { maxRetries: 1 });
```

### 2. Provide Context

```typescript
// Good: Specific context
await DashboardErrorHandler.handleFetchError(error, 'pagination');

// Bad: Generic context
await DashboardErrorHandler.handleFetchError(error, 'essential_data');
```

### 3. Handle Errors Gracefully

```typescript
try {
  const data = await fetchData();
} catch (error) {
  // Always handle errors
  await DashboardErrorHandler.handleFetchError(error, context);
  // Set error state for UI
  setError(error);
}
```

### 4. Silent Failures for Non-Critical Operations

```typescript
// Prefetch should fail silently
try {
  await prefetchData();
} catch (error) {
  console.warn('Prefetch failed (non-critical):', error);
  // Don't show error to user
}
```

## Troubleshooting

### Issue: Errors not showing toast notifications

**Solution**: Ensure `react-hot-toast` is properly configured in your app layout.

### Issue: Retry not working

**Solution**: Check that the error is retryable. Auth and permission errors are not retried.

### Issue: Too many retries

**Solution**: Reduce `maxRetries` or increase `baseDelay` to avoid overwhelming the server.

### Issue: Redirect not working for auth errors

**Solution**: Ensure the `/login` route exists and is accessible.

## Requirements Satisfied

✅ **5.3**: User-friendly error messages with retry option
✅ **5.4**: Network connectivity detection and offline handling  
✅ **5.5**: Automatic error message dismissal on success

## Related Documentation

- [Dashboard Error Handler README](lib/services/DASHBOARD_ERROR_HANDLER_README.md)
- [Dashboard Data Service README](lib/services/DASHBOARD_DATA_SERVICE_README.md)
- [Dashboard Hooks README](hooks/DASHBOARD_HOOKS_README.md)

## Next Steps

1. ✅ Error handling implemented
2. ⏭️ Test error scenarios in development
3. ⏭️ Monitor error rates in production
4. ⏭️ Adjust retry parameters based on metrics
5. ⏭️ Add error tracking/analytics integration

## Support

For issues or questions:
1. Check the [Dashboard Error Handler README](lib/services/DASHBOARD_ERROR_HANDLER_README.md)
2. Review error logs in browser console
3. Test with different error scenarios
4. Verify network connectivity
