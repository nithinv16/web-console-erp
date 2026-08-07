// @ts-nocheck
/**
 * Distributor Reports Service
 * 
 * Generates distributor-specific reports including:
 * - Scheme claim statements
 * - Credit note summaries
 * - Stock statements
 * 
 * @module services/distributor-reports
 */

import { supabase } from '@/lib/supabase';
import { BaseService } from './base';

export interface SchemeClaimStatement {
  scheme_id: string;
  scheme_name: string;
  period_from: string;
  period_to: string;
  total_sales: number;
  discount_claimed: number;
  claim_status: 'pending' | 'approved' | 'paid';
  items: Array<{
    product_id: string;
    product_name: string;
    quantity_sold: number;
    discount_amount: number;
  }>;
}

export interface CreditNoteSummary {
  period_from: string;
  period_to: string;
  total_credit_notes: number;
  total_amount: number;
  credit_notes: Array<{
    credit_note_number: string;
    date: string;
    customer_name: string;
    amount: number;
    reason: string;
    status: string;
  }>;
}

export interface StockStatement {
  as_of_date: string;
  warehouse_id?: string;
  warehouse_name?: string;
  items: Array<{
    product_id: string;
    product_name: string;
    sku: string;
    opening_stock: number;
    received: number;
    sold: number;
    returned: number;
    closing_stock: number;
    stock_value: number;
  }>;
  total_stock_value: number;
}

export class DistributorReportsService extends BaseService {
  /**
   * Generate scheme claim statement
   */
  async generateSchemeClaimStatement(
    distributorId: string,
    schemeId: string,
    periodFrom: string,
    periodTo: string
  ): Promise<SchemeClaimStatement> {
    try {
      // Get scheme details
      const { data: scheme, error: schemeError } = await supabase
        .from('schemes')
        .select('id, name')
        .eq('id', schemeId)
        .single();

      if (schemeError) throw this.handleError(schemeError);

      // Get scheme utilization for the period
      const { data: utilization, error: utilizationError } = await supabase
        .from('scheme_utilization')
        .select(`
          *,
          product:products(id, name)
        `)
        .eq('scheme_id', schemeId)
        .eq('customer_id', distributorId)
        .gte('utilized_at', periodFrom)
        .lte('utilized_at', periodTo);

      if (utilizationError) throw this.handleError(utilizationError);

      const items = utilization?.map(u => ({
        product_id: u.product_id,
        product_name: u.product?.name || '',
        quantity_sold: u.quantity,
        discount_amount: u.discount_amount,
      })) || [];

      const totalSales = items.reduce((sum, item) => sum + item.quantity_sold, 0);
      const discountClaimed = items.reduce((sum, item) => sum + item.discount_amount, 0);

      return {
        scheme_id: scheme.id,
        scheme_name: scheme.name,
        period_from: periodFrom,
        period_to: periodTo,
        total_sales: totalSales,
        discount_claimed: discountClaimed,
        claim_status: 'pending',
        items,
      };
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Generate credit note summary
   */
  async generateCreditNoteSummary(
    distributorId: string,
    periodFrom: string,
    periodTo: string
  ): Promise<CreditNoteSummary> {
    try {
      // Note: Assuming credit_notes table exists
      // In production, adjust based on actual schema
      const { data: creditNotes, error } = await supabase
        .from('credit_notes')
        .select(`
          *,
          customer:customers(name)
        `)
        .eq('distributor_id', distributorId)
        .gte('date', periodFrom)
        .lte('date', periodTo)
        .order('date', { ascending: false });

      if (error && error.code !== 'PGRST116') {
        throw this.handleError(error);
      }

      const notes = creditNotes?.map(cn => ({
        credit_note_number: cn.credit_note_number,
        date: cn.date,
        customer_name: cn.customer?.name || '',
        amount: cn.amount,
        reason: cn.reason || '',
        status: cn.status,
      })) || [];

      const totalAmount = notes.reduce((sum, note) => sum + note.amount, 0);

      return {
        period_from: periodFrom,
        period_to: periodTo,
        total_credit_notes: notes.length,
        total_amount: totalAmount,
        credit_notes: notes,
      };
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Generate stock statement
   */
  async generateStockStatement(
    distributorId: string,
    asOfDate: string,
    warehouseId?: string
  ): Promise<StockStatement> {
    try {
      let query = supabase
        .from('inventory')
        .select(`
          *,
          product:products(id, name, sku),
          warehouse:warehouses(id, name)
        `);

      if (warehouseId) {
        query = query.eq('warehouse_id', warehouseId);
      }

      const { data: inventory, error } = await query;

      if (error) throw this.handleError(error);

      // Calculate stock movements for the period
      // This is simplified - in production, calculate actual movements
      const items = inventory?.map(inv => ({
        product_id: inv.product_id,
        product_name: inv.product?.name || '',
        sku: inv.product?.sku || '',
        opening_stock: inv.quantity_available,
        received: 0,
        sold: 0,
        returned: 0,
        closing_stock: inv.quantity_available,
        stock_value: inv.quantity_available * (inv.product?.cost_price || 0),
      })) || [];

      const totalStockValue = items.reduce((sum, item) => sum + item.stock_value, 0);

      return {
        as_of_date: asOfDate,
        warehouse_id: warehouseId,
        warehouse_name: inventory?.[0]?.warehouse?.name,
        items,
        total_stock_value: totalStockValue,
      };
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Generate territory-wise sales report
   */
  async generateTerritorySalesReport(
    distributorId: string,
    periodFrom: string,
    periodTo: string
  ): Promise<Array<{
    territory: string;
    total_sales: number;
    total_orders: number;
    average_order_value: number;
  }>> {
    try {
      // This is a simplified version
      // In production, implement proper territory-wise aggregation
      const { data: routes, error } = await supabase
        .from('sales_routes')
        .select('territory')
        .not('territory', 'is', null);

      if (error) throw this.handleError(error);

      const territories = [...new Set(routes?.map(r => r.territory) || [])];

      return territories.map(territory => ({
        territory: territory || 'Unknown',
        total_sales: 0,
        total_orders: 0,
        average_order_value: 0,
      }));
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Generate retailer outstanding report
   */
  async generateRetailerOutstandingReport(
    distributorId: string
  ): Promise<Array<{
    retailer_id: string;
    retailer_name: string;
    total_outstanding: number;
    overdue_amount: number;
    days_overdue: number;
  }>> {
    try {
      // Get all customers (retailers) for this distributor
      const { data: invoices, error } = await supabase
        .from('invoices')
        .select(`
          *,
          customer:customers(id, name)
        `)
        .eq('status', 'unpaid')
        .order('due_date', { ascending: true });

      if (error) throw this.handleError(error);

      // Group by customer and calculate outstanding
      const customerMap = new Map<string, any>();

      invoices?.forEach(invoice => {
        const customerId = invoice.customer_id;
        if (!customerMap.has(customerId)) {
          customerMap.set(customerId, {
            retailer_id: customerId,
            retailer_name: invoice.customer?.name || '',
            total_outstanding: 0,
            overdue_amount: 0,
            days_overdue: 0,
          });
        }

        const customer = customerMap.get(customerId);
        customer.total_outstanding += invoice.total_amount;

        // Check if overdue
        const dueDate = new Date(invoice.due_date);
        const today = new Date();
        if (dueDate < today) {
          customer.overdue_amount += invoice.total_amount;
          const daysOverdue = Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
          customer.days_overdue = Math.max(customer.days_overdue, daysOverdue);
        }
      });

      return Array.from(customerMap.values());
    } catch (error) {
      throw this.handleError(error);
    }
  }
}

export const distributorReportsService = new DistributorReportsService();
