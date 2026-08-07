#!/bin/bash

# Post-Deployment Monitoring Setup Script
# Sets up the monitoring system for production use

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo "=========================================="
echo "Post-Deployment Monitoring Setup"
echo "=========================================="
echo ""

# Check if .env.production exists
if [ ! -f ".env.production" ]; then
    echo -e "${YELLOW}⚠ .env.production not found, creating from example...${NC}"
    if [ -f ".env.production.example" ]; then
        cp .env.production.example .env.production
        echo -e "${GREEN}✓ Created .env.production${NC}"
    else
        echo -e "${RED}✗ .env.production.example not found${NC}"
        exit 1
    fi
fi

# Step 1: Database Migration
echo "=== Step 1: Database Migration ==="
echo "Applying post-deployment monitoring migration..."

if command -v supabase &> /dev/null; then
    echo "Using Supabase CLI..."
    supabase db push
    echo -e "${GREEN}✓ Migration applied via Supabase CLI${NC}"
elif command -v psql &> /dev/null; then
    echo "Using psql..."
    read -p "Enter database host: " DB_HOST
    read -p "Enter database name: " DB_NAME
    read -p "Enter database user: " DB_USER
    
    psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -f sql/post_deployment_monitoring_migration.sql
    echo -e "${GREEN}✓ Migration applied via psql${NC}"
else
    echo -e "${YELLOW}⚠ Neither supabase nor psql found${NC}"
    echo "Please apply the migration manually:"
    echo "  sql/post_deployment_monitoring_migration.sql"
fi
echo ""

# Step 2: Environment Configuration
echo "=== Step 2: Environment Configuration ==="
echo "Configuring monitoring settings..."

# Check if monitoring is enabled
if ! grep -q "ENABLE_PERFORMANCE_MONITORING" .env.production; then
    echo "" >> .env.production
    echo "# Monitoring Configuration" >> .env.production
    echo "ENABLE_PERFORMANCE_MONITORING=true" >> .env.production
    echo "ENABLE_ERROR_TRACKING=true" >> .env.production
    echo "ENABLE_USER_ADOPTION_TRACKING=true" >> .env.production
    echo -e "${GREEN}✓ Added monitoring configuration${NC}"
else
    echo -e "${BLUE}ℹ Monitoring configuration already exists${NC}"
fi

# Check alert configuration
if ! grep -q "ERROR_RATE_WARNING_THRESHOLD" .env.production; then
    echo "" >> .env.production
    echo "# Alert Thresholds" >> .env.production
    echo "ERROR_RATE_WARNING_THRESHOLD=2" >> .env.production
    echo "ERROR_RATE_CRITICAL_THRESHOLD=5" >> .env.production
    echo "RESPONSE_TIME_WARNING_THRESHOLD=1000" >> .env.production
    echo "RESPONSE_TIME_CRITICAL_THRESHOLD=2000" >> .env.production
    echo -e "${GREEN}✓ Added alert thresholds${NC}"
else
    echo -e "${BLUE}ℹ Alert thresholds already configured${NC}"
fi
echo ""

# Step 3: Create Monitoring Directories
echo "=== Step 3: Create Monitoring Directories ==="
mkdir -p logs/monitoring
mkdir -p logs/alerts
echo -e "${GREEN}✓ Created monitoring directories${NC}"
echo ""

# Step 4: Set Up Automated Health Checks
echo "=== Step 4: Set Up Automated Health Checks ==="
echo "Creating health check cron job..."

# Check if cron is available
if command -v crontab &> /dev/null; then
    # Create cron job for health checks (every 5 minutes)
    CRON_JOB="*/5 * * * * cd $(pwd) && ./scripts/production-health-check.sh >> logs/monitoring/health-check.log 2>&1"
    
    # Check if cron job already exists
    if crontab -l 2>/dev/null | grep -q "production-health-check.sh"; then
        echo -e "${BLUE}ℹ Health check cron job already exists${NC}"
    else
        (crontab -l 2>/dev/null; echo "$CRON_JOB") | crontab -
        echo -e "${GREEN}✓ Added health check cron job (runs every 5 minutes)${NC}"
    fi
else
    echo -e "${YELLOW}⚠ crontab not available${NC}"
    echo "Please set up automated health checks manually"
fi
echo ""

# Step 5: Create Monitoring Scripts
echo "=== Step 5: Create Monitoring Scripts ==="

# Create daily monitoring report script
cat > scripts/daily-monitoring-report.sh << 'EOF'
#!/bin/bash

# Daily Monitoring Report
# Generates a daily summary of monitoring metrics

DATE=$(date '+%Y-%m-%d')
REPORT_FILE="logs/monitoring/daily-report-$DATE.txt"

echo "Daily Monitoring Report - $DATE" > $REPORT_FILE
echo "======================================" >> $REPORT_FILE
echo "" >> $REPORT_FILE

# Run health check
echo "=== System Health ===" >> $REPORT_FILE
./scripts/production-health-check.sh >> $REPORT_FILE 2>&1
echo "" >> $REPORT_FILE

# TODO: Add database queries for metrics
echo "=== Error Summary ===" >> $REPORT_FILE
echo "Check dashboard at /monitoring/dashboard" >> $REPORT_FILE
echo "" >> $REPORT_FILE

echo "=== User Adoption ===" >> $REPORT_FILE
echo "Check dashboard at /monitoring/dashboard" >> $REPORT_FILE
echo "" >> $REPORT_FILE

echo "Report generated: $REPORT_FILE"
EOF

chmod +x scripts/daily-monitoring-report.sh
echo -e "${GREEN}✓ Created daily monitoring report script${NC}"

# Create alert test script
cat > scripts/test-monitoring-alerts.sh << 'EOF'
#!/bin/bash

# Test Monitoring Alerts
# Tests the monitoring alert system

echo "Testing monitoring alerts..."

# Test error logging
echo "1. Testing error logging..."
curl -X POST http://localhost:3000/api/monitoring/test-error \
  -H "Content-Type: application/json" \
  -d '{"test": true}'

# Test health check
echo "2. Testing health check..."
curl http://localhost:3000/api/health

# Test performance metric
echo "3. Testing performance metric..."
curl http://localhost:3000/api/monitoring/test-performance

echo ""
echo "Check the monitoring dashboard to verify alerts"
EOF

chmod +x scripts/test-monitoring-alerts.sh
echo -e "${GREEN}✓ Created alert test script${NC}"
echo ""

# Step 6: Verify Installation
echo "=== Step 6: Verify Installation ==="
echo "Checking monitoring setup..."

# Check if migration was applied
echo -n "Database tables... "
if command -v psql &> /dev/null; then
    # Would need database credentials to check
    echo -e "${BLUE}ℹ Manual verification required${NC}"
else
    echo -e "${BLUE}ℹ Manual verification required${NC}"
fi

# Check if scripts are executable
echo -n "Monitoring scripts... "
if [ -x "scripts/production-health-check.sh" ] && [ -x "scripts/daily-monitoring-report.sh" ]; then
    echo -e "${GREEN}✓ Executable${NC}"
else
    echo -e "${RED}✗ Not executable${NC}"
fi

# Check if directories exist
echo -n "Log directories... "
if [ -d "logs/monitoring" ] && [ -d "logs/alerts" ]; then
    echo -e "${GREEN}✓ Created${NC}"
else
    echo -e "${RED}✗ Missing${NC}"
fi
echo ""

# Step 7: Next Steps
echo "=========================================="
echo "Setup Complete!"
echo "=========================================="
echo ""
echo "Next steps:"
echo "  1. Review .env.production configuration"
echo "  2. Configure alert notifications (Slack, email)"
echo "  3. Access monitoring dashboard at /monitoring/dashboard"
echo "  4. Submit test feedback at /monitoring/feedback"
echo "  5. Run health check: ./scripts/production-health-check.sh"
echo "  6. Test alerts: ./scripts/test-monitoring-alerts.sh"
echo "  7. Review daily reports in logs/monitoring/"
echo ""
echo "Documentation:"
echo "  - Quick Start: POST_DEPLOYMENT_MONITORING_QUICK_START.md"
echo "  - Service README: lib/services/POST_DEPLOYMENT_MONITORING_README.md"
echo "  - Completion Summary: TASK_112_COMPLETION_SUMMARY.md"
echo ""
echo -e "${GREEN}✓ Post-deployment monitoring is ready!${NC}"
echo ""

# Optional: Open documentation
read -p "Open quick start guide? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    if command -v xdg-open &> /dev/null; then
        xdg-open POST_DEPLOYMENT_MONITORING_QUICK_START.md
    elif command -v open &> /dev/null; then
        open POST_DEPLOYMENT_MONITORING_QUICK_START.md
    else
        echo "Please open POST_DEPLOYMENT_MONITORING_QUICK_START.md manually"
    fi
fi
