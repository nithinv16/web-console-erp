/**
 * Split Payment Handler for Bank Reconciliation
 * 
 * Handles scenarios where a single bank payment needs to be matched
 * against multiple invoices. Suggests optimal split allocations
 * based on due dates, amounts, and customer relationships.
 * 
 * Task: 22.4 - Handle split payments
 * Requirements: 23.4
 * 
 * Features:
 * - Suggest split allocation for single payment to multiple invoices
 * - Match multiple invoices to single payment
 * - Consider due dates for allocation priority
 * - Support partial payments and overpayments
 * - Track allocation history
 * - Indian business patterns support (advance payments, TDS deductions)
 */

import { BankTransaction, BookEntry, MatchFactor } from './fuzzy-matcher';

export interface Invoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  invoiceDate: string;
  dueDate: string;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  status: 'pending' | 'partial' | 'paid' | 'overdue';
  reference?: string;
  gstin?: string;
}

export interface SplitAllocation {
  invoiceId: string;
  invoiceNumber: string;
  allocatedAmount: number;
  invoiceBalance: number;
  dueDate: string;
  priority: number;
  reason: string;
}

export interface SplitPaymentSuggestion {
  bankTransactionId: string;
  bankAmount: number;
  customerId: string;
  customerName: string;
  allocations: SplitAllocation[];
  totalAllocated: number;
  unallocatedAmount: number;
  confidence: number;
  matchFactors: MatchFactor[];
  suggestionType: 'exact_match' | 'partial_match' | 'overpayment' | 'underpayment';
  warnings: string[];
  createdAt: string;
}

export interface SplitPaymentResult {
  success: boolean;
  suggestion: SplitPaymentSuggestion | null;
  alternativeSuggestions: SplitPaymentSuggestion[];
  message: string;
  processingTimeMs: number;
}

export interface SplitPaymentConfig {
  // Allocation strategy
  allocationStrategy: 'fifo' | 'oldest_first' | 'smallest_first' | 'largest_first' | 'proportional';
  
  // Tolerance settings
  amountTolerance: number;           // Default: 1 (₹1)
  amountTolerancePercent: number;    // Default: 0.01 (1%)
  
  // TDS handling
  enableTdsDetection: boolean;       // Default: true
  tdsRates: number[];                // Common TDS rates: [1, 2, 5, 10, 20]
  
  // Confidence thresholds
  minConfidenceForSuggestion: number; // Default: 0.70
  
  // Limits
  maxInvoicesPerSplit: number;       // Default: 10
  maxAlternativeSuggestions: number; // Default: 3
}

const DEFAULT_CONFIG: SplitPaymentConfig = {
  allocationStrategy: 'oldest_first',
  amountTolerance: 1,
  amountTolerancePercent: 0.01,
  enableTdsDetection: true,
  tdsRates: [1, 2, 5, 10, 20],
  minConfidenceForSuggestion: 0.70,
  maxInvoicesPerSplit: 10,
  maxAlternativeSuggestions: 3,
};

export class SplitPaymentHandler {
  private config: SplitPaymentConfig;

  constructor(config: Partial<SplitPaymentConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Suggest split allocation for a bank payment against multiple invoices
   */
  async suggestSplitAllocation(
    bankTransaction: BankTransaction,
    invoices: Invoice[]
  ): Promise<SplitPaymentResult> {
    const startTime = Date.now();

    // Filter to only pending/partial invoices
    const eligibleInvoices = invoices.filter(
      inv => inv.status === 'pending' || inv.status === 'partial' || inv.status === 'overdue'
    );

    if (eligibleInvoices.length === 0) {
      return {
        success: false,
        suggestion: null,
        alternativeSuggestions: [],
        message: 'No eligible invoices found for allocation',
        processingTimeMs: Date.now() - startTime,
      };
    }

    const paymentAmount = Math.abs(bankTransaction.creditAmount - bankTransaction.debitAmount);

    // Try different allocation strategies
    const suggestions: SplitPaymentSuggestion[] = [];

    // 1. Try exact match first (single invoice)
    const exactMatch = this.findExactMatch(bankTransaction, eligibleInvoices, paymentAmount);
    if (exactMatch) {
      suggestions.push(exactMatch);
    }

    // 2. Try TDS-adjusted match
    if (this.config.enableTdsDetection) {
      const tdsMatch = this.findTdsAdjustedMatch(bankTransaction, eligibleInvoices, paymentAmount);
      if (tdsMatch) {
        suggestions.push(tdsMatch);
      }
    }

    // 3. Try split allocation based on strategy
    const splitSuggestion = this.calculateSplitAllocation(
      bankTransaction,
      eligibleInvoices,
      paymentAmount
    );
    if (splitSuggestion) {
      suggestions.push(splitSuggestion);
    }

    // 4. Try alternative strategies
    const alternativeStrategies: SplitPaymentConfig['allocationStrategy'][] = 
      ['fifo', 'smallest_first', 'largest_first', 'proportional']
        .filter(s => s !== this.config.allocationStrategy) as SplitPaymentConfig['allocationStrategy'][];

    for (const strategy of alternativeStrategies.slice(0, 2)) {
      const altSuggestion = this.calculateSplitAllocation(
        bankTransaction,
        eligibleInvoices,
        paymentAmount,
        strategy
      );
      if (altSuggestion && !this.isDuplicateSuggestion(altSuggestion, suggestions)) {
        suggestions.push(altSuggestion);
      }
    }

    // Sort by confidence
    suggestions.sort((a, b) => b.confidence - a.confidence);

    // Filter by minimum confidence
    const validSuggestions = suggestions.filter(
      s => s.confidence >= this.config.minConfidenceForSuggestion
    );

    if (validSuggestions.length === 0) {
      return {
        success: false,
        suggestion: null,
        alternativeSuggestions: suggestions.slice(0, this.config.maxAlternativeSuggestions),
        message: 'No high-confidence split allocation found',
        processingTimeMs: Date.now() - startTime,
      };
    }

    return {
      success: true,
      suggestion: validSuggestions[0],
      alternativeSuggestions: validSuggestions.slice(1, this.config.maxAlternativeSuggestions + 1),
      message: `Found ${validSuggestions.length} allocation suggestion(s)`,
      processingTimeMs: Date.now() - startTime,
    };
  }

  /**
   * Find exact match with single invoice
   */
  private findExactMatch(
    bankTransaction: BankTransaction,
    invoices: Invoice[],
    paymentAmount: number
  ): SplitPaymentSuggestion | null {
    for (const invoice of invoices) {
      const difference = Math.abs(paymentAmount - invoice.balanceAmount);
      const tolerance = Math.max(
        this.config.amountTolerance,
        invoice.balanceAmount * this.config.amountTolerancePercent
      );

      if (difference <= tolerance) {
        return this.createSuggestion(
          bankTransaction,
          [invoice],
          [invoice.balanceAmount],
          paymentAmount,
          'exact_match',
          1.0,
          [`Exact match with invoice ${invoice.invoiceNumber}`]
        );
      }
    }
    return null;
  }

  /**
   * Find TDS-adjusted match (common in Indian B2B payments)
   */
  private findTdsAdjustedMatch(
    bankTransaction: BankTransaction,
    invoices: Invoice[],
    paymentAmount: number
  ): SplitPaymentSuggestion | null {
    for (const invoice of invoices) {
      for (const tdsRate of this.config.tdsRates) {
        // Calculate expected payment after TDS deduction
        const tdsAmount = invoice.balanceAmount * (tdsRate / 100);
        const expectedPayment = invoice.balanceAmount - tdsAmount;
        
        const difference = Math.abs(paymentAmount - expectedPayment);
        const tolerance = Math.max(
          this.config.amountTolerance,
          expectedPayment * this.config.amountTolerancePercent
        );

        if (difference <= tolerance) {
          return this.createSuggestion(
            bankTransaction,
            [invoice],
            [invoice.balanceAmount], // Full invoice amount (TDS will be recorded separately)
            paymentAmount,
            'exact_match',
            0.95,
            [
              `TDS @${tdsRate}% detected`,
              `Invoice: ₹${invoice.balanceAmount.toFixed(2)}`,
              `TDS: ₹${tdsAmount.toFixed(2)}`,
              `Net payment: ₹${expectedPayment.toFixed(2)}`
            ],
            [{ tdsRate, tdsAmount, invoiceId: invoice.id }]
          );
        }
      }
    }
    return null;
  }

  /**
   * Calculate split allocation based on strategy
   */
  private calculateSplitAllocation(
    bankTransaction: BankTransaction,
    invoices: Invoice[],
    paymentAmount: number,
    strategy?: SplitPaymentConfig['allocationStrategy']
  ): SplitPaymentSuggestion | null {
    const allocationStrategy = strategy || this.config.allocationStrategy;
    
    // Sort invoices based on strategy
    const sortedInvoices = this.sortInvoicesByStrategy(invoices, allocationStrategy);
    
    const allocations: { invoice: Invoice; amount: number }[] = [];
    let remainingAmount = paymentAmount;
    let totalInvoiceBalance = 0;

    // Allocate to invoices
    for (const invoice of sortedInvoices) {
      if (remainingAmount <= 0) break;
      if (allocations.length >= this.config.maxInvoicesPerSplit) break;

      totalInvoiceBalance += invoice.balanceAmount;
      const allocationAmount = Math.min(remainingAmount, invoice.balanceAmount);
      
      allocations.push({
        invoice,
        amount: allocationAmount,
      });
      
      remainingAmount -= allocationAmount;
    }

    if (allocations.length === 0) {
      return null;
    }

    // Determine suggestion type
    let suggestionType: SplitPaymentSuggestion['suggestionType'];
    const tolerance = Math.max(
      this.config.amountTolerance,
      paymentAmount * this.config.amountTolerancePercent
    );

    if (Math.abs(remainingAmount) <= tolerance) {
      suggestionType = 'exact_match';
    } else if (remainingAmount > 0) {
      suggestionType = 'overpayment';
    } else if (remainingAmount < -tolerance) {
      suggestionType = 'underpayment';
    } else {
      suggestionType = 'partial_match';
    }

    // Calculate confidence
    const confidence = this.calculateConfidence(
      paymentAmount,
      allocations.reduce((sum, a) => sum + a.amount, 0),
      allocations.length,
      suggestionType
    );

    const warnings: string[] = [];
    if (suggestionType === 'overpayment') {
      warnings.push(`Overpayment of ₹${remainingAmount.toFixed(2)} - consider as advance`);
    }
    if (suggestionType === 'underpayment') {
      warnings.push(`Underpayment - ₹${Math.abs(remainingAmount).toFixed(2)} still pending`);
    }
    if (allocations.length > 3) {
      warnings.push(`Split across ${allocations.length} invoices - verify allocation`);
    }

    return this.createSuggestion(
      bankTransaction,
      allocations.map(a => a.invoice),
      allocations.map(a => a.amount),
      paymentAmount,
      suggestionType,
      confidence,
      warnings
    );
  }

  /**
   * Sort invoices based on allocation strategy
   */
  private sortInvoicesByStrategy(
    invoices: Invoice[],
    strategy: SplitPaymentConfig['allocationStrategy']
  ): Invoice[] {
    const sorted = [...invoices];

    switch (strategy) {
      case 'fifo':
      case 'oldest_first':
        // Sort by due date (oldest first)
        sorted.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
        break;

      case 'smallest_first':
        // Sort by balance amount (smallest first)
        sorted.sort((a, b) => a.balanceAmount - b.balanceAmount);
        break;

      case 'largest_first':
        // Sort by balance amount (largest first)
        sorted.sort((a, b) => b.balanceAmount - a.balanceAmount);
        break;

      case 'proportional':
        // Keep original order for proportional allocation
        break;
    }

    // Prioritize overdue invoices
    sorted.sort((a, b) => {
      const aOverdue = a.status === 'overdue' ? 0 : 1;
      const bOverdue = b.status === 'overdue' ? 0 : 1;
      return aOverdue - bOverdue;
    });

    return sorted;
  }

  /**
   * Calculate confidence score for split allocation
   */
  private calculateConfidence(
    paymentAmount: number,
    allocatedAmount: number,
    invoiceCount: number,
    suggestionType: SplitPaymentSuggestion['suggestionType']
  ): number {
    let confidence = 0.5; // Base confidence

    // Amount match factor (40%)
    const amountMatchRatio = Math.min(allocatedAmount, paymentAmount) / 
                            Math.max(allocatedAmount, paymentAmount);
    confidence += amountMatchRatio * 0.4;

    // Suggestion type factor (30%)
    switch (suggestionType) {
      case 'exact_match':
        confidence += 0.3;
        break;
      case 'partial_match':
        confidence += 0.2;
        break;
      case 'underpayment':
        confidence += 0.15;
        break;
      case 'overpayment':
        confidence += 0.1;
        break;
    }

    // Invoice count factor (20%) - fewer invoices = higher confidence
    const invoiceCountPenalty = Math.min((invoiceCount - 1) * 0.05, 0.15);
    confidence += 0.2 - invoiceCountPenalty;

    // Cap at 1.0
    return Math.min(confidence, 1.0);
  }

  /**
   * Create split payment suggestion
   */
  private createSuggestion(
    bankTransaction: BankTransaction,
    invoices: Invoice[],
    amounts: number[],
    paymentAmount: number,
    suggestionType: SplitPaymentSuggestion['suggestionType'],
    confidence: number,
    warnings: string[],
    tdsInfo?: Array<{ tdsRate: number; tdsAmount: number; invoiceId: string }>
  ): SplitPaymentSuggestion {
    const allocations: SplitAllocation[] = invoices.map((invoice, index) => ({
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      allocatedAmount: amounts[index],
      invoiceBalance: invoice.balanceAmount,
      dueDate: invoice.dueDate,
      priority: index + 1,
      reason: this.getAllocationReason(invoice, amounts[index], tdsInfo),
    }));

    const totalAllocated = amounts.reduce((sum, a) => sum + a, 0);
    const unallocatedAmount = paymentAmount - totalAllocated;

    // Build match factors
    const matchFactors: MatchFactor[] = [
      {
        factor: 'amount',
        score: Math.min(totalAllocated, paymentAmount) / Math.max(totalAllocated, paymentAmount),
        weight: 0.4,
        details: `Payment: ₹${paymentAmount.toFixed(2)}, Allocated: ₹${totalAllocated.toFixed(2)}`,
      },
      {
        factor: 'invoiceCount',
        score: Math.max(0, 1 - (invoices.length - 1) * 0.1),
        weight: 0.2,
        details: `Split across ${invoices.length} invoice(s)`,
      },
      {
        factor: 'dueDateAlignment',
        score: this.calculateDueDateScore(invoices),
        weight: 0.2,
        details: 'Due date priority alignment',
      },
      {
        factor: 'customerMatch',
        score: this.calculateCustomerMatchScore(invoices),
        weight: 0.2,
        details: invoices.length > 0 ? `Customer: ${invoices[0].customerName}` : 'No customer',
      },
    ];

    // Get customer info from first invoice
    const customerId = invoices.length > 0 ? invoices[0].customerId : '';
    const customerName = invoices.length > 0 ? invoices[0].customerName : 'Unknown';

    return {
      bankTransactionId: bankTransaction.id,
      bankAmount: paymentAmount,
      customerId,
      customerName,
      allocations,
      totalAllocated,
      unallocatedAmount,
      confidence,
      matchFactors,
      suggestionType,
      warnings,
      createdAt: new Date().toISOString(),
    };
  }

  /**
   * Get allocation reason for an invoice
   */
  private getAllocationReason(
    invoice: Invoice,
    amount: number,
    tdsInfo?: Array<{ tdsRate: number; tdsAmount: number; invoiceId: string }>
  ): string {
    const reasons: string[] = [];

    if (invoice.status === 'overdue') {
      reasons.push('Overdue invoice prioritized');
    }

    if (amount === invoice.balanceAmount) {
      reasons.push('Full balance allocated');
    } else if (amount < invoice.balanceAmount) {
      reasons.push(`Partial allocation (${((amount / invoice.balanceAmount) * 100).toFixed(0)}%)`);
    }

    if (tdsInfo) {
      const tds = tdsInfo.find(t => t.invoiceId === invoice.id);
      if (tds) {
        reasons.push(`TDS @${tds.tdsRate}% = ₹${tds.tdsAmount.toFixed(2)}`);
      }
    }

    return reasons.join('; ') || 'Standard allocation';
  }

  /**
   * Calculate due date alignment score
   */
  private calculateDueDateScore(invoices: Invoice[]): number {
    if (invoices.length === 0) return 0;

    const today = new Date();
    let overdueCount = 0;
    let nearDueCount = 0;

    for (const invoice of invoices) {
      const dueDate = new Date(invoice.dueDate);
      const daysUntilDue = Math.floor((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

      if (daysUntilDue < 0) {
        overdueCount++;
      } else if (daysUntilDue <= 7) {
        nearDueCount++;
      }
    }

    // Higher score if allocating to overdue/near-due invoices
    const priorityScore = (overdueCount * 1.0 + nearDueCount * 0.5) / invoices.length;
    return Math.min(priorityScore, 1.0);
  }

  /**
   * Calculate customer match score
   */
  private calculateCustomerMatchScore(invoices: Invoice[]): number {
    if (invoices.length === 0) return 0;
    if (invoices.length === 1) return 1.0;

    // Check if all invoices are from same customer
    const customerIds = new Set(invoices.map(i => i.customerId));
    return customerIds.size === 1 ? 1.0 : 0.5;
  }

  /**
   * Check if suggestion is duplicate
   */
  private isDuplicateSuggestion(
    suggestion: SplitPaymentSuggestion,
    existing: SplitPaymentSuggestion[]
  ): boolean {
    for (const existingSuggestion of existing) {
      if (suggestion.allocations.length !== existingSuggestion.allocations.length) {
        continue;
      }

      const sameAllocations = suggestion.allocations.every((alloc, index) => {
        const existingAlloc = existingSuggestion.allocations[index];
        return alloc.invoiceId === existingAlloc.invoiceId &&
               Math.abs(alloc.allocatedAmount - existingAlloc.allocatedAmount) < 0.01;
      });

      if (sameAllocations) {
        return true;
      }
    }
    return false;
  }

  /**
   * Apply split allocation (confirm and record)
   */
  async applySplitAllocation(
    suggestion: SplitPaymentSuggestion,
    userId: string
  ): Promise<{
    success: boolean;
    allocations: Array<{
      invoiceId: string;
      amount: number;
      status: 'applied' | 'failed';
      error?: string;
    }>;
    message: string;
  }> {
    const results: Array<{
      invoiceId: string;
      amount: number;
      status: 'applied' | 'failed';
      error?: string;
    }> = [];

    for (const allocation of suggestion.allocations) {
      try {
        // Nothing is written to the database here, so never report the
        // allocation as applied. Record each invoice payment through
        // erp_record_payment instead.
        results.push({
          invoiceId: allocation.invoiceId,
          amount: allocation.allocatedAmount,
          status: 'failed',
          error: 'NOT_IMPLEMENTED: applying split allocations is not implemented; record the payment on each invoice',
        });
      } catch (error) {
        results.push({
          invoiceId: allocation.invoiceId,
          amount: allocation.allocatedAmount,
          status: 'failed',
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    const successCount = results.filter(r => r.status === 'applied').length;
    const failCount = results.filter(r => r.status === 'failed').length;

    return {
      success: failCount === 0,
      allocations: results,
      message: failCount === 0
        ? `Successfully allocated ₹${suggestion.totalAllocated.toFixed(2)} across ${successCount} invoice(s)`
        : `Allocation partially failed: ${successCount} succeeded, ${failCount} failed`,
    };
  }

  /**
   * Find invoices for a customer that could match a payment
   */
  async findMatchingInvoices(
    bankTransaction: BankTransaction,
    customerId: string,
    invoices: Invoice[]
  ): Promise<Invoice[]> {
    const paymentAmount = Math.abs(bankTransaction.creditAmount - bankTransaction.debitAmount);
    
    // Filter invoices for this customer
    const customerInvoices = invoices.filter(
      inv => inv.customerId === customerId &&
             (inv.status === 'pending' || inv.status === 'partial' || inv.status === 'overdue')
    );

    // Find combinations that could match the payment amount
    const matchingInvoices: Invoice[] = [];
    let runningTotal = 0;

    // Sort by due date
    const sortedInvoices = [...customerInvoices].sort(
      (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
    );

    for (const invoice of sortedInvoices) {
      if (runningTotal >= paymentAmount * 1.1) break; // Stop if we've exceeded payment by 10%
      
      matchingInvoices.push(invoice);
      runningTotal += invoice.balanceAmount;
    }

    return matchingInvoices;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<SplitPaymentConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): SplitPaymentConfig {
    return { ...this.config };
  }
}

/**
 * Singleton instance for convenience
 */
export const splitPaymentHandler = new SplitPaymentHandler();

/**
 * Helper function to suggest split allocation
 */
export async function suggestSplitAllocation(
  bankTransaction: BankTransaction,
  invoices: Invoice[],
  config?: Partial<SplitPaymentConfig>
): Promise<SplitPaymentResult> {
  const handler = config ? new SplitPaymentHandler(config) : splitPaymentHandler;
  return handler.suggestSplitAllocation(bankTransaction, invoices);
}
