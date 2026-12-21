/**
 * Financial Reports Service
 * 
 * Generates comprehensive financial reports including:
 * - Profit & Loss Statement (Income Statement)
 * - Balance Sheet
 * - Cash Flow Statement
 * - Comparative period analysis
 * - Report export functionality (PDF, Excel)
 * - Report scheduling
 * 
 * Requirements: 8.6, 11.4, 11.6, 11.7
 */

import { createClient as createSessionClient } from '@/lib/supabase';
import { ApiError, ErrorCode, NotImplementedError } from '@/lib/utils/errors';
import { buildCsv } from '@/lib/utils/csv';

const supabase = createSessionClient();

export interface ProfitLossReport {
  company_id: string;
  period_start: string;
  period_end: string;
  revenue: ProfitLossSection;
  cost_of_goods_sold: ProfitLossSection;
  gross_profit: number;
  operating_expenses: ProfitLossSection;
  operating_income: number;
  other_income: ProfitLossSection;
  other_expenses: ProfitLossSection;
  net_income: number;
  generated_at: string;
}

export interface ProfitLossSection {
  total: number;
  accounts: Array<{
    account_id: string;
    account_code: string;
    account_name: string;
    amount: number;
  }>;
}

export interface BalanceSheetReport {
  company_id: string;
  as_of_date: string;
  assets: BalanceSheetSection;
  liabilities: BalanceSheetSection;
  equity: BalanceSheetSection;
  total_assets: number;
  total_liabilities: number;
  total_equity: number;
  generated_at: string;
}

export interface BalanceSheetSection {
  total: number;
  accounts: Array<{
    account_id: string;
    account_code: string;
    account_name: string;
    amount: number;
  }>;
}

export interface CashFlowReport {
  company_id: string;
  period_start: string;
  period_end: string;
  operating_activities: CashFlowSection;
  investing_activities: CashFlowSection;
  financing_activities: CashFlowSection;
  net_cash_flow: number;
  opening_cash: number;
  closing_cash: number;
  generated_at: string;
}

export interface CashFlowSection {
  total: number;
  items: Array<{
    description: string;
    amount: number;
  }>;
}

export interface ComparativeReport {
  current_period: ProfitLossReport | BalanceSheetReport;
  previous_period: ProfitLossReport | BalanceSheetReport;
  variance: {
    amount: number;
    percentage: number;
  };
}

export interface ReportSchedule {
  id: string;
  company_id: string;
  report_type: 'profit_loss' | 'balance_sheet' | 'cash_flow';
  schedule_name: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  day_of_week?: number;
  day_of_month?: number;
  time: string;
  recipients: string[];
  format: 'pdf' | 'excel' | 'csv';
  is_active: boolean;
  last_run?: string;
  next_run?: string;
  created_by: string;
  created_at: string;
}

export interface ReportExportOptions {
  format: 'pdf' | 'excel' | 'csv';
  include_logo?: boolean;
  include_comparison?: boolean;
  include_notes?: boolean;
}

export class FinancialReportsService {
  /**
   * Generate Profit & Loss Statement
   * Requirement 8.6: Provide profit & loss statement
   */
  async generateProfitLoss(
    companyId: string,
    periodStart: string,
    periodEnd: string
  ): Promise<ProfitLossReport> {
    try {
      // Get all revenue accounts
      const revenue = await this.getAccountBalancesByType(
        companyId,
        'revenue',
        periodStart,
        periodEnd
      );

      // Get all expense accounts
      const expenses = await this.getAccountBalancesByType(
        companyId,
        'expense',
        periodStart,
        periodEnd
      );

      // Separate COGS and operating expenses
      const costOfGoodsSold = this.filterAccountsBySubtype(expenses, 'cogs');
      const operatingExpenses = this.filterAccountsBySubtype(expenses, 'operating');
      const otherExpenses = this.filterAccountsBySubtype(expenses, 'other');

      // Get other income
      const otherIncome = await this.getAccountBalancesByType(
        companyId,
        'other_income',
        periodStart,
        periodEnd
      );

      // Calculate totals
      const revenueTotal = this.calculateSectionTotal(revenue);
      const cogsTotal = this.calculateSectionTotal(costOfGoodsSold);
      const grossProfit = revenueTotal - cogsTotal;
      const operatingExpensesTotal = this.calculateSectionTotal(operatingExpenses);
      const operatingIncome = grossProfit - operatingExpensesTotal;
      const otherIncomeTotal = this.calculateSectionTotal(otherIncome);
      const otherExpensesTotal = this.calculateSectionTotal(otherExpenses);
      const netIncome = operatingIncome + otherIncomeTotal - otherExpensesTotal;

      return {
        company_id: companyId,
        period_start: periodStart,
        period_end: periodEnd,
        revenue: { total: revenueTotal, accounts: revenue },
        cost_of_goods_sold: { total: cogsTotal, accounts: costOfGoodsSold },
        gross_profit: grossProfit,
        operating_expenses: { total: operatingExpensesTotal, accounts: operatingExpenses },
        operating_income: operatingIncome,
        other_income: { total: otherIncomeTotal, accounts: otherIncome },
        other_expenses: { total: otherExpensesTotal, accounts: otherExpenses },
        net_income: netIncome,
        generated_at: new Date().toISOString(),
      };
    } catch (error) {
      console.error('Error generating profit & loss:', error);
      throw error;
    }
  }

  /**
   * Generate Balance Sheet
   * Requirement 8.6: Provide balance sheet
   */
  async generateBalanceSheet(
    companyId: string,
    asOfDate: string
  ): Promise<BalanceSheetReport> {
    try {
      // Get all assets
      const assets = await this.getAccountBalancesByType(
        companyId,
        'asset',
        null,
        asOfDate
      );

      // Get all liabilities
      const liabilities = await this.getAccountBalancesByType(
        companyId,
        'liability',
        null,
        asOfDate
      );

      // Get all equity
      const equity = await this.getAccountBalancesByType(
        companyId,
        'equity',
        null,
        asOfDate
      );

      // Calculate totals
      const totalAssets = this.calculateSectionTotal(assets);
      const totalLiabilities = this.calculateSectionTotal(liabilities);
      const totalEquity = this.calculateSectionTotal(equity);

      return {
        company_id: companyId,
        as_of_date: asOfDate,
        assets: { total: totalAssets, accounts: assets },
        liabilities: { total: totalLiabilities, accounts: liabilities },
        equity: { total: totalEquity, accounts: equity },
        total_assets: totalAssets,
        total_liabilities: totalLiabilities,
        total_equity: totalEquity,
        generated_at: new Date().toISOString(),
      };
    } catch (error) {
      console.error('Error generating balance sheet:', error);
      throw error;
    }
  }

  /**
   * Generate Cash Flow Statement
   * Requirement 8.6: Provide cash flow statement
   */
  async generateCashFlow(
    companyId: string,
    periodStart: string,
    periodEnd: string
  ): Promise<CashFlowReport> {
    try {
      // Get cash accounts
      const { data: cashAccounts } = await supabase
        .from('chart_of_accounts')
        .select('id')
        .eq('company_id', companyId)
        .eq('account_type', 'asset')
        .ilike('account_name', '%cash%');

      if (!cashAccounts || cashAccounts.length === 0) {
        throw new Error('No cash accounts found');
      }

      const cashAccountIds = cashAccounts.map(acc => acc.id);

      // Get opening balance
      const openingCash = await this.getCashBalance(cashAccountIds, periodStart);

      // Get all cash transactions for the period
      const { data: transactions } = await supabase
        .from('journal_entry_lines')
        .select(`
          *,
          journal_entry:journal_entries(entry_date, reference_type, description)
        `)
        .in('account_id', cashAccountIds)
        .gte('journal_entry.entry_date', periodStart)
        .lte('journal_entry.entry_date', periodEnd)
        .eq('journal_entry.status', 'posted');

      // Categorize transactions
      const operating = this.categorizeCashFlowActivities(transactions || [], 'operating');
      const investing = this.categorizeCashFlowActivities(transactions || [], 'investing');
      const financing = this.categorizeCashFlowActivities(transactions || [], 'financing');

      const operatingTotal = this.calculateCashFlowTotal(operating);
      const investingTotal = this.calculateCashFlowTotal(investing);
      const financingTotal = this.calculateCashFlowTotal(financing);

      const netCashFlow = operatingTotal + investingTotal + financingTotal;
      const closingCash = openingCash + netCashFlow;

      return {
        company_id: companyId,
        period_start: periodStart,
        period_end: periodEnd,
        operating_activities: { total: operatingTotal, items: operating },
        investing_activities: { total: investingTotal, items: investing },
        financing_activities: { total: financingTotal, items: financing },
        net_cash_flow: netCashFlow,
        opening_cash: openingCash,
        closing_cash: closingCash,
        generated_at: new Date().toISOString(),
      };
    } catch (error) {
      console.error('Error generating cash flow:', error);
      throw error;
    }
  }

  /**
   * Generate comparative report
   * Requirement 11.4: Comparative period analysis
   */
  async generateComparativeReport(
    companyId: string,
    currentStart: string,
    currentEnd: string,
    previousStart: string,
    previousEnd: string,
    reportType: 'profit_loss' | 'balance_sheet'
  ): Promise<ComparativeReport> {
    try {
      let currentPeriod: ProfitLossReport | BalanceSheetReport;
      let previousPeriod: ProfitLossReport | BalanceSheetReport;

      if (reportType === 'profit_loss') {
        currentPeriod = await this.generateProfitLoss(companyId, currentStart, currentEnd);
        previousPeriod = await this.generateProfitLoss(companyId, previousStart, previousEnd);
      } else {
        currentPeriod = await this.generateBalanceSheet(companyId, currentEnd);
        previousPeriod = await this.generateBalanceSheet(companyId, previousEnd);
      }

      // Calculate variance
      const currentValue = reportType === 'profit_loss' 
        ? (currentPeriod as ProfitLossReport).net_income
        : (currentPeriod as BalanceSheetReport).total_assets;
      
      const previousValue = reportType === 'profit_loss'
        ? (previousPeriod as ProfitLossReport).net_income
        : (previousPeriod as BalanceSheetReport).total_assets;

      const amountVariance = currentValue - previousValue;
      const percentageVariance = previousValue !== 0 
        ? (amountVariance / previousValue) * 100 
        : 0;

      return {
        current_period: currentPeriod,
        previous_period: previousPeriod,
        variance: {
          amount: amountVariance,
          percentage: percentageVariance,
        },
      };
    } catch (error) {
      console.error('Error generating comparative report:', error);
      throw error;
    }
  }

  /**
   * Export report to specified format
   * Requirement 11.6: Report export functionality (PDF, Excel)
   */
  async exportReport(
    report: ProfitLossReport | BalanceSheetReport | CashFlowReport,
    options: ReportExportOptions
  ): Promise<Blob> {
    try {
      switch (options.format) {
        case 'pdf':
          return await this.exportToPDF(report, options);
        case 'excel':
          return await this.exportToExcel(report, options);
        case 'csv':
          return await this.exportToCSV(report);
        default:
          throw new Error(`Unsupported export format: ${options.format}`);
      }
    } catch (error) {
      console.error('Error exporting report:', error);
      throw error;
    }
  }

  /**
   * Schedule a report
   * Requirement 11.7: Report scheduling
   */
  async scheduleReport(schedule: Omit<ReportSchedule, 'id' | 'created_at'>): Promise<ReportSchedule> {
    try {
      // Calculate next run time
      const nextRun = this.calculateNextRun(schedule.frequency, schedule.day_of_week, schedule.day_of_month, schedule.time);

      const { data, error } = await supabase
        .from('report_schedules')
        .insert({
          ...schedule,
          next_run: nextRun,
        })
        .select()
        .single();

      if (error) throw error;

      return data as ReportSchedule;
    } catch (error) {
      console.error('Error scheduling report:', error);
      throw error;
    }
  }

  /**
   * Get scheduled reports
   */
  async getScheduledReports(companyId: string): Promise<ReportSchedule[]> {
    try {
      const { data, error } = await supabase
        .from('report_schedules')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return data as ReportSchedule[];
    } catch (error) {
      console.error('Error fetching scheduled reports:', error);
      throw error;
    }
  }

  /**
   * Update report schedule
   */
  async updateSchedule(scheduleId: string, updates: Partial<ReportSchedule>): Promise<ReportSchedule> {
    try {
      // Recalculate next run if frequency or time changed
      if (updates.frequency || updates.time || updates.day_of_week || updates.day_of_month) {
        const { data: existing } = await supabase
          .from('report_schedules')
          .select('*')
          .eq('id', scheduleId)
          .single();

        if (existing) {
          updates.next_run = this.calculateNextRun(
            updates.frequency || existing.frequency,
            updates.day_of_week ?? existing.day_of_week,
            updates.day_of_month ?? existing.day_of_month,
            updates.time || existing.time
          );
        }
      }

      const { data, error } = await supabase
        .from('report_schedules')
        .update(updates)
        .eq('id', scheduleId)
        .select()
        .single();

      if (error) throw error;

      return data as ReportSchedule;
    } catch (error) {
      console.error('Error updating schedule:', error);
      throw error;
    }
  }

  /**
   * Delete report schedule
   */
  async deleteSchedule(scheduleId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('report_schedules')
        .delete()
        .eq('id', scheduleId);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting schedule:', error);
      throw error;
    }
  }

  // Private helper methods

  private async getAccountBalancesByType(
    companyId: string,
    accountType: string,
    periodStart: string | null,
    periodEnd: string
  ): Promise<Array<{ account_id: string; account_code: string; account_name: string; amount: number }>> {
    try {
      const { data: accounts } = await supabase
        .from('chart_of_accounts')
        .select('id, account_code, account_name, account_subtype')
        .eq('company_id', companyId)
        .eq('account_type', accountType)
        .eq('is_active', true);

      if (!accounts) return [];

      const balances = await Promise.all(
        accounts.map(async (account) => {
          const balance = await this.getAccountBalance(
            account.id,
            periodStart,
            periodEnd
          );

          return {
            account_id: account.id,
            account_code: account.account_code,
            account_name: account.account_name,
            account_subtype: account.account_subtype,
            amount: balance,
          };
        })
      );

      return balances.filter(b => Math.abs(b.amount) > 0.01);
    } catch (error) {
      console.error('Error getting account balances:', error);
      return [];
    }
  }

  private async getAccountBalance(
    accountId: string,
    periodStart: string | null,
    periodEnd: string
  ): Promise<number> {
    try {
      let query = supabase
        .from('journal_entry_lines')
        .select(`
          debit_amount,
          credit_amount,
          journal_entry:journal_entries!inner(entry_date, status)
        `)
        .eq('account_id', accountId)
        .eq('journal_entry.status', 'posted')
        .lte('journal_entry.entry_date', periodEnd);

      if (periodStart) {
        query = query.gte('journal_entry.entry_date', periodStart);
      }

      const { data } = await query;

      if (!data) return 0;

      const totalDebit = data.reduce((sum, line) => sum + (line.debit_amount || 0), 0);
      const totalCredit = data.reduce((sum, line) => sum + (line.credit_amount || 0), 0);

      return totalDebit - totalCredit;
    } catch (error) {
      console.error('Error getting account balance:', error);
      return 0;
    }
  }

  private filterAccountsBySubtype(
    accounts: Array<{ account_subtype?: string; [key: string]: any }>,
    subtype: string
  ): Array<any> {
    return accounts.filter(acc => acc.account_subtype === subtype);
  }

  private calculateSectionTotal(accounts: Array<{ amount: number }>): number {
    return accounts.reduce((sum, acc) => sum + acc.amount, 0);
  }

  private async getCashBalance(accountIds: string[], date: string): Promise<number> {
    try {
      const balances = await Promise.all(
        accountIds.map(id => this.getAccountBalance(id, null, date))
      );
      return balances.reduce((sum, balance) => sum + balance, 0);
    } catch (error) {
      console.error('Error getting cash balance:', error);
      return 0;
    }
  }

  private categorizeCashFlowActivities(
    transactions: any[],
    category: 'operating' | 'investing' | 'financing'
  ): Array<{ description: string; amount: number }> {
    // Categorize based on reference_type
    const categoryMap: Record<string, string> = {
      operating: 'sales_order,purchase_order,payment,receipt',
      investing: 'asset_purchase,asset_sale',
      financing: 'loan,equity',
    };

    const relevantTypes = categoryMap[category]?.split(',') || [];

    return transactions
      .filter(t => relevantTypes.includes(t.journal_entry?.reference_type))
      .map(t => ({
        description: t.journal_entry?.description || 'Unknown',
        amount: (t.debit_amount || 0) - (t.credit_amount || 0),
      }));
  }

  private calculateCashFlowTotal(items: Array<{ amount: number }>): number {
    return items.reduce((sum, item) => sum + item.amount, 0);
  }

  private calculateNextRun(
    frequency: string,
    dayOfWeek?: number,
    dayOfMonth?: number,
    time?: string
  ): string {
    const now = new Date();
    const [hours, minutes] = (time || '09:00').split(':').map(Number);

    let nextRun = new Date(now);
    nextRun.setHours(hours, minutes, 0, 0);

    switch (frequency) {
      case 'daily':
        if (nextRun <= now) {
          nextRun.setDate(nextRun.getDate() + 1);
        }
        break;
      case 'weekly':
        const targetDay = dayOfWeek || 1;
        const currentDay = nextRun.getDay();
        const daysUntilTarget = (targetDay - currentDay + 7) % 7;
        nextRun.setDate(nextRun.getDate() + (daysUntilTarget || 7));
        break;
      case 'monthly':
        const targetDate = dayOfMonth || 1;
        nextRun.setDate(targetDate);
        if (nextRun <= now) {
          nextRun.setMonth(nextRun.getMonth() + 1);
        }
        break;
      case 'quarterly':
        nextRun.setMonth(Math.floor(now.getMonth() / 3) * 3 + 3);
        nextRun.setDate(1);
        break;
      case 'yearly':
        nextRun.setFullYear(now.getFullYear() + 1);
        nextRun.setMonth(0);
        nextRun.setDate(1);
        break;
    }

    return nextRun.toISOString();
  }

  private async exportToPDF(
    _report: any,
    _options: ReportExportOptions
  ): Promise<Blob> {
    // Previously returned the report JSON labelled as application/pdf.
    throw new NotImplementedError('PDF export of financial statements is not implemented; export as CSV');
  }
  private async exportToExcel(
    _report: any,
    _options: ReportExportOptions
  ): Promise<Blob> {
    // Previously returned the report JSON labelled as an .xlsx file.
    throw new NotImplementedError('Excel export of financial statements is not implemented; export as CSV');
  }
  private async exportToCSV(report: any): Promise<Blob> {
    const rows: unknown[][] = [];
    const meta: Array<[string, unknown]> = [
      ['Period start', report.period_start],
      ['Period end', report.period_end],
      ['As of', report.as_of_date],
      ['Generated at', report.generated_at],
    ];
    meta.forEach(([label, value]) => {
      if (value !== undefined && value !== null) rows.push([label, value]);
    });
    rows.push([]);
    rows.push(['Section', 'Account code', 'Account / description', 'Amount']);
    const label = (key: string) =>
      key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    for (const [key, value] of Object.entries(report ?? {})) {
      if (value && typeof value === 'object' && 'total' in (value as any)) {
        const section = value as any;
        const lines: any[] = section.accounts ?? section.items ?? [];
        for (const line of lines) {
          rows.push([
            label(key),
            line.account_code ?? '',
            line.account_name ?? line.description ?? '',
            line.amount,
          ]);
        }
        rows.push([label(key), '', 'Total', section.total]);
      } else if (typeof value === 'number') {
        rows.push([label(key), '', '', value]);
      }
    }
    return new Blob([buildCsv(rows)], { type: 'text/csv;charset=utf-8' });
  }
}
// Export singleton instance
export const financialReportsService = new FinancialReportsService();
