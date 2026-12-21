import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
/**
 * Purchase Order Service
 * 
 * Handles all purchase order operations including creation, approval workflow,
 * goods receipt, and supplier performance tracking.
 * 
 * Requirements: 4.1, 4.2, 4.8
 */

import { createClient } from '@/lib/api/client';
import { BaseService } from './base';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { nextDocumentNumber } from '@/lib/services/document-number';

const supabase = createClient();

export interface PurchaseOrder {
  id: string;
  company_id: string;
  po_number: string;
  supplier_id: string;
  warehouse_id: string;
  order_date: string;
  expected_delivery_date?: string;
  status: 'draft' | 'sent' | 'confirmed' | 'partial' | 'received' | 'cancelled';
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  notes?: string;
  terms_and_conditions?: string;
  created_by: string;
  approved_by?: string;
  approved_at?: string;
  sent_at?: string;
  created_at: string;
  updated_at: string;
}

export interface PurchaseOrderItem {
  id: string;
  purchase_order_id: string;
  product_id: string;
  description?: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  tax_amount: number;
  discount_percent: number;
  discount_amount: number;
  line_total: number;
  received_quantity: number;
  created_at: string;
  updated_at: string;
}

export interface CreatePurchaseOrderRequest {
  company_id: string;
  supplier_id: string;
  warehouse_id: string;
  order_date: string;
  expected_delivery_date?: string;
  items: Array<{
    product_id: string;
    description?: string;
    quantity: number;
    unit_price: number;
    tax_rate: number;
    discount_percent?: number;
  }>;
  notes?: string;
  terms_and_conditions?: string;
  created_by: string;
}

export interface UpdatePurchaseOrderRequest {
  supplier_id?: string;
  warehouse_id?: string;
  expected_delivery_date?: string;
  items?: Array<{
    id?: string;
    product_id: string;
    description?: string;
    quantity: number;
    unit_price: number;
    tax_rate: number;
    discount_percent?: number;
  }>;
  notes?: string;
  terms_and_conditions?: string;
}

export interface PurchaseOrderWithDetails extends PurchaseOrder {
  supplier?: any;
  warehouse?: any;
  items?: Array<PurchaseOrderItem & { product?: any }>;
  created_by_user?: any;
  approved_by_user?: any;
}

export class PurchaseOrderService extends BaseService {
  constructor() {
    super(supabase, 'purchase_orders');
  }

  /**
   * Get all purchase orders for a company
   * Requirement 4.8: Display status (draft, sent, confirmed, partial, received, cancelled)
   */
  async getPurchaseOrders(
    companyId: string,
    filters?: {
      status?: PurchaseOrder['status'];
      supplier_id?: string;
      warehouse_id?: string;
      from_date?: string;
      to_date?: string;
      search?: string;
    }
  ): Promise<PurchaseOrderWithDetails[]> {
    try {
      let query = supabase
        .from(this.tableName)
        .select(`
          *,
          supplier:suppliers(*),
          warehouse:warehouses(*),
          items:purchase_order_items(*, product:products(*)),
          created_by_user:profiles!purchase_orders_created_by_fkey(id, full_name, email),
          approved_by_user:profiles!purchase_orders_approved_by_fkey(id, full_name, email)
        `)
        .eq('company_id', companyId)
        .order('order_date', { ascending: false });

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.supplier_id) {
        query = query.eq('supplier_id', filters.supplier_id);
      }

      if (filters?.warehouse_id) {
        query = query.eq('warehouse_id', filters.warehouse_id);
      }

      if (filters?.from_date) {
        query = query.gte('order_date', filters.from_date);
      }

      if (filters?.to_date) {
        query = query.lte('order_date', filters.to_date);
      }

      if (filters?.search) {
        query = query.or(`po_number.ilike.%${sanitizePostgRestFilterValue(filters.search)}%,notes.ilike.%${sanitizePostgRestFilterValue(filters.search)}%`);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as PurchaseOrderWithDetails[];
    } catch (error) {
      console.error('Error fetching purchase orders:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch purchase orders',
        { error }
      );
    }
  }

  /**
   * Get a single purchase order by ID
   */
  async getPurchaseOrderById(id: string): Promise<PurchaseOrderWithDetails | null> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select(`
          *,
          supplier:suppliers(*),
          warehouse:warehouses(*),
          items:purchase_order_items(*, product:products(*)),
          created_by_user:profiles!purchase_orders_created_by_fkey(id, full_name, email),
          approved_by_user:profiles!purchase_orders_approved_by_fkey(id, full_name, email)
        `)
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as PurchaseOrderWithDetails;
    } catch (error) {
      console.error('Error fetching purchase order:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch purchase order',
        { error }
      );
    }
  }

  /**
   * Create a new purchase order
   * Requirement 4.1: Allow selection of supplier, warehouse, products, quantities, and prices
   * Requirement 4.2: Generate a unique PO number automatically
   */
  async createPurchaseOrder(request: CreatePurchaseOrderRequest): Promise<PurchaseOrder> {
    try {
      // Generate PO number
      const poNumber = await this.generatePONumber(request.company_id);

      // Calculate totals
      const { subtotal, taxAmount, discountAmount, totalAmount } = this.calculateTotals(request.items);

      // Create purchase order
      const poData = {
        company_id: request.company_id,
        po_number: poNumber,
        supplier_id: request.supplier_id,
        warehouse_id: request.warehouse_id,
        order_date: request.order_date,
        expected_delivery_date: request.expected_delivery_date,
        status: 'draft' as const,
        subtotal,
        tax_amount: taxAmount,
        discount_amount: discountAmount,
        total_amount: totalAmount,
        notes: request.notes,
        terms_and_conditions: request.terms_and_conditions,
        created_by: request.created_by,
      };

      const { data: po, error: poError } = await supabase
        .from(this.tableName)
        .insert(poData)
        .select()
        .single();

      if (poError) throw poError;

      // Create purchase order items
      const items = request.items.map(item => {
        const discountPercent = item.discount_percent || 0;
        const discountAmount = (item.quantity * item.unit_price * discountPercent) / 100;
        const subtotal = item.quantity * item.unit_price - discountAmount;
        const taxAmount = (subtotal * item.tax_rate) / 100;
        const lineTotal = subtotal + taxAmount;

        return {
          purchase_order_id: po.id,
          product_id: item.product_id,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          tax_rate: item.tax_rate,
          tax_amount: taxAmount,
          discount_percent: discountPercent,
          discount_amount: discountAmount,
          line_total: lineTotal,
          received_quantity: 0,
        };
      });

      const { error: itemsError } = await supabase
        .from('purchase_order_items')
        .insert(items);
      if (itemsError) {
        // No transactional erp_* command exists for purchase orders: remove the header so
        // a failed save does not leave an empty draft PO behind. (The allocated number is
        // not reused; numbering is gap-tolerant.)
        const { error: rollbackError } = await supabase
          .from(this.tableName)
          .delete()
          .eq('id', po.id);
        if (rollbackError) {
          console.error('Error rolling back purchase order header:', rollbackError);
        }
        throw itemsError;
      }
      return po as PurchaseOrder;
    } catch (error) {
      console.error('Error creating purchase order:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create purchase order',
        { error }
      );
    }
  }

  /**
   * Update an existing purchase order
   * Only draft orders can be updated
   */
  async updatePurchaseOrder(id: string, request: UpdatePurchaseOrderRequest): Promise<PurchaseOrder> {
    try {
      // Check if order is in draft status
      const existingPO = await this.getPurchaseOrderById(id);
      if (!existingPO) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Purchase order not found');
      }

      if (existingPO.status !== 'draft') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only draft purchase orders can be updated'
        );
      }

      // Update items if provided
      if (request.items) {
        // Delete existing items
        await supabase
          .from('purchase_order_items')
          .delete()
          .eq('purchase_order_id', id);

        // Calculate new totals
        const { subtotal, taxAmount, discountAmount, totalAmount } = this.calculateTotals(request.items);

        // Create new items
        const items = request.items.map(item => {
          const discountPercent = item.discount_percent || 0;
          const itemDiscountAmount = (item.quantity * item.unit_price * discountPercent) / 100;
          const itemSubtotal = item.quantity * item.unit_price - itemDiscountAmount;
          const itemTaxAmount = (itemSubtotal * item.tax_rate) / 100;
          const lineTotal = itemSubtotal + itemTaxAmount;

          return {
            purchase_order_id: id,
            product_id: item.product_id,
            description: item.description,
            quantity: item.quantity,
            unit_price: item.unit_price,
            tax_rate: item.tax_rate,
            tax_amount: itemTaxAmount,
            discount_percent: discountPercent,
            discount_amount: itemDiscountAmount,
            line_total: lineTotal,
            received_quantity: 0,
          };
        });

        await supabase.from('purchase_order_items').insert(items);

        // Update PO totals
        const { data, error } = await supabase
          .from(this.tableName)
          .update({
            ...request,
            subtotal,
            tax_amount: taxAmount,
            discount_amount: discountAmount,
            total_amount: totalAmount,
            updated_at: new Date().toISOString(),
          })
          .eq('id', id)
          .select()
          .single();

        if (error) throw error;
        return data as PurchaseOrder;
      } else {
        // Update only PO header
        const { data, error } = await supabase
          .from(this.tableName)
          .update({
            ...request,
            updated_at: new Date().toISOString(),
          })
          .eq('id', id)
          .select()
          .single();

        if (error) throw error;
        return data as PurchaseOrder;
      }
    } catch (error) {
      console.error('Error updating purchase order:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update purchase order',
        { error }
      );
    }
  }

  /**
   * Send purchase order to supplier
   * Requirement 4.4: Send PO to supplier via email
   */
  async sendPurchaseOrder(id: string, userId: string): Promise<PurchaseOrder> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .update({
          status: 'sent',
          sent_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      // TODO: Send email to supplier
      // This would integrate with an email service

      return data as PurchaseOrder;
    } catch (error) {
      console.error('Error sending purchase order:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to send purchase order',
        { error }
      );
    }
  }

  /**
   * Approve purchase order
   * Requirement 4.3: Route through approval workflow
   */
  async approvePurchaseOrder(id: string, approvedBy: string): Promise<PurchaseOrder> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .update({
          status: 'confirmed',
          approved_by: approvedBy,
          approved_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data as PurchaseOrder;
    } catch (error) {
      console.error('Error approving purchase order:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to approve purchase order',
        { error }
      );
    }
  }

  /**
   * Cancel purchase order
   */
  async cancelPurchaseOrder(id: string, reason?: string): Promise<PurchaseOrder> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .update({
          status: 'cancelled',
          notes: reason ? `Cancelled: ${reason}` : undefined,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data as PurchaseOrder;
    } catch (error) {
      console.error('Error cancelling purchase order:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to cancel purchase order',
        { error }
      );
    }
  }

  /**
   * Get purchase orders pending approval
   * Requirement 4.3: Approval workflow
   */
  async getPendingApprovals(companyId: string, approvalThreshold: number = 0): Promise<PurchaseOrderWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select(`
          *,
          supplier:suppliers(*),
          warehouse:warehouses(*),
          items:purchase_order_items(*, product:products(*)),
          created_by_user:profiles!purchase_orders_created_by_fkey(id, full_name, email)
        `)
        .eq('company_id', companyId)
        .eq('status', 'draft')
        .gte('total_amount', approvalThreshold)
        .order('order_date', { ascending: true });

      if (error) throw error;

      return data as PurchaseOrderWithDetails[];
    } catch (error) {
      console.error('Error fetching pending approvals:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch pending approvals',
        { error }
      );
    }
  }

  /**
   * Check if purchase order needs approval
   * Requirement 4.3: Route through approval workflow when exceeds threshold
   */
  needsApproval(totalAmount: number, approvalThreshold: number = 50000): boolean {
    return totalAmount >= approvalThreshold;
  }

  /**
   * Generate unique PO number
   * Requirement 4.2: Generate unique PO number automatically
   */
  private async generatePONumber(companyId: string): Promise<string> {
    // Atomic per-seller, per-financial-year sequence (erp_next_document_number).
    // company_id resolves to the seller (auth user) id in this deployment.
    return nextDocumentNumber(supabase, companyId, 'purchase_order', 'PO');
  }

  /**
   * Calculate order totals
   * Requirement 4.8: Tax calculation logic
   */
  private calculateTotals(items: Array<{
    quantity: number;
    unit_price: number;
    tax_rate: number;
    discount_percent?: number;
  }>): {
    subtotal: number;
    taxAmount: number;
    discountAmount: number;
    totalAmount: number;
  } {
    let subtotal = 0;
    let taxAmount = 0;
    let discountAmount = 0;

    items.forEach(item => {
      const itemSubtotal = item.quantity * item.unit_price;
      const itemDiscount = (itemSubtotal * (item.discount_percent || 0)) / 100;
      const itemSubtotalAfterDiscount = itemSubtotal - itemDiscount;
      const itemTax = (itemSubtotalAfterDiscount * item.tax_rate) / 100;

      subtotal += itemSubtotal;
      discountAmount += itemDiscount;
      taxAmount += itemTax;
    });

    const totalAmount = subtotal - discountAmount + taxAmount;

    return {
      subtotal,
      taxAmount,
      discountAmount,
      totalAmount,
    };
  }

  /**
   * Get purchase order statistics
   */
  async getPurchaseOrderStats(companyId: string, periodMonths: number = 12): Promise<{
    total_orders: number;
    total_value: number;
    pending_orders: number;
    pending_value: number;
    received_orders: number;
    received_value: number;
    cancelled_orders: number;
  }> {
    try {
      const periodStart = new Date();
      periodStart.setMonth(periodStart.getMonth() - periodMonths);

      const { data, error } = await supabase
        .from(this.tableName)
        .select('status, total_amount')
        .eq('company_id', companyId)
        .gte('order_date', periodStart.toISOString());

      if (error) throw error;

      const stats = {
        total_orders: data.length,
        total_value: data.reduce((sum: number, po: any) => sum + po.total_amount, 0),
        pending_orders: data.filter((po: any) => ['draft', 'sent', 'confirmed'].includes(po.status)).length,
        pending_value: data.filter((po: any) => ['draft', 'sent', 'confirmed'].includes(po.status))
          .reduce((sum: number, po: any) => sum + po.total_amount, 0),
        received_orders: data.filter((po: any) => po.status === 'received').length,
        received_value: data.filter((po: any) => po.status === 'received')
          .reduce((sum: number, po: any) => sum + po.total_amount, 0),
        cancelled_orders: data.filter((po: any) => po.status === 'cancelled').length,
      };

      return stats;
    } catch (error) {
      console.error('Error fetching purchase order stats:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch purchase order statistics',
        { error }
      );
    }
  }
}

// Export singleton instance
export const purchaseOrderService = new PurchaseOrderService();
