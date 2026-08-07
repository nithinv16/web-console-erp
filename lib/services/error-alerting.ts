// @ts-nocheck
/**
 * Error Alerting Service
 * 
 * Sends immediate alerts for critical errors via email, SMS, and Slack
 * Requirements: 12.3
 */

import { createClient } from '@/lib/supabase';
import { ErrorSeverity } from './error-categorizer';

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
  async sendAlert(payload: AlertPayload, config?: AlertConfig): Promise<void> {
    // Get default config if not provided
    const alertConfig = config || await this.getAlertConfig();
    
    if (!alertConfig.enabled) {
      console.log('Alerting is disabled');
      return;
    }

    // Check throttling
    if (alertConfig.throttle?.enabled && !this.shouldSendAlert(payload.errorHash || '', alertConfig.throttle)) {
      console.log('Alert throttled');
      return;
    }

    // Send alerts through configured channels
    const promises: Promise<void>[] = [];

    if (alertConfig.channels.includes('EMAIL') && alertConfig.recipients.email) {
      promises.push(this.sendEmailAlert(payload, alertConfig.recipients.email));
    }

    if (alertConfig.channels.includes('SMS') && alertConfig.recipients.phone) {
      promises.push(this.sendSMSAlert(payload, alertConfig.recipients.phone));
    }

    if (alertConfig.channels.includes('SLACK') && alertConfig.recipients.slackWebhook) {
      promises.push(this.sendSlackAlert(payload, alertConfig.recipients.slackWebhook));
    }

    if (alertConfig.channels.includes('WEBHOOK') && alertConfig.recipients.webhookUrl) {
      promises.push(this.sendWebhookAlert(payload, alertConfig.recipients.webhookUrl));
    }

    // Send all alerts in parallel
    await Promise.allSettled(promises);

    // Log alert
    await this.logAlert(payload, alertConfig.channels);

    // Update throttle counts
    if (payload.errorHash) {
      this.incrementAlertCount(payload.errorHash);
    }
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
      const response = await fetch(webhookUrl, {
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
      const response = await fetch(webhookUrl, {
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
  private async logAlert(payload: AlertPayload, channels: AlertChannel[]): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('error_alerts')
        .insert(
          channels.map(channel => ({
            error_hash: payload.errorHash,
            severity: payload.severity,
            alert_type: channel,
            recipient: 'system', // Could be more specific
            sent_at: new Date().toISOString(),
            status: 'SENT',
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
