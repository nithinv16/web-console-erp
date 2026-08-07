// @ts-nocheck
/**
 * Budget Alerts
 * 
 * Manages budget alerts and notifications for AWS AI services
 * Sends alerts via email, SMS, and in-app notifications
 */

import { getCostTracker, BudgetAlert } from './ai-cost-tracker';
import { getCostMonitor } from './cost-monitor';
import { getCostControlSettings } from '@/lib/config/aws-config';

export interface AlertConfig {
  enabled: boolean;
  channels: {
    email: boolean;
    sms: boolean;
    inApp: boolean;
    webhook: boolean;
  };
  recipients: {
    emails: string[];
    phones: string[];
    webhookUrl?: string;
  };
  thresholds: {
    warning: number; // Percentage
    critical: number; // Percentage
  };
  frequency: {
    maxAlertsPerHour: number;
    maxAlertsPerDay: number;
  };
}

export interface AlertHistory {
  id: string;
  alert: BudgetAlert;
  sentAt: number;
  channels: string[];
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: number;
}

export interface ThrottleAction {
  action: 'disable' | 'reduce' | 'cache-only';
  services: string[];
  reason: string;
  appliedAt: number;
  expiresAt?: number;
}

/**
 * Budget alert management service
 */
export class BudgetAlertManager {
  private costTracker = getCostTracker();
  private costMonitor = getCostMonitor();
  private costControlSettings = getCostControlSettings();
  private alertHistory: AlertHistory[] = [];
  private throttleActions: ThrottleAction[] = [];
  private alertConfig: AlertConfig;
  private lastAlertTime = new Map<string, number>();

  constructor(config?: Partial<AlertConfig>) {
    this.alertConfig = {
      enabled: true,
      channels: {
        email: true,
        sms: false,
        inApp: true,
        webhook: false,
      },
      recipients: {
        emails: [],
        phones: [],
      },
      thresholds: {
        warning: this.costControlSettings.warningThreshold,
        critical: this.costControlSettings.criticalThreshold,
      },
      frequency: {
        maxAlertsPerHour: 5,
        maxAlertsPerDay: 20,
      },
      ...config,
    };
  }

  /**
   * Check budgets and send alerts if needed
   */
  async checkAndAlert(): Promise<void> {
    if (!this.alertConfig.enabled) {
      return;
    }

    const budgetStatus = this.costMonitor.getBudgetStatus();
    const alerts: BudgetAlert[] = [];

    // Check daily budget
    if (budgetStatus.daily.status === 'critical' || budgetStatus.daily.status === 'exceeded') {
      alerts.push({
        level: budgetStatus.daily.status === 'exceeded' ? 'exceeded' : 'critical',
        message: `Daily AI budget ${budgetStatus.daily.status}: $${budgetStatus.daily.spent.toFixed(2)} of $${budgetStatus.daily.budget.toFixed(2)}`,
        currentSpend: budgetStatus.daily.spent,
        budgetLimit: budgetStatus.daily.budget,
        percentage: budgetStatus.daily.percentage,
        timestamp: Date.now(),
      });
    } else if (budgetStatus.daily.status === 'warning') {
      alerts.push({
        level: 'warning',
        message: `Daily AI budget warning: $${budgetStatus.daily.spent.toFixed(2)} of $${budgetStatus.daily.budget.toFixed(2)} (${budgetStatus.daily.percentage.toFixed(1)}%)`,
        currentSpend: budgetStatus.daily.spent,
        budgetLimit: budgetStatus.daily.budget,
        percentage: budgetStatus.daily.percentage,
        timestamp: Date.now(),
      });
    }

    // Check monthly budget
    if (budgetStatus.monthly.status === 'critical' || budgetStatus.monthly.status === 'exceeded') {
      alerts.push({
        level: budgetStatus.monthly.status === 'exceeded' ? 'exceeded' : 'critical',
        message: `Monthly AI budget ${budgetStatus.monthly.status}: $${budgetStatus.monthly.spent.toFixed(2)} of $${budgetStatus.monthly.budget.toFixed(2)}`,
        currentSpend: budgetStatus.monthly.spent,
        budgetLimit: budgetStatus.monthly.budget,
        percentage: budgetStatus.monthly.percentage,
        timestamp: Date.now(),
      });
    } else if (budgetStatus.monthly.status === 'warning') {
      alerts.push({
        level: 'warning',
        message: `Monthly AI budget warning: $${budgetStatus.monthly.spent.toFixed(2)} of $${budgetStatus.monthly.budget.toFixed(2)} (${budgetStatus.monthly.percentage.toFixed(1)}%)`,
        currentSpend: budgetStatus.monthly.spent,
        budgetLimit: budgetStatus.monthly.budget,
        percentage: budgetStatus.monthly.percentage,
        timestamp: Date.now(),
      });
    }

    // Send alerts
    for (const alert of alerts) {
      await this.sendAlert(alert);
    }

    // Apply automatic throttling if needed
    if (this.costMonitor.shouldThrottle()) {
      await this.applyAutomaticThrottling();
    }
  }

  /**
   * Send an alert through configured channels
   */
  private async sendAlert(alert: BudgetAlert): Promise<void> {
    // Check rate limiting
    if (!this.shouldSendAlert(alert)) {
      console.log(`[BudgetAlerts] Rate limit reached, skipping alert: ${alert.message}`);
      return;
    }

    const channels: string[] = [];
    const alertId = this.generateAlertId();

    try {
      // Send email alerts
      if (this.alertConfig.channels.email && this.alertConfig.recipients.emails.length > 0) {
        await this.sendEmailAlert(alert);
        channels.push('email');
      }

      // Send SMS alerts
      if (this.alertConfig.channels.sms && this.alertConfig.recipients.phones.length > 0) {
        await this.sendSMSAlert(alert);
        channels.push('sms');
      }

      // Send in-app notification
      if (this.alertConfig.channels.inApp) {
        await this.sendInAppAlert(alert);
        channels.push('in-app');
      }

      // Send webhook notification
      if (this.alertConfig.channels.webhook && this.alertConfig.recipients.webhookUrl) {
        await this.sendWebhookAlert(alert);
        channels.push('webhook');
      }

      // Record alert in history
      this.alertHistory.push({
        id: alertId,
        alert,
        sentAt: Date.now(),
        channels,
        acknowledged: false,
      });

      // Update last alert time
      this.lastAlertTime.set(alert.level, Date.now());

      console.log(`[BudgetAlerts] Alert sent via ${channels.join(', ')}: ${alert.message}`);
    } catch (error) {
      console.error('[BudgetAlerts] Failed to send alert:', error);
    }
  }

  /**
   * Send email alert
   */
  private async sendEmailAlert(alert: BudgetAlert): Promise<void> {
    // TODO: Integrate with email service (SendGrid, AWS SES, etc.)
    console.log(`[BudgetAlerts] Email alert: ${alert.message}`);
    
    // Example email content
    const emailContent = {
      to: this.alertConfig.recipients.emails,
      subject: `[${alert.level.toUpperCase()}] AI Budget Alert`,
      body: `
        ${alert.message}
        
        Current Spend: $${alert.currentSpend.toFixed(2)}
        Budget Limit: $${alert.budgetLimit.toFixed(2)}
        Percentage: ${alert.percentage.toFixed(1)}%
        
        Time: ${new Date(alert.timestamp).toLocaleString()}
        
        ${alert.level === 'critical' || alert.level === 'exceeded' 
          ? 'Automatic throttling may be applied to prevent further overspending.' 
          : 'Please monitor usage closely.'}
      `,
    };

    // In production, send actual email
    // await emailService.send(emailContent);
  }

  /**
   * Send SMS alert
   */
  private async sendSMSAlert(alert: BudgetAlert): Promise<void> {
    // TODO: Integrate with SMS service (Twilio, AWS SNS, etc.)
    console.log(`[BudgetAlerts] SMS alert: ${alert.message}`);
    
    const smsContent = {
      to: this.alertConfig.recipients.phones,
      message: `[${alert.level.toUpperCase()}] ${alert.message}`,
    };

    // In production, send actual SMS
    // await smsService.send(smsContent);
  }

  /**
   * Send in-app notification
   */
  private async sendInAppAlert(alert: BudgetAlert): Promise<void> {
    // TODO: Integrate with notification system
    console.log(`[BudgetAlerts] In-app alert: ${alert.message}`);
    
    // In production, send to notification service
    // await notificationService.send({
    //   type: 'budget-alert',
    //   level: alert.level,
    //   message: alert.message,
    //   data: alert,
    // });
  }

  /**
   * Send webhook alert
   */
  private async sendWebhookAlert(alert: BudgetAlert): Promise<void> {
    if (!this.alertConfig.recipients.webhookUrl) {
      return;
    }

    try {
      const response = await fetch(this.alertConfig.recipients.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'budget-alert',
          alert,
          timestamp: Date.now(),
        }),
      });

      if (!response.ok) {
        throw new Error(`Webhook failed: ${response.statusText}`);
      }

      console.log(`[BudgetAlerts] Webhook alert sent: ${alert.message}`);
    } catch (error) {
      console.error('[BudgetAlerts] Webhook alert failed:', error);
    }
  }

  /**
   * Apply automatic throttling when budget is exceeded
   */
  private async applyAutomaticThrottling(): Promise<void> {
    const recommendations = this.costMonitor.getThrottlingRecommendations();
    const metrics = this.costMonitor.getCostMetrics();

    // Determine which services to throttle based on cost
    const servicesToThrottle = Object.entries(metrics.breakdown.byService)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 3) // Top 3 most expensive services
      .map(([service]) => service);

    const throttleAction: ThrottleAction = {
      action: 'reduce',
      services: servicesToThrottle,
      reason: `Budget threshold exceeded. Recommendations: ${recommendations.join('; ')}`,
      appliedAt: Date.now(),
      expiresAt: Date.now() + 3600000, // Expires in 1 hour
    };

    this.throttleActions.push(throttleAction);

    console.warn(`[BudgetAlerts] Automatic throttling applied to: ${servicesToThrottle.join(', ')}`);
    console.warn(`[BudgetAlerts] Reason: ${throttleAction.reason}`);

    // Send critical alert about throttling
    await this.sendAlert({
      level: 'critical',
      message: `Automatic throttling applied to ${servicesToThrottle.join(', ')} due to budget exceeded`,
      currentSpend: metrics.current.thisMonth,
      budgetLimit: this.costControlSettings.monthlyBudget,
      percentage: (metrics.current.thisMonth / this.costControlSettings.monthlyBudget) * 100,
      timestamp: Date.now(),
    });
  }

  /**
   * Check if alert should be sent based on rate limiting
   */
  private shouldSendAlert(alert: BudgetAlert): boolean {
    const now = Date.now();
    const oneHourAgo = now - 3600000;
    const oneDayAgo = now - 86400000;

    // Count recent alerts
    const recentAlerts = this.alertHistory.filter(h => h.sentAt > oneDayAgo);
    const lastHourAlerts = recentAlerts.filter(h => h.sentAt > oneHourAgo);

    // Check hourly limit
    if (lastHourAlerts.length >= this.alertConfig.frequency.maxAlertsPerHour) {
      return false;
    }

    // Check daily limit
    if (recentAlerts.length >= this.alertConfig.frequency.maxAlertsPerDay) {
      return false;
    }

    // Check if same level alert was sent recently (within 15 minutes)
    const lastAlertOfLevel = this.lastAlertTime.get(alert.level);
    if (lastAlertOfLevel && now - lastAlertOfLevel < 900000) {
      return false;
    }

    return true;
  }

  /**
   * Acknowledge an alert
   */
  acknowledgeAlert(alertId: string, acknowledgedBy: string): boolean {
    const alert = this.alertHistory.find(h => h.id === alertId);
    if (alert && !alert.acknowledged) {
      alert.acknowledged = true;
      alert.acknowledgedBy = acknowledgedBy;
      alert.acknowledgedAt = Date.now();
      return true;
    }
    return false;
  }

  /**
   * Get alert history
   */
  getAlertHistory(since?: number): AlertHistory[] {
    if (since) {
      return this.alertHistory.filter(h => h.sentAt >= since);
    }
    return [...this.alertHistory];
  }

  /**
   * Get active throttle actions
   */
  getActiveThrottleActions(): ThrottleAction[] {
    const now = Date.now();
    return this.throttleActions.filter(
      action => !action.expiresAt || action.expiresAt > now
    );
  }

  /**
   * Check if a service is currently throttled
   */
  isServiceThrottled(service: string): boolean {
    const activeActions = this.getActiveThrottleActions();
    return activeActions.some(action => action.services.includes(service));
  }

  /**
   * Remove throttle action
   */
  removeThrottle(service: string): void {
    const now = Date.now();
    this.throttleActions = this.throttleActions.filter(
      action => !action.services.includes(service) || (action.expiresAt && action.expiresAt <= now)
    );
  }

  /**
   * Update alert configuration
   */
  updateConfig(config: Partial<AlertConfig>): void {
    this.alertConfig = {
      ...this.alertConfig,
      ...config,
    };
  }

  /**
   * Get current configuration
   */
  getConfig(): AlertConfig {
    return { ...this.alertConfig };
  }

  /**
   * Generate unique alert ID
   */
  private generateAlertId(): string {
    return `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Clear old alert history
   */
  clearOldHistory(olderThan: number = 2592000000): void {
    // Default: 30 days
    const cutoff = Date.now() - olderThan;
    this.alertHistory = this.alertHistory.filter(h => h.sentAt >= cutoff);
  }

  /**
   * Get daily summary for reporting
   */
  getDailySummary(): {
    date: string;
    totalAlerts: number;
    alertsByLevel: Record<string, number>;
    acknowledged: number;
    throttleActions: number;
  } {
    const today = new Date().toISOString().split('T')[0];
    const todayStart = new Date(today).getTime();
    const todayAlerts = this.alertHistory.filter(h => h.sentAt >= todayStart);

    const alertsByLevel: Record<string, number> = {};
    todayAlerts.forEach(h => {
      alertsByLevel[h.alert.level] = (alertsByLevel[h.alert.level] || 0) + 1;
    });

    return {
      date: today,
      totalAlerts: todayAlerts.length,
      alertsByLevel,
      acknowledged: todayAlerts.filter(h => h.acknowledged).length,
      throttleActions: this.throttleActions.filter(a => a.appliedAt >= todayStart).length,
    };
  }
}

/**
 * Singleton instance
 */
let budgetAlertManagerInstance: BudgetAlertManager | null = null;

/**
 * Get singleton budget alert manager instance
 */
export function getBudgetAlertManager(): BudgetAlertManager {
  if (!budgetAlertManagerInstance) {
    budgetAlertManagerInstance = new BudgetAlertManager();
  }
  return budgetAlertManagerInstance;
}

/**
 * Reset budget alert manager (useful for testing)
 */
export function resetBudgetAlertManager(): void {
  budgetAlertManagerInstance = null;
}

/**
 * Start automatic budget monitoring
 * Checks budgets every 5 minutes
 */
export function startBudgetMonitoring(intervalMinutes: number = 5): NodeJS.Timeout {
  const manager = getBudgetAlertManager();
  
  // Initial check
  manager.checkAndAlert();

  // Set up periodic checks
  return setInterval(() => {
    manager.checkAndAlert();
  }, intervalMinutes * 60 * 1000);
}
