# Gradual Rollout Quick Start

## Overview

Quick guide to start and manage the gradual rollout of AWS AI services.

## Prerequisites

- AWS credentials configured in `.env.production`
- Redis and DynamoDB set up
- CloudWatch monitoring enabled
- Admin access to rollout dashboard

## Quick Start

### 1. Access Rollout Dashboard

Navigate to: `http://localhost:3000/admin/rollout`

### 2. Start Rollout

For each service (aws-bedrock-nlp, aws-translate, aws-voice):

1. Click "Evaluate" to check readiness
2. Review success criteria
3. Click "Advance" to start Phase 1 (10% rollout)

### 3. Monitor Progress

The dashboard shows:
- Current phase and progress
- Real-time metrics
- Success criteria status
- Recent performance data

### 4. Evaluate Before Advancing

Before each phase advancement:

1. Click "Evaluate" button
2. Review all metrics
3. Check for failures
4. Verify recommendation

### 5. Advance or Rollback

**If evaluation passes:**
- Click "Advance" to move to next phase

**If evaluation fails:**
- Click rollback button (↻)
- Enter reason for rollback
- Confirm rollback

## Rollout Timeline

| Phase | Percentage | Duration | Focus |
|-------|-----------|----------|-------|
| Beta Testing | 10% | 2 days | Initial validation |
| Early Adopters | 25% | 3 days | Scale testing |
| Majority | 50% | 4 days | Cost validation |
| Full Rollout | 100% | Ongoing | Production |

## Success Criteria Checklist

Before advancing, verify:

- [ ] Response time (p95) < 500ms
- [ ] Cache hit rate > 70%
- [ ] Error rate < 1%
- [ ] Monthly cost < $300
- [ ] Cost per user < $2
- [ ] Uptime > 99.9%

## Emergency Procedures

### Quick Rollback

If issues detected:

1. Go to rollout dashboard
2. Click rollback button (↻) on affected service
3. Enter reason: "High error rate" or "Performance degradation"
4. Confirm rollback

### Emergency Rollback All Services

For critical system-wide issues:

```bash
curl -X POST http://localhost:3000/api/admin/rollout/rollback \
  -H "Content-Type: application/json" \
  -d '{
    "serviceName": "emergency-all",
    "reason": "Critical system failure",
    "triggeredBy": "admin"
  }'
```

## Monitoring

### Key Metrics to Watch

1. **Response Time**: Should stay under 500ms
2. **Error Rate**: Should stay under 1%
3. **Cache Hit Rate**: Should stay above 70%
4. **Cost**: Should stay under budget

### Alert Thresholds

- 🔴 **Critical**: Error rate > 5%, Uptime < 99%
- 🟡 **Warning**: Response time > 1000ms, Cost > $500

## Common Issues

### High Error Rate

**Quick Fix:**
1. Check AWS service status
2. Verify credentials
3. Review CloudWatch logs
4. Consider rollback if > 5%

### Slow Response Time

**Quick Fix:**
1. Check cache hit rate
2. Review network latency
3. Optimize request payloads
4. Consider increasing cache TTL

### High Costs

**Quick Fix:**
1. Review cache effectiveness
2. Check for redundant calls
3. Implement request batching
4. Reduce model size if possible

## API Quick Reference

### Check Status
```bash
curl http://localhost:3000/api/admin/rollout/status
```

### Evaluate Phase
```bash
curl -X POST http://localhost:3000/api/admin/rollout/evaluate \
  -H "Content-Type: application/json" \
  -d '{"serviceName": "aws-bedrock-nlp"}'
```

### Advance Phase
```bash
curl -X POST http://localhost:3000/api/admin/rollout/advance \
  -H "Content-Type: application/json" \
  -d '{"serviceName": "aws-bedrock-nlp"}'
```

### Rollback
```bash
curl -X POST http://localhost:3000/api/admin/rollout/rollback \
  -H "Content-Type: application/json" \
  -d '{
    "serviceName": "aws-bedrock-nlp",
    "reason": "High error rate",
    "triggeredBy": "admin"
  }'
```

## Best Practices

1. **Monitor Continuously**: Check dashboard every 2-4 hours
2. **Evaluate Before Advancing**: Always run evaluation first
3. **Document Issues**: Keep notes on any problems
4. **Communicate**: Keep team informed of progress
5. **Be Ready to Rollback**: Don't hesitate if metrics fail

## Support

- Dashboard: `/admin/rollout`
- Logs: CloudWatch `/aws/erp/ai-rollout`
- Email: devops@dukaaon.com

## Next Steps

After successful rollout:

1. Review performance data
2. Optimize based on learnings
3. Document best practices
4. Plan next service rollout
5. Share results with team

## Rollout Checklist

### Pre-Rollout
- [ ] AWS services configured
- [ ] Monitoring dashboards set up
- [ ] Alert thresholds configured
- [ ] Team notified
- [ ] Rollback procedures tested

### During Rollout
- [ ] Monitor metrics continuously
- [ ] Evaluate before each advancement
- [ ] Collect user feedback
- [ ] Document any issues
- [ ] Keep stakeholders informed

### Post-Rollout
- [ ] Review final metrics
- [ ] Document learnings
- [ ] Optimize configurations
- [ ] Update procedures
- [ ] Share results

## Troubleshooting Quick Guide

| Issue | Check | Action |
|-------|-------|--------|
| High errors | AWS status, logs | Rollback if > 5% |
| Slow response | Cache hit rate | Optimize caching |
| High cost | API call volume | Implement batching |
| Low uptime | Service health | Investigate immediately |

## Resources

- Full Guide: `GRADUAL_ROLLOUT_GUIDE.md`
- Rollback Procedures: `lib/services/aws/rollback-procedures.ts`
- Feature Flags: `lib/services/aws/feature-flag-manager.ts`
- Monitoring: `lib/services/aws/performance-monitor.ts`
