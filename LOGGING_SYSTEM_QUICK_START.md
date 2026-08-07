# Logging System Quick Start Guide

## 🚀 Quick Setup (5 minutes)

### 1. Run Database Migration

```bash
psql -d your_database -f sql/centralized_logging_migration.sql
```

### 2. Add Environment Variables

```env
# .env.local
ALERT_EMAIL_RECIPIENTS=admin@example.com
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/YOUR/WEBHOOK/URL
NEXT_PUBLIC_APP_URL=https://your-app.com
```

### 3. Start Using

```typescript
import { logError } from '@/lib/services/centralized-logger';

try {
  // Your code
} catch (error) {
  await logError(error);
}
```

## 📊 View Dashboard

Navigate to: `/monitoring/errors`

## 🔔 Test Alerts

```typescript
import { sendCriticalAlert } from '@/lib/services/error-alerting';

await sendCriticalAlert({
  severity: 'CRITICAL',
  message: 'Test alert',
  timestamp: new Date(),
});
```

## 🏥 Check Health

Navigate to: `/api/health`

## 📈 Generate Report

```typescript
import { weeklyErrorReporter } from '@/lib/services/weekly-error-reporter';

const report = await weeklyErrorReporter.generateReport();
```

## 🎯 Common Use Cases

### Log API Errors

```typescript
export async function POST(request: NextRequest) {
  try {
    // Your logic
  } catch (error) {
    await logError(error, {
      additionalContext: { endpoint: '/api/invoices' },
    });
    throw error;
  }
}
```

### Protect External Calls

```typescript
import { gstPortalBreaker } from '@/lib/utils/circuit-breaker';

const result = await gstPortalBreaker.execute(() =>
  fetch('https://gst.gov.in/api/validate')
);
```

### User Issue Reporting

```typescript
import IssueReporter from '@/components/common/IssueReporter';

<IssueReporter
  open={open}
  onClose={() => setOpen(false)}
  errorContext={{ message: error.message }}
/>
```

## 📚 Full Documentation

See `lib/services/LOGGING_SYSTEM_README.md` for complete documentation.

## ✅ Verification Checklist

- [ ] Database migration applied
- [ ] Environment variables configured
- [ ] Error dashboard accessible
- [ ] Test alert sent successfully
- [ ] Health check endpoint responding
- [ ] Logs appearing in database
- [ ] Circuit breakers configured
- [ ] Weekly reports scheduled

## 🆘 Troubleshooting

**Logs not appearing?**
- Check database connection
- Verify RLS policies
- Call `logger.flush()` manually

**Alerts not sending?**
- Verify environment variables
- Check alert configuration
- Test individual channels

**Circuit breaker always open?**
- Check external service availability
- Review failure threshold
- Manually reset: `breaker.reset()`

## 📞 Support

For issues, check:
1. Error dashboard: `/monitoring/errors`
2. Health status: `/api/health`
3. System logs in database

---

**Status**: ✅ Task 12 Complete - Comprehensive Logging System Implemented
