/**
 * Report Email Service
 * 
 * Handles email delivery of scheduled reports
 * 
 * Requirements: 16.8
 */

import { createClient as createSessionClient } from '@/lib/supabase';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { sendEmail } from '@/lib/services/email-sender';

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const supabase = createSessionClient();

export interface EmailRecipient {
  email: string;
  name?: string;
  type: 'to' | 'cc' | 'bcc';
}

export interface EmailAttachment {
  filename: string;
  content: Buffer | string;
  contentType: string;
}

export interface SendReportEmailParams {
  recipients: EmailRecipient[];
  subject: string;
  reportName: string;
  reportUrl: string;
  format: string;
  generatedAt: Date;
  companyName?: string;
  attachment?: EmailAttachment;
}

export class ReportEmailService {
  /**
   * Send report email to recipients
   * Requirement 16.8: Email to distribution list
   */
  async sendReportEmail(params: SendReportEmailParams): Promise<void> {
    try {
      const {
        recipients,
        subject,
        reportName,
        reportUrl,
        format,
        generatedAt,
        companyName,
        attachment,
      } = params;

      // Separate recipients by type
      const toRecipients = recipients.filter(r => r.type === 'to');
      const ccRecipients = recipients.filter(r => r.type === 'cc');
      const bccRecipients = recipients.filter(r => r.type === 'bcc');

      // Build email HTML
      const emailHtml = this.buildEmailHtml({
        reportName,
        reportUrl,
        format,
        generatedAt,
        companyName,
      });

      // Sends through SendGrid when configured; throws NotConfiguredError
      // otherwise so the schedule is not reported as delivered.
      await sendEmail({
        to: toRecipients.map(r => r.email),
        cc: ccRecipients.map(r => r.email),
        bcc: bccRecipients.map(r => r.email),
        subject,
        html: emailHtml,
        attachments: attachment
          ? [{
              filename: attachment.filename,
              content: Buffer.isBuffer(attachment.content)
                ? attachment.content.toString('base64')
                : Buffer.from(attachment.content).toString('base64'),
              type: attachment.contentType,
            }]
          : undefined,
      });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      // Do not log recipients or report content.
      console.error('Error sending report email:', error instanceof Error ? error.message : error);
      throw new ApiError(
        ErrorCode.EXTERNAL_SERVICE_ERROR,
        'Failed to send report email'
      );
    }
  }
  /**
   * Build HTML email template
   */
  private buildEmailHtml(params: {
    reportName: string;
    reportUrl: string;
    format: string;
    generatedAt: Date;
    companyName?: string;
  }): string {
    const reportName = escapeHtml(params.reportName);
    const companyName = params.companyName ? escapeHtml(params.companyName) : undefined;
    const format = escapeHtml(params.format);
    const generatedAt = params.generatedAt;
    const reportUrl = /^https?:\/\//i.test(params.reportUrl) ? escapeHtml(params.reportUrl) : '#';

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Scheduled Report: ${reportName}</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin-bottom: 20px;">
    <h2 style="color: #1976d2; margin-top: 0;">Scheduled Report Ready</h2>
    ${companyName ? `<p style="color: #666; margin: 0;">${companyName}</p>` : ''}
  </div>

  <div style="background-color: white; padding: 20px; border: 1px solid #e0e0e0; border-radius: 5px;">
    <h3 style="color: #333; margin-top: 0;">${reportName}</h3>
    
    <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
      <tr>
        <td style="padding: 10px 0; border-bottom: 1px solid #e0e0e0;"><strong>Format:</strong></td>
        <td style="padding: 10px 0; border-bottom: 1px solid #e0e0e0;">${format.toUpperCase()}</td>
      </tr>
      <tr>
        <td style="padding: 10px 0; border-bottom: 1px solid #e0e0e0;"><strong>Generated:</strong></td>
        <td style="padding: 10px 0; border-bottom: 1px solid #e0e0e0;">${generatedAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
      </tr>
    </table>

    <div style="text-align: center; margin: 30px 0;">
      <a href="${reportUrl}" 
         style="display: inline-block; background-color: #1976d2; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold;">
        Download Report
      </a>
    </div>

    <p style="color: #666; font-size: 14px; margin-top: 30px;">
      This is an automated email from your scheduled report. The report will be available for download for 30 days.
    </p>
  </div>

  <div style="text-align: center; margin-top: 20px; padding-top: 20px; border-top: 1px solid #e0e0e0;">
    <p style="color: #999; font-size: 12px; margin: 0;">
      © ${new Date().getFullYear()} ${companyName || 'Your Company'}. All rights reserved.
    </p>
  </div>
</body>
</html>
    `.trim();
  }

  /**
   * Send test email
   */
  async sendTestEmail(email: string, companyName?: string): Promise<void> {
    await this.sendReportEmail({
      recipients: [{ email, type: 'to' }],
      subject: 'Test Email - Scheduled Reports',
      reportName: 'Test Report',
      reportUrl: 'https://example.com/test-report.pdf',
      format: 'pdf',
      generatedAt: new Date(),
      companyName,
    });
  }
}

// Export singleton instance
export const reportEmailService = new ReportEmailService();
