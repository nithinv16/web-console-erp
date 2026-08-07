# Compliance Scripts

## Overview

This directory contains automated scripts for compliance management, including data retention policy application, export processing, and deletion request handling.

## Scripts

### apply-compliance-policies.ts

Automated script for applying compliance policies and processing requests.

**What it does:**
1. Processes pending data export requests
2. Processes approved data deletion requests
3. Applies retention policies for all active companies
4. Optionally generates compliance reports

**Usage:**

```bash
# Run manually
node scripts/apply-compliance-policies.ts

# Or with ts-node
ts-node scripts/apply-compliance-policies.ts
```

**Environment Variables Required:**
- `NEXT_PUBLIC_SUPABASE_URL` - Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Service role key (not anon key!)

**Scheduling:**

Add to crontab for automated execution:

```bash
# Edit crontab
crontab -e

# Run daily at 2 AM
0 2 * * * cd /path/to/your/app && node scripts/apply-compliance-policies.ts >> /var/log/compliance.log 2>&1

# Run hourly for export/deletion processing
0 * * * * cd /path/to/your/app && node scripts/apply-compliance-policies.ts >> /var/log/compliance.log 2>&1
```

**Using PM2:**

```bash
# Install PM2
npm install -g pm2

# Create ecosystem file
cat > ecosystem.config.js << EOF
module.exports = {
  apps: [{
    name: 'compliance-cron',
    script: 'scripts/apply-compliance-policies.ts',
    interpreter: 'node',
    cron_restart: '0 2 * * *',
    autorestart: false
  }]
}
EOF

# Start with PM2
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

**Using Vercel Cron:**

Create `app/api/cron/compliance/route.ts`:

```typescript
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import ComplianceService from '@/lib/services/compliance'

export async function GET(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const service = new ComplianceService(supabase)
  
  // Get all companies
  const { data: companies } = await supabase
    .from('companies')
    .select('id')
    .eq('subscription_status', 'active')
  
  let totalDeleted = 0
  for (const company of companies || []) {
    const result = await service.applyRetentionPolicies(company.id)
    totalDeleted += result.deletedCount
  }

  return NextResponse.json({
    success: true,
    deletedCount: totalDeleted
  })
}
```

Add to `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/compliance",
      "schedule": "0 2 * * *"
    }
  ]
}
```

## Monitoring

### Check Script Logs

```bash
# View recent logs
tail -f /var/log/compliance.log

# View last 100 lines
tail -n 100 /var/log/compliance.log

# Search for errors
grep "Error" /var/log/compliance.log
```

### Monitor with PM2

```bash
# View logs
pm2 logs compliance-cron

# View status
pm2 status

# Restart
pm2 restart compliance-cron
```

### Database Monitoring

Check script execution in database:

```sql
-- Check recent export requests
SELECT * FROM data_export_requests
ORDER BY request_date DESC
LIMIT 10;

-- Check recent deletion requests
SELECT * FROM data_deletion_requests
ORDER BY request_date DESC
LIMIT 10;

-- Check retention policy execution
SELECT 
  drp.data_type,
  drp.retention_period_days,
  COUNT(*) as records_to_delete
FROM data_retention_policies drp
WHERE drp.is_active = TRUE
GROUP BY drp.data_type, drp.retention_period_days;
```

## Troubleshooting

### Script Fails to Run

**Problem:** Script exits with error

**Solutions:**
1. Check environment variables are set
2. Verify Supabase credentials
3. Check database connectivity
4. Review error logs

```bash
# Test environment variables
echo $NEXT_PUBLIC_SUPABASE_URL
echo $SUPABASE_SERVICE_ROLE_KEY

# Test database connection
psql -h your-db-host -U postgres -d postgres -c "SELECT 1"
```

### No Records Deleted

**Problem:** Script runs but deletes 0 records

**Possible causes:**
1. No expired data yet
2. Retention policies not configured
3. Policies are inactive

**Check:**
```sql
-- Verify retention policies exist
SELECT * FROM data_retention_policies WHERE is_active = TRUE;

-- Check for expired data
SELECT COUNT(*) FROM erp_audit_logs
WHERE created_at < NOW() - INTERVAL '7 years';
```

### Export Processing Stuck

**Problem:** Exports remain in "pending" status

**Solutions:**
1. Check script is running
2. Verify export processing logic
3. Check for errors in logs

```sql
-- Check pending exports
SELECT * FROM data_export_requests
WHERE status = 'pending'
ORDER BY request_date;

-- Manually trigger processing
UPDATE data_export_requests
SET status = 'pending'
WHERE id = 'stuck-request-id';
```

### Deletion Not Completing

**Problem:** Approved deletions not processing

**Solutions:**
1. Verify script is running
2. Check deletion logic
3. Review error logs

```sql
-- Check approved deletions
SELECT * FROM data_deletion_requests
WHERE status = 'approved'
ORDER BY approved_date;
```

## Best Practices

1. **Run Regularly**
   - Schedule daily for retention policies
   - Schedule hourly for export/deletion processing

2. **Monitor Logs**
   - Check logs regularly for errors
   - Set up alerts for failures
   - Track deletion counts

3. **Test First**
   - Test script manually before scheduling
   - Verify on staging environment
   - Check with small dataset first

4. **Backup Before Running**
   - Always have recent backups
   - Test restore procedures
   - Document recovery process

5. **Alert on Failures**
   - Set up email alerts
   - Use monitoring tools
   - Track success rates

## Security Considerations

1. **Service Role Key**
   - Never commit to version control
   - Store in environment variables
   - Rotate regularly
   - Limit access

2. **Script Permissions**
   - Run with minimal privileges
   - Use dedicated service account
   - Audit script execution
   - Log all actions

3. **Data Protection**
   - Verify deletion is intentional
   - Maintain audit trail
   - Test recovery procedures
   - Document processes

## Performance Tips

1. **Batch Processing**
   - Process in batches to avoid timeouts
   - Use pagination for large datasets
   - Implement rate limiting

2. **Optimize Queries**
   - Use indexes effectively
   - Limit result sets
   - Use efficient filters

3. **Resource Management**
   - Monitor memory usage
   - Set timeouts appropriately
   - Handle errors gracefully

## Support

For issues with compliance scripts:
- 📖 Check documentation: `lib/services/COMPLIANCE_README.md`
- 🔍 Review logs: `/var/log/compliance.log`
- 💬 Contact DevOps team
- 📧 Email: devops@yourcompany.com

## Related Documentation

- [Compliance Service Documentation](../lib/services/COMPLIANCE_README.md)
- [Compliance Quick Start](../COMPLIANCE_QUICK_START.md)
- [Compliance Installation](../COMPLIANCE_INSTALLATION.md)
