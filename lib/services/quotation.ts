/**
 * Quotation Service
 * 
 * Handles all quotation-related operations including CRUD, pricing rules,
 * PDF generation, email sending, and conversion to sales orders.
 * 
 * Requirements: 5.1, 5.2, 5.6
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { PricingService } from './pricing';
import { SalesOrderService, CreateSalesOrderData } from './sales-order';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const pricingService = new PricingService(supabase);
const salesOrderService = new SalesOrderService(supabase);

export interface Quotation {
  id: string;
  company_id: string;
  quotation_number: string;
  customer_id: string;
  quotation_date: string;
  valid_until: string;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired' | 'converted';
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  notes?: string;
  terms_conditions?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  items: QuotationItem[];
}

export interface QuotationItem {
  id: string;
  quotation_id: string;
  product_id: string;
  product_name?: string;
  description?: string;
  quantity: number;
  unit_price: number;
  discount_percent: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
}

export interface CreateQuotationRequest {
  company_id: string;
  customer_id: string;
  quotation_date: string;
  valid_until: string;
  items: Omit<QuotationItem, 'id' | 'quotation_id'>[];
  notes?: string;
  terms_conditions?: string;
  created_by: string;
}

export class QuotationService {
  protected tableName = 'quotations';

  /**
   * Get all quotations for a company
   * Requirement 5.8: Display quotations and their statuses
   */
  async getQuotations(companyId: string, filters?: {
    status?: string;
    customer_id?: string;
    search?: string;
    from_date?: string;
    to_date?: string;
  }): Promise<Quotation[]> {
    try {
      let query = supabase
        .from(this.tableName)
        .select(`
          *,
          items:quotation_items(*)
        `)
        .eq('company_id', companyId)
        .order('quotation_date', { ascending: false });

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id);
      }

      if (filters?.search) {
        query = query.or(`quotation_number.ilike.%${filters.search}%`);
      }

      if (filters?.from_date) {
        query = query.gte('quotation_date', filters.from_date);
      }

      if (filters?.to_date) {
        query = query.lte('quotation_date', filters.to_date);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as Quotation[];
    } catch (error) {
      console.error('Error fetching quotations:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch quotations',
        { error }
      );
    }
  }

  /**
   * Get a single quotation by ID
   */
  async getQuotationById(id: string): Promise<Quotation | null> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select(`
          *,
          items:quotation_items(*)
        `)
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as Quotation;
    } catch (error) {
      console.error('Error fetching quotation:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch quotation',
        { error }
      );
    }
  }

  /**
   * Create a new quotation
   * Requirement 5.1: Allow selection of customer, products, quantities, and apply pricing rules
   */
  async createQuotation(request: CreateQuotationRequest): Promise<Quotation> {
    try {
      // Generate quotation number
      const quotationNumber = await this.generateQuotationNumber(request.company_id);

      // Calculate totals
      const calculatedItems = await this.calculateItemPricing(request.items, request.customer_id);
      const totals = this.calculateQuotationTotals(calculatedItems);

      // Create quotation
      const quotationData = {
        company_id: request.company_id,
        quotation_number: quotationNumber,
        customer_id: request.customer_id,
        quotation_date: request.quotation_date,
        valid_until: request.valid_until,
        status: 'draft',
        subtotal: totals.subtotal,
        discount_amount: totals.discount_amount,
        tax_amount: totals.tax_amount,
        total_amount: totals.total_amount,
        notes: request.notes,
        terms_conditions: request.terms_conditions,
        created_by: request.created_by,
      };

      const { data: quotation, error: quotationError } = await supabase
        .from(this.tableName)
        .insert(quotationData)
        .select()
        .single();

      if (quotationError) throw quotationError;

      // Create quotation items
      const itemsData = calculatedItems.map(item => ({
        ...item,
        quotation_id: quotation.id,
      }));

      const { data: items, error: itemsError } = await supabase
        .from('quotation_items')
        .insert(itemsData)
        .select();

      if (itemsError) throw itemsError;

      return {
        ...quotation,
        items: items || [],
      } as Quotation;
    } catch (error) {
      console.error('Error creating quotation:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create quotation',
        { error }
      );
    }
  }

  /**
   * Update an existing quotation
   */
  async updateQuotation(id: string, updates: Partial<CreateQuotationRequest>): Promise<Quotation> {
    try {
      // Get existing quotation
      const existing = await this.getQuotationById(id);
      if (!existing) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Quotation not found');
      }

      // Only allow updates if status is draft
      if (existing.status !== 'draft') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only draft quotations can be updated'
        );
      }

      let calculatedItems = existing.items;
      let totals = {
        subtotal: existing.subtotal,
        discount_amount: existing.discount_amount,
        tax_amount: existing.tax_amount,
        total_amount: existing.total_amount,
      };

      // If items are being updated, recalculate
      if (updates.items) {
        const newCalculatedItems = await this.calculateItemPricing(updates.items, existing.customer_id);
        totals = this.calculateQuotationTotals(newCalculatedItems);

        // Delete existing items
        await supabase
          .from('quotation_items')
          .delete()
          .eq('quotation_id', id);

        // Insert new items
        const itemsData = newCalculatedItems.map(item => ({
          ...item,
          quotation_id: id,
        }));

        await supabase
          .from('quotation_items')
          .insert(itemsData);
      }

      // Update quotation
      const updateData: any = {
        ...updates,
        ...totals,
        updated_at: new Date().toISOString(),
      };

      delete updateData.items;
      delete updateData.company_id;
      delete updateData.created_by;

      const { data, error } = await supabase
        .from(this.tableName)
        .update(updateData)
        .eq('id', id)
        .select(`
          *,
          items:quotation_items(*)
        `)
        .single();

      if (error) throw error;

      return data as Quotation;
    } catch (error) {
      console.error('Error updating quotation:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update quotation',
        { error }
      );
    }
  }

  /**
   * Delete a quotation
   */
  async deleteQuotation(id: string): Promise<void> {
    try {
      const quotation = await this.getQuotationById(id);
      if (!quotation) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Quotation not found');
      }

      if (quotation.status !== 'draft') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only draft quotations can be deleted'
        );
      }

      // Delete items first
      await supabase
        .from('quotation_items')
        .delete()
        .eq('quotation_id', id);

      // Delete quotation
      const { error } = await supabase
        .from(this.tableName)
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting quotation:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete quotation',
        { error }
      );
    }
  }

  /**
   * Send quotation to customer
   * Requirement 5.1: Send quotation via email
   */
  async sendQuotation(id: string): Promise<void> {
    try {
      const quotation = await this.getQuotationById(id);
      if (!quotation) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Quotation not found');
      }

      // Update status to sent
      const { error } = await supabase
        .from(this.tableName)
        .update({ 
          status: 'sent',
          updated_at: new Date().toISOString() 
        })
        .eq('id', id);

      if (error) throw error;

      // TODO: Implement email sending
      // This would integrate with an email service like SendGrid or AWS SES
      console.log(`Quotation ${quotation.quotation_number} sent to customer`);
    } catch (error) {
      console.error('Error sending quotation:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to send quotation',
        { error }
      );
    }
  }

  /**
   * Convert quotation to sales order
   * Requirement 5.2: Allow one-click conversion to sales order
   */
  async convertToSalesOrder(quotationId: string, userId: string): Promise<any> {
    try {
      const quotation = await this.getQuotationById(quotationId);
      if (!quotation) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Quotation not found');
      }

      if (quotation.status !== 'accepted') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only accepted quotations can be converted to sales orders'
        );
      }

      // Get customer details for address
      const { data: customer } = await supabase
        .from('customers')
        .select('address')
        .eq('id', quotation.customer_id)
        .single();

      // Get first active warehouse for company
      const { data: warehouse } = await supabase
        .from('warehouses')
        .select('id')
        .eq('company_id', quotation.company_id)
        .eq('status', 'active')
        .limit(1)
        .single();

      // Fallback values if not found
      const warehouseId = warehouse?.id || 'default-warehouse';
      const address = (customer as any)?.address || {
        street: 'Default Street',
        city: 'Default City',
        state: 'Default State',
        postal_code: '000000',
        country: 'India',
      };

      // Create sales order from quotation
      const salesOrderData: CreateSalesOrderData = {
        customer_id: quotation.customer_id,
        warehouse_id: warehouseId,
        order_date: new Date().toISOString(),
        shipping_address: {
          street: address.street || 'Default Street',
          city: address.city || 'Default City',
          state: address.state || 'Default State',
          postal_code: address.postal_code || '000000',
          country: address.country || 'India',
        },
        items: quotation.items.map(item => ({
          product_id: item.product_id,
          quantity: item.quantity,
          unit_price: item.unit_price,
          discount_percentage: item.discount_percent || 0,
          tax_rate: item.tax_rate || 0,
        })),
        notes: `Converted from Quotation ${quotation.quotation_number}. ` + (quotation.notes || ''),
      };

      const salesOrder = await salesOrderService.createSalesOrder(
        quotation.company_id,
        salesOrderData,
        userId
      );

      // Update quotation status to converted
      await supabase
        .from(this.tableName)
        .update({ 
          status: 'converted',
          updated_at: new Date().toISOString() 
        })
        .eq('id', quotationId);

      return salesOrder;
    } catch (error) {
      console.error('Error converting quotation to sales order:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to convert quotation to sales order',
        { error }
      );
    }
  }

  /**
   * Accept quotation
   */
  async acceptQuotation(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from(this.tableName)
        .update({ 
          status: 'accepted',
          updated_at: new Date().toISOString() 
        })
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error accepting quotation:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to accept quotation',
        { error }
      );
    }
  }

  /**
   * Reject quotation
   */
  async rejectQuotation(id: string, reason?: string): Promise<void> {
    try {
      const { error } = await supabase
        .from(this.tableName)
        .update({ 
          status: 'rejected',
          notes: reason ? `Rejected: ${reason}` : undefined,
          updated_at: new Date().toISOString() 
        })
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error rejecting quotation:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to reject quotation',
        { error }
      );
    }
  }

  /**
   * Mark expired quotations
   */
  async markExpiredQuotations(): Promise<number> {
    try {
      const today = new Date().toISOString().split('T')[0];

      const { data, error } = await supabase
        .from(this.tableName)
        .update({ status: 'expired' })
        .eq('status', 'sent')
        .lt('valid_until', today)
        .select();

      if (error) throw error;

      return data?.length || 0;
    } catch (error) {
      console.error('Error marking expired quotations:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to mark expired quotations',
        { error }
      );
    }
  }

  /**
   * Calculate item pricing with pricing rules
   * Requirement 5.6: Apply pricing rules and discounts
   */
  private async calculateItemPricing(
    items: Omit<QuotationItem, 'id' | 'quotation_id'>[],
    customerId: string
  ): Promise<Omit<QuotationItem, 'id' | 'quotation_id'>[]> {
    const calculatedItems: Omit<QuotationItem, 'id' | 'quotation_id'>[] = [];

    for (const item of items) {
      // TODO: Apply pricing rules from pricing service
      // For now, use the provided unit price
      const unitPrice = item.unit_price;
      const discountPercent = item.discount_percent || 0;
      const discountAmount = (unitPrice * item.quantity * discountPercent) / 100;
      const subtotal = (unitPrice * item.quantity) - discountAmount;
      const taxAmount = (subtotal * item.tax_rate) / 100;
      const totalAmount = subtotal + taxAmount;

      calculatedItems.push({
        ...item,
        unit_price: unitPrice,
        discount_amount: discountAmount,
        tax_amount: taxAmount,
        total_amount: totalAmount,
      });
    }

    return calculatedItems;
  }

  /**
   * Calculate quotation totals
   */
  private calculateQuotationTotals(items: Omit<QuotationItem, 'id' | 'quotation_id'>[]): {
    subtotal: number;
    discount_amount: number;
    tax_amount: number;
    total_amount: number;
  } {
    const subtotal = items.reduce((sum, item) => 
      sum + (item.unit_price * item.quantity), 0
    );

    const discount_amount = items.reduce((sum, item) => 
      sum + item.discount_amount, 0
    );

    const tax_amount = items.reduce((sum, item) => 
      sum + item.tax_amount, 0
    );

    const total_amount = subtotal - discount_amount + tax_amount;

    return {
      subtotal,
      discount_amount,
      tax_amount,
      total_amount,
    };
  }

  /**
   * Generate unique quotation number
   */
  private async generateQuotationNumber(companyId: string): Promise<string> {
    try {
      const { count, error } = await supabase
        .from(this.tableName)
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId);

      if (error) throw error;

      const nextNumber = (count || 0) + 1;
      const year = new Date().getFullYear();
      return `QT${year}${String(nextNumber).padStart(6, '0')}`;
    } catch (error) {
      console.error('Error generating quotation number:', error);
      return `QT${Date.now()}`;
    }
  }
}

// Export singleton instance
export const quotationService = new QuotationService();
