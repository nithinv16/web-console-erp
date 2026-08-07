// @ts-nocheck
import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { SalesOrder, SalesOrderItem, SalesOrderStatus, Customer } from '@/types/erp'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'
import { InventoryService } from './inventory'

type SalesOrderRow = Database['public']['Tables']['sales_orders']['Row']
type SalesOrderInsert = Database['public']['Tables']['sales_orders']['Insert']
type SalesOrderUpdate = Database['public']['Tables']['sales_orders']['Update']
type SalesOrderItemRow = Database['public']['Tables']['sales_order_items']['Row']
type SalesOrderItemInsert = Database['public']['Tables']['sales_order_items']['Insert']

export interface CreateSalesOrderData {
  customer_id: string
  warehouse_id: string
  order_date: string
  delivery_date?: string
  shipping_address: {
    street: string
    city: string
    state: string
    postal_code: string
    country: string
  }
  items: Array<{
    product_id: string
    description?: string
    quantity: number
    unit_price: number
    discount_percentage?: number
    tax_rate: number
  }>
  notes?: string
}

export interface UpdateSalesOrderData {
  delivery_date?: string
  status?: SalesOrderStatus
  payment_status?: 'pending' | 'partial' | 'paid'
  notes?: string
}

export interface SalesOrderFilters {
  customer_id?: string
  warehouse_id?: string
  status?: SalesOrderStatus
  payment_status?: 'pending' | 'partial' | 'paid'
  start_date?: string
  end_date?: string
  search?: string
}

/**
 * Service for managing sales orders
 */
export class SalesOrderService extends BaseService<SalesOrderRow> {
  private inventoryService: InventoryService

  constructor(supabase: SupabaseClient) {
    super(supabase, 'sales_orders')
    this.inventoryService = new InventoryService(supabase)
  }

  /**
   * Generate next sales order number
   */
  private async generateSONumber(companyId: string): Promise<string> {
    try {
      const { data, error } = await this.supabase
        .from('sales_orders')
        .select('so_number')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single()

      if (error && error.code !== 'PGRST116') {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to generate SO number',
          { originalError: error }
        )
      }

      if (data?.so_number) {
        // Extract number from format SO-YYYYMMDD-XXXX
        const parts = data.so_number.split('-')
        if (parts.length === 3) {
          const lastNumber = parseInt(parts[2], 10)
          const today = new Date().toISOString().slice(0, 10).replace(/-/g, '')
          const dateFromLast = parts[1]

          if (dateFromLast === today) {
            // Same day, increment
            return `SO-${today}-${String(lastNumber + 1).padStart(4, '0')}`
          }
        }
      }

      // First order of the day or new day
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '')
      return `SO-${today}-0001`
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error generating SO number',
        { originalError: error }
      )
    }
  }

  /**
   * Check customer credit limit
   */
  private async checkCreditLimit(
    companyId: string,
    customerId: string,
    orderAmount: number
  ): Promise<void> {
    try {
      // Get customer details
      const { data: customer, error: customerError } = await this.supabase
        .from('customers')
        .select('credit_limit, status')
        .eq('id', customerId)
        .eq('company_id', companyId)
        .single()

      if (customerError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch customer details',
          { originalError: customerError }
        )
      }

      // Check if customer is blocked
      if (customer.status === 'blocked') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Customer account is blocked'
        )
      }

      // Check credit limit if set
      if (customer.credit_limit && customer.credit_limit > 0) {
        // Get total outstanding amount for customer
        const { data: orders, error: ordersError } = await this.supabase
          .from('sales_orders')
          .select('total_amount')
          .eq('company_id', companyId)
          .eq('customer_id', customerId)
          .in('payment_status', ['pending', 'partial'])

        if (ordersError) {
          throw new ApiError(
            ErrorCode.DATABASE_ERROR,
            'Failed to fetch customer orders',
            { originalError: ordersError }
          )
        }

        const outstandingAmount = (orders || []).reduce(
          (sum, order) => sum + (order.total_amount || 0),
          0
        )

        const totalExposure = outstandingAmount + orderAmount

        if (totalExposure > customer.credit_limit) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            'Order exceeds customer credit limit',
            {
              credit_limit: customer.credit_limit,
              outstanding: outstandingAmount,
              order_amount: orderAmount,
              total_exposure: totalExposure,
            }
          )
        }
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error checking credit limit',
        { originalError: error }
      )
    }
  }

  /**
   * Check inventory availability for order items
   */
  private async checkInventoryAvailability(
    companyId: string,
    warehouseId: string,
    items: Array<{ product_id: string; quantity: number }>
  ): Promise<void> {
    try {
      for (const item of items) {
        const available = await this.inventoryService.getAvailableQuantity(
          companyId,
          item.product_id,
          warehouseId
        )

        if (available < item.quantity) {
          // Get product name for better error message
          const { data: product } = await this.supabase
            .from('erp_products')
            .select('name, sku')
            .eq('id', item.product_id)
            .single()

          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `Insufficient inventory for product ${product?.name || item.product_id}`,
            {
              product_id: item.product_id,
              product_name: product?.name,
              sku: product?.sku,
              available,
              requested: item.quantity,
            }
          )
        }
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error checking inventory availability',
        { originalError: error }
      )
    }
  }

  /**
   * Reserve inventory for order items
   */
  private async reserveInventoryForOrder(
    companyId: string,
    warehouseId: string,
    items: Array<{ product_id: string; quantity: number }>
  ): Promise<void> {
    try {
      for (const item of items) {
        await this.inventoryService.reserveInventory(
          companyId,
          item.product_id,
          warehouseId,
          item.quantity
        )
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error reserving inventory',
        { originalError: error }
      )
    }
  }

  /**
   * Release inventory reservation for order items
   */
  private async releaseInventoryReservation(
    companyId: string,
    warehouseId: string,
    items: Array<{ product_id: string; quantity: number }>
  ): Promise<void> {
    try {
      for (const item of items) {
        await this.inventoryService.releaseReservedInventory(
          companyId,
          item.product_id,
          warehouseId,
          item.quantity
        )
      }
    } catch (error) {
      // Log error but don't throw - this is cleanup
      console.error('Error releasing inventory reservation:', error)
    }
  }

  /**
   * Calculate order totals
   */
  private calculateOrderTotals(
    items: Array<{
      quantity: number
      unit_price: number
      discount_percentage?: number
      tax_rate: number
    }>
  ): {
    subtotal: number
    discount_amount: number
    tax_amount: number
    total_amount: number
  } {
    let subtotal = 0
    let discount_amount = 0
    let tax_amount = 0

    for (const item of items) {
      const itemSubtotal = item.quantity * item.unit_price
      const itemDiscount = itemSubtotal * ((item.discount_percentage || 0) / 100)
      const itemTaxableAmount = itemSubtotal - itemDiscount
      const itemTax = itemTaxableAmount * (item.tax_rate / 100)

      subtotal += itemSubtotal
      discount_amount += itemDiscount
      tax_amount += itemTax
    }

    const total_amount = subtotal - discount_amount + tax_amount

    return {
      subtotal,
      discount_amount,
      tax_amount,
      total_amount,
    }
  }

  /**
   * Create a new sales order
   */
  async createSalesOrder(
    companyId: string,
    orderData: CreateSalesOrderData,
    userId: string
  ): Promise<SalesOrder> {
    try {
      // Validate items
      if (!orderData.items || orderData.items.length === 0) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Sales order must have at least one item'
        )
      }

      // Calculate totals
      const totals = this.calculateOrderTotals(orderData.items)

      // Check credit limit
      await this.checkCreditLimit(companyId, orderData.customer_id, totals.total_amount)

      // Check inventory availability
      await this.checkInventoryAvailability(
        companyId,
        orderData.warehouse_id,
        orderData.items.map(item => ({
          product_id: item.product_id,
          quantity: item.quantity,
        }))
      )

      // Generate SO number
      const soNumber = await this.generateSONumber(companyId)

      // Create sales order
      const { data: salesOrder, error: orderError } = await this.supabase
        .from('sales_orders')
        .insert({
          company_id: companyId,
          so_number: soNumber,
          customer_id: orderData.customer_id,
          warehouse_id: orderData.warehouse_id,
          order_date: orderData.order_date,
          delivery_date: orderData.delivery_date,
          status: 'draft',
          subtotal: totals.subtotal,
          discount_amount: totals.discount_amount,
          tax_amount: totals.tax_amount,
          total_amount: totals.total_amount,
          payment_status: 'pending',
          shipping_address: orderData.shipping_address,
          notes: orderData.notes,
          created_by: userId,
        } as SalesOrderInsert)
        .select()
        .single()

      if (orderError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create sales order',
          { originalError: orderError }
        )
      }

      // Create order items
      const orderItems = orderData.items.map(item => {
        const itemSubtotal = item.quantity * item.unit_price
        const itemDiscount = itemSubtotal * ((item.discount_percentage || 0) / 100)
        const itemTaxableAmount = itemSubtotal - itemDiscount
        const itemTax = itemTaxableAmount * (item.tax_rate / 100)
        const itemTotal = itemTaxableAmount + itemTax

        return {
          sales_order_id: salesOrder.id,
          product_id: item.product_id,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          discount_percentage: item.discount_percentage || 0,
          discount_amount: itemDiscount,
          tax_rate: item.tax_rate,
          tax_amount: itemTax,
          total_amount: itemTotal,
          shipped_quantity: 0,
        } as SalesOrderItemInsert
      })

      const { data: items, error: itemsError } = await this.supabase
        .from('sales_order_items')
        .insert(orderItems)
        .select()

      if (itemsError) {
        // Rollback: delete the sales order
        await this.supabase
          .from('sales_orders')
          .delete()
          .eq('id', salesOrder.id)

        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create sales order items',
          { originalError: itemsError }
        )
      }

      return {
        ...salesOrder,
        items: items as SalesOrderItem[],
      } as SalesOrder
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error creating sales order',
        { originalError: error }
      )
    }
  }

  /**
   * Confirm a sales order (reserve inventory)
   */
  async confirmSalesOrder(
    companyId: string,
    orderId: string,
    userId: string
  ): Promise<SalesOrder> {
    try {
      // Get sales order with items
      const salesOrder = await this.getSalesOrderById(companyId, orderId)

      if (!salesOrder) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Sales order not found')
      }

      if (salesOrder.status !== 'draft') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only draft orders can be confirmed'
        )
      }

      // Check inventory availability again
      await this.checkInventoryAvailability(
        companyId,
        salesOrder.warehouse_id,
        salesOrder.items.map(item => ({
          product_id: item.product_id,
          quantity: item.quantity,
        }))
      )

      // Reserve inventory
      await this.reserveInventoryForOrder(
        companyId,
        salesOrder.warehouse_id,
        salesOrder.items.map(item => ({
          product_id: item.product_id,
          quantity: item.quantity,
        }))
      )

      // Update order status
      const { data: updatedOrder, error: updateError } = await this.supabase
        .from('sales_orders')
        .update({
          status: 'confirmed',
          updated_at: new Date().toISOString(),
        } as SalesOrderUpdate)
        .eq('id', orderId)
        .eq('company_id', companyId)
        .select()
        .single()

      if (updateError) {
        // Rollback: release inventory
        await this.releaseInventoryReservation(
          companyId,
          salesOrder.warehouse_id,
          salesOrder.items.map(item => ({
            product_id: item.product_id,
            quantity: item.quantity,
          }))
        )

        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to confirm sales order',
          { originalError: updateError }
        )
      }

      return {
        ...updatedOrder,
        items: salesOrder.items,
      } as SalesOrder
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error confirming sales order',
        { originalError: error }
      )
    }
  }

  /**
   * Cancel a sales order (release inventory)
   */
  async cancelSalesOrder(
    companyId: string,
    orderId: string,
    userId: string
  ): Promise<SalesOrder> {
    try {
      // Get sales order with items
      const salesOrder = await this.getSalesOrderById(companyId, orderId)

      if (!salesOrder) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Sales order not found')
      }

      if (salesOrder.status === 'cancelled') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Order is already cancelled'
        )
      }

      if (['shipped', 'delivered'].includes(salesOrder.status)) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Cannot cancel shipped or delivered orders'
        )
      }

      // Release inventory if order was confirmed
      if (['confirmed', 'picking', 'packed'].includes(salesOrder.status)) {
        await this.releaseInventoryReservation(
          companyId,
          salesOrder.warehouse_id,
          salesOrder.items.map(item => ({
            product_id: item.product_id,
            quantity: item.quantity,
          }))
        )
      }

      // Update order status
      const { data: updatedOrder, error: updateError } = await this.supabase
        .from('sales_orders')
        .update({
          status: 'cancelled',
          updated_at: new Date().toISOString(),
        } as SalesOrderUpdate)
        .eq('id', orderId)
        .eq('company_id', companyId)
        .select()
        .single()

      if (updateError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to cancel sales order',
          { originalError: updateError }
        )
      }

      return {
        ...updatedOrder,
        items: salesOrder.items,
      } as SalesOrder
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error cancelling sales order',
        { originalError: error }
      )
    }
  }

  /**
   * Get sales order by ID
   */
  async getSalesOrderById(
    companyId: string,
    orderId: string
  ): Promise<SalesOrder | null> {
    try {
      const { data: order, error: orderError } = await this.supabase
        .from('sales_orders')
        .select('*')
        .eq('id', orderId)
        .eq('company_id', companyId)
        .single()

      if (orderError) {
        if (orderError.code === 'PGRST116') {
          return null
        }
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales order',
          { originalError: orderError }
        )
      }

      // Get order items
      const { data: items, error: itemsError } = await this.supabase
        .from('sales_order_items')
        .select('*')
        .eq('sales_order_id', orderId)

      if (itemsError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales order items',
          { originalError: itemsError }
        )
      }

      return {
        ...order,
        items: items as SalesOrderItem[],
      } as SalesOrder
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching sales order',
        { originalError: error }
      )
    }
  }

  /**
   * Get sales orders with filters
   */
  async getSalesOrders(
    companyId: string,
    filters?: SalesOrderFilters,
    options?: {
      limit?: number
      offset?: number
    }
  ): Promise<{ orders: SalesOrder[]; total: number }> {
    try {
      let query = this.supabase
        .from('sales_orders')
        .select(`
          *,
          customer:customers(id, name, customer_code),
          warehouse:warehouses(id, name, code)
        `, { count: 'exact' })
        .eq('company_id', companyId)

      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id)
      }

      if (filters?.warehouse_id) {
        query = query.eq('warehouse_id', filters.warehouse_id)
      }

      if (filters?.status) {
        query = query.eq('status', filters.status)
      }

      if (filters?.payment_status) {
        query = query.eq('payment_status', filters.payment_status)
      }

      if (filters?.start_date) {
        query = query.gte('order_date', filters.start_date)
      }

      if (filters?.end_date) {
        query = query.lte('order_date', filters.end_date)
      }

      if (filters?.search) {
        query = query.or(`so_number.ilike.%${filters.search}%`)
      }

      query = query.order('created_at', { ascending: false })

      if (options?.limit) {
        query = query.limit(options.limit)
      }

      if (options?.offset) {
        query = query.range(
          options.offset,
          options.offset + (options.limit || 10) - 1
        )
      }

      const { data, error, count } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales orders',
          { originalError: error }
        )
      }

      // Get items for each order
      const ordersWithItems = await Promise.all(
        (data || []).map(async (order: any) => {
          const { data: items } = await this.supabase
            .from('sales_order_items')
            .select('*')
            .eq('sales_order_id', order.id)

          return {
            ...order,
            items: items || [],
          }
        })
      )

      return {
        orders: ordersWithItems as SalesOrder[],
        total: count || 0,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching sales orders',
        { originalError: error }
      )
    }
  }

  /**
   * Update sales order
   */
  async updateSalesOrder(
    companyId: string,
    orderId: string,
    updateData: UpdateSalesOrderData,
    userId: string
  ): Promise<SalesOrder> {
    try {
      const { data: updatedOrder, error: updateError } = await this.supabase
        .from('sales_orders')
        .update({
          ...updateData,
          updated_at: new Date().toISOString(),
        } as SalesOrderUpdate)
        .eq('id', orderId)
        .eq('company_id', companyId)
        .select()
        .single()

      if (updateError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to update sales order',
          { originalError: updateError }
        )
      }

      // Get order items
      const { data: items } = await this.supabase
        .from('sales_order_items')
        .select('*')
        .eq('sales_order_id', orderId)

      return {
        ...updatedOrder,
        items: items || [],
      } as SalesOrder
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error updating sales order',
        { originalError: error }
      )
    }
  }

  /**
   * Get sales order statistics
   */
  async getSalesOrderStats(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
    }
  ): Promise<{
    total_orders: number
    total_value: number
    by_status: Record<SalesOrderStatus, number>
    by_payment_status: Record<string, number>
  }> {
    try {
      let query = this.supabase
        .from('sales_orders')
        .select('status, payment_status, total_amount')
        .eq('company_id', companyId)

      if (filters?.start_date) {
        query = query.gte('order_date', filters.start_date)
      }

      if (filters?.end_date) {
        query = query.lte('order_date', filters.end_date)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales order statistics',
          { originalError: error }
        )
      }

      const stats = {
        total_orders: data?.length || 0,
        total_value: (data || []).reduce((sum, order) => sum + (order.total_amount || 0), 0),
        by_status: {} as Record<SalesOrderStatus, number>,
        by_payment_status: {} as Record<string, number>,
      }

      // Count by status
      for (const order of data || []) {
        stats.by_status[order.status as SalesOrderStatus] =
          (stats.by_status[order.status as SalesOrderStatus] || 0) + 1
        stats.by_payment_status[order.payment_status] =
          (stats.by_payment_status[order.payment_status] || 0) + 1
      }

      return stats
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching sales order statistics',
        { originalError: error }
      )
    }
  }
}
