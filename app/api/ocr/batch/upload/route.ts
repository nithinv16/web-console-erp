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
import { requireCompanyContext } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';

export const runtime = 'nodejs';
export const maxDuration = 300; // 5 minutes

/** Upload limits. Without these, one request could exhaust function memory. */
const MAX_FILES = 20;
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10MB per file
const MAX_TOTAL_BYTES = 50 * 1024 * 1024; // 50MB per batch
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/tiff',
]);

export async function POST(request: NextRequest) {
  try {
    // SECURITY: this route accepted unauthenticated uploads, used a caller-supplied
    // userId, and buffered every file into memory with no size or type limits.
    const auth = await requireCompanyContext();
    if (!auth.ok) return auth.response;
    // OCR calls a paid provider per page: a few batches per minute per user.
    const limited = await enforceRateLimit('ocr-batch-upload', auth.context.userId, {
      capacity: 5,
      refillPerMinute: 5,
      supabase: auth.context.supabase,
    });
    if (limited) return limited;
    // Reject an oversized request before buffering anything.
    const declaredLength = Number(request.headers.get('content-length') || 0);
    if (declaredLength > MAX_TOTAL_BYTES) {
      return NextResponse.json(
        { error: 'Upload exceeds the maximum allowed size' },
        { status: 413 }
      );
    }

    const formData = await request.formData();
    const files = formData.getAll('files') as File[];
    const source = formData.get('source') as string || 'web';
    // Attribution comes from the verified session, never from form input.
    const userId = auth.context.userId;

    if (!files || files.length === 0) {
      return NextResponse.json(
        { error: 'No files provided' },
        { status: 400 }
      );
    }

    if (files.length > MAX_FILES) {
      return NextResponse.json(
        { error: `Maximum ${MAX_FILES} files allowed per batch` },
        { status: 400 }
      );
    }

    // Validate type and size before allocating buffers.
    let totalBytes = 0;
    for (const file of files) {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        return NextResponse.json(
          { error: `Unsupported file type for "${file.name}"` },
          { status: 415 }
        );
      }

      if (file.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: `"${file.name}" exceeds the ${MAX_FILE_BYTES / (1024 * 1024)}MB per-file limit` },
          { status: 413 }
        );
      }

      totalBytes += file.size;
      if (totalBytes > MAX_TOTAL_BYTES) {
        return NextResponse.json(
          { error: 'Upload exceeds the maximum allowed size' },
          { status: 413 }
        );
      }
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
      { error: 'Batch processing failed' },
      { status: 500 }
    );
  }
}
