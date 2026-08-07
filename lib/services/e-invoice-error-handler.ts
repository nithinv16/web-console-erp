// @ts-nocheck
/**
 * E-Invoice Error Handler Service
 * 
 * Shows error messages on failure, allows corrections, and implements auto-retry
 * 
 * Requirements: 7.4
 */

import { createClient } from '@/lib/supabase';
import { getEInvoiceGenerator } from './e-invoice-generator';

// Error categories
export enum EInvoiceErrorCategory {
  VALIDATION = 'VALIDATION',
  AUTHENTICATION = 'AUTHENTICATION',
  NETWORK = 'NETWORK',
  GSP_ERROR = 'GSP_ERROR',
  SYSTEM_ERROR = 'SYSTEM_ERROR',
}

// Error severity
export enum EInvoiceErrorSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

// Error details
interface EInvoiceError {
  code: string;
  message: string;
  details?: string;
  category: EInvoiceErrorCategory;
  severity: EInvoiceErrorSeverity;
  retryable: boolean;
  userMessage: string;
  suggestedAction: string;
  correctionFields?: string[];
}

// Retry configuration
interface RetryConfig {
  maxRetries: number;
  retryDelayMs: number;
  backoffMultiplier: number;
  retryableErrors: string[];
}

/**
 * E-Invoice Error Handler Service
 */
export class EInvoiceErrorHandlerService {
  private supabase = createClient();
  private eInvoiceGenerator = getEInvoiceGenerator();

  // Default retry configuration
  private retryConfig: RetryConfig = {
    maxRetries: 3,
    retryDelayMs: 5000, // 5 seconds
    backoffMultiplier: 2,
    retryableErrors: [
      'NETWORK_ERROR',
      'TIMEOUT',
      'GSP_UNAVAILABLE',
      'RATE_LIMIT_EXCEEDED',
      'TEMPORARY_ERROR',
    ],
  };

  /**
   * Categorize and enrich error information
   */
  categorizeError(errorCode: string, errorMessage: string, errorDetails?: string): EInvoiceError {
    // Map error codes to categories and user-friendly messages
    const errorMap: Record<string, Partial<EInvoiceError>> = {
      // Validation errors
      INVALID_GSTIN: {
        category: EInvoiceErrorCategory.VALIDATION,
        severity: EInvoiceErrorSeverity.HIGH,
        retryable: false,
        userMessage: 'Invalid GSTIN provided',
        suggestedAction: 'Please verify and correct the GSTIN',
        correctionFields: ['customer_gstin'],
      },
      INVALID_HSN: {
        category: EInvoiceErrorCategory.VALIDATION,
        severity: EInvoiceErrorSeverity.MEDIUM,
        retryable: false,
        userMessage: 'Invalid HSN code in line items',
        suggestedAction: 'Please verify and correct the HSN codes',
        correctionFields: ['line_items.hsn_code'],
      },
      INVALID_AMOUNT: {
        category: EInvoiceErrorCategory.VALIDATION,
        severity: EInvoiceErrorSeverity.HIGH,
        retryable: false,
        userMessage: 'Invoice amount calculation mismatch',
        suggestedAction: 'Please verify the invoice amounts and tax calculations',
        correctionFields: ['total_amount', 'tax_amounts'],
      },
      MISSING_REQUIRED_FIELD: {
        category: EInvoiceErrorCategory.VALIDATION,
        severity: EInvoiceErrorSeverity.HIGH,
        retryable: false,
        userMessage: 'Required field is missing',
        suggestedAction: 'Please fill in all required fields',
      },
      INVALID_DATE: {
        category: EInvoiceErrorCategory.VALIDATION,
        severity: EInvoiceErrorSeverity.MEDIUM,
        retryable: false,
        userMessage: 'Invalid invoice date',
        suggestedAction: 'Invoice date cannot be a future date',
        correctionFields: ['invoice_date'],
      },

      // Authentication errors
      AUTH_FAILED: {
        category: EInvoiceErrorCategory.AUTHENTICATION,
        severity: EInvoiceErrorSeverity.CRITICAL,
        retryable: true,
        userMessage: 'Authentication with GSP failed',
        suggestedAction: 'Please check GSP credentials and try again',
      },
      INVALID_CREDENTIALS: {
        category: EInvoiceErrorCategory.AUTHENTICATION,
        severity: EInvoiceErrorSeverity.CRITICAL,
        retryable: false,
        userMessage: 'Invalid GSP credentials',
        suggestedAction: 'Please contact administrator to update GSP credentials',
      },
      TOKEN_EXPIRED: {
        category: EInvoiceErrorCategory.AUTHENTICATION,
        severity: EInvoiceErrorSeverity.MEDIUM,
        retryable: true,
        userMessage: 'Authentication token expired',
        suggestedAction: 'Retrying with new authentication token',
      },

      // Network errors
      NETWORK_ERROR: {
        category: EInvoiceErrorCategory.NETWORK,
        severity: EInvoiceErrorSeverity.MEDIUM,
        retryable: true,
        userMessage: 'Network connection error',
        suggestedAction: 'Please check your internet connection and try again',
      },
      TIMEOUT: {
        category: EInvoiceErrorCategory.NETWORK,
        severity: EInvoiceErrorSeverity.MEDIUM,
        retryable: true,
        userMessage: 'Request timed out',
        suggestedAction: 'The request took too long. Please try again',
      },
      GSP_UNAVAILABLE: {
        category: EInvoiceErrorCategory.NETWORK,
        severity: EInvoiceErrorSeverity.HIGH,
        retryable: true,
        userMessage: 'GSP service is temporarily unavailable',
        suggestedAction: 'Please try again in a few minutes',
      },

      // GSP errors
      DUPLICATE_IRN: {
        category: EInvoiceErrorCategory.GSP_ERROR,
        severity: EInvoiceErrorSeverity.LOW,
        retryable: false,
        userMessage: 'E-invoice already generated for this invoice',
        suggestedAction: 'This invoice already has an IRN',
      },
      RATE_LIMIT_EXCEEDED: {
        category: EInvoiceErrorCategory.GSP_ERROR,
        severity: EInvoiceErrorSeverity.MEDIUM,
        retryable: true,
        userMessage: 'Too many requests',
        suggestedAction: 'Please wait a moment and try again',
      },
      GSP_VALIDATION_ERROR: {
        category: EInvoiceErrorCategory.GSP_ERROR,
        severity: EInvoiceErrorSeverity.HIGH,
        retryable: false,
        userMessage: 'GSP validation failed',
        suggestedAction: 'Please review the invoice data and correct any errors',
      },

      // System errors
      SYSTEM_ERROR: {
        category: EInvoiceErrorCategory.SYSTEM_ERROR,
        severity: EInvoiceErrorSeverity.CRITICAL,
        retryable: true,
        userMessage: 'System error occurred',
        suggestedAction: 'Please try again or contact support if the issue persists',
      },
      DATABASE_ERROR: {
        category: EInvoiceErrorCategory.SYSTEM_ERROR,
        severity: EInvoiceErrorSeverity.CRITICAL,
        retryable: true,
        userMessage: 'Database error occurred',
        suggestedAction: 'Please try again or contact support',
      },
    };

    const errorInfo = errorMap[errorCode] || {
      category: EInvoiceErrorCategory.SYSTEM_ERROR,
      severity: EInvoiceErrorSeverity.MEDIUM,
      retryable: false,
      userMessage: errorMessage || 'An error occurred',
      suggestedAction: 'Please try again or contact support',
    };

    return {
      code: errorCode,
      message: errorMessage,
      details: errorDetails,
      category: errorInfo.category!,
      severity: errorInfo.severity!,
      retryable: errorInfo.retryable!,
      userMessage: errorInfo.userMessage!,
      suggestedAction: errorInfo.suggestedAction!,
      correctionFields: errorInfo.correctionFields,
    };
  }

  /**
   * Handle e-invoice generation error
   */
  async handleError(
    invoiceId: string,
    errorCode: string,
    errorMessage: string,
    errorDetails?: string
  ): Promise<EInvoiceError> {
    const error = this.categorizeError(errorCode, errorMessage, errorDetails);

    // Log error to database
    await this.logError(invoiceId, error);

    // Send notification if critical
    if (error.severity === EInvoiceErrorSeverity.CRITICAL) {
      await this.sendCriticalErrorNotification(invoiceId, error);
    }

    // Schedule retry if retryable
    if (error.retryable) {
      await this.scheduleRetry(invoiceId, error);
    }

    return error;
  }

  /**
   * Log error to database
   */
  private async logError(invoiceId: string, error: EInvoiceError): Promise<void> {
    try {
      // Check if error already exists
      const { data: existingError } = await this.supabase
        .from('einvoice_generation_errors')
        .select('id, retry_count')
        .eq('invoice_id', invoiceId)
        .is('resolved_at', null)
        .single();

      if (existingError) {
        // Update existing error
        await this.supabase
          .from('einvoice_generation_errors')
          .update({
            error_code: error.code,
            error_message: error.message,
            error_details: error.details,
            retry_count: existingError.retry_count + 1,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingError.id);
      } else {
        // Insert new error
        await this.supabase.from('einvoice_generation_errors').insert({
          invoice_id: invoiceId,
          error_code: error.code,
          error_message: error.message,
          error_details: error.details,
          retry_count: 0,
          created_at: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.error('Failed to log e-invoice error:', err);
    }
  }

  /**
   * Send critical error notification
   */
  private async sendCriticalErrorNotification(invoiceId: string, error: EInvoiceError): Promise<void> {
    try {
      // Get invoice details
      const { data: invoice } = await this.supabase
        .from('invoices')
        .select('invoice_number, customer_name, total_amount, company_id')
        .eq('id', invoiceId)
        .single();

      if (!invoice) return;

      // Create notification
      await this.supabase.from('notifications').insert({
        company_id: invoice.company_id,
        type: 'error',
        title: 'Critical E-Invoice Error',
        message: `Failed to generate e-invoice for ${invoice.invoice_number} (${invoice.customer_name}): ${error.userMessage}`,
        data: {
          invoice_id: invoiceId,
          invoice_number: invoice.invoice_number,
          error_code: error.code,
          error_message: error.message,
        },
        created_at: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Failed to send critical error notification:', err);
    }
  }

  /**
   * Schedule retry for retryable errors
   */
  private async scheduleRetry(invoiceId: string, error: EInvoiceError): Promise<void> {
    try {
      // Get current retry count
      const { data: errorRecord } = await this.supabase
        .from('einvoice_generation_errors')
        .select('retry_count')
        .eq('invoice_id', invoiceId)
        .is('resolved_at', null)
        .single();

      const retryCount = errorRecord?.retry_count || 0;

      // Check if max retries exceeded
      if (retryCount >= this.retryConfig.maxRetries) {
        console.log(`Max retries exceeded for invoice ${invoiceId}`);
        return;
      }

      // Calculate retry delay with exponential backoff
      const delay =
        this.retryConfig.retryDelayMs * Math.pow(this.retryConfig.backoffMultiplier, retryCount);

      // Schedule retry (in production, use a job queue like Bull or pg-boss)
      setTimeout(async () => {
        await this.retryEInvoiceGeneration(invoiceId);
      }, delay);

      console.log(`Scheduled retry for invoice ${invoiceId} in ${delay}ms (attempt ${retryCount + 1})`);
    } catch (err) {
      console.error('Failed to schedule retry:', err);
    }
  }

  /**
   * Retry e-invoice generation
   */
  async retryEInvoiceGeneration(invoiceId: string): Promise<void> {
    try {
      console.log(`Retrying e-invoice generation for invoice ${invoiceId}`);

      const result = await this.eInvoiceGenerator.generateEInvoice(invoiceId);

      if (result.success) {
        // Mark error as resolved
        await this.supabase
          .from('einvoice_generation_errors')
          .update({
            resolved_at: new Date().toISOString(),
            resolution_notes: 'Successfully generated on retry',
          })
          .eq('invoice_id', invoiceId)
          .is('resolved_at', null);

        console.log(`Successfully generated e-invoice for invoice ${invoiceId} on retry`);
      } else {
        // Handle retry failure
        if (result.error) {
          await this.handleError(invoiceId, result.error.code, result.error.message, result.error.details);
        }
      }
    } catch (err) {
      console.error('Retry e-invoice generation error:', err);
    }
  }

  /**
   * Get error details for an invoice
   */
  async getErrorDetails(invoiceId: string): Promise<EInvoiceError | null> {
    try {
      const { data: errorRecord } = await this.supabase
        .from('einvoice_generation_errors')
        .select('*')
        .eq('invoice_id', invoiceId)
        .is('resolved_at', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (!errorRecord) return null;

      return this.categorizeError(
        errorRecord.error_code,
        errorRecord.error_message,
        errorRecord.error_details
      );
    } catch (err) {
      console.error('Failed to get error details:', err);
      return null;
    }
  }

  /**
   * Clear error for an invoice (after manual correction)
   */
  async clearError(invoiceId: string, resolutionNotes?: string): Promise<void> {
    try {
      await this.supabase
        .from('einvoice_generation_errors')
        .update({
          resolved_at: new Date().toISOString(),
          resolution_notes: resolutionNotes || 'Manually resolved',
        })
        .eq('invoice_id', invoiceId)
        .is('resolved_at', null);
    } catch (err) {
      console.error('Failed to clear error:', err);
    }
  }

  /**
   * Get all pending errors
   */
  async getPendingErrors(limit: number = 50): Promise<Array<{
    invoiceId: string;
    invoiceNumber: string;
    error: EInvoiceError;
    retryCount: number;
    createdAt: Date;
  }>> {
    try {
      const { data: errors } = await this.supabase
        .from('einvoice_generation_errors')
        .select(`
          invoice_id,
          error_code,
          error_message,
          error_details,
          retry_count,
          created_at,
          invoices!inner(invoice_number)
        `)
        .is('resolved_at', null)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (!errors) return [];

      return errors.map((err: any) => ({
        invoiceId: err.invoice_id,
        invoiceNumber: err.invoices.invoice_number,
        error: this.categorizeError(err.error_code, err.error_message, err.error_details),
        retryCount: err.retry_count,
        createdAt: new Date(err.created_at),
      }));
    } catch (err) {
      console.error('Failed to get pending errors:', err);
      return [];
    }
  }

  /**
   * Retry all pending errors
   */
  async retryAllPendingErrors(): Promise<void> {
    try {
      const pendingErrors = await this.getPendingErrors(10);

      for (const error of pendingErrors) {
        if (error.error.retryable && error.retryCount < this.retryConfig.maxRetries) {
          await this.retryEInvoiceGeneration(error.invoiceId);
          // Add delay between retries to avoid rate limiting
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }
    } catch (err) {
      console.error('Failed to retry all pending errors:', err);
    }
  }

  /**
   * Get error statistics
   */
  async getErrorStatistics(startDate?: Date, endDate?: Date): Promise<{
    totalErrors: number;
    resolvedErrors: number;
    pendingErrors: number;
    errorsByCategory: Record<string, number>;
    errorsBySeverity: Record<string, number>;
  }> {
    try {
      let query = this.supabase.from('einvoice_generation_errors').select('*');

      if (startDate) {
        query = query.gte('created_at', startDate.toISOString());
      }
      if (endDate) {
        query = query.lte('created_at', endDate.toISOString());
      }

      const { data: errors } = await query;

      if (!errors) {
        return {
          totalErrors: 0,
          resolvedErrors: 0,
          pendingErrors: 0,
          errorsByCategory: {},
          errorsBySeverity: {},
        };
      }

      const totalErrors = errors.length;
      const resolvedErrors = errors.filter((e) => e.resolved_at).length;
      const pendingErrors = totalErrors - resolvedErrors;

      const errorsByCategory: Record<string, number> = {};
      const errorsBySeverity: Record<string, number> = {};

      errors.forEach((err) => {
        const error = this.categorizeError(err.error_code, err.error_message);
        errorsByCategory[error.category] = (errorsByCategory[error.category] || 0) + 1;
        errorsBySeverity[error.severity] = (errorsBySeverity[error.severity] || 0) + 1;
      });

      return {
        totalErrors,
        resolvedErrors,
        pendingErrors,
        errorsByCategory,
        errorsBySeverity,
      };
    } catch (err) {
      console.error('Failed to get error statistics:', err);
      return {
        totalErrors: 0,
        resolvedErrors: 0,
        pendingErrors: 0,
        errorsByCategory: {},
        errorsBySeverity: {},
      };
    }
  }
}

// Export singleton instance
let eInvoiceErrorHandlerInstance: EInvoiceErrorHandlerService | null = null;

export function getEInvoiceErrorHandler(): EInvoiceErrorHandlerService {
  if (!eInvoiceErrorHandlerInstance) {
    eInvoiceErrorHandlerInstance = new EInvoiceErrorHandlerService();
  }
  return eInvoiceErrorHandlerInstance;
}

// Export types
export type { EInvoiceError, RetryConfig };
