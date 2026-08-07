#!/bin/bash

# Security Headers Testing Script
# Tests that security headers are properly configured and deprecated headers are removed

echo "================================"
echo "Security Headers Testing Script"
echo "================================"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Test URL (default to localhost)
TEST_URL="${1:-http://localhost:3000}"

echo "Testing URL: $TEST_URL"
echo ""

# Function to test header presence
test_header_present() {
    local header_name=$1
    local expected=$2
    
    if curl -s -I "$TEST_URL" | grep -i "^$header_name:" > /dev/null; then
        if [ "$expected" = "present" ]; then
            echo -e "${GREEN}✓${NC} $header_name: Present (Expected)"
        else
            echo -e "${RED}✗${NC} $header_name: Present (Should be removed)"
            return 1
        fi
    else
        if [ "$expected" = "absent" ]; then
            echo -e "${GREEN}✓${NC} $header_name: Absent (Expected)"
        else
            echo -e "${RED}✗${NC} $header_name: Absent (Should be present)"
            return 1
        fi
    fi
    return 0
}

# Function to test header value
test_header_value() {
    local header_name=$1
    local expected_pattern=$2
    
    local value=$(curl -s -I "$TEST_URL" | grep -i "^$header_name:" | cut -d' ' -f2-)
    
    if [ -z "$value" ]; then
        echo -e "${RED}✗${NC} $header_name: Not found"
        return 1
    fi
    
    if echo "$value" | grep -q "$expected_pattern"; then
        echo -e "${GREEN}✓${NC} $header_name: Contains expected value"
        return 0
    else
        echo -e "${YELLOW}⚠${NC} $header_name: Value may not match expected pattern"
        echo "   Found: $value"
        return 1
    fi
}

echo "Testing Essential Security Headers (Should be present):"
echo "--------------------------------------------------------"
test_header_present "Content-Security-Policy" "present"
test_header_present "Strict-Transport-Security" "present"
test_header_present "X-Frame-Options" "present"
test_header_present "X-Content-Type-Options" "present"
test_header_present "Referrer-Policy" "present"
test_header_present "Permissions-Policy" "present"

echo ""
echo "Testing Deprecated Headers (Should be absent):"
echo "-----------------------------------------------"
test_header_present "X-XSS-Protection" "absent"
test_header_present "X-Powered-By" "absent"

echo ""
echo "Testing Header Values:"
echo "----------------------"
test_header_value "X-Content-Type-Options" "nosniff"
test_header_value "X-Frame-Options" "SAMEORIGIN"
test_header_value "Strict-Transport-Security" "max-age"

echo ""
echo "Full Header Output:"
echo "-------------------"
curl -s -I "$TEST_URL" | grep -E "^(Content-Security-Policy|Strict-Transport-Security|X-Frame-Options|X-Content-Type-Options|Referrer-Policy|Permissions-Policy|X-XSS-Protection|X-Powered-By):"

echo ""
echo "================================"
echo "Testing Complete"
echo "================================"
