// @ts-nocheck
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
    const emailData: EmailData = await request.json();

    if (!emailData.attachments || emailData.attachments.length === 0) {
      return NextResponse.json(
        { error: 'No attachments found in email' },
        { status: 400 }
      );
    }

    // Filter for image and PDF attachments
    const validAttachments = emailData.attachments.filter(att => {
      const contentType = att.contentType.toLowerCase();
      return (
        contentType.includes('image/') ||
        contentType.includes('application/pdf')
      );
    });

    if (validAttachments.length === 0) {
      return NextResponse.json(
        { error: 'No valid invoice attachments found (images or PDFs only)' },
        { status: 400 }
      );
    }

    // Convert attachments to buffers
    const attachmentBuffers = validAttachments.map((att, index) => ({
      id: `email_${Date.now()}_${index}`,
      buffer: Buffer.from(att.content, 'base64'),
      filename: att.filename,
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
      { error: error.message || 'Email batch processing failed' },
      { status: 500 }
    );
  }
}
