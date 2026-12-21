/**
 * Period Closing Service
 * 
 * Handles fiscal period management, period locking, year-end closing, and balance carry-forward.
 * 
 * Features:
 * - Fiscal period management (monthly/quarterly/yearly)
 * - Period locking to prevent modifications
 * - Year-end closing process
 * - Balance carry-forward to next period
 * - Period status tracking
 * - Closing validations
 */

import { createClient } from '@/lib/supabase';
import { todayIST, formatYMD } from '@/lib/utils/date-ist';
import { escapeOrValue } from '@/lib/utils/postgrest';

export interface FiscalPeriod {
  id: string;
  company_id: string;
  period_name: string;
  period_type: 'monthly' | 'quarterly' | 'yearly';
  start_date: string;
  end_date: string;
  status: 'open' | 'closed' | 'locked';
  closed_by?: string;
  closed_at?: string;
  year: number;
  quarter?: number;
  month?: number;
  created_at: string;
  updated_at: string;
}

export interface CreatePeriodInput {
  company_id: string;
  period_name: string;
  period_type: 'monthly' | 'quarterly' | 'yearly';
  start_date: string;
  end_date: string;
  year: number;
  quarter?: number;
  month?: number;
}

export interface ClosingValidation {
  is_valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface BalanceCarryForward {
  account_id: string;
  account_code: string;
  account_name: string;
  closing_balance: number;
  opening_balance: number;
}

export interface PeriodSummary {
  total_revenue: number;
  total_expenses: number;
  net_income: number;
  total_assets: number;
  total_liabilities: number;
  total_equity: number;
}

export class PeriodClosingService {
  private supabase;

  constructor() {
    this.supabase = createClient();
  }

  /**
   * Get all fiscal periods for a company
   */
  async getFiscalPeriods(
    companyId: string,
    filters?: {
      year?: number;
      status?: 'open' | 'closed' | 'locked';
      period_type?: 'monthly' | 'quarterly' | 'yearly';
    }
  ): Promise<{ data: FiscalPeriod[] | null; error: any }> {
    try {
      let query = this.supabase
        .from('fiscal_periods')
        .select('*')
        .eq('company_id', companyId)
        .order('start_date', { ascending: false });

      if (filters?.year) {
        query = query.eq('year', filters.year);
      }

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.period_type) {
        query = query.eq('period_type', filters.period_type);
      }

      const { data, error } = await query;

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching fiscal periods:', error);
      return { data: null, error };
    }
  }

  /**
   * Get a single fiscal period by ID
   */
  async getFiscalPeriodById(
    periodId: string
  ): Promise<{ data: FiscalPeriod | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('fiscal_periods')
        .select('*')
        .eq('id', periodId)
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching fiscal period:', error);
      return { data: null, error };
    }
  }

  /**
   * Get current open period for a company
   */
  async getCurrentOpenPeriod(
    companyId: string,
    date?: string
  ): Promise<{ data: FiscalPeriod | null; error: any }> {
    try {
      const targetDate = date || todayIST();

      const { data, error } = await this.supabase
        .from('fiscal_periods')
        .select('*')
        .eq('company_id', companyId)
        .eq('status', 'open')
        .lte('start_date', targetDate)
        .gte('end_date', targetDate)
        .single();

      if (error && error.code !== 'PGRST116') throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching current open period:', error);
      return { data: null, error };
    }
  }

  /**
   * Create a new fiscal period
   */
  async createFiscalPeriod(
    input: CreatePeriodInput
  ): Promise<{ data: FiscalPeriod | null; error: any }> {
    try {
      // Validate dates (also keeps the PostgREST .or() filter below safe)
      const ymd = /^\d{4}-\d{2}-\d{2}$/;
      if (!ymd.test(String(input.start_date)) || !ymd.test(String(input.end_date))) {
        return {
          data: null,
          error: { message: 'start_date and end_date must be YYYY-MM-DD' },
        };
      }
      const startDate = new Date(input.start_date);
      const endDate = new Date(input.end_date);

      if (endDate <= startDate) {
        return {
          data: null,
          error: { message: 'End date must be after start date' },
        };
      }

      // Check for overlapping periods
      const { data: overlapping } = await this.supabase
        .from('fiscal_periods')
        .select('id')
        .eq('company_id', input.company_id)
        .or(
          `and(start_date.lte.${escapeOrValue(input.end_date)},end_date.gte.${escapeOrValue(input.start_date)})`
        );

      if (overlapping && overlapping.length > 0) {
        return {
          data: null,
          error: { message: 'Period overlaps with existing period' },
        };
      }

      const { data, error } = await this.supabase
        .from('fiscal_periods')
        .insert({
          ...input,
          status: 'open',
        })
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error creating fiscal period:', error);
      return { data: null, error };
    }
  }

  /**
   * Generate fiscal periods for a year
   */
  async generateFiscalYear(
    companyId: string,
    year: number,
    fiscalYearStart: string = '04-01' // MM-DD format; Indian FY starts 1 April
  ): Promise<{ data: FiscalPeriod[] | null; error: any }> {
    try {
      const periods: CreatePeriodInput[] = [];
      const [startMonth, startDay] = fiscalYearStart.split('-').map(Number);
      if (!startMonth || startMonth < 1 || startMonth > 12 || !startDay || startDay < 1 || startDay > 28) {
        throw new Error('fiscalYearStart must be MM-DD with a day between 01 and 28');
      }

      // Pure calendar arithmetic (formatYMD) - no Date -> toISOString()
      // conversion, which shifts the day back in IST.
      const fyLabel = startMonth === 1 && startDay === 1
        ? `FY ${year}`
        : `FY ${year}-${String((year + 1) % 100).padStart(2, '0')}`;

      // Generate yearly period
      periods.push({
        company_id: companyId,
        period_name: fyLabel,
        period_type: 'yearly',
        start_date: formatYMD(year, startMonth, startDay),
        end_date: formatYMD(year + 1, startMonth, startDay - 1),
        year,
      });

      // Generate quarterly periods
      for (let q = 0; q < 4; q++) {
        periods.push({
          company_id: companyId,
          period_name: `Q${q + 1} ${fyLabel}`,
          period_type: 'quarterly',
          start_date: formatYMD(year, startMonth + q * 3, startDay),
          end_date: formatYMD(year, startMonth + (q + 1) * 3, startDay - 1),
          year,
          quarter: q + 1,
        });
      }

      // Generate monthly periods
      const monthNames = [
        'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
        'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
      ];
      for (let m = 0; m < 12; m++) {
        const start = formatYMD(year, startMonth + m, startDay);
        const [sy, sm] = start.split('-').map(Number);
        periods.push({
          company_id: companyId,
          period_name: `${monthNames[sm - 1]} ${sy}`,
          period_type: 'monthly',
          start_date: start,
          end_date: formatYMD(year, startMonth + m + 1, startDay - 1),
          year,
          month: m + 1,
        });
      }

      // Insert all periods
      const { data, error } = await this.supabase
        .from('fiscal_periods')
        .insert(periods)
        .select();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error generating fiscal year:', error);
      return { data: null, error };
    }
  }

  /**
   * Validate period before closing
   */
  async validatePeriodClosing(
    periodId: string
  ): Promise<{ data: ClosingValidation | null; error: any }> {
    try {
      const validation: ClosingValidation = {
        is_valid: true,
        errors: [],
        warnings: [],
      };

      const { data: period } = await this.getFiscalPeriodById(periodId);

      if (!period) {
        validation.is_valid = false;
        validation.errors.push('Period not found');
        return { data: validation, error: null };
      }

      if (period.status !== 'open') {
        validation.is_valid = false;
        validation.errors.push('Period is already closed or locked');
        return { data: validation, error: null };
      }

      // Check for unposted journal entries
      const { data: unpostedEntries } = await this.supabase
        .from('journal_entries')
        .select('id')
        .eq('company_id', period.company_id)
        .gte('entry_date', period.start_date)
        .lte('entry_date', period.end_date)
        .eq('status', 'draft');

      if (unpostedEntries && unpostedEntries.length > 0) {
        validation.is_valid = false;
        validation.errors.push(
          `${unpostedEntries.length} unposted journal entries found`
        );
      }

      // Check for unbalanced journal entries
      const { data: unbalancedEntries } = await this.supabase.rpc(
        'get_unbalanced_journal_entries',
        {
          p_company_id: period.company_id,
          p_start_date: period.start_date,
          p_end_date: period.end_date,
        }
      );

      if (unbalancedEntries && unbalancedEntries.length > 0) {
        validation.is_valid = false;
        validation.errors.push(
          `${unbalancedEntries.length} unbalanced journal entries found`
        );
      }

      // Check for pending bank reconciliations
      const { data: unreconciledTransactions } = await this.supabase
        .from('bank_transactions')
        .select('id')
        .eq('company_id', period.company_id)
        .gte('transaction_date', period.start_date)
        .lte('transaction_date', period.end_date)
        .eq('reconciliation_status', 'unreconciled');

      if (unreconciledTransactions && unreconciledTransactions.length > 0) {
        validation.warnings.push(
          `${unreconciledTransactions.length} unreconciled bank transactions`
        );
      }

      // Check for pending invoices
      const { data: pendingInvoices } = await this.supabase
        .from('invoices')
        .select('id')
        .eq('company_id', period.company_id)
        .gte('invoice_date', period.start_date)
        .lte('invoice_date', period.end_date)
        .eq('status', 'draft');

      if (pendingInvoices && pendingInvoices.length > 0) {
        validation.warnings.push(
          `${pendingInvoices.length} draft invoices found`
        );
      }

      return { data: validation, error: null };
    } catch (error) {
      console.error('Error validating period closing:', error);
      return { data: null, error };
    }
  }

  /**
   * Get period summary
   */
  async getPeriodSummary(
    periodId: string
  ): Promise<{ data: PeriodSummary | null; error: any }> {
    try {
      const { data: period } = await this.getFiscalPeriodById(periodId);

      if (!period) {
        return { data: null, error: { message: 'Period not found' } };
      }

      const { data, error } = await this.supabase.rpc('get_period_summary', {
        p_company_id: period.company_id,
        p_start_date: period.start_date,
        p_end_date: period.end_date,
      });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching period summary:', error);
      return { data: null, error };
    }
  }

  /**
   * Close a fiscal period
   */
  async closePeriod(
    periodId: string,
    userId: string,
    force: boolean = false
  ): Promise<{ success: boolean; error: any }> {
    try {
      // Validate before closing
      if (!force) {
        const { data: validation } = await this.validatePeriodClosing(periodId);

        if (validation && !validation.is_valid) {
          return {
            success: false,
            error: {
              message: 'Period validation failed',
              details: validation.errors,
            },
          };
        }
      }

      const { data: period } = await this.getFiscalPeriodById(periodId);

      if (!period) {
        return { success: false, error: { message: 'Period not found' } };
      }

      // Update period status
      const { error: updateError } = await this.supabase
        .from('fiscal_periods')
        .update({
          status: 'closed',
          closed_by: userId,
          closed_at: new Date().toISOString(),
        })
        .eq('id', periodId);

      if (updateError) throw updateError;

      // If this is a year-end closing, carry forward balances
      if (period.period_type === 'yearly') {
        const { error: carryForwardError } = await this.carryForwardBalances(
          period.company_id,
          period.end_date,
          userId
        );

        if (carryForwardError) {
          console.error('Error carrying forward balances:', carryForwardError);
          // Don't fail the closing, but log the error
        }
      }

      return { success: true, error: null };
    } catch (error) {
      console.error('Error closing period:', error);
      return { success: false, error };
    }
  }

  /**
   * Reopen a closed period
   */
  async reopenPeriod(
    periodId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { data: period } = await this.getFiscalPeriodById(periodId);

      if (!period) {
        return { success: false, error: { message: 'Period not found' } };
      }

      if (period.status === 'locked') {
        return {
          success: false,
          error: { message: 'Cannot reopen a locked period' },
        };
      }

      // Check if there are any subsequent closed periods
      const { data: subsequentPeriods } = await this.supabase
        .from('fiscal_periods')
        .select('id')
        .eq('company_id', period.company_id)
        .gt('start_date', period.end_date)
        .in('status', ['closed', 'locked']);

      if (subsequentPeriods && subsequentPeriods.length > 0) {
        return {
          success: false,
          error: {
            message: 'Cannot reopen period with subsequent closed periods',
          },
        };
      }

      const { error } = await this.supabase
        .from('fiscal_periods')
        .update({
          status: 'open',
          closed_by: null,
          closed_at: null,
        })
        .eq('id', periodId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error reopening period:', error);
      return { success: false, error };
    }
  }

  /**
   * Lock a period permanently
   */
  async lockPeriod(
    periodId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { data: period } = await this.getFiscalPeriodById(periodId);

      if (!period) {
        return { success: false, error: { message: 'Period not found' } };
      }

      if (period.status !== 'closed') {
        return {
          success: false,
          error: { message: 'Can only lock closed periods' },
        };
      }

      const { error } = await this.supabase
        .from('fiscal_periods')
        .update({ status: 'locked' })
        .eq('id', periodId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error locking period:', error);
      return { success: false, error };
    }
  }

  /**
   * Carry forward balances to next period
   */
  async carryForwardBalances(
    companyId: string,
    periodEndDate: string,
    userId: string
  ): Promise<{ data: BalanceCarryForward[] | null; error: any }> {
    try {
      // Get all balance sheet accounts (assets, liabilities, equity)
      const { data: accounts } = await this.supabase
        .from('chart_of_accounts')
        .select('*')
        .eq('company_id', companyId)
        .in('account_type', ['asset', 'liability', 'equity'])
        .eq('is_active', true);

      if (!accounts) {
        return { data: null, error: { message: 'No accounts found' } };
      }

      const carryForwards: BalanceCarryForward[] = [];

      // Calculate next period start date
      // Calendar-date arithmetic: periodEndDate is a DATE ('YYYY-MM-DD').
      const [pey, pem, ped] = String(periodEndDate).slice(0, 10).split('-').map(Number);
      const nextPeriodStartStr = formatYMD(pey, pem, ped + 1);

      // For each account, create opening balance entry
      for (const account of accounts) {
        const closingBalance = account.balance || 0;

        if (closingBalance !== 0) {
          // Create journal entry for opening balance
          const { data: journalEntry, error: jeError } = await this.supabase
            .from('journal_entries')
            .insert({
              company_id: companyId,
              entry_number: `OB-${account.account_code}-${nextPeriodStartStr}`,
              entry_date: nextPeriodStartStr,
              description: `Opening balance for ${account.account_name}`,
              status: 'posted',
              created_by: userId,
            })
            .select()
            .single();

          if (jeError) {
            console.error('Error creating opening balance entry:', jeError);
            continue;
          }

          // Create journal entry lines
          const isDebitAccount = ['asset', 'expense'].includes(
            account.account_type
          );
          const debitAmount = isDebitAccount && closingBalance > 0 ? closingBalance : 0;
          const creditAmount = !isDebitAccount && closingBalance > 0 ? closingBalance : 0;

          await this.supabase.from('journal_entry_lines').insert([
            {
              journal_entry_id: journalEntry.id,
              account_id: account.id,
              debit_amount: debitAmount,
              credit_amount: creditAmount,
              description: 'Opening balance',
            },
          ]);

          carryForwards.push({
            account_id: account.id,
            account_code: account.account_code,
            account_name: account.account_name,
            closing_balance: closingBalance,
            opening_balance: closingBalance,
          });
        }
      }

      return { data: carryForwards, error: null };
    } catch (error) {
      console.error('Error carrying forward balances:', error);
      return { data: null, error };
    }
  }

  /**
   * Check if a date falls within an open period
   */
  async isDateInOpenPeriod(
    companyId: string,
    date: string
  ): Promise<{ data: boolean; error: any }> {
    try {
      const { data: period } = await this.getCurrentOpenPeriod(companyId, date);

      return { data: !!period, error: null };
    } catch (error) {
      console.error('Error checking open period:', error);
      return { data: false, error };
    }
  }

  /**
   * Delete a fiscal period (only if open and no transactions)
   */
  async deleteFiscalPeriod(
    periodId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { data: period } = await this.getFiscalPeriodById(periodId);

      if (!period) {
        return { success: false, error: { message: 'Period not found' } };
      }

      if (period.status !== 'open') {
        return {
          success: false,
          error: { message: 'Can only delete open periods' },
        };
      }

      // Check for transactions in this period
      const { data: transactions } = await this.supabase
        .from('journal_entries')
        .select('id')
        .eq('company_id', period.company_id)
        .gte('entry_date', period.start_date)
        .lte('entry_date', period.end_date)
        .limit(1);

      if (transactions && transactions.length > 0) {
        return {
          success: false,
          error: { message: 'Cannot delete period with transactions' },
        };
      }

      const { error } = await this.supabase
        .from('fiscal_periods')
        .delete()
        .eq('id', periodId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error deleting fiscal period:', error);
      return { success: false, error };
    }
  }
}

export const periodClosingService = new PeriodClosingService();
