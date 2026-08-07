# Production Deployment - Quick Start Guide

Get your DukaaOn ERP System deployed to production in 30 minutes.

## Prerequisites

- [ ] Node.js 18+ installed
- [ ] npm installed
- [ ] Git repository access
- [ ] Supabase account
- [ ] Vercel account (recommended) OR Docker installed

## Step 1: Environment Setup (5 minutes)

### 1.1 Create Production Environment File

```bash
# Copy the example file
cp .env.production.example .env.production
```

### 1.2 Configure Required Variables

Edit `.env.production` and set these **required** variables:

```bash
# Supabase (from your Supabase project settings)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here

# Application
NEXT_PUBLIC_APP_URL=https://erp.yourdomain.com
NEXT_PUBLIC_API_URL=https://erp.yourdomain.com/api

# Security (generate random 32+ character strings)
NEXTAUTH_SECRET=your-random-secret-here
JWT_SECRET=your-random-secret-here
```

**Generate secure secrets:**
```bash
# On Linux/Mac
openssl rand -base64 32

# On Windows (PowerShell)
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

## Step 2: Database Setup (10 minutes)

### 2.1 Create Supabase Production Project

1. Go to https://app.supabase.com
2. Click "New Project"
3. Fill in:
   - **Name**: dukaon-erp-production
   - **Database Password**: (strong password - save it!)
   - **Region**: (closest to your users)
   - **Plan**: Pro (recommended for production)
4. Wait for project creation (~2 minutes)

### 2.2 Get Supabase Credentials

1. Go to Project Settings → API
2. Copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** key → `SUPABASE_SERVICE_ROLE_KEY`
3. Update `.env.production` with these values

### 2.3 Apply Database Migrations

**Option A: Via Supabase Dashboard (Recommended)**

1. Go to SQL Editor in Supabase Dashboard
2. Run migrations in this order:
   ```
   sql/01_rbac_and_foundation_migration.sql
   sql/company_management_migration.sql
   sql/batch_serial_tracking_migration.sql
   sql/purchase_order_migration.sql
   sql/approval_workflow_migration.sql
   sql/pricing_discount_migration.sql
   sql/chart_of_accounts_migration.sql
   sql/accounts_receivable_migration.sql
   sql/period_closing_migration.sql
   sql/financial_reports_migration.sql
   sql/bank_reconciliation_migration.sql
   sql/employee_management_migration.sql
   sql/payroll_management_migration.sql
   sql/customer_interactions_migration.sql
   sql/support_tickets_migration.sql
   sql/customer_segmentation_migration.sql
   sql/custom_report_builder_migration.sql
   sql/report_scheduling_migration.sql
   sql/document_management_migration.sql
   sql/document_categories_tags_migration.sql
   sql/workflow_engine_migration.sql
   sql/notification_system_migration.sql
   sql/number_sequence_migration.sql
   sql/email_templates_migration.sql
   sql/backup_system_migration.sql
   sql/session_security_migration.sql
   sql/compliance_migration.sql
   sql/push_notifications_migration.sql
   sql/webhook_system_migration.sql
   sql/api_authentication_migration.sql
   ```

**Option B: Via Supabase CLI**

```bash
# Install Supabase CLI
npm install -g supabase

# Link to your project
supabase link --project-ref your-project-ref

# Push migrations
supabase db push
```

### 2.4 Create Storage Buckets

In Supabase Dashboard → Storage:

1. Create these buckets:
   - `product-images` (public)
   - `documents` (private)
   - `avatars` (public)
   - `company-logos` (public)
   - `backups` (private)

2. Set RLS policies for each bucket

## Step 3: Deploy Application (10 minutes)

### Option A: Deploy to Vercel (Recommended - Easiest)

#### 3.1 Install Vercel CLI

```bash
npm install -g vercel
```

#### 3.2 Login to Vercel

```bash
vercel login
```

#### 3.3 Deploy

```bash
# Run the automated setup script
chmod +x scripts/production-setup.sh
./scripts/production-setup.sh

# When prompted, select option 1 (Vercel)
```

The script will:
- ✅ Validate your environment
- ✅ Run tests
- ✅ Build the application
- ✅ Deploy to Vercel
- ✅ Configure environment variables

#### 3.4 Configure Custom Domain (Optional)

```bash
# Add your domain
vercel domains add erp.yourdomain.com

# Follow DNS instructions provided
```

### Option B: Deploy with Docker

#### 3.1 Build Docker Image

```bash
docker build -f Dockerfile.production -t dukaon-erp:latest .
```

#### 3.2 Run Container

```bash
docker run -d \
  --name dukaon-erp \
  -p 3000:3000 \
  --env-file .env.production \
  --restart unless-stopped \
  dukaon-erp:latest
```

#### 3.3 Set Up Nginx (Optional but Recommended)

```bash
# Copy nginx config
sudo cp nginx/nginx.conf /etc/nginx/sites-available/dukaon-erp

# Update server_name in config
sudo nano /etc/nginx/sites-available/dukaon-erp

# Enable site
sudo ln -s /etc/nginx/sites-available/dukaon-erp /etc/nginx/sites-enabled/

# Test and reload
sudo nginx -t
sudo systemctl reload nginx
```

## Step 4: Verify Deployment (5 minutes)

### 4.1 Run Health Check

```bash
chmod +x scripts/production-health-check.sh
./scripts/production-health-check.sh
```

### 4.2 Manual Verification

Test these URLs in your browser:

1. **Homepage**: https://erp.yourdomain.com
   - Should load without errors
   
2. **Health Check**: https://erp.yourdomain.com/api/health
   - Should return: `{"status":"healthy","database":"connected"}`

3. **Login Page**: https://erp.yourdomain.com/login
   - Should display login form

### 4.3 Test Core Functionality

1. **Login**
   - Enter phone number
   - Receive OTP
   - Login successfully

2. **Create Test Data**
   - Create a company
   - Create a product
   - Create a customer

3. **Verify Database**
   - Check Supabase Dashboard
   - Verify data was created

## Step 5: Set Up Monitoring (Optional but Recommended)

### 5.1 Configure Error Tracking (Sentry)

```bash
# Install Sentry
npm install @sentry/nextjs

# Initialize
npx @sentry/wizard -i nextjs

# Add to .env.production
SENTRY_DSN=your-sentry-dsn
```

### 5.2 Set Up Uptime Monitoring

Use a free service like:
- **UptimeRobot**: https://uptimerobot.com
- **Pingdom**: https://www.pingdom.com (free tier)
- **StatusCake**: https://www.statuscake.com

Monitor these URLs:
- `https://erp.yourdomain.com`
- `https://erp.yourdomain.com/api/health`

### 5.3 Run Monitoring Setup

```bash
chmod +x scripts/monitoring-setup.sh
./scripts/monitoring-setup.sh
```

## Step 6: Set Up Automated Backups

### 6.1 Test Backup Script

```bash
chmod +x scripts/backup-production.sh
./scripts/backup-production.sh
```

### 6.2 Schedule Daily Backups

**On Linux/Mac:**

```bash
# Edit crontab
crontab -e

# Add this line (runs daily at 2 AM)
0 2 * * * cd /path/to/dukaon-erp && ./scripts/backup-production.sh >> logs/backup.log 2>&1
```

**On Windows:**

1. Open Task Scheduler
2. Create Basic Task
3. Name: "DukaaOn ERP Backup"
4. Trigger: Daily at 2:00 AM
5. Action: Start a program
6. Program: `bash`
7. Arguments: `/path/to/scripts/backup-production.sh`

## Troubleshooting

### Build Fails

```bash
# Clear cache and rebuild
rm -rf .next node_modules
npm install
npm run build
```

### Database Connection Error

```bash
# Verify Supabase URL
echo $NEXT_PUBLIC_SUPABASE_URL

# Test connection
curl https://your-project.supabase.co/rest/v1/
```

### Application Not Loading

```bash
# Check logs
vercel logs  # For Vercel
docker logs dukaon-erp  # For Docker

# Verify environment variables
vercel env ls  # For Vercel
```

### SSL Certificate Issues

```bash
# Check certificate
openssl s_client -connect erp.yourdomain.com:443 -servername erp.yourdomain.com

# For Vercel, SSL is automatic
# For custom server, use Let's Encrypt:
sudo certbot --nginx -d erp.yourdomain.com
```

## Next Steps

### Immediate (Day 1)
- [ ] Test all critical workflows
- [ ] Create admin user
- [ ] Configure company settings
- [ ] Import initial data (if any)
- [ ] Train key users

### Short-term (Week 1)
- [ ] Monitor error rates
- [ ] Optimize performance
- [ ] Gather user feedback
- [ ] Fix any issues
- [ ] Document known limitations

### Long-term (Month 1)
- [ ] Set up advanced monitoring
- [ ] Configure auto-scaling (if needed)
- [ ] Implement CI/CD pipeline
- [ ] Regular security audits
- [ ] Performance optimization

## Support Resources

### Documentation
- **Full Guide**: [PRODUCTION_DEPLOYMENT_GUIDE.md](PRODUCTION_DEPLOYMENT_GUIDE.md)
- **Checklist**: [PRODUCTION_DEPLOYMENT_CHECKLIST.md](PRODUCTION_DEPLOYMENT_CHECKLIST.md)
- **Scripts**: [scripts/README.md](scripts/README.md)

### External Resources
- **Vercel Docs**: https://vercel.com/docs
- **Supabase Docs**: https://supabase.com/docs
- **Next.js Deployment**: https://nextjs.org/docs/deployment

### Getting Help
- Check error logs first
- Review troubleshooting section
- Consult full deployment guide
- Contact DevOps team

## Success Checklist

- [ ] Application accessible at production URL
- [ ] Health check endpoint responding
- [ ] Users can login successfully
- [ ] Database operations working
- [ ] No critical errors in logs
- [ ] SSL certificate valid
- [ ] Monitoring configured
- [ ] Backups scheduled
- [ ] Team trained on deployment

## Congratulations! 🎉

Your DukaaOn ERP System is now live in production!

**Important**: Keep your `.env.production` file secure and never commit it to version control.

---

**Estimated Time**: 30 minutes
**Difficulty**: Intermediate
**Last Updated**: 2024
