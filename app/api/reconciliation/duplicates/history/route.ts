// @ts-nocheck
/**
 * API Route: Duplicate Detection History
 * 
 * GET /api/reconciliation/duplicates/history
 * 
 * Retrieves historical duplicate detection results.
 * 
 * Task: 22.9 - Detect duplicate transactions
 * Requirements: 23.9
 */

import { NextRequest, NextResponse } from 'next/server';
import { duplicateDetector } from '@/lib/services/reconciliation/duplicate-detector';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const days = parseInt(searchParams.get('days') || '30', 10);

    if (days < 1 || days > 365) {
      return NextResponse.json(
        { error: 'Invalid days parameter: must be between 1 and 365' },
        { status: 400 }
      );
    }

    const history = duplicateDetector.getDetectionHistory(days);

    // Calculate summary statistics
    const summary = {
      totalGroups: history.length,
      totalDuplicates: history.reduce((sum, g) => sum + g.transactions.length - 1, 0),
      bySeverity: {
        critical: history.filter(g => g.severity === 'critical').length,
        high: history.filter(g => g.severity === 'high').length,
        medium: history.filter(g => g.severity === 'medium').length,
        low: history.filter(g => g.severity === 'low').length,
      },
      fraudSuspicions: history.filter(g => g.fraudRisk.requiresInvestigation).length,
      potentialSavings: history.reduce((sum, g) => {
        const duplicateAmount = g.transactions.slice(1).reduce((s, t) => s + Math.abs(t.amount), 0);
        return sum + duplicateAmount;
      }, 0),
    };

    return NextResponse.json({
      success: true,
      data: {
        history,
        summary,
        period: {
          days,
          from: new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString(),
          to: new Date().toISOString(),
        },
      },
    });

  } catch (error) {
    console.error('Error getting duplicate history:', error);
    return NextResponse.json(
      { 
        error: 'Failed to get duplicate history',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/reconciliation/duplicates/history
 * 
 * Clear duplicate detection history
 */
export async function DELETE() {
  try {
    duplicateDetector.clearHistory();

    return NextResponse.json({
      success: true,
      message: 'Duplicate detection history cleared',
    });

  } catch (error) {
    console.error('Error clearing history:', error);
    return NextResponse.json(
      { 
        error: 'Failed to clear history',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
