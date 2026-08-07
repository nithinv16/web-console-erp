// @ts-nocheck
/**
 * Journal Entry Service
 * 
 * Handles all journal entry operations including manual entries, automated entries,
 * posting, reversal, and debit-credit validation.
 * 
 * Requirements: 8.4, 8.5
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export interface JournalEntry {
  id: string;
  company_id: string;
  journal_number: string;
  entry_date: string;
  reference_type?: 'manual' | 'sales_order' | 'purchase_order' | 'payment' | 'receipt' | 'adjustment';
  reference_id?: string;
  description: string;
  status: 'draft' | 'posted' | 'reversed';
  total_debit: number;
  total_credit: number;
  created_by: string;
  posted_by?: string;
  posted_at?: string;
  reversed_by?: string;
  reversed_at?: string;
  reversal_entry_id?: string;
  created_at: string;
  updated_at: string;
  lines: JournalEntryLine[];
}

export interface JournalEntryLine {
  id: string;
  journal_entry_id: string;
  line_number: number;
  account_id: string;
  account_code?: string;
  account_name?: string;
  description?: string;
  debit_amount: number;
  credit_amount: number;
  created_at: string;
}

export interface CreateJournalEntryRequest {
  company_id: string;
  entry_date: string;
  reference_type?: string;
  reference_id?: string;
  description: string;
  lines: Omit<JournalEntryLine, 'id' | 'journal_entry_id' | 'created_at'>[];
  created_by: string;
}

export interface JournalEntryTemplate {
  id: string;
  company_id: string;
  template_name: string;
  description?: string;
  lines: Array<{
    account_id: string;
    description?: string;
    debit_amount?: number;
    credit_amount?: number;
  }>;
  created_at: string;
}

export class JournalService {
  protected tableName = 'journal_entries';

  /**
   * Get all journal entries for a company
   */
  async getJournalEntries(companyId: string, filters?: {
    status?: string;
    from_date?: string;
    to_date?: string;
    reference_type?: string;
    search?: string;
  }): Promise<JournalEntry[]> {
    try {
      let query = supabase
        .from(this.tableName)
        .select(`
          *,
          lines:journal_entry_lines(*)
        `)
        .eq('company_id', companyId)
        .order('entry_date', { ascending: false });

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.from_date) {
        query = query.gte('entry_date', filters.from_date);
      }

      if (filters?.to_date) {
        query = query.lte('entry_date', filters.to_date);
      }

      if (filters?.reference_type) {
        query = query.eq('reference_type', filters.reference_type);
      }

      if (filters?.search) {
        query = query.or(`journal_number.ilike.%${filters.search}%,description.ilike.%${filters.search}%`);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as JournalEntry[];
    } catch (error) {
      console.error('Error fetching journal entries:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch journal entries',
        { error }
      );
    }
  }

  /**
   * Get a single journal entry by ID
   */
  async getJournalEntryById(id: string): Promise<JournalEntry | null> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select(`
          *,
          lines:journal_entry_lines(*)
        `)
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as JournalEntry;
    } catch (error) {
      console.error('Error fetching journal entry:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch journal entry',
        { error }
      );
    }
  }

  /**
   * Create a new journal entry
   * Requirement 8.4: Enforce debit-credit balance validation
   */
  async createJournalEntry(request: CreateJournalEntryRequest): Promise<JournalEntry> {
    try {
      // Validate debit-credit balance
      this.validateDebitCreditBalance(request.lines);

      // Generate journal number
      const journalNumber = await this.generateJournalNumber(request.company_id);

      // Calculate totals
      const totalDebit = request.lines.reduce((sum, line) => sum + line.debit_amount, 0);
      const totalCredit = request.lines.reduce((sum, line) => sum + line.credit_amount, 0);

      // Create journal entry
      const journalData = {
        company_id: request.company_id,
        journal_number: journalNumber,
        entry_date: request.entry_date,
        reference_type: request.reference_type || 'manual',
        reference_id: request.reference_id,
        description: request.description,
        status: 'draft',
        total_debit: totalDebit,
        total_credit: totalCredit,
        created_by: request.created_by,
      };

      const { data: journal, error: journalError } = await supabase
        .from(this.tableName)
        .insert(journalData)
        .select()
        .single();

      if (journalError) throw journalError;

      // Create journal entry lines
      const linesData = request.lines.map((line, index) => ({
        ...line,
        journal_entry_id: journal.id,
        line_number: index + 1,
      }));

      const { data: lines, error: linesError } = await supabase
        .from('journal_entry_lines')
        .insert(linesData)
        .select();

      if (linesError) throw linesError;

      return {
        ...journal,
        lines: lines || [],
      } as JournalEntry;
    } catch (error) {
      console.error('Error creating journal entry:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create journal entry',
        { error }
      );
    }
  }

  /**
   * Update a journal entry (only if draft)
   */
  async updateJournalEntry(id: string, updates: Partial<CreateJournalEntryRequest>): Promise<JournalEntry> {
    try {
      // Get existing entry
      const existing = await this.getJournalEntryById(id);
      if (!existing) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Journal entry not found');
      }

      // Requirement 8.5: Prevent modification of posted entries
      if (existing.status !== 'draft') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only draft journal entries can be updated. Posted entries require reversal.'
        );
      }

      let lines = existing.lines;
      let totalDebit = existing.total_debit;
      let totalCredit = existing.total_credit;

      // If lines are being updated, validate and recalculate
      if (updates.lines) {
        this.validateDebitCreditBalance(updates.lines);

        totalDebit = updates.lines.reduce((sum, line) => sum + line.debit_amount, 0);
        totalCredit = updates.lines.reduce((sum, line) => sum + line.credit_amount, 0);

        // Delete existing lines
        await supabase
          .from('journal_entry_lines')
          .delete()
          .eq('journal_entry_id', id);

        // Insert new lines
        const linesData = updates.lines.map((line, index) => ({
          ...line,
          journal_entry_id: id,
          line_number: index + 1,
        }));

        const { data: newLines, error: linesError } = await supabase
          .from('journal_entry_lines')
          .insert(linesData)
          .select();

        if (linesError) throw linesError;
        lines = newLines as JournalEntryLine[];
      }

      // Update journal entry
      const updateData: any = {
        ...updates,
        total_debit: totalDebit,
        total_credit: totalCredit,
        updated_at: new Date().toISOString(),
      };

      delete updateData.lines;
      delete updateData.company_id;
      delete updateData.created_by;

      const { data, error } = await supabase
        .from(this.tableName)
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return {
        ...data,
        lines,
      } as JournalEntry;
    } catch (error) {
      console.error('Error updating journal entry:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update journal entry',
        { error }
      );
    }
  }

  /**
   * Delete a journal entry (only if draft)
   */
  async deleteJournalEntry(id: string): Promise<void> {
    try {
      const entry = await this.getJournalEntryById(id);
      if (!entry) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Journal entry not found');
      }

      if (entry.status !== 'draft') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only draft journal entries can be deleted'
        );
      }

      // Delete lines first
      await supabase
        .from('journal_entry_lines')
        .delete()
        .eq('journal_entry_id', id);

      // Delete journal entry
      const { error } = await supabase
        .from(this.tableName)
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting journal entry:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete journal entry',
        { error }
      );
    }
  }

  /**
   * Post a journal entry
   * Requirement 8.5: Prevent modification after posting
   */
  async postJournalEntry(id: string, userId: string): Promise<void> {
    try {
      const entry = await this.getJournalEntryById(id);
      if (!entry) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Journal entry not found');
      }

      if (entry.status !== 'draft') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only draft journal entries can be posted'
        );
      }

      // Validate balance one more time
      this.validateDebitCreditBalance(entry.lines);

      // Update account balances
      await this.updateAccountBalances(entry);

      // Update status to posted
      const { error } = await supabase
        .from(this.tableName)
        .update({
          status: 'posted',
          posted_by: userId,
          posted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error posting journal entry:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to post journal entry',
        { error }
      );
    }
  }

  /**
   * Reverse a posted journal entry
   * Requirement 8.5: Require reversal entries for posted entries
   */
  async reverseJournalEntry(id: string, userId: string, reversalDate: string, reason: string): Promise<JournalEntry> {
    try {
      const entry = await this.getJournalEntryById(id);
      if (!entry) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Journal entry not found');
      }

      if (entry.status !== 'posted') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only posted journal entries can be reversed'
        );
      }

      // Check if already reversed by looking at reversal_entry_id
      if (entry.reversal_entry_id) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Journal entry has already been reversed'
        );
      }

      // Create reversal entry with opposite debits/credits
      const reversalLines = entry.lines.map(line => ({
        account_id: line.account_id,
        description: `Reversal: ${line.description || ''}`,
        debit_amount: line.credit_amount, // Swap debit and credit
        credit_amount: line.debit_amount,
        line_number: line.line_number,
      }));

      const reversalEntry = await this.createJournalEntry({
        company_id: entry.company_id,
        entry_date: reversalDate,
        reference_type: 'manual',
        reference_id: entry.id,
        description: `Reversal of ${entry.journal_number}: ${reason}`,
        lines: reversalLines,
        created_by: userId,
      });

      // Post the reversal entry immediately
      await this.postJournalEntry(reversalEntry.id, userId);

      // Mark original entry as reversed
      await supabase
        .from(this.tableName)
        .update({
          status: 'reversed',
          reversed_by: userId,
          reversed_at: new Date().toISOString(),
          reversal_entry_id: reversalEntry.id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      return reversalEntry;
    } catch (error) {
      console.error('Error reversing journal entry:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to reverse journal entry',
        { error }
      );
    }
  }

  /**
   * Get journal entry templates
   */
  async getTemplates(companyId: string): Promise<JournalEntryTemplate[]> {
    try {
      const { data, error } = await supabase
        .from('journal_entry_templates')
        .select('*')
        .eq('company_id', companyId)
        .order('template_name');

      if (error) throw error;

      return data as JournalEntryTemplate[];
    } catch (error) {
      console.error('Error fetching templates:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch templates',
        { error }
      );
    }
  }

  /**
   * Create journal entry from template
   */
  async createFromTemplate(templateId: string, entryDate: string, userId: string): Promise<JournalEntry> {
    try {
      const { data: template, error } = await supabase
        .from('journal_entry_templates')
        .select('*')
        .eq('id', templateId)
        .single();

      if (error) throw error;

      const lines = template.lines.map((line: any, index: number) => ({
        account_id: line.account_id,
        description: line.description,
        debit_amount: line.debit_amount || 0,
        credit_amount: line.credit_amount || 0,
        line_number: index + 1,
      }));

      return await this.createJournalEntry({
        company_id: template.company_id,
        entry_date: entryDate,
        description: `From template: ${template.template_name}`,
        lines,
        created_by: userId,
      });
    } catch (error) {
      console.error('Error creating from template:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create from template',
        { error }
      );
    }
  }

  /**
   * Validate debit-credit balance
   * Requirement 8.4: Enforce debit-credit balance validation
   */
  private validateDebitCreditBalance(lines: Array<{ debit_amount: number; credit_amount: number }>): void {
    const totalDebit = lines.reduce((sum, line) => sum + line.debit_amount, 0);
    const totalCredit = lines.reduce((sum, line) => sum + line.credit_amount, 0);

    // Allow small rounding differences (0.01)
    const difference = Math.abs(totalDebit - totalCredit);
    if (difference > 0.01) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        `Journal entry is not balanced. Debit: ${totalDebit.toFixed(2)}, Credit: ${totalCredit.toFixed(2)}, Difference: ${difference.toFixed(2)}`
      );
    }
  }

  /**
   * Update account balances when posting
   */
  private async updateAccountBalances(entry: JournalEntry): Promise<void> {
    try {
      for (const line of entry.lines) {
        // Get current balance
        const { data: account, error: accountError } = await supabase
          .from('chart_of_accounts')
          .select('balance, account_type')
          .eq('id', line.account_id)
          .single();

        if (accountError) throw accountError;

        // Calculate new balance based on account type
        // Debit increases: Assets, Expenses
        // Credit increases: Liabilities, Equity, Revenue
        let newBalance = account.balance || 0;
        const accountType = account.account_type;

        if (['asset', 'expense'].includes(accountType)) {
          newBalance += line.debit_amount - line.credit_amount;
        } else {
          newBalance += line.credit_amount - line.debit_amount;
        }

        // Update account balance
        const { error: updateError } = await supabase
          .from('chart_of_accounts')
          .update({ balance: newBalance })
          .eq('id', line.account_id);

        if (updateError) throw updateError;
      }
    } catch (error) {
      console.error('Error updating account balances:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update account balances',
        { error }
      );
    }
  }

  /**
   * Generate unique journal number
   */
  private async generateJournalNumber(companyId: string): Promise<string> {
    try {
      const { count, error } = await supabase
        .from(this.tableName)
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId);

      if (error) throw error;

      const nextNumber = (count || 0) + 1;
      const year = new Date().getFullYear();
      const month = String(new Date().getMonth() + 1).padStart(2, '0');
      return `JE${year}${month}${String(nextNumber).padStart(6, '0')}`;
    } catch (error) {
      console.error('Error generating journal number:', error);
      return `JE${Date.now()}`;
    }
  }
}

// Export singleton instance
export const journalService = new JournalService();
