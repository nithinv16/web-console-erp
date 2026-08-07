// @ts-nocheck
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

export const runtime = 'nodejs';
export const maxDuration = 300; // 5 minutes for processing

/**
 * POST /api/ocr/email-webhook
 * 
 * Webhook endpoint for incoming emails with invoice attachments
 */
export async function POST(request: NextRequest) {
  try {
    // Verify webhook signature (if configured)
    const signature = request.headers.get('x-webhook-signature');
    if (process.env.OCR_WEBHOOK_SECRET && signature) {
      const isValid = await verifyWebhookSignature(request, signature);
      if (!isValid) {
        return NextResponse.json(
          { error: 'Invalid webhook signature' },
          { status: 401 }
        );
      }
    }

    // Parse webhook payload
    const payload = await request.json();

    // Get email provider from header or config
    const provider = request.headers.get('x-email-provider') || process.env.EMAIL_PROVIDER || 'sendgrid';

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
      {
        error: 'Failed to process email',
        message: error.message,
      },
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
  return NextResponse.json({
    status: 'ok',
    service: 'OCR Email Integration',
    designatedEmail: emailIntegrationService.getConfig().designatedEmail,
  });
}

/**
 * Verify webhook signature
 */
async function verifyWebhookSignature(request: NextRequest, signature: string): Promise<boolean> {
  try {
    const secret = process.env.OCR_WEBHOOK_SECRET;
    if (!secret) return true; // No secret configured, skip verification

    // Get raw body
    const body = await request.text();

    // Compute HMAC
    const crypto = require('crypto');
    const hmac = crypto.createHmac('sha256', secret);
    hmac.update(body);
    const expectedSignature = hmac.digest('hex');

    // Compare signatures
    return signature === expectedSignature;
  } catch (error) {
    console.error('Signature verification error:', error);
    return false;
  }
}
