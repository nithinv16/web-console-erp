#!/bin/bash

# Production Setup Script for DukaaOn ERP System
# This script helps set up the production environment

set -e

echo "=========================================="
echo "DukaaOn ERP - Production Setup"
echo "=========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

print_info() {
    echo -e "${NC}ℹ $1${NC}"
}

# Check if running as root
if [ "$EUID" -eq 0 ]; then 
    print_error "Please do not run this script as root"
    exit 1
fi

# Check Node.js version
print_info "Checking Node.js version..."
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    print_error "Node.js version 18 or higher is required. Current version: $(node -v)"
    exit 1
fi
print_success "Node.js version: $(node -v)"

# Check npm version
print_info "Checking npm version..."
npm -v > /dev/null 2>&1
if [ $? -eq 0 ]; then
    print_success "npm version: $(npm -v)"
else
    print_error "npm is not installed"
    exit 1
fi

# Check if .env.production exists
print_info "Checking environment configuration..."
if [ ! -f ".env.production" ]; then
    print_warning ".env.production not found"
    echo ""
    read -p "Would you like to create it from .env.production.example? (y/n) " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        cp .env.production.example .env.production
        print_success "Created .env.production from example"
        print_warning "Please edit .env.production with your actual values before continuing"
        exit 0
    else
        print_error "Cannot proceed without .env.production"
        exit 1
    fi
else
    print_success ".env.production found"
fi

# Load environment variables
export $(cat .env.production | grep -v '^#' | xargs)

# Validate required environment variables
print_info "Validating environment variables..."
REQUIRED_VARS=(
    "NEXT_PUBLIC_SUPABASE_URL"
    "NEXT_PUBLIC_SUPABASE_ANON_KEY"
    "SUPABASE_SERVICE_ROLE_KEY"
    "NEXT_PUBLIC_APP_URL"
    "NEXTAUTH_SECRET"
)

MISSING_VARS=()
for var in "${REQUIRED_VARS[@]}"; do
    if [ -z "${!var}" ]; then
        MISSING_VARS+=("$var")
    fi
done

if [ ${#MISSING_VARS[@]} -gt 0 ]; then
    print_error "Missing required environment variables:"
    for var in "${MISSING_VARS[@]}"; do
        echo "  - $var"
    done
    exit 1
fi
print_success "All required environment variables are set"

# Install dependencies
print_info "Installing dependencies..."
npm ci --production=false
if [ $? -eq 0 ]; then
    print_success "Dependencies installed"
else
    print_error "Failed to install dependencies"
    exit 1
fi

# Run type checking
print_info "Running TypeScript type checking..."
npm run type-check
if [ $? -eq 0 ]; then
    print_success "Type checking passed"
else
    print_error "Type checking failed"
    exit 1
fi

# Run linting
print_info "Running ESLint..."
npm run lint
if [ $? -eq 0 ]; then
    print_success "Linting passed"
else
    print_warning "Linting found issues (non-blocking)"
fi

# Run tests
print_info "Running tests..."
npm test -- --run
if [ $? -eq 0 ]; then
    print_success "Tests passed"
else
    print_error "Tests failed"
    read -p "Continue anyway? (y/n) " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Build application
print_info "Building application..."
npm run build
if [ $? -eq 0 ]; then
    print_success "Build completed successfully"
else
    print_error "Build failed"
    exit 1
fi

# Check build output
if [ -d ".next" ]; then
    print_success "Build output directory exists"
    BUILD_SIZE=$(du -sh .next | cut -f1)
    print_info "Build size: $BUILD_SIZE"
else
    print_error "Build output directory not found"
    exit 1
fi

# Database migration check
print_info "Checking database migrations..."
echo ""
print_warning "Please ensure all database migrations have been applied to production database"
print_info "Run migrations manually via Supabase SQL Editor or CLI"
echo ""
read -p "Have all migrations been applied? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    print_error "Please apply migrations before deploying"
    exit 1
fi

# Security checklist
echo ""
print_info "Security Checklist:"
echo "  1. HTTPS enabled"
echo "  2. Environment variables secured"
echo "  3. API keys rotated"
echo "  4. RLS policies enabled"
echo "  5. CORS configured"
echo "  6. Rate limiting enabled"
echo "  7. Security headers configured"
echo "  8. Dependencies updated"
echo "  9. Secrets not in code"
echo "  10. Audit logging enabled"
echo ""
read -p "Have you completed the security checklist? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    print_warning "Please complete security checklist before deploying"
    exit 1
fi

# Backup reminder
echo ""
print_warning "IMPORTANT: Create a backup before deploying!"
print_info "Backup checklist:"
echo "  - Database backup created"
echo "  - Current deployment tagged in git"
echo "  - Environment variables backed up"
echo "  - Configuration files backed up"
echo ""
read -p "Have you created backups? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    print_warning "Please create backups before deploying"
    exit 1
fi

# Final confirmation
echo ""
print_info "=========================================="
print_info "Ready to deploy to production!"
print_info "=========================================="
echo ""
print_info "Deployment target: $NEXT_PUBLIC_APP_URL"
print_info "Node environment: production"
echo ""
read -p "Proceed with deployment? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    print_info "Deployment cancelled"
    exit 0
fi

# Deploy based on platform
echo ""
print_info "Select deployment platform:"
echo "  1. Vercel (Recommended)"
echo "  2. Docker"
echo "  3. PM2"
echo "  4. Manual"
echo ""
read -p "Enter choice (1-4): " -n 1 -r
echo ""

case $REPLY in
    1)
        print_info "Deploying to Vercel..."
        if command -v vercel &> /dev/null; then
            vercel --prod
            print_success "Deployed to Vercel"
        else
            print_error "Vercel CLI not installed. Install with: npm i -g vercel"
            exit 1
        fi
        ;;
    2)
        print_info "Building Docker image..."
        docker build -t dukaon-erp:latest .
        print_success "Docker image built"
        print_info "Run with: docker run -p 3000:3000 --env-file .env.production dukaon-erp:latest"
        ;;
    3)
        print_info "Starting with PM2..."
        if command -v pm2 &> /dev/null; then
            pm2 start npm --name "dukaon-erp" -- start
            pm2 save
            print_success "Started with PM2"
        else
            print_error "PM2 not installed. Install with: npm i -g pm2"
            exit 1
        fi
        ;;
    4)
        print_info "Manual deployment selected"
        print_info "Run: npm start"
        ;;
    *)
        print_error "Invalid choice"
        exit 1
        ;;
esac

# Post-deployment checks
echo ""
print_info "=========================================="
print_info "Post-Deployment Checklist"
print_info "=========================================="
echo ""
echo "  1. Verify application is accessible"
echo "  2. Test critical workflows"
echo "  3. Check error logs"
echo "  4. Monitor performance metrics"
echo "  5. Verify database connections"
echo "  6. Test authentication"
echo "  7. Verify API endpoints"
echo "  8. Check email notifications"
echo "  9. Test payment processing"
echo "  10. Monitor user feedback"
echo ""

print_success "Production setup completed!"
print_info "Monitor your application at: $NEXT_PUBLIC_APP_URL"
echo ""
