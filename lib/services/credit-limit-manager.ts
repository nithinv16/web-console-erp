// @ts-nocheck
/**
 * Credit Limit Manager Service
 * 
 * Manages customer credit limits and enforcement.
 * Blocks scheme-based sales when credit limit exceeded.
 * Generates alerts for credit limit violations.
 * 
 * Requirements: 1.9
 */

import { supabase } from '@/lib/supabase';

// =====================================================
// TYPES
// =====================================================

export interface CreditLimitStatus {
  customer_id: string;
  customer_name: string;
  credit_limit: number;
  outstanding_amount: number;
  available_credit: number;
  utilization_percentage: number;
  is_exceeded: boolean;
  overdue_amount: number;
}

export interface CreditLimitAlert {
  id: string;
  customer_id: string;
  alert_type: 'warning' | 'exceeded' | 'overdue';
  message: string;
  outstanding_amount: number;
  credit_limit: number;
  created_at: string;
}

export interface CreditCheckResult {
  allowed: boolean;
  reason?: string;
  current_outstanding: number;
  credit_limit: number;
  available_credit: number;
  would_exceed_by?: number;
}

// =====================================================
// CREDIT LIMIT MANAGER
// =====================================================

export class CreditLimitManager {
  /**
   * Check if a transaction would exceed credit limit
   */
  static async checkCreditLimit(
    customerId: string,
    transactionAmount: number
  ): Promise<CreditCheckResult> {
    // Get customer credit limit
    const { data: customer, error: customerError } = await supabase
      .from('customers')
      .select('credit_limit, name')
      .eq('id', customerId)
      .single();

    if (customerError) throw customerError;

    // If no credit limit set, allow transaction
    if (!customer.credit_limit || customer.credit_limit === 0) {
      return {
        allowed: true,
        current_outstanding: 0,
        credit_limit: 0,
        available_credit: Infinity,
      };
    }

    // Calculate current outstanding
    const outstanding = await this.getOutstandingAmount(customerId);

    // Check if transaction would exceed limit
    const newOutstanding = outstanding + transactionAmount;
    const availableCredit = customer.credit_limit - outstanding;

    if (newOutstanding > customer.credit_limit) {
      const exceedBy = newOutstanding - customer.credit_limit;
      return {
        allowed: false,
        reason: `Transaction would exceed credit limit by ₹${exceedBy.toFixed(2)}`,
        current_outstanding: outstanding,
        credit_limit: customer.credit_limit,
        available_credit: availableCredit,
        would_exceed_by: exceedBy,
      };
    }

    return {
      allowed: true,
      current_outstanding: outstanding,
      credit_limit: customer.credit_limit,
      available_credit: availableCredit,
    };
  }

  /**
   * Get outstanding amount for a customer
   */
  static async getOutstandingAmount(customerId: string): Promise<number> {
    const { data, error } = await supabase
      .from('invoices')
      .select('total_amount, paid_amount')
      .eq('customer_id', customerId)
      .in('status', ['pending', 'overdue']);

    if (error) throw error;

    const outstanding = data?.reduce((sum, invoice) => {
      return sum + (invoice.total_amount - (invoice.paid_amount || 0));
    }, 0) || 0;

    return outstanding;
  }

  /**
   * Get overdue amount for a customer
   */
  static async getOverdueAmount(customerId: string): Promise<number> {
    const today = new Date().toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('invoices')
      .select('total_amount, paid_amount')
      .eq('customer_id', customerId)
      .eq('status', 'overdue')
      .lt('due_date', today);

    if (error) throw error;

    const overdue = data?.reduce((sum, invoice) => {
      return sum + (invoice.total_amount - (invoice.paid_amount || 0));
    }, 0) || 0;

    return overdue;
  }

  /**
   * Get credit limit status for a customer
   */
  static async getCreditLimitStatus(customerId: string): Promise<CreditLimitStatus> {
    const { data: customer, error } = await supabase
      .from('customers')
      .select('name, credit_limit')
      .eq('id', customerId)
      .single();

    if (error) throw error;

    const creditLimit = customer.credit_limit || 0;
    const outstandingAmount = await this.getOutstandingAmount(customerId);
    const overdueAmount = await this.getOverdueAmount(customerId);
    const availableCredit = Math.max(0, creditLimit - outstandingAmount);
    const utilizationPercentage = creditLimit > 0
      ? (outstandingAmount / creditLimit) * 100
      : 0;
    const isExceeded = outstandingAmount > creditLimit;

    return {
      customer_id: customerId,
      customer_name: customer.name,
      credit_limit: creditLimit,
      outstanding_amount: outstandingAmount,
      available_credit: availableCredit,
      utilization_percentage: utilizationPercentage,
      is_exceeded: isExceeded,
      overdue_amount: overdueAmount,
    };
  }

  /**
   * Get credit limit status for all customers in a company
   */
  static async getAllCreditLimitStatuses(
    companyId: string,
    options: {
      exceededOnly?: boolean;
      warningThreshold?: number; // percentage
    } = {}
  ): Promise<CreditLimitStatus[]> {
    const { exceededOnly = false, warningThreshold = 80 } = options;

    const { data: customers, error } = await supabase
      .from('customers')
      .select('id, name, credit_limit')
      .eq('company_id', companyId)
      .gt('credit_limit', 0);

    if (error) throw error;

    const statuses: CreditLimitStatus[] = [];

    for (const customer of customers || []) {
      const status = await this.getCreditLimitStatus(customer.id);
      
      if (exceededOnly && !status.is_exceeded) {
        continue;
      }

      if (!exceededOnly && status.utilization_percentage < warningThreshold) {
        continue;
      }

      statuses.push(status);
    }

    return statuses.sort((a, b) => b.utilization_percentage - a.utilization_percentage);
  }

  /**
   * Block scheme-based sales when credit limit exceeded
   */
  static async canApplyScheme(
    customerId: string,
    transactionAmount: number
  ): Promise<{ allowed: boolean; reason?: string }> {
    const creditCheck = await this.checkCreditLimit(customerId, transactionAmount);

    if (!creditCheck.allowed) {
      return {
        allowed: false,
        reason: 'Cannot apply scheme: Credit limit exceeded. Please clear outstanding dues.',
      };
    }

    // Check if customer has overdue invoices
    const overdueAmount = await this.getOverdueAmount(customerId);
    if (overdueAmount > 0) {
      return {
        allowed: false,
        reason: `Cannot apply scheme: Customer has overdue amount of ₹${overdueAmount.toFixed(2)}`,
      };
    }

    return { allowed: true };
  }

  /**
   * Generate credit limit alerts
   */
  static async generateAlerts(companyId: string): Promise<CreditLimitAlert[]> {
    const alerts: CreditLimitAlert[] = [];

    // Get all customers with credit limits
    const { data: customers, error } = await supabase
      .from('customers')
      .select('id, name, credit_limit')
      .eq('company_id', companyId)
      .gt('credit_limit', 0);

    if (error) throw error;

    for (const customer of customers || []) {
      const status = await this.getCreditLimitStatus(customer.id);

      // Alert if credit limit exceeded
      if (status.is_exceeded) {
        alerts.push({
          id: `${customer.id}-exceeded`,
          customer_id: customer.id,
          alert_type: 'exceeded',
          message: `${customer.name} has exceeded credit limit by ₹${(status.outstanding_amount - status.credit_limit).toFixed(2)}`,
          outstanding_amount: status.outstanding_amount,
          credit_limit: status.credit_limit,
          created_at: new Date().toISOString(),
        });
      }
      // Alert if utilization is above 80%
      else if (status.utilization_percentage >= 80) {
        alerts.push({
          id: `${customer.id}-warning`,
          customer_id: customer.id,
          alert_type: 'warning',
          message: `${customer.name} has used ${status.utilization_percentage.toFixed(1)}% of credit limit`,
          outstanding_amount: status.outstanding_amount,
          credit_limit: status.credit_limit,
          created_at: new Date().toISOString(),
        });
      }

      // Alert if customer has overdue amount
      if (status.overdue_amount > 0) {
        alerts.push({
          id: `${customer.id}-overdue`,
          customer_id: customer.id,
          alert_type: 'overdue',
          message: `${customer.name} has overdue amount of ₹${status.overdue_amount.toFixed(2)}`,
          outstanding_amount: status.outstanding_amount,
          credit_limit: status.credit_limit,
          created_at: new Date().toISOString(),
        });
      }
    }

    return alerts;
  }

  /**
   * Update customer credit limit
   */
  static async updateCreditLimit(
    customerId: string,
    newCreditLimit: number
  ): Promise<void> {
    if (newCreditLimit < 0) {
      throw new Error('Credit limit cannot be negative');
    }

    const { error } = await supabase
      .from('customers')
      .update({ credit_limit: newCreditLimit })
      .eq('id', customerId);

    if (error) throw error;
  }

  /**
   * Get customers approaching credit limit
   */
  static async getCustomersApproachingLimit(
    companyId: string,
    thresholdPercentage = 80
  ): Promise<CreditLimitStatus[]> {
    return this.getAllCreditLimitStatuses(companyId, {
      exceededOnly: false,
      warningThreshold: thresholdPercentage,
    });
  }

  /**
   * Get customers with exceeded credit limit
   */
  static async getCustomersExceededLimit(
    companyId: string
  ): Promise<CreditLimitStatus[]> {
    return this.getAllCreditLimitStatuses(companyId, {
      exceededOnly: true,
    });
  }

  /**
   * Validate invoice against credit limit
   */
  static async validateInvoice(
    customerId: string,
    invoiceAmount: number,
    allowSchemes = true
  ): Promise<{
    valid: boolean;
    errors: string[];
    warnings: string[];
    credit_status: CreditLimitStatus;
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];

    const creditStatus = await this.getCreditLimitStatus(customerId);
    const creditCheck = await this.checkCreditLimit(customerId, invoiceAmount);

    // Check if credit limit would be exceeded
    if (!creditCheck.allowed) {
      errors.push(creditCheck.reason || 'Credit limit exceeded');
    }

    // Check if schemes can be applied
    if (allowSchemes) {
      const schemeCheck = await this.canApplyScheme(customerId, invoiceAmount);
      if (!schemeCheck.allowed) {
        warnings.push(schemeCheck.reason || 'Schemes cannot be applied');
      }
    }

    // Warn if approaching credit limit (>80%)
    if (creditStatus.utilization_percentage >= 80 && creditStatus.utilization_percentage < 100) {
      warnings.push(
        `Customer is using ${creditStatus.utilization_percentage.toFixed(1)}% of credit limit`
      );
    }

    // Warn if customer has overdue invoices
    if (creditStatus.overdue_amount > 0) {
      warnings.push(
        `Customer has overdue amount of ₹${creditStatus.overdue_amount.toFixed(2)}`
      );
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      credit_status: creditStatus,
    };
  }
}

export default CreditLimitManager;
