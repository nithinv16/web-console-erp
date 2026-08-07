# Production Deployment Checklist

Use this checklist to ensure all steps are completed before and after production deployment.

## Pre-Deployment Phase

### Code Quality & Testing
- [ ] All unit tests passing (`npm test -- --run`)
- [ ] All integration tests passing
- [ ] No TypeScript errors (`npm run type-check`)
- [ ] No linting errors (`npm run lint`)
- [ ] Code coverage meets minimum threshold (80%)
- [ ] Security vulnerabilities addressed (`npm audit`)
- [ ] Code reviewed and approved by team lead
- [ ] Feature branch merged to main
- [ ] Git tag created for release

### Environment Configuration
- [ ] `.env.production` file created and configured
- [ ] All required environment variables set
- [ ] API keys and secrets rotated
- [ ] Database connection strings verified
- [ ] CDN URLs configured
- [ ] Email SMTP settings tested
- [ ] Payment gateway credentials verified (test mode disabled)
- [ ] Third-party API credentials verified
- [ ] Feature flags configured appropriately

### Database Preparation
- [ ] Database backup created
- [ ] All migrations tested in staging
- [ ] Migration scripts reviewed
- [ ] Rollback scripts prepared
- [ ] Row Level Security (RLS) policies enabled
- [ ] Database indexes created
- [ ] Database connection pool configured
- [ ] Storage buckets created and configured
- [ ] Seed data prepared (if needed)

### Security Configuration
- [ ] SSL/TLS certificate obtained and configured
- [ ] HTTPS enforcement enabled
- [ ] Security headers configured (CSP, HSTS, X-Frame-Options)
- [ ] CORS policies configured
- [ ] Rate limiting enabled
- [ ] CSRF protection enabled
- [ ] Session security configured
- [ ] Audit logging enabled
- [ ] Data encryption enabled
- [ ] API authentication configured
- [ ] Firewall rules configured

### Infrastructure Setup
- [ ] Domain name registered and configured
- [ ] DNS records updated (A, CNAME, TXT)
- [ ] CDN configured
- [ ] Load balancer configured (if applicable)
- [ ] Auto-scaling configured (if applicable)
- [ ] Backup storage configured
- [ ] Log storage configured
- [ ] Monitoring infrastructure ready

### Monitoring & Alerting
- [ ] Error tracking configured (Sentry)
- [ ] Performance monitoring enabled
- [ ] Uptime monitoring configured
- [ ] Log aggregation configured
- [ ] Alert notifications configured (email, Slack)
- [ ] Health check endpoints tested
- [ ] Monitoring dashboards created
- [ ] Alert thresholds configured
- [ ] On-call rotation configured

### Documentation
- [ ] Deployment guide updated
- [ ] API documentation updated
- [ ] User documentation updated
- [ ] Admin documentation updated
- [ ] Runbook created/updated
- [ ] Architecture diagrams updated
- [ ] Change log updated
- [ ] Release notes prepared

### Team Communication
- [ ] Deployment scheduled and communicated
- [ ] Stakeholders notified
- [ ] Maintenance window announced (if applicable)
- [ ] Team members assigned roles
- [ ] Rollback plan communicated
- [ ] Support team briefed

## Deployment Phase

### Pre-Deployment Steps
- [ ] Final backup created
- [ ] Maintenance mode enabled (if applicable)
- [ ] Current deployment tagged in git
- [ ] Deployment start time recorded
- [ ] Team on standby

### Database Migration
- [ ] Database backup verified
- [ ] Migrations applied to production database
- [ ] Migration success verified
- [ ] Data integrity checked
- [ ] Rollback script tested (in staging)

### Application Deployment
- [ ] Application built successfully
- [ ] Build artifacts verified
- [ ] Environment variables loaded
- [ ] Application deployed to production
- [ ] Deployment success confirmed
- [ ] Old version kept for rollback

### Configuration Updates
- [ ] CDN cache cleared (if needed)
- [ ] DNS propagation verified
- [ ] SSL certificate verified
- [ ] Load balancer health checks passing
- [ ] Cron jobs/scheduled tasks updated

## Post-Deployment Phase

### Immediate Verification (0-15 minutes)
- [ ] Application accessible at production URL
- [ ] Health check endpoint responding
- [ ] Homepage loading correctly
- [ ] API endpoints responding
- [ ] Database connections working
- [ ] Authentication working
- [ ] No critical errors in logs
- [ ] SSL certificate valid
- [ ] Response times acceptable

### Functional Testing (15-60 minutes)
- [ ] User login/logout working
- [ ] Product management working
- [ ] Order creation working
- [ ] Inventory updates working
- [ ] Report generation working
- [ ] Email notifications working
- [ ] Payment processing working (if applicable)
- [ ] File uploads working
- [ ] Search functionality working
- [ ] Mobile responsiveness verified

### Performance Verification
- [ ] Page load times < 2 seconds
- [ ] API response times < 500ms
- [ ] Database query performance acceptable
- [ ] Memory usage normal
- [ ] CPU usage normal
- [ ] No memory leaks detected
- [ ] Concurrent user load tested

### Security Verification
- [ ] HTTPS working correctly
- [ ] HTTP redirects to HTTPS
- [ ] Security headers present
- [ ] CORS working correctly
- [ ] Rate limiting working
- [ ] Authentication required for protected routes
- [ ] Authorization working correctly
- [ ] Audit logs being created

### Monitoring Verification
- [ ] Error tracking receiving data
- [ ] Performance metrics being collected
- [ ] Uptime monitoring active
- [ ] Logs being aggregated
- [ ] Alerts configured and tested
- [ ] Dashboards showing data
- [ ] Health checks passing

### Data Verification
- [ ] Existing data intact
- [ ] New data being created correctly
- [ ] Data relationships maintained
- [ ] File uploads working
- [ ] Backups being created
- [ ] Data encryption working

### Integration Verification
- [ ] Payment gateway working
- [ ] Email service working
- [ ] SMS service working (if applicable)
- [ ] Third-party APIs responding
- [ ] Webhooks being received
- [ ] External integrations working

### User Acceptance
- [ ] Key users notified of deployment
- [ ] User acceptance testing completed
- [ ] User feedback collected
- [ ] Known issues documented
- [ ] Support team ready

## Post-Deployment Monitoring (24-48 hours)

### Continuous Monitoring
- [ ] Error rates monitored
- [ ] Performance metrics reviewed
- [ ] User feedback collected
- [ ] Support tickets reviewed
- [ ] Database performance monitored
- [ ] Resource usage monitored
- [ ] Backup success verified

### Issue Resolution
- [ ] Critical issues resolved immediately
- [ ] High-priority issues addressed
- [ ] Medium-priority issues tracked
- [ ] Low-priority issues documented
- [ ] Hotfixes deployed if needed

## Rollback Criteria

Rollback immediately if:
- [ ] Critical functionality broken
- [ ] Data corruption detected
- [ ] Security vulnerability exposed
- [ ] Error rate > 5%
- [ ] Response time > 5 seconds
- [ ] Database connection failures
- [ ] Payment processing failures
- [ ] Data loss detected

## Rollback Procedure

If rollback is needed:
- [ ] Announce rollback to team
- [ ] Stop current deployment
- [ ] Restore previous deployment
- [ ] Restore database backup (if needed)
- [ ] Verify rollback successful
- [ ] Clear CDN cache
- [ ] Notify stakeholders
- [ ] Document issues
- [ ] Schedule post-mortem

## Sign-Off

### Deployment Team
- [ ] DevOps Lead: _________________ Date: _______
- [ ] Backend Lead: ________________ Date: _______
- [ ] Frontend Lead: _______________ Date: _______
- [ ] QA Lead: ____________________ Date: _______

### Stakeholders
- [ ] Product Manager: _____________ Date: _______
- [ ] Technical Lead: ______________ Date: _______
- [ ] Business Owner: ______________ Date: _______

## Notes

### Deployment Details
- **Deployment Date**: _______________
- **Deployment Time**: _______________
- **Deployed By**: _______________
- **Git Commit**: _______________
- **Version**: _______________

### Issues Encountered
_Document any issues encountered during deployment:_

---

### Lessons Learned
_Document lessons learned for future deployments:_

---

### Action Items
_List any follow-up action items:_

---

**Deployment Status**: ⬜ Successful ⬜ Rolled Back ⬜ Partial

**Final Sign-Off**: _________________ Date: _______

---

**Template Version**: 1.0.0
**Last Updated**: 2024
