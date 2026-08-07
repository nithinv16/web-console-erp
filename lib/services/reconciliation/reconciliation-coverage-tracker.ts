// @ts-nocheck
/**
 * Reconciliation Coverage Tracker
 * 
 * Tracks reconciliation coverage percentage and monitors trends.
 * Alerts when coverage falls below 80% threshold.
 * 
 * Task: 22.8 - Track reconciliation coverage
 * Requirements: 23.8
 * 
 * Features:
 * - Calculate coverage percentage for bank and GST reconciliation
 * - Alert when coverage below 80%
 * - Monitor trends over time
 * - Track coverage by period, vendor, and transaction type
 * - Generate coverage reports and analytics
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// =====================================================
// TYPE DEFINITIONS
// =====================================================

export type ReconciliationType = 'bank' | 'gst' | 'both';
export type CoverageStatus = 'excellent' | 'good' | 'warning' | 'critical';
export type TrendDirection = 'improving' | 'stable' | 'declining';

export interface CoverageConfig {
  // Alert thresholds
  criticalThreshold: number;       // Default: 0.80 (80%)
  warningThreshold: number;        // Default: 0.85 (85%)
  excellentThreshold: number;      // Default: 0.95 (95%)
  
  // Trend analysis
  trendPeriods: number;            // Default: 6 (months)
  trendThreshold: number;          // Default: 0.05 (5% change)
  
  // Alert settings
  enableAlerts: boolean;           // Default: true
  alertChannels: string[];         // Default: ['email', 'dashboard']
}

export interface CoverageMetrics {
  // Overall metrics
  totalTransactions: number;
  reconciledTransactions: number;
  unreconciledTransactions: number;
  coveragePercentage: number;
  status: CoverageStatus;
  
  // Breakdown by type
  bankCoverage: CoverageBreakdown;
  gstCoverage: CoverageBreakdown;
  
  // Time period
  period: string;
  startDate: string;
  endDate: string;
  
  // Metadata
  calculatedAt: string;
  companyId: string;
}

export interface CoverageBreakdown {
  total: number;
  reconciled: number;
  unreconciled: number;
  percentage: number;
  autoMatched: number;
  manuallyMatched: number;
  inReview: number;
}

export interface CoverageTrend {
  periods: PeriodCoverage[];
  direction: TrendDirection;
  changePercentage: number;
  averageCoverage: number;
  lowestCoverage: PeriodCoverage;
  highestCoverage: PeriodCoverage;
}

export interface PeriodCoverage {
  period: string;
  coveragePercentage: number;
  totalTransactions: number;
  reconciledTransactions: number;
  status: CoverageStatus;
}

export interface CoverageAlert {
  id: string;
  type: 'coverage_below_threshold' | 'declining_trend' | 'critical_coverage';
  severity: 'critical' | 'warning' | 'info';
  message: string;
  coveragePercentage: number;
  threshold: number;
  period: string;
  createdAt: string;
  acknowledged: boolean;
}

export interface VendorCoverage {
  vendorId: string;
  vendorName: string;
  vendorGstin?: string;
  totalTransactions: number;
  reconciledTransactions: number;
  coveragePercentage: number;
  status: CoverageStatus;
  lastReconciled?: string;
}

export interface CoverageReport {
  summary: CoverageMetrics;
  trend: CoverageTrend;
  alerts: CoverageAlert[];
  vendorBreakdown: VendorCoverage[];
  recommendations: string[];
  generatedAt: string;
}

const DEFAULT_CONFIG: CoverageConfig = {
  criticalThreshold: 0.80,
  warningThreshold: 0.85,
  excellentThreshold: 0.95,
  trendPeriods: 6,
  trendThreshold: 0.05,
  enableAlerts: true,
  alertChannels: ['email', 'dashboard'],
};

// =====================================================
// RECONCILIATION COVERAGE TRACKER
// =====================================================

export class ReconciliationCoverageTracker {
  private config: CoverageConfig;

  constructor(config: Partial<CoverageConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Calculate current coverage metrics
   * Requirement 23.8: Calculate coverage percentage
   */
  async calculateCoverage(
    companyId: string,
    period: string,
    type: ReconciliationType = 'both'
  ): Promise<CoverageMetrics> {
    const { startDate, endDate } = this.parsePeriod(period);

    // Get bank reconciliation coverage
    const bankCoverage = type === 'gst' ? null : 
      await this.getBankCoverage(companyId, startDate, endDate);

    // Get GST reconciliation coverage
    const gstCoverage = type === 'bank' ? null :
      await this.getGSTCoverage(companyId, startDate, endDate);

    // Calculate overall metrics
    const totalTransactions = 
      (bankCoverage?.total || 0) + (gstCoverage?.total || 0);
    const reconciledTransactions = 
      (bankCoverage?.reconciled || 0) + (gstCoverage?.reconciled || 0);
    const coveragePercentage = totalTransactions > 0 
      ? reconciledTransactions / totalTransactions 
      : 0;

    const metrics: CoverageMetrics = {
      totalTransactions,
      reconciledTransactions,
      unreconciledTransactions: totalTransactions - reconciledTransactions,
      coveragePercentage,
      status: this.getCoverageStatus(coveragePercentage),
      bankCoverage: bankCoverage || this.getEmptyBreakdown(),
      gstCoverage: gstCoverage || this.getEmptyBreakdown(),
      period,
      startDate,
      endDate,
      calculatedAt: new Date().toISOString(),
      companyId,
    };

    // Check for alerts
    if (this.config.enableAlerts) {
      await this.checkAndCreateAlerts(metrics);
    }

    return metrics;
  }

  /**
   * Get bank reconciliation coverage
   */
  private async getBankCoverage(
    companyId: string,
    startDate: string,
    endDate: string
  ): Promise<CoverageBreakdown> {
    // Get total bank transactions
    const { count: totalCount, error: totalError } = await supabase
      .from('bank_transactions')
      .select('*', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .gte('transaction_date', startDate)
      .lt('transaction_date', endDate);

    if (totalError) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch bank transactions', { totalError });
    }

    // Get reconciled transactions
    const { count: reconciledCount, error: reconciledError } = await supabase
      .from('bank_reconciliation_matches')
      .select('bank_transaction_id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .gte('matched_at', startDate)
      .lt('matched_at', endDate);

    if (reconciledError) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch reconciled transactions', { reconciledError });
    }

    // Get auto-matched count
    const { count: autoMatchedCount } = await supabase
      .from('bank_reconciliation_matches')
      .select('*', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .eq('auto_matched', true)
      .gte('matched_at', startDate)
      .lt('matched_at', endDate);

    // Get in-review count
    const { count: inReviewCount } = await supabase
      .from('bank_reconciliation_review_queue')
      .select('*', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .eq('status', 'pending')
      .gte('created_at', startDate)
      .lt('created_at', endDate);

    const total = totalCount || 0;
    const reconciled = reconciledCount || 0;
    const autoMatched = autoMatchedCount || 0;
    const inReview = inReviewCount || 0;

    return {
      total,
      reconciled,
      unreconciled: total - reconciled,
      percentage: total > 0 ? reconciled / total : 0,
      autoMatched,
      manuallyMatched: reconciled - autoMatched,
      inReview,
    };
  }

  /**
   * Get GST reconciliation coverage
   */
  private async getGSTCoverage(
    companyId: string,
    startDate: string,
    endDate: string
  ): Promise<CoverageBreakdown> {
    // Get total GSTR entries
    const { count: totalCount, error: totalError } = await supabase
      .from('gstr_entries')
      .select('*', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .gte('invoice_date', startDate)
      .lt('invoice_date', endDate);

    if (totalError) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch GSTR entries', { totalError });
    }

    // Get matched entries
    const { count: matchedCount, error: matchedError } = await supabase
      .from('gst_reconciliation_matches')
      .select('gstr_entry_id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .gte('matched_at', startDate)
      .lt('matched_at', endDate);

    if (matchedError) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch matched GSTR entries', { matchedError });
    }

    // Get auto-matched count
    const { count: autoMatchedCount } = await supabase
      .from('gst_reconciliation_matches')
      .select('*', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .eq('auto_matched', true)
      .gte('matched_at', startDate)
      .lt('matched_at', endDate);

    // Get mismatches (in review)
    const { count: mismatchCount } = await supabase
      .from('gst_reconciliation_mismatches')
      .select('*', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .eq('resolution_status', 'pending')
      .gte('created_at', startDate)
      .lt('created_at', endDate);

    const total = totalCount || 0;
    const matched = matchedCount || 0;
    const autoMatched = autoMatchedCount || 0;
    const inReview = mismatchCount || 0;

    return {
      total,
      reconciled: matched,
      unreconciled: total - matched,
      percentage: total > 0 ? matched / total : 0,
      autoMatched,
      manuallyMatched: matched - autoMatched,
      inReview,
    };
  }

  /**
   * Get coverage trend over multiple periods
   * Requirement 23.8: Monitor trends
   */
  async getCoverageTrend(
    companyId: string,
    type: ReconciliationType = 'both'
  ): Promise<CoverageTrend> {
    const periods: PeriodCoverage[] = [];
    const currentDate = new Date();

    // Get coverage for last N periods
    for (let i = 0; i < this.config.trendPeriods; i++) {
      const periodDate = new Date(currentDate);
      periodDate.setMonth(periodDate.getMonth() - i);
      const period = this.formatPeriod(periodDate);

      const metrics = await this.calculateCoverage(companyId, period, type);
      
      periods.unshift({
        period,
        coveragePercentage: metrics.coveragePercentage,
        totalTransactions: metrics.totalTransactions,
        reconciledTransactions: metrics.reconciledTransactions,
        status: metrics.status,
      });
    }

    // Calculate trend
    const direction = this.calculateTrendDirection(periods);
    const changePercentage = this.calculateChangePercentage(periods);
    const averageCoverage = periods.reduce((sum, p) => sum + p.coveragePercentage, 0) / periods.length;
    const lowestCoverage = periods.reduce((min, p) => 
      p.coveragePercentage < min.coveragePercentage ? p : min
    );
    const highestCoverage = periods.reduce((max, p) => 
      p.coveragePercentage > max.coveragePercentage ? p : max
    );

    return {
      periods,
      direction,
      changePercentage,
      averageCoverage,
      lowestCoverage,
      highestCoverage,
    };
  }

  /**
   * Get vendor-wise coverage breakdown
   */
  async getVendorCoverage(
    companyId: string,
    period: string
  ): Promise<VendorCoverage[]> {
    const { startDate, endDate } = this.parsePeriod(period);

    // Get vendor-wise GST reconciliation data
    const { data: vendors, error } = await supabase
      .from('suppliers')
      .select(`
        id,
        name,
        gstin,
        purchase_orders!inner(
          id,
          order_date,
          gst_reconciliation_matches(id, matched_at)
        )
      `)
      .eq('purchase_orders.company_id', companyId)
      .gte('purchase_orders.order_date', startDate)
      .lt('purchase_orders.order_date', endDate);

    if (error) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch vendor coverage', { error });
    }

    const vendorCoverageMap = new Map<string, VendorCoverage>();

    for (const vendor of vendors || []) {
      const totalTransactions = vendor.purchase_orders?.length || 0;
      const reconciledTransactions = vendor.purchase_orders?.filter(
        (po: any) => po.gst_reconciliation_matches && po.gst_reconciliation_matches.length > 0
      ).length || 0;

      const coveragePercentage = totalTransactions > 0 
        ? reconciledTransactions / totalTransactions 
        : 0;

      vendorCoverageMap.set(vendor.id, {
        vendorId: vendor.id,
        vendorName: vendor.name,
        vendorGstin: vendor.gstin,
        totalTransactions,
        reconciledTransactions,
        coveragePercentage,
        status: this.getCoverageStatus(coveragePercentage),
      });
    }

    return Array.from(vendorCoverageMap.values())
      .sort((a, b) => a.coveragePercentage - b.coveragePercentage); // Lowest coverage first
  }

  /**
   * Generate comprehensive coverage report
   */
  async generateCoverageReport(
    companyId: string,
    period: string,
    type: ReconciliationType = 'both'
  ): Promise<CoverageReport> {
    const summary = await this.calculateCoverage(companyId, period, type);
    const trend = await this.getCoverageTrend(companyId, type);
    const alerts = await this.getActiveAlerts(companyId);
    const vendorBreakdown = await this.getVendorCoverage(companyId, period);
    const recommendations = this.generateRecommendations(summary, trend, vendorBreakdown);

    return {
      summary,
      trend,
      alerts,
      vendorBreakdown,
      recommendations,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Check and create alerts if coverage below threshold
   * Requirement 23.8: Alert when below 80%
   */
  private async checkAndCreateAlerts(metrics: CoverageMetrics): Promise<void> {
    const alerts: Omit<CoverageAlert, 'id' | 'createdAt' | 'acknowledged'>[] = [];

    // Critical coverage alert
    if (metrics.coveragePercentage < this.config.criticalThreshold) {
      alerts.push({
        type: 'critical_coverage',
        severity: 'critical',
        message: `Reconciliation coverage is critically low at ${(metrics.coveragePercentage * 100).toFixed(1)}%. Immediate action required.`,
        coveragePercentage: metrics.coveragePercentage,
        threshold: this.config.criticalThreshold,
        period: metrics.period,
      });
    }

    // Warning alert
    if (metrics.coveragePercentage >= this.config.criticalThreshold && 
        metrics.coveragePercentage < this.config.warningThreshold) {
      alerts.push({
        type: 'coverage_below_threshold',
        severity: 'warning',
        message: `Reconciliation coverage is below target at ${(metrics.coveragePercentage * 100).toFixed(1)}%. Consider reviewing unreconciled transactions.`,
        coveragePercentage: metrics.coveragePercentage,
        threshold: this.config.warningThreshold,
        period: metrics.period,
      });
    }

    // Save alerts to database
    for (const alert of alerts) {
      await this.saveAlert(metrics.companyId, alert);
    }

    // Send notifications if configured
    if (alerts.length > 0) {
      await this.sendAlertNotifications(metrics.companyId, alerts);
    }
  }

  /**
   * Save alert to database
   */
  private async saveAlert(
    companyId: string,
    alert: Omit<CoverageAlert, 'id' | 'createdAt' | 'acknowledged'>
  ): Promise<void> {
    const { error } = await supabase
      .from('reconciliation_coverage_alerts')
      .insert({
        company_id: companyId,
        type: alert.type,
        severity: alert.severity,
        message: alert.message,
        coverage_percentage: alert.coveragePercentage,
        threshold: alert.threshold,
        period: alert.period,
        acknowledged: false,
      });

    if (error) {
      console.error('Failed to save coverage alert:', error);
    }
  }

  /**
   * Get active alerts
   */
  private async getActiveAlerts(companyId: string): Promise<CoverageAlert[]> {
    const { data, error } = await supabase
      .from('reconciliation_coverage_alerts')
      .select('*')
      .eq('company_id', companyId)
      .eq('acknowledged', false)
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) {
      console.error('Failed to fetch alerts:', error);
      return [];
    }

    return (data || []).map(alert => ({
      id: alert.id,
      type: alert.type,
      severity: alert.severity,
      message: alert.message,
      coveragePercentage: alert.coverage_percentage,
      threshold: alert.threshold,
      period: alert.period,
      createdAt: alert.created_at,
      acknowledged: alert.acknowledged,
    }));
  }

  /**
   * Send alert notifications
   */
  private async sendAlertNotifications(
    companyId: string,
    alerts: Omit<CoverageAlert, 'id' | 'createdAt' | 'acknowledged'>[]
  ): Promise<void> {
    // TODO: Implement actual notification sending
    // This would integrate with email service, SMS, Slack, etc.
    console.log(`Sending ${alerts.length} coverage alerts for company ${companyId}`);
    
    for (const alert of alerts) {
      console.log(`Alert: ${alert.severity} - ${alert.message}`);
    }
  }

  /**
   * Generate recommendations based on coverage analysis
   */
  private generateRecommendations(
    summary: CoverageMetrics,
    trend: CoverageTrend,
    vendorBreakdown: VendorCoverage[]
  ): string[] {
    const recommendations: string[] = [];

    // Coverage-based recommendations
    if (summary.coveragePercentage < this.config.criticalThreshold) {
      recommendations.push('URGENT: Reconciliation coverage is below 80%. Prioritize reconciling unmatched transactions immediately.');
      recommendations.push('Review unreconciled transactions and identify common patterns or issues.');
    } else if (summary.coveragePercentage < this.config.warningThreshold) {
      recommendations.push('Reconciliation coverage is below target. Schedule time to review pending transactions.');
    }

    // Trend-based recommendations
    if (trend.direction === 'declining') {
      recommendations.push(`Coverage has declined by ${(trend.changePercentage * 100).toFixed(1)}% over the last ${this.config.trendPeriods} periods. Investigate root causes.`);
      recommendations.push('Consider reviewing reconciliation processes and training for staff.');
    }

    // Bank vs GST coverage
    if (summary.bankCoverage.percentage < summary.gstCoverage.percentage - 0.1) {
      recommendations.push('Bank reconciliation coverage is significantly lower than GST. Focus on bank statement matching.');
    } else if (summary.gstCoverage.percentage < summary.bankCoverage.percentage - 0.1) {
      recommendations.push('GST reconciliation coverage is lower than bank. Ensure GSTR data is being fetched and matched regularly.');
    }

    // Vendor-specific recommendations
    const lowCoverageVendors = vendorBreakdown.filter(v => v.coveragePercentage < 0.7);
    if (lowCoverageVendors.length > 0) {
      recommendations.push(`${lowCoverageVendors.length} vendors have coverage below 70%. Review transactions from: ${lowCoverageVendors.slice(0, 3).map(v => v.vendorName).join(', ')}`);
    }

    // Auto-match rate recommendations
    const autoMatchRate = summary.bankCoverage.total > 0 
      ? summary.bankCoverage.autoMatched / summary.bankCoverage.total 
      : 0;
    if (autoMatchRate < 0.7) {
      recommendations.push('Auto-match rate is low. Consider improving matching rules or data quality.');
    }

    // Review queue recommendations
    if (summary.bankCoverage.inReview > 20) {
      recommendations.push(`${summary.bankCoverage.inReview} transactions are pending review. Allocate time to process the review queue.`);
    }

    return recommendations;
  }

  /**
   * Helper methods
   */

  private getCoverageStatus(percentage: number): CoverageStatus {
    if (percentage >= this.config.excellentThreshold) return 'excellent';
    if (percentage >= this.config.warningThreshold) return 'good';
    if (percentage >= this.config.criticalThreshold) return 'warning';
    return 'critical';
  }

  private calculateTrendDirection(periods: PeriodCoverage[]): TrendDirection {
    if (periods.length < 2) return 'stable';

    const recent = periods.slice(-3);
    const older = periods.slice(0, 3);

    const recentAvg = recent.reduce((sum, p) => sum + p.coveragePercentage, 0) / recent.length;
    const olderAvg = older.reduce((sum, p) => sum + p.coveragePercentage, 0) / older.length;

    const change = recentAvg - olderAvg;

    if (change > this.config.trendThreshold) return 'improving';
    if (change < -this.config.trendThreshold) return 'declining';
    return 'stable';
  }

  private calculateChangePercentage(periods: PeriodCoverage[]): number {
    if (periods.length < 2) return 0;

    const oldest = periods[0].coveragePercentage;
    const newest = periods[periods.length - 1].coveragePercentage;

    return newest - oldest;
  }

  private parsePeriod(period: string): { startDate: string; endDate: string } {
    // Period format: YYYY-MM
    const [year, month] = period.split('-').map(Number);
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 1);

    return {
      startDate: startDate.toISOString().split('T')[0],
      endDate: endDate.toISOString().split('T')[0],
    };
  }

  private formatPeriod(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }

  private getEmptyBreakdown(): CoverageBreakdown {
    return {
      total: 0,
      reconciled: 0,
      unreconciled: 0,
      percentage: 0,
      autoMatched: 0,
      manuallyMatched: 0,
      inReview: 0,
    };
  }

  /**
   * Acknowledge an alert
   */
  async acknowledgeAlert(alertId: string): Promise<void> {
    const { error } = await supabase
      .from('reconciliation_coverage_alerts')
      .update({ acknowledged: true, acknowledged_at: new Date().toISOString() })
      .eq('id', alertId);

    if (error) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to acknowledge alert', { error });
    }
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<CoverageConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): CoverageConfig {
    return { ...this.config };
  }
}

/**
 * Singleton instance for convenience
 */
export const coverageTracker = new ReconciliationCoverageTracker();

/**
 * Helper functions
 */

export async function calculateReconciliationCoverage(
  companyId: string,
  period: string,
  type: ReconciliationType = 'both',
  config?: Partial<CoverageConfig>
): Promise<CoverageMetrics> {
  const tracker = config ? new ReconciliationCoverageTracker(config) : coverageTracker;
  return tracker.calculateCoverage(companyId, period, type);
}

export async function getCoverageTrend(
  companyId: string,
  type: ReconciliationType = 'both',
  config?: Partial<CoverageConfig>
): Promise<CoverageTrend> {
  const tracker = config ? new ReconciliationCoverageTracker(config) : coverageTracker;
  return tracker.getCoverageTrend(companyId, type);
}

export async function generateCoverageReport(
  companyId: string,
  period: string,
  type: ReconciliationType = 'both',
  config?: Partial<CoverageConfig>
): Promise<CoverageReport> {
  const tracker = config ? new ReconciliationCoverageTracker(config) : coverageTracker;
  return tracker.generateCoverageReport(companyId, period, type);
}
