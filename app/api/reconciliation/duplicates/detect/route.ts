// @ts-nocheck
/**
 * API Route: Detect Duplicate Transactions
 * 
 * POST /api/reconciliation/duplicates/detect
 * 
 * Detects duplicate transactions across bank statements, invoices, and book entries.
 * 
 * Task: 22.9 - Detect duplicate transactions
 * Requirements: 23.9
 */

import { NextRequest, NextResponse } from 'next/server';
import { 
  duplicateDetector,
  type Transaction,
  type DuplicateDetectorConfig 
} from '@/lib/services/reconciliation/duplicate-detector';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { transactions, config } = body as {
      transactions: Transaction[];
      config?: Partial<DuplicateDetectorConfig>;
    };

    // Validate input
    if (!transactions || !Array.isArray(transactions)) {
      return NextResponse.json(
        { error: 'Invalid input: transactions array is required' },
        { status: 400 }
      );
    }

    if (transactions.length === 0) {
      return NextResponse.json(
        { error: 'No transactions provided' },
        { status: 400 }
      );
    }

    // Validate transaction structure
    for (const txn of transactions) {
      if (!txn.id || !txn.date || txn.amount === undefined) {
        return NextResponse.json(
          { error: 'Invalid transaction structure: id, date, and amount are required' },
          { status: 400 }
        );
      }
    }

    // Detect duplicates
    const result = await duplicateDetector.detectDuplicates(transactions);

    return NextResponse.json({
      success: true,
      data: result,
    });

  } catch (error) {
    console.error('Error detecting duplicates:', error);
    return NextResponse.json(
      { 
        error: 'Failed to detect duplicates',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/reconciliation/duplicates/detect
 * 
 * Get duplicate detection configuration
 */
export async function GET() {
  try {
    const config = duplicateDetector.getConfig();

    return NextResponse.json({
      success: true,
      data: {
        config,
        description: 'Duplicate detection configuration',
      },
    });

  } catch (error) {
    console.error('Error getting config:', error);
    return NextResponse.json(
      { 
        error: 'Failed to get configuration',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
