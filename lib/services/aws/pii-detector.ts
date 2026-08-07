// @ts-nocheck
/**
 * PII Detector Service
 * 
 * Advanced PII detection and redaction for Indian context
 * Supports multiple detection methods:
 * - Regex patterns for common Indian identifiers
 * - AWS Comprehend for advanced NLP-based detection
 * - Custom business logic for context-aware detection
 */

import { ComprehendClient, DetectPiiEntitiesCommand, ContainsPiiEntitiesCommand } from '@aws-sdk/client-comprehend';

export interface PIIDetectionResult {
  hasPII: boolean;
  entities: PIIEntity[];
  redactedText: string;
  confidence: number;
}

export interface PIIEntity {
  type: PIIType;
  value: string;
  beginOffset: number;
  endOffset: number;
  score: number;
}

export type PIIType =
  | 'AADHAAR'
  | 'PAN'
  | 'GSTIN'
  | 'PHONE'
  | 'EMAIL'
  | 'ADDRESS'
  | 'NAME'
  | 'DATE_OF_BIRTH'
  | 'BANK_ACCOUNT'
  | 'IFSC'
  | 'CREDIT_CARD'
  | 'PIN_CODE'
  | 'PASSPORT'
  | 'DRIVING_LICENSE'
  | 'VOTER_ID'
  | 'UNKNOWN';

export interface PIIDetectorConfig {
  region: string;
  enableComprehend: boolean;
  confidenceThreshold: number;
  redactionStyle: 'full' | 'partial' | 'hash';
  preserveFormat: boolean;
}

/**
 * PII Detector Service
 */
export class PIIDetector {
  private comprehendClient: ComprehendClient;
  private config: PIIDetectorConfig;
  private patterns: Map<PIIType, RegExp[]>;
  
  constructor(config: PIIDetectorConfig) {
    this.config = config;
    this.comprehendClient = new ComprehendClient({ region: config.region });
    this.patterns = this.initializePatterns();
  }
  
  /**
   * Initialize regex patterns for Indian PII
   */
  private initializePatterns(): Map<PIIType, RegExp[]> {
    const patterns = new Map<PIIType, RegExp[]>();
    
    // Aadhaar patterns
    patterns.set('AADHAAR', [
      /\b\d{12}\b/g,
      /\b\d{4}\s\d{4}\s\d{4}\b/g,
      /\b\d{4}-\d{4}-\d{4}\b/g,
    ]);
    
    // PAN patterns
    patterns.set('PAN', [
      /\b[A-Z]{5}\d{4}[A-Z]\b/g,
      /\b[A-Z]{3}[ABCFGHLJPT][A-Z]\d{4}[A-Z]\b/g, // Valid PAN format
    ]);
    
    // GSTIN patterns
    patterns.set('GSTIN', [
      /\b\d{2}[A-Z]{5}\d{4}[A-Z]\d[Z][A-Z\d]\b/g,
    ]);
    
    // Phone patterns
    patterns.set('PHONE', [
      /\b[6-9]\d{9}\b/g, // Indian mobile
      /\b0\d{2,4}-?\d{6,8}\b/g, // Landline
      /\+91[-\s]?[6-9]\d{9}\b/g, // With country code
      /\b91[6-9]\d{9}\b/g, // Without +
    ]);
    
    // Email patterns
    patterns.set('EMAIL', [
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/gi,
    ]);
    
    // Bank account patterns
    patterns.set('BANK_ACCOUNT', [
      /\b\d{9,18}\b/g, // Indian bank accounts are 9-18 digits
    ]);
    
    // IFSC patterns
    patterns.set('IFSC', [
      /\b[A-Z]{4}0[A-Z0-9]{6}\b/g,
    ]);
    
    // PIN code patterns
    patterns.set('PIN_CODE', [
      /\b[1-9]\d{5}\b/g,
    ]);
    
    // Credit card patterns
    patterns.set('CREDIT_CARD', [
      /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g,
    ]);
    
    // Date patterns (potential DOB)
    patterns.set('DATE_OF_BIRTH', [
      /\b\d{2}[-/]\d{2}[-/]\d{4}\b/g,
      /\b\d{4}[-/]\d{2}[-/]\d{2}\b/g,
    ]);
    
    // Passport patterns
    patterns.set('PASSPORT', [
      /\b[A-Z]\d{7}\b/g, // Indian passport format
    ]);
    
    // Driving license patterns
    patterns.set('DRIVING_LICENSE', [
      /\b[A-Z]{2}\d{13}\b/g, // New format
      /\b[A-Z]{2}-\d{13}\b/g,
    ]);
    
    // Voter ID patterns
    patterns.set('VOTER_ID', [
      /\b[A-Z]{3}\d{7}\b/g,
    ]);
    
    return patterns;
  }
  
  /**
   * Detect PII in text using multiple methods
   */
  async detectPII(text: string): Promise<PIIDetectionResult> {
    const entities: PIIEntity[] = [];
    
    // Method 1: Regex-based detection
    const regexEntities = this.detectWithRegex(text);
    entities.push(...regexEntities);
    
    // Method 2: AWS Comprehend (if enabled)
    if (this.config.enableComprehend) {
      try {
        const comprehendEntities = await this.detectWithComprehend(text);
        entities.push(...comprehendEntities);
      } catch (error) {
        console.error('Comprehend PII detection failed:', error);
      }
    }
    
    // Remove duplicates and sort by offset
    const uniqueEntities = this.deduplicateEntities(entities);
    uniqueEntities.sort((a, b) => a.beginOffset - b.beginOffset);
    
    // Calculate overall confidence
    const confidence = uniqueEntities.length > 0
      ? uniqueEntities.reduce((sum, e) => sum + e.score, 0) / uniqueEntities.length
      : 1.0;
    
    // Redact PII
    const redactedText = this.redactPII(text, uniqueEntities);
    
    return {
      hasPII: uniqueEntities.length > 0,
      entities: uniqueEntities,
      redactedText,
      confidence,
    };
  }
  
  /**
   * Detect PII using regex patterns
   */
  private detectWithRegex(text: string): PIIEntity[] {
    const entities: PIIEntity[] = [];
    
    this.patterns.forEach((patterns, type) => {
      patterns.forEach(pattern => {
        const matches = Array.from(text.matchAll(pattern));
        
        for (const match of matches) {
          if (match.index !== undefined) {
            // Additional validation for specific types
            if (this.validatePIIType(type, match[0])) {
              entities.push({
                type,
                value: match[0],
                beginOffset: match.index,
                endOffset: match.index + match[0].length,
                score: 0.9, // High confidence for regex matches
              });
            }
          }
        }
      });
    });
    
    return entities;
  }
  
  /**
   * Validate PII based on type-specific rules
   */
  private validatePIIType(type: PIIType, value: string): boolean {
    switch (type) {
      case 'AADHAAR':
        return this.validateAadhaar(value);
      case 'PAN':
        return this.validatePAN(value);
      case 'GSTIN':
        return this.validateGSTIN(value);
      case 'IFSC':
        return this.validateIFSC(value);
      default:
        return true;
    }
  }
  
  /**
   * Validate Aadhaar number using Verhoeff algorithm
   */
  private validateAadhaar(aadhaar: string): boolean {
    const cleaned = aadhaar.replace(/\s|-/g, '');
    if (cleaned.length !== 12) return false;
    
    // Verhoeff algorithm for Aadhaar validation
    const d = [
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
      [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
      [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
      [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
      [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
      [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
      [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
      [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
      [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
    ];
    
    const p = [
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
      [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
      [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
      [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
      [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
      [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
      [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
    ];
    
    let c = 0;
    const reversedDigits = cleaned.split('').reverse().map(Number);
    
    for (let i = 0; i < reversedDigits.length; i++) {
      c = d[c][p[i % 8][reversedDigits[i]]];
    }
    
    return c === 0;
  }
  
  /**
   * Validate PAN format
   */
  private validatePAN(pan: string): boolean {
    // PAN format: AAAAA9999A
    // First 5: Letters, Next 4: Numbers, Last: Letter
    return /^[A-Z]{5}\d{4}[A-Z]$/.test(pan);
  }
  
  /**
   * Validate GSTIN format
   */
  private validateGSTIN(gstin: string): boolean {
    // GSTIN format: 99AAAAA9999A9Z9
    return /^\d{2}[A-Z]{5}\d{4}[A-Z]\d[Z][A-Z\d]$/.test(gstin);
  }
  
  /**
   * Validate IFSC code format
   */
  private validateIFSC(ifsc: string): boolean {
    // IFSC format: AAAA0999999
    return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc);
  }
  
  /**
   * Detect PII using AWS Comprehend
   */
  private async detectWithComprehend(text: string): Promise<PIIEntity[]> {
    const command = new DetectPiiEntitiesCommand({
      Text: text,
      LanguageCode: 'en',
    });
    
    const response = await this.comprehendClient.send(command);
    
    return (response.Entities || [])
      .filter(entity => (entity.Score || 0) >= this.config.confidenceThreshold)
      .map(entity => ({
        type: this.mapComprehendType(entity.Type || ''),
        value: text.substring(entity.BeginOffset || 0, entity.EndOffset || 0),
        beginOffset: entity.BeginOffset || 0,
        endOffset: entity.EndOffset || 0,
        score: entity.Score || 0,
      }));
  }
  
  /**
   * Map AWS Comprehend PII types to our types
   */
  private mapComprehendType(comprehendType: string): PIIType {
    const typeMap: Record<string, PIIType> = {
      'EMAIL': 'EMAIL',
      'PHONE': 'PHONE',
      'NAME': 'NAME',
      'ADDRESS': 'ADDRESS',
      'CREDIT_DEBIT_NUMBER': 'CREDIT_CARD',
      'DATE_TIME': 'DATE_OF_BIRTH',
      'BANK_ACCOUNT_NUMBER': 'BANK_ACCOUNT',
      'BANK_ROUTING': 'IFSC',
    };
    
    return typeMap[comprehendType] || 'UNKNOWN';
  }
  
  /**
   * Remove duplicate entities
   */
  private deduplicateEntities(entities: PIIEntity[]): PIIEntity[] {
    const seen = new Set<string>();
    const unique: PIIEntity[] = [];
    
    for (const entity of entities) {
      const key = `${entity.type}-${entity.beginOffset}-${entity.endOffset}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(entity);
      }
    }
    
    return unique;
  }
  
  /**
   * Redact PII from text
   */
  private redactPII(text: string, entities: PIIEntity[]): string {
    let redacted = text;
    
    // Sort entities in reverse order to maintain string positions
    const sortedEntities = [...entities].sort((a, b) => b.beginOffset - a.beginOffset);
    
    for (const entity of sortedEntities) {
      const before = redacted.substring(0, entity.beginOffset);
      const after = redacted.substring(entity.endOffset);
      const replacement = this.getRedactionReplacement(entity);
      
      redacted = before + replacement + after;
    }
    
    return redacted;
  }
  
  /**
   * Get redaction replacement based on style
   */
  private getRedactionReplacement(entity: PIIEntity): string {
    switch (this.config.redactionStyle) {
      case 'full':
        return `[${entity.type}_REDACTED]`;
      
      case 'partial':
        return this.partialRedact(entity);
      
      case 'hash':
        return this.hashValue(entity.value);
      
      default:
        return `[${entity.type}_REDACTED]`;
    }
  }
  
  /**
   * Partially redact value (show first/last few characters)
   */
  private partialRedact(entity: PIIEntity): string {
    const value = entity.value;
    
    if (value.length <= 4) {
      return '*'.repeat(value.length);
    }
    
    const showChars = Math.min(2, Math.floor(value.length / 4));
    const first = value.substring(0, showChars);
    const last = value.substring(value.length - showChars);
    const middle = '*'.repeat(value.length - (showChars * 2));
    
    return first + middle + last;
  }
  
  /**
   * Hash value for consistent redaction
   */
  private hashValue(value: string): string {
    let hash = 0;
    for (let i = 0; i < value.length; i++) {
      const char = value.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return `[HASH_${Math.abs(hash).toString(16).toUpperCase()}]`;
  }
  
  /**
   * Check if text contains PII (quick check)
   */
  async containsPII(text: string): Promise<boolean> {
    // Quick regex check first
    const patternValues = Array.from(this.patterns.values());
    for (const patterns of patternValues) {
      for (const pattern of patterns) {
        if (pattern.test(text)) {
          return true;
        }
      }
    }
    
    // If Comprehend is enabled, do a quick check
    if (this.config.enableComprehend) {
      try {
        const command = new ContainsPiiEntitiesCommand({
          Text: text,
          LanguageCode: 'en',
        });
        
        const response = await this.comprehendClient.send(command);
        
        return (response.Labels || []).some(
          label => (label.Score || 0) >= this.config.confidenceThreshold
        );
      } catch (error) {
        console.error('Comprehend contains PII check failed:', error);
      }
    }
    
    return false;
  }
}

/**
 * Create default PII detector configuration
 */
export function createDefaultPIIDetectorConfig(region: string = 'ap-south-1'): PIIDetectorConfig {
  return {
    region,
    enableComprehend: true,
    confidenceThreshold: 0.8,
    redactionStyle: 'full',
    preserveFormat: false,
  };
}
