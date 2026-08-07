// @ts-nocheck
/**
 * Error Categorization Service
 * 
 * Categorizes errors by severity: CRITICAL, HIGH, MEDIUM, LOW
 * Requirements: 12.2
 */

export type ErrorSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface ErrorCategory {
  severity: ErrorSeverity;
  description: string;
  examples: string[];
  responseTime: string;
  escalation: string[];
}

export const ERROR_CATEGORIES: Record<ErrorSeverity, ErrorCategory> = {
  CRITICAL: {
    severity: 'CRITICAL',
    description: 'System down - immediate action required',
    examples: [
      'Database connection failure',
      'Authentication system down',
      'Payment gateway unavailable',
      'Data corruption detected',
      'Security breach',
      'Complete system outage',
    ],
    responseTime: 'Immediate (< 15 minutes)',
    escalation: ['Email', 'SMS', 'Slack', 'Phone call'],
  },
  HIGH: {
    severity: 'HIGH',
    description: 'Feature broken - affects user functionality',
    examples: [
      'API endpoint returning errors',
      'Invoice generation failing',
      'Payment processing errors',
      'GST filing service down',
      'E-invoice generation failing',
      'Critical feature not working',
    ],
    responseTime: 'Urgent (< 1 hour)',
    escalation: ['Email', 'Slack'],
  },
  MEDIUM: {
    severity: 'MEDIUM',
    description: 'Degraded performance - user experience affected',
    examples: [
      'Slow API responses',
      'Timeout errors',
      'Cache misses',
      'Non-critical feature issues',
      'UI rendering delays',
      'Report generation slow',
    ],
    responseTime: 'Normal (< 4 hours)',
    escalation: ['Email'],
  },
  LOW: {
    severity: 'LOW',
    description: 'Cosmetic issues - minimal user impact',
    examples: [
      'UI styling issues',
      'Minor validation errors',
      'Deprecation warnings',
      'Non-critical warnings',
      'Logging issues',
      'Minor UX issues',
    ],
    responseTime: 'Low priority (< 24 hours)',
    escalation: ['Dashboard notification'],
  },
};

export class ErrorCategorizer {
  /**
   * Categorize error based on message and context
   */
  static categorize(
    error: Error | string,
    context?: {
      statusCode?: number;
      endpoint?: string;
      affectedUsers?: number;
      isProduction?: boolean;
    }
  ): ErrorSeverity {
    const message = typeof error === 'string' ? error : error.message;
    const lowerMessage = message.toLowerCase();
    
    // Check for critical patterns
    if (this.isCritical(lowerMessage, context)) {
      return 'CRITICAL';
    }
    
    // Check for high severity patterns
    if (this.isHigh(lowerMessage, context)) {
      return 'HIGH';
    }
    
    // Check for medium severity patterns
    if (this.isMedium(lowerMessage, context)) {
      return 'MEDIUM';
    }
    
    // Default to low
    return 'LOW';
  }

  /**
   * Check if error is critical
   */
  private static isCritical(message: string, context?: any): boolean {
    const criticalPatterns = [
      'database',
      'connection refused',
      'authentication failed',
      'unauthorized',
      'system down',
      'fatal',
      'crash',
      'out of memory',
      'disk full',
      'security',
      'breach',
      'corruption',
      'payment gateway',
      'cannot connect',
      'service unavailable',
    ];
    
    // Check message patterns
    if (criticalPatterns.some(pattern => message.includes(pattern))) {
      return true;
    }
    
    // Check status codes
    if (context?.statusCode && [500, 502, 503, 504].includes(context.statusCode)) {
      return true;
    }
    
    // Check affected users
    if (context?.affectedUsers && context.affectedUsers > 100) {
      return true;
    }
    
    return false;
  }

  /**
   * Check if error is high severity
   */
  private static isHigh(message: string, context?: any): boolean {
    const highPatterns = [
      'api error',
      'failed to',
      'cannot',
      'unable to',
      'error processing',
      'invoice',
      'payment',
      'gst',
      'e-invoice',
      'e-waybill',
      'filing',
      'calculation error',
      'validation failed',
    ];
    
    // Check message patterns
    if (highPatterns.some(pattern => message.includes(pattern))) {
      return true;
    }
    
    // Check status codes
    if (context?.statusCode && [400, 401, 403, 404, 422].includes(context.statusCode)) {
      return true;
    }
    
    // Check affected users
    if (context?.affectedUsers && context.affectedUsers > 10) {
      return true;
    }
    
    return false;
  }

  /**
   * Check if error is medium severity
   */
  private static isMedium(message: string, context?: any): boolean {
    const mediumPatterns = [
      'slow',
      'timeout',
      'warning',
      'deprecated',
      'performance',
      'cache',
      'retry',
      'delay',
    ];
    
    // Check message patterns
    if (mediumPatterns.some(pattern => message.includes(pattern))) {
      return true;
    }
    
    // Check status codes
    if (context?.statusCode && context.statusCode === 429) {
      return true;
    }
    
    return false;
  }

  /**
   * Get category details
   */
  static getCategoryDetails(severity: ErrorSeverity): ErrorCategory {
    return ERROR_CATEGORIES[severity];
  }

  /**
   * Get all categories
   */
  static getAllCategories(): ErrorCategory[] {
    return Object.values(ERROR_CATEGORIES);
  }

  /**
   * Determine if error requires immediate escalation
   */
  static requiresImmediateEscalation(severity: ErrorSeverity): boolean {
    return severity === 'CRITICAL';
  }

  /**
   * Get escalation channels for severity
   */
  static getEscalationChannels(severity: ErrorSeverity): string[] {
    return ERROR_CATEGORIES[severity].escalation;
  }

  /**
   * Get expected response time
   */
  static getResponseTime(severity: ErrorSeverity): string {
    return ERROR_CATEGORIES[severity].responseTime;
  }

  /**
   * Categorize by HTTP status code
   */
  static categorizeByStatusCode(statusCode: number): ErrorSeverity {
    if (statusCode >= 500) {
      return 'CRITICAL';
    } else if (statusCode >= 400) {
      return 'HIGH';
    } else if (statusCode >= 300) {
      return 'MEDIUM';
    }
    return 'LOW';
  }

  /**
   * Categorize by error type
   */
  static categorizeByType(errorType: string): ErrorSeverity {
    const criticalTypes = [
      'DatabaseError',
      'ConnectionError',
      'AuthenticationError',
      'SecurityError',
      'SystemError',
    ];
    
    const highTypes = [
      'ValidationError',
      'APIError',
      'PaymentError',
      'ProcessingError',
    ];
    
    const mediumTypes = [
      'TimeoutError',
      'CacheError',
      'PerformanceError',
    ];
    
    if (criticalTypes.includes(errorType)) {
      return 'CRITICAL';
    } else if (highTypes.includes(errorType)) {
      return 'HIGH';
    } else if (mediumTypes.includes(errorType)) {
      return 'MEDIUM';
    }
    
    return 'LOW';
  }

  /**
   * Get severity color for UI
   */
  static getSeverityColor(severity: ErrorSeverity): string {
    const colors: Record<ErrorSeverity, string> = {
      CRITICAL: '#DC2626', // red-600
      HIGH: '#EA580C', // orange-600
      MEDIUM: '#F59E0B', // amber-500
      LOW: '#3B82F6', // blue-500
    };
    return colors[severity];
  }

  /**
   * Get severity icon
   */
  static getSeverityIcon(severity: ErrorSeverity): string {
    const icons: Record<ErrorSeverity, string> = {
      CRITICAL: '🔴',
      HIGH: '🟠',
      MEDIUM: '🟡',
      LOW: '🔵',
    };
    return icons[severity];
  }
}

// Export convenience function
export const categorizeError = (error: Error | string, context?: any) =>
  ErrorCategorizer.categorize(error, context);
