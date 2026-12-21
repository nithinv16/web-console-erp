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
import { requireUser } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';
import { OCR_ALLOWED_MIME_TYPES, checkDeclaredBodySize, checkFiles } from '@/lib/middleware/upload-limits';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const limited = await enforceRateLimit('ocr-batch', auth.context.userId, { capacity: 10 });
    if (limited) return limited;

    // Refuse oversized bodies before formData() buffers them.
    const sizeError = checkDeclaredBodySize(request);
    if (sizeError) return sizeError;

    const formData = await request.formData();
    const rawDeviceId = formData.get('deviceId');
    // deviceId only labels item ids; keep it short and inert. The caller's userId comes
    // from the session, never from form input.
    const deviceId =
      typeof rawDeviceId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(rawDeviceId) ? rawDeviceId : 'unknown';

    // Count, per-file size (File.size) and total size are checked before reading bytes.
    const checked = checkFiles(formData.getAll('files'), { allowedTypes: OCR_ALLOWED_MIME_TYPES });
    if (!checked.ok) return checked.response;
    const files = checked.files;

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
      { error: 'Mobile batch processing failed' },
      { status: 500 }
    );
  }
}
