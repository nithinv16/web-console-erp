# Production Deployment Guide

Complete guide for deploying DukaaOn ERP System to production environment.

## Table of Contents

1. [Pre-Deployment Checklist](#pre-deployment-checklist)
2. [Environment Setup](#environment-setup)
3. [Database Setup](#database-setup)
4. [Application Deployment](#application-deployment)
5. [CDN and Caching Configuration](#cdn-and-caching-configuration)
6. [Monitoring and Alerting](#monitoring-and-alerting)
7. [Backup Automation](#backup-automation)
8. [Post-Deployment Verification](#post-deployment-verification)
9. [Rollback Procedures](#rollback-procedures)
10. [Troubleshooting](#troubleshooting)

## Pre-Deployment Checklist

### Code Quality
- [ ] All tests passing (`npm test -- --run`)
- [ ] No linting errors (`npm run lint`)
- [ ] Type checking passed (`npm run type-check`)
- [ ] Code reviewed and approved
- [ ] Security vulnerabilities addressed (`npm audit`)
- [ ] Dependencies updated to stable versions

### Configuration
- [ ] `.env.production` configured with all required variables
- [ ] Environment variables validated
- [ ] API keys and secrets rotated
- [ ] Database connection strings verified
- [ ] CDN URLs configured
- [ ] Email SMTP settings configured
- [ ] Payment gateway credentials configured

### Database
- [ ] All migrations applied and tested
- [ ] Database backup created
- [ ] Row Level Security (RLS) policies enabled
- [ ] Indexes created for performance
- [ ] Database connection pool configured
- [ ] Storage buckets created and configured

### Security
- [ ] HTTPS/SSL certificate configured
- [ ] Security headers enabled
- [ ] CORS policies configured
- [ ] Rate limiting enabled
- [ ] CSRF protection enabled
- [ ] Session security configured
- [ ] Audit logging enabled
- [ ] Data encryption enabled

### Infrastructure
- [ ] Domain name configured
- [ ] DNS records updated
- [ ] CDN configured
- [ ] Load balancer configured (if applicable)
- [ ] Firewall rules configured
- [ ] Backup storage configured

### Monitoring
- [ ] Error tracking configured (Sentry)
- [ ] Performance monitoring enabled
- [ ] Uptime monitoring configured
- [ ] Log aggregation configured
- [ ] Alert notifications configured
- [ ] Health check endpoints tested

## Environment Setup

### 1. Create Production Environment File

```bash
# Copy example file
cp .env.production.example .env.production

# Edit with production values
nano .env.production
```

### 2. Required Environment Variables

Minimum required variables:

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Application
NEXT_PUBLIC_APP_URL=https://erp.yourdomain.com
NEXT_PUBLIC_API_URL=https://erp.yourdomain.com/api

# Security
NEXTAUTH_SECRET=your-secret-minimum-32-characters
JWT_SECRET=your-jwt-secret-minimum-32-characters
```

### 3. Validate Configuration

```bash
# Run validation script
./scripts/production-setup.sh
```

## Database Setup

### 1. Create Supabase Production Project

1. Go to [Supabase Dashboard](https://app.supabase.com)
2. Click "New Project"
3. Configure:
   - Name: `dukaon-erp-production`
   - Database Password: (strong password)
   - Region: (closest to your users)
   - Plan: Pro or higher for production

### 2. Apply Database Migrations

```bash
# Option 1: Using Supabase CLI
supabase link --project-ref your-project-ref
supabase db push

# Option 2: Manual via SQL Editor
# Run migrations in order from sql/ directory:
# 1. 01_rbac_and_foundation_migration.sql
# 2. company_management_migration.sql
# 3. batch_serial_tracking_migration.sql
# ... (see sql/README_MIGRATION.md for complete order)
```

### 3. Seed Initial Data

```bash
# Run seed script
npm run db:seed

# Or manually create:
# - Default roles (Admin, Manager, User)
# - System settings
# - Default chart of accounts
# - Number sequences
```

### 4. Configure Storage Buckets

Create the following storage buckets in Supabase:

```
product-images (public)
documents (private)
avatars (public)
company-logos (public)
backups (private)
```

Set appropriate RLS policies for each bucket.

### 5. Verify Database Setup

```sql
-- Check RLS is enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public';

-- Check indexes
SELECT tablename, indexname 
FROM pg_indexes 
WHERE schemaname = 'public';

-- Check storage buckets
SELECT * FROM storage.buckets;
```

## Application Deployment

### Option 1: Deploy to Vercel (Recommended)

#### Step 1: Install Vercel CLI

```bash
npm install -g vercel
```

#### Step 2: Login to Vercel

```bash
vercel login
```

#### Step 3: Configure Project

```bash
# Link project
vercel link

# Set environment variables
vercel env add NEXT_PUBLIC_SUPABASE_URL production
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production
vercel env add SUPABASE_SERVICE_ROLE_KEY production
# ... add all required variables
```

#### Step 4: Deploy

```bash
# Deploy to production
vercel --prod

# Or use GitHub Actions (automatic on push to main)
```

#### Step 5: Configure Custom Domain

```bash
# Add domain
vercel domains add erp.yourdomain.com

# Update DNS records as instructed
```

### Option 2: Deploy with Docker

#### Step 1: Build Docker Image

```bash
# Build production image
docker build -f Dockerfile.production -t dukaon-erp:latest .
```

#### Step 2: Run Container

```bash
# Using docker run
docker run -d \
  --name dukaon-erp \
  -p 3000:3000 \
  --env-file .env.production \
  --restart unless-stopped \
  dukaon-erp:latest

# Or using docker-compose
docker-compose -f docker-compose.production.yml up -d
```

#### Step 3: Configure Nginx Reverse Proxy

```bash
# Copy nginx configuration
cp nginx/nginx.conf /etc/nginx/sites-available/dukaon-erp

# Enable site
ln -s /etc/nginx/sites-available/dukaon-erp /etc/nginx/sites-enabled/

# Test configuration
nginx -t

# Reload nginx
systemctl reload nginx
```

### Option 3: Deploy with PM2

#### Step 1: Install PM2

```bash
npm install -g pm2
```

#### Step 2: Build Application

```bash
npm run build
```

#### Step 3: Start with PM2

```bash
# Start application
pm2 start npm --name "dukaon-erp" -- start

# Save PM2 configuration
pm2 save

# Setup PM2 startup script
pm2 startup
```

## CDN and Caching Configuration

### 1. Configure CDN

#### Using Vercel (Automatic)

Vercel automatically provides CDN for all deployments.

#### Using Cloudflare

1. Add your domain to Cloudflare
2. Update DNS records
3. Enable CDN features:
   - Auto Minify (JS, CSS, HTML)
   - Brotli compression
   - HTTP/2
   - HTTP/3

### 2. Configure Caching Headers

Already configured in `nginx/nginx.conf`:

```nginx
# Static files - 1 year cache
location /_next/static/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
}

# Public files - 7 days cache
location /public/ {
    add_header Cache-Control "public, max-age=604800";
}
```

### 3. Enable Redis Cache (Optional)

```bash
# Start Redis container
docker-compose -f docker-compose.production.yml up -d redis

# Update .env.production
ENABLE_REDIS_CACHE=true
REDIS_URL=redis://localhost:6379
```

## Monitoring and Alerting

### 1. Configure Error Tracking (Sentry)

```bash
# Install Sentry
npm install @sentry/nextjs

# Initialize
npx @sentry/wizard -i nextjs

# Update .env.production
SENTRY_DSN=your-sentry-dsn
SENTRY_AUTH_TOKEN=your-auth-token
```

### 2. Set Up Performance Monitoring

```bash
# Enable in .env.production
ENABLE_PERFORMANCE_MONITORING=true
PERFORMANCE_SAMPLE_RATE=0.1
```

### 3. Configure Uptime Monitoring

Use a service like UptimeRobot or Pingdom:

- Monitor: `https://erp.yourdomain.com`
- Monitor: `https://erp.yourdomain.com/api/health`
- Check interval: 5 minutes
- Alert on: 2 consecutive failures

### 4. Set Up Log Aggregation

Options:
- **Vercel**: Built-in log viewer
- **Logtail**: https://logtail.com
- **Papertrail**: https://papertrailapp.com
- **Datadog**: https://www.datadoghq.com

### 5. Configure Alerts

Set up alerts for:
- Error rate > 1%
- Response time > 2 seconds
- CPU usage > 80%
- Memory usage > 80%
- Disk usage > 90%
- SSL certificate expiring < 30 days
- Database connection failures

### 6. Run Monitoring Setup

```bash
# Configure monitoring
chmod +x scripts/monitoring-setup.sh
./scripts/monitoring-setup.sh
```

## Backup Automation

### 1. Configure Automated Backups

```bash
# Update .env.production
ENABLE_AUTO_BACKUP=true
BACKUP_SCHEDULE=0 2 * * *  # Daily at 2 AM
BACKUP_RETENTION_DAYS=30
```

### 2. Set Up Backup Script

```bash
# Make backup script executable
chmod +x scripts/backup-production.sh

# Test backup
./scripts/backup-production.sh
```

### 3. Schedule Automated Backups

#### Using Cron (Linux/Mac)

```bash
# Edit crontab
crontab -e

# Add backup job (daily at 2 AM)
0 2 * * * cd /path/to/dukaon-erp && ./scripts/backup-production.sh >> logs/backup.log 2>&1
```

#### Using Windows Task Scheduler

1. Open Task Scheduler
2. Create Basic Task
3. Set trigger: Daily at 2:00 AM
4. Action: Start a program
5. Program: `bash`
6. Arguments: `/path/to/scripts/backup-production.sh`

### 4. Configure Cloud Backup Storage

#### AWS S3

```bash
# Install AWS CLI
pip install awscli

# Configure credentials
aws configure

# Upload backup
aws s3 cp backups/erp_backup_*.tar.gz s3://your-backup-bucket/
```

#### Google Cloud Storage

```bash
# Install gcloud CLI
# https://cloud.google.com/sdk/docs/install

# Authenticate
gcloud auth login

# Upload backup
gsutil cp backups/erp_backup_*.tar.gz gs://your-backup-bucket/
```

### 5. Test Backup Restoration

```bash
# Extract backup
cd backups
tar -xzf erp_backup_YYYYMMDD_HHMMSS.tar.gz

# Restore database (test environment)
psql -h test-host -U postgres -d test_db -f schema.sql
```

## Post-Deployment Verification

### 1. Run Health Checks

```bash
# Make health check script executable
chmod +x scripts/production-health-check.sh

# Run health checks
./scripts/production-health-check.sh
```

### 2. Manual Verification

#### Test Critical Paths

```bash
# Homepage
curl https://erp.yourdomain.com

# Health endpoint
curl https://erp.yourdomain.com/api/health

# API endpoints (should return 401 without auth)
curl https://erp.yourdomain.com/api/v1/products
```

#### Test User Workflows

1. **Authentication**
   - Login with OTP
   - Session management
   - Logout

2. **Inventory Management**
   - Create product
   - Update stock
   - View inventory

3. **Order Processing**
   - Create sales order
   - Process order
   - Generate invoice

4. **Reporting**
   - View dashboard
   - Generate report
   - Export data

### 3. Performance Testing

```bash
# Test response times
ab -n 100 -c 10 https://erp.yourdomain.com/

# Test API endpoints
ab -n 100 -c 10 https://erp.yourdomain.com/api/health
```

### 4. Security Verification

```bash
# Check SSL certificate
openssl s_client -connect erp.yourdomain.com:443 -servername erp.yourdomain.com

# Check security headers
curl -I https://erp.yourdomain.com

# Verify HTTPS redirect
curl -I http://erp.yourdomain.com
```

## Rollback Procedures

### Vercel Rollback

```bash
# Via CLI
vercel rollback

# Or via Dashboard:
# 1. Go to Deployments
# 2. Find previous working deployment
# 3. Click "Promote to Production"
```

### Docker Rollback

```bash
# Stop current container
docker stop dukaon-erp

# Start previous version
docker run -d \
  --name dukaon-erp \
  -p 3000:3000 \
  --env-file .env.production \
  dukaon-erp:previous-tag
```

### Database Rollback

```bash
# Restore from backup
cd backups
tar -xzf erp_backup_YYYYMMDD_HHMMSS.tar.gz

# Apply backup
psql -h your-host -U postgres -d your-db -f schema.sql
```

## Troubleshooting

### Application Won't Start

```bash
# Check logs
vercel logs  # For Vercel
docker logs dukaon-erp  # For Docker
pm2 logs dukaon-erp  # For PM2

# Check environment variables
env | grep NEXT_PUBLIC

# Verify build
npm run build
```

### Database Connection Issues

```bash
# Test connection
curl https://your-project.supabase.co/rest/v1/

# Check RLS policies
SELECT * FROM pg_policies;

# Verify connection string
echo $NEXT_PUBLIC_SUPABASE_URL
```

### Performance Issues

```bash
# Check response times
curl -w "@curl-format.txt" -o /dev/null -s https://erp.yourdomain.com

# Analyze slow queries
EXPLAIN ANALYZE SELECT ...;

# Check resource usage
docker stats dukaon-erp  # For Docker
pm2 monit  # For PM2
```

### SSL Certificate Issues

```bash
# Check certificate expiry
echo | openssl s_client -servername erp.yourdomain.com -connect erp.yourdomain.com:443 2>/dev/null | openssl x509 -noout -dates

# Renew Let's Encrypt certificate
certbot renew
```

## Support and Resources

### Documentation
- [Deployment Guide](docs/developer/deployment-guide.md)
- [Architecture](docs/developer/architecture.md)
- [API Documentation](docs/API_DOCUMENTATION.md)

### Monitoring Dashboards
- Vercel: https://vercel.com/dashboard
- Supabase: https://app.supabase.com
- Sentry: https://sentry.io

### Support Channels
- Email: devops@dukaon.com
- Slack: #production-support
- On-call: Check PagerDuty

## Maintenance Schedule

### Daily
- Monitor error rates
- Check performance metrics
- Review logs for anomalies

### Weekly
- Review backup status
- Check disk usage
- Update dependencies (if needed)

### Monthly
- Security audit
- Performance optimization
- Database maintenance
- SSL certificate check

### Quarterly
- Disaster recovery drill
- Security penetration testing
- Capacity planning review
- Documentation updates

---

**Last Updated**: 2024
**Version**: 1.0.0
**Maintained By**: DevOps Team
