// @ts-nocheck
/**
 * Security Implementation Examples
 * 
 * Demonstrates how to use the AI security services
 */

import { AISecurityService, createDefaultSecurityConfig, withSecurity } from './ai-security';
import { PIIDetector, createDefaultPIIDetectorConfig } from './pii-detector';
import { AIAuditLogger, createDefaultAuditLoggerConfig } from './audit-logger';
import { ComplianceChecker, createDefaultComplianceConfig } from './compliance-checker';

// Initialize services
const securityService = new AISecurityService(createDefaultSecurityConfig());
const piiDetector = new PIIDetector(createDefaultPIIDetectorConfig());
const auditLogger = new AIAuditLogger(createDefaultAuditLoggerConfig());
const complianceChecker = new ComplianceChecker(createDefaultComplianceConfig());

/**
 * Example 1: Basic PII Detection and Sanitization
 */
export async function example1_PIIDetection() {
  const userInput = `
    My name is Rajesh Kumar.
    Contact me at 9876543210 or rajesh@example.com
    My PAN is ABCDE1234F
    Aadhaar: 1234 5678 9012
  `;
  
  console.log('=== Example 1: PII Detection ===\n');
  
  // Detect PII
  const result = await piiDetector.detectPII(userInput);
  
  console.log('Has PII:', result.hasPII);
  console.log('Confidence:', result.confidence);
  console.log('\nDetected Entities:');
  result.entities.forEach(entity => {
    console.log(`- ${entity.type}: ${entity.value} (score: ${entity.score})`);
  });
  
  console.log('\nRedacted Text:');
  console.log(result.redactedText);
  
  return result;
}

/**
 * Example 2: Secure AI Service Call
 */
export async function example2_SecureAICall() {
  console.log('\n=== Example 2: Secure AI Service Call ===\n');
  
  const userId = 'user_123';
  const tenantId = 'tenant_456';
  const userPrompt = 'Analyze sales for customer with phone 9876543210';
  
  // Use security wrapper
  const result = await withSecurity(
    securityService,
    userId,
    tenantId,
    'bedrock',
    'invoke',
    { prompt: userPrompt },
    async (sanitizedData) => {
      console.log('Sanitized prompt:', sanitizedData.prompt);
      
      // Simulate AI service call
      return {
        response: 'Sales analysis completed',
        tokens: 150,
      };
    }
  );
  
  console.log('AI Response:', result);
  
  return result;
}

/**
 * Example 3: Audit Logging
 */
export async function example3_AuditLogging() {
  console.log('\n=== Example 3: Audit Logging ===\n');
  
  const userId = 'user_123';
  const tenantId = 'tenant_456';
  
  // Log successful AI invocation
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
      inputSize: 1024,
      outputSize: 512,
    },
    metadata: {
      modelId: 'gpt-4',
      temperature: 0.7,
    },
  });
  
  console.log('Logged AI invocation');
  
  // Log security event
  await auditLogger.logSecurityEvent(
    userId,
    tenantId,
    'bedrock',
    'PII detected in request',
    {
      requestId: 'req_' + Date.now(),
      piiDetected: true,
    }
  );
  
  console.log('Logged security event');
  
  // Flush logs
  await auditLogger.flush();
  console.log('Flushed audit logs');
  
  // Query logs
  const logs = await auditLogger.queryLogs({
    tenantId,
    service: 'bedrock',
    limit: 10,
  });
  
  console.log(`\nFound ${logs.length} audit logs`);
  
  // Get statistics
  const stats = await auditLogger.getStatistics(
    tenantId,
    new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
    new Date()
  );
  
  console.log('\nAudit Statistics:');
  console.log('- Total Invocations:', stats.totalInvocations);
  console.log('- Successful:', stats.successfulInvocations);
  console.log('- Failed:', stats.failedInvocations);
  console.log('- Total Cost: $', stats.totalCost.toFixed(4));
  console.log('- Average Latency:', stats.averageLatency.toFixed(0), 'ms');
  console.log('- Cache Hit Rate:', stats.cacheHitRate.toFixed(1), '%');
  
  return stats;
}

/**
 * Example 4: Compliance Checking
 */
export async function example4_ComplianceChecking() {
  console.log('\n=== Example 4: Compliance Checking ===\n');
  
  // Check data residency
  const residencyCheck = complianceChecker.checkDataResidency(
    'customer_data',
    'ap-south-1',
    true // contains PII
  );
  
  console.log('Data Residency Check:');
  console.log('- Compliant:', residencyCheck.compliant);
  console.log('- Violations:', residencyCheck.violations.length);
  console.log('- Warnings:', residencyCheck.warnings.length);
  
  // Check retention compliance
  const retentionCheck = complianceChecker.checkRetentionCompliance(
    'financial_data',
    800 // 800 days old
  );
  
  console.log('\nRetention Check:');
  console.log('- Compliant:', retentionCheck.compliant);
  console.log('- Violations:', retentionCheck.violations.length);
  
  // Check PII handling
  const piiCheck = complianceChecker.checkPIIHandling(
    'AADHAAR',
    'identity_verification',
    true, // has consent
    true  // is encrypted
  );
  
  console.log('\nPII Handling Check:');
  console.log('- Compliant:', piiCheck.compliant);
  console.log('- Violations:', piiCheck.violations.length);
  
  // Check AI service compliance
  const aiCheck = complianceChecker.checkAIServiceCompliance(
    'bedrock',
    'ap-south-1',
    ['customer_data', 'transaction_data'],
    true, // contains PII
    true  // has audit log
  );
  
  console.log('\nAI Service Compliance Check:');
  console.log('- Compliant:', aiCheck.compliant);
  console.log('- Violations:', aiCheck.violations.length);
  
  // Generate compliance report
  const report = complianceChecker.generateComplianceReport([
    residencyCheck,
    retentionCheck,
    piiCheck,
    aiCheck,
  ]);
  
  console.log('\n=== Compliance Report ===');
  console.log('Overall Compliance:', report.overallCompliance);
  console.log('Compliance Score:', report.complianceScore, '/100');
  console.log('Total Checks:', report.totalChecks);
  console.log('Passed:', report.passedChecks);
  console.log('Failed:', report.failedChecks);
  console.log('Critical Violations:', report.criticalViolations);
  console.log('High Violations:', report.highViolations);
  console.log('Warnings:', report.totalWarnings);
  console.log('\nSummary:', report.summary);
  
  if (report.violations.length > 0) {
    console.log('\nViolations:');
    report.violations.forEach((v, i) => {
      console.log(`${i + 1}. [${v.severity.toUpperCase()}] ${v.description}`);
      console.log(`   Regulation: ${v.regulation}`);
      console.log(`   Remediation: ${v.remediation}`);
    });
  }
  
  if (report.recommendations.length > 0) {
    console.log('\nRecommendations:');
    report.recommendations.forEach((r, i) => {
      console.log(`${i + 1}. ${r}`);
    });
  }
  
  return report;
}

/**
 * Example 5: Data Encryption
 */
export async function example5_DataEncryption() {
  console.log('\n=== Example 5: Data Encryption ===\n');
  
  const sensitiveData = {
    customerName: 'Rajesh Kumar',
    aadhaar: '1234 5678 9012',
    pan: 'ABCDE1234F',
    bankAccount: '1234567890',
  };
  
  console.log('Original Data:', sensitiveData);
  
  // Encrypt data
  const encrypted = await securityService.encryptSensitiveData(
    sensitiveData,
    {
      userId: 'user_123',
      purpose: 'storage',
    }
  );
  
  console.log('\nEncrypted:', encrypted.substring(0, 50) + '...');
  
  // Decrypt data
  const decrypted = await securityService.decryptSensitiveData(
    encrypted,
    {
      userId: 'user_123',
      purpose: 'storage',
    }
  );
  
  console.log('\nDecrypted:', decrypted);
  
  return { encrypted, decrypted };
}

/**
 * Example 6: Complete Security Flow
 */
export async function example6_CompleteSecurityFlow() {
  console.log('\n=== Example 6: Complete Security Flow ===\n');
  
  const userId = 'user_123';
  const tenantId = 'tenant_456';
  const service = 'bedrock';
  const operation = 'invoke';
  
  const userInput = `
    Analyze customer Rajesh Kumar (phone: 9876543210)
    Recent purchase: ₹50,000
    Credit limit: ₹100,000
  `;
  
  const startTime = Date.now();
  
  try {
    // Step 1: Check permissions
    console.log('1. Checking permissions...');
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
    console.log('   ✓ Permission granted');
    
    // Step 2: Detect PII
    console.log('\n2. Detecting PII...');
    const piiResult = await piiDetector.detectPII(userInput);
    console.log(`   Found ${piiResult.entities.length} PII entities`);
    
    if (piiResult.hasPII) {
      await auditLogger.logSecurityEvent(
        userId,
        tenantId,
        service,
        'PII detected in request',
        {
          requestId: 'req_' + Date.now(),
          piiDetected: true,
        }
      );
      console.log('   ✓ PII logged');
    }
    
    // Step 3: Check compliance
    console.log('\n3. Checking compliance...');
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
    console.log('   ✓ Compliance check passed');
    
    // Step 4: Sanitize data
    console.log('\n4. Sanitizing data...');
    const sanitizedInput = piiResult.redactedText;
    console.log('   ✓ Data sanitized');
    
    // Step 5: Execute AI service (simulated)
    console.log('\n5. Executing AI service...');
    const aiResult = {
      analysis: 'Customer has good credit history',
      recommendation: 'Approve credit increase',
      confidence: 0.85,
    };
    console.log('   ✓ AI service completed');
    
    // Step 6: Log successful invocation
    console.log('\n6. Logging invocation...');
    await auditLogger.logAIInvocation({
      userId,
      tenantId,
      service,
      operation,
      action: 'ai.bedrock.invoke',
      status: 'success',
      details: {
        requestId: 'req_' + Date.now(),
        latency: Date.now() - startTime,
        cost: 0.002,
        piiDetected: piiResult.hasPII,
        inputSize: userInput.length,
        outputSize: JSON.stringify(aiResult).length,
      },
      metadata: {
        modelId: 'gpt-4',
      },
    });
    console.log('   ✓ Invocation logged');
    
    // Step 7: Flush logs
    await auditLogger.flush();
    
    console.log('\n✅ Security flow completed successfully');
    console.log(`Total time: ${Date.now() - startTime}ms`);
    
    return aiResult;
    
  } catch (error) {
    console.error('\n❌ Security flow failed:', (error as Error).message);
    
    // Log failure
    await auditLogger.logAIInvocation({
      userId,
      tenantId,
      service,
      operation,
      action: 'ai.bedrock.invoke',
      status: 'failure',
      details: {
        requestId: 'req_' + Date.now(),
        latency: Date.now() - startTime,
        errorMessage: (error as Error).message,
      },
      metadata: {},
    });
    
    await auditLogger.flush();
    
    throw error;
  }
}

/**
 * Run all examples
 */
export async function runAllExamples() {
  try {
    await example1_PIIDetection();
    await example2_SecureAICall();
    await example3_AuditLogging();
    await example4_ComplianceChecking();
    await example5_DataEncryption();
    await example6_CompleteSecurityFlow();
    
    console.log('\n✅ All examples completed successfully');
    
    // Cleanup
    await auditLogger.shutdown();
    
  } catch (error) {
    console.error('\n❌ Example failed:', error);
    await auditLogger.shutdown();
    throw error;
  }
}

// Run examples if executed directly
if (require.main === module) {
  runAllExamples()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}
