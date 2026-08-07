// @ts-nocheck
/**
 * AI Security Service
 * 
 * Provides security controls for AWS AI services including:
 * - PII detection and redaction
 * - Data encryption in transit and at rest
 * - IAM role-based access controls
 * - Data residency validation
 * - Security auditing
 * 
 * @requires @aws-sdk/client-kms - Install with: npm install @aws-sdk/client-kms
 * @requires @aws-sdk/client-comprehend - Already installed
 */

// Note: Install @aws-sdk/client-kms before using encryption features
// npm install @aws-sdk/client-kms
import type { KMSClient, EncryptCommand, DecryptCommand } from '@aws-sdk/client-kms';
import { ComprehendClient, DetectPiiEntitiesCommand } from '@aws-sdk/client-comprehend';

interface SecurityConfig {
  region: string;
  kmsKeyId: string;
  allowedRegions: string[];
  enablePiiDetection: boolean;
  enableEncryption: boolean;
}

interface PIIEntity {
  type: string;
  score: number;
  beginOffset: number;
  endOffset: number;
}

interface SecurityValidation {
  isValid: boolean;
  violations: string[];
  sanitizedData?: any;
}

/**
 * Main AI Security Service
 * Handles all security aspects of AI service interactions
 */
export class AISecurityService {
  private kmsClient: any; // KMSClient - requires @aws-sdk/client-kms
  private comprehendClient: ComprehendClient;
  private config: SecurityConfig;
  private piiPatterns: RegExp[];
  
  constructor(config: SecurityConfig) {
    this.config = config;
    
    // Initialize KMS client if encryption is enabled
    if (config.enableEncryption) {
      try {
        const { KMSClient } = require('@aws-sdk/client-kms');
        this.kmsClient = new KMSClient({ region: config.region });
      } catch (error) {
        console.warn('KMS client not available. Install @aws-sdk/client-kms for encryption features.');
        this.kmsClient = null;
      }
    }
    
    this.comprehendClient = new ComprehendClient({ region: config.region });
    
    // Initialize PII detection patterns for Indian context
    this.piiPatterns = [
      /\b\d{12}\b/g, // Aadhaar number (12 digits)
      /\b\d{4}\s?\d{4}\s?\d{4}\b/g, // Aadhaar with spaces
      /\b[A-Z]{5}\d{4}[A-Z]\b/g, // PAN card
      /\b\d{2}[A-Z]{5}\d{4}[A-Z]\d[Z][A-Z\d]\b/g, // GSTIN
      /\b\d{10}\b/g, // Indian phone numbers
      /\b[6-9]\d{9}\b/g, // Indian mobile numbers
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/gi, // Email addresses
      /\b\d{6}\b/g, // PIN codes
      /\b[A-Z]{4}0[A-Z0-9]{6}\b/g, // IFSC codes
      /\b\d{2}\/\d{2}\/\d{4}\b/g, // Dates (potential DOB)
    ];
  }
  
  /**
   * Sanitize text by removing PII before sending to AI services
   */
  async sanitizeForAI(text: string, userId: string): Promise<string> {
    if (!this.config.enablePiiDetection) {
      return text;
    }
    
    let sanitized = text;
    
    // First pass: Use regex patterns for quick detection
    this.piiPatterns.forEach((pattern, index) => {
      sanitized = sanitized.replace(pattern, this.getRedactionPlaceholder(index));
    });
    
    // Second pass: Use AWS Comprehend for advanced PII detection
    try {
      const piiEntities = await this.detectPIIWithComprehend(text);
      
      // Sort entities by offset in reverse order to maintain string positions
      piiEntities.sort((a, b) => b.beginOffset - a.beginOffset);
      
      // Redact detected PII
      for (const entity of piiEntities) {
        if (entity.score > 0.8) { // High confidence threshold
          const before = sanitized.substring(0, entity.beginOffset);
          const after = sanitized.substring(entity.endOffset);
          sanitized = before + `[${entity.type}_REDACTED]` + after;
        }
      }
    } catch (error) {
      console.error('AWS Comprehend PII detection failed, using regex only:', error);
    }
    
    return sanitized;
  }
  
  /**
   * Detect PII using AWS Comprehend
   */
  private async detectPIIWithComprehend(text: string): Promise<PIIEntity[]> {
    const command = new DetectPiiEntitiesCommand({
      Text: text,
      LanguageCode: 'en', // Comprehend supports English for PII
    });
    
    const response = await this.comprehendClient.send(command);
    
    return (response.Entities || []).map(entity => ({
      type: entity.Type || 'UNKNOWN',
      score: entity.Score || 0,
      beginOffset: entity.BeginOffset || 0,
      endOffset: entity.EndOffset || 0,
    }));
  }
  
  /**
   * Get redaction placeholder based on pattern type
   */
  private getRedactionPlaceholder(patternIndex: number): string {
    const placeholders = [
      '[AADHAAR_REDACTED]',
      '[AADHAAR_REDACTED]',
      '[PAN_REDACTED]',
      '[GSTIN_REDACTED]',
      '[PHONE_REDACTED]',
      '[MOBILE_REDACTED]',
      '[EMAIL_REDACTED]',
      '[PINCODE_REDACTED]',
      '[IFSC_REDACTED]',
      '[DATE_REDACTED]',
    ];
    
    return placeholders[patternIndex] || '[PII_REDACTED]';
  }
  
  /**
   * Encrypt sensitive data before sending to AWS services
   */
  async encryptSensitiveData(data: any, context?: Record<string, string>): Promise<string> {
    if (!this.config.enableEncryption || !this.kmsClient) {
      console.warn('Encryption not available. Returning unencrypted data.');
      return JSON.stringify(data);
    }
    
    const plaintext = JSON.stringify(data);
    
    const { EncryptCommand } = require('@aws-sdk/client-kms');
    const command = new EncryptCommand({
      KeyId: this.config.kmsKeyId,
      Plaintext: Buffer.from(plaintext),
      EncryptionContext: context,
    });
    
    const response = await this.kmsClient.send(command);
    
    if (!response.CiphertextBlob) {
      throw new Error('Encryption failed: No ciphertext returned');
    }
    
    return Buffer.from(response.CiphertextBlob).toString('base64');
  }
  
  /**
   * Decrypt sensitive data received from AWS services
   */
  async decryptSensitiveData(encrypted: string, context?: Record<string, string>): Promise<any> {
    if (!this.config.enableEncryption || !this.kmsClient) {
      console.warn('Decryption not available. Returning data as-is.');
      return JSON.parse(encrypted);
    }
    
    const { DecryptCommand } = require('@aws-sdk/client-kms');
    const command = new DecryptCommand({
      CiphertextBlob: Buffer.from(encrypted, 'base64'),
      EncryptionContext: context,
    });
    
    const response = await this.kmsClient.send(command);
    
    if (!response.Plaintext) {
      throw new Error('Decryption failed: No plaintext returned');
    }
    
    const plaintext = Buffer.from(response.Plaintext).toString();
    return JSON.parse(plaintext);
  }
  
  /**
   * Validate data residency requirements
   */
  validateDataResidency(region: string): boolean {
    return this.config.allowedRegions.includes(region);
  }
  
  /**
   * Validate security requirements before AI service call
   */
  async validateSecurityRequirements(
    data: any,
    region: string,
    userId: string,
    tenantId: string
  ): Promise<SecurityValidation> {
    const violations: string[] = [];
    
    // Check data residency
    if (!this.validateDataResidency(region)) {
      violations.push(`Data residency violation: Region ${region} not allowed`);
    }
    
    // Check for PII in data
    const dataString = JSON.stringify(data);
    const hasPII = this.piiPatterns.some(pattern => pattern.test(dataString));
    
    if (hasPII && this.config.enablePiiDetection) {
      violations.push('PII detected in data - sanitization required');
    }
    
    // Validate user permissions (placeholder - integrate with RBAC)
    if (!userId || !tenantId) {
      violations.push('Missing user or tenant identification');
    }
    
    return {
      isValid: violations.length === 0,
      violations,
      sanitizedData: hasPII ? await this.sanitizeForAI(dataString, userId) : data,
    };
  }
  
  /**
   * Check if user has permission to use AI service
   */
  async checkAIServicePermission(
    userId: string,
    tenantId: string,
    service: string,
    operation: string
  ): Promise<boolean> {
    // This should integrate with your RBAC system
    // For now, return true - implement actual permission checks
    
    // Example permission structure:
    // - ai:bedrock:invoke
    // - ai:translate:translate
    // - ai:transcribe:transcribe
    // - ai:comprehend:analyze
    
    const requiredPermission = `ai:${service}:${operation}`;
    
    // TODO: Integrate with lib/services/rbac.ts
    // const hasPermission = await rbacService.checkPermission(userId, requiredPermission);
    
    return true; // Placeholder
  }
  
  /**
   * Generate security context for audit logging
   */
  generateSecurityContext(
    userId: string,
    tenantId: string,
    service: string,
    operation: string,
    dataClassification: 'public' | 'internal' | 'confidential' | 'restricted'
  ): Record<string, string> {
    return {
      userId,
      tenantId,
      service,
      operation,
      dataClassification,
      timestamp: new Date().toISOString(),
      region: this.config.region,
    };
  }
  
  /**
   * Validate encryption context
   */
  validateEncryptionContext(
    context: Record<string, string>,
    expectedContext: Record<string, string>
  ): boolean {
    for (const [key, value] of Object.entries(expectedContext)) {
      if (context[key] !== value) {
        return false;
      }
    }
    return true;
  }
}

/**
 * Create default security configuration
 */
export function createDefaultSecurityConfig(region: string = 'ap-south-1'): SecurityConfig {
  return {
    region,
    kmsKeyId: process.env.AWS_KMS_KEY_ID || '',
    allowedRegions: ['ap-south-1'], // Mumbai region only for Indian data
    enablePiiDetection: true,
    enableEncryption: true,
  };
}

/**
 * Security middleware for AI service calls
 */
export async function withSecurity<T>(
  securityService: AISecurityService,
  userId: string,
  tenantId: string,
  service: string,
  operation: string,
  data: any,
  fn: (sanitizedData: any) => Promise<T>
): Promise<T> {
  // Validate permissions
  const hasPermission = await securityService.checkAIServicePermission(
    userId,
    tenantId,
    service,
    operation
  );
  
  if (!hasPermission) {
    throw new Error(`User ${userId} does not have permission for ${service}:${operation}`);
  }
  
  // Validate security requirements
  const validation = await securityService.validateSecurityRequirements(
    data,
    'ap-south-1',
    userId,
    tenantId
  );
  
  if (!validation.isValid) {
    throw new Error(`Security validation failed: ${validation.violations.join(', ')}`);
  }
  
  // Execute with sanitized data
  return await fn(validation.sanitizedData);
}
