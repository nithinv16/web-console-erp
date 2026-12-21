// @ts-nocheck
/**
 * WhatsApp Daily Business Summary Service
 * 
 * Sends daily business summary to owner's WhatsApp:
 * - Daily sales summary
 * - Collections
 * - Pending orders
 * - Low stock alerts
 * 
 * Requirements: 15.6
 */

import { createClient } from '@/lib/supabase';
import { whatsappAPI } from './whatsapp-business-api';
import { dailySummaryTemplate, lowStockAlertTemplate } from './message-templates';

export interface DailySummaryRequest {
  companyId: string;
  ownerPhoneNumber: string;
  date?: string; // Defaults to today
}

export interface DailySummaryResult {
  success: boolean;
  message?: string;
  error?: string;
}

export class DailySummaryService {
  private supabase = createClient();

  /**
   * Send daily business summary
   */
  async sendDailySummary(request: DailySummaryRequest): Promise<DailySummaryResult> {
    try {
      const date = request.date || new Date().toISOString().split('T')[0];
      const summary = await this.generateSummary(request.companyId, date);

      // Format summary message
      const summaryMessage = this.formatSummaryMessage(summary, date);

      // Send via WhatsApp
      const result = await whatsappAPI.sendTextMessage(request.ownerPhoneNumber, summaryMessage);

      if (result.success) {
        // Send low stock alerts separately if any
        if (summary.lowStockItems.length > 0) {
          await this.sendLowStockAlerts(request.ownerPhoneNumber, summary.lowStockItems);
        }

        return {
          success: true,
          message: 'Daily summary sent successfully',
        };
      }

      return {
        success: false,
        error: result.error || 'Failed to send summary',
      };
    } catch (error) {
      console.error('Error sending daily summary:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Generate business summary for a day
   */
  private async generateSummary(companyId: string, date: string): Promise<BusinessSummary> {
    const startDate = `${date} 00:00:00`;
    const endDate = `${date} 23:59:59`;

    // Get sales summary
    const sales = await this.getSalesSummary(companyId, startDate, endDate);

    // Get collections summary
    const collections = await this.getCollectionsSummary(companyId, startDate, endDate);

    // Get pending orders count
    const pendingOrders = await this.getPendingOrdersCount(companyId);

    // Get low stock items
    const lowStockItems = await this.getLowStockItems(companyId);

    return {
      date,
      totalSales: sales.total,
      totalInvoices: sales.count,
      totalCollections: collections.total,
      pendingOrders,
      lowStockItems,
    };
  }

  /**
   * Get sales summary
   */
  private async getSalesSummary(
    companyId: string,
    startDate: string,
    endDate: string
  ): Promise<{ total: number; count: number }> {
    try {
      const { data, error } = await this.supabase
        .from('invoices')
        .select('total_amount')
        .eq('company_id', companyId)
        .gte('invoice_date', startDate)
        .lte('invoice_date', endDate)
        .eq('status', 'posted');

      if (error) throw error;

      const total = (data || []).reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
      return {
        total,
        count: data?.length || 0,
      };
    } catch (error) {
      console.error('Error getting sales summary:', error);
      return { total: 0, count: 0 };
    }
  }

  /**
   * Get collections summary
   */
  private async getCollectionsSummary(
    companyId: string,
    startDate: string,
    endDate: string
  ): Promise<{ total: number }> {
    try {
      const { data, error } = await this.supabase
        .from('payments')
        .select('amount')
        .eq('company_id', companyId)
        .gte('payment_date', startDate)
        .lte('payment_date', endDate)
        .eq('status', 'completed');

      if (error) throw error;

      const total = (data || []).reduce((sum, p) => sum + (p.amount || 0), 0);
      return { total };
    } catch (error) {
      console.error('Error getting collections summary:', error);
      return { total: 0 };
    }
  }

  /**
   * Get pending orders count
   */
  private async getPendingOrdersCount(companyId: string): Promise<number> {
    try {
      const { count, error } = await this.supabase
        .from('sales_orders')
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId)
        .in('status', ['pending', 'confirmed', 'processing']);

      if (error) throw error;
      return count || 0;
    } catch (error) {
      console.error('Error getting pending orders:', error);
      return 0;
    }
  }

  /**
   * Get low stock items
   */
  private async getLowStockItems(companyId: string): Promise<LowStockItem[]> {
    try {
      const { data, error } = await this.supabase
        .from('products')
        // Deployed columns only. `sku` and `reorder_level` do not exist on `products`,
        // so this select failed with 42703 and the low-stock summary never sent.
        // `stock_quantity` exists but is NULL in every row; `stock_available` is the
        // trigger-maintained rollup. `min_quantity` is the reorder threshold.
        .select('id, name, stock_available, min_quantity')
        .eq('company_id', companyId)
        .not('min_quantity', 'is', null);

      if (error) throw error;

      return (data || [])
        .filter(p => (p.stock_available || 0) <= (p.min_quantity || 0))
        .map(p => ({
          name: p.name,
          sku: p.sku,
          currentStock: p.stock_available || 0,
          reorderLevel: p.min_quantity || 0,
        }));
    } catch (error) {
      console.error('Error getting low stock items:', error);
      return [];
    }
  }

  /**
   * Format summary message
   */
  private formatSummaryMessage(summary: BusinessSummary, date: string): string {
    const dateFormatted = new Date(date).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    let message = `📊 *Daily Business Summary*\n\n`;
    message += `Date: ${dateFormatted}\n\n`;
    message += `💰 *Sales*\n`;
    message += `Total: ₹${summary.totalSales.toLocaleString('en-IN')}\n`;
    message += `Invoices: ${summary.totalInvoices}\n\n`;
    message += `💵 *Collections*\n`;
    message += `Total: ₹${summary.totalCollections.toLocaleString('en-IN')}\n\n`;
    message += `📋 *Pending Orders*\n`;
    message += `Count: ${summary.pendingOrders}\n\n`;

    if (summary.lowStockItems.length > 0) {
      message += `⚠️ *Low Stock Alert*\n`;
      message += `${summary.lowStockItems.length} items need attention\n`;
    }

    return message;
  }

  /**
   * Send low stock alerts
   */
  private async sendLowStockAlerts(phoneNumber: string, items: LowStockItem[]): Promise<void> {
    // Send first 5 items
    const topItems = items.slice(0, 5);

    for (const item of topItems) {
      const template = lowStockAlertTemplate(
        item.name,
        item.currentStock.toString(),
        item.reorderLevel.toString()
      );

      await whatsappAPI.sendTemplateMessage(phoneNumber, template);
    }

    // If more items, send summary
    if (items.length > 5) {
      const remaining = items.length - 5;
      await whatsappAPI.sendTextMessage(
        phoneNumber,
        `⚠️ ${remaining} more items are running low on stock. Check your dashboard for details.`
      );
    }
  }

  /**
   * Schedule daily summary (to be called by cron)
   */
  async scheduleDailySummaries(): Promise<void> {
    try {
      // Get all companies with WhatsApp enabled
      const { data: companies } = await this.supabase
        .from('companies')
        .select('id, name, owner_phone, whatsapp_enabled')
        .eq('whatsapp_enabled', true)
        .not('owner_phone', 'is', null);

      if (!companies) return;

      for (const company of companies) {
        if (company.owner_phone) {
          await this.sendDailySummary({
            companyId: company.id,
            ownerPhoneNumber: company.owner_phone,
          });
        }
      }
    } catch (error) {
      console.error('Error scheduling daily summaries:', error);
    }
  }
}

interface BusinessSummary {
  date: string;
  totalSales: number;
  totalInvoices: number;
  totalCollections: number;
  pendingOrders: number;
  lowStockItems: LowStockItem[];
}

interface LowStockItem {
  name: string;
  sku: string;
  currentStock: number;
  reorderLevel: number;
}

export const dailySummaryService = new DailySummaryService();

