# Comprehensive Logging System

A production-ready logging system with error categorization, alerting, monitoring, and reporting capabilities.

## Overview

This logging system provides:
- **Centralized Logging**: All errors logged with full context (timestamp, user, page, stack trace)
- **Error Categorization**: Automatic severity classification (CRITICAL, HIGH, MEDIUM, LOW)
- **Critical Alerting**: Immediate alerts via email, SMS, and Slack for critical errors
- **Error Dashboard**: Real-time monitoring with error frequency, types, and resolution status
- **Error Grouping**: Similar errors grouped together with occurrence counts
- **API Call Logging**: Request/response logging with performance metrics
- **User Issue Reporting**: Users can report issues with screenshots and attachments
- **Circuit Breakers**: Prevent cascading failures for external services
- **Health Checks**: Automated system health monitoring every 5 minutes
- **Weekly Reports**: Automated weekly error reports with trends and metrics

## Requirements

Implements requirements from `.kiro/specs/production-readiness/requirements.md`:
- **12.1**: Centralized logging with full context
- **12.2**: Error categorization by severity
- **12.3**: Critical error alerting
- **12.4**: Error dashboard
- **12.5**: Error grouping
- **12.6**: API call logging
- **12.7**: User issue reporting
- **12.8**: Circuit breakers
- **12.9**: Automated health checks
- **12.10**: Weekly error reports

## Installation

### 1. Run Database Migration

```bash
# Apply the logging system migration
psql -d your_database -f sql/centralized_logging_migration.sql
```

This creates the following tables:
- `system_logs` - All system logs
- `error_groups` - Grouped errors
- `api_call_logs` - API call logs
- `health_check_logs` - Health check results
- `error_alerts` - Alert tracking
- `weekly_error_reports` - Weekly reports
- `user_issues` - User-reported issues

### 2. Configure Environment Variables

Add to your `.env.local`:

```env
# Alert Configuration
ALERT_EMAIL_RECIPIENTS=admin@example.com,support@example.com
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/YOUR/WEBHOOK/URL
SUPPORT_EMAIL=support@example.com
WEEKLY_REPORT_RECIPIENTS=admin@example.com,manager@example.com

# External Services (for health checks)
GST_PORTAL_URL=https://gst.gov.in
PAYMENT_GATEWAY_URL=https://api.razorpay.com

# App URL
NEXT_PUBLIC_APP_URL=https://your-app.com
```

### 3. Set Up Storage Bucket (for issue attachments)

Create a Supabase storage bucket named `support-attachments`:

```sql
-- In Supabase dashboard or via SQL
INSERT INTO storage.buckets (id, name, public)
VALUES ('support-attachments', 'support-attachments', true);
```

## Usage

### Basic Logging

```typescript
import { logError, logWarning, logInfo, logDebug } from '@/lib/services/centralized-logger';

// Log an error
try {
  // Some operation
} catch (error) {
  await logError(error, {
    userId: user.id,
    pageUrl: window.location.href,
    severity: 'HIGH',
    additionalContext: { orderId: '123' },
  });
}

// Log a warning
await logWarning('API response slow', {
  additionalContext: { responseTime: 3000 },
});

// Log info
await logInfo('User logged in', {
  userId: user.id,
  additionalContext: { loginMethod: 'email' },
});

// Log debug (only in development)
await logDebug('Processing order', { orderId: '123' });
```

### Error Categorization

```typescript
import { categorizeError, ErrorCategorizer } from '@/lib/services/error-categorizer';

// Automatic categorization
const severity = categorizeError(error, {
  statusCode: 500,
  affectedUsers: 150,
});

// Get category details
const details = ErrorCategorizer.getCategoryDetails('CRITICAL');
console.log(details.responseTime); // "Immediate (< 15 minutes)"
console.log(details.escalation); // ["Email", "SMS", "Slack", "Phone call"]
```

### Critical Alerting

```typescript
import { sendCriticalAlert } from '@/lib/services/error-alerting';

// Send critical alert
await sendCriticalAlert({
  severity: 'CRITICAL',
  message: 'Database connection lost',
  errorMessage: error.message,
  stackTrace: error.stack,
  userId: user?.id,
  pageUrl: window.location.href,
  timestamp: new Date(),
});
```

### API Call Logging

```typescript
import { apiLogger } from '@/lib/middleware/api-logger';

// In your API route
export async function POST(request: NextRequest) {
  const middleware = apiLogger.createMiddleware();
  
  return middleware(request, async () => {
    // Your handler logic
    return NextResponse.json({ success: true });
  });
}

// Get API statistics
const stats = await apiLogger.getStatistics({
  endpoint: '/api/invoices',
  startDate: new Date('2024-01-01'),
  minResponseTime: 1000, // Slow requests only
});
```

### User Issue Reporting

```typescript
import IssueReporter from '@/components/common/IssueReporter';

// In your component
const [reporterOpen, setReporterOpen] = useState(false);

<IssueReporter
  open={reporterOpen}
  onClose={() => setReporterOpen(false)}
  errorContext={{
    message: error.message,
    stackTrace: error.stack,
    pageUrl: window.location.href,
  }}
/>
```

### Circuit Breakers

```typescript
import { 
  withCircuitBreaker,
  gstPortalBreaker,
  paymentGatewayBreaker 
} from '@/lib/utils/circuit-breaker';

// Use pre-configured breaker
try {
  const result = await gstPortalBreaker.execute(async () => {
    return await fetch('https://gst.gov.in/api/validate');
  });
} catch (error) {
  if (error.message.includes('Circuit breaker is OPEN')) {
    // Handle circuit open
    console.log('GST Portal temporarily unavailable');
  }
}

// Use with custom config
const result = await withCircuitBreaker(
  'MY_SERVICE',
  async () => {
    return await myServiceCall();
  },
  {
    failureThreshold: 3,
    successThreshold: 2,
    timeout: 60000,
    monitoringPeriod: 120000,
  }
);
```

### Health Checks

```typescript
import { healthChecker } from '@/lib/services/health-checker';

// Start automated health checks (runs every 5 minutes)
healthChecker.start();

// Run manual health check
const results = await healthChecker.runAllChecks();

// Get latest status
const status = await healthChecker.getLatestStatus();

// Stop health checks
healthChecker.stop();
```

### Weekly Reports

```typescript
import { weeklyErrorReporter } from '@/lib/services/weekly-error-reporter';

// Generate report for specific week
const report = await weeklyErrorReporter.generateReport(
  new Date('2024-01-01'),
  new Date('2024-01-07')
);

// Get latest report
const latest = await weeklyErrorReporter.getLatestReport();

// Send report via email
await weeklyErrorReporter.sendReportEmail(report, [
  'admin@example.com',
  'manager@example.com',
]);

// Schedule automatic weekly reports (runs every Monday at 9 AM)
weeklyErrorReporter.scheduleWeeklyReports();
```

## Error Dashboard

Access the error dashboard at `/monitoring/errors`

Features:
- Real-time error statistics
- Filter by severity and status
- View error groups with occurrence counts
- Update resolution status
- View affected users
- Track error trends

## API Endpoints

### Error Monitoring

```
GET  /api/monitoring/errors?severity=CRITICAL&status=OPEN
GET  /api/monitoring/errors/stats
POST /api/monitoring/errors/update-status
```

### Alerts

```
POST /api/alerts/critical
POST /api/alerts/email
POST /api/alerts/sms
```

### Health Checks

```
GET /api/health
```

### User Issues

```
GET  /api/support/issues
POST /api/support/issues
```

### Weekly Reports

```
GET  /api/monitoring/reports/weekly?latest=true
POST /api/monitoring/reports/weekly
```

## Error Severity Levels

### CRITICAL (🔴)
- **Description**: System down - immediate action required
- **Examples**: Database failure, authentication down, payment gateway unavailable
- **Response Time**: Immediate (< 15 minutes)
- **Escalation**: Email, SMS, Slack, Phone call

### HIGH (🟠)
- **Description**: Feature broken - affects user functionality
- **Examples**: API errors, invoice generation failing, payment processing errors
- **Response Time**: Urgent (< 1 hour)
- **Escalation**: Email, Slack

### MEDIUM (🟡)
- **Description**: Degraded performance - user experience affected
- **Examples**: Slow API responses, timeout errors, cache misses
- **Response Time**: Normal (< 4 hours)
- **Escalation**: Email

### LOW (🔵)
- **Description**: Cosmetic issues - minimal user impact
- **Examples**: UI styling issues, minor validation errors, deprecation warnings
- **Response Time**: Low priority (< 24 hours)
- **Escalation**: Dashboard notification

## Circuit Breaker States

### CLOSED (Normal Operation)
- All requests pass through
- Failures are counted
- Opens if failure threshold exceeded

### OPEN (Service Unavailable)
- All requests fail immediately
- No calls to external service
- Attempts to close after timeout

### HALF_OPEN (Testing Recovery)
- Limited requests allowed
- Closes if success threshold met
- Reopens if any failure occurs

## Health Check Types

1. **DATABASE**: Database connectivity and response time
2. **API**: API endpoint availability
3. **DISK_SPACE**: Available disk space (server-side)
4. **MEMORY**: Memory usage
5. **EXTERNAL_SERVICE**: External service availability (GST Portal, Payment Gateway)

## Best Practices

### 1. Log Appropriately

```typescript
// ✅ Good - Structured logging with context
await logError(error, {
  userId: user.id,
  additionalContext: {
    orderId: order.id,
    amount: order.total,
  },
});

// ❌ Bad - No context
console.error(error);
```

### 2. Use Circuit Breakers for External Services

```typescript
// ✅ Good - Protected with circuit breaker
const result = await gstPortalBreaker.execute(() => 
  fetch('https://gst.gov.in/api/validate')
);

// ❌ Bad - No protection
const result = await fetch('https://gst.gov.in/api/validate');
```

### 3. Sanitize Sensitive Data

The API logger automatically sanitizes sensitive fields like:
- password
- token
- secret
- apiKey
- credit_card
- cvv

### 4. Monitor Health Checks

Set up alerts for unhealthy checks:
- Database connectivity issues
- API availability problems
- Memory/disk space warnings

### 5. Review Weekly Reports

- Identify recurring errors
- Track resolution progress
- Monitor error trends
- Prioritize fixes based on impact

## Troubleshooting

### Logs Not Appearing

1. Check database connection
2. Verify RLS policies allow inserts
3. Check buffer is flushing (call `logger.flush()`)

### Alerts Not Sending

1. Verify environment variables are set
2. Check alert configuration in database
3. Test alert channels individually
4. Check throttling limits

### Circuit Breaker Always Open

1. Check failure threshold configuration
2. Verify external service is actually available
3. Review error logs for root cause
4. Manually reset if needed: `breaker.reset()`

### Health Checks Failing

1. Check database connectivity
2. Verify API endpoints are accessible
3. Review external service URLs
4. Check network/firewall settings

## Performance Considerations

- **Log Buffering**: Logs are buffered and flushed in batches (default: 10 logs or 5 seconds)
- **Async Operations**: All logging is asynchronous to avoid blocking
- **Database Indexes**: Optimized indexes for fast queries
- **Data Retention**: Old logs are automatically cleaned (90 days for non-critical)
- **Throttling**: Alert throttling prevents spam (max 10/hour, 50/day per error)

## Security

- **RLS Policies**: Row-level security on all tables
- **Data Sanitization**: Sensitive data automatically redacted
- **Access Control**: Admin-only access to logs and reports
- **Audit Trail**: Complete audit trail of all changes
- **Encryption**: Data encrypted at rest and in transit

## Monitoring

Monitor these key metrics:
- Error rate by severity
- Resolution time
- API response times
- Circuit breaker states
- Health check status
- Alert delivery success

## Support

For issues or questions:
1. Check the error dashboard
2. Review health check status
3. Check circuit breaker states
4. Review weekly reports
5. Contact support team

## License

Internal use only - Production Readiness System
