/**
 * Accounting Service
 * 
 * Handles chart of accounts management, account balances, and financial accounting operations.
 * 
 * Features:
 * - Chart of accounts CRUD operations
 * - Hierarchical account structure
 * - Account balance calculations
 * - Default account templates
 * - Account type summaries
 */

import { createClient } from '@/lib/supabase';
import type { Account, AccountType, AccountHierarchy, AccountBalance } from '@/types/erp';
import { escapeOrValue } from '@/lib/utils/postgrest';

export interface CreateAccountInput {
  company_id: string;
  account_code: string;
  account_name: string;
  account_type: AccountType;
  account_subtype?: string;
  parent_id?: string;
  description?: string;
  tax_applicable?: boolean;
  currency?: string;
}

export interface UpdateAccountInput {
  account_name?: string;
  account_subtype?: string;
  parent_id?: string;
  description?: string;
  tax_applicable?: boolean;
  is_active?: boolean;
}

export interface AccountFilters {
  account_type?: AccountType;
  is_active?: boolean;
  parent_id?: string | null;
  search?: string;
}

export class AccountingService {
  private supabase;

  constructor() {
    this.supabase = createClient();
  }

  /**
   * Get all accounts for a company
   */
  async getAccounts(
    companyId: string,
    filters?: AccountFilters
  ): Promise<{ data: Account[] | null; error: any }> {
    try {
      let query = this.supabase
        .from('chart_of_accounts')
        .select('*')
        .eq('company_id', companyId)
        .order('account_code', { ascending: true });

      if (filters?.account_type) {
        query = query.eq('account_type', filters.account_type);
      }

      if (filters?.is_active !== undefined) {
        query = query.eq('is_active', filters.is_active);
      }

      if (filters?.parent_id !== undefined) {
        if (filters.parent_id === null) {
          query = query.is('parent_id', null);
        } else {
          query = query.eq('parent_id', filters.parent_id);
        }
      }

      if (filters?.search) {
        query = query.or(
          `account_code.ilike.%${escapeOrValue(filters.search)}%,account_name.ilike.%${escapeOrValue(filters.search)}%`
        );
      }

      const { data, error } = await query;

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching accounts:', error);
      return { data: null, error };
    }
  }

  /**
   * Get account hierarchy for a company
   */
  async getAccountHierarchy(
    companyId: string
  ): Promise<{ data: AccountHierarchy[] | null; error: any }> {
    try {
      const { data, error } = await this.supabase.rpc('get_account_hierarchy', {
        p_company_id: companyId,
      });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching account hierarchy:', error);
      return { data: null, error };
    }
  }

  /**
   * Get a single account by ID
   */
  async getAccountById(
    accountId: string
  ): Promise<{ data: Account | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('chart_of_accounts')
        .select('*')
        .eq('id', accountId)
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching account:', error);
      return { data: null, error };
    }
  }

  /**
   * Get account by code
   */
  async getAccountByCode(
    companyId: string,
    accountCode: string
  ): Promise<{ data: Account | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('chart_of_accounts')
        .select('*')
        .eq('company_id', companyId)
        .eq('account_code', accountCode)
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching account by code:', error);
      return { data: null, error };
    }
  }

  /**
   * Create a new account
   */
  async createAccount(
    input: CreateAccountInput
  ): Promise<{ data: Account | null; error: any }> {
    try {
      // Validate account code uniqueness
      const { data: existing } = await this.getAccountByCode(
        input.company_id,
        input.account_code
      );

      if (existing) {
        return {
          data: null,
          error: { message: 'Account code already exists' },
        };
      }

      // Calculate level based on parent
      let level = 0;
      if (input.parent_id) {
        const { data: parent } = await this.getAccountById(input.parent_id);
        if (parent) {
          level = parent.level + 1;
        }
      }

      const { data, error } = await this.supabase
        .from('chart_of_accounts')
        .insert({
          ...input,
          level,
          is_system_account: false,
          balance: 0,
          debit_balance: 0,
          credit_balance: 0,
          currency: input.currency || 'INR',
        })
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error creating account:', error);
      return { data: null, error };
    }
  }

  /**
   * Update an existing account
   */
  async updateAccount(
    accountId: string,
    input: UpdateAccountInput
  ): Promise<{ data: Account | null; error: any }> {
    try {
      // Check if account is a system account
      const { data: account } = await this.getAccountById(accountId);
      if (account?.is_system_account) {
        return {
          data: null,
          error: { message: 'Cannot modify system accounts' },
        };
      }

      // If parent is being changed, recalculate level
      let updateData: any = { ...input };
      if (input.parent_id !== undefined) {
        if (input.parent_id) {
          const { data: parent } = await this.getAccountById(input.parent_id);
          if (parent) {
            updateData.level = parent.level + 1;
          }
        } else {
          updateData.level = 0;
        }
      }

      const { data, error } = await this.supabase
        .from('chart_of_accounts')
        .update(updateData)
        .eq('id', accountId)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error updating account:', error);
      return { data: null, error };
    }
  }

  /**
   * Delete an account (only non-system accounts with zero balance)
   */
  async deleteAccount(
    accountId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { data: account } = await this.getAccountById(accountId);

      if (!account) {
        return { success: false, error: { message: 'Account not found' } };
      }

      if (account.is_system_account) {
        return {
          success: false,
          error: { message: 'Cannot delete system accounts' },
        };
      }

      if (account.balance !== 0) {
        return {
          success: false,
          error: { message: 'Cannot delete account with non-zero balance' },
        };
      }

      // Check if account has children
      const { data: children } = await this.getAccounts(account.company_id, {
        parent_id: accountId,
      });

      if (children && children.length > 0) {
        return {
          success: false,
          error: { message: 'Cannot delete account with child accounts' },
        };
      }

      const { error } = await this.supabase
        .from('chart_of_accounts')
        .delete()
        .eq('id', accountId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error deleting account:', error);
      return { success: false, error };
    }
  }

  /**
   * Get account balance by type
   */
  async getAccountTypeBalance(
    companyId: string,
    accountType: AccountType
  ): Promise<{ data: number | null; error: any }> {
    try {
      const { data, error } = await this.supabase.rpc(
        'get_account_type_balance',
        {
          p_company_id: companyId,
          p_account_type: accountType,
        }
      );

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching account type balance:', error);
      return { data: null, error };
    }
  }

  /**
   * Get balance summary for all account types
   */
  async getBalanceSummary(
    companyId: string
  ): Promise<{ data: AccountBalance[] | null; error: any }> {
    try {
      const accountTypes: AccountType[] = [
        'asset',
        'liability',
        'equity',
        'revenue',
        'expense',
      ];

      const summaries: AccountBalance[] = [];

      for (const type of accountTypes) {
        const { data: accounts } = await this.getAccounts(companyId, {
          account_type: type,
          is_active: true,
        });

        const { data: totalBalance } = await this.getAccountTypeBalance(
          companyId,
          type
        );

        summaries.push({
          account_type: type,
          total_balance: totalBalance || 0,
          accounts: accounts || [],
        });
      }

      return { data: summaries, error: null };
    } catch (error) {
      console.error('Error fetching balance summary:', error);
      return { data: null, error };
    }
  }

  /**
   * Update account balance (used by journal entries)
   */
  async updateAccountBalance(
    accountId: string,
    debitAmount: number = 0,
    creditAmount: number = 0
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { error } = await this.supabase.rpc('update_account_balance', {
        p_account_id: accountId,
        p_debit_amount: debitAmount,
        p_credit_amount: creditAmount,
      });

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error updating account balance:', error);
      return { success: false, error };
    }
  }

  /**
   * Get child accounts for a parent account
   */
  async getChildAccounts(
    parentId: string
  ): Promise<{ data: Account[] | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('chart_of_accounts')
        .select('*')
        .eq('parent_id', parentId)
        .order('account_code', { ascending: true });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching child accounts:', error);
      return { data: null, error };
    }
  }

  /**
   * Build hierarchical tree structure from flat account list
   */
  buildAccountTree(accounts: Account[]): AccountHierarchy[] {
    const accountMap = new Map<string, AccountHierarchy>();
    const rootAccounts: AccountHierarchy[] = [];

    // Create map of all accounts
    accounts.forEach((account) => {
      accountMap.set(account.id, {
        ...account,
        path: account.account_code,
        children: [],
      });
    });

    // Build tree structure
    accounts.forEach((account) => {
      const node = accountMap.get(account.id)!;

      if (account.parent_id) {
        const parent = accountMap.get(account.parent_id);
        if (parent) {
          parent.children = parent.children || [];
          parent.children.push(node);
          node.path = `${parent.path} > ${account.account_code}`;
        } else {
          rootAccounts.push(node);
        }
      } else {
        rootAccounts.push(node);
      }
    });

    return rootAccounts;
  }

  /**
   * Validate account code format
   */
  validateAccountCode(code: string): boolean {
    // Account code should be alphanumeric and may contain hyphens
    const regex = /^[A-Z0-9-]+$/;
    return regex.test(code);
  }

  /**
   * Generate next account code for a given parent
   */
  async generateNextAccountCode(
    companyId: string,
    parentId?: string
  ): Promise<{ data: string | null; error: any }> {
    try {
      let prefix = '';

      if (parentId) {
        const { data: parent } = await this.getAccountById(parentId);
        if (parent) {
          prefix = parent.account_code;
        }
      }

      // Get all accounts with this prefix
      const { data: accounts } = await this.getAccounts(companyId);

      if (!accounts) {
        return { data: null, error: { message: 'Failed to fetch accounts' } };
      }

      const filteredAccounts = accounts.filter((acc) =>
        acc.account_code.startsWith(prefix)
      );

      // Find the highest number
      let maxNumber = 0;
      filteredAccounts.forEach((acc) => {
        const codeNumber = parseInt(acc.account_code.replace(prefix, ''));
        if (!isNaN(codeNumber) && codeNumber > maxNumber) {
          maxNumber = codeNumber;
        }
      });

      const nextCode = prefix + (maxNumber + 10).toString().padStart(2, '0');

      return { data: nextCode, error: null };
    } catch (error) {
      console.error('Error generating account code:', error);
      return { data: null, error };
    }
  }
}

export const accountingService = new AccountingService();
