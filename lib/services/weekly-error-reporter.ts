/**
 * Weekly Error Report Generator
 * 
 * Generates weekly error reports with top errors, trends, and resolution metrics
 * Requirements: 12.10
 */

import { createClient } from '@/lib/supabase';

export interface WeeklyErrorReport {
  id: string;
  week_start: string;
  week_end: string;
  total_errors: number;
  critical_errors: number;
  high_errors: number;
  medium_errors: number;
  low_errors: number;
  top_errors: Array<{
    error_hash: string;
    message: string;
    severity: string;
    count: number;
  }>;
  error_trends: Array<{
    date: string;
    count: number;
    critical_count: number;
  }>;
  resolution_metrics: {
    total_groups: number;
    resolved: number;
    in_progress: number;
    open: number;
    ignored: number;
  };
  generated_at: string;
}

export class WeeklyErrorReporter {
  private static instance: WeeklyErrorReporter;
  private supabase = createClient();

  private constructor() {}

  static getInstance(): WeeklyErrorReporter {
    if (!WeeklyErrorReporter.instance) {
      WeeklyErrorReporter.instance = new WeeklyErrorReporter();
    }
    return WeeklyErrorReporter.instance;
  }

  /**
   * Generate weekly error report
   */
  async generateReport(weekStart?: Date, weekEnd?: Date): Promise<WeeklyErrorReport | null> {
    try {
      // Default to last week if not specified
      if (!weekStart || !weekEnd) {
        const now = new Date();
        weekEnd = new Date(now);
        weekEnd.setDate(now.getDate() - now.getDay()); // Last Sunday
        weekStart = new Date(weekEnd);
        weekStart.setDate(weekEnd.getDate() - 6); // Previous Monday
      }

      // Call database function to generate report
      const { data, error } = await this.supabase
        .rpc('generate_weekly_error_report', {
          p_week_start: weekStart.toISOString().split('T')[0],
          p_week_end: weekEnd.toISOString().split('T')[0],
        });

      if (error) {
        console.error('Failed to generate weekly report:', error);
        return null;
      }

      // Fetch the generated report
      const { data: report, error: fetchError } = await this.supabase
        .from('weekly_error_reports')
        .select('*')
        .eq('id', data)
        .single();

      if (fetchError || !report) {
        console.error('Failed to fetch generated report:', fetchError);
        return null;
      }

      return report as WeeklyErrorReport;
    } catch (err) {
      console.error('Error generating weekly report:', err);
      return null;
    }
  }

  /**
   * Get latest report
   */
  async getLatestReport(): Promise<WeeklyErrorReport | null> {
    try {
      const { data, error } = await this.supabase
        .from('weekly_error_reports')
        .select('*')
        .order('generated_at', { ascending: false })
        .limit(1)
        .single();

      if (error || !data) {
        console.error('Failed to fetch latest report:', error);
        return null;
      }

      return data as WeeklyErrorReport;
    } catch (err) {
      console.error('Error fetching latest report:', err);
      return null;
    }
  }

  /**
   * Get all reports
   */
  async getAllReports(limit: number = 10): Promise<WeeklyErrorReport[]> {
    try {
      const { data, error } = await this.supabase
        .from('weekly_error_reports')
        .select('*')
        .order('week_start', { ascending: false })
        .limit(limit);

      if (error || !data) {
        console.error('Failed to fetch reports:', error);
        return [];
      }

      return data as WeeklyErrorReport[];
    } catch (err) {
      console.error('Error fetching reports:', err);
      return [];
    }
  }

  /**
   * Format report as HTML email
   */
  formatReportEmail(report: WeeklyErrorReport): string {
    const weekStart = new Date(report.week_start).toLocaleDateString();
    const weekEnd = new Date(report.week_end).toLocaleDateString();

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .header { background-color: #f4f4f4; padding: 20px; text-align: center; }
          .content { padding: 20px; }
          .stats { display: flex; justify-content: space-around; margin: 20px 0; }
          .stat-card { text-align: center; padding: 15px; background: #f9f9f9; border-radius: 5px; }
          .stat-value { font-size: 32px; font-weight: bold; }
          .stat-label { font-size: 14px; color: #666; }
          table { width: 100%; border-collapse: collapse; margin: 20px 0; }
          th, td { padding: 12px; text-align: left; border-bottom: 1px solid #ddd; }
          th { background-color: #f4f4f4; font-weight: bold; }
          .critical { color: #dc2626; }
          .high { color: #ea580c; }
          .medium { color: #f59e0b; }
          .low { color: #3b82f6; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Weekly Error Report</h1>
          <p>${weekStart} - ${weekEnd}</p>
        </div>
        
        <div class="content">
          <h2>Summary</h2>
          <div class="stats">
            <div class="stat-card">
              <div class="stat-value">${report.total_errors}</div>
              <div class="stat-label">Total Errors</div>
            </div>
            <div class="stat-card">
              <div class="stat-value critical">${report.critical_errors}</div>
              <div class="stat-label">Critical</div>
            </div>
            <div class="stat-card">
              <div class="stat-value high">${report.high_errors}</div>
              <div class="stat-label">High</div>
            </div>
            <div class="stat-card">
              <div class="stat-value medium">${report.medium_errors}</div>
              <div class="stat-label">Medium</div>
            </div>
            <div class="stat-card">
              <div class="stat-value low">${report.low_errors}</div>
              <div class="stat-label">Low</div>
            </div>
          </div>

          <h2>Top Errors</h2>
          <table>
            <thead>
              <tr>
                <th>Severity</th>
                <th>Message</th>
                <th>Count</th>
              </tr>
            </thead>
            <tbody>
              ${report.top_errors?.map(error => `
                <tr>
                  <td class="${error.severity.toLowerCase()}">${error.severity}</td>
                  <td>${error.message}</td>
                  <td>${error.count}</td>
                </tr>
              `).join('') || '<tr><td colspan="3">No errors</td></tr>'}
            </tbody>
          </table>

          <h2>Resolution Metrics</h2>
          <table>
            <thead>
              <tr>
                <th>Status</th>
                <th>Count</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Total Error Groups</td>
                <td>${report.resolution_metrics?.total_groups || 0}</td>
              </tr>
              <tr>
                <td>Resolved</td>
                <td>${report.resolution_metrics?.resolved || 0}</td>
              </tr>
              <tr>
                <td>In Progress</td>
                <td>${report.resolution_metrics?.in_progress || 0}</td>
              </tr>
              <tr>
                <td>Open</td>
                <td>${report.resolution_metrics?.open || 0}</td>
              </tr>
              <tr>
                <td>Ignored</td>
                <td>${report.resolution_metrics?.ignored || 0}</td>
              </tr>
            </tbody>
          </table>

          <h2>Daily Trends</h2>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Total Errors</th>
                <th>Critical Errors</th>
              </tr>
            </thead>
            <tbody>
              ${report.error_trends?.map(trend => `
                <tr>
                  <td>${new Date(trend.date).toLocaleDateString()}</td>
                  <td>${trend.count}</td>
                  <td class="critical">${trend.critical_count}</td>
                </tr>
              `).join('') || '<tr><td colspan="3">No data</td></tr>'}
            </tbody>
          </table>

          <p style="margin-top: 30px; text-align: center;">
            <a href="${process.env.NEXT_PUBLIC_APP_URL}/monitoring/errors" 
               style="background-color: #3b82f6; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">
              View Full Dashboard
            </a>
          </p>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Send report via email
   */
  async sendReportEmail(report: WeeklyErrorReport, recipients: string[]): Promise<boolean> {
    try {
      const emailBody = this.formatReportEmail(report);
      const weekStart = new Date(report.week_start).toLocaleDateString();
      const weekEnd = new Date(report.week_end).toLocaleDateString();

      const response = await fetch('/api/alerts/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: recipients,
          subject: `Weekly Error Report: ${weekStart} - ${weekEnd}`,
          body: emailBody,
        }),
      });

      return response.ok;
    } catch (err) {
      console.error('Failed to send report email:', err);
      return false;
    }
  }

  /**
   * Schedule automatic weekly report generation
   */
  scheduleWeeklyReports(): void {
    // Run every Monday at 9 AM
    const now = new Date();
    const nextMonday = new Date(now);
    nextMonday.setDate(now.getDate() + ((1 + 7 - now.getDay()) % 7));
    nextMonday.setHours(9, 0, 0, 0);

    // On a Monday after 9 AM "this Monday 9 AM" is already past: use next week's.
    if (nextMonday.getTime() <= now.getTime()) nextMonday.setDate(nextMonday.getDate() + 7);
    const timeUntilNextMonday = nextMonday.getTime() - now.getTime();

    setTimeout(() => {
      this.generateAndSendReport();
      
      // Schedule weekly
      setInterval(() => {
        this.generateAndSendReport();
      }, 7 * 24 * 60 * 60 * 1000); // 1 week
    }, timeUntilNextMonday);

    console.log(`Weekly reports scheduled for ${nextMonday.toISOString()}`);
  }

  /**
   * Generate and send report
   */
  private async generateAndSendReport(): Promise<void> {
    try {
      console.log('Generating weekly error report...');
      
      const report = await this.generateReport();
      
      if (!report) {
        console.error('Failed to generate report');
        return;
      }

      // Get recipients from environment or database
      const recipients = process.env.WEEKLY_REPORT_RECIPIENTS?.split(',') || [];
      
      if (recipients.length > 0) {
        const sent = await this.sendReportEmail(report, recipients);
        if (sent) {
          console.log('Weekly report sent successfully');
        } else {
          console.error('Failed to send weekly report');
        }
      }
    } catch (err) {
      console.error('Error in weekly report generation:', err);
    }
  }
}

// Export singleton instance
export const weeklyErrorReporter = WeeklyErrorReporter.getInstance();

// Auto-schedule in production. Not during `next build`: the build imports this module
// while collecting page data and would start timers and query the live database.
if (typeof window === 'undefined' && process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
  weeklyErrorReporter.scheduleWeeklyReports();
}
