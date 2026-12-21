/**
 * Bank Reconciliation Service
 * 
 * Handles bank statement import, transaction matching, and reconciliation operations.
 * 
 * Features:
 * - Bank statement import (CSV, Excel)
 * - Automatic transaction matching
 * - Manual reconciliation interface
 * - Reconciliation reports
 * 
 * Requirements: 8.7
 */

import { createClient } from '@/lib/supabase';
import { readSheetRows, cellToDate, cellToNumber, cellToString } from '@/lib/utils/excel';

export interface BankAccount {
  id: string;
  company_id: string;
  account_id: string; // Link to chart of accounts
  bank_name: string;
  account_number: string;
  account_holder_name: string;
  branch?: string;
  ifsc_code?: string;
  currency: string;
  opening_balance: number;
  current_balance: number;
  last_reconciled_date?: string;
  last_reconciled_balance?: number;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

export interface BankStatement {
  id: string;
  bank_account_id: string;
  statement_date: string;
  opening_balance: number;
  closing_balance: number;
  total_debits: number;
  total_credits: number;
  transaction_count: number;
  imported_by: string;
  imported_at: string;
  file_name?: string;
}

export interface BankTransaction {
  id: string;
  bank_statement_id: string;
  bank_account_id: string;
  transaction_date: string;
  value_date?: string;
  description: string;
  reference_number?: string;
  debit_amount: number;
  credit_amount: number;
  balance: number;
  transaction_type?: string;
  cheque_number?: string;
  matched: boolean;
  matched_journal_entry_id?: string;
  matched_by?: string;
  matched_at?: string;
  reconciliation_id?: string;
  created_at: string;
}

export interface Reconciliation {
  id: string;
  company_id: string;
  bank_account_id: string;
  reconciliation_date: string;
  statement_opening_balance: number;
  statement_closing_balance: number;
  book_opening_balance: number;
  book_closing_balance: number;
  matched_transactions_count: number;
  unmatched_bank_transactions_count: number;
  unmatched_book_transactions_count: number;
  difference: number;
  status: 'in_progress' | 'completed' | 'cancelled';
  reconciled_by: string;
  completed_at?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface ReconciliationItem {
  id: string;
  reconciliation_id: string;
  bank_transaction_id?: string;
  journal_entry_id?: string;
  matched: boolean;
  difference_amount: number;
  notes?: string;
}

export interface ImportedTransaction {
  date: string;
  description: string;
  reference?: string;
  debit: number;
  credit: number;
  balance: number;
  cheque_number?: string;
}

export interface MatchSuggestion {
  bank_transaction: BankTransaction;
  journal_entry: any;
  confidence: number;
  match_reason: string;
}

export class BankReconciliationService {
  private supabase;

  constructor() {
    this.supabase = createClient();
  }

  /**
   * Get all bank accounts for a company
   */
  async getBankAccounts(
    companyId: string,
    filters?: { status?: string }
  ): Promise<{ data: BankAccount[] | null; error: any }> {
    try {
      let query = this.supabase
        .from('bank_accounts')
        .select('*')
        .eq('company_id', companyId)
        .order('bank_name', { ascending: true });

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      const { data, error } = await query;

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching bank accounts:', error);
      return { data: null, error };
    }
  }

  /**
   * Get a single bank account by ID
   */
  async getBankAccountById(
    accountId: string
  ): Promise<{ data: BankAccount | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('bank_accounts')
        .select('*')
        .eq('id', accountId)
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching bank account:', error);
      return { data: null, error };
    }
  }

  /**
   * Create a new bank account
   */
  async createBankAccount(
    input: Omit<BankAccount, 'id' | 'created_at' | 'updated_at'>
  ): Promise<{ data: BankAccount | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('bank_accounts')
        .insert(input)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error creating bank account:', error);
      return { data: null, error };
    }
  }

  /**
   * Update a bank account
   */
  async updateBankAccount(
    accountId: string,
    updates: Partial<BankAccount>
  ): Promise<{ data: BankAccount | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('bank_accounts')
        .update(updates)
        .eq('id', accountId)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error updating bank account:', error);
      return { data: null, error };
    }
  }

  /**
   * Parse CSV bank statement
   */
  parseCsvStatement(csvContent: string): ImportedTransaction[] {
    const lines = csvContent.split('\n').filter(line => line.trim());
    const transactions: ImportedTransaction[] = [];

    // Skip header row
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      const columns = this.parseCsvLine(line);

      if (columns.length >= 5) {
        transactions.push({
          date: columns[0].trim(),
          description: columns[1].trim(),
          reference: columns[2]?.trim() || undefined,
          debit: parseFloat(columns[3]) || 0,
          credit: parseFloat(columns[4]) || 0,
          balance: parseFloat(columns[5]) || 0,
          cheque_number: columns[6]?.trim() || undefined,
        });
      }
    }

    return transactions;
  }

  /**
   * Parse Excel bank statement.
   *
   * Expected column order: Date, Description, Reference, Debit, Credit,
   * Balance, Cheque No. Amounts are parsed tolerantly (currency symbols,
   * thousands separators and `(123)` negatives all occur in real bank exports)
   * and dates accept JS dates, Excel serials and DD/MM/YYYY text.
   */
  async parseExcelStatement(fileBuffer: ArrayBuffer): Promise<ImportedTransaction[]> {
    let rows: unknown[][];

    try {
      ({ rows } = await readSheetRows(fileBuffer, { hasHeader: true }));
    } catch (error) {
      console.error('Error parsing Excel file:', error);
      throw new Error(
        `Failed to parse Excel file: ${
          error instanceof Error ? error.message : 'unrecognised or corrupt workbook'
        }`
      );
    }

    const transactions: ImportedTransaction[] = [];
    const skipped: number[] = [];

    rows.forEach((row, index) => {
      const date = cellToDate(row[0]);
      const description = cellToString(row[1]).trim();

      // A statement row without a readable date is not a transaction (it is a
      // subtotal, a page header, or a footnote). Skipping silently would make
      // the imported statement quietly incomplete, so track and report them.
      if (!date) {
        if (description || row.some((v) => v !== null && v !== '')) {
          skipped.push(index + 2); // +2 => 1-based row number including header
        }
        return;
      }

      transactions.push({
        date: date.toISOString().split('T')[0],
        description,
        reference: cellToString(row[2]).trim() || undefined,
        debit: cellToNumber(row[3]),
        credit: cellToNumber(row[4]),
        balance: cellToNumber(row[5]),
        cheque_number: cellToString(row[6]).trim() || undefined,
      });
    });

    if (transactions.length === 0) {
      throw new Error(
        'No transactions could be read from the statement. Expected columns: ' +
          'Date, Description, Reference, Debit, Credit, Balance, Cheque No.'
      );
    }

    if (skipped.length > 0) {
      console.warn(
        `[bank-reconciliation] Skipped ${skipped.length} row(s) with no readable date ` +
          `(sheet rows: ${skipped.slice(0, 20).join(', ')}${skipped.length > 20 ? ', …' : ''})`
      );
    }

    return transactions;
  }

  /**
   * Import bank statement
   */
  async importBankStatement(
    bankAccountId: string,
    transactions: ImportedTransaction[],
    statementDate: string,
    userId: string,
    fileName?: string
  ): Promise<{ data: BankStatement | null; error: any }> {
    try {
      if (transactions.length === 0) {
        return {
          data: null,
          error: { message: 'No transactions found in the statement' },
        };
      }

      // Calculate statement totals
      const totalDebits = transactions.reduce((sum, t) => sum + t.debit, 0);
      const totalCredits = transactions.reduce((sum, t) => sum + t.credit, 0);
      const openingBalance = transactions[0].balance - transactions[0].credit + transactions[0].debit;
      const closingBalance = transactions[transactions.length - 1].balance;

      // Create bank statement record
      const { data: statement, error: statementError } = await this.supabase
        .from('bank_statements')
        .insert({
          bank_account_id: bankAccountId,
          statement_date: statementDate,
          opening_balance: openingBalance,
          closing_balance: closingBalance,
          total_debits: totalDebits,
          total_credits: totalCredits,
          transaction_count: transactions.length,
          imported_by: userId,
          imported_at: new Date().toISOString(),
          file_name: fileName,
        })
        .select()
        .single();

      if (statementError) throw statementError;

      // Insert bank transactions
      const bankTransactions = transactions.map(t => ({
        bank_statement_id: statement.id,
        bank_account_id: bankAccountId,
        transaction_date: t.date,
        value_date: t.date,
        description: t.description,
        reference_number: t.reference,
        debit_amount: t.debit,
        credit_amount: t.credit,
        balance: t.balance,
        cheque_number: t.cheque_number,
        matched: false,
      }));

      const { error: transactionsError } = await this.supabase
        .from('bank_transactions')
        .insert(bankTransactions);

      if (transactionsError) throw transactionsError;

      return { data: statement, error: null };
    } catch (error) {
      console.error('Error importing bank statement:', error);
      return { data: null, error };
    }
  }

  /**
   * Get bank transactions for a statement
   */
  async getBankTransactions(
    statementId: string,
    filters?: { matched?: boolean }
  ): Promise<{ data: BankTransaction[] | null; error: any }> {
    try {
      let query = this.supabase
        .from('bank_transactions')
        .select('*')
        .eq('bank_statement_id', statementId)
        .order('transaction_date', { ascending: true });

      if (filters?.matched !== undefined) {
        query = query.eq('matched', filters.matched);
      }

      const { data, error } = await query;

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching bank transactions:', error);
      return { data: null, error };
    }
  }

  /**
   * Get unmatched book transactions (journal entries)
   */
  async getUnmatchedBookTransactions(
    _companyId: string,
    bankAccountId: string,
    fromDate: string,
    toDate: string
  ): Promise<{ data: any[] | null; error: any }> {
    try {
      // Get the chart of accounts ID for this bank account
      const { data: bankAccount } = await this.getBankAccountById(bankAccountId);
      if (!bankAccount) {
        return { data: null, error: { message: 'Bank account not found' } };
      }

      // Get journal entry lines for this account that are not matched
      const { data, error } = await this.supabase
        .from('journal_entry_lines')
        .select(`
          *,
          journal_entry:journal_entries(*)
        `)
        .eq('account_id', bankAccount.account_id)
        .gte('journal_entry.entry_date', fromDate)
        .lte('journal_entry.entry_date', toDate)
        .eq('journal_entry.status', 'posted')
        .is('matched_bank_transaction_id', null);

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching unmatched book transactions:', error);
      return { data: null, error };
    }
  }

  /**
   * Suggest matches for bank transactions
   */
  async suggestMatches(
    bankTransactionId: string
  ): Promise<{ data: MatchSuggestion[] | null; error: any }> {
    try {
      const { data: bankTxn, error: bankError } = await this.supabase
        .from('bank_transactions')
        .select('*')
        .eq('id', bankTransactionId)
        .single();

      if (bankError) throw bankError;

      // Get unmatched book transactions around the same date
      const dateFrom = new Date(bankTxn.transaction_date);
      dateFrom.setDate(dateFrom.getDate() - 7); // 7 days before
      const dateTo = new Date(bankTxn.transaction_date);
      dateTo.setDate(dateTo.getDate() + 7); // 7 days after

      const { data: bookTxns } = await this.getUnmatchedBookTransactions(
        bankTxn.bank_account_id,
        bankTxn.bank_account_id,
        dateFrom.toISOString().split('T')[0],
        dateTo.toISOString().split('T')[0]
      );

      if (!bookTxns) {
        return { data: [], error: null };
      }

      const suggestions: MatchSuggestion[] = [];
      const bankAmount = bankTxn.credit_amount - bankTxn.debit_amount;

      for (const bookTxn of bookTxns) {
        const bookAmount = bookTxn.credit_amount - bookTxn.debit_amount;
        let confidence = 0;
        const reasons: string[] = [];

        // Exact amount match
        if (Math.abs(bankAmount - bookAmount) < 0.01) {
          confidence += 50;
          reasons.push('Exact amount match');
        }

        // Date proximity
        const daysDiff = Math.abs(
          (new Date(bankTxn.transaction_date).getTime() -
            new Date(bookTxn.journal_entry.entry_date).getTime()) /
            (1000 * 60 * 60 * 24)
        );
        if (daysDiff === 0) {
          confidence += 30;
          reasons.push('Same date');
        } else if (daysDiff <= 3) {
          confidence += 15;
          reasons.push('Within 3 days');
        }

        // Reference number match
        if (
          bankTxn.reference_number &&
          bookTxn.journal_entry.reference &&
          bankTxn.reference_number.includes(bookTxn.journal_entry.reference)
        ) {
          confidence += 20;
          reasons.push('Reference match');
        }

        if (confidence >= 50) {
          suggestions.push({
            bank_transaction: bankTxn,
            journal_entry: bookTxn.journal_entry,
            confidence,
            match_reason: reasons.join(', '),
          });
        }
      }

      // Sort by confidence
      suggestions.sort((a, b) => b.confidence - a.confidence);

      return { data: suggestions, error: null };
    } catch (error) {
      console.error('Error suggesting matches:', error);
      return { data: null, error };
    }
  }

  /**
   * Match a bank transaction with a journal entry
   */
  async matchTransaction(
    bankTransactionId: string,
    journalEntryId: string,
    userId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      // Update bank transaction
      const { error: bankError } = await this.supabase
        .from('bank_transactions')
        .update({
          matched: true,
          matched_journal_entry_id: journalEntryId,
          matched_by: userId,
          matched_at: new Date().toISOString(),
        })
        .eq('id', bankTransactionId);

      if (bankError) throw bankError;

      // Update journal entry line
      const { error: journalError } = await this.supabase
        .from('journal_entry_lines')
        .update({
          matched_bank_transaction_id: bankTransactionId,
        })
        .eq('journal_entry_id', journalEntryId);

      if (journalError) throw journalError;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error matching transaction:', error);
      return { success: false, error };
    }
  }

  /**
   * Unmatch a bank transaction
   */
  async unmatchTransaction(
    bankTransactionId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      // Get the bank transaction to find the journal entry
      const { data: bankTxn } = await this.supabase
        .from('bank_transactions')
        .select('matched_journal_entry_id')
        .eq('id', bankTransactionId)
        .single();

      if (bankTxn?.matched_journal_entry_id) {
        // Update journal entry line
        await this.supabase
          .from('journal_entry_lines')
          .update({
            matched_bank_transaction_id: null,
          })
          .eq('journal_entry_id', bankTxn.matched_journal_entry_id);
      }

      // Update bank transaction
      const { error } = await this.supabase
        .from('bank_transactions')
        .update({
          matched: false,
          matched_journal_entry_id: null,
          matched_by: null,
          matched_at: null,
        })
        .eq('id', bankTransactionId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error unmatching transaction:', error);
      return { success: false, error };
    }
  }

  /**
   * Create a reconciliation
   */
  async createReconciliation(
    bankAccountId: string,
    reconciliationDate: string,
    userId: string
  ): Promise<{ data: Reconciliation | null; error: any }> {
    try {
      const { data: bankAccount } = await this.getBankAccountById(bankAccountId);
      if (!bankAccount) {
        return { data: null, error: { message: 'Bank account not found' } };
      }

      // Get latest statement
      const { data: statements } = await this.supabase
        .from('bank_statements')
        .select('*')
        .eq('bank_account_id', bankAccountId)
        .order('statement_date', { ascending: false })
        .limit(1);

      if (!statements || statements.length === 0) {
        return {
          data: null,
          error: { message: 'No bank statements found for this account' },
        };
      }

      const statement = statements[0];

      // Create reconciliation
      const { data, error } = await this.supabase
        .from('reconciliations')
        .insert({
          company_id: bankAccount.company_id,
          bank_account_id: bankAccountId,
          reconciliation_date: reconciliationDate,
          statement_opening_balance: statement.opening_balance,
          statement_closing_balance: statement.closing_balance,
          book_opening_balance: bankAccount.opening_balance,
          book_closing_balance: bankAccount.current_balance,
          matched_transactions_count: 0,
          unmatched_bank_transactions_count: 0,
          unmatched_book_transactions_count: 0,
          difference: statement.closing_balance - bankAccount.current_balance,
          status: 'in_progress',
          reconciled_by: userId,
        })
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error creating reconciliation:', error);
      return { data: null, error };
    }
  }

  /**
   * Complete a reconciliation
   */
  async completeReconciliation(
    reconciliationId: string,
    notes?: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { error } = await this.supabase
        .from('reconciliations')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
          notes,
        })
        .eq('id', reconciliationId);

      if (error) throw error;

      // Update bank account last reconciled date
      const { data: reconciliation } = await this.supabase
        .from('reconciliations')
        .select('bank_account_id, reconciliation_date, statement_closing_balance')
        .eq('id', reconciliationId)
        .single();

      if (reconciliation) {
        await this.updateBankAccount(reconciliation.bank_account_id, {
          last_reconciled_date: reconciliation.reconciliation_date,
          last_reconciled_balance: reconciliation.statement_closing_balance,
        });
      }

      return { success: true, error: null };
    } catch (error) {
      console.error('Error completing reconciliation:', error);
      return { success: false, error };
    }
  }

  /**
   * Get reconciliation report
   */
  async getReconciliationReport(
    reconciliationId: string
  ): Promise<{ data: any | null; error: any }> {
    try {
      const { data: reconciliation, error: recError } = await this.supabase
        .from('reconciliations')
        .select(`
          *,
          bank_account:bank_accounts(*)
        `)
        .eq('id', reconciliationId)
        .single();

      if (recError) throw recError;

      // Get matched transactions
      const { data: matchedTxns } = await this.supabase
        .from('bank_transactions')
        .select('*')
        .eq('reconciliation_id', reconciliationId)
        .eq('matched', true);

      // Get unmatched bank transactions
      const { data: unmatchedBankTxns } = await this.supabase
        .from('bank_transactions')
        .select('*')
        .eq('reconciliation_id', reconciliationId)
        .eq('matched', false);

      // Get unmatched book transactions
      const { data: unmatchedBookTxns } = await this.getUnmatchedBookTransactions(
        reconciliation.company_id,
        reconciliation.bank_account_id,
        reconciliation.reconciliation_date,
        reconciliation.reconciliation_date
      );

      return {
        data: {
          reconciliation,
          matched_transactions: matchedTxns || [],
          unmatched_bank_transactions: unmatchedBankTxns || [],
          unmatched_book_transactions: unmatchedBookTxns || [],
        },
        error: null,
      };
    } catch (error) {
      console.error('Error fetching reconciliation report:', error);
      return { data: null, error };
    }
  }

  /**
   * Helper: Parse CSV line handling quoted fields
   */
  private parseCsvLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        result.push(current);
        current = '';
      } else {
        current += char;
      }
    }

    result.push(current);
    return result;
  }
}

export const bankReconciliationService = new BankReconciliationService();
