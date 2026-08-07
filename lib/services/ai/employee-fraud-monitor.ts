// @ts-nocheck
/**
 * Employee Fraud Monitoring Service
 * 
 * Comprehensive employee behavior monitoring and fraud detection system
 * that profiles normal behavior and detects suspicious patterns.
 * 
 * Requirement: 12.5 - Employee fraud monitoring
 */

import { createClient } from '@/lib/supabase';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface EmployeeBehaviorProfile {
  employeeId: string;
  employeeName: string;
  role: string;
  department: string;
  normalBehavior: {
    averageTransactionsPerDay: number;
    averageTransactionAmount: number;
    commonWorkingHours: number[];
    typicalDiscountRange: [number, number];
    commonTransactionTypes: string[];
    averageRefundsPerMonth: number;
    averageAdjustmentsPerMonth: number;
  };
  riskFactors: {
    hasAccessToHighValue: boolean;
    hasRefundPermission: boolean;
    hasAdjustmentPermission: boolean;
    hasDiscountPermission: boolean;
  };
  lastUpdated: Date;
  anomalyThreshold: number;
}

export interface EmployeeFraudAlert {
  id: string;
  employeeId: string;
  employeeName: string;
  alertType: 'unusual_activity' | 'excessive_refunds' | 'unauthorized_discounts' | 
             'after_hours_activity' | 'high_value_transactions' | 'suspicious_adjustments';
  severity: 'low' | 'medium' | 'high' | 'critical';
  riskScore: number;
  description: string;
  evidence: string[];
  affectedTransactions: string[];
  detectedAt: Date;
  period: { start: Date; end: Date };
  recommendedAction: string;
  status: 'open' | 'investigating' | 'resolved' | 'false_positive';
}

export interface EmployeeActivitySummary {
  employeeId: string;
  employeeName: string;
  period: { start: Date; end: Date };
  metrics: {
    totalTransactions: number;
    totalAmount: number;
    averageTransactionAmount: number;
    refundCount: number;
    refundAmount: number;
    adjustmentCount: number;
    adjustmentAmount: number;
    discountCount: number;
    discountAmount: number;
    afterHoursTransactions: number;
  };
  deviations: {
    transactionCountDeviation: number;
    amountDeviation: number;
    refundDeviation: number;
    adjustmentDeviation: number;
  };
  riskScore: number;
  alerts: EmployeeFraudAlert[];
}

export interface EmployeeComparison {
  employeeId: string;
  employeeName: string;
  role: string;
  transactionCount: number;
  totalAmount: number;
  refundRate: number;
  adjustmentRate: number;
  riskScore: number;
  ranking: number;
}

// ============================================================================
// Employee Fraud Monitor Service Class
// ============================================================================

export class EmployeeFraudMonitor {
  private supabase = createClient();
  private profiles: Map<string, EmployeeBehaviorProfile> = new Map();

  /**
   * Monitor employee for fraud indicators
   * Requirement: 12.2 - Employee behavior monitoring
   */
  async monitorEmployee(
    employeeId: string,
    startDate: Date,
    endDate: Date
  ): Promise<EmployeeActivitySummary> {
    // Get employee info
    const { data: employee } = await this.supabase
      .from('employees')
      .select('id, name, role, department')
      .eq('id', employeeId)
      .single();

    if (!employee) {
      throw new Error(`Employee ${employeeId} not found`);
    }

    // Get behavior profile
    const profile = await this.getBehaviorProfile(employeeId);

    // Get transactions for period
    const { data: transactions } = await this.supabase
      .from('transactions')
      .select('*')
      .eq('employee_id', employeeId)
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString());

    if (!transactions || transactions.length === 0) {
      return this.createEmptySummary(employee, startDate, endDate);
    }

    // Calculate metrics
    const metrics = this.calculateMetrics(transactions);

    // Calculate deviations from normal behavior
    const deviations = this.calculateDeviations(metrics, profile);

    // Detect fraud indicators
    const alerts = await this.detectFraudIndicators(
      employeeId,
      employee.name,
      transactions,
      profile,
      startDate,
      endDate
    );

    // Calculate overall risk score
    const riskScore = this.calculateEmployeeRiskScore(metrics, deviations, alerts);

    return {
      employeeId,
      employeeName: employee.name,
      period: { start: startDate, end: endDate },
      metrics,
      deviations,
      riskScore,
      alerts
    };
  }

  /**
   * Monitor all employees and identify high-risk individuals
   */
  async monitorAllEmployees(
    startDate: Date,
    endDate: Date,
    minRiskScore: number = 50
  ): Promise<EmployeeActivitySummary[]> {
    const { data: employees } = await this.supabase
      .from('employees')
      .select('id')
      .eq('active', true);

    if (!employees) return [];

    const summaries: EmployeeActivitySummary[] = [];

    for (const employee of employees) {
      const summary = await this.monitorEmployee(employee.id, startDate, endDate);
      if (summary.riskScore >= minRiskScore) {
        summaries.push(summary);
      }
    }

    return summaries.sort((a, b) => b.riskScore - a.riskScore);
  }

  /**
   * Compare employees within same role/department
   */
  async compareEmployees(
    role?: string,
    department?: string,
    startDate?: Date,
    endDate?: Date
  ): Promise<EmployeeComparison[]> {
    let query = this.supabase
      .from('employees')
      .select('id, name, role, department')
      .eq('active', true);

    if (role) query = query.eq('role', role);
    if (department) query = query.eq('department', department);

    const { data: employees } = await query;
    if (!employees) return [];

    const comparisons: EmployeeComparison[] = [];
    const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate || new Date();

    for (const employee of employees) {
      const summary = await this.monitorEmployee(employee.id, start, end);
      
      const refundRate = summary.metrics.totalTransactions > 0
        ? (summary.metrics.refundCount / summary.metrics.totalTransactions) * 100
        : 0;

      const adjustmentRate = summary.metrics.totalTransactions > 0
        ? (summary.metrics.adjustmentCount / summary.metrics.totalTransactions) * 100
        : 0;

      comparisons.push({
        employeeId: employee.id,
        employeeName: employee.name,
        role: employee.role,
        transactionCount: summary.metrics.totalTransactions,
        totalAmount: summary.metrics.totalAmount,
        refundRate,
        adjustmentRate,
        riskScore: summary.riskScore,
        ranking: 0
      });
    }

    // Sort by risk score and assign rankings
    comparisons.sort((a, b) => b.riskScore - a.riskScore);
    comparisons.forEach((comp, index) => {
      comp.ranking = index + 1;
    });

    return comparisons;
  }

  /**
   * Get all open fraud alerts
   */
  async getOpenAlerts(limit: number = 50): Promise<EmployeeFraudAlert[]> {
    const { data } = await this.supabase
      .from('employee_fraud_alerts')
      .select('*')
      .eq('status', 'open')
      .order('risk_score', { ascending: false })
      .limit(limit);

    return data?.map(d => ({
      id: d.id,
      employeeId: d.employee_id,
      employeeName: d.employee_name,
      alertType: d.alert_type,
      severity: d.severity,
      riskScore: d.risk_score,
      description: d.description,
      evidence: d.evidence,
      affectedTransactions: d.affected_transactions,
      detectedAt: new Date(d.detected_at),
      period: {
        start: new Date(d.period_start),
        end: new Date(d.period_end)
      },
      recommendedAction: d.recommended_action,
      status: d.status
    })) || [];
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

  /**
   * Get or build employee behavior profile
   */
  private async getBehaviorProfile(employeeId: string): Promise<EmployeeBehaviorProfile> {
    // Check cache
    if (this.profiles.has(employeeId)) {
      const cached = this.profiles.get(employeeId)!;
      if (new Date().getTime() - cached.lastUpdated.getTime() < 24 * 60 * 60 * 1000) {
        return cached;
      }
    }

    // Build profile from historical data (last 90 days)
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90);

    const { data: employee } = await this.supabase
      .from('employees')
      .select('id, name, role, department, permissions')
      .eq('id', employeeId)
      .single();

    const { data: transactions } = await this.supabase
      .from('transactions')
      .select('*')
      .eq('employee_id', employeeId)
      .gte('created_at', cutoffDate.toISOString());

    if (!transactions || transactions.length === 0) {
      return this.createDefaultProfile(employee);
    }

    // Calculate normal behavior patterns
    const dayCount = 90;
    const averageTransactionsPerDay = transactions.length / dayCount;
    
    const amounts = transactions.map(t => t.amount);
    const averageTransactionAmount = amounts.reduce((sum, a) => sum + a, 0) / amounts.length;

    // Common working hours
    const hours = transactions.map(t => new Date(t.created_at).getHours());
    const hourCounts = new Map<number, number>();
    hours.forEach(h => hourCounts.set(h, (hourCounts.get(h) || 0) + 1));
    const commonWorkingHours = Array.from(hourCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([hour, _]) => hour);

    // Discount range
    const discounts = transactions
      .filter(t => t.discount && t.discount > 0)
      .map(t => (t.discount / (t.amount + t.discount)) * 100);
    const typicalDiscountRange: [number, number] = discounts.length > 0 ? [
      Math.min(...discounts),
      Math.max(...discounts)
    ] : [0, 0];

    // Transaction types
    const typeCounts = new Map<string, number>();
    transactions.forEach(t => {
      typeCounts.set(t.type, (typeCounts.get(t.type) || 0) + 1);
    });
    const commonTransactionTypes = Array.from(typeCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([type, _]) => type);

    // Refunds and adjustments
    const refunds = transactions.filter(t => t.type === 'refund');
    const adjustments = transactions.filter(t => t.type === 'adjustment');
    const averageRefundsPerMonth = (refunds.length / dayCount) * 30;
    const averageAdjustmentsPerMonth = (adjustments.length / dayCount) * 30;

    // Risk factors
    const permissions = employee?.permissions || [];
    const riskFactors = {
      hasAccessToHighValue: permissions.includes('high_value_transactions'),
      hasRefundPermission: permissions.includes('refunds'),
      hasAdjustmentPermission: permissions.includes('adjustments'),
      hasDiscountPermission: permissions.includes('discounts')
    };

    const profile: EmployeeBehaviorProfile = {
      employeeId,
      employeeName: employee?.name || 'Unknown',
      role: employee?.role || 'Unknown',
      department: employee?.department || 'Unknown',
      normalBehavior: {
        averageTransactionsPerDay,
        averageTransactionAmount,
        commonWorkingHours,
        typicalDiscountRange,
        commonTransactionTypes,
        averageRefundsPerMonth,
        averageAdjustmentsPerMonth
      },
      riskFactors,
      lastUpdated: new Date(),
      anomalyThreshold: 65
    };

    this.profiles.set(employeeId, profile);
    return profile;
  }

  /**
   * Create default profile for new employees
   */
  private createDefaultProfile(employee: any): EmployeeBehaviorProfile {
    return {
      employeeId: employee.id,
      employeeName: employee.name,
      role: employee.role,
      department: employee.department,
      normalBehavior: {
        averageTransactionsPerDay: 0,
        averageTransactionAmount: 0,
        commonWorkingHours: [9, 10, 11, 14, 15],
        typicalDiscountRange: [0, 0],
        commonTransactionTypes: [],
        averageRefundsPerMonth: 0,
        averageAdjustmentsPerMonth: 0
      },
      riskFactors: {
        hasAccessToHighValue: false,
        hasRefundPermission: false,
        hasAdjustmentPermission: false,
        hasDiscountPermission: false
      },
      lastUpdated: new Date(),
      anomalyThreshold: 70
    };
  }

  /**
   * Calculate transaction metrics
   */
  private calculateMetrics(transactions: any[]): EmployeeActivitySummary['metrics'] {
    const totalTransactions = transactions.length;
    const totalAmount = transactions.reduce((sum, t) => sum + t.amount, 0);
    const averageTransactionAmount = totalTransactions > 0 ? totalAmount / totalTransactions : 0;

    const refunds = transactions.filter(t => t.type === 'refund');
    const refundCount = refunds.length;
    const refundAmount = refunds.reduce((sum, t) => sum + t.amount, 0);

    const adjustments = transactions.filter(t => t.type === 'adjustment');
    const adjustmentCount = adjustments.length;
    const adjustmentAmount = adjustments.reduce((sum, t) => sum + Math.abs(t.quantity || 0), 0);

    const discounts = transactions.filter(t => t.discount && t.discount > 0);
    const discountCount = discounts.length;
    const discountAmount = discounts.reduce((sum, t) => sum + t.discount, 0);

    const afterHoursTransactions = transactions.filter(t => {
      const hour = new Date(t.created_at).getHours();
      return hour < 6 || hour > 22;
    }).length;

    return {
      totalTransactions,
      totalAmount,
      averageTransactionAmount,
      refundCount,
      refundAmount,
      adjustmentCount,
      adjustmentAmount,
      discountCount,
      discountAmount,
      afterHoursTransactions
    };
  }

  /**
   * Calculate deviations from normal behavior
   */
  private calculateDeviations(
    metrics: EmployeeActivitySummary['metrics'],
    profile: EmployeeBehaviorProfile
  ): EmployeeActivitySummary['deviations'] {
    const dayCount = 30; // Assuming 30-day period

    const actualTransactionsPerDay = metrics.totalTransactions / dayCount;
    const transactionCountDeviation = profile.normalBehavior.averageTransactionsPerDay > 0
      ? ((actualTransactionsPerDay - profile.normalBehavior.averageTransactionsPerDay) / 
         profile.normalBehavior.averageTransactionsPerDay) * 100
      : 0;

    const amountDeviation = profile.normalBehavior.averageTransactionAmount > 0
      ? ((metrics.averageTransactionAmount - profile.normalBehavior.averageTransactionAmount) / 
         profile.normalBehavior.averageTransactionAmount) * 100
      : 0;

    const actualRefundsPerMonth = metrics.refundCount;
    const refundDeviation = profile.normalBehavior.averageRefundsPerMonth > 0
      ? ((actualRefundsPerMonth - profile.normalBehavior.averageRefundsPerMonth) / 
         profile.normalBehavior.averageRefundsPerMonth) * 100
      : 0;

    const actualAdjustmentsPerMonth = metrics.adjustmentCount;
    const adjustmentDeviation = profile.normalBehavior.averageAdjustmentsPerMonth > 0
      ? ((actualAdjustmentsPerMonth - profile.normalBehavior.averageAdjustmentsPerMonth) / 
         profile.normalBehavior.averageAdjustmentsPerMonth) * 100
      : 0;

    return {
      transactionCountDeviation,
      amountDeviation,
      refundDeviation,
      adjustmentDeviation
    };
  }

  /**
   * Detect fraud indicators
   */
  private async detectFraudIndicators(
    employeeId: string,
    employeeName: string,
    transactions: any[],
    profile: EmployeeBehaviorProfile,
    startDate: Date,
    endDate: Date
  ): Promise<EmployeeFraudAlert[]> {
    const alerts: EmployeeFraudAlert[] = [];

    // Check for excessive refunds
    const refunds = transactions.filter(t => t.type === 'refund');
    if (refunds.length > profile.normalBehavior.averageRefundsPerMonth * 2) {
      alerts.push({
        id: crypto.randomUUID(),
        employeeId,
        employeeName,
        alertType: 'excessive_refunds',
        severity: 'high',
        riskScore: 75,
        description: `Employee processed ${refunds.length} refunds, significantly above normal (${profile.normalBehavior.averageRefundsPerMonth.toFixed(1)})`,
        evidence: [
          `Refund count: ${refunds.length}`,
          `Normal average: ${profile.normalBehavior.averageRefundsPerMonth.toFixed(1)} per month`,
          `Deviation: ${((refunds.length / profile.normalBehavior.averageRefundsPerMonth - 1) * 100).toFixed(1)}%`
        ],
        affectedTransactions: refunds.map(r => r.id),
        detectedAt: new Date(),
        period: { start: startDate, end: endDate },
        recommendedAction: 'Review all refund transactions and verify customer confirmations',
        status: 'open'
      });
    }

    // Check for unauthorized discounts
    const highDiscounts = transactions.filter(t => {
      if (!t.discount || t.amount === 0) return false;
      const discountPercentage = (t.discount / (t.amount + t.discount)) * 100;
      return discountPercentage > profile.normalBehavior.typicalDiscountRange[1] + 10;
    });

    if (highDiscounts.length > 3) {
      alerts.push({
        id: crypto.randomUUID(),
        employeeId,
        employeeName,
        alertType: 'unauthorized_discounts',
        severity: 'medium',
        riskScore: 60,
        description: `Employee applied ${highDiscounts.length} unusually high discounts`,
        evidence: [
          `High discount count: ${highDiscounts.length}`,
          `Normal discount range: ${profile.normalBehavior.typicalDiscountRange[0].toFixed(1)}% - ${profile.normalBehavior.typicalDiscountRange[1].toFixed(1)}%`,
          `Total discount amount: ₹${highDiscounts.reduce((sum, t) => sum + t.discount, 0).toFixed(2)}`
        ],
        affectedTransactions: highDiscounts.map(t => t.id),
        detectedAt: new Date(),
        period: { start: startDate, end: endDate },
        recommendedAction: 'Verify discount authorization and business justification',
        status: 'open'
      });
    }

    // Check for after-hours activity
    const afterHours = transactions.filter(t => {
      const hour = new Date(t.created_at).getHours();
      return !profile.normalBehavior.commonWorkingHours.includes(hour);
    });

    if (afterHours.length > 5) {
      alerts.push({
        id: crypto.randomUUID(),
        employeeId,
        employeeName,
        alertType: 'after_hours_activity',
        severity: 'medium',
        riskScore: 55,
        description: `Employee has ${afterHours.length} transactions outside normal working hours`,
        evidence: [
          `After-hours transactions: ${afterHours.length}`,
          `Normal working hours: ${profile.normalBehavior.commonWorkingHours.join(', ')}`,
          `Total amount: ₹${afterHours.reduce((sum, t) => sum + t.amount, 0).toFixed(2)}`
        ],
        affectedTransactions: afterHours.map(t => t.id),
        detectedAt: new Date(),
        period: { start: startDate, end: endDate },
        recommendedAction: 'Verify authorization for after-hours access and transactions',
        status: 'open'
      });
    }

    // Check for high-value transactions
    const highValue = transactions.filter(t => 
      t.amount > profile.normalBehavior.averageTransactionAmount * 5
    );

    if (highValue.length > 0 && profile.riskFactors.hasAccessToHighValue) {
      alerts.push({
        id: crypto.randomUUID(),
        employeeId,
        employeeName,
        alertType: 'high_value_transactions',
        severity: 'high',
        riskScore: 70,
        description: `Employee processed ${highValue.length} high-value transactions`,
        evidence: [
          `High-value transaction count: ${highValue.length}`,
          `Average transaction amount: ₹${profile.normalBehavior.averageTransactionAmount.toFixed(2)}`,
          `Highest transaction: ₹${Math.max(...highValue.map(t => t.amount)).toFixed(2)}`
        ],
        affectedTransactions: highValue.map(t => t.id),
        detectedAt: new Date(),
        period: { start: startDate, end: endDate },
        recommendedAction: 'Review high-value transactions for proper authorization',
        status: 'open'
      });
    }

    // Check for suspicious adjustments
    const adjustments = transactions.filter(t => t.type === 'adjustment');
    if (adjustments.length > profile.normalBehavior.averageAdjustmentsPerMonth * 2) {
      alerts.push({
        id: crypto.randomUUID(),
        employeeId,
        employeeName,
        alertType: 'suspicious_adjustments',
        severity: 'high',
        riskScore: 80,
        description: `Employee made ${adjustments.length} inventory adjustments, significantly above normal`,
        evidence: [
          `Adjustment count: ${adjustments.length}`,
          `Normal average: ${profile.normalBehavior.averageAdjustmentsPerMonth.toFixed(1)} per month`,
          `Deviation: ${((adjustments.length / profile.normalBehavior.averageAdjustmentsPerMonth - 1) * 100).toFixed(1)}%`
        ],
        affectedTransactions: adjustments.map(t => t.id),
        detectedAt: new Date(),
        period: { start: startDate, end: endDate },
        recommendedAction: 'Conduct immediate investigation of inventory adjustments and verify physical counts',
        status: 'open'
      });
    }

    // Check for unusual activity patterns
    const transactionCount = transactions.length;
    const expectedCount = profile.normalBehavior.averageTransactionsPerDay * 30;
    if (transactionCount > expectedCount * 2) {
      alerts.push({
        id: crypto.randomUUID(),
        employeeId,
        employeeName,
        alertType: 'unusual_activity',
        severity: 'medium',
        riskScore: 65,
        description: `Employee activity significantly above normal levels`,
        evidence: [
          `Transaction count: ${transactionCount}`,
          `Expected count: ${expectedCount.toFixed(0)}`,
          `Deviation: ${((transactionCount / expectedCount - 1) * 100).toFixed(1)}%`
        ],
        affectedTransactions: transactions.map(t => t.id),
        detectedAt: new Date(),
        period: { start: startDate, end: endDate },
        recommendedAction: 'Review employee workload and verify transaction legitimacy',
        status: 'open'
      });
    }

    return alerts;
  }

  /**
   * Calculate overall employee risk score
   */
  private calculateEmployeeRiskScore(
    metrics: EmployeeActivitySummary['metrics'],
    deviations: EmployeeActivitySummary['deviations'],
    alerts: EmployeeFraudAlert[]
  ): number {
    let score = 0;

    // Alert-based scoring (max 50 points)
    if (alerts.length > 0) {
      const maxAlertScore = Math.max(...alerts.map(a => a.riskScore));
      score += Math.min(maxAlertScore * 0.5, 50);
    }

    // Deviation-based scoring (max 30 points)
    const avgDeviation = (
      Math.abs(deviations.transactionCountDeviation) +
      Math.abs(deviations.amountDeviation) +
      Math.abs(deviations.refundDeviation) +
      Math.abs(deviations.adjustmentDeviation)
    ) / 4;

    if (avgDeviation > 100) score += 30;
    else if (avgDeviation > 50) score += 20;
    else if (avgDeviation > 25) score += 10;

    // Metrics-based scoring (max 20 points)
    if (metrics.afterHoursTransactions > 10) score += 10;
    else if (metrics.afterHoursTransactions > 5) score += 5;

    if (metrics.refundCount > 10) score += 10;
    else if (metrics.refundCount > 5) score += 5;

    return Math.min(score, 100);
  }

  /**
   * Create empty summary for employees with no activity
   */
  private createEmptySummary(
    employee: any,
    startDate: Date,
    endDate: Date
  ): EmployeeActivitySummary {
    return {
      employeeId: employee.id,
      employeeName: employee.name,
      period: { start: startDate, end: endDate },
      metrics: {
        totalTransactions: 0,
        totalAmount: 0,
        averageTransactionAmount: 0,
        refundCount: 0,
        refundAmount: 0,
        adjustmentCount: 0,
        adjustmentAmount: 0,
        discountCount: 0,
        discountAmount: 0,
        afterHoursTransactions: 0
      },
      deviations: {
        transactionCountDeviation: 0,
        amountDeviation: 0,
        refundDeviation: 0,
        adjustmentDeviation: 0
      },
      riskScore: 0,
      alerts: []
    };
  }

  /**
   * Save fraud alert to database
   */
  async saveAlert(alert: EmployeeFraudAlert): Promise<void> {
    await this.supabase.from('employee_fraud_alerts').insert({
      employee_id: alert.employeeId,
      employee_name: alert.employeeName,
      alert_type: alert.alertType,
      severity: alert.severity,
      risk_score: alert.riskScore,
      description: alert.description,
      evidence: alert.evidence,
      affected_transactions: alert.affectedTransactions,
      detected_at: alert.detectedAt,
      period_start: alert.period.start,
      period_end: alert.period.end,
      recommended_action: alert.recommendedAction,
      status: alert.status
    });
  }
}

// Export singleton instance
export const employeeFraudMonitor = new EmployeeFraudMonitor();
