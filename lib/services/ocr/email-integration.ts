// @ts-nocheck
/**
 * Email Integration for Invoice OCR
 * 
 * Automatically extracts and processes invoice data from email attachments.
 * Supports forwarded invoices to a designated email address.
 * 
 * Task: 21.10 - Implement email integration
 * Requirements: 22.9
 */

import { batchProcessor, BatchItem, BatchResult } from './batch-processor';
import { ExtractedInvoiceData } from './invoice-data-extractor';

export interface EmailAttachment {
  filename: string;
  contentType: string;
  size: number;
  content: Buffer;
}

export interface IncomingEmail {
  id: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  receivedAt: Date;
  attachments: EmailAttachment[];
}

export interface ProcessedEmail {
  emailId: string;
  from: string;
  subject: string;
  receivedAt: Date;
  totalAttachments: number;
  processedAttachments: number;
  invoicesExtracted: number;
  results: EmailAttachmentResult[];
  batchResult?: BatchResult;
}

export interface EmailAttachmentResult {
  filename: string;
  processed: boolean;
  isInvoice: boolean;
  data?: ExtractedInvoiceData;
  error?: string;
}

export interface EmailIntegrationConfig {
  designatedEmail: string;
  allowedSenders?: string[]; // Whitelist of allowed sender emails
  allowedDomains?: string[]; // Whitelist of allowed sender domains
  maxAttachmentSize?: number; // Max size in bytes (default: 10MB)
  supportedFormats?: string[]; // Supported file formats
  autoProcess?: boolean; // Auto-process or require manual approval
  notifyOnSuccess?: boolean;
  notifyOnFailure?: boolean;
  notificationEmail?: string;
}

export class EmailIntegrationService {
  private config: EmailIntegrationConfig;
  private readonly DEFAULT_MAX_SIZE = 10 * 1024 * 1024; // 10MB
  private readonly SUPPORTED_FORMATS = [
    'application/pdf',
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/tiff',
    'image/bmp',
  ];

  constructor(config: EmailIntegrationConfig) {
    this.config = {
      maxAttachmentSize: this.DEFAULT_MAX_SIZE,
      supportedFormats: this.SUPPORTED_FORMATS,
      autoProcess: true,
      notifyOnSuccess: false,
      notifyOnFailure: true,
      ...config,
    };
  }

  /**
   * Process incoming email with attachments
   */
  async processIncomingEmail(email: IncomingEmail): Promise<ProcessedEmail> {
    // Validate sender
    if (!this.isAllowedSender(email.from)) {
      throw new Error(`Sender ${email.from} is not authorized to send invoices`);
    }

    // Filter and validate attachments
    const validAttachments = this.filterValidAttachments(email.attachments);

    if (validAttachments.length === 0) {
      return {
        emailId: email.id,
        from: email.from,
        subject: email.subject,
        receivedAt: email.receivedAt,
        totalAttachments: email.attachments.length,
        processedAttachments: 0,
        invoicesExtracted: 0,
        results: [],
      };
    }

    // Convert to batch items
    const batchItems: BatchItem[] = validAttachments.map((attachment, index) => ({
      id: `${email.id}_${index}`,
      file: attachment.content,
      filename: attachment.filename,
      source: 'email',
      metadata: {
        emailId: email.id,
        emailFrom: email.from,
        emailSubject: email.subject,
        receivedAt: email.receivedAt,
        contentType: attachment.contentType,
        size: attachment.size,
      },
    }));

    // Process batch
    const batchResult = await batchProcessor.processBatch(batchItems, {
      maxConcurrency: 3,
      retryFailures: true,
      maxRetries: 2,
    });

    // Convert batch results to email attachment results
    const results: EmailAttachmentResult[] = batchResult.results.map(result => ({
      filename: result.filename,
      processed: result.success,
      isInvoice: result.success && !!result.data,
      data: result.data,
      error: result.error,
    }));

    const processedEmail: ProcessedEmail = {
      emailId: email.id,
      from: email.from,
      subject: email.subject,
      receivedAt: email.receivedAt,
      totalAttachments: email.attachments.length,
      processedAttachments: batchResult.successCount,
      invoicesExtracted: results.filter(r => r.isInvoice).length,
      results,
      batchResult,
    };

    // Send notifications if configured
    if (this.config.notifyOnSuccess && batchResult.successCount > 0) {
      await this.sendSuccessNotification(processedEmail);
    }

    if (this.config.notifyOnFailure && batchResult.failureCount > 0) {
      await this.sendFailureNotification(processedEmail);
    }

    return processedEmail;
  }

  /**
   * Check if sender is allowed
   */
  private isAllowedSender(senderEmail: string): boolean {
    const email = senderEmail.toLowerCase();

    // If no restrictions, allow all
    if (!this.config.allowedSenders && !this.config.allowedDomains) {
      return true;
    }

    // Check whitelist
    if (this.config.allowedSenders) {
      if (this.config.allowedSenders.some(allowed => allowed.toLowerCase() === email)) {
        return true;
      }
    }

    // Check domain whitelist
    if (this.config.allowedDomains) {
      const domain = email.split('@')[1];
      if (this.config.allowedDomains.some(allowed => allowed.toLowerCase() === domain)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Filter valid attachments
   */
  private filterValidAttachments(attachments: EmailAttachment[]): EmailAttachment[] {
    return attachments.filter(attachment => {
      // Check file size
      if (attachment.size > (this.config.maxAttachmentSize || this.DEFAULT_MAX_SIZE)) {
        console.warn(`Attachment ${attachment.filename} exceeds max size`);
        return false;
      }

      // Check content type
      if (!this.config.supportedFormats?.includes(attachment.contentType)) {
        console.warn(`Attachment ${attachment.filename} has unsupported format: ${attachment.contentType}`);
        return false;
      }

      // Check if filename suggests it's an invoice
      if (!this.isLikelyInvoice(attachment.filename)) {
        console.warn(`Attachment ${attachment.filename} doesn't appear to be an invoice`);
        return false;
      }

      return true;
    });
  }

  /**
   * Check if filename suggests it's an invoice
   */
  private isLikelyInvoice(filename: string): boolean {
    const lowerFilename = filename.toLowerCase();
    const invoiceKeywords = [
      'invoice',
      'bill',
      'receipt',
      'inv',
      'purchase',
      'order',
      'po',
      'quotation',
      'quote',
    ];

    return invoiceKeywords.some(keyword => lowerFilename.includes(keyword));
  }

  /**
   * Send success notification
   */
  private async sendSuccessNotification(processedEmail: ProcessedEmail): Promise<void> {
    if (!this.config.notificationEmail) {
      return;
    }

    const message = `
Successfully processed email from ${processedEmail.from}

Subject: ${processedEmail.subject}
Received: ${processedEmail.receivedAt.toLocaleString()}

Results:
- Total attachments: ${processedEmail.totalAttachments}
- Processed: ${processedEmail.processedAttachments}
- Invoices extracted: ${processedEmail.invoicesExtracted}

${processedEmail.results.map(r => `
  ${r.filename}: ${r.processed ? '✓ Success' : '✗ Failed'}
  ${r.error ? `  Error: ${r.error}` : ''}
  ${r.data ? `  Invoice #: ${r.data.invoiceNumber || 'N/A'}` : ''}
  ${r.data ? `  Vendor: ${r.data.vendorName || 'N/A'}` : ''}
  ${r.data ? `  Amount: ${r.data.totalAmount || 'N/A'}` : ''}
`).join('\n')}
    `.trim();

    // TODO: Implement actual email sending
    console.log('Success notification:', message);
  }

  /**
   * Send failure notification
   */
  private async sendFailureNotification(processedEmail: ProcessedEmail): Promise<void> {
    if (!this.config.notificationEmail) {
      return;
    }

    const failedResults = processedEmail.results.filter(r => !r.processed);

    const message = `
Failed to process some attachments from email: ${processedEmail.from}

Subject: ${processedEmail.subject}
Received: ${processedEmail.receivedAt.toLocaleString()}

Failed attachments:
${failedResults.map(r => `
  ${r.filename}
  Error: ${r.error || 'Unknown error'}
`).join('\n')}

Please review these attachments manually.
    `.trim();

    // TODO: Implement actual email sending
    console.error('Failure notification:', message);
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<EmailIntegrationConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): EmailIntegrationConfig {
    return { ...this.config };
  }

  /**
   * Add allowed sender
   */
  addAllowedSender(email: string): void {
    if (!this.config.allowedSenders) {
      this.config.allowedSenders = [];
    }
    if (!this.config.allowedSenders.includes(email)) {
      this.config.allowedSenders.push(email);
    }
  }

  /**
   * Remove allowed sender
   */
  removeAllowedSender(email: string): void {
    if (this.config.allowedSenders) {
      this.config.allowedSenders = this.config.allowedSenders.filter(s => s !== email);
    }
  }

  /**
   * Add allowed domain
   */
  addAllowedDomain(domain: string): void {
    if (!this.config.allowedDomains) {
      this.config.allowedDomains = [];
    }
    if (!this.config.allowedDomains.includes(domain)) {
      this.config.allowedDomains.push(domain);
    }
  }

  /**
   * Remove allowed domain
   */
  removeAllowedDomain(domain: string): void {
    if (this.config.allowedDomains) {
      this.config.allowedDomains = this.config.allowedDomains.filter(d => d !== domain);
    }
  }
}

/**
 * Email webhook handler for incoming emails
 * This would be called by your email service provider (SendGrid, Mailgun, etc.)
 */
export async function handleIncomingEmailWebhook(
  webhookPayload: any,
  config: EmailIntegrationConfig
): Promise<ProcessedEmail> {
  // Parse webhook payload (format depends on email provider)
  const email = parseEmailWebhook(webhookPayload);

  // Process email
  const service = new EmailIntegrationService(config);
  return await service.processIncomingEmail(email);
}

/**
 * Parse email webhook payload
 * This is a generic parser - you'll need to adapt it for your email provider
 */
function parseEmailWebhook(payload: any): IncomingEmail {
  // Example for SendGrid Inbound Parse
  // Adapt this for your email provider (Mailgun, AWS SES, etc.)
  
  return {
    id: payload.headers?.['message-id'] || `email_${Date.now()}`,
    from: payload.from || payload.sender,
    to: payload.to,
    subject: payload.subject || '',
    body: payload.text || payload.html || '',
    receivedAt: new Date(payload.timestamp || Date.now()),
    attachments: parseAttachments(payload.attachments || {}),
  };
}

/**
 * Parse attachments from webhook payload
 */
function parseAttachments(attachmentsData: any): EmailAttachment[] {
  const attachments: EmailAttachment[] = [];

  // Handle different formats
  if (Array.isArray(attachmentsData)) {
    for (const attachment of attachmentsData) {
      attachments.push({
        filename: attachment.filename || attachment.name,
        contentType: attachment.type || attachment.contentType || 'application/octet-stream',
        size: attachment.size || attachment.content?.length || 0,
        content: Buffer.from(attachment.content, attachment.encoding || 'base64'),
      });
    }
  } else if (typeof attachmentsData === 'object') {
    // Handle object format (e.g., SendGrid)
    for (const [filename, data] of Object.entries(attachmentsData)) {
      const attachmentData = data as any;
      attachments.push({
        filename,
        contentType: attachmentData.type || 'application/octet-stream',
        size: attachmentData.content?.length || 0,
        content: Buffer.from(attachmentData.content, attachmentData.encoding || 'base64'),
      });
    }
  }

  return attachments;
}

// Export singleton instance with default config
export const emailIntegrationService = new EmailIntegrationService({
  designatedEmail: process.env.OCR_EMAIL_ADDRESS || 'invoices@example.com',
  allowedSenders: process.env.OCR_ALLOWED_SENDERS?.split(','),
  allowedDomains: process.env.OCR_ALLOWED_DOMAINS?.split(','),
  maxAttachmentSize: parseInt(process.env.OCR_MAX_ATTACHMENT_SIZE || '10485760'), // 10MB
  autoProcess: process.env.OCR_AUTO_PROCESS !== 'false',
  notifyOnSuccess: process.env.OCR_NOTIFY_SUCCESS === 'true',
  notifyOnFailure: process.env.OCR_NOTIFY_FAILURE !== 'false',
  notificationEmail: process.env.OCR_NOTIFICATION_EMAIL,
});
