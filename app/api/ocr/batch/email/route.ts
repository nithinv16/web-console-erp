/**
 * Email Batch Processing API Route
 * 
 * Handles invoice attachments received via email
 * Processes all attachments from an email
 * 
 * POST /api/ocr/batch/email
 */

import { NextRequest, NextResponse } from 'next/server';
import { BatchProcessor } from '@/lib/services/ocr/batch-processor';
import { requireUser } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';
import {
  UPLOAD_MAX_FILES,
  UPLOAD_MAX_FILE_BYTES,
  UPLOAD_MAX_TOTAL_BYTES,
  base64DecodedLength,
  checkDeclaredBodySize,
} from '@/lib/middleware/upload-limits';

export const runtime = 'nodejs';
export const maxDuration = 300;

interface EmailAttachment {
  filename: string;
  content: string; // Base64 encoded
  contentType: string;
}

interface EmailData {
  from: string;
  subject: string;
  attachments: EmailAttachment[];
  receivedAt: string;
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const limited = await enforceRateLimit('ocr-batch', auth.context.userId, { capacity: 10 });
    if (limited) return limited;

    // base64 inflates by 4/3; allow that plus JSON framing before buffering the body.
    const sizeError = checkDeclaredBodySize(request, Math.ceil((UPLOAD_MAX_TOTAL_BYTES * 4) / 3) + 1024 * 1024);
    if (sizeError) return sizeError;

    let emailData: EmailData;
    try {
      emailData = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    if (!emailData || !Array.isArray(emailData.attachments) || emailData.attachments.length === 0) {
      return NextResponse.json(
        { error: 'No attachments found in email' },
        { status: 400 }
      );
    }
    if (emailData.attachments.length > UPLOAD_MAX_FILES) {
      return NextResponse.json(
        { error: `Maximum ${UPLOAD_MAX_FILES} attachments allowed per email` },
        { status: 400 }
      );
    }

    // Filter for image and PDF attachments
    const validAttachments = emailData.attachments.filter(att => {
      if (!att || typeof att.content !== 'string' || typeof att.contentType !== 'string') return false;
      const contentType = att.contentType.toLowerCase();
      return (
        contentType.startsWith('image/') ||
        contentType.startsWith('application/pdf')
      );
    });
    if (validAttachments.length === 0) {
      return NextResponse.json(
        { error: 'No valid invoice attachments found (images or PDFs only)' },
        { status: 400 }
      );
    }

    // Size check on the encoded length before any base64 decoding.
    let totalBytes = 0;
    for (const att of validAttachments) {
      const decoded = base64DecodedLength(att.content);
      if (decoded > UPLOAD_MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: `Each attachment must be at most ${UPLOAD_MAX_FILE_BYTES / (1024 * 1024)}MB` },
          { status: 413 }
        );
      }
      totalBytes += decoded;
      if (totalBytes > UPLOAD_MAX_TOTAL_BYTES) {
        return NextResponse.json({ error: 'Attachments exceed the maximum allowed size' }, { status: 413 });
      }
    }

    // Convert attachments to buffers
    const attachmentBuffers = validAttachments.map((att, index) => ({
      id: `email_${Date.now()}_${index}`,
      buffer: Buffer.from(att.content, 'base64'),
      filename: typeof att.filename === 'string' ? att.filename.slice(0, 255) : `attachment_${index}`,
      emailFrom: emailData.from,
      emailSubject: emailData.subject,
    }));

    const batchProcessor = new BatchProcessor({
      maxConcurrency: 3,
      retryFailures: true,
      maxRetries: 2,
    });

    const result = await batchProcessor.processEmailAttachments(
      attachmentBuffers,
      {
        onProgress: (progress) => {
          console.log('Email batch progress:', progress);
        },
      }
    );

    // Send email notification with results
    const successfulInvoices = result.results.filter(r => r.success);
    const failedInvoices = result.results.filter(r => !r.success);

    return NextResponse.json({
      success: true,
      batchId: result.batchId,
      emailFrom: emailData.from,
      emailSubject: emailData.subject,
      totalAttachments: validAttachments.length,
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
          vendorGSTIN: r.data?.vendorGSTIN,
          invoiceNumber: r.data?.invoiceNumber,
          invoiceDate: r.data?.invoiceDate,
          totalAmount: r.data?.totalAmount,
          confidence: r.data?.confidence.overall,
          needsVerification: r.data && r.data.confidence.overall < 0.85,
        } : undefined,
      })),
      summary: {
        successfulInvoices: successfulInvoices.length,
        failedInvoices: failedInvoices.length,
        totalAmount: successfulInvoices.reduce(
          (sum, r) => sum + (r.data?.totalAmount || 0),
          0
        ),
      },
    });
  } catch (error: any) {
    console.error('Email batch processing error:', error);
    return NextResponse.json(
      { error: 'Email batch processing failed' },
      { status: 500 }
    );
  }
}
