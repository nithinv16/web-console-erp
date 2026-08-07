# Production Deployment Checklist

## Pre-Deployment

### Infrastructure Setup
- [ ] AWS account configured with production credentials
- [ ] IAM roles and policies created with least privilege
- [ ] DynamoDB table `erp-ai-cache-production` created
- [ ] S3 buckets created and configured:
  - [ ] `dukaaon-erp-ai-data-production` (data storage)
  - [ ] `dukaaon-erp-backups-production` (backups)
- [ ] Redis/ElastiCache instance provisioned
- [ ] CloudWatch log groups created
- [ ] SNS topics configured for alerts
- [ ] Cross-region replication enabled (if required)

### AWS AI Services
- [ ] AWS Bedrock access enabled
- [ ] AWS Translate enabled for all required languages
- [ ] AWS Transcribe enabled for Indian languages
- [ ] AWS Polly enabled with Indian voices
- [ ] AWS Comprehend enabled
- [ ] AWS SageMaker endpoints deployed (if applicable)
- [ ] AWS Forecast configured (if applicable)
- [ ] Service quotas reviewed and increased if needed

### Security
- [ ] All credentials stored in AWS Secrets Manager
- [ ] Encryption enabled on all S3 buckets
- [ ] Encryption enabled on DynamoDB tables
- [ ] TLS 1.3 enforced for all connections
- [ ] IAM roles follow least privilege principle
- [ ] Security groups configured correctly
- [ ] VPC endpoints configured (if using VPC)
- [ ] PII detection enabled
- [ ] Audit logging configured

### Configuration
- [ ] `.env.production` file created and validated
- [ ] Feature flags configured for gradual rollout
- [ ] Cost limits and budgets set
- [ ] Monitoring thresholds configured
- [ ] Alert recipients configured
- [ ] Load balancer endpoints configured
- [ ] Cache TTL settings optimized
- [ ] Backup schedule configured

### Testing
- [ ] All AWS services tested in staging
- [ ] Load testing completed
- [ ] Failover testing completed
- [ ] Disaster recovery tested
- [ ] Cost projections validated
- [ ] Performance benchmarks met
- [ ] Security scan completed
- [ ] Integration tests passing

## Deployment Steps

### 1. Backup Current State
```bash
# Create backup of current production
./scripts/production-disaster-recovery.sh backup

# Verify backup completed
./scripts/production-disaster-recovery.sh list
```
- [ ] Backup completed successfully
- [ ] Backup verified

### 2. Deploy Infrastructure
```bash
# Run infrastructure setup script
chmod +x scripts/setup-production-aws.sh
./scripts/setup-production-aws.sh

# Verify all resources created
aws dynamodb describe-table --table-name erp-ai-cache-production
aws s3 ls s3://dukaaon-erp-ai-data-production
```
- [ ] DynamoDB table created
- [ ] S3 buckets created
- [ ] CloudWatch configured
- [ ] SNS topics created
- [ ] All services accessible

### 3. Configure Environment
```bash
# Copy production environment file
cp .env.production .env

# Validate environment variables
npm run validate:env
```
- [ ] Environment variables set
- [ ] AWS credentials validated
- [ ] Database connections tested
- [ ] Redis connection tested

### 4. Deploy Application
```bash
# Build production bundle
npm run build

# Run pre-deployment checks
npm run pre-deploy:check

# Deploy to production
npm run deploy:production

# Verify deployment
npm run health:check
```
- [ ] Build completed successfully
- [ ] Pre-deployment checks passed
- [ ] Application deployed
- [ ] Health checks passing

### 5. Enable Monitoring
```bash
# Start monitoring services
npm run monitoring:start

# Verify metrics flowing
npm run monitoring:verify
```
- [ ] CloudWatch metrics flowing
- [ ] Alerts configured
- [ ] Dashboard accessible
- [ ] Logs being captured

### 6. Gradual Rollout
```bash
# Start with 10% rollout
npm run feature-flags:update -- --rollout 10

# Monitor for 24 hours
# If stable, increase to 25%
npm run feature-flags:update -- --rollout 25

# Monitor for 24 hours
# If stable, increase to 50%
npm run feature-flags:update -- --rollout 50

# Monitor for 48 hours
# If stable, increase to 100%
npm run feature-flags:update -- --rollout 100
```
- [ ] 10% rollout completed
- [ ] 25% rollout completed
- [ ] 50% rollout completed
- [ ] 100% rollout completed

## Post-Deployment

### Verification
- [ ] All AI services responding correctly
- [ ] Latency within acceptable range (P95 < 500ms)
- [ ] Error rate < 1%
- [ ] Cache hit rate > 70%
- [ ] Cost tracking working
- [ ] Alerts being sent correctly
- [ ] Load balancer distributing traffic
- [ ] Fallback mechanisms working

### Monitoring (First 24 Hours)
- [ ] Monitor error rates every hour
- [ ] Check latency metrics every hour
- [ ] Review cost accumulation
- [ ] Verify cache performance
- [ ] Check for any alerts
- [ ] Review user feedback
- [ ] Monitor AWS service health

### Documentation
- [ ] Update deployment documentation
- [ ] Document any issues encountered
- [ ] Update runbooks if needed
- [ ] Share deployment summary with team
- [ ] Update architecture diagrams
- [ ] Document configuration changes

### Communication
- [ ] Notify stakeholders of successful deployment
- [ ] Update status page
- [ ] Send deployment summary email
- [ ] Schedule post-deployment review
- [ ] Update team on any known issues

## Rollback Procedure

If issues are detected:

### Quick Rollback
```bash
# Disable all AWS AI services immediately
npm run feature-flags:update -- --service all --enabled false

# This will fallback to mock implementations
# Verify fallback working
npm run health:check
```
- [ ] Rollback initiated
- [ ] Fallback services active
- [ ] Users notified
- [ ] Incident created

### Full Rollback
```bash
# Rollback to previous deployment
git checkout <previous-commit>
npm run build
npm run deploy:production

# Restore from backup if needed
./scripts/production-disaster-recovery.sh restore-dynamodb <backup-arn>
./scripts/production-disaster-recovery.sh restore-s3 <backup-prefix>
```
- [ ] Previous version deployed
- [ ] Data restored if needed
- [ ] Services verified
- [ ] Users notified

## Success Criteria

### Performance
- ✅ P95 latency < 500ms
- ✅ P99 latency < 2000ms
- ✅ Error rate < 1%
- ✅ Availability > 99.9%
- ✅ Cache hit rate > 70%

### Cost
- ✅ Daily cost < $100
- ✅ Monthly cost < $3000
- ✅ Cost per user < $2/month
- ✅ Cost per transaction < $0.01

### User Experience
- ✅ No user-reported issues
- ✅ Response times acceptable
- ✅ All features working
- ✅ Translations accurate
- ✅ Voice features working

## Troubleshooting

### Issue: High Error Rate
**Symptoms**: Error rate > 5%
**Actions**:
1. Check CloudWatch logs
2. Verify AWS service status
3. Check API rate limits
4. Review recent changes
5. Enable fallback if needed

### Issue: High Latency
**Symptoms**: P95 > 2000ms
**Actions**:
1. Check load balancer health
2. Review endpoint distribution
3. Check cache hit rates
4. Monitor concurrent requests
5. Scale up if needed

### Issue: High Costs
**Symptoms**: Costs exceeding budget
**Actions**:
1. Review cost breakdown
2. Check cache effectiveness
3. Look for runaway processes
4. Enable cost throttling
5. Disable non-critical features

### Issue: Service Unavailable
**Symptoms**: Cannot connect to AWS
**Actions**:
1. Check AWS service health
2. Verify credentials
3. Check network connectivity
4. Review security groups
5. Enable fallback services

## Contacts

### Emergency Contacts
- **On-Call Engineer**: Check PagerDuty
- **Operations Lead**: ops-lead@example.com
- **Engineering Manager**: eng-manager@example.com

### Support
- **AWS Support**: Premium Support Portal
- **Internal Support**: #ops-support Slack channel

## Sign-Off

### Deployment Team
- [ ] DevOps Engineer: _________________ Date: _______
- [ ] Backend Lead: _________________ Date: _______
- [ ] QA Lead: _________________ Date: _______

### Approval
- [ ] Engineering Manager: _________________ Date: _______
- [ ] Product Manager: _________________ Date: _______

---

**Deployment Date**: ______________
**Deployment Version**: ______________
**Deployed By**: ______________
**Rollback Plan**: Available in git history and backups
**Next Review**: 7 days post-deployment
