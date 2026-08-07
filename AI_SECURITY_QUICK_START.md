# AI Security Quick Start Guide

Get started with AWS AI security implementation in 5 minutes.

## Prerequisites

- AWS account with credentials configured
- AWS KMS key created
- DynamoDB table for audit logs
- Node.js 18+ installed

## Installation

The security services are already included in the project. No additional installation needed.

## Quick Setup

### 1. Configure Environment Variables

Add to your `.env.local`:

```bash
# AWS Configuration
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_access_key_id
AWS_SECRET_ACCESS_KEY=your_secret_access_key

# KMS for Encryption
AWS_KMS_KEY_ID=your_kms_key_id

# Audit Logging
AWS_AUDIT_TABLE_NAME=erp-ai-audit-logs

# Security Settings
ENABLE_PII_DETECTION=true
ENABLE_ENCRYPTION=true
ENABLE_AUDIT_LOGGING=true
```

### 2. Initialize Services

```typescript
import { AISecurityService, createDefaultSecurityConfig } from '@/lib/services/aws/ai-security';
import { PIIDetector, createDefaultPIIDetectorConfig } from '@/lib/services/aws/pii-detector';
import { AIAuditLogger, createDefaultAuditLoggerConfig } from '@/lib/services/aws/audit-logger';

// Initialize security services
const securityService = new AISecurityService(createDefaultSecurityConfig());
const piiDetector = new PIIDetector(createDefaultPIIDetectorConfig());
const auditLogger = new AIAuditLogger(createDefaultAuditLoggerConfig());
```

### 3. Basic Usage

#### Detect and Remove PII

```typescript
// Detect PII in user input
const result = await piiDetector.detectPII(userInput);

if (result.hasPII) {
  console.log('PII detected:', result.entities);
  console.log('Sanitized:', result.redactedText);
}
```

#### Secure AI Service Call

```typescript
import { withSecurity } from '@/lib/services/aws/ai-security';

// Wrap AI calls with security
const result = await withSecurity(
  securityService,
  userId,
  tenantId,
  'bedrock',
  'invoke',
  { prompt: userInput },
  async (sanitizedData) => {
    return await bedrockClient.invoke(sanitizedData);
  }
);
```

#### Log AI Usage

```typescript
// Log AI service invocation
await auditLogger.logAIInvocation({
  userId,
  tenantId,
  service: 'bedrock',
  operation: 'invoke',
  action: 'ai.bedrock.invoke',
  status: 'success',
  details: {
    requestId: generateRequestId(),
    latency: 250,
    cost: 0.002,
  },
  metadata: {},
});
```

## Common Use Cases

### Use Case 1: Sanitize Customer Data

```typescript
// Before sending to AI
const customerData = `
  Customer: Rajesh Kumar
  Phone: 9876543210
  Email: rajesh@example.com
  PAN: ABCDE1234F
`;

const sanitized = await securityService.sanitizeForAI(customerData, userId);
// Result: Customer: [NAME_REDACTED], Phone: [PHONE_REDACTED], etc.
```

### Use Case 2: Encrypt Sensitive Data

```typescript
// Encrypt before storage
const encrypted = await securityService.encryptSensitiveData(
  { creditCard: '1234-5678-9012-3456' },
  { userId, purpose: 'payment' }
);

// Decrypt when needed
const decrypted = await securityService.decryptSensitiveData(
  encrypted,
  { userId, purpose: 'payment' }
);
```

### Use Case 3: Check Compliance

```typescript
import { ComplianceChecker, createDefaultComplianceConfig } from '@/lib/services/aws/compliance-checker';

const checker = new ComplianceChecker(createDefaultComplianceConfig());

// Check if data can be stored in region
const check = checker.checkDataResidency(
  'customer_data',
  'ap-south-1',
  true // contains PII
);

if (!check.compliant) {
  console.error('Compliance violations:', check.violations);
}
```

### Use Case 4: Audit Trail

```typescript
// Query audit logs
const logs = await auditLogger.queryLogs({
  tenantId,
  service: 'bedrock',
  startDate: new Date('2024-01-01'),
  endDate: new Date(),
  limit: 100,
});

// Get statistics
const stats = await auditLogger.getStatistics(
  tenantId,
  new Date('2024-01-01'),
  new Date()
);

console.log('Total AI calls:', stats.totalInvocations);
console.log('Total cost: $', stats.totalCost);
console.log('Security violations:', stats.securityViolations);
```

## API Routes

### Create Secure AI Endpoint

```typescript
// app/api/ai/secure-invoke/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { AISecurityService, createDefaultSecurityConfig } from '@/lib/services/aws/ai-security';
import { PIIDetector, createDefaultPIIDetectorConfig } from '@/lib/services/aws/pii-detector';
import { AIAuditLogger, createDefaultAuditLoggerConfig } from '@/lib/services/aws/audit-logger';

const securityService = new AISecurityService(createDefaultSecurityConfig());
const piiDetector = new PIIDetector(createDefaultPIIDetectorConfig());
const auditLogger = new AIAuditLogger(createDefaultAuditLoggerConfig());

export async function POST(request: NextRequest) {
  try {
    const { prompt, userId, tenantId } = await request.json();
    
    // Detect PII
    const piiResult = await piiDetector.detectPII(prompt);
    
    if (piiResult.hasPII) {
      // Log security event
      await auditLogger.logSecurityEvent(
        userId,
        tenantId,
        'bedrock',
        'PII detected in request',
        { piiDetected: true }
      );
    }
    
    // Sanitize
    const sanitizedPrompt = piiResult.redactedText;
    
    // Call AI service (example)
    const result = {
      response: 'AI response here',
      piiDetected: piiResult.hasPII,
    };
    
    // Log invocation
    await auditLogger.logAIInvocation({
      userId,
      tenantId,
      service: 'bedrock',
      operation: 'invoke',
      action: 'ai.bedrock.invoke',
      status: 'success',
      details: {
        requestId: 'req_' + Date.now(),
        latency: 250,
        cost: 0.002,
        piiDetected: piiResult.hasPII,
      },
      metadata: {},
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
```

## Testing

Run the examples:

```bash
# Run all security examples
npx ts-node lib/services/aws/security-example.ts
```

## Monitoring

### View Audit Logs

```typescript
// Get recent logs
const recentLogs = await auditLogger.queryLogs({
  tenantId,
  limit: 50,
});

recentLogs.forEach(log => {
  console.log(`${log.timestamp}: ${log.action} - ${log.status}`);
});
```

### Check Security Metrics

```typescript
const stats = await auditLogger.getStatistics(
  tenantId,
  new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
  new Date()
);

console.log('Security Metrics:');
console.log('- Security Violations:', stats.securityViolations);
console.log('- Permission Denials:', stats.permissionDenials);
console.log('- Cache Hit Rate:', stats.cacheHitRate, '%');
```

## Best Practices

### ✅ Do's

1. **Always sanitize user input** before sending to AI services
2. **Log all AI invocations** for audit trail
3. **Check compliance** before processing sensitive data
4. **Encrypt sensitive data** at rest and in transit
5. **Use Mumbai region** (ap-south-1) for Indian data
6. **Validate permissions** before AI service calls
7. **Monitor security metrics** regularly

### ❌ Don'ts

1. **Don't send raw PII** to AI services
2. **Don't skip audit logging** for cost reasons
3. **Don't store data** outside allowed regions
4. **Don't ignore compliance violations**
5. **Don't disable encryption** for sensitive data
6. **Don't bypass security checks** in production

## Troubleshooting

### PII Not Detected

```typescript
// Enable Comprehend for better detection
const config = createDefaultPIIDetectorConfig();
config.enableComprehend = true;

const detector = new PIIDetector(config);
```

### Encryption Fails

```bash
# Check KMS key permissions
aws kms describe-key --key-id $AWS_KMS_KEY_ID

# Verify IAM permissions
aws iam get-user
```

### Audit Logs Missing

```bash
# Check DynamoDB table
aws dynamodb describe-table --table-name erp-ai-audit-logs

# Check CloudWatch log group
aws logs describe-log-groups --log-group-name-prefix /aws/erp/ai-audit
```

## Next Steps

1. **Review** [SECURITY_README.md](./lib/services/aws/SECURITY_README.md) for detailed documentation
2. **Run** security examples to understand the flow
3. **Integrate** security services into your AI endpoints
4. **Configure** compliance rules for your use case
5. **Set up** monitoring and alerts
6. **Schedule** regular compliance audits

## Support

- **Documentation**: See [SECURITY_README.md](./lib/services/aws/SECURITY_README.md)
- **Examples**: Run `security-example.ts`
- **Issues**: Check audit logs and CloudWatch

## Security Checklist

Before going to production:

- [ ] Environment variables configured
- [ ] KMS key created and accessible
- [ ] DynamoDB audit table created
- [ ] PII detection tested
- [ ] Encryption tested
- [ ] Audit logging verified
- [ ] Compliance rules configured
- [ ] Data residency validated (ap-south-1)
- [ ] Security monitoring set up
- [ ] Team trained on security practices

## Quick Reference

```typescript
// Initialize
const security = new AISecurityService(createDefaultSecurityConfig());
const pii = new PIIDetector(createDefaultPIIDetectorConfig());
const audit = new AIAuditLogger(createDefaultAuditLoggerConfig());

// Detect PII
const result = await pii.detectPII(text);

// Sanitize
const clean = await security.sanitizeForAI(text, userId);

// Encrypt
const encrypted = await security.encryptSensitiveData(data, context);

// Log
await audit.logAIInvocation({ userId, tenantId, service, ... });

// Check compliance
const check = checker.checkDataResidency(type, region, hasPII);
```

---

**Ready to secure your AI services!** 🔒
