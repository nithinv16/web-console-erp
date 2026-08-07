#!/bin/bash

# Production Health Check Script
# Monitors the health of the production deployment

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Configuration
APP_URL="${NEXT_PUBLIC_APP_URL:-http://localhost:3000}"
TIMEOUT=10
TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')

echo "=========================================="
echo "Production Health Check"
echo "Time: $TIMESTAMP"
echo "=========================================="
echo ""

# Function to check HTTP endpoint
check_endpoint() {
    local url=$1
    local name=$2
    local expected_status=${3:-200}
    
    echo -n "Checking $name... "
    
    response=$(curl -s -o /dev/null -w "%{http_code}" --max-time $TIMEOUT "$url" 2>/dev/null)
    
    if [ "$response" -eq "$expected_status" ]; then
        echo -e "${GREEN}✓ OK${NC} (HTTP $response)"
        return 0
    else
        echo -e "${RED}✗ FAILED${NC} (HTTP $response, expected $expected_status)"
        return 1
    fi
}

# Function to check JSON response
check_json_endpoint() {
    local url=$1
    local name=$2
    local expected_field=$3
    
    echo -n "Checking $name... "
    
    response=$(curl -s --max-time $TIMEOUT "$url" 2>/dev/null)
    
    if echo "$response" | jq -e ".$expected_field" > /dev/null 2>&1; then
        echo -e "${GREEN}✓ OK${NC}"
        return 0
    else
        echo -e "${RED}✗ FAILED${NC}"
        echo "Response: $response"
        return 1
    fi
}

# Initialize counters
TOTAL_CHECKS=0
PASSED_CHECKS=0
FAILED_CHECKS=0

# Health Check
echo "=== Application Health ==="
if check_endpoint "$APP_URL/api/health" "Health Endpoint"; then
    ((PASSED_CHECKS++))
else
    ((FAILED_CHECKS++))
fi
((TOTAL_CHECKS++))

# Homepage
if check_endpoint "$APP_URL" "Homepage"; then
    ((PASSED_CHECKS++))
else
    ((FAILED_CHECKS++))
fi
((TOTAL_CHECKS++))

# API Endpoints
echo ""
echo "=== API Endpoints ==="

if check_endpoint "$APP_URL/api/v1/products" "Products API" 401; then
    ((PASSED_CHECKS++))
else
    ((FAILED_CHECKS++))
fi
((TOTAL_CHECKS++))

if check_endpoint "$APP_URL/api/v1/orders" "Orders API" 401; then
    ((PASSED_CHECKS++))
else
    ((FAILED_CHECKS++))
fi
((TOTAL_CHECKS++))

if check_endpoint "$APP_URL/api/v1/inventory" "Inventory API" 401; then
    ((PASSED_CHECKS++))
else
    ((FAILED_CHECKS++))
fi
((TOTAL_CHECKS++))

# Static Assets
echo ""
echo "=== Static Assets ==="

if check_endpoint "$APP_URL/manifest.json" "PWA Manifest"; then
    ((PASSED_CHECKS++))
else
    ((FAILED_CHECKS++))
fi
((TOTAL_CHECKS++))

# Database Connection (via health endpoint)
echo ""
echo "=== Database Connection ==="
echo -n "Checking database connectivity... "

health_response=$(curl -s --max-time $TIMEOUT "$APP_URL/api/health" 2>/dev/null)

if echo "$health_response" | jq -e '.database == "connected"' > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Connected${NC}"
    ((PASSED_CHECKS++))
else
    echo -e "${RED}✗ Disconnected${NC}"
    ((FAILED_CHECKS++))
fi
((TOTAL_CHECKS++))

# SSL Certificate Check
echo ""
echo "=== SSL Certificate ==="
if [[ $APP_URL == https://* ]]; then
    echo -n "Checking SSL certificate... "
    
    domain=$(echo "$APP_URL" | sed -e 's|^https://||' -e 's|/.*||')
    expiry=$(echo | openssl s_client -servername "$domain" -connect "$domain:443" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
    
    if [ -n "$expiry" ]; then
        expiry_epoch=$(date -d "$expiry" +%s 2>/dev/null || date -j -f "%b %d %H:%M:%S %Y %Z" "$expiry" +%s 2>/dev/null)
        current_epoch=$(date +%s)
        days_until_expiry=$(( ($expiry_epoch - $current_epoch) / 86400 ))
        
        if [ $days_until_expiry -gt 30 ]; then
            echo -e "${GREEN}✓ Valid${NC} (expires in $days_until_expiry days)"
            ((PASSED_CHECKS++))
        elif [ $days_until_expiry -gt 0 ]; then
            echo -e "${YELLOW}⚠ Expiring Soon${NC} (expires in $days_until_expiry days)"
            ((PASSED_CHECKS++))
        else
            echo -e "${RED}✗ Expired${NC}"
            ((FAILED_CHECKS++))
        fi
    else
        echo -e "${RED}✗ Could not check${NC}"
        ((FAILED_CHECKS++))
    fi
    ((TOTAL_CHECKS++))
else
    echo -e "${YELLOW}⚠ Not using HTTPS${NC}"
fi

# Response Time Check
echo ""
echo "=== Performance ==="
echo -n "Checking response time... "

start_time=$(date +%s%N)
curl -s -o /dev/null --max-time $TIMEOUT "$APP_URL" 2>/dev/null
end_time=$(date +%s%N)

response_time=$(( ($end_time - $start_time) / 1000000 ))

if [ $response_time -lt 2000 ]; then
    echo -e "${GREEN}✓ Fast${NC} (${response_time}ms)"
    ((PASSED_CHECKS++))
elif [ $response_time -lt 5000 ]; then
    echo -e "${YELLOW}⚠ Acceptable${NC} (${response_time}ms)"
    ((PASSED_CHECKS++))
else
    echo -e "${RED}✗ Slow${NC} (${response_time}ms)"
    ((FAILED_CHECKS++))
fi
((TOTAL_CHECKS++))

# DNS Check
echo ""
echo "=== DNS Resolution ==="
echo -n "Checking DNS resolution... "

domain=$(echo "$APP_URL" | sed -e 's|^https\?://||' -e 's|/.*||')
if nslookup "$domain" > /dev/null 2>&1; then
    ip=$(nslookup "$domain" | grep -A1 "Name:" | grep "Address:" | awk '{print $2}' | head -1)
    echo -e "${GREEN}✓ Resolved${NC} ($ip)"
    ((PASSED_CHECKS++))
else
    echo -e "${RED}✗ Failed${NC}"
    ((FAILED_CHECKS++))
fi
((TOTAL_CHECKS++))

# Summary
echo ""
echo "=========================================="
echo "Health Check Summary"
echo "=========================================="
echo "Total Checks: $TOTAL_CHECKS"
echo -e "Passed: ${GREEN}$PASSED_CHECKS${NC}"
echo -e "Failed: ${RED}$FAILED_CHECKS${NC}"

success_rate=$(( $PASSED_CHECKS * 100 / $TOTAL_CHECKS ))
echo "Success Rate: $success_rate%"
echo ""

if [ $FAILED_CHECKS -eq 0 ]; then
    echo -e "${GREEN}✓ All checks passed!${NC}"
    exit 0
elif [ $success_rate -ge 80 ]; then
    echo -e "${YELLOW}⚠ Some checks failed, but system is mostly operational${NC}"
    exit 0
else
    echo -e "${RED}✗ Critical issues detected!${NC}"
    exit 1
fi
