# Deployment Guide

This guide covers deploying the DukaaOn ERP System to production environments.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Environment Setup](#environment-setup)
3. [Database Setup](#database-setup)
4. [Application Deployment](#application-deployment)
5. [CI/CD Pipeline](#cicd-pipeline)
6. [Monitoring and Logging](#monitoring-and-logging)
7. [Backup and Recovery](#backup-and-recovery)
8. [Scaling](#scaling)
9. [Troubleshooting](#troubleshooting)

## Prerequisites

### Required Accounts

- **Vercel Account**: For hosting the Next.js application
- **Supabase Account**: For database and backend services
- **GitHub Account**: For version control and CI/CD
- **Domain Name**: Custom domain (optional)

### Required Tools

```bash
# Node.js and npm
node --version  # v18 or higher
npm --version   # v9 or higher

# Vercel CLI
npm install -g vercel

# Supabase CLI
npm install -g supabase

# Git
git --version
```

## Environment Setup

### 1. Development Environment

```bash
# Clone repository
git clone https://github.com/your-org/dukaon-erp.git
cd dukaon-erp

# Install dependencies
npm install

# Copy environment file
cp .env.local.example .env.local

# Edit .env.local with your credentials
```

### 2. Staging Environment

Create a separate Supabase project for staging:

```bash
# Create staging project on Supabase dashboard
# Update .env.staging with staging credentials
```

### 3. Production Environment

Create production Supabase project:

```bash
# Create production project on Supabase dashboard
# Update .env.production with production credentials
```

### Environment Variables

#### Required Variables

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Application
NEXT_PUBLIC_APP_URL=https://your-domain.com
NEXT_PUBLIC_API_URL=https://your-domain.com/api

# Security
NEXTAUTH_SECRET=your-secret-key
NEXTAUTH_URL=https://your-domain.com

# Email (Optional)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-password

# Payment Gateway (Optional)
RAZORPAY_KEY_ID=your-key-id
RAZORPAY_KEY_SECRET=your-key-secret

# Monitoring (Optional)
SENTRY_DSN=your-sentry-dsn
SENTRY_AUTH_TOKEN=your-auth-token
```

#### Optional Variables

```bash
# CDN
NEXT_PUBLIC_CDN_URL=https://cdn.your-domain.com

# Analytics
NEXT_PUBLIC_GA_ID=G-XXXXXXXXXX

# Feature Flags
NEXT_PUBLIC_ENABLE_BETA_FEATURES=false
```

## Database Setup

### 1. Create Supabase Project

1. Go to [Supabase Dashboard](https://app.supabase.com)
2. Click "New Project"
3. Fill in project details:
   - Name: dukaon-erp-prod
   - Database Password: (strong password)
   - Region: (closest to users)
4. Wait for project creation

### 2. Run Database Migrations

```bash
# Connect to Supabase
supabase link --project-ref your-project-ref

# Run migrations in order
supabase db push

# Or manually via SQL Editor:
# 1. Open Supabase SQL Editor
# 2. Run migrations from sql/ directory in order:
#    - 01_rbac_and_foundation_migration.sql
#    - company_management_migration.sql
#    - batch_serial_tracking_migration.sql
#    - ... (see sql/README_MIGRATION.md for order)
```

### 3. Seed Initial Data

```bash
# Run seed script
npm run db:seed

# Or manually:
# - Create default roles
# - Create system settings
# - Create default chart of accounts
```

### 4. Configure Row Level Security

```bash
# RLS is included in migrations
# Verify RLS is enabled:
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public';
```

### 5. Set Up Storage Buckets

```bash
# Create storage buckets via Supabase dashboard:
# - product-images
# - documents
# - avatars
# - company-logos

# Set bucket policies for public/private access
```

## Application Deployment

### Option 1: Deploy to Vercel (Recommended)

#### Via Vercel Dashboard

1. Go to [Vercel Dashboard](https://vercel.com/dashboard)
2. Click "New Project"
3. Import Git Repository
4. Configure:
   - Framework Preset: Next.js
   - Root Directory: ./
   - Build Command: `npm run build`
   - Output Directory: .next
5. Add Environment Variables
6. Click "Deploy"

#### Via Vercel CLI

```bash
# Login to Vercel
vercel login

# Deploy to preview
vercel

# Deploy to production
vercel --prod

# Set environment variables
vercel env add NEXT_PUBLIC_SUPABASE_URL production
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production
# ... add all required variables
```

### Option 2: Deploy to Custom Server

#### Using Docker

```dockerfile
# Dockerfile
FROM node:18-alpine AS base

# Install dependencies
FROM base AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

# Build application
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# Production image
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT 3000

CMD ["node", "server.js"]
```

```bash
# Build Docker image
docker build -t dukaon-erp:latest .

# Run container
docker run -p 3000:3000 \
  -e NEXT_PUBLIC_SUPABASE_URL=your-url \
  -e NEXT_PUBLIC_SUPABASE_ANON_KEY=your-key \
  dukaon-erp:latest
```

#### Using PM2

```bash
# Install PM2
npm install -g pm2

# Build application
npm run build

# Start with PM2
pm2 start npm --name "dukaon-erp" -- start

# Save PM2 configuration
pm2 save

# Setup PM2 startup script
pm2 startup
```

### Option 3: Deploy to AWS

#### Using AWS Amplify

```yaml
# amplify.yml
version: 1
frontend:
  phases:
    preBuild:
      commands:
        - npm ci
    build:
      commands:
        - npm run build
  artifacts:
    baseDirectory: .next
    files:
      - '**/*'
  cache:
    paths:
      - node_modules/**/*
```

## CI/CD Pipeline

### GitHub Actions Workflow

```yaml
# .github/workflows/deploy.yml
name: Deploy to Production

on:
  push:
    branches:
      - main

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
          
      - name: Install dependencies
        run: npm ci
        
      - name: Run linting
        run: npm run lint
        
      - name: Run type check
        run: npm run type-check
        
      - name: Run tests
        run: npm test
        
  deploy:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Deploy to Vercel
        uses: amondnet/vercel-action@v20
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
          vercel-args: '--prod'
```

### Deployment Checklist

Before deploying to production:

- [ ] All tests passing
- [ ] Code reviewed and approved
- [ ] Environment variables configured
- [ ] Database migrations applied
- [ ] Backup created
- [ ] Monitoring configured
- [ ] SSL certificate configured
- [ ] Custom domain configured
- [ ] Error tracking enabled
- [ ] Performance monitoring enabled

## Monitoring and Logging

### Application Monitoring

#### Vercel Analytics

```typescript
// app/layout.tsx
import { Analytics } from '@vercel/analytics/react'

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  )
}
```

#### Sentry Error Tracking

```bash
# Install Sentry
npm install @sentry/nextjs

# Initialize Sentry
npx @sentry/wizard -i nextjs
```

```typescript
// sentry.client.config.ts
import * as Sentry from '@sentry/nextjs'

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 1.0,
})
```

### Database Monitoring

Monitor via Supabase Dashboard:
- Query performance
- Connection pool usage
- Storage usage
- API requests

### Custom Logging

```typescript
// lib/utils/logger.ts
export const logger = {
  info: (message: string, meta?: any) => {
    console.log(JSON.stringify({ level: 'info', message, meta, timestamp: new Date() }))
  },
  error: (message: string, error?: Error, meta?: any) => {
    console.error(JSON.stringify({ 
      level: 'error', 
      message, 
      error: error?.message,
      stack: error?.stack,
      meta, 
      timestamp: new Date() 
    }))
  },
  warn: (message: string, meta?: any) => {
    console.warn(JSON.stringify({ level: 'warn', message, meta, timestamp: new Date() }))
  }
}
```

## Backup and Recovery

### Database Backups

#### Automated Backups (Supabase)

- Daily automated backups
- 7-day retention
- Point-in-time recovery

#### Manual Backups

```bash
# Export database
supabase db dump -f backup.sql

# Import database
supabase db reset
psql -h your-host -U postgres -d postgres -f backup.sql
```

### Application Backups

```bash
# Backup environment variables
vercel env pull .env.backup

# Backup configuration files
tar -czf config-backup.tar.gz \
  .env.production \
  next.config.js \
  package.json
```

### Disaster Recovery Plan

1. **Database Failure**
   - Restore from latest backup
   - Apply any missing transactions
   - Verify data integrity

2. **Application Failure**
   - Rollback to previous deployment
   - Check error logs
   - Fix and redeploy

3. **Complete Outage**
   - Switch to backup infrastructure
   - Restore database
   - Deploy application
   - Update DNS

## Scaling

### Horizontal Scaling

#### Vercel Auto-Scaling

Vercel automatically scales based on traffic:
- Serverless functions scale automatically
- Edge network handles static assets
- No configuration needed

#### Database Scaling

```bash
# Upgrade Supabase plan for:
# - More connections
# - Better performance
# - Larger storage
```

### Vertical Scaling

#### Optimize Application

```typescript
// next.config.js
module.exports = {
  // Enable SWC minification
  swcMinify: true,
  
  // Optimize images
  images: {
    domains: ['your-cdn.com'],
    formats: ['image/avif', 'image/webp'],
  },
  
  // Enable compression
  compress: true,
  
  // Production optimizations
  productionBrowserSourceMaps: false,
}
```

#### Database Optimization

```sql
-- Add indexes for slow queries
CREATE INDEX idx_custom ON table_name(column_name);

-- Create materialized views for reports
CREATE MATERIALIZED VIEW mv_sales_summary AS
SELECT ...;

-- Partition large tables
CREATE TABLE orders_2024 PARTITION OF orders
FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');
```

### CDN Configuration

```typescript
// next.config.js
module.exports = {
  assetPrefix: process.env.NEXT_PUBLIC_CDN_URL,
  images: {
    loader: 'custom',
    loaderFile: './lib/utils/image-loader.ts',
  },
}
```

## Troubleshooting

### Common Issues

#### Build Failures

```bash
# Clear cache and rebuild
rm -rf .next node_modules
npm install
npm run build
```

#### Database Connection Issues

```bash
# Check connection string
echo $NEXT_PUBLIC_SUPABASE_URL

# Test connection
curl https://your-project.supabase.co/rest/v1/

# Check RLS policies
SELECT * FROM pg_policies;
```

#### Performance Issues

```bash
# Analyze slow queries
EXPLAIN ANALYZE SELECT ...;

# Check bundle size
npm run analyze

# Monitor memory usage
node --inspect server.js
```

### Health Checks

```typescript
// app/api/health/route.ts
export async function GET() {
  try {
    // Check database
    const { data, error } = await supabase
      .from('companies')
      .select('count')
      .limit(1)
    
    if (error) throw error
    
    return Response.json({ 
      status: 'healthy',
      database: 'connected',
      timestamp: new Date()
    })
  } catch (error) {
    return Response.json({ 
      status: 'unhealthy',
      error: error.message 
    }, { status: 500 })
  }
}
```

### Rollback Procedure

```bash
# Vercel rollback
vercel rollback

# Or via dashboard:
# 1. Go to Deployments
# 2. Find previous working deployment
# 3. Click "Promote to Production"

# Database rollback
supabase db reset
psql -f backup-before-migration.sql
```

## Security Checklist

- [ ] HTTPS enabled
- [ ] Environment variables secured
- [ ] API keys rotated regularly
- [ ] RLS policies enabled
- [ ] CORS configured properly
- [ ] Rate limiting enabled
- [ ] Security headers configured
- [ ] Dependencies updated
- [ ] Secrets not in code
- [ ] Audit logging enabled

## Post-Deployment

### Verification Steps

1. **Smoke Tests**
   ```bash
   # Test critical paths
   curl https://your-domain.com/api/health
   curl https://your-domain.com/api/v1/products
   ```

2. **Monitor Logs**
   - Check Vercel logs
   - Check Sentry errors
   - Monitor database performance

3. **User Acceptance**
   - Test key workflows
   - Verify data integrity
   - Check performance

### Documentation Updates

- Update deployment date
- Document any issues
- Update runbook
- Notify team

## Support

For deployment issues:
- **Email**: devops@dukaon.com
- **Slack**: #deployments channel
- **On-call**: Check PagerDuty

## References

- [Vercel Documentation](https://vercel.com/docs)
- [Supabase Documentation](https://supabase.com/docs)
- [Next.js Deployment](https://nextjs.org/docs/deployment)
- [GitHub Actions](https://docs.github.com/en/actions)
