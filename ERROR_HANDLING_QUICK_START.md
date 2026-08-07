# Error Handling System - Quick Start Guide

**Status:** ✅ Implemented  
**Requirements:** 11.3, 11.5, 11.7  
**Date:** November 24, 2025

## Overview

A comprehensive error handling system has been implemented to provide user-friendly error messages, automatic retry mechanisms, and graceful error recovery throughout the application.

## Components

### 1. Error Handler Utility (`lib/utils/error-handler.ts`)

Centralized error handling with:
- User-friendly error messages
- Error type classification
- Retry logic with exponential backoff
- Error logging and formatting

### 2. ErrorBoundary Component (`components/common/ErrorBoundary.tsx`)

React error boundary that:
- Catches React component errors
- Displays user-friendly fallback UI
- Provides "Try Again" functionality
- Shows error details in development mode

### 3. useApiCall Hook (`hooks/useApiCall.ts`)

Custom hook for API calls with:
- Built-in error handling
- Loading states
- Automatic retry
- Success/error callbacks

## Usage Examples

### Basic Error Handling

```typescript
import { handleError, apiCall } from '@/lib/utils/error-handler';

// Simple error handling
try {
  const result = await someApiCall();
} catch (error) {
  handleError(error, {
    context: 'Loading user data',
    showToast: true
  });
}

// With API call wrapper
const data = await apiCall(
  () => fetch('/api/users').then(r => r.json()),
  {
    context: 'Fetching users',
    retry: true
  }
);
```

### Using ErrorBoundary

```typescript
import { ErrorBoundary } from '@/components/common/ErrorBoundary';

function App() {
  return (
    <ErrorBoundary>
      <YourComponent />
    </ErrorBoundary>
  );
}

// With custom fallback
<ErrorBoundary
  fallback={<CustomErrorUI />}
  onError={(error, errorInfo) => {
    // Log to error tracking service
    logError(error, errorInfo);
  }}
>
  <YourComponent />
</ErrorBoundary>
```

### Using useApiCall Hook

```typescript
import { useApiCall } from '@/hooks/useApiCall';

function MyComponent() {
  const { data, loading, error, execute } = useApiCall(
    async (userId: string) => {
      const response = await fetch(`/api/users/${userId}`);
      return response.json();
    },
    {
      context: 'Loading user profile',
      retry: true,
      onSuccess: (data) => {
        console.log('User loaded:', data);
      }
    }
  );

  return (
    <div>
      {loading && <p>Loading...</p>}
      {error && <p>Error: {error.message}</p>}
      {data && <UserProfile user={data} />}
      <button onClick={() => execute('user-123')}>
        Load User
      </button>
    </div>
  );
}
```

### Retry with Exponential Backoff

```typescript
import { retryWithBackoff } from '@/lib/utils/error-handler';

const result = await retryWithBackoff(
  () => fetch('/api/data').then(r => r.json()),
  {
    maxRetries: 3,
    retryDelay: 1000,
    exponentialBackoff: true,
    onRetry: (attempt) => {
      console.log(`Retry attempt ${attempt}`);
    }
  }
);
```

### Batch API Calls

```typescript
import { useApiCallBatch } from '@/hooks/useApiCall';

function Dashboard() {
  const { data, loading, errors, execute } = useApiCallBatch([
    () => fetch('/api/stats').then(r => r.json()),
    () => fetch('/api/users').then(r => r.json()),
    () => fetch('/api/orders').then(r => r.json())
  ]);

  useEffect(() => {
    execute();
  }, []);

  return (
    <div>
      {loading && <p>Loading dashboard...</p>}
      {data[0] && <Stats data={data[0]} />}
      {data[1] && <Users data={data[1]} />}
      {data[2] && <Orders data={data[2]} />}
    </div>
  );
}
```

## Error Types

The system categorizes errors into the following types:

| Type | Description | User Message |
|------|-------------|--------------|
| `NETWORK` | Network connectivity issues | "Unable to connect to the server..." |
| `AUTHENTICATION` | Session expired or invalid | "Your session has expired..." |
| `AUTHORIZATION` | Permission denied | "You don't have permission..." |
| `VALIDATION` | Invalid input data | "Please check your input..." |
| `NOT_FOUND` | Resource not found | "The requested resource was not found" |
| `SERVER` | Server-side errors | "Something went wrong on our end..." |
| `DATABASE` | Database errors | "Unable to access data..." |
| `UNKNOWN` | Unclassified errors | "An unexpected error occurred..." |

## Retry Logic

### Automatic Retry

Certain error types are automatically retried:
- Network errors
- Server errors (5xx)
- Database errors

### Non-Retryable Errors

These errors are NOT retried:
- Authentication errors (401)
- Authorization errors (403)
- Validation errors (400)

### Retry Configuration

```typescript
{
  maxRetries: 3,              // Maximum number of retry attempts
  retryDelay: 1000,           // Initial delay in milliseconds
  exponentialBackoff: true,   // Use exponential backoff
  onRetry: (attempt) => {}    // Callback on each retry
}
```

## Best Practices

### 1. Always Wrap API Calls

```typescript
// ❌ Bad
const data = await fetch('/api/data').then(r => r.json());

// ✅ Good
const data = await apiCall(
  () => fetch('/api/data').then(r => r.json()),
  { context: 'Fetching data' }
);
```

### 2. Use ErrorBoundary for Components

```typescript
// ❌ Bad
function Page() {
  return <ComponentThatMightError />;
}

// ✅ Good
function Page() {
  return (
    <ErrorBoundary>
      <ComponentThatMightError />
    </ErrorBoundary>
  );
}
```

### 3. Provide Context

```typescript
// ❌ Bad
handleError(error);

// ✅ Good
handleError(error, {
  context: 'Creating new invoice',
  showToast: true
});
```

### 4. Use Retry for Transient Errors

```typescript
// ✅ Good for network/server errors
const data = await apiCall(
  () => fetchData(),
  { retry: true }
);

// ❌ Don't retry validation errors
const data = await apiCall(
  () => submitForm(),
  { retry: false } // Form validation errors shouldn't be retried
);
```

## Migration Guide

### Updating Existing Code

1. **Add ErrorBoundary to pages:**

```typescript
// Before
export default function Page() {
  return <Content />;
}

// After
import { ErrorBoundary } from '@/components/common/ErrorBoundary';

export default function Page() {
  return (
    <ErrorBoundary>
      <Content />
    </ErrorBoundary>
  );
}
```

2. **Update API calls:**

```typescript
// Before
try {
  const response = await fetch('/api/data');
  const data = await response.json();
} catch (error) {
  console.error(error);
  alert('Error loading data');
}

// After
import { apiCall } from '@/lib/utils/error-handler';

const data = await apiCall(
  () => fetch('/api/data').then(r => r.json()),
  {
    context: 'Loading data',
    retry: true
  }
);
```

3. **Replace console.error with handleError:**

```typescript
// Before
console.error('Failed to save:', error);

// After
import { handleError } from '@/lib/utils/error-handler';

handleError(error, {
  context: 'Saving data',
  logError: true
});
```

## Testing

### Unit Tests

```typescript
import { getErrorType, getUserFriendlyMessage } from '@/lib/utils/error-handler';

describe('Error Handler', () => {
  it('should identify network errors', () => {
    const error = new Error('fetch failed');
    expect(getErrorType(error)).toBe(ErrorType.NETWORK);
  });

  it('should provide user-friendly messages', () => {
    const error = { status: 401 };
    const message = getUserFriendlyMessage(error);
    expect(message).toContain('session has expired');
  });
});
```

### Integration Tests

```typescript
import { apiCall } from '@/lib/utils/error-handler';

describe('API Call with Retry', () => {
  it('should retry on network error', async () => {
    let attempts = 0;
    const mockFn = jest.fn(() => {
      attempts++;
      if (attempts < 3) throw new Error('network error');
      return Promise.resolve('success');
    });

    const result = await apiCall(mockFn, { retry: true });
    expect(result).toBe('success');
    expect(attempts).toBe(3);
  });
});
```

## Monitoring

### Error Logging

All errors are logged with:
- Error type
- Error message
- Context
- Stack trace
- Timestamp

### Future Enhancements

- [ ] Integration with error tracking service (Sentry, Rollbar)
- [ ] Error rate monitoring and alerting
- [ ] User feedback collection on errors
- [ ] Automatic error reporting to support team

## Troubleshooting

### Common Issues

**Issue:** Errors not showing toast notifications

**Solution:** Ensure `react-hot-toast` is properly configured in your app:

```typescript
import { Toaster } from 'react-hot-toast';

function App() {
  return (
    <>
      <Toaster position="top-right" />
      <YourApp />
    </>
  );
}
```

**Issue:** ErrorBoundary not catching errors

**Solution:** ErrorBoundary only catches errors in React components. For async errors, use try-catch or the error handling utilities.

**Issue:** Retry not working

**Solution:** Check that the error type is retryable. Authentication and validation errors are not retried by default.

## Support

For questions or issues:
1. Check this documentation
2. Review the source code in `lib/utils/error-handler.ts`
3. Contact the development team

---

**Last Updated:** November 24, 2025  
**Version:** 1.0.0  
**Status:** Production Ready
