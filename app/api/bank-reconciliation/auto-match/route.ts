/**
 * Auto-Match API Route
 * 
 * Provides automated matching between bank transactions and book entries
 * with 85-90% auto-match rate target.
 * 
 * Task: 22.3 - Implement auto-matching
 * Requirements: 23.3
 */

import { NextRequest, NextResponse } from 'next/server';
import { 
  AutoMatcher, 
  AutoMatchConfig,
  AutoMatchResult 
} from '@/lib/services/reconciliation/auto-matcher';
import { BankTransaction, BookEntry } from '@/lib/services/reconciliation/fuzzy-matcher';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export interface AutoMatchRequest {
  bankTransactions: BankTransaction[];
  bookEntries: BookEntry[];
  config?: Partial<AutoMatchConfig>;
}

export interface AutoMatchResponse {
  success: boolean;
  result?: AutoMatchResult;
  statistics?: {
    autoMatchRate: number;
    targetMet: boolean;
    recommendations: string[];
  };
  error?: string;
}

export async function POST(request: NextRequest): Promise<NextResponse<AutoMatchResponse>> {
  try {
    const body: AutoMatchRequest = await request.json();

    // Validate request
    if (!body.bankTransactions || !Array.isArray(body.bankTransactions)) {
      return NextResponse.json({
        success: false,
        error: 'bankTransactions is required and must be an array',
      }, { status: 400 });
    }

    if (!body.bookEntries || !Array.isArray(body.bookEntries)) {
      return NextResponse.json({
        success: false,
        error: 'bookEntries is required and must be an array',
      }, { status: 400 });
    }

    // Create matcher with optional config
    const matcher = new AutoMatcher(body.config);

    // Perform auto-matching
    const result = await matcher.autoMatch(
      body.bankTransactions,
      body.bookEntries
    );

    // Get statistics and recommendations
    const statistics = matcher.getStatistics(result);

    return NextResponse.json({
      success: true,
      result,
      statistics: {
        autoMatchRate: statistics.autoMatchRate,
        targetMet: statistics.targetMet,
        recommendations: statistics.recommendations,
      },
    });

  } catch (error) {
    console.error('Auto-match error:', error);
    return NextResponse.json({
      success: false,
      error: publicErrorMessage(error, 'Internal server error')
    }, { status: 500 });
  }
}

/**
 * GET endpoint for testing and documentation
 */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    endpoint: '/api/bank-reconciliation/auto-match',
    method: 'POST',
    description: 'Auto-match bank transactions with book entries (target: 85-90% match rate)',
    requestBody: {
      bankTransactions: [
        {
          id: 'string',
          transactionDate: 'YYYY-MM-DD',
          description: 'string',
          referenceNumber: 'string (optional)',
          debitAmount: 'number',
          creditAmount: 'number',
          balance: 'number',
          chequeNumber: 'string (optional)',
        },
      ],
      bookEntries: [
        {
          id: 'string',
          entryDate: 'YYYY-MM-DD',
          description: 'string',
          reference: 'string (optional)',
          debitAmount: 'number',
          creditAmount: 'number',
          partyName: 'string (optional)',
          invoiceNumber: 'string (optional)',
        },
      ],
      config: {
        autoMatchThreshold: 'number (default: 0.85)',
        reviewThreshold: 'number (default: 0.60)',
        rejectThreshold: 'number (default: 0.30)',
        batchSize: 'number (default: 100)',
        enableLearning: 'boolean (default: true)',
        learningWeight: 'number (default: 0.1)',
      },
    },
    response: {
      success: 'boolean',
      result: {
        totalBankTransactions: 'number',
        totalBookEntries: 'number',
        autoMatched: 'number',
        sentToReview: 'number',
        noMatch: 'number',
        autoMatchRate: 'number (target: 0.85-0.90)',
        matches: 'array of matched pairs',
        reviewQueue: 'array of items needing review',
        unmatched: 'array of unmatched items',
        processingTimeMs: 'number',
        confidenceDistribution: 'object',
      },
      statistics: {
        autoMatchRate: 'number',
        targetMet: 'boolean',
        recommendations: 'array of strings',
      },
    },
  });
}
