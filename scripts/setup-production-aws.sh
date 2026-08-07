#!/bin/bash

# Production AWS Infrastructure Setup Script
# This script creates all necessary AWS resources for production AI services

set -e

echo "🚀 Setting up Production AWS Infrastructure for AI Services"
echo "============================================================"

# Load environment variables
if [ -f .env.production ]; then
    export $(cat .env.production | grep -v '^#' | xargs)
else
    echo "❌ Error: .env.production file not found"
    exit 1
fi

# Check AWS CLI is installed
if ! command -v aws &> /dev/null; then
    echo "❌ Error: AWS CLI is not installed"
    echo "Install it from: https://aws.amazon.com/cli/"
    exit 1
fi

# Verify AWS credentials
echo "✓ Verifying AWS credentials..."
aws sts get-caller-identity > /dev/null 2>&1 || {
    echo "❌ Error: AWS credentials not configured"
    exit 1
}

REGION=${AWS_REGION:-ap-south-1}
echo "✓ Using AWS Region: $REGION"

# 1. Create DynamoDB Table for AI Cache
echo ""
echo "📦 Creating DynamoDB table for AI cache..."
aws dynamodb create-table \
    --table-name ${AWS_DYNAMODB_AI_CACHE_TABLE} \
    --attribute-definitions \
        AttributeName=cacheKey,AttributeType=S \
    --key-schema \
        AttributeName=cacheKey,KeyType=HASH \
    --billing-mode PAY_PER_REQUEST \
    --region ${REGION} \
    --tags Key=Environment,Value=production Key=Service,Value=AI-Cache \
    --stream-specification StreamEnabled=true,StreamViewType=NEW_AND_OLD_IMAGES \
    2>/dev/null || echo "⚠️  Table already exists or creation failed"

# Enable TTL on DynamoDB table
echo "⏰ Enabling TTL on DynamoDB table..."
aws dynamodb update-time-to-live \
    --table-name ${AWS_DYNAMODB_AI_CACHE_TABLE} \
    --time-to-live-specification "Enabled=true, AttributeName=ttl" \
    --region ${REGION} \
    2>/dev/null || echo "⚠️  TTL already enabled"

# 2. Create S3 Bucket for AI Data
echo ""
echo "🪣 Creating S3 bucket for AI data..."
aws s3api create-bucket \
    --bucket ${AWS_S3_BUCKET} \
    --region ${REGION} \
    --create-bucket-configuration LocationConstraint=${REGION} \
    2>/dev/null || echo "⚠️  Bucket already exists"

# Enable versioning on S3 bucket
echo "📝 Enabling versioning on S3 bucket..."
aws s3api put-bucket-versioning \
    --bucket ${AWS_S3_BUCKET} \
    --versioning-configuration Status=Enabled \
    --region ${REGION}

# Enable encryption on S3 bucket
echo "🔒 Enabling encryption on S3 bucket..."
aws s3api put-bucket-encryption \
    --bucket ${AWS_S3_BUCKET} \
    --server-side-encryption-configuration '{
        "Rules": [{
            "ApplyServerSideEncryptionByDefault": {
                "SSEAlgorithm": "AES256"
            }
        }]
    }' \
    --region ${REGION}

# Set lifecycle policy for S3 bucket
echo "♻️  Setting lifecycle policy on S3 bucket..."
aws s3api put-bucket-lifecycle-configuration \
    --bucket ${AWS_S3_BUCKET} \
    --lifecycle-configuration '{
        "Rules": [
            {
                "Id": "ArchiveOldData",
                "Status": "Enabled",
                "Transitions": [
                    {
                        "Days": 90,
                        "StorageClass": "STANDARD_IA"
                    },
                    {
                        "Days": 180,
                        "StorageClass": "GLACIER"
                    }
                ]
            },
            {
                "Id": "DeleteOldLogs",
                "Status": "Enabled",
                "Prefix": "logs/",
                "Expiration": {
                    "Days": 30
                }
            }
        ]
    }' \
    --region ${REGION}

# 3. Create S3 Bucket for Backups
echo ""
echo "💾 Creating S3 bucket for backups..."
aws s3api create-bucket \
    --bucket ${BACKUP_S3_BUCKET} \
    --region ${REGION} \
    --create-bucket-configuration LocationConstraint=${REGION} \
    2>/dev/null || echo "⚠️  Bucket already exists"

# Enable versioning on backup bucket
aws s3api put-bucket-versioning \
    --bucket ${BACKUP_S3_BUCKET} \
    --versioning-configuration Status=Enabled \
    --region ${REGION}

# 4. Create CloudWatch Log Group
echo ""
echo "📊 Creating CloudWatch log group..."
aws logs create-log-group \
    --log-group-name ${CLOUDWATCH_LOG_GROUP} \
    --region ${REGION} \
    2>/dev/null || echo "⚠️  Log group already exists"

# Set retention policy
aws logs put-retention-policy \
    --log-group-name ${CLOUDWATCH_LOG_GROUP} \
    --retention-in-days 30 \
    --region ${REGION}

# 5. Create CloudWatch Alarms for Cost Monitoring
echo ""
echo "🔔 Creating CloudWatch alarms..."

# Daily cost alarm
aws cloudwatch put-metric-alarm \
    --alarm-name "AI-Daily-Cost-Alert" \
    --alarm-description "Alert when daily AI costs exceed threshold" \
    --metric-name "EstimatedCharges" \
    --namespace "AWS/Billing" \
    --statistic "Maximum" \
    --period 86400 \
    --evaluation-periods 1 \
    --threshold ${AI_DAILY_BUDGET} \
    --comparison-operator "GreaterThanThreshold" \
    --region us-east-1 \
    2>/dev/null || echo "⚠️  Alarm already exists"

# 6. Enable AWS AI Services
echo ""
echo "🤖 Verifying AWS AI services are enabled..."

# Check Bedrock access
echo "  - Checking AWS Bedrock..."
aws bedrock list-foundation-models --region ${REGION} > /dev/null 2>&1 && \
    echo "    ✓ Bedrock is accessible" || \
    echo "    ⚠️  Bedrock access may need to be enabled in AWS Console"

# Check Translate
echo "  - Checking AWS Translate..."
aws translate list-terminologies --region ${REGION} > /dev/null 2>&1 && \
    echo "    ✓ Translate is accessible" || \
    echo "    ⚠️  Translate access issue"

# Check Transcribe
echo "  - Checking AWS Transcribe..."
aws transcribe list-vocabularies --region ${REGION} > /dev/null 2>&1 && \
    echo "    ✓ Transcribe is accessible" || \
    echo "    ⚠️  Transcribe access issue"

# Check Polly
echo "  - Checking AWS Polly..."
aws polly describe-voices --region ${REGION} > /dev/null 2>&1 && \
    echo "    ✓ Polly is accessible" || \
    echo "    ⚠️  Polly access issue"

# Check Comprehend
echo "  - Checking AWS Comprehend..."
aws comprehend list-entities-detection-jobs --region ${REGION} > /dev/null 2>&1 && \
    echo "    ✓ Comprehend is accessible" || \
    echo "    ⚠️  Comprehend access issue"

# 7. Create IAM Role for AI Services (if needed)
echo ""
echo "👤 Creating IAM role for AI services..."
cat > /tmp/ai-trust-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": [
          "sagemaker.amazonaws.com",
          "forecast.amazonaws.com",
          "lambda.amazonaws.com"
        ]
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
EOF

aws iam create-role \
    --role-name ERP-AI-Services-Role \
    --assume-role-policy-document file:///tmp/ai-trust-policy.json \
    --description "Role for ERP AI services" \
    --region ${REGION} \
    2>/dev/null || echo "⚠️  Role already exists"

# Attach policies
aws iam attach-role-policy \
    --role-name ERP-AI-Services-Role \
    --policy-arn arn:aws:iam::aws:policy/AmazonS3FullAccess \
    2>/dev/null || true

aws iam attach-role-policy \
    --role-name ERP-AI-Services-Role \
    --policy-arn arn:aws:iam::aws:policy/AmazonDynamoDBFullAccess \
    2>/dev/null || true

# 8. Create SNS Topic for Alerts
echo ""
echo "📧 Creating SNS topic for alerts..."
TOPIC_ARN=$(aws sns create-topic \
    --name ERP-AI-Alerts \
    --region ${REGION} \
    --output text 2>/dev/null || echo "")

if [ ! -z "$TOPIC_ARN" ]; then
    echo "✓ SNS Topic created: $TOPIC_ARN"
    
    # Subscribe email to topic
    if [ ! -z "$ALERT_EMAIL" ]; then
        aws sns subscribe \
            --topic-arn $TOPIC_ARN \
            --protocol email \
            --notification-endpoint $ALERT_EMAIL \
            --region ${REGION}
        echo "✓ Email subscription created (check email for confirmation)"
    fi
fi

# 9. Summary
echo ""
echo "============================================================"
echo "✅ Production AWS Infrastructure Setup Complete!"
echo "============================================================"
echo ""
echo "Resources Created:"
echo "  - DynamoDB Table: ${AWS_DYNAMODB_AI_CACHE_TABLE}"
echo "  - S3 Bucket (Data): ${AWS_S3_BUCKET}"
echo "  - S3 Bucket (Backups): ${BACKUP_S3_BUCKET}"
echo "  - CloudWatch Log Group: ${CLOUDWATCH_LOG_GROUP}"
echo "  - IAM Role: ERP-AI-Services-Role"
echo "  - SNS Topic: ERP-AI-Alerts"
echo ""
echo "Next Steps:"
echo "  1. Verify all services are accessible"
echo "  2. Configure Redis/ElastiCache separately"
echo "  3. Deploy SageMaker models (if needed)"
echo "  4. Run: npm run test:aws-connection"
echo "  5. Deploy application with production config"
echo ""
echo "⚠️  Important:"
echo "  - Confirm SNS email subscription"
echo "  - Review IAM permissions"
echo "  - Test all AI services"
echo "  - Monitor costs in AWS Cost Explorer"
echo ""
