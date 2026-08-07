// @ts-nocheck
/**
 * Compliance Checker Service
 * 
 * Ensures compliance with data protection regulations including:
 * - Data residency requirements (Indian data stays in India)
 * - GDPR-like privacy requirements
 * - Industry-specific compliance (financial, healthcare)
 * - Audit trail requirements
 * - Data retention policies
 */

export interface ComplianceConfig {
  region: string;
  allowedRegions: string[];
  dataResidencyRules: DataResidencyRule[];
  retentionPolicies: RetentionPolicy[];
  encryptionRequired: boolean;
  auditRequired: boolean;
  piiHandlingRules: PIIHandlingRule[];
}

export interface DataResidencyRule {
  dataType: DataType;
  allowedRegions: string[];
  requiresEncryption: boolean;
  requiresAudit: boolean;
}

export interface RetentionPolicy {
  dataType: DataType;
  retentionDays: number;
  archiveAfterDays?: number;
  deleteAfterDays?: number;
}

export interface PIIHandlingRule {
  piiType: string;
  allowStorage: boolean;
  requiresEncryption: boolean;
  requiresConsent: boolean;
  allowedPurposes: string[];
}

export type DataType =
  | 'customer_data'
  | 'financial_data'
  | 'employee_data'
  | 'transaction_data'
  | 'ai_training_data'
  | 'ai_predictions'
  | 'audit_logs'
  | 'system_logs';

export interface ComplianceCheckResult {
  compliant: boolean;
  violations: ComplianceViolation[];
  warnings: ComplianceWarning[];
  recommendations: string[];
}

export interface ComplianceViolation {
  type: ViolationType;
  severity: 'critical' | 'high' | 'medium' | 'low';
  description: string;
  regulation: string;
  remediation: string;
}

export interface ComplianceWarning {
  type: string;
  description: string;
  recommendation: string;
}

export type ViolationType =
  | 'data_residency'
  | 'encryption'
  | 'retention'
  | 'pii_handling'
  | 'audit_trail'
  | 'consent'
  | 'access_control';

/**
 * Compliance Checker Service
 */
export class ComplianceChecker {
  private config: ComplianceConfig;
  
  constructor(config: ComplianceConfig) {
    this.config = config;
  }
  
  /**
   * Check data residency compliance
   */
  checkDataResidency(
    dataType: DataType,
    region: string,
    containsPII: boolean
  ): ComplianceCheckResult {
    const violations: ComplianceViolation[] = [];
    const warnings: ComplianceWarning[] = [];
    const recommendations: string[] = [];
    
    // Find applicable residency rule
    const rule = this.config.dataResidencyRules.find(r => r.dataType === dataType);
    
    if (!rule) {
      warnings.push({
        type: 'missing_rule',
        description: `No data residency rule defined for ${dataType}`,
        recommendation: 'Define explicit data residency rules for this data type',
      });
    } else {
      // Check if region is allowed
      if (!rule.allowedRegions.includes(region)) {
        violations.push({
          type: 'data_residency',
          severity: 'critical',
          description: `Data type ${dataType} cannot be stored in region ${region}`,
          regulation: 'Data Localization Requirements',
          remediation: `Move data to one of the allowed regions: ${rule.allowedRegions.join(', ')}`,
        });
      }
      
      // Check encryption requirement
      if (rule.requiresEncryption && !this.config.encryptionRequired) {
        violations.push({
          type: 'encryption',
          severity: 'high',
          description: `Data type ${dataType} requires encryption but encryption is not enabled`,
          regulation: 'Data Protection Act',
          remediation: 'Enable encryption for this data type',
        });
      }
      
      // Check audit requirement
      if (rule.requiresAudit && !this.config.auditRequired) {
        violations.push({
          type: 'audit_trail',
          severity: 'high',
          description: `Data type ${dataType} requires audit logging but auditing is not enabled`,
          regulation: 'Compliance and Audit Requirements',
          remediation: 'Enable audit logging for this data type',
        });
      }
    }
    
    // Special checks for Indian data
    if (containsPII && region !== 'ap-south-1') {
      violations.push({
        type: 'data_residency',
        severity: 'critical',
        description: 'Indian PII data must be stored in India (ap-south-1 region)',
        regulation: 'Personal Data Protection Bill (India)',
        remediation: 'Store all Indian PII data in Mumbai (ap-south-1) region',
      });
    }
    
    // Recommendations
    if (dataType === 'financial_data' || dataType === 'customer_data') {
      recommendations.push('Consider implementing data masking for non-production environments');
      recommendations.push('Implement regular compliance audits');
    }
    
    return {
      compliant: violations.length === 0,
      violations,
      warnings,
      recommendations,
    };
  }
  
  /**
   * Check retention policy compliance
   */
  checkRetentionCompliance(
    dataType: DataType,
    dataAge: number // in days
  ): ComplianceCheckResult {
    const violations: ComplianceViolation[] = [];
    const warnings: ComplianceWarning[] = [];
    const recommendations: string[] = [];
    
    const policy = this.config.retentionPolicies.find(p => p.dataType === dataType);
    
    if (!policy) {
      warnings.push({
        type: 'missing_policy',
        description: `No retention policy defined for ${dataType}`,
        recommendation: 'Define explicit retention policies for this data type',
      });
    } else {
      // Check if data should be archived
      if (policy.archiveAfterDays && dataAge > policy.archiveAfterDays) {
        warnings.push({
          type: 'archive_required',
          description: `Data is ${dataAge} days old and should be archived (policy: ${policy.archiveAfterDays} days)`,
          recommendation: 'Archive this data to cold storage',
        });
      }
      
      // Check if data should be deleted
      if (policy.deleteAfterDays && dataAge > policy.deleteAfterDays) {
        violations.push({
          type: 'retention',
          severity: 'high',
          description: `Data is ${dataAge} days old and exceeds retention period (${policy.deleteAfterDays} days)`,
          regulation: 'Data Retention Policy',
          remediation: 'Delete this data or obtain explicit consent for extended retention',
        });
      }
      
      // Check if data is within retention period
      if (dataAge > policy.retentionDays) {
        warnings.push({
          type: 'retention_exceeded',
          description: `Data age (${dataAge} days) exceeds standard retention period (${policy.retentionDays} days)`,
          recommendation: 'Review if continued retention is necessary',
        });
      }
    }
    
    return {
      compliant: violations.length === 0,
      violations,
      warnings,
      recommendations,
    };
  }
  
  /**
   * Check PII handling compliance
   */
  checkPIIHandling(
    piiType: string,
    purpose: string,
    hasConsent: boolean,
    isEncrypted: boolean
  ): ComplianceCheckResult {
    const violations: ComplianceViolation[] = [];
    const warnings: ComplianceWarning[] = [];
    const recommendations: string[] = [];
    
    const rule = this.config.piiHandlingRules.find(r => r.piiType === piiType);
    
    if (!rule) {
      warnings.push({
        type: 'missing_rule',
        description: `No PII handling rule defined for ${piiType}`,
        recommendation: 'Define explicit PII handling rules for this type',
      });
    } else {
      // Check if storage is allowed
      if (!rule.allowStorage) {
        violations.push({
          type: 'pii_handling',
          severity: 'critical',
          description: `Storage of ${piiType} is not allowed`,
          regulation: 'Privacy Policy',
          remediation: 'Do not store this type of PII or obtain explicit permission',
        });
      }
      
      // Check encryption requirement
      if (rule.requiresEncryption && !isEncrypted) {
        violations.push({
          type: 'encryption',
          severity: 'critical',
          description: `${piiType} must be encrypted but is not`,
          regulation: 'Data Protection Requirements',
          remediation: 'Encrypt this PII before storage',
        });
      }
      
      // Check consent requirement
      if (rule.requiresConsent && !hasConsent) {
        violations.push({
          type: 'consent',
          severity: 'high',
          description: `${piiType} requires user consent but consent not obtained`,
          regulation: 'Privacy and Consent Requirements',
          remediation: 'Obtain explicit user consent before processing this PII',
        });
      }
      
      // Check if purpose is allowed
      if (!rule.allowedPurposes.includes(purpose)) {
        violations.push({
          type: 'pii_handling',
          severity: 'high',
          description: `Purpose "${purpose}" is not allowed for ${piiType}`,
          regulation: 'Purpose Limitation Principle',
          remediation: `Use only for allowed purposes: ${rule.allowedPurposes.join(', ')}`,
        });
      }
    }
    
    return {
      compliant: violations.length === 0,
      violations,
      warnings,
      recommendations,
    };
  }
  
  /**
   * Check AI service compliance
   */
  checkAIServiceCompliance(
    service: string,
    region: string,
    dataTypes: DataType[],
    containsPII: boolean,
    hasAuditLog: boolean
  ): ComplianceCheckResult {
    const violations: ComplianceViolation[] = [];
    const warnings: ComplianceWarning[] = [];
    const recommendations: string[] = [];
    
    // Check region compliance
    if (!this.config.allowedRegions.includes(region)) {
      violations.push({
        type: 'data_residency',
        severity: 'critical',
        description: `AI service ${service} is using disallowed region ${region}`,
        regulation: 'Data Localization Requirements',
        remediation: `Use only allowed regions: ${this.config.allowedRegions.join(', ')}`,
      });
    }
    
    // Check audit logging
    if (!hasAuditLog && this.config.auditRequired) {
      violations.push({
        type: 'audit_trail',
        severity: 'high',
        description: `AI service ${service} invocation not logged`,
        regulation: 'Audit Trail Requirements',
        remediation: 'Enable audit logging for all AI service invocations',
      });
    }
    
    // Check PII handling
    if (containsPII) {
      warnings.push({
        type: 'pii_detected',
        description: `PII detected in AI service ${service} request`,
        recommendation: 'Ensure PII is properly sanitized before sending to AI service',
      });
      
      if (!this.config.encryptionRequired) {
        violations.push({
          type: 'encryption',
          severity: 'critical',
          description: 'PII data sent to AI service without encryption',
          regulation: 'Data Protection Requirements',
          remediation: 'Enable encryption for all data containing PII',
        });
      }
    }
    
    // Check data type compliance
    for (const dataType of dataTypes) {
      const residencyCheck = this.checkDataResidency(dataType, region, containsPII);
      violations.push(...residencyCheck.violations);
      warnings.push(...residencyCheck.warnings);
    }
    
    // Service-specific recommendations
    recommendations.push(`Implement rate limiting for ${service} to prevent abuse`);
    recommendations.push(`Monitor ${service} costs and set budget alerts`);
    recommendations.push(`Regularly review ${service} access logs for anomalies`);
    
    return {
      compliant: violations.length === 0,
      violations,
      warnings,
      recommendations,
    };
  }
  
  /**
   * Generate compliance report
   */
  generateComplianceReport(
    checks: ComplianceCheckResult[]
  ): ComplianceReport {
    const allViolations = checks.flatMap(c => c.violations);
    const allWarnings = checks.flatMap(c => c.warnings);
    const allRecommendations = Array.from(new Set(checks.flatMap(c => c.recommendations)));
    
    const criticalViolations = allViolations.filter(v => v.severity === 'critical');
    const highViolations = allViolations.filter(v => v.severity === 'high');
    
    return {
      timestamp: new Date(),
      overallCompliance: allViolations.length === 0,
      complianceScore: this.calculateComplianceScore(checks),
      totalChecks: checks.length,
      passedChecks: checks.filter(c => c.compliant).length,
      failedChecks: checks.filter(c => !c.compliant).length,
      criticalViolations: criticalViolations.length,
      highViolations: highViolations.length,
      totalWarnings: allWarnings.length,
      violations: allViolations,
      warnings: allWarnings,
      recommendations: allRecommendations,
      summary: this.generateSummary(allViolations, allWarnings),
    };
  }
  
  /**
   * Calculate compliance score (0-100)
   */
  private calculateComplianceScore(checks: ComplianceCheckResult[]): number {
    if (checks.length === 0) return 100;
    
    let score = 100;
    
    for (const check of checks) {
      for (const violation of check.violations) {
        switch (violation.severity) {
          case 'critical':
            score -= 20;
            break;
          case 'high':
            score -= 10;
            break;
          case 'medium':
            score -= 5;
            break;
          case 'low':
            score -= 2;
            break;
        }
      }
      
      // Deduct points for warnings
      score -= check.warnings.length * 1;
    }
    
    return Math.max(0, score);
  }
  
  /**
   * Generate compliance summary
   */
  private generateSummary(
    violations: ComplianceViolation[],
    warnings: ComplianceWarning[]
  ): string {
    if (violations.length === 0 && warnings.length === 0) {
      return 'All compliance checks passed. System is fully compliant.';
    }
    
    const criticalCount = violations.filter(v => v.severity === 'critical').length;
    const highCount = violations.filter(v => v.severity === 'high').length;
    
    let summary = '';
    
    if (criticalCount > 0) {
      summary += `${criticalCount} critical violation(s) found. Immediate action required. `;
    }
    
    if (highCount > 0) {
      summary += `${highCount} high-severity violation(s) found. Action required soon. `;
    }
    
    if (warnings.length > 0) {
      summary += `${warnings.length} warning(s) found. Review recommended.`;
    }
    
    return summary.trim();
  }
}

export interface ComplianceReport {
  timestamp: Date;
  overallCompliance: boolean;
  complianceScore: number;
  totalChecks: number;
  passedChecks: number;
  failedChecks: number;
  criticalViolations: number;
  highViolations: number;
  totalWarnings: number;
  violations: ComplianceViolation[];
  warnings: ComplianceWarning[];
  recommendations: string[];
  summary: string;
}

/**
 * Create default compliance configuration for Indian ERP
 */
export function createDefaultComplianceConfig(): ComplianceConfig {
  return {
    region: 'ap-south-1',
    allowedRegions: ['ap-south-1'], // Mumbai only
    dataResidencyRules: [
      {
        dataType: 'customer_data',
        allowedRegions: ['ap-south-1'],
        requiresEncryption: true,
        requiresAudit: true,
      },
      {
        dataType: 'financial_data',
        allowedRegions: ['ap-south-1'],
        requiresEncryption: true,
        requiresAudit: true,
      },
      {
        dataType: 'employee_data',
        allowedRegions: ['ap-south-1'],
        requiresEncryption: true,
        requiresAudit: true,
      },
      {
        dataType: 'ai_training_data',
        allowedRegions: ['ap-south-1'],
        requiresEncryption: false,
        requiresAudit: true,
      },
      {
        dataType: 'ai_predictions',
        allowedRegions: ['ap-south-1'],
        requiresEncryption: false,
        requiresAudit: true,
      },
    ],
    retentionPolicies: [
      {
        dataType: 'customer_data',
        retentionDays: 2555, // 7 years for financial records
        archiveAfterDays: 365,
      },
      {
        dataType: 'financial_data',
        retentionDays: 2555, // 7 years
        archiveAfterDays: 365,
      },
      {
        dataType: 'transaction_data',
        retentionDays: 2555, // 7 years
        archiveAfterDays: 365,
      },
      {
        dataType: 'audit_logs',
        retentionDays: 2555, // 7 years
        archiveAfterDays: 90,
      },
      {
        dataType: 'ai_predictions',
        retentionDays: 90,
        deleteAfterDays: 180,
      },
    ],
    encryptionRequired: true,
    auditRequired: true,
    piiHandlingRules: [
      {
        piiType: 'AADHAAR',
        allowStorage: true,
        requiresEncryption: true,
        requiresConsent: true,
        allowedPurposes: ['identity_verification', 'kyc'],
      },
      {
        piiType: 'PAN',
        allowStorage: true,
        requiresEncryption: true,
        requiresConsent: true,
        allowedPurposes: ['tax_compliance', 'financial_transactions'],
      },
      {
        piiType: 'PHONE',
        allowStorage: true,
        requiresEncryption: false,
        requiresConsent: true,
        allowedPurposes: ['communication', 'notifications', 'verification'],
      },
      {
        piiType: 'EMAIL',
        allowStorage: true,
        requiresEncryption: false,
        requiresConsent: true,
        allowedPurposes: ['communication', 'notifications', 'account_management'],
      },
      {
        piiType: 'BANK_ACCOUNT',
        allowStorage: true,
        requiresEncryption: true,
        requiresConsent: true,
        allowedPurposes: ['payment_processing', 'financial_transactions'],
      },
    ],
  };
}
