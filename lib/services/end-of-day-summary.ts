// @ts-nocheck
/**
 * End-of-Day Summary Service
 * Total sales, cash collected, credit sales, expenses, and profit
 * 
 * Requirements: 8.8
 */

import { createClient } from '@/lib/supabase';

export interface EndOfDaySummary {
  date: Date;
  totalSales: number;
  cashSales: number;
  upiSales: number;
  cardSales: number;
  creditSales: number;
  totalExpenses: number;
  grossProfit: number;
  netProfit: number;
  transactionCount: number;
  averageTransactionValue: number;
  topSellingProducts: ProductSale[];
  paymentMethodBreakdown: PaymentMethodBreakdown;
}

export interface ProductSale {
  productName: string;
  quantitySold: number;
  revenue: number;
}

export interface PaymentMethodBreakdown {
  cash: { count: number; amount: number };
  upi: { count: number; amount: number };
  card: { count: number; amount: number };
  credit: { count: number; amount: number };
}

export class EndOfDaySummaryService {
  private supabase = createClient();

  /**
   * Generate end-of-day summary
   */
  async generateSummary(date?: Date): Promise<EndOfDaySummary> {
    const targetDate = date || new Date();
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    try {
      // Get invoices for the day
      const { data: invoices, error: invoicesError } = await this.supabase
        .from('invoices')
        .select(`
          id,
          total_amount,
          payment_method,
          payment_status,
          invoice_line_items (
            product_id,
            quantity,
            amount,
            products (name)
          )
        `)
        .gte('created_at', startOfDay.toISOString())
        .lte('created_at', endOfDay.toISOString());

      if (invoicesError) {
        throw invoicesError;
      }

      // Calculate sales by payment method
      let totalSales = 0;
      let cashSales = 0;
      let upiSales = 0;
      let cardSales = 0;
      let creditSales = 0;
      let transactionCount = 0;

      const paymentMethodBreakdown: PaymentMethodBreakdown = {
        cash: { count: 0, amount: 0 },
        upi: { count: 0, amount: 0 },
        card: { count: 0, amount: 0 },
        credit: { count: 0, amount: 0 }
      };

      const productSales = new Map<string, { quantity: number; revenue: number }>();

      (invoices || []).forEach(invoice => {
        totalSales += invoice.total_amount;
        transactionCount++;

        // Payment method breakdown
        switch (invoice.payment_method) {
          case 'CASH':
            cashSales += invoice.total_amount;
            paymentMethodBreakdown.cash.count++;
            paymentMethodBreakdown.cash.amount += invoice.total_amount;
            break;
          case 'UPI':
            upiSales += invoice.total_amount;
            paymentMethodBreakdown.upi.count++;
            paymentMethodBreakdown.upi.amount += invoice.total_amount;
            break;
          case 'CARD':
            cardSales += invoice.total_amount;
            paymentMethodBreakdown.card.count++;
            paymentMethodBreakdown.card.amount += invoice.total_amount;
            break;
          case 'CREDIT':
            creditSales += invoice.total_amount;
            paymentMethodBreakdown.credit.count++;
            paymentMethodBreakdown.credit.amount += invoice.total_amount;
            break;
        }

        // Product sales
        invoice.invoice_line_items?.forEach((item: any) => {
          const productName = item.products?.name || 'Unknown';
          const existing = productSales.get(productName) || { quantity: 0, revenue: 0 };
          productSales.set(productName, {
            quantity: existing.quantity + item.quantity,
            revenue: existing.revenue + item.amount
          });
        });
      });

      // Get expenses for the day
      const { data: expenses, error: expensesError } = await this.supabase
        .from('cash_drawer_transactions')
        .select('amount')
        .eq('type', 'EXPENSE')
        .gte('timestamp', startOfDay.toISOString())
        .lte('timestamp', endOfDay.toISOString());

      const totalExpenses = (expenses || []).reduce((sum, exp) => sum + exp.amount, 0);

      // Calculate profit (simplified - actual cost would need product purchase prices)
      const grossProfit = totalSales * 0.25; // Assuming 25% margin
      const netProfit = grossProfit - totalExpenses;

      // Top selling products
      const topSellingProducts: ProductSale[] = Array.from(productSales.entries())
        .map(([productName, data]) => ({
          productName,
          quantitySold: data.quantity,
          revenue: data.revenue
        }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10);

      const averageTransactionValue = transactionCount > 0 ? totalSales / transactionCount : 0;

      return {
        date: targetDate,
        totalSales,
        cashSales,
        upiSales,
        cardSales,
        creditSales,
        totalExpenses,
        grossProfit,
        netProfit,
        transactionCount,
        averageTransactionValue,
        topSellingProducts,
        paymentMethodBreakdown
      };
    } catch (error) {
      console.error('Error generating end-of-day summary:', error);
      throw error;
    }
  }

  /**
   * Save end-of-day summary
   */
  async saveSummary(summary: EndOfDaySummary): Promise<string> {
    try {
      const user = await this.supabase.auth.getUser();

      const { data, error } = await this.supabase
        .from('end_of_day_summaries')
        .insert({
          date: summary.date.toISOString(),
          total_sales: summary.totalSales,
          cash_sales: summary.cashSales,
          upi_sales: summary.upiSales,
          card_sales: summary.cardSales,
          credit_sales: summary.creditSales,
          total_expenses: summary.totalExpenses,
          gross_profit: summary.grossProfit,
          net_profit: summary.netProfit,
          transaction_count: summary.transactionCount,
          average_transaction_value: summary.averageTransactionValue,
          top_selling_products: summary.topSellingProducts,
          payment_method_breakdown: summary.paymentMethodBreakdown,
          created_by: user.data.user?.id
        })
        .select('id')
        .single();

      if (error || !data) {
        throw new Error('Failed to save summary');
      }

      return data.id;
    } catch (error) {
      console.error('Error saving end-of-day summary:', error);
      throw error;
    }
  }

  /**
   * Get summary history
   */
  async getSummaryHistory(limit: number = 30): Promise<EndOfDaySummary[]> {
    try {
      const { data, error } = await this.supabase
        .from('end_of_day_summaries')
        .select('*')
        .order('date', { ascending: false })
        .limit(limit);

      if (error || !data) {
        return [];
      }

      return data.map(record => ({
        date: new Date(record.date),
        totalSales: record.total_sales,
        cashSales: record.cash_sales,
        upiSales: record.upi_sales,
        cardSales: record.card_sales,
        creditSales: record.credit_sales,
        totalExpenses: record.total_expenses,
        grossProfit: record.gross_profit,
        netProfit: record.net_profit,
        transactionCount: record.transaction_count,
        averageTransactionValue: record.average_transaction_value,
        topSellingProducts: record.top_selling_products || [],
        paymentMethodBreakdown: record.payment_method_breakdown || {
          cash: { count: 0, amount: 0 },
          upi: { count: 0, amount: 0 },
          card: { count: 0, amount: 0 },
          credit: { count: 0, amount: 0 }
        }
      }));
    } catch (error) {
      console.error('Error getting summary history:', error);
      return [];
    }
  }

  /**
   * Compare with previous day
   */
  async compareWithPreviousDay(date: Date): Promise<{
    current: EndOfDaySummary;
    previous: EndOfDaySummary;
    salesChange: number;
    profitChange: number;
  }> {
    const currentSummary = await this.generateSummary(date);
    
    const previousDate = new Date(date);
    previousDate.setDate(previousDate.getDate() - 1);
    const previousSummary = await this.generateSummary(previousDate);

    const salesChange = currentSummary.totalSales - previousSummary.totalSales;
    const profitChange = currentSummary.netProfit - previousSummary.netProfit;

    return {
      current: currentSummary,
      previous: previousSummary,
      salesChange,
      profitChange
    };
  }
}

export const endOfDaySummaryService = new EndOfDaySummaryService();
