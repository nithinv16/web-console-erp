# AI Security Installation Guide

## Prerequisites

- Node.js 18+ installed
- AWS account with credentials
- Existing AWS SDK packages installed (from Task 1)

## Step 1: Install Additional AWS SDK Packages

The security implementation requires two additional AWS SDK packages:

```bash
npm install @aws-sdk/client-kms @aws-sdk/client-cloudwatch-logs
```

### Package Details

- **@aws-sdk/client-kms**: Required for data encryption/decryption
- **@aws-sdk/client-cloudwatch-logs**: Required for CloudWatch audit logging

**Note**: If you don't install these packages, the security services will still work but:
- Encryption features will be disabled (data will be stored unencrypted)
- CloudWatch logging will be disabled (only DynamoDB logging will work)
- PII detection and compliance checking will work normally

## Step 2: AWS Infrastructure Setup

### 2.1 Create KMS Key

```bash
# Create KMS key for encryption
aws kms create-key \
  --description "ERP AI Data Encryption Key" \
  --region ap-south-1

# Note the KeyId from the output
# Add an alias for easier reference
aws kms create-alias \
  --alias-name alias/erp-ai-encryption \
  --target-key-id <KEY_ID> \
  --region ap-south-1
```

### 2.2 Create DynamoDB Audit Table

```bash
# Create DynamoDB table for audit logs
aws dynamodb create-table \
  --table-name erp-ai-audit-logs \
  --attribute-definitions \
    AttributeName=id,AttributeType=S \
    AttributeName=timestamp,AttributeType=N \
    AttributeName=tenantId,AttributeType=S \
  --key-schema \
    AttributeName=id,KeyType=HASH \
  --global-secondary-indexes \
    '[
      {
        "IndexName": "tenant-timestamp-index",
        "KeySchema": [
          {"AttributeName": "tenantId", "KeyType": "HASH"},
          {"AttributeName": "timestamp", "KeyType": "RANGE"}
        ],
        "Projection": {"ProjectionType": "ALL"},
        "ProvisionedThroughput": {
          "ReadCapacityUnits": 5,
          "WriteCapacityUnits": 5
        }
      }
    ]' \
  --provisioned-throughput \
    ReadCapacityUnits=5,WriteCapacityUnits=5 \
  --region ap-south-1 \
  --stream-specification StreamEnabled=true,StreamViewType=NEW_AND_OLD_IMAGES \
  --tags Key=Project,Value=ERP Key=Component,Value=AI-Security

# Enable TTL for automatic log cleanup
aws dynamodb update-time-to-live \
  --table-name erp-ai-audit-logs \
  --time-to-live-specification \
    Enabled=true,AttributeName=ttl \
  --region ap-south-1
```

### 2.3 Create CloudWatch Log Group

```bash
# Create log group for AI audit logs
aws logs create-log-group \
  --log-group-name /aws/erp/ai-audit \
  --region ap-south-1

# Set retention policy (90 days)
aws logs put-retention-policy \
  --log-group-name /aws/erp/ai-audit \
  --retention-in-days 90 \
  --region ap-south-1
```

### 2.4 Configure IAM Permissions

Create an IAM policy with the following permissions:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "KMSEncryption",
      "Effect": "Allow",
      "Action": [
        "kms:Encrypt",
        "kms:Decrypt",
        "kms:DescribeKey"
      ],
      "Resource": "arn:aws:kms:ap-south-1:*:key/*"
    },
    {
      "Sid": "DynamoDBAuditLogs",
      "Effect": "Allow",
      "Action": [
        "dynamodb:PutItem",
        "dynamodb:BatchWriteItem",
        "dynamodb:Query",
        "dynamodb:GetItem"
      ],
      "Resource": [
        "arn:aws:dynamodb:ap-south-1:*:table/erp-ai-audit-logs",
        "arn:aws:dynamodb:ap-south-1:*:table/erp-ai-audit-logs/index/*"
      ]
    },
    {
      "Sid": "CloudWatchLogs",
      "Effect": "Allow",
      "Action": [
        "logs:CreateLogStream",
        "logs:PutLogEvents"
      ],
      "Resource": "arn:aws:logs:ap-south-1:*:log-group:/aws/erp/ai-audit:*"
    },
    {
      "Sid": "ComprehendPII",
      "Effect": "Allow",
      "Action": [
        "comprehend:DetectPiiEntities",
        "comprehend:ContainsPiiEntities"
      ],
      "Resource": "*"
    }
  ]
}
```

Attach this policy to your IAM user or role:

```bash
# Create the policy
aws iam create-policy \
  --policy-name ERPAISecurityPolicy \
  --policy-document file://ai-security-policy.json \
  --region ap-south-1

# Attach to your IAM user (replace with your username)
aws iam attach-user-policy \
  --user-name your-iam-username \
  --policy-arn arn:aws:iam::YOUR_ACCOUNT_ID:policy/ERPAISecurityPolicy
```

## Step 3: Configure Environment Variables

Add the following to your `.env.local`:

```bash
# AWS Configuration (already configured in Task 1)
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_access_key_id
AWS_SECRET_ACCESS_KEY=your_secret_access_key

# KMS Configuration (new)
AWS_KMS_KEY_ID=your_kms_key_id_or_alias

# Audit Logging Configuration (new)
AWS_AUDIT_TABLE_NAME=erp-ai-audit-logs
AWS_AUDIT_LOG_GROUP=/aws/erp/ai-audit

# Security Settings (new)
ENABLE_PII_DETECTION=true
ENABLE_ENCRYPTION=true
ENABLE_AUDIT_LOGGING=true
PII_CONFIDENCE_THRESHOLD=0.8
```

## Step 4: Verify Installation

Run the security examples to verify everything is working:

```bash
# Run all security examples
npx ts-node lib/services/aws/security-example.ts
```

Expected output:
```
=== Example 1: PII Detection ===
Has PII: true
Confidence: 0.95
Detected Entities:
- PHONE: 9876543210 (score: 0.9)
- EMAIL: rajesh@example.com (score: 0.9)
...

✅ All examples completed successfully
```

## Step 5: Test Individual Components

### Test PII Detection

```typescript
import { PIIDetector, createDefaultPIIDetectorConfig } from '@/lib/services/aws/pii-detector';

const detector = new PIIDetector(createDefaultPIIDetectorConfig());
const result = await detector.detectPII('My phone is 9876543210');

console.log('Has PII:', result.hasPII);
console.log('Redacted:', result.redactedText);
```

### Test Encryption

```typescript
import { AISecurityService, createDefaultSecurityConfig } from '@/lib/services/aws/ai-security';

const security = new AISecurityService(createDefaultSecurityConfig());

const encrypted = await security.encryptSensitiveData(
  { secret: 'sensitive data' },
  { userId: 'test', purpose: 'test' }
);

const decrypted = await security.decryptSensitiveData(
  encrypted,
  { userId: 'test', purpose: 'test' }
);

console.log('Encryption works:', decrypted.secret === 'sensitive data');
```

### Test Audit Logging

```typescript
import { AIAuditLogger, createDefaultAuditLoggerConfig } from '@/lib/services/aws/audit-logger';

const logger = new AIAuditLogger(createDefaultAuditLoggerConfig());

await logger.logAIInvocation({
  userId: 'test_user',
  tenantId: 'test_tenant',
  service: 'bedrock',
  operation: 'invoke',
  action: 'ai.bedrock.invoke',
  status: 'success',
  details: {
    requestId: 'test_123',
    latency: 250,
    cost: 0.002,
  },
  metadata: {},
});

await logger.flush();
console.log('Audit logging works!');
```

## Troubleshooting

### Issue: KMS Encryption Fails

**Error**: `AccessDeniedException: User is not authorized to perform: kms:Encrypt`

**Solution**:
1. Verify KMS key exists: `aws kms describe-key --key-id <KEY_ID>`
2. Check IAM permissions include `kms:Encrypt` and `kms:Decrypt`
3. Verify the key is in the correct region (ap-south-1)

### Issue: DynamoDB Write Fails

**Error**: `ResourceNotFoundException: Requested resource not found`

**Solution**:
1. Verify table exists: `aws dynamodb describe-table --table-name erp-ai-audit-logs`
2. Check table is in correct region (ap-south-1)
3. Verify IAM permissions include `dynamodb:PutItem`

### Issue: CloudWatch Logs Fail

**Error**: `ResourceNotFoundException: The specified log group does not exist`

**Solution**:
1. Create log group: `aws logs create-log-group --log-group-name /aws/erp/ai-audit`
2. Verify IAM permissions include `logs:CreateLogStream` and `logs:PutLogEvents`

### Issue: PII Detection Not Working

**Error**: `ComprehendClient is not defined`

**Solution**:
1. Verify `@aws-sdk/client-comprehend` is installed (should be from Task 1)
2. Check AWS credentials are configured
3. Verify IAM permissions include `comprehend:DetectPiiEntities`

### Issue: Type Errors for KMS or CloudWatch

**Error**: `Cannot find module '@aws-sdk/client-kms'`

**Solution**:
```bash
npm install @aws-sdk/client-kms @aws-sdk/client-cloudwatch-logs
```

## Cost Estimation

### AWS Services Used

1. **KMS**
   - $1/month per key
   - $0.03 per 10,000 requests
   - Estimated: $2-5/month

2. **DynamoDB**
   - On-demand pricing: $1.25 per million write requests
   - $0.25 per million read requests
   - Storage: $0.25 per GB-month
   - Estimated: $5-10/month for 100K logs

3. **CloudWatch Logs**
   - Ingestion: $0.50 per GB
   - Storage: $0.03 per GB-month
   - Estimated: $2-5/month

4. **Comprehend**
   - $0.0001 per unit (100 characters)
   - Estimated: $5-10/month for PII detection

**Total Estimated Cost**: $15-30/month

## Security Checklist

Before going to production:

- [ ] AWS SDK packages installed
- [ ] KMS key created and accessible
- [ ] DynamoDB audit table created with TTL
- [ ] CloudWatch log group created
- [ ] IAM permissions configured
- [ ] Environment variables set
- [ ] PII detection tested
- [ ] Encryption tested
- [ ] Audit logging verified
- [ ] Compliance rules configured
- [ ] Security monitoring set up
- [ ] Cost alerts configured

## Next Steps

1. Review [SECURITY_README.md](./SECURITY_README.md) for detailed usage
2. Review [AI_SECURITY_QUICK_START.md](../../../AI_SECURITY_QUICK_START.md) for quick start
3. Run security examples: `npx ts-node lib/services/aws/security-example.ts`
4. Integrate security into AI endpoints
5. Set up monitoring and alerts
6. Schedule regular compliance audits

## Support

- **Installation Issues**: Check troubleshooting section above
- **AWS Setup**: Refer to AWS documentation
- **Security Questions**: Review SECURITY_README.md
- **Examples**: Run security-example.ts

---

**Installation Complete!** 🔒 Your AI services are now secured.
