# AWS AI Security Implementation

Comprehensive security implementation for AWS AI services including PII detection, encryption, audit logging, and compliance checking.

## Overview

This security implementation provides multiple layers of protection for AI service usage:

1. **AI Security Service** - Main security orchestration
2. **PII Detector** - Advanced PII detection and redaction
3. **Audit Logger** - Comprehensive audit trail
4. **Compliance Checker** - Regulatory compliance validation

## Components

### 1. AI Security Service (`ai-security.ts`)

Main security service that orchestrates all security controls.

**Features:**
- PII detection and sanitization
- Data encryption/decryption using AWS KMS
- Data residency validation
- IAM-based access control
- Security context generation

**Usage:**
```typescript
import { AISecurityService, createDefaultSecurityConfig } from './ai-security';

const config = createDefaultSecurityConfig('ap-south-1');
const securityService = new AISecurityService(config);

// Sanitize text before sending to AI
const sanitized = await securityService.sanitizeForAI(
  'My Aadhaar is 1234 5678 9012',
  userId
);
// Result: 'My Aadhaar is [AADHAAR_REDACTED]'

// Encrypt sensitive data
const encrypted = await securityService.encryptSensitiveData(
  { creditCard: '1234-5678-9012-3456' },
  { userId, purpose: 'payment' }
);

// Validate security requirements
const validation = await securityService.validateSecurityRequirements(
  data,
  'ap-south-1',
  userId,
  tenantId
);
```

### 2. PII Detector (`pii-detector.ts`)

Advanced PII detection for Indian context with multiple detection methods.

**Supported PII Types:**
- Aadhaar numbers (with Verhoeff validation)
- PAN cards
- GSTIN
- Phone numbers (mobile and landline)
- Email addresses
- Bank account numbers
- IFSC codes
- Credit cards
- Passport numbers
- Driving licenses
- Voter IDs
- PIN codes

**Features:**
- Regex-based pattern matching
- AWS Comprehend NLP-based detection
- Validation algorithms (Aadhaar Verhoeff, PAN format, etc.)
- Multiple redaction styles (full, partial, hash)
- Confidence scoring

**Usage:**
```typescript
import { PIIDetector, createDefaultPIIDetectorConfig } from './pii-detector';

const config = createDefaultPIIDetectorConfig('ap-south-1');
const detector = new PIIDetector(config);

// Detect PII in text
const result = await detector.detectPII(
  'Contact me at 9876543210 or email@example.com'
);

console.log(result.hasPII); // true
console.log(result.entities); // Array of detected PII entities
console.log(result.redactedText); // Text with PII redacted

// Quick check if text contains PII
const hasPII = await detector.containsPII(text);
```

**Redaction Styles:**
```typescript
// Full redaction
'9876543210' → '[PHONE_REDACTED]'

// Partial redaction
'9876543210' → '98******10'

// Hash redaction
'9876543210' → '[HASH_A3F2B1C4]'
```

### 3. Audit Logger (`audit-logger.ts`)

Comprehensive audit logging for all AI service usage.

**Features:**
- DynamoDB storage for queryable logs
- CloudWatch Logs integration
- Automatic log buffering and flushing
- Cost tracking per invocation
- Security event logging
- Performance metrics
- Configurable retention policies

**Usage:**
```typescript
import { AIAuditLogger, createDefaultAuditLoggerConfig } from './audit-logger';

const config = createDefaultAuditLoggerConfig('ap-south-1');
const auditLogger = new AIAuditLogger(config);

// Log AI service invocation
await auditLogger.logAIInvocation({
  userId,
  tenantId,
  service: 'bedrock',
  operation: 'invoke',
  action: 'ai.bedrock.invoke',
  status: 'success',
  details: {
    requestId: 'req_123',
    latency: 250,
    cost: 0.002,
    inputSize: 1024,
    outputSize: 512,
  },
  metadata: {
    modelId: 'gpt-4',
    temperature: 0.7,
  },
});

// Log security event
await auditLogger.logSecurityEvent(
  userId,
  tenantId,
  'bedrock',
  'PII detected in request',
  { piiDetected: true }
);

// Query logs
const logs = await auditLogger.queryLogs({
  tenantId,
  startDate: new Date('2024-01-01'),
  endDate: new Date(),
  service: 'bedrock',
  limit: 100,
});

// Get statistics
const stats = await auditLogger.getStatistics(
  tenantId,
  new Date('2024-01-01'),
  new Date()
);
```

**Logged Events:**
- `ai.bedrock.invoke` - Bedrock API calls
- `ai.translate.translate` - Translation requests
- `ai.transcribe.transcribe` - Transcription requests
- `ai.comprehend.analyze` - Document analysis
- `ai.security.violation` - Security violations
- `ai.permission.denied` - Permission denials
- `ai.cost.alert` - Budget alerts
- `ai.cache.hit/miss` - Cache events

### 4. Compliance Checker (`compliance-checker.ts`)

Validates compliance with data protection regulations.

**Features:**
- Data residency validation
- Retention policy enforcement
- PII handling compliance
- AI service compliance checks
- Compliance scoring
- Violation reporting

**Usage:**
```typescript
import { ComplianceChecker, createDefaultComplianceConfig } from './compliance-checker';

const config = createDefaultComplianceConfig();
const checker = new ComplianceChecker(config);

// Check data residency
const residencyCheck = checker.checkDataResidency(
  'customer_data',
  'ap-south-1',
  true // contains PII
);

// Check retention compliance
const retentionCheck = checker.checkRetentionCompliance(
  'financial_data',
  800 // data age in days
);

// Check PII handling
const piiCheck = checker.checkPIIHandling(
  'AADHAAR',
  'identity_verification',
  true, // has consent
  true  // is encrypted
);

// Check AI service compliance
const aiCheck = checker.checkAIServiceCompliance(
  'bedrock',
  'ap-south-1',
  ['customer_data', 'transaction_data'],
  true, // contains PII
  true  // has audit log
);

// Generate compliance report
const report = checker.generateComplianceReport([
  residencyCheck,
  retentionCheck,
  piiCheck,
  aiCheck,
]);

console.log(`Compliance Score: ${report.complianceScore}/100`);
console.log(`Critical Violations: ${report.criticalViolations}`);
```

## Integration with AI Services

### Secure AI Service Wrapper

```typescript
import { withSecurity } from './ai-security';
import { BedrockClient } from './bedrock-client';

// Wrap AI service calls with security
const result = await withSecurity(
  securityService,
  userId,
  tenantId,
  'bedrock',
  'invoke',
  { prompt: 'Analyze this text...' },
  async (sanitizedData) => {
    // This function receives sanitized data
    return await bedrockClient.invoke(sanitizedData);
  }
);
```

### Complete Security Flow

```typescript
import { AISecurityService } from './ai-security';
import { PIIDetector } from './pii-detector';
import { AIAuditLogger } from './audit-logger';
import { ComplianceChecker } from './compliance-checker';

async function secureAIInvocation(
  service: string,
  operation: string,
  data: any,
  userId: string,
  tenantId: string
) {
  const startTime = Date.now();
  
  try {
    // 1. Check permissions
    const hasPermission = await securityService.checkAIServicePermission(
      userId,
      tenantId,
      service,
      operation
    );
    
    if (!hasPermission) {
      await auditLogger.logPermissionDenied(
        userId,
        tenantId,
        service,
        operation,
        'Insufficient permissions'
      );
      throw new Error('Permission denied');
    }
    
    // 2. Detect and sanitize PII
    const dataString = JSON.stringify(data);
    const piiResult = await piiDetector.detectPII(dataString);
    
    if (piiResult.hasPII) {
      await auditLogger.logSecurityEvent(
        userId,
        tenantId,
        service,
        'PII detected in request',
        { piiTypes: piiResult.entities.map(e => e.type) }
      );
    }
    
    // 3. Check compliance
    const complianceCheck = complianceChecker.checkAIServiceCompliance(
      service,
      'ap-south-1',
      ['customer_data'],
      piiResult.hasPII,
      true
    );
    
    if (!complianceCheck.compliant) {
      throw new Error(`Compliance violation: ${complianceCheck.violations[0].description}`);
    }
    
    // 4. Encrypt if needed
    const sanitizedData = piiResult.hasPII 
      ? JSON.parse(piiResult.redactedText)
      : data;
    
    // 5. Execute AI service call
    const result = await executeAIService(service, operation, sanitizedData);
    
    // 6. Log successful invocation
    await auditLogger.logAIInvocation({
      userId,
      tenantId,
      service,
      operation,
      action: `ai.${service}.${operation}` as any,
      status: 'success',
      details: {
        requestId: generateRequestId(),
        latency: Date.now() - startTime,
        cost: calculateCost(service, result),
        piiDetected: piiResult.hasPII,
      },
      metadata: {},
    });
    
    return result;
    
  } catch (error) {
    // Log failure
    await auditLogger.logAIInvocation({
      userId,
      tenantId,
      service,
      operation,
      action: `ai.${service}.${operation}` as any,
      status: 'failure',
      details: {
        requestId: generateRequestId(),
        latency: Date.now() - startTime,
        errorMessage: (error as Error).message,
      },
      metadata: {},
    });
    
    throw error;
  }
}
```

## Configuration

### Environment Variables

```bash
# AWS Configuration
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key

# KMS Configuration
AWS_KMS_KEY_ID=your_kms_key_id

# Audit Logging
AWS_AUDIT_TABLE_NAME=erp-ai-audit-logs
AWS_AUDIT_LOG_GROUP=/aws/erp/ai-audit

# Security Settings
ENABLE_PII_DETECTION=true
ENABLE_ENCRYPTION=true
ENABLE_AUDIT_LOGGING=true
```

### Security Configuration

```typescript
const securityConfig = {
  region: 'ap-south-1',
  kmsKeyId: process.env.AWS_KMS_KEY_ID,
  allowedRegions: ['ap-south-1'], // Mumbai only
  enablePiiDetection: true,
  enableEncryption: true,
};
```

## Best Practices

### 1. Always Sanitize Before AI Calls

```typescript
// ❌ Bad - sending raw data
await bedrockClient.invoke({ prompt: userInput });

// ✅ Good - sanitize first
const sanitized = await securityService.sanitizeForAI(userInput, userId);
await bedrockClient.invoke({ prompt: sanitized });
```

### 2. Log All AI Invocations

```typescript
// Always log AI service usage
await auditLogger.logAIInvocation({
  userId,
  tenantId,
  service: 'bedrock',
  operation: 'invoke',
  action: 'ai.bedrock.invoke',
  status: 'success',
  details: { /* ... */ },
  metadata: {},
});
```

### 3. Check Compliance Regularly

```typescript
// Run compliance checks periodically
const checks = [
  checker.checkDataResidency('customer_data', region, true),
  checker.checkRetentionCompliance('audit_logs', 100),
  // ... more checks
];

const report = checker.generateComplianceReport(checks);

if (report.criticalViolations > 0) {
  // Alert administrators
  await sendComplianceAlert(report);
}
```

### 4. Encrypt Sensitive Data

```typescript
// Encrypt before storing
const encrypted = await securityService.encryptSensitiveData(
  sensitiveData,
  { userId, purpose: 'storage' }
);

// Decrypt when needed
const decrypted = await securityService.decryptSensitiveData(
  encrypted,
  { userId, purpose: 'storage' }
);
```

## Compliance Requirements

### Indian Data Localization

All Indian customer data must be stored in India (ap-south-1 region):

```typescript
// ✅ Compliant
const region = 'ap-south-1'; // Mumbai

// ❌ Non-compliant
const region = 'us-east-1'; // US
```

### Data Retention

Financial and customer data must be retained for 7 years:

```typescript
const retentionPolicies = [
  {
    dataType: 'financial_data',
    retentionDays: 2555, // 7 years
    archiveAfterDays: 365,
  },
];
```

### PII Handling

PII must be encrypted and require user consent:

```typescript
const piiRules = [
  {
    piiType: 'AADHAAR',
    allowStorage: true,
    requiresEncryption: true,
    requiresConsent: true,
    allowedPurposes: ['identity_verification', 'kyc'],
  },
];
```

## Monitoring and Alerts

### Security Metrics

Monitor these key security metrics:

- PII detection rate
- Security violations per day
- Permission denials
- Encryption failures
- Compliance score

### Audit Reports

Generate regular audit reports:

```typescript
const stats = await auditLogger.getStatistics(
  tenantId,
  startDate,
  endDate
);

console.log(`Total Invocations: ${stats.totalInvocations}`);
console.log(`Security Violations: ${stats.securityViolations}`);
console.log(`Permission Denials: ${stats.permissionDenials}`);
```

## Troubleshooting

### PII Detection Issues

If PII is not being detected:

1. Check if Comprehend is enabled
2. Verify confidence threshold (default: 0.8)
3. Add custom regex patterns for specific formats

### Encryption Failures

If encryption fails:

1. Verify KMS key ID is correct
2. Check IAM permissions for KMS
3. Ensure encryption context matches

### Audit Log Issues

If logs are not appearing:

1. Check DynamoDB table exists
2. Verify CloudWatch log group exists
3. Check IAM permissions for logging

## Security Checklist

- [ ] PII detection enabled
- [ ] Encryption enabled for sensitive data
- [ ] Audit logging enabled
- [ ] Data residency validated (ap-south-1)
- [ ] Retention policies configured
- [ ] Compliance checks scheduled
- [ ] Security alerts configured
- [ ] IAM permissions properly scoped
- [ ] Regular security audits scheduled

## Related Documentation

- [AWS KMS Documentation](https://docs.aws.amazon.com/kms/)
- [AWS Comprehend PII Detection](https://docs.aws.amazon.com/comprehend/latest/dg/how-pii.html)
- [Indian Data Protection Bill](https://www.meity.gov.in/data-protection-framework)
- [RBAC Implementation](../rbac.ts)

## Support

For security issues or questions:
- Review audit logs in DynamoDB
- Check CloudWatch logs for errors
- Run compliance checker for violations
- Contact security team for critical issues
