// @ts-nocheck
import { createClient } from '@/lib/supabase';

export interface DrillDownParams {
  level: number;
  filters: Record<string, any>;
  dateRange?: {
    start: Date;
    end: Date;
  };
}

export interface DashboardMetrics {
  totalSales: number;
  totalOrders: number;
  avgOrderValue: number;
  topCustomers: number;
  growth: {
    sales: number;
    orders: number;
    avgOrderValue: number;
  };
}

export interface CategoryData {
  name: string;
  value: number;
  orders: number;
  margin?: number;
  growth?: number;
}

export interface ProductData {
  id: string;
  name: string;
  sales: number;
  orders: number;
  margin: number;
  stock: number;
}

export interface TransactionData {
  id: string;
  date: Date;
  customer: string;
  customerId: string;
  quantity: number;
  amount: number;
  status: string;
  invoiceNumber: string;
}

export class InteractiveDashboardService {
  private supabase = createClient();

  /**
   * Get overview dashboard data (Level 0)
   */
  async getOverviewData(params: DrillDownParams): Promise<any> {
    const { dateRange } = params;

    // Get metrics
    const metrics = await this.getMetrics(dateRange);

    // Get sales by category
    const salesByCategory = await this.getSalesByCategory(dateRange);

    // Get monthly trend
    const monthlyTrend = await this.getMonthlyTrend(dateRange);

    // Get top customers
    const topCustomers = await this.getTopCustomers(dateRange);

    return {
      metrics,
      salesByCategory,
      monthlyTrend,
      topCustomers,
    };
  }

  /**
   * Get category drill-down data (Level 1)
   */
  async getCategoryData(params: DrillDownParams): Promise<any> {
    const { filters, dateRange } = params;
    const categoryId = filters.categoryId;

    // Get products in category
    const products = await this.getProductsByCategory(categoryId, dateRange);

    // Get category trend
    const categoryTrend = await this.getCategoryTrend(categoryId, dateRange);

    // Get top customers for category
    const topCustomers = await this.getTopCustomersForCategory(categoryId, dateRange);

    return {
      categoryName: filters.categoryName,
      products,
      categoryTrend,
      topCustomers,
    };
  }

  /**
   * Get product drill-down data (Level 2)
   */
  async getProductData(params: DrillDownParams): Promise<any> {
    const { filters, dateRange } = params;
    const productId = filters.productId;

    // Get transactions for product
    const transactions = await this.getProductTransactions(productId, dateRange);

    // Get product trend
    const productTrend = await this.getProductTrend(productId, dateRange);

    // Get customer distribution
    const customerDistribution = await this.getProductCustomerDistribution(
      productId,
      dateRange
    );

    return {
      productName: filters.productName,
      transactions,
      productTrend,
      customerDistribution,
    };
  }

  /**
   * Get transaction details (Level 3)
   */
  async getTransactionDetails(transactionId: string): Promise<any> {
    const { data: invoice, error } = await this.supabase
      .from('invoices')
      .select(
        `
        *,
        customer:customers(*),
        line_items:invoice_line_items(
          *,
          product:products(*)
        )
      `
      )
      .eq('id', transactionId)
      .single();

    if (error) throw error;

    return invoice;
  }

  // Private helper methods

  private async getMetrics(dateRange?: any): Promise<DashboardMetrics> {
    const { data, error } = await this.supabase.rpc('get_dashboard_metrics', {
      start_date: dateRange?.start,
      end_date: dateRange?.end,
    });

    if (error) throw error;

    return data;
  }

  private async getSalesByCategory(dateRange?: any): Promise<CategoryData[]> {
    const { data, error } = await this.supabase.rpc('get_sales_by_category', {
      start_date: dateRange?.start,
      end_date: dateRange?.end,
    });

    if (error) throw error;

    return data;
  }

  private async getMonthlyTrend(dateRange?: any): Promise<any[]> {
    const { data, error } = await this.supabase.rpc('get_monthly_sales_trend', {
      start_date: dateRange?.start,
      end_date: dateRange?.end,
    });

    if (error) throw error;

    return data;
  }

  private async getTopCustomers(dateRange?: any, limit: number = 10): Promise<any[]> {
    const { data, error } = await this.supabase.rpc('get_top_customers', {
      start_date: dateRange?.start,
      end_date: dateRange?.end,
      limit_count: limit,
    });

    if (error) throw error;

    return data;
  }

  private async getProductsByCategory(
    categoryId: string,
    dateRange?: any
  ): Promise<ProductData[]> {
    const { data, error } = await this.supabase.rpc('get_products_by_category', {
      category_id: categoryId,
      start_date: dateRange?.start,
      end_date: dateRange?.end,
    });

    if (error) throw error;

    return data;
  }

  private async getCategoryTrend(categoryId: string, dateRange?: any): Promise<any[]> {
    const { data, error } = await this.supabase.rpc('get_category_trend', {
      category_id: categoryId,
      start_date: dateRange?.start,
      end_date: dateRange?.end,
    });

    if (error) throw error;

    return data;
  }

  private async getTopCustomersForCategory(
    categoryId: string,
    dateRange?: any
  ): Promise<any[]> {
    const { data, error } = await this.supabase.rpc('get_top_customers_for_category', {
      category_id: categoryId,
      start_date: dateRange?.start,
      end_date: dateRange?.end,
    });

    if (error) throw error;

    return data;
  }

  private async getProductTransactions(
    productId: string,
    dateRange?: any
  ): Promise<TransactionData[]> {
    const { data, error } = await this.supabase
      .from('invoice_line_items')
      .select(
        `
        id,
        quantity,
        amount,
        invoice:invoices(
          id,
          invoice_number,
          invoice_date,
          status,
          customer:customers(
            id,
            name
          )
        )
      `
      )
      .eq('product_id', productId)
      .gte('invoice.invoice_date', dateRange?.start)
      .lte('invoice.invoice_date', dateRange?.end)
      .order('invoice.invoice_date', { ascending: false });

    if (error) throw error;

    return data.map((item: any) => ({
      id: item.id,
      date: item.invoice.invoice_date,
      customer: item.invoice.customer.name,
      customerId: item.invoice.customer.id,
      quantity: item.quantity,
      amount: item.amount,
      status: item.invoice.status,
      invoiceNumber: item.invoice.invoice_number,
    }));
  }

  private async getProductTrend(productId: string, dateRange?: any): Promise<any[]> {
    const { data, error } = await this.supabase.rpc('get_product_trend', {
      product_id: productId,
      start_date: dateRange?.start,
      end_date: dateRange?.end,
    });

    if (error) throw error;

    return data;
  }

  private async getProductCustomerDistribution(
    productId: string,
    dateRange?: any
  ): Promise<any[]> {
    const { data, error } = await this.supabase.rpc(
      'get_product_customer_distribution',
      {
        product_id: productId,
        start_date: dateRange?.start,
        end_date: dateRange?.end,
      }
    );

    if (error) throw error;

    return data;
  }
}

// Export singleton instance
export const interactiveDashboardService = new InteractiveDashboardService();
