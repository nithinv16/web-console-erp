// @ts-nocheck
/**
 * Cash Drawer Management Service
 * Track opening balance, sales, expenses, and closing balance reconciliation
 * 
 * Requirements: 8.4
 */

import { createClient } from '@/lib/supabase';

export interface CashDrawerSession {
  id: string;
  openingBalance: number;
  openedAt: Date;
  openedBy: string;
  closingBalance?: number;
  closedAt?: Date;
  closedBy?: string;
  status: 'OPEN' | 'CLOSED';
  expectedCash?: number;
  actualCash?: number;
  variance?: number;
}

export interface CashTransaction {
  id: string;
  sessionId: string;
  type: 'SALE' | 'EXPENSE' | 'CASH_IN' | 'CASH_OUT';
  amount: number;
  description: string;
  reference?: string;
  timestamp: Date;
  createdBy: string;
}

export interface CashDrawerSummary {
  openingBalance: number;
  totalSales: number;
  totalExpenses: number;
  cashIn: number;
  cashOut: number;
  expectedClosing: number;
  actualClosing?: number;
  variance?: number;
  transactionCount: number;
}

export interface DenominationCount {
  notes: { value: number; count: number; total: number }[];
  coins: { value: number; count: number; total: number }[];
  totalAmount: number;
}

export class CashDrawerService {
  private supabase = createClient();

  private readonly NOTE_DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10];
  private readonly COIN_DENOMINATIONS = [10, 5, 2, 1];

  /**
   * Open cash drawer session
   */
  async openDrawer(openingBalance: number): Promise<CashDrawerSession> {
    try {
      const user = await this.supabase.auth.getUser();
      if (!user.data.user) {
        throw new Error('User not authenticated');
      }

      // Check if there's already an open session
      const { data: existingSession } = await this.supabase
        .from('cash_drawer_sessions')
        .select('*')
        .eq('status', 'OPEN')
        .eq('opened_by', user.data.user.id)
        .single();

      if (existingSession) {
        throw new Error('Cash drawer is already open');
      }

      // Create new session
      const { data: session, error } = await this.supabase
        .from('cash_drawer_sessions')
        .insert({
          opening_balance: openingBalance,
          opened_at: new Date().toISOString(),
          opened_by: user.data.user.id,
          status: 'OPEN'
        })
        .select()
        .single();

      if (error || !session) {
        throw new Error('Failed to open cash drawer');
      }

      return this.mapToSession(session);
    } catch (error) {
      console.error('Error opening cash drawer:', error);
      throw error;
    }
  }

  /**
   * Close cash drawer session
   */
  async closeDrawer(
    sessionId: string,
    actualCash: number,
    denominationCount?: DenominationCount
  ): Promise<CashDrawerSession> {
    try {
      const user = await this.supabase.auth.getUser();
      if (!user.data.user) {
        throw new Error('User not authenticated');
      }

      // Get session summary
      const summary = await this.getSessionSummary(sessionId);

      // Calculate variance
      const variance = actualCash - summary.expectedClosing;

      // Update session
      const { data: session, error } = await this.supabase
        .from('cash_drawer_sessions')
        .update({
          closing_balance: actualCash,
          expected_cash: summary.expectedClosing,
          actual_cash: actualCash,
          variance,
          closed_at: new Date().toISOString(),
          closed_by: user.data.user.id,
          status: 'CLOSED',
          denomination_count: denominationCount
        })
        .eq('id', sessionId)
        .select()
        .single();

      if (error || !session) {
        throw new Error('Failed to close cash drawer');
      }

      return this.mapToSession(session);
    } catch (error) {
      console.error('Error closing cash drawer:', error);
      throw error;
    }
  }

  /**
   * Record cash sale
   */
  async recordSale(sessionId: string, amount: number, invoiceId: string): Promise<CashTransaction> {
    return this.recordTransaction(sessionId, 'SALE', amount, `Sale - Invoice ${invoiceId}`, invoiceId);
  }

  /**
   * Record expense
   */
  async recordExpense(
    sessionId: string,
    amount: number,
    description: string,
    reference?: string
  ): Promise<CashTransaction> {
    return this.recordTransaction(sessionId, 'EXPENSE', amount, description, reference);
  }

  /**
   * Record cash in (e.g., change from bank)
   */
  async recordCashIn(
    sessionId: string,
    amount: number,
    description: string,
    reference?: string
  ): Promise<CashTransaction> {
    return this.recordTransaction(sessionId, 'CASH_IN', amount, description, reference);
  }

  /**
   * Record cash out (e.g., bank deposit)
   */
  async recordCashOut(
    sessionId: string,
    amount: number,
    description: string,
    reference?: string
  ): Promise<CashTransaction> {
    return this.recordTransaction(sessionId, 'CASH_OUT', amount, description, reference);
  }

  /**
   * Record transaction
   */
  private async recordTransaction(
    sessionId: string,
    type: 'SALE' | 'EXPENSE' | 'CASH_IN' | 'CASH_OUT',
    amount: number,
    description: string,
    reference?: string
  ): Promise<CashTransaction> {
    try {
      const user = await this.supabase.auth.getUser();
      if (!user.data.user) {
        throw new Error('User not authenticated');
      }

      const { data: transaction, error } = await this.supabase
        .from('cash_drawer_transactions')
        .insert({
          session_id: sessionId,
          type,
          amount,
          description,
          reference,
          timestamp: new Date().toISOString(),
          created_by: user.data.user.id
        })
        .select()
        .single();

      if (error || !transaction) {
        throw new Error('Failed to record transaction');
      }

      return this.mapToTransaction(transaction);
    } catch (error) {
      console.error('Error recording transaction:', error);
      throw error;
    }
  }

  /**
   * Get current open session
   */
  async getCurrentSession(): Promise<CashDrawerSession | null> {
    try {
      const user = await this.supabase.auth.getUser();
      if (!user.data.user) {
        return null;
      }

      const { data: session, error } = await this.supabase
        .from('cash_drawer_sessions')
        .select('*')
        .eq('status', 'OPEN')
        .eq('opened_by', user.data.user.id)
        .single();

      if (error || !session) {
        return null;
      }

      return this.mapToSession(session);
    } catch (error) {
      console.error('Error getting current session:', error);
      return null;
    }
  }

  /**
   * Get session summary
   */
  async getSessionSummary(sessionId: string): Promise<CashDrawerSummary> {
    try {
      // Get session
      const { data: session, error: sessionError } = await this.supabase
        .from('cash_drawer_sessions')
        .select('opening_balance')
        .eq('id', sessionId)
        .single();

      if (sessionError || !session) {
        throw new Error('Session not found');
      }

      // Get transactions
      const { data: transactions, error: transError } = await this.supabase
        .from('cash_drawer_transactions')
        .select('type, amount')
        .eq('session_id', sessionId);

      if (transError) {
        throw new Error('Failed to fetch transactions');
      }

      // Calculate summary
      let totalSales = 0;
      let totalExpenses = 0;
      let cashIn = 0;
      let cashOut = 0;

      (transactions || []).forEach(trans => {
        switch (trans.type) {
          case 'SALE':
            totalSales += trans.amount;
            break;
          case 'EXPENSE':
            totalExpenses += trans.amount;
            break;
          case 'CASH_IN':
            cashIn += trans.amount;
            break;
          case 'CASH_OUT':
            cashOut += trans.amount;
            break;
        }
      });

      const expectedClosing = session.opening_balance + totalSales + cashIn - totalExpenses - cashOut;

      return {
        openingBalance: session.opening_balance,
        totalSales,
        totalExpenses,
        cashIn,
        cashOut,
        expectedClosing,
        transactionCount: transactions?.length || 0
      };
    } catch (error) {
      console.error('Error getting session summary:', error);
      throw error;
    }
  }

  /**
   * Get session transactions
   */
  async getSessionTransactions(sessionId: string): Promise<CashTransaction[]> {
    try {
      const { data: transactions, error } = await this.supabase
        .from('cash_drawer_transactions')
        .select('*')
        .eq('session_id', sessionId)
        .order('timestamp', { ascending: false });

      if (error) {
        throw error;
      }

      return (transactions || []).map(t => this.mapToTransaction(t));
    } catch (error) {
      console.error('Error getting session transactions:', error);
      throw error;
    }
  }

  /**
   * Count denominations
   */
  countDenominations(counts: { [key: number]: number }): DenominationCount {
    const notes: { value: number; count: number; total: number }[] = [];
    const coins: { value: number; count: number; total: number }[] = [];
    let totalAmount = 0;

    // Process notes
    this.NOTE_DENOMINATIONS.forEach(value => {
      const count = counts[value] || 0;
      if (count > 0) {
        const total = value * count;
        notes.push({ value, count, total });
        totalAmount += total;
      }
    });

    // Process coins
    this.COIN_DENOMINATIONS.forEach(value => {
      const count = counts[value] || 0;
      if (count > 0) {
        const total = value * count;
        coins.push({ value, count, total });
        totalAmount += total;
      }
    });

    return { notes, coins, totalAmount };
  }

  /**
   * Get session history
   */
  async getSessionHistory(limit: number = 10): Promise<CashDrawerSession[]> {
    try {
      const user = await this.supabase.auth.getUser();
      if (!user.data.user) {
        return [];
      }

      const { data: sessions, error } = await this.supabase
        .from('cash_drawer_sessions')
        .select('*')
        .eq('opened_by', user.data.user.id)
        .order('opened_at', { ascending: false })
        .limit(limit);

      if (error || !sessions) {
        return [];
      }

      return sessions.map(s => this.mapToSession(s));
    } catch (error) {
      console.error('Error getting session history:', error);
      return [];
    }
  }

  /**
   * Map database record to CashDrawerSession
   */
  private mapToSession(record: any): CashDrawerSession {
    return {
      id: record.id,
      openingBalance: record.opening_balance,
      openedAt: new Date(record.opened_at),
      openedBy: record.opened_by,
      closingBalance: record.closing_balance,
      closedAt: record.closed_at ? new Date(record.closed_at) : undefined,
      closedBy: record.closed_by,
      status: record.status,
      expectedCash: record.expected_cash,
      actualCash: record.actual_cash,
      variance: record.variance
    };
  }

  /**
   * Map database record to CashTransaction
   */
  private mapToTransaction(record: any): CashTransaction {
    return {
      id: record.id,
      sessionId: record.session_id,
      type: record.type,
      amount: record.amount,
      description: record.description,
      reference: record.reference,
      timestamp: new Date(record.timestamp),
      createdBy: record.created_by
    };
  }
}

export const cashDrawerService = new CashDrawerService();
