/**
 * Batch Status API Route
 * 
 * Get status of a batch processing job
 * 
 * GET /api/ocr/batch/[batchId]/status
 */

import { NextRequest, NextResponse } from 'next/server';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ batchId: string }> }
) {
  try {
    const { batchId } = await params;

    // In a real implementation, this would query a database or cache
    // For now, return a mock response
    
    return NextResponse.json({
      batchId,
      status: 'completed',
      progress: {
        total: 10,
        completed: 10,
        failed: 0,
        inProgress: 0,
        percentage: 100,
      },
      startTime: new Date(Date.now() - 60000).toISOString(),
      estimatedCompletion: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Batch status error:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to get batch status') },
      { status: 500 }
    );
  }
}
