/**
 * Email Webhook Handler for Invoice OCR
 * 
 * Receives incoming emails with invoice attachments and processes them automatically.
 * Supports webhooks from various email providers (SendGrid, Mailgun, AWS SES, etc.)
 * 
 * Task: 21.10 - Implement email integration
 * Requirements: 22.9
 */

import { NextRequest, NextResponse } from 'next/server';
import { emailIntegrationService, handleIncomingEmailWebhook } from '@/lib/services/ocr/email-integration';
import { createClient } from '@/lib/supabase';
import { verifyHmacSignature } from '@/lib/api/route-guard';

export const runtime = 'nodejs';
export const maxDuration = 300; // 5 minutes for processing

/** Reject oversized payloads before parsing or decoding attachments. */
const MAX_WEBHOOK_BYTES = 20 * 1024 * 1024;
const MAX_ATTACHMENTS = 20;

/**
 * POST /api/ocr/email-webhook
 * 
 * Webhook endpoint for incoming emails with invoice attachments
 */
export async function POST(request: NextRequest) {
  try {
    // SECURITY / CORRECTNESS: previously verification only ran when a signature
    // header was *present*, so omitting the header bypassed a configured secret.
    // The old helper also called request.text() after request.json() had already
    // consumed the stream, so verification could never work. The body is now read
    // once as raw text, size-capped, verified, and only then parsed.
    const secret = process.env.OCR_WEBHOOK_SECRET;

    if (!secret) {
      console.error('[OCR webhook] OCR_WEBHOOK_SECRET is not configured; refusing request');
      return NextResponse.json(
        { error: 'Webhook is not configured' },
        { status: 503 }
      );
    }

    const rawBody = await request.text();

    if (rawBody.length > MAX_WEBHOOK_BYTES) {
      return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
    }

    const signature = request.headers.get('x-webhook-signature');
    const isValid = await verifyHmacSignature(rawBody, signature, secret, 'sha256');

    if (!isValid) {
      return NextResponse.json(
        { error: 'Invalid webhook signature' },
        { status: 401 }
      );
    }

    // Parse webhook payload
    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const attachmentCount = Array.isArray(payload?.attachments) ? payload.attachments.length : 0;
    if (attachmentCount > MAX_ATTACHMENTS) {
      return NextResponse.json(
        { error: `A maximum of ${MAX_ATTACHMENTS} attachments is allowed` },
        { status: 413 }
      );
    }

    // Process email
    const result = await handleIncomingEmailWebhook(payload, emailIntegrationService.getConfig());

    // Store results in database
    const supabase = createClient();
    
    // Store email processing record
    const { data: emailRecord, error: emailError } = await supabase
      .from('ocr_email_processing')
      .insert({
        email_id: result.emailId,
        from_email: result.from,
        subject: result.subject,
        received_at: result.receivedAt.toISOString(),
        total_attachments: result.totalAttachments,
        processed_attachments: result.processedAttachments,
        invoices_extracted: result.invoicesExtracted,
        processing_status: result.invoicesExtracted > 0 ? 'success' : 'no_invoices',
        batch_id: result.batchResult?.batchId,
      })
      .select()
      .single();

    if (emailError) {
      console.error('Error storing email record:', emailError);
    }

    // Store individual attachment results
    if (emailRecord && result.results.length > 0) {
      const attachmentRecords = result.results.map((attachmentResult, index) => ({
        email_processing_id: emailRecord.id,
        filename: attachmentResult.filename,
        processed: attachmentResult.processed,
        is_invoice: attachmentResult.isInvoice,
        error_message: attachmentResult.error,
        // Store extracted data
        vendor_name: attachmentResult.data?.vendorName,
        vendor_gstin: attachmentResult.data?.vendorGSTIN,
        invoice_number: attachmentResult.data?.invoiceNumber,
        invoice_date: attachmentResult.data?.invoiceDate?.toISOString(),
        total_amount: attachmentResult.data?.totalAmount,
        confidence_score: attachmentResult.data?.confidence.overall,
        needs_review: attachmentResult.data ? (
          attachmentResult.data.validationFlags.lowConfidence ||
          attachmentResult.data.validationFlags.missingCriticalFields.length > 0
        ) : false,
      }));

      const { error: attachmentsError } = await supabase
        .from('ocr_email_attachments')
        .insert(attachmentRecords);

      if (attachmentsError) {
        console.error('Error storing attachment records:', attachmentsError);
      }
    }

    // Return success response
    return NextResponse.json({
      success: true,
      emailId: result.emailId,
      processedAttachments: result.processedAttachments,
      invoicesExtracted: result.invoicesExtracted,
      results: result.results.map(r => ({
        filename: r.filename,
        processed: r.processed,
        isInvoice: r.isInvoice,
        needsReview: r.data?.validationFlags.lowConfidence || false,
      })),
    });

  } catch (error: any) {
    console.error('Email webhook error:', error);
    
    return NextResponse.json(
      { error: 'Failed to process email' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/ocr/email-webhook
 * 
 * Health check endpoint
 */
export async function GET() {
  // Does not disclose the designated inbox address to unauthenticated callers.
  return NextResponse.json({
    status: 'ok',
    service: 'OCR Email Integration',
    configured: Boolean(process.env.OCR_WEBHOOK_SECRET),
  });
}
