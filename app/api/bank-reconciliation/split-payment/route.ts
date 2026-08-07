// @ts-nocheck
/**
 * Split Payment API Route
 * 
 * Handles split payment suggestions and allocations for bank reconciliation.
 * Supports matching a single bank payment against multiple invoices.
 * 
 * Task: 22.4 - Handle split payments
 * Requirements: 23.4
 * 
 * Endpoints:
 * - POST /api/bank-reconciliation/split-payment - Suggest split allocation
 * - PUT /api/bank-reconciliation/split-payment - Apply split allocation
 */

import { NextRequest, NextResponse } from 'next/server';
import { 
  SplitPaymentHandler, 
  SplitPaymentConfig,
  Invoice,
  SplitPaymentSuggestion 
} from '@/lib/services/reconciliation/split-payment-handler';
import { BankTransaction } from '@/lib/services/reconciliation/fuzzy-matcher';

interface SuggestSplitRequest {
  bankTransaction: BankTransaction;
  invoices: Invoice[];
  config?: Partial<SplitPaymentConfig>;
}

interface ApplySplitRequest {
  suggestion: SplitPaymentSuggestion;
  userId: string;
}

/**
 * POST - Suggest split allocation for a bank payment
 */
export async function POST(request: NextRequest) {
  try {
    const body: SuggestSplitRequest = await request.json();
    
    // Validate request
    if (!body.bankTransaction) {
      return NextResponse.json(
        { error: 'Bank transaction is required' },
        { status: 400 }
      );
    }

    if (!body.invoices || !Array.isArray(body.invoices)) {
      return NextResponse.json(
        { error: 'Invoices array is required' },
        { status: 400 }
      );
    }

    if (body.invoices.length === 0) {
      return NextResponse.json(
        { error: 'At least one invoice is required' },
        { status: 400 }
      );
    }

    // Validate bank transaction
    const { bankTransaction } = body;
    if (!bankTransaction.id || 
        (bankTransaction.creditAmount === undefined && bankTransaction.debitAmount === undefined)) {
      return NextResponse.json(
        { error: 'Invalid bank transaction: id and amount are required' },
        { status: 400 }
      );
    }

    // Validate invoices
    for (const invoice of body.invoices) {
      if (!invoice.id || !invoice.invoiceNumber || invoice.balanceAmount === undefined) {
        return NextResponse.json(
          { error: 'Invalid invoice: id, invoiceNumber, and balanceAmount are required' },
          { status: 400 }
        );
      }
    }

    // Create handler with optional config
    const handler = new SplitPaymentHandler(body.config);

    // Get split allocation suggestion
    const result = await handler.suggestSplitAllocation(
      body.bankTransaction,
      body.invoices
    );

    return NextResponse.json({
      success: result.success,
      suggestion: result.suggestion,
      alternativeSuggestions: result.alternativeSuggestions,
      message: result.message,
      processingTimeMs: result.processingTimeMs,
      metadata: {
        bankTransactionId: bankTransaction.id,
        paymentAmount: Math.abs(bankTransaction.creditAmount - bankTransaction.debitAmount),
        invoiceCount: body.invoices.length,
        eligibleInvoiceCount: body.invoices.filter(
          i => i.status === 'pending' || i.status === 'partial' || i.status === 'overdue'
        ).length,
      },
    });

  } catch (error) {
    console.error('Split payment suggestion error:', error);
    return NextResponse.json(
      { 
        error: 'Failed to generate split payment suggestion',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

/**
 * PUT - Apply a split allocation
 */
export async function PUT(request: NextRequest) {
  try {
    const body: ApplySplitRequest = await request.json();

    // Validate request
    if (!body.suggestion) {
      return NextResponse.json(
        { error: 'Split payment suggestion is required' },
        { status: 400 }
      );
    }

    if (!body.userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      );
    }

    // Validate suggestion
    const { suggestion } = body;
    if (!suggestion.bankTransactionId || !suggestion.allocations || suggestion.allocations.length === 0) {
      return NextResponse.json(
        { error: 'Invalid suggestion: bankTransactionId and allocations are required' },
        { status: 400 }
      );
    }

    // Apply the split allocation
    const handler = new SplitPaymentHandler();
    const result = await handler.applySplitAllocation(suggestion, body.userId);

    return NextResponse.json({
      success: result.success,
      allocations: result.allocations,
      message: result.message,
      metadata: {
        bankTransactionId: suggestion.bankTransactionId,
        totalAllocated: suggestion.totalAllocated,
        invoiceCount: suggestion.allocations.length,
        appliedBy: body.userId,
        appliedAt: new Date().toISOString(),
      },
    });

  } catch (error) {
    console.error('Split payment application error:', error);
    return NextResponse.json(
      { 
        error: 'Failed to apply split payment allocation',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

/**
 * GET - Get split payment configuration and help
 */
export async function GET() {
  const handler = new SplitPaymentHandler();
  const config = handler.getConfig();

  return NextResponse.json({
    config,
    help: {
      description: 'Split Payment API for bank reconciliation',
      endpoints: {
        'POST /api/bank-reconciliation/split-payment': {
          description: 'Suggest split allocation for a bank payment',
          body: {
            bankTransaction: 'BankTransaction object with id, transactionDate, description, creditAmount, debitAmount',
            invoices: 'Array of Invoice objects with id, invoiceNumber, customerId, balanceAmount, dueDate, status',
            config: 'Optional SplitPaymentConfig to customize allocation strategy',
          },
        },
        'PUT /api/bank-reconciliation/split-payment': {
          description: 'Apply a split allocation suggestion',
          body: {
            suggestion: 'SplitPaymentSuggestion object from POST response',
            userId: 'ID of user applying the allocation',
          },
        },
      },
      allocationStrategies: {
        fifo: 'First In First Out - allocate to oldest invoices first',
        oldest_first: 'Same as FIFO - prioritize by due date',
        smallest_first: 'Allocate to smallest balance invoices first',
        largest_first: 'Allocate to largest balance invoices first',
        proportional: 'Allocate proportionally across all invoices',
      },
      tdsRates: config.tdsRates,
      thresholds: {
        minConfidenceForSuggestion: config.minConfidenceForSuggestion,
        amountTolerance: config.amountTolerance,
        amountTolerancePercent: config.amountTolerancePercent,
      },
    },
  });
}
