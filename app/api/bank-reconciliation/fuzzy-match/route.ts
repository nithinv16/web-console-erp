/**
 * Fuzzy Match API Route
 * 
 * Provides fuzzy matching between bank transactions and book entries
 * for automated bank reconciliation.
 * 
 * Task: 22.2 - Build fuzzy matching engine
 * Requirements: 23.2
 */

import { NextRequest, NextResponse } from 'next/server';
import { 
  FuzzyMatcher, 
  BankTransaction, 
  BookEntry, 
  FuzzyMatcherConfig,
  getMatchStatistics 
} from '@/lib/services/reconciliation';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export interface FuzzyMatchRequest {
  bankTransactions: BankTransaction[];
  bookEntries: BookEntry[];
  config?: Partial<FuzzyMatcherConfig>;
}

export interface FuzzyMatchResponse {
  success: boolean;
  results: Array<{
    bankTransactionId: string;
    matchedBookEntryId: string | null;
    confidence: number;
    matchType: string;
    suggestedAction: string;
    matchFactors: Array<{
      factor: string;
      score: number;
      weight: number;
      details: string;
    }>;
  }>;
  statistics: {
    total: number;
    autoMatched: number;
    needsReview: number;
    manual: number;
    noMatch: number;
    autoMatchRate: number;
    averageConfidence: number;
  };
  error?: string;
}

export async function POST(request: NextRequest): Promise<NextResponse<FuzzyMatchResponse>> {
  try {
    const body: FuzzyMatchRequest = await request.json();

    // Validate request
    if (!body.bankTransactions || !Array.isArray(body.bankTransactions)) {
      return NextResponse.json({
        success: false,
        results: [],
        statistics: {
          total: 0,
          autoMatched: 0,
          needsReview: 0,
          manual: 0,
          noMatch: 0,
          autoMatchRate: 0,
          averageConfidence: 0,
        },
        error: 'bankTransactions is required and must be an array',
      }, { status: 400 });
    }

    if (!body.bookEntries || !Array.isArray(body.bookEntries)) {
      return NextResponse.json({
        success: false,
        results: [],
        statistics: {
          total: 0,
          autoMatched: 0,
          needsReview: 0,
          manual: 0,
          noMatch: 0,
          autoMatchRate: 0,
          averageConfidence: 0,
        },
        error: 'bookEntries is required and must be an array',
      }, { status: 400 });
    }

    // Create matcher with optional config
    const matcher = new FuzzyMatcher(body.config);

    // Perform matching
    const matchResults = matcher.matchTransactionsBatch(
      body.bankTransactions,
      body.bookEntries
    );

    // Get statistics
    const statistics = getMatchStatistics(matchResults);

    // Format response
    const results = matchResults.map(result => ({
      bankTransactionId: result.bankTransaction.id,
      matchedBookEntryId: result.bookEntry?.id || null,
      confidence: result.confidence,
      matchType: result.matchType,
      suggestedAction: result.suggestedAction,
      matchFactors: result.matchFactors,
    }));

    return NextResponse.json({
      success: true,
      results,
      statistics,
    });

  } catch (error) {
    console.error('Fuzzy match error:', error);
    return NextResponse.json({
      success: false,
      results: [],
      statistics: {
        total: 0,
        autoMatched: 0,
        needsReview: 0,
        manual: 0,
        noMatch: 0,
        autoMatchRate: 0,
        averageConfidence: 0,
      },
      error: publicErrorMessage(error, 'Internal server error')
    }, { status: 500 });
  }
}

/**
 * GET endpoint for testing and documentation
 */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    endpoint: '/api/bank-reconciliation/fuzzy-match',
    method: 'POST',
    description: 'Fuzzy match bank transactions with book entries for reconciliation',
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
        amountTolerance: 'number (default: 1)',
        amountTolerancePercent: 'number (default: 0.01)',
        dateTolerance: 'number (default: 7 days)',
        minConfidenceForAutoMatch: 'number (default: 0.85)',
        minConfidenceForReview: 'number (default: 0.60)',
        weights: {
          amount: 'number (default: 0.40)',
          date: 'number (default: 0.20)',
          vendorName: 'number (default: 0.25)',
          reference: 'number (default: 0.15)',
        },
      },
    },
    response: {
      success: 'boolean',
      results: 'array of match results',
      statistics: {
        total: 'number',
        autoMatched: 'number',
        needsReview: 'number',
        manual: 'number',
        noMatch: 'number',
        autoMatchRate: 'number (0-1)',
        averageConfidence: 'number (0-1)',
      },
    },
  });
}
