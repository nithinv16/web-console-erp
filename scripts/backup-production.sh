#!/bin/bash

# Production Backup Script
# Creates backups of database, environment, and configuration

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Configuration
BACKUP_DIR="./backups"
TIMESTAMP=$(date '+%Y%m%d_%H%M%S')
BACKUP_NAME="erp_backup_$TIMESTAMP"
RETENTION_DAYS=30

echo "=========================================="
echo "Production Backup Script"
echo "Time: $(date '+%Y-%m-%d %H:%M:%S')"
echo "=========================================="
echo ""

# Create backup directory
mkdir -p "$BACKUP_DIR"

# Create backup subdirectory
BACKUP_PATH="$BACKUP_DIR/$BACKUP_NAME"
mkdir -p "$BACKUP_PATH"

echo "Backup location: $BACKUP_PATH"
echo ""

# Backup environment variables
echo -n "Backing up environment variables... "
if [ -f ".env.production" ]; then
    cp .env.production "$BACKUP_PATH/env.production.backup"
    echo -e "${GREEN}✓${NC}"
else
    echo -e "${YELLOW}⚠ .env.production not found${NC}"
fi

# Backup configuration files
echo -n "Backing up configuration files... "
CONFIG_FILES=(
    "next.config.js"
    "package.json"
    "package-lock.json"
    "tsconfig.json"
    ".gitignore"
)

for file in "${CONFIG_FILES[@]}"; do
    if [ -f "$file" ]; then
        cp "$file" "$BACKUP_PATH/"
    fi
done
echo -e "${GREEN}✓${NC}"

# Backup Supabase configuration
echo -n "Backing up Supabase configuration... "
if [ -d "supabase" ]; then
    cp -r supabase "$BACKUP_PATH/"
    echo -e "${GREEN}✓${NC}"
else
    echo -e "${YELLOW}⚠ supabase directory not found${NC}"
fi

# Export database schema
echo -n "Exporting database schema... "
if command -v supabase &> /dev/null; then
    if [ -f ".env.production" ]; then
        export $(cat .env.production | grep -v '^#' | xargs)
        
        # Note: This requires Supabase CLI to be linked to the project
        supabase db dump --schema public > "$BACKUP_PATH/schema.sql" 2>/dev/null || \
            echo -e "${YELLOW}⚠ Could not export schema (ensure Supabase CLI is linked)${NC}"
        
        if [ -f "$BACKUP_PATH/schema.sql" ]; then
            echo -e "${GREEN}✓${NC}"
        fi
    else
        echo -e "${YELLOW}⚠ .env.production not found${NC}"
    fi
else
    echo -e "${YELLOW}⚠ Supabase CLI not installed${NC}"
fi

# Backup SQL migrations
echo -n "Backing up SQL migrations... "
if [ -d "sql" ]; then
    cp -r sql "$BACKUP_PATH/"
    echo -e "${GREEN}✓${NC}"
else
    echo -e "${YELLOW}⚠ sql directory not found${NC}"
fi

# Backup custom scripts
echo -n "Backing up scripts... "
if [ -d "scripts" ]; then
    cp -r scripts "$BACKUP_PATH/"
    echo -e "${GREEN}✓${NC}"
else
    echo -e "${YELLOW}⚠ scripts directory not found${NC}"
fi

# Create backup metadata
echo -n "Creating backup metadata... "
cat > "$BACKUP_PATH/backup_info.txt" << EOF
Backup Information
==================
Timestamp: $(date '+%Y-%m-%d %H:%M:%S')
Hostname: $(hostname)
User: $(whoami)
Node Version: $(node -v)
npm Version: $(npm -v)
Git Branch: $(git branch --show-current 2>/dev/null || echo "N/A")
Git Commit: $(git rev-parse HEAD 2>/dev/null || echo "N/A")
Application URL: ${NEXT_PUBLIC_APP_URL:-"N/A"}

Backup Contents:
- Environment variables
- Configuration files
- Database schema
- SQL migrations
- Custom scripts
EOF
echo -e "${GREEN}✓${NC}"

# Compress backup
echo -n "Compressing backup... "
cd "$BACKUP_DIR"
tar -czf "${BACKUP_NAME}.tar.gz" "$BACKUP_NAME"
if [ $? -eq 0 ]; then
    rm -rf "$BACKUP_NAME"
    BACKUP_SIZE=$(du -h "${BACKUP_NAME}.tar.gz" | cut -f1)
    echo -e "${GREEN}✓${NC} (Size: $BACKUP_SIZE)"
else
    echo -e "${RED}✗ Compression failed${NC}"
    exit 1
fi
cd - > /dev/null

# Clean old backups
echo -n "Cleaning old backups (older than $RETENTION_DAYS days)... "
find "$BACKUP_DIR" -name "erp_backup_*.tar.gz" -type f -mtime +$RETENTION_DAYS -delete
REMAINING_BACKUPS=$(find "$BACKUP_DIR" -name "erp_backup_*.tar.gz" -type f | wc -l)
echo -e "${GREEN}✓${NC} ($REMAINING_BACKUPS backups remaining)"

# Summary
echo ""
echo "=========================================="
echo "Backup Summary"
echo "=========================================="
echo "Backup file: $BACKUP_DIR/${BACKUP_NAME}.tar.gz"
echo "Backup size: $BACKUP_SIZE"
echo "Total backups: $REMAINING_BACKUPS"
echo ""
echo -e "${GREEN}✓ Backup completed successfully!${NC}"
echo ""

# Optional: Upload to cloud storage
if [ -n "$BACKUP_STORAGE_BUCKET" ]; then
    echo "To upload to cloud storage, run:"
    echo "  aws s3 cp $BACKUP_DIR/${BACKUP_NAME}.tar.gz s3://$BACKUP_STORAGE_BUCKET/"
    echo "  or"
    echo "  gsutil cp $BACKUP_DIR/${BACKUP_NAME}.tar.gz gs://$BACKUP_STORAGE_BUCKET/"
fi

exit 0
