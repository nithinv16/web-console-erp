#!/bin/bash

# Monitoring and Alerting Setup Script
# Configures monitoring tools for production environment

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo "=========================================="
echo "Production Monitoring Setup"
echo "=========================================="
echo ""

# Check if .env.production exists
if [ ! -f ".env.production" ]; then
    echo -e "${RED}✗ .env.production not found${NC}"
    exit 1
fi

# Load environment variables
export $(cat .env.production | grep -v '^#' | xargs)

# Function to check if a service is configured
check_service() {
    local service_name=$1
    local env_var=$2
    
    echo -n "Checking $service_name configuration... "
    if [ -n "${!env_var}" ]; then
        echo -e "${GREEN}✓ Configured${NC}"
        return 0
    else
        echo -e "${YELLOW}⚠ Not configured${NC}"
        return 1
    fi
}

# Sentry Setup
echo "=== Error Tracking (Sentry) ==="
if check_service "Sentry" "SENTRY_DSN"; then
    echo "Sentry is configured for error tracking"
    echo "Dashboard: https://sentry.io/organizations/${SENTRY_ORG}/projects/${SENTRY_PROJECT}/"
else
    echo ""
    echo "To set up Sentry:"
    echo "1. Create account at https://sentry.io"
    echo "2. Create new project"
    echo "3. Add SENTRY_DSN to .env.production"
    echo "4. Run: npx @sentry/wizard -i nextjs"
fi
echo ""

# Vercel Analytics
echo "=== Application Analytics (Vercel) ==="
echo "Vercel Analytics is automatically enabled for Vercel deployments"
echo "Dashboard: https://vercel.com/dashboard/analytics"
echo ""

# Google Analytics
echo "=== Web Analytics (Google Analytics) ==="
if check_service "Google Analytics" "NEXT_PUBLIC_GA_ID"; then
    echo "Google Analytics is configured"
    echo "Dashboard: https://analytics.google.com"
else
    echo ""
    echo "To set up Google Analytics:"
    echo "1. Create account at https://analytics.google.com"
    echo "2. Create new property"
    echo "3. Add NEXT_PUBLIC_GA_ID to .env.production"
fi
echo ""

# Performance Monitoring
echo "=== Performance Monitoring ==="
if [ "$ENABLE_PERFORMANCE_MONITORING" = "true" ]; then
    echo -e "${GREEN}✓ Performance monitoring enabled${NC}"
    echo "Metrics being tracked:"
    echo "  - Page load times"
    echo "  - API response times"
    echo "  - Database query performance"
    echo "  - Memory usage"
else
    echo -e "${YELLOW}⚠ Performance monitoring disabled${NC}"
    echo "Enable by setting ENABLE_PERFORMANCE_MONITORING=true"
fi
echo ""

# Supabase Monitoring
echo "=== Database Monitoring (Supabase) ==="
echo "Monitor your database at:"
echo "  Dashboard: https://app.supabase.com/project/_/settings/database"
echo ""
echo "Key metrics to monitor:"
echo "  - Connection pool usage"
echo "  - Query performance"
echo "  - Storage usage"
echo "  - API requests"
echo ""

# Uptime Monitoring
echo "=== Uptime Monitoring ==="
echo "Recommended uptime monitoring services:"
echo "  - UptimeRobot (https://uptimerobot.com)"
echo "  - Pingdom (https://www.pingdom.com)"
echo "  - StatusCake (https://www.statuscake.com)"
echo ""
echo "Configure monitoring for:"
echo "  - Homepage: ${NEXT_PUBLIC_APP_URL}"
echo "  - Health endpoint: ${NEXT_PUBLIC_APP_URL}/api/health"
echo "  - API endpoint: ${NEXT_PUBLIC_APP_URL}/api/v1/products"
echo ""

# Log Management
echo "=== Log Management ==="
echo "Logs are available in:"
echo "  - Vercel: https://vercel.com/dashboard/deployments"
echo "  - Docker: docker logs dukaon-erp-app"
echo "  - PM2: pm2 logs dukaon-erp"
echo ""
echo "Consider using a log aggregation service:"
echo "  - Logtail (https://logtail.com)"
echo "  - Papertrail (https://papertrailapp.com)"
echo "  - Datadog (https://www.datadoghq.com)"
echo ""

# Alerting Setup
echo "=== Alerting Configuration ==="
echo "Configure alerts for:"
echo "  ✓ Error rate > 1%"
echo "  ✓ Response time > 2 seconds"
echo "  ✓ CPU usage > 80%"
echo "  ✓ Memory usage > 80%"
echo "  ✓ Disk usage > 90%"
echo "  ✓ SSL certificate expiring < 30 days"
echo "  ✓ Database connection failures"
echo "  ✓ API rate limit exceeded"
echo ""

# Slack Integration
echo "=== Slack Notifications ==="
if check_service "Slack" "SLACK_WEBHOOK_URL"; then
    echo "Slack notifications configured"
    echo "Test notification:"
    echo '  curl -X POST $SLACK_WEBHOOK_URL -H "Content-Type: application/json" -d '"'"'{"text":"Test notification from DukaaOn ERP"}'"'"''
else
    echo ""
    echo "To set up Slack notifications:"
    echo "1. Create Slack webhook at https://api.slack.com/messaging/webhooks"
    echo "2. Add SLACK_WEBHOOK_URL to .env.production"
fi
echo ""

# Create monitoring dashboard script
echo "=== Creating Monitoring Dashboard Script ==="
cat > scripts/monitoring-dashboard.sh << 'EOF'
#!/bin/bash

# Simple monitoring dashboard
# Run with: watch -n 5 ./scripts/monitoring-dashboard.sh

clear
echo "=========================================="
echo "DukaaOn ERP - Monitoring Dashboard"
echo "Time: $(date '+%Y-%m-%d %H:%M:%S')"
echo "=========================================="
echo ""

# Application Status
echo "=== Application Status ==="
if curl -s --max-time 5 ${NEXT_PUBLIC_APP_URL}/api/health > /dev/null 2>&1; then
    echo "✓ Application: Online"
else
    echo "✗ Application: Offline"
fi

# Response Time
echo ""
echo "=== Response Time ==="
start=$(date +%s%N)
curl -s -o /dev/null ${NEXT_PUBLIC_APP_URL}
end=$(date +%s%N)
response_time=$(( ($end - $start) / 1000000 ))
echo "Homepage: ${response_time}ms"

# System Resources (if running locally)
if command -v docker &> /dev/null; then
    echo ""
    echo "=== Docker Container Stats ==="
    docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}" dukaon-erp-app 2>/dev/null || echo "Container not running"
fi

# Recent Errors (if using PM2)
if command -v pm2 &> /dev/null; then
    echo ""
    echo "=== Recent Errors (Last 5) ==="
    pm2 logs dukaon-erp --err --lines 5 --nostream 2>/dev/null || echo "PM2 not running"
fi

echo ""
echo "=========================================="
EOF

chmod +x scripts/monitoring-dashboard.sh
echo -e "${GREEN}✓ Created monitoring dashboard script${NC}"
echo "Run with: watch -n 5 ./scripts/monitoring-dashboard.sh"
echo ""

# Create alerting script
echo "=== Creating Alert Script ==="
cat > scripts/send-alert.sh << 'EOF'
#!/bin/bash

# Send alert notification
# Usage: ./scripts/send-alert.sh "Alert message" "severity"

MESSAGE=$1
SEVERITY=${2:-"warning"}

# Load environment
if [ -f ".env.production" ]; then
    export $(cat .env.production | grep -v '^#' | xargs)
fi

# Send to Slack
if [ -n "$SLACK_WEBHOOK_URL" ]; then
    curl -X POST $SLACK_WEBHOOK_URL \
        -H "Content-Type: application/json" \
        -d "{\"text\":\"[$SEVERITY] $MESSAGE\"}"
fi

# Send email (if configured)
if [ -n "$SMTP_HOST" ]; then
    echo "$MESSAGE" | mail -s "[$SEVERITY] DukaaOn ERP Alert" admin@yourdomain.com
fi

# Log to file
echo "[$(date)] [$SEVERITY] $MESSAGE" >> logs/alerts.log
EOF

chmod +x scripts/send-alert.sh
echo -e "${GREEN}✓ Created alert script${NC}"
echo "Usage: ./scripts/send-alert.sh 'Alert message' 'severity'"
echo ""

# Summary
echo "=========================================="
echo "Monitoring Setup Summary"
echo "=========================================="
echo ""
echo "Configured services:"
[ -n "$SENTRY_DSN" ] && echo "  ✓ Sentry (Error Tracking)"
[ -n "$NEXT_PUBLIC_GA_ID" ] && echo "  ✓ Google Analytics"
[ "$ENABLE_PERFORMANCE_MONITORING" = "true" ] && echo "  ✓ Performance Monitoring"
[ -n "$SLACK_WEBHOOK_URL" ] && echo "  ✓ Slack Notifications"
echo ""
echo "Next steps:"
echo "  1. Set up uptime monitoring"
echo "  2. Configure alerting thresholds"
echo "  3. Test alert notifications"
echo "  4. Review monitoring dashboards daily"
echo "  5. Set up log aggregation"
echo ""
echo -e "${GREEN}✓ Monitoring setup completed!${NC}"
echo ""
