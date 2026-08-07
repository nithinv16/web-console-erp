# Production Deployment Scripts

Quick reference guide for production deployment scripts.

## Available Scripts

### 1. Production Setup (`production-setup.sh`)

**Purpose**: Automated production deployment setup and validation

**Usage**:
```bash
chmod +x scripts/production-setup.sh
./scripts/production-setup.sh
```

**What it does**:
- Validates Node.js and npm versions
- Checks environment configuration
- Installs dependencies
- Runs type checking and linting
- Executes tests
- Builds application
- Verifies database migrations
- Runs security checklist
- Deploys to selected platform (Vercel, Docker, PM2, or Manual)

**Requirements**:
- Node.js 18+
- npm
- `.env.production` file configured

**Exit Codes**:
- `0` - Success
- `1` - Error occurred

---

### 2. Health Check (`production-health-check.sh`)

**Purpose**: Monitor production application health

**Usage**:
```bash
chmod +x scripts/production-health-check.sh
./scripts/production-health-check.sh
```

**What it checks**:
- Application health endpoint
- Homepage accessibility
- API endpoints
- Static assets
- Database connectivity
- SSL certificate validity
- Response times
- DNS resolution

**Output**: Detailed health report with pass/fail status

**Exit Codes**:
- `0` - All checks passed or >80% success rate
- `1` - Critical issues detected (<80% success rate)

**Automation**:
```bash
# Run every 5 minutes
watch -n 300 ./scripts/production-health-check.sh

# Or add to cron
*/5 * * * * /path/to/scripts/production-health-check.sh >> /var/log/health-check.log 2>&1
```

---

### 3. Backup (`backup-production.sh`)

**Purpose**: Create comprehensive production backups

**Usage**:
```bash
chmod +x scripts/backup-production.sh
./scripts/backup-production.sh
```

**What it backs up**:
- Environment variables (`.env.production`)
- Configuration files (`next.config.js`, `package.json`, etc.)
- Supabase configuration
- Database schema
- SQL migrations
- Custom scripts

**Output**: Compressed tar.gz file in `backups/` directory

**Retention**: Automatically removes backups older than 30 days

**Automation**:
```bash
# Daily backup at 2 AM
0 2 * * * cd /path/to/dukaon-erp && ./scripts/backup-production.sh >> logs/backup.log 2>&1
```

**Cloud Upload** (optional):
```bash
# AWS S3
aws s3 cp backups/erp_backup_*.tar.gz s3://your-bucket/

# Google Cloud Storage
gsutil cp backups/erp_backup_*.tar.gz gs://your-bucket/
```

---

### 4. Monitoring Setup (`monitoring-setup.sh`)

**Purpose**: Configure production monitoring and alerting

**Usage**:
```bash
chmod +x scripts/monitoring-setup.sh
./scripts/monitoring-setup.sh
```

**What it configures**:
- Sentry error tracking
- Vercel analytics
- Google Analytics
- Performance monitoring
- Uptime monitoring recommendations
- Log management
- Alert notifications
- Slack integration

**Creates**:
- `scripts/monitoring-dashboard.sh` - Real-time monitoring dashboard
- `scripts/send-alert.sh` - Alert notification script

**Requirements**:
- `.env.production` with monitoring credentials
- Sentry account (optional)
- Google Analytics account (optional)
- Slack webhook URL (optional)

---

### 5. Monitoring Dashboard (`monitoring-dashboard.sh`)

**Purpose**: Real-time monitoring dashboard (created by monitoring-setup.sh)

**Usage**:
```bash
# One-time view
./scripts/monitoring-dashboard.sh

# Auto-refresh every 5 seconds
watch -n 5 ./scripts/monitoring-dashboard.sh
```

**Displays**:
- Application status
- Response times
- Docker container stats (if applicable)
- Recent errors (if using PM2)

---

### 6. Send Alert (`send-alert.sh`)

**Purpose**: Send alert notifications (created by monitoring-setup.sh)

**Usage**:
```bash
./scripts/send-alert.sh "Alert message" "severity"
```

**Severity Levels**:
- `critical` - Critical issues requiring immediate attention
- `error` - Errors that need resolution
- `warning` - Warnings that should be reviewed
- `info` - Informational messages

**Examples**:
```bash
# Critical alert
./scripts/send-alert.sh "Database connection failed" "critical"

# Warning alert
./scripts/send-alert.sh "High memory usage detected" "warning"

# Info alert
./scripts/send-alert.sh "Deployment completed successfully" "info"
```

**Notification Channels**:
- Slack (if `SLACK_WEBHOOK_URL` configured)
- Email (if SMTP configured)
- Log file (`logs/alerts.log`)

---

## Script Dependencies

### Required Tools

All scripts require:
- Bash shell (Linux/Mac) or Git Bash (Windows)
- `curl` - For HTTP requests
- `jq` - For JSON parsing (install: `apt-get install jq` or `brew install jq`)

Platform-specific tools:
- **Vercel**: `vercel` CLI (`npm i -g vercel`)
- **Docker**: `docker` and `docker-compose`
- **PM2**: `pm2` CLI (`npm i -g pm2`)
- **Supabase**: `supabase` CLI (`npm i -g supabase`)

### Optional Tools

For enhanced functionality:
- `openssl` - SSL certificate checking
- `nslookup` - DNS resolution
- `docker` - Container stats
- `pm2` - Process monitoring

---

## Common Workflows

### Initial Production Deployment

```bash
# 1. Configure environment
cp .env.production.example .env.production
nano .env.production

# 2. Run setup script
./scripts/production-setup.sh

# 3. Follow prompts to deploy
```

### Daily Operations

```bash
# Morning health check
./scripts/production-health-check.sh

# Create backup
./scripts/backup-production.sh

# Monitor in real-time
watch -n 5 ./scripts/monitoring-dashboard.sh
```

### Incident Response

```bash
# 1. Check application health
./scripts/production-health-check.sh

# 2. Send alert
./scripts/send-alert.sh "Investigating incident" "critical"

# 3. Check logs
# Vercel: vercel logs
# Docker: docker logs dukaon-erp-app
# PM2: pm2 logs dukaon-erp

# 4. Rollback if needed (see PRODUCTION_DEPLOYMENT_GUIDE.md)
```

### Scheduled Maintenance

```bash
# 1. Create backup
./scripts/backup-production.sh

# 2. Notify team
./scripts/send-alert.sh "Starting maintenance window" "info"

# 3. Perform maintenance

# 4. Verify health
./scripts/production-health-check.sh

# 5. Notify completion
./scripts/send-alert.sh "Maintenance completed" "info"
```

---

## Troubleshooting

### Script Won't Execute

```bash
# Make script executable
chmod +x scripts/script-name.sh

# Check for Windows line endings
dos2unix scripts/script-name.sh
```

### Missing Dependencies

```bash
# Install jq
# Ubuntu/Debian
sudo apt-get install jq

# macOS
brew install jq

# Windows (via Chocolatey)
choco install jq
```

### Permission Denied

```bash
# Run with appropriate permissions
sudo ./scripts/script-name.sh

# Or change ownership
sudo chown $USER:$USER scripts/*.sh
```

### Environment Variables Not Loading

```bash
# Verify .env.production exists
ls -la .env.production

# Check for syntax errors
cat .env.production | grep -v '^#' | grep '='

# Manually export variables
export $(cat .env.production | grep -v '^#' | xargs)
```

---

## Best Practices

### Security

1. **Never commit `.env.production`** to version control
2. **Rotate secrets regularly** (API keys, passwords)
3. **Use strong passwords** (minimum 32 characters)
4. **Limit script permissions** (`chmod 700` for sensitive scripts)
5. **Review scripts** before execution

### Automation

1. **Schedule backups** daily at off-peak hours
2. **Monitor health checks** every 5 minutes
3. **Set up alerts** for critical metrics
4. **Log all operations** for audit trail
5. **Test scripts** in staging first

### Maintenance

1. **Review logs** regularly
2. **Update dependencies** monthly
3. **Test backup restoration** quarterly
4. **Audit security** quarterly
5. **Update documentation** as needed

---

## Support

### Documentation
- [Production Deployment Guide](../PRODUCTION_DEPLOYMENT_GUIDE.md)
- [Production Deployment Checklist](../PRODUCTION_DEPLOYMENT_CHECKLIST.md)
- [Deployment Guide](../docs/developer/deployment-guide.md)

### Issues
- Check script output for error messages
- Review logs in `logs/` directory
- Consult troubleshooting section above
- Contact DevOps team

### Contributing

To improve these scripts:
1. Test changes in staging environment
2. Document changes in this README
3. Update related documentation
4. Submit pull request for review

---

**Last Updated**: 2024
**Maintained By**: DevOps Team
