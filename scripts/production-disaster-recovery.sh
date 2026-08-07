#!/bin/bash

# Production Disaster Recovery Script
# Handles backup and restore procedures for AWS AI services

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR="${SCRIPT_DIR}/../backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

# Load environment variables
if [ -f .env.production ]; then
    export $(cat .env.production | grep -v '^#' | xargs)
else
    echo "❌ Error: .env.production file not found"
    exit 1
fi

REGION=${AWS_REGION:-ap-south-1}

# Function to backup DynamoDB table
backup_dynamodb() {
    echo "📦 Backing up DynamoDB table: ${AWS_DYNAMODB_AI_CACHE_TABLE}"
    
    BACKUP_NAME="ai-cache-backup-${TIMESTAMP}"
    
    aws dynamodb create-backup \
        --table-name ${AWS_DYNAMODB_AI_CACHE_TABLE} \
        --backup-name ${BACKUP_NAME} \
        --region ${REGION}
    
    echo "✓ DynamoDB backup created: ${BACKUP_NAME}"
}

# Function to backup S3 data
backup_s3() {
    echo "🪣 Backing up S3 bucket: ${AWS_S3_BUCKET}"
    
    BACKUP_BUCKET="${BACKUP_S3_BUCKET}"
    BACKUP_PREFIX="ai-data-backup-${TIMESTAMP}"
    
    aws s3 sync \
        s3://${AWS_S3_BUCKET}/ \
        s3://${BACKUP_BUCKET}/${BACKUP_PREFIX}/ \
        --region ${REGION}
    
    echo "✓ S3 backup completed to: s3://${BACKUP_BUCKET}/${BACKUP_PREFIX}/"
}

# Function to backup configuration
backup_config() {
    echo "⚙️  Backing up configuration files..."
    
    mkdir -p ${BACKUP_DIR}/${TIMESTAMP}
    
    # Backup environment files (without sensitive data)
    if [ -f .env.production ]; then
        grep -v "PASSWORD\|SECRET\|KEY" .env.production > ${BACKUP_DIR}/${TIMESTAMP}/env-template.txt
    fi
    
    # Backup feature flags
    if [ -f lib/services/aws/feature-flags.ts ]; then
        cp lib/services/aws/feature-flags.ts ${BACKUP_DIR}/${TIMESTAMP}/
    fi
    
    # Create backup manifest
    cat > ${BACKUP_DIR}/${TIMESTAMP}/manifest.json <<EOF
{
  "timestamp": "${TIMESTAMP}",
  "region": "${REGION}",
  "dynamodb_table": "${AWS_DYNAMODB_AI_CACHE_TABLE}",
  "s3_bucket": "${AWS_S3_BUCKET}",
  "backup_bucket": "${BACKUP_S3_BUCKET}",
  "created_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
EOF
    
    echo "✓ Configuration backed up to: ${BACKUP_DIR}/${TIMESTAMP}/"
}

# Function to restore DynamoDB from backup
restore_dynamodb() {
    BACKUP_ARN=$1
    
    if [ -z "$BACKUP_ARN" ]; then
        echo "❌ Error: Backup ARN required"
        echo "Usage: $0 restore-dynamodb <backup-arn>"
        exit 1
    fi
    
    echo "📦 Restoring DynamoDB from backup: ${BACKUP_ARN}"
    
    NEW_TABLE_NAME="${AWS_DYNAMODB_AI_CACHE_TABLE}-restored-${TIMESTAMP}"
    
    aws dynamodb restore-table-from-backup \
        --target-table-name ${NEW_TABLE_NAME} \
        --backup-arn ${BACKUP_ARN} \
        --region ${REGION}
    
    echo "✓ DynamoDB restored to new table: ${NEW_TABLE_NAME}"
    echo "⚠️  Update .env.production to use new table name"
}

# Function to restore S3 from backup
restore_s3() {
    BACKUP_PREFIX=$1
    
    if [ -z "$BACKUP_PREFIX" ]; then
        echo "❌ Error: Backup prefix required"
        echo "Usage: $0 restore-s3 <backup-prefix>"
        exit 1
    fi
    
    echo "🪣 Restoring S3 from backup: ${BACKUP_PREFIX}"
    
    read -p "⚠️  This will overwrite current data. Continue? (yes/no): " confirm
    if [ "$confirm" != "yes" ]; then
        echo "Restore cancelled"
        exit 0
    fi
    
    aws s3 sync \
        s3://${BACKUP_S3_BUCKET}/${BACKUP_PREFIX}/ \
        s3://${AWS_S3_BUCKET}/ \
        --region ${REGION} \
        --delete
    
    echo "✓ S3 restore completed"
}

# Function to list available backups
list_backups() {
    echo "📋 Available DynamoDB Backups:"
    echo "================================"
    aws dynamodb list-backups \
        --table-name ${AWS_DYNAMODB_AI_CACHE_TABLE} \
        --region ${REGION} \
        --query 'BackupSummaries[*].[BackupName,BackupArn,BackupCreationDateTime]' \
        --output table
    
    echo ""
    echo "📋 Available S3 Backups:"
    echo "================================"
    aws s3 ls s3://${BACKUP_S3_BUCKET}/ --region ${REGION}
}

# Function to test disaster recovery
test_dr() {
    echo "🧪 Testing Disaster Recovery Procedures"
    echo "========================================"
    
    # Test DynamoDB backup
    echo "1. Testing DynamoDB backup..."
    backup_dynamodb
    
    # Test S3 backup
    echo "2. Testing S3 backup..."
    backup_s3
    
    # Test configuration backup
    echo "3. Testing configuration backup..."
    backup_config
    
    echo ""
    echo "✅ Disaster Recovery Test Complete"
    echo "All backup procedures executed successfully"
}

# Function to create cross-region replication
setup_cross_region_replication() {
    REPLICA_REGION=$1
    
    if [ -z "$REPLICA_REGION" ]; then
        echo "❌ Error: Replica region required"
        echo "Usage: $0 setup-replication <replica-region>"
        exit 1
    fi
    
    echo "🌍 Setting up cross-region replication to: ${REPLICA_REGION}"
    
    # Create replica bucket
    REPLICA_BUCKET="${AWS_S3_BUCKET}-replica"
    
    aws s3api create-bucket \
        --bucket ${REPLICA_BUCKET} \
        --region ${REPLICA_REGION} \
        --create-bucket-configuration LocationConstraint=${REPLICA_REGION} \
        2>/dev/null || echo "⚠️  Replica bucket already exists"
    
    # Enable versioning on replica
    aws s3api put-bucket-versioning \
        --bucket ${REPLICA_BUCKET} \
        --versioning-configuration Status=Enabled \
        --region ${REPLICA_REGION}
    
    # Create replication role
    cat > /tmp/replication-role-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "s3.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
EOF
    
    aws iam create-role \
        --role-name S3-Replication-Role \
        --assume-role-policy-document file:///tmp/replication-role-policy.json \
        2>/dev/null || echo "⚠️  Role already exists"
    
    # Configure replication
    cat > /tmp/replication-config.json <<EOF
{
  "Role": "arn:aws:iam::$(aws sts get-caller-identity --query Account --output text):role/S3-Replication-Role",
  "Rules": [
    {
      "Status": "Enabled",
      "Priority": 1,
      "DeleteMarkerReplication": { "Status": "Enabled" },
      "Filter": {},
      "Destination": {
        "Bucket": "arn:aws:s3:::${REPLICA_BUCKET}",
        "ReplicationTime": {
          "Status": "Enabled",
          "Time": {
            "Minutes": 15
          }
        },
        "Metrics": {
          "Status": "Enabled",
          "EventThreshold": {
            "Minutes": 15
          }
        }
      }
    }
  ]
}
EOF
    
    aws s3api put-bucket-replication \
        --bucket ${AWS_S3_BUCKET} \
        --replication-configuration file:///tmp/replication-config.json \
        --region ${REGION}
    
    echo "✓ Cross-region replication configured"
    echo "  Source: ${AWS_S3_BUCKET} (${REGION})"
    echo "  Replica: ${REPLICA_BUCKET} (${REPLICA_REGION})"
}

# Main command handler
case "$1" in
    backup)
        echo "🔄 Starting Full Backup..."
        backup_dynamodb
        backup_s3
        backup_config
        echo "✅ Full backup completed"
        ;;
    restore-dynamodb)
        restore_dynamodb "$2"
        ;;
    restore-s3)
        restore_s3 "$2"
        ;;
    list)
        list_backups
        ;;
    test)
        test_dr
        ;;
    setup-replication)
        setup_cross_region_replication "$2"
        ;;
    *)
        echo "Usage: $0 {backup|restore-dynamodb|restore-s3|list|test|setup-replication}"
        echo ""
        echo "Commands:"
        echo "  backup                    - Create full backup of all resources"
        echo "  restore-dynamodb <arn>    - Restore DynamoDB from backup ARN"
        echo "  restore-s3 <prefix>       - Restore S3 from backup prefix"
        echo "  list                      - List available backups"
        echo "  test                      - Test disaster recovery procedures"
        echo "  setup-replication <region> - Setup cross-region replication"
        echo ""
        exit 1
        ;;
esac
