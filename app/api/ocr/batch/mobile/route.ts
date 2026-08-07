// @ts-nocheck
/**
 * Mobile Batch Upload API Route
 * 
 * Handles batch upload from mobile app
 * Optimized for mobile network conditions
 * 
 * POST /api/ocr/batch/mobile
 */

import { NextRequest, NextResponse } from 'next/server';
import { BatchProcessor } from '@/lib/services/ocr/batch-processor';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const files = formData.getAll('files') as File[];
    const deviceId = formData.get('deviceId') as string;
    const userId = formData.get('userId') as string;

    if (!files || files.length === 0) {
      return NextResponse.json(
        { error: 'No files provided' },
        { status: 400 }
      );
    }

    // Mobile uploads limited to 20 files per batch
    if (files.length > 20) {
      return NextResponse.json(
        { error: 'Maximum 20 files allowed per mobile batch' },
        { status: 400 }
      );
    }

    // Convert files to buffers
    const fileBuffers = await Promise.all(
      files.map(async (file, index) => ({
        id: `mobile_${deviceId}_${Date.now()}_${index}`,
        buffer: Buffer.from(await file.arrayBuffer()),
        filename: file.name,
      }))
    );

    const batchProcessor = new BatchProcessor({
      maxConcurrency: 2, // Lower concurrency for mobile
      retryFailures: true,
      maxRetries: 3, // More retries for mobile network issues
    });

    const result = await batchProcessor.processMobileUpload(
      fileBuffers,
      {
        onProgress: (progress) => {
          console.log('Mobile batch progress:', progress);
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
        data: r.success ? {
          vendorName: r.data?.vendorName,
          invoiceNumber: r.data?.invoiceNumber,
          totalAmount: r.data?.totalAmount,
          confidence: r.data?.confidence.overall,
        } : undefined,
      })),
    });
  } catch (error: any) {
    console.error('Mobile batch upload error:', error);
    return NextResponse.json(
      { error: error.message || 'Mobile batch processing failed' },
      { status: 500 }
    );
  }
}
