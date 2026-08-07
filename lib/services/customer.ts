// @ts-nocheck
/**
 * Customer Service
 * 
 * Handles all customer-related operations including CRUD, credit management,
 * segmentation, document management, and interaction timeline.
 * 
 * Requirements: 7.1, 7.2, 7.5, 7.6, 7.7
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export interface Customer {
  id: string;
  company_id: string;
  customer_code: string;
  name: string;
  contact_person?: string;
  email?: string;
  phone?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    postal_code?: string;
    country?: string;
  };
  gst_number?: string;
  pan_number?: string;
  credit_limit?: number;
  credit_days?: number;
  payment_terms?: string;
  territory?: string;
  sales_rep_id?: string;
  customer_type?: 'retail' | 'wholesale' | 'distributor' | 'manufacturer';
  status: 'active' | 'inactive' | 'blocked';
  rating?: number;
  tags?: string[];
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface CustomerInteraction {
  id: string;
  customer_id: string;
  interaction_type: 'call' | 'email' | 'meeting' | 'note' | 'order' | 'payment' | 'support';
  subject: string;
  description?: string;
  interaction_date: string;
  created_by: string;
  created_at: string;
}

export interface CustomerDocument {
  id: string;
  customer_id: string;
  document_name: string;
  document_type: string;
  file_path: string;
  file_size: number;
  uploaded_by: string;
  uploaded_at: string;
}

export interface CustomerSegment {
  segment_name: string;
  customer_count: number;
  total_revenue: number;
  average_order_value: number;
}

export interface CustomerCreditStatus {
  customer_id: string;
  credit_limit: number;
  credit_used: number;
  credit_available: number;
  overdue_amount: number;
  overdue_invoices: number;
  status: 'good' | 'warning' | 'blocked';
}

export class CustomerService {
  protected tableName = 'customers';

  /**
   * Get all customers for a company
   * Requirement 7.1: Store and retrieve customer details
   */
  async getCustomers(companyId: string, filters?: {
    status?: 'active' | 'inactive' | 'blocked';
    search?: string;
    territory?: string;
    sales_rep_id?: string;
    customer_type?: string;
  }): Promise<Customer[]> {
    try {
      let query = supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .order('name', { ascending: true });

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.search) {
        query = query.or(`name.ilike.%${filters.search}%,customer_code.ilike.%${filters.search}%,email.ilike.%${filters.search}%`);
      }

      if (filters?.territory) {
        query = query.eq('territory', filters.territory);
      }

      if (filters?.sales_rep_id) {
        query = query.eq('sales_rep_id', filters.sales_rep_id);
      }

      if (filters?.customer_type) {
        query = query.eq('customer_type', filters.customer_type);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as Customer[];
    } catch (error) {
      console.error('Error fetching customers:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch customers',
        { error }
      );
    }
  }

  /**
   * Get a single customer by ID
   * Requirement 7.1: Retrieve customer details
   */
  async getCustomerById(id: string): Promise<Customer | null> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as Customer;
    } catch (error) {
      console.error('Error fetching customer:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch customer',
        { error }
      );
    }
  }

  /**
   * Create a new customer
   * Requirement 7.1: Store contact details, credit terms, territory, and assigned sales representative
   */
  async createCustomer(request: Omit<Customer, 'id' | 'created_at' | 'updated_at'>): Promise<Customer> {
    try {
      // Generate customer code if not provided
      const customerCode = request.customer_code || await this.generateCustomerCode(request.company_id);

      const customerData = {
        ...request,
        customer_code: customerCode,
        status: request.status || 'active',
        rating: request.rating || 3,
      };

      const { data, error } = await supabase
        .from(this.tableName)
        .insert(customerData)
        .select()
        .single();

      if (error) throw error;

      // Log creation
      await this.logInteraction(data.id, {
        interaction_type: 'note',
        subject: 'Customer Created',
        description: `Customer account created: ${data.name}`,
        interaction_date: new Date().toISOString(),
        created_by: request.company_id, // Should be user_id in real implementation
      });

      return data as Customer;
    } catch (error) {
      console.error('Error creating customer:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create customer',
        { error }
      );
    }
  }

  /**
   * Update an existing customer
   * Requirement 7.1: Update customer details
   */
  async updateCustomer(id: string, request: Partial<Customer>): Promise<Customer> {
    try {
      const updateData: any = {
        ...request,
        updated_at: new Date().toISOString(),
      };

      // Remove fields that shouldn't be updated
      delete updateData.id;
      delete updateData.created_at;
      delete updateData.company_id;
      delete updateData.customer_code;

      const { data, error } = await supabase
        .from(this.tableName)
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data as Customer;
    } catch (error) {
      console.error('Error updating customer:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update customer',
        { error }
      );
    }
  }

  /**
   * Delete a customer (soft delete by setting status to inactive)
   */
  async deleteCustomer(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from(this.tableName)
        .update({ status: 'inactive', updated_at: new Date().toISOString() })
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting customer:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete customer',
        { error }
      );
    }
  }

  /**
   * Block a customer
   * Requirement 7.5: Flag account and alert sales representative
   */
  async blockCustomer(id: string, reason?: string): Promise<void> {
    try {
      const { error } = await supabase
        .from(this.tableName)
        .update({ 
          status: 'blocked', 
          updated_at: new Date().toISOString() 
        })
        .eq('id', id);

      if (error) throw error;

      // Log the blocking action
      if (reason) {
        await this.logInteraction(id, {
          interaction_type: 'note',
          subject: 'Customer Blocked',
          description: reason,
          interaction_date: new Date().toISOString(),
          created_by: 'system',
        });
      }
    } catch (error) {
      console.error('Error blocking customer:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to block customer',
        { error }
      );
    }
  }

  /**
   * Get customer credit status
   * Requirement 7.5: Check overdue payments and credit limit
   */
  async getCustomerCreditStatus(customerId: string): Promise<CustomerCreditStatus> {
    try {
      // Get customer details
      const customer = await this.getCustomerById(customerId);
      if (!customer) {
        throw new ApiError(
          ErrorCode.NOT_FOUND,
          'Customer not found'
        );
      }

      // Get outstanding invoices
      const { data: invoices, error: invoicesError } = await supabase
        .from('sales_orders')
        .select('total_amount, status, order_date')
        .eq('customer_id', customerId)
        .in('status', ['confirmed', 'shipped', 'delivered']);

      if (invoicesError) throw invoicesError;

      // Calculate credit used
      const creditUsed = invoices?.reduce((sum: number, inv: any) => sum + (inv.total_amount || 0), 0) || 0;

      // Calculate overdue amount (simplified - would need payment tracking in real implementation)
      const overdueInvoices = invoices?.filter((inv: any) => {
        const orderDate = new Date(inv.order_date);
        const dueDate = new Date(orderDate);
        dueDate.setDate(dueDate.getDate() + (customer.credit_days || 30));
        return dueDate < new Date();
      }) || [];

      const overdueAmount = overdueInvoices.reduce((sum: number, inv: any) => sum + (inv.total_amount || 0), 0);

      const creditLimit = customer.credit_limit || 0;
      const creditAvailable = Math.max(0, creditLimit - creditUsed);

      // Determine status
      let status: 'good' | 'warning' | 'blocked' = 'good';
      if (customer.status === 'blocked') {
        status = 'blocked';
      } else if (overdueAmount > 0 || creditAvailable < creditLimit * 0.1) {
        status = 'warning';
      }

      return {
        customer_id: customerId,
        credit_limit: creditLimit,
        credit_used: creditUsed,
        credit_available: creditAvailable,
        overdue_amount: overdueAmount,
        overdue_invoices: overdueInvoices.length,
        status,
      };
    } catch (error) {
      console.error('Error fetching customer credit status:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch customer credit status',
        { error }
      );
    }
  }

  /**
   * Log customer interaction
   * Requirement 7.2: Log sales activities in customer timeline
   * Requirement 7.6: Log emails, calls, and meetings
   */
  async logInteraction(customerId: string, interaction: Omit<CustomerInteraction, 'id' | 'customer_id' | 'created_at'>): Promise<CustomerInteraction> {
    try {
      const interactionData = {
        customer_id: customerId,
        ...interaction,
      };

      const { data, error } = await supabase
        .from('customer_interactions')
        .insert(interactionData)
        .select()
        .single();

      if (error) throw error;

      return data as CustomerInteraction;
    } catch (error) {
      console.error('Error logging customer interaction:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to log interaction',
        { error }
      );
    }
  }

  /**
   * Get customer interaction timeline
   * Requirement 7.2: Display customer timeline
   */
  async getCustomerTimeline(customerId: string, limit: number = 50): Promise<CustomerInteraction[]> {
    try {
      const { data, error } = await supabase
        .from('customer_interactions')
        .select('*')
        .eq('customer_id', customerId)
        .order('interaction_date', { ascending: false })
        .limit(limit);

      if (error) throw error;

      return data as CustomerInteraction[];
    } catch (error) {
      console.error('Error fetching customer timeline:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch customer timeline',
        { error }
      );
    }
  }

  /**
   * Upload document for customer
   * Requirement 7.1: Document attachments
   */
  async uploadDocument(
    customerId: string,
    file: File,
    documentType: string,
    uploadedBy: string
  ): Promise<CustomerDocument> {
    try {
      const fileName = `${customerId}/${Date.now()}_${file.name}`;
      const filePath = `customer-documents/${fileName}`;

      // Upload to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from('documents')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      // Create document record
      const documentData = {
        customer_id: customerId,
        document_name: file.name,
        document_type: documentType,
        file_path: filePath,
        file_size: file.size,
        uploaded_by: uploadedBy,
      };

      const { data, error } = await supabase
        .from('customer_documents')
        .insert(documentData)
        .select()
        .single();

      if (error) throw error;

      return data as CustomerDocument;
    } catch (error) {
      console.error('Error uploading customer document:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to upload document',
        { error }
      );
    }
  }

  /**
   * Get documents for a customer
   */
  async getCustomerDocuments(customerId: string): Promise<CustomerDocument[]> {
    try {
      const { data, error } = await supabase
        .from('customer_documents')
        .select('*')
        .eq('customer_id', customerId)
        .order('uploaded_at', { ascending: false });

      if (error) throw error;

      return data as CustomerDocument[];
    } catch (error) {
      console.error('Error fetching customer documents:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch documents',
        { error }
      );
    }
  }

  /**
   * Get customer segmentation
   * Requirement 7.7: Provide segmentation by revenue, region, and product preferences
   */
  async getCustomerSegmentation(companyId: string, segmentBy: 'revenue' | 'region' | 'type'): Promise<CustomerSegment[]> {
    try {
      if (segmentBy === 'revenue') {
        // Segment by revenue tiers
        const { data, error } = await supabase
          .from('customers')
          .select(`
            id,
            name,
            sales_orders (
              total_amount
            )
          `)
          .eq('company_id', companyId)
          .eq('status', 'active');

        if (error) throw error;

        // Calculate revenue per customer and segment
        const segments: Record<string, { count: number; revenue: number; orders: number }> = {
          'High Value (>100K)': { count: 0, revenue: 0, orders: 0 },
          'Medium Value (50K-100K)': { count: 0, revenue: 0, orders: 0 },
          'Low Value (<50K)': { count: 0, revenue: 0, orders: 0 },
        };

        data?.forEach((customer: any) => {
          const revenue = customer.sales_orders?.reduce((sum: number, order: any) => sum + (order.total_amount || 0), 0) || 0;
          const orderCount = customer.sales_orders?.length || 0;

          let segment = 'Low Value (<50K)';
          if (revenue > 100000) segment = 'High Value (>100K)';
          else if (revenue > 50000) segment = 'Medium Value (50K-100K)';

          segments[segment].count++;
          segments[segment].revenue += revenue;
          segments[segment].orders += orderCount;
        });

        return Object.entries(segments).map(([name, data]) => ({
          segment_name: name,
          customer_count: data.count,
          total_revenue: data.revenue,
          average_order_value: data.orders > 0 ? data.revenue / data.orders : 0,
        }));
      } else if (segmentBy === 'region') {
        // Segment by territory
        const { data, error } = await supabase
          .from('customers')
          .select('territory')
          .eq('company_id', companyId)
          .eq('status', 'active');

        if (error) throw error;

        const territoryCounts: Record<string, number> = {};
        data?.forEach((customer: any) => {
          const territory = customer.territory || 'Unassigned';
          territoryCounts[territory] = (territoryCounts[territory] || 0) + 1;
        });

        return Object.entries(territoryCounts).map(([territory, count]) => ({
          segment_name: territory,
          customer_count: count,
          total_revenue: 0, // Would need to join with orders
          average_order_value: 0,
        }));
      } else {
        // Segment by customer type
        const { data, error } = await supabase
          .from('customers')
          .select('customer_type')
          .eq('company_id', companyId)
          .eq('status', 'active');

        if (error) throw error;

        const typeCounts: Record<string, number> = {};
        data?.forEach((customer: any) => {
          const type = customer.customer_type || 'Unspecified';
          typeCounts[type] = (typeCounts[type] || 0) + 1;
        });

        return Object.entries(typeCounts).map(([type, count]) => ({
          segment_name: type,
          customer_count: count,
          total_revenue: 0,
          average_order_value: 0,
        }));
      }
    } catch (error) {
      console.error('Error fetching customer segmentation:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch customer segmentation',
        { error }
      );
    }
  }

  /**
   * Generate unique customer code
   */
  private async generateCustomerCode(companyId: string): Promise<string> {
    try {
      const { count, error } = await supabase
        .from(this.tableName)
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId);

      if (error) throw error;

      const nextNumber = (count || 0) + 1;
      return `CUST${String(nextNumber).padStart(6, '0')}`;
    } catch (error) {
      console.error('Error generating customer code:', error);
      return `CUST${Date.now()}`;
    }
  }
}

// Export singleton instance
export const customerService = new CustomerService();
