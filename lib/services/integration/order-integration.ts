// @ts-nocheck
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
/**
 * Order Integration Service
 * 
 * Connects ERP sales orders (sales_orders) with regular seller orders (orders)
 * Ensures data consistency and provides unified access to both
 */

import { SupabaseClient } from '@supabase/supabase-js'
import { Database } from '@/types/database'

type SalesOrder = Database['public']['Tables']['sales_orders']['Row']
type Order = Database['public']['Tables']['orders']['Row']

export interface UnifiedOrder {
  id: string
  order_number?: string
  so_number?: string
  customer_id?: string
  customer_name?: string
  order_date: string
  delivery_date?: string
  status: string
  total_amount: number
  subtotal?: number
  tax_amount?: number
  items_count?: number
  source: 'erp' | 'seller' | 'both'
  erp_order_id?: string
  seller_order_id?: string
  company_id?: string
  seller_id?: string
  created_at: string
  updated_at: string
}

export class OrderIntegrationService {
  constructor(private supabase: SupabaseClient<Database>) {}

  /**
   * Get unified orders - combines ERP sales orders and seller orders
   */
  async getUnifiedOrders(options: {
    companyId?: string
    sellerId?: string
    status?: string
    search?: string
    limit?: number
    offset?: number
  }): Promise<{ orders: UnifiedOrder[]; total: number }> {
    const { companyId, sellerId, status, search, limit = 100, offset = 0 } = options

    const unifiedOrders: UnifiedOrder[] = []
    const orderMap = new Map<string, UnifiedOrder>()

    // Fetch ERP sales orders
    if (companyId) {
      let erpQuery = this.supabase
        .from('sales_orders')
        .select('*, customer:customers(name)')
        .eq('company_id', companyId)

      if (status) {
        erpQuery = erpQuery.eq('status', status)
      }
      if (search) {
        erpQuery = erpQuery.or(`so_number.ilike.%${sanitizePostgRestFilterValue(search)}%,customer:customers(name).ilike.%${sanitizePostgRestFilterValue(search)}%`)
      }

      const { data: erpOrders, error: erpError } = await erpQuery
        .range(offset, offset + limit - 1)
        .order('created_at', { ascending: false })

      if (!erpError && erpOrders) {
        erpOrders.forEach(order => {
          const unified: UnifiedOrder = {
            id: order.id,
            so_number: order.so_number || undefined,
            customer_id: order.customer_id || undefined,
            customer_name: (order.customer as any)?.name || undefined,
            order_date: order.order_date,
            delivery_date: order.delivery_date || undefined,
            status: order.status,
            total_amount: order.total_amount || 0,
            subtotal: order.subtotal || undefined,
            tax_amount: order.tax_amount || undefined,
            source: 'erp',
            erp_order_id: order.id,
            company_id: order.company_id,
            created_at: order.created_at,
            updated_at: order.updated_at
          }
          orderMap.set(order.id, unified)
        })
      }
    }

    // Fetch seller orders
    if (sellerId) {
      let sellerQuery = this.supabase
        .from('orders')
        .select('*, user:profiles(business_details)')
        .eq('seller_id', sellerId)

      if (status) {
        sellerQuery = sellerQuery.eq('status', status)
      }
      if (search) {
        sellerQuery = sellerQuery.or(`order_number.ilike.%${sanitizePostgRestFilterValue(search)}%`)
      }

      const { data: sellerOrders, error: sellerError } = await sellerQuery
        .range(offset, offset + limit - 1)
        .order('created_at', { ascending: false })

      if (!sellerError && sellerOrders) {
        sellerOrders.forEach(order => {
          const customerName = (order.user as any)?.business_details?.shopName || 
                              (order.user as any)?.business_details?.ownerName || 
                              'Customer'

          const unified: UnifiedOrder = {
            id: order.id,
            order_number: order.order_number || undefined,
            customer_id: order.user_id || undefined,
            customer_name: customerName,
            order_date: order.created_at.split('T')[0],
            delivery_date: order.delivery_date || undefined,
            status: order.status,
            total_amount: order.total_amount || 0,
            source: 'seller',
            seller_order_id: order.id,
            seller_id: order.seller_id,
            created_at: order.created_at,
            updated_at: order.updated_at
          }
          orderMap.set(order.id, unified)
        })
      }
    }

    return {
      orders: Array.from(orderMap.values()),
      total: orderMap.size
    }
  }

  /**
   * Sync order from ERP to seller orders
   */
  async syncERPToSeller(erpOrderId: string, sellerId: string): Promise<string> {
    // Get ERP sales order with items
    const { data: erpOrder, error: erpError } = await this.supabase
      .from('sales_orders')
      .select('*, items:sales_order_items(*), customer:customers(*)')
      .eq('id', erpOrderId)
      .single()

    if (erpError || !erpOrder) {
      throw new Error(`ERP order not found: ${erpOrderId}`)
    }

    // Create seller order
    const orderData = {
      order_number: erpOrder.so_number || `SO-${erpOrder.id.substring(0, 8)}`,
      seller_id: sellerId,
      user_id: erpOrder.customer_id || null,
      status: this.mapERPStatusToSeller(erpOrder.status),
      total_amount: erpOrder.total_amount || 0,
      delivery_date: erpOrder.delivery_date || null,
      created_at: erpOrder.order_date || erpOrder.created_at,
      updated_at: new Date().toISOString()
    }

    const { data: newOrder, error: orderError } = await this.supabase
      .from('orders')
      .insert(orderData)
      .select()
      .single()

    if (orderError) throw orderError

    // Sync order items if needed
    if (erpOrder.items && Array.isArray(erpOrder.items) && erpOrder.items.length > 0) {
      // Note: This would require order_items table structure
      // Implementation depends on your order_items schema
    }

    return newOrder.id
  }

  /**
   * Map ERP order status to seller order status
   */
  private mapERPStatusToSeller(erpStatus: string): string {
    const statusMap: Record<string, string> = {
      'draft': 'pending',
      'confirmed': 'confirmed',
      'partial': 'processing',
      'shipped': 'shipped',
      'delivered': 'delivered',
      'cancelled': 'cancelled'
    }
    return statusMap[erpStatus] || erpStatus
  }
}

