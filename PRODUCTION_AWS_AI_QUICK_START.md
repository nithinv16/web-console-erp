# Production AWS AI Services - Quick Start Guide

## Overview

This guide will help you deploy AWS AI services to production in under 30 minutes.

## Prerequisites

- AWS account with admin access
- AWS CLI installed and configured
- Node.js 20+ installed
- Production database and Redis ready
- `.env.production` file configured

## Quick Setup (30 Minutes)

### Step 1: Configure Environment (5 minutes)

```bash
# Copy production environment template
cp .env.production.example .env.production

# Edit with your production values
nano .env.production
```

**Required Variables**:
```bash
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your-key
AWS_SECRET_ACCESS_KEY=your-secret
DATABASE_URL=your-production-db-url
REDIS_URL=your-production-redis-url
```

### Step 2: Setup AWS Infrastructure (10 minutes)

```bash
# Make script executable
chmod +x scripts/setup-production-aws.sh

# Run infrastructure setup
./scripts/setup-production-aws.sh
```

This creates:
- DynamoDB table for AI cache
- S3 buckets for data and backups
- CloudWatch log groups
- SNS topics for alerts
- IAM roles and policies

### Step 3: Deploy Application (10 minutes)

```bash
# Install dependencies
npm install

# Build production bundle
npm run build

# Run pre-deployment checks
npm run test:production

# Deploy to production
npm run deploy:production
```

### Step 4: Verify Deployment (5 minutes)

```bash
# Check service health
npm run health:check

# Verify AWS connections
npm run test:aws-connection

# Check monitoring
npm run monitoring:status
```

Expected output:
```
✅ All services healthy
✅ AWS Bedrock: Connected
✅ AWS Translate: Connected
✅ AWS Transcribe: Connected
✅ DynamoDB: Connected
✅ Redis: Connected
✅ Monitoring: Active
```

## Gradual Rollout

### Phase 1: 10% Rollout (Day 1)

```bash
# Enable for 10% of users
npm run feature-flags:update -- --rollout 10

# Monitor for 24 hours
npm run monitoring:watch
```

**Monitor**:
- Error rate < 1%
- Latency P95 < 500ms
- Cost < $10/day
- No critical alerts

### Phase 2: 25% Rollout (Day 2)

```bash
# Increase to 25%
npm run feature-flags:update -- --rollout 25

# Continue monitoring
```

### Phase 3: 50% Rollout (Day 3)

```bash
# Increase to 50%
npm run feature-flags:update -- --rollout 50
```

### Phase 4: 100% Rollout (Day 5)

```bash
# Full rollout
npm run feature-flags:update -- --rollout 100
```

## Monitoring Dashboard

Access monitoring at: `https://your-domain.com/admin/ai-monitoring`

**Key Metrics**:
- Request volume
- Error rates
- Latency (P50, P95, P99)
- Cost tracking
- Cache hit rates
- Service health

## Cost Management

### View Current Costs

```bash
# Today's costs
npm run cost:today

# This month's costs
npm run cost:month

# Cost breakdown by service
npm run cost:breakdown
```

### Set Budget Alerts

```bash
# Set daily budget alert at $100
npm run cost:alert -- --daily 100

# Set monthly budget alert at $3000
npm run cost:alert -- --monthly 3000
```

## Common Operations

### Check Service Health

```bash
# All services
npm run health:check

# Specific service
npm run health:check -- --service bedrock
```

### View Logs

```bash
# Tail production logs
npm run logs:tail

# Search for errors
npm run logs:search -- --query "ERROR" --last 1h
```

### Restart Services

```bash
# Restart all AI workers
npm run restart:ai-workers

# Restart specific service
npm run restart -- --service bedrock-nlp
```

### Clear Cache

```bash
# Clear all cache
npm run cache:clear -- --confirm

# Clear specific service cache
npm run cache:clear -- --service translate
```

## Troubleshooting

### High Error Rate

```bash
# Check error logs
npm run logs:errors -- --last 1h

# Check AWS service status
aws health describe-events --region ap-south-1

# Enable fallback
npm run feature-flags:update -- --fallback true
```

### High Latency

```bash
# Check load balancer stats
npm run lb:stats

# Check cache hit rate
npm run cache:stats

# Scale up workers
npm run scale:up -- --workers 5
```

### High Costs

```bash
# View cost breakdown
npm run cost:breakdown

# Enable cost throttling
npm run cost:throttle -- --level medium

# Check cache effectiveness
npm run cache:stats
```

### Service Unavailable

```bash
# Check AWS connectivity
npm run test:aws-connection

# Check credentials
aws sts get-caller-identity

# Enable fallback services
npm run feature-flags:update -- --service all --fallback true
```

## Emergency Procedures

### Rollback to Previous Version

```bash
# Quick rollback
git checkout <previous-commit>
npm run build
npm run deploy:production
```

### Disable All AI Services

```bash
# Immediate fallback to mock services
npm run feature-flags:update -- --service all --enabled false
```

### Restore from Backup

```bash
# List backups
./scripts/production-disaster-recovery.sh list

# Restore DynamoDB
./scripts/production-disaster-recovery.sh restore-dynamodb <backup-arn>

# Restore S3
./scripts/production-disaster-recovery.sh restore-s3 <backup-prefix>
```

## Performance Optimization

### Improve Cache Hit Rate

```bash
# Increase cache TTL
npm run cache:config -- --ttl 7200

# Increase cache size
npm run cache:config -- --max-size 1024
```

### Reduce Latency

```bash
# Add more load balancer endpoints
npm run lb:add-endpoint -- --region ap-southeast-1

# Enable request batching
npm run config:update -- --batch-enabled true
```

### Reduce Costs

```bash
# Increase cache aggressiveness
npm run cache:config -- --aggressive true

# Enable batch processing
npm run config:update -- --batch-size 100

# Review and optimize queries
npm run cost:optimize
```

## Monitoring and Alerts

### Configure Alerts

```bash
# Email alerts
npm run alerts:config -- --email ops@example.com

# Slack alerts
npm run alerts:config -- --slack-webhook <webhook-url>

# PagerDuty (critical only)
npm run alerts:config -- --pagerduty-key <integration-key>
```

### Alert Thresholds

```bash
# Set error rate threshold
npm run alerts:threshold -- --error-rate 0.05

# Set latency threshold
npm run alerts:threshold -- --latency-p95 2000

# Set cost threshold
npm run alerts:threshold -- --daily-cost 100
```

## Backup and Recovery

### Create Backup

```bash
# Full backup
./scripts/production-disaster-recovery.sh backup

# Verify backup
./scripts/production-disaster-recovery.sh list
```

### Test Disaster Recovery

```bash
# Run DR test
./scripts/production-disaster-recovery.sh test
```

### Setup Cross-Region Replication

```bash
# Enable replication to Singapore
./scripts/production-disaster-recovery.sh setup-replication ap-southeast-1
```

## Security

### Rotate Credentials

```bash
# Rotate AWS credentials
aws iam create-access-key --user-name erp-ai-user

# Update .env.production with new credentials
# Restart services
npm run restart:all
```

### Enable PII Detection

```bash
# Enable PII detection
npm run security:pii -- --enabled true

# Test PII detection
npm run security:pii -- --test
```

### Audit Logs

```bash
# View audit logs
npm run audit:logs -- --last 24h

# Export audit logs
npm run audit:export -- --format csv --output audit.csv
```

## Support

### Get Help

- **Documentation**: `/docs`
- **Slack**: `#ai-support`
- **Email**: ops@example.com
- **PagerDuty**: For critical issues

### Report Issues

```bash
# Create support ticket
npm run support:ticket -- --title "Issue description" --priority high
```

## Next Steps

1. ✅ Complete deployment checklist
2. ✅ Configure monitoring and alerts
3. ✅ Set up backup schedule
4. ✅ Train team on operations
5. ✅ Schedule post-deployment review
6. ✅ Document any customizations
7. ✅ Plan for scaling

## Resources

- **Architecture Diagram**: `.kiro/specs/aws-real-ai-integration/design.md`
- **Escalation Procedures**: `.kiro/specs/aws-real-ai-integration/PRODUCTION_ESCALATION_PROCEDURES.md`
- **Deployment Checklist**: `.kiro/specs/aws-real-ai-integration/PRODUCTION_DEPLOYMENT_CHECKLIST.md`
- **AWS Documentation**: https://docs.aws.amazon.com/
- **Monitoring Dashboard**: `/admin/ai-monitoring`

---

**Need Help?** Contact the operations team or check the escalation procedures document.
