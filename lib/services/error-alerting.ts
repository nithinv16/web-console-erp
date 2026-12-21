/**
 * Error Alerting Service
 * 
 * Sends immediate alerts for critical errors via email, SMS, and Slack
 * Requirements: 12.3
 */

import { createClient } from '@/lib/supabase';
import { ErrorSeverity } from './error-categorizer';
import { safeOutboundFetch } from '@/lib/utils/outbound-url';

export type AlertChannel = 'EMAIL' | 'SMS' | 'SLACK' | 'WEBHOOK';

export interface AlertConfig {
  enabled: boolean;
  channels: AlertChannel[];
  recipients: {
    email?: string[];
    phone?: string[];
    slackWebhook?: string;
    webhookUrl?: string;
  };
  throttle?: {
    enabled: boolean;
    maxAlertsPerHour: number;
    maxAlertsPerDay: number;
  };
}

export interface AlertPayload {
  severity: ErrorSeverity;
  message: string;
  errorMessage?: string;
  stackTrace?: string;
  userId?: string;
  pageUrl?: string;
  timestamp: Date;
  errorHash?: string;
  occurrenceCount?: number;
}

export type AlertDeliveryStatus = 'SENT' | 'FAILED' | 'SKIPPED';

export interface AlertDeliveryResult {
  channel: AlertChannel;
  status: AlertDeliveryStatus;
  recipient: string;
  error?: string;
}

/**
 * Outcome of an alert fan-out. Callers can now tell whether an alert actually
 * reached anybody instead of assuming success.
 */
export interface AlertDeliveryReport {
  delivered: number;
  failed: number;
  skipped: number;
  results: AlertDeliveryResult[];
  suppressed?: 'disabled' | 'throttled';
}

export class ErrorAlertingService {
  private static instance: ErrorAlertingService;
  private supabase = createClient();
  private alertCounts: Map<string, { hour: number; day: number; lastReset: Date }> = new Map();

  private constructor() {}

  static getInstance(): ErrorAlertingService {
    if (!ErrorAlertingService.instance) {
      ErrorAlertingService.instance = new ErrorAlertingService();
    }
    return ErrorAlertingService.instance;
  }

  /**
   * Send alert for critical error
   */
  async sendAlert(
    payload: AlertPayload,
    config?: AlertConfig
  ): Promise<AlertDeliveryReport> {
    // Get default config if not provided
    const alertConfig = config || await this.getAlertConfig();
    
    if (!alertConfig.enabled) {
      console.log('Alerting is disabled');
      return { delivered: 0, failed: 0, skipped: 0, results: [], suppressed: 'disabled' };
    }

    // Check throttling
    if (alertConfig.throttle?.enabled && !this.shouldSendAlert(payload.errorHash || '', alertConfig.throttle)) {
      console.log('Alert throttled');
      return { delivered: 0, failed: 0, skipped: 0, results: [], suppressed: 'throttled' };
    }

    // Build the channel list. A channel that is enabled but has no usable
    // recipient is recorded as SKIPPED rather than silently dropped and then
    // logged as sent.
    const attempts: Array<{ channel: AlertChannel; run: () => Promise<void>; recipient: string }> = []
    const skipped: AlertDeliveryResult[] = []

    const addChannel = (
      channel: AlertChannel,
      hasRecipient: boolean,
      recipient: string,
      run: () => Promise<void>
    ) => {
      if (!alertConfig.channels.includes(channel)) return
      if (!hasRecipient) {
        skipped.push({
          channel,
          status: 'SKIPPED',
          recipient,
          error: 'No recipient configured',
        })
        return
      }
      attempts.push({ channel, run, recipient })
    }

    const emailRecipients = alertConfig.recipients.email || []
    addChannel('EMAIL', emailRecipients.length > 0, emailRecipients.join(','), () =>
      this.sendEmailAlert(payload, emailRecipients)
    )

    const phoneRecipients = alertConfig.recipients.phone || []
    addChannel('SMS', phoneRecipients.length > 0, phoneRecipients.join(','), () =>
      this.sendSMSAlert(payload, phoneRecipients)
    )

    addChannel(
      'SLACK',
      Boolean(alertConfig.recipients.slackWebhook),
      'slack-webhook',
      () => this.sendSlackAlert(payload, alertConfig.recipients.slackWebhook!)
    )

    addChannel(
      'WEBHOOK',
      Boolean(alertConfig.recipients.webhookUrl),
      'webhook',
      () => this.sendWebhookAlert(payload, alertConfig.recipients.webhookUrl!)
    )

    // Send all alerts in parallel, then INSPECT the outcomes. Previously the
    // settled results were discarded, so a total delivery failure was invisible.
    const settled = await Promise.allSettled(attempts.map(a => a.run()))

    const results: AlertDeliveryResult[] = attempts.map((attempt, index) => {
      const outcome = settled[index]
      if (outcome.status === 'fulfilled') {
        return { channel: attempt.channel, status: 'SENT', recipient: attempt.recipient }
      }
      return {
        channel: attempt.channel,
        status: 'FAILED',
        recipient: attempt.recipient,
        error: outcome.reason instanceof Error ? outcome.reason.message : 'Unknown error',
      }
    })

    const allResults = [...results, ...skipped]

    // Log the real per-channel outcome.
    await this.logAlert(payload, allResults);

    // Update throttle counts
    if (payload.errorHash) {
      this.incrementAlertCount(payload.errorHash);
    }

    const report: AlertDeliveryReport = {
      delivered: allResults.filter(r => r.status === 'SENT').length,
      failed: allResults.filter(r => r.status === 'FAILED').length,
      skipped: allResults.filter(r => r.status === 'SKIPPED').length,
      results: allResults,
    }

    if (report.delivered === 0) {
      console.error('[Alerting] No alert channel delivered successfully', report.results)
    }

    return report
  }

  /**
   * Send email alert
   */
  private async sendEmailAlert(payload: AlertPayload, recipients: string[]): Promise<void> {
    try {
      const response = await fetch('/api/alerts/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: recipients,
          subject: `[${payload.severity}] ${payload.message}`,
          body: this.formatEmailBody(payload),
        }),
      });

      if (!response.ok) {
        throw new Error(`Email alert failed: ${response.statusText}`);
      }

      console.log('Email alert sent successfully');
    } catch (error) {
      console.error('Failed to send email alert:', error);
      throw error;
    }
  }

  /**
   * Send SMS alert
   */
  private async sendSMSAlert(payload: AlertPayload, recipients: string[]): Promise<void> {
    try {
      const response = await fetch('/api/alerts/sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: recipients,
          message: this.formatSMSBody(payload),
        }),
      });

      if (!response.ok) {
        throw new Error(`SMS alert failed: ${response.statusText}`);
      }

      console.log('SMS alert sent successfully');
    } catch (error) {
      console.error('Failed to send SMS alert:', error);
      throw error;
    }
  }

  /**
   * Send Slack alert
   */
  private async sendSlackAlert(payload: AlertPayload, webhookUrl: string): Promise<void> {
    try {
      // SSRF-safe: validated URL, no redirects, 10 s timeout.
      const response = await safeOutboundFetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `🚨 ${payload.severity} Error Alert`,
          blocks: [
            {
              type: 'header',
              text: {
                type: 'plain_text',
                text: `🚨 ${payload.severity} Error Alert`,
              },
            },
            {
              type: 'section',
              fields: [
                {
                  type: 'mrkdwn',
                  text: `*Message:*\n${payload.message}`,
                },
                {
                  type: 'mrkdwn',
                  text: `*Severity:*\n${payload.severity}`,
                },
                {
                  type: 'mrkdwn',
                  text: `*Time:*\n${payload.timestamp.toISOString()}`,
                },
                {
                  type: 'mrkdwn',
                  text: `*Page:*\n${payload.pageUrl || 'N/A'}`,
                },
              ],
            },
            ...(payload.errorMessage ? [{
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: `*Error:*\n\`\`\`${payload.errorMessage}\`\`\``,
              },
            }] : []),
            ...(payload.stackTrace ? [{
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: `*Stack Trace:*\n\`\`\`${payload.stackTrace.substring(0, 500)}\`\`\``,
              },
            }] : []),
          ],
        }),
      });

      if (!response.ok) {
        throw new Error(`Slack alert failed: ${response.statusText}`);
      }

      console.log('Slack alert sent successfully');
    } catch (error) {
      console.error('Failed to send Slack alert:', error);
      throw error;
    }
  }

  /**
   * Send webhook alert
   */
  private async sendWebhookAlert(payload: AlertPayload, webhookUrl: string): Promise<void> {
    try {
      // SSRF-safe: validated URL, no redirects, 10 s timeout.
      const response = await safeOutboundFetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Webhook alert failed: ${response.statusText}`);
      }

      console.log('Webhook alert sent successfully');
    } catch (error) {
      console.error('Failed to send webhook alert:', error);
      throw error;
    }
  }

  /**
   * Format email body
   */
  private formatEmailBody(payload: AlertPayload): string {
    return `
      <h2>🚨 ${payload.severity} Error Alert</h2>
      
      <h3>Error Details</h3>
      <ul>
        <li><strong>Message:</strong> ${payload.message}</li>
        <li><strong>Severity:</strong> ${payload.severity}</li>
        <li><strong>Time:</strong> ${payload.timestamp.toISOString()}</li>
        <li><strong>Page URL:</strong> ${payload.pageUrl || 'N/A'}</li>
        <li><strong>User ID:</strong> ${payload.userId || 'N/A'}</li>
        ${payload.occurrenceCount ? `<li><strong>Occurrences:</strong> ${payload.occurrenceCount}</li>` : ''}
      </ul>
      
      ${payload.errorMessage ? `
        <h3>Error Message</h3>
        <pre>${payload.errorMessage}</pre>
      ` : ''}
      
      ${payload.stackTrace ? `
        <h3>Stack Trace</h3>
        <pre>${payload.stackTrace}</pre>
      ` : ''}
      
      <p>
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/monitoring/errors/${payload.errorHash}">
          View in Dashboard
        </a>
      </p>
    `;
  }

  /**
   * Format SMS body
   */
  private formatSMSBody(payload: AlertPayload): string {
    return `[${payload.severity}] ${payload.message.substring(0, 100)}... Time: ${payload.timestamp.toLocaleTimeString()}`;
  }

  /**
   * Log alert to database
   */
  private async logAlert(
    payload: AlertPayload,
    results: AlertDeliveryResult[]
  ): Promise<void> {
    if (results.length === 0) return;

    try {
      const { error } = await this.supabase
        .from('error_alerts')
        .insert(
          // Records the actual outcome per channel. This table previously stored
          // status 'SENT' unconditionally, so the audit trail asserted delivery
          // even when every provider call failed.
          results.map(result => ({
            error_hash: payload.errorHash,
            severity: payload.severity,
            alert_type: result.channel,
            recipient: result.recipient,
            sent_at: result.status === 'SENT' ? new Date().toISOString() : null,
            status: result.status,
            error_message: result.error ?? null,
          }))
        );

      if (error) {
        console.error('Failed to log alert:', error);
      }
    } catch (err) {
      console.error('Error logging alert:', err);
    }
  }

  /**
   * Get alert configuration
   */
  private async getAlertConfig(): Promise<AlertConfig> {
    // In production, this would fetch from database or config service
    // For now, return default config
    return {
      enabled: true,
      channels: ['EMAIL', 'SLACK'],
      recipients: {
        email: process.env.ALERT_EMAIL_RECIPIENTS?.split(',') || [],
        slackWebhook: process.env.SLACK_WEBHOOK_URL,
      },
      throttle: {
        enabled: true,
        maxAlertsPerHour: 10,
        maxAlertsPerDay: 50,
      },
    };
  }

  /**
   * Check if alert should be sent (throttling)
   */
  private shouldSendAlert(errorHash: string, throttle: { maxAlertsPerHour: number; maxAlertsPerDay: number }): boolean {
    const now = new Date();
    const counts = this.alertCounts.get(errorHash);

    if (!counts) {
      return true;
    }

    // Reset counts if needed
    const hoursSinceReset = (now.getTime() - counts.lastReset.getTime()) / (1000 * 60 * 60);
    if (hoursSinceReset >= 24) {
      this.alertCounts.set(errorHash, { hour: 0, day: 0, lastReset: now });
      return true;
    } else if (hoursSinceReset >= 1) {
      counts.hour = 0;
      counts.lastReset = now;
    }

    // Check limits
    if (counts.hour >= throttle.maxAlertsPerHour) {
      return false;
    }

    if (counts.day >= throttle.maxAlertsPerDay) {
      return false;
    }

    return true;
  }

  /**
   * Increment alert count
   */
  private incrementAlertCount(errorHash: string): void {
    const counts = this.alertCounts.get(errorHash) || { hour: 0, day: 0, lastReset: new Date() };
    counts.hour++;
    counts.day++;
    this.alertCounts.set(errorHash, counts);
  }

  /**
   * Test alert system
   */
  async testAlert(channel: AlertChannel): Promise<boolean> {
    try {
      const testPayload: AlertPayload = {
        severity: 'CRITICAL',
        message: 'Test alert - please ignore',
        timestamp: new Date(),
      };

      const config: AlertConfig = {
        enabled: true,
        channels: [channel],
        recipients: await this.getAlertConfig().then(c => c.recipients),
      };

      await this.sendAlert(testPayload, config);
      return true;
    } catch (error) {
      console.error('Test alert failed:', error);
      return false;
    }
  }
}

// Export singleton instance
export const alertingService = ErrorAlertingService.getInstance();

// Export convenience function
export const sendCriticalAlert = (payload: AlertPayload) =>
  alertingService.sendAlert(payload);
