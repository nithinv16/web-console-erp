// @ts-nocheck
/**
 * Batch Upload API Route
 * 
 * Handles batch upload of multiple invoices for OCR processing
 * 
 * POST /api/ocr/batch/upload
 * - Accepts multiple files
 * - Returns batch ID for tracking
 * - Processes asynchronously
 */

import { NextRequest, NextResponse } from 'next/server';
import { BatchProcessor } from '@/lib/services/ocr/batch-processor';

export const runtime = 'nodejs';
export const maxDuration = 300; // 5 minutes

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const files = formData.getAll('files') as File[];
    const source = formData.get('source') as string || 'web';
    const userId = formData.get('userId') as string;

    if (!files || files.length === 0) {
      return NextResponse.json(
        { error: 'No files provided' },
        { status: 400 }
      );
    }

    if (files.length > 50) {
      return NextResponse.json(
        { error: 'Maximum 50 files allowed per batch' },
        { status: 400 }
      );
    }

    // Convert files to buffers
    const fileBuffers = await Promise.all(
      files.map(async (file, index) => ({
        id: `${Date.now()}_${index}`,
        buffer: Buffer.from(await file.arrayBuffer()),
        filename: file.name,
      }))
    );

    const batchProcessor = new BatchProcessor({
      maxConcurrency: 3,
      retryFailures: true,
      maxRetries: 2,
    });

    // Start batch processing
    const result = await batchProcessor.processWebUpload(
      fileBuffers,
      userId,
      {
        onProgress: (progress) => {
          // In a real implementation, this would update a database or send via WebSocket
          console.log('Batch progress:', progress);
        },
        onItemComplete: (itemResult) => {
          console.log('Item completed:', itemResult.filename, itemResult.success);
        },
        onItemError: (error) => {
          console.error('Item error:', error.filename, error.error);
        },
      }
    );

    return NextResponse.json({
      success: true,
      batchId: result.batchId,
      totalItems: result.totalItems,
      successCount: result.successCount,
      failureCount: result.failureCount,
      processingTime: result.totalProcessingTime,
      results: result.results.map(r => ({
        id: r.id,
        filename: r.filename,
        success: r.success,
        error: r.error,
        confidence: r.data?.confidence.overall,
        needsVerification: r.data && r.data.confidence.overall < 0.85,
      })),
    });
  } catch (error: any) {
    console.error('Batch upload error:', error);
    return NextResponse.json(
      { error: error.message || 'Batch processing failed' },
      { status: 500 }
    );
  }
}
