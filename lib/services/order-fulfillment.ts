import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'
import { InventoryService } from './inventory'
import { callErpCommand } from './erp-rpc'
import { PickedItem } from '@/components/sales/PickingList'
import { PackingData } from '@/components/sales/PackingSlip'

type SalesOrderRow = Database['public']['Tables']['sales_orders']['Row']
type SalesOrderUpdate = Database['public']['Tables']['sales_orders']['Update']
type SalesOrderItemUpdate = Database['public']['Tables']['sales_order_items']['Update']

export interface ShipmentData {
  shipment_number: string
  carrier: string
  tracking_number: string
  shipment_date: string
  expected_delivery_date?: string
  notes?: string
}

export interface DeliveryNoteData {
  delivery_note_number: string
  delivered_by: string
  delivery_date: string
  received_by?: string
  notes?: string
}

/**
 * Service for managing order fulfillment operations
 */
export class OrderFulfillmentService extends BaseService<SalesOrderRow> {
  private inventoryService: InventoryService

  constructor(supabase: SupabaseClient) {
    super(supabase, 'sales_orders')
    this.inventoryService = new InventoryService(supabase)
  }

  /**
   * Start picking process for a sales order
   */
  async startPicking(
    companyId: string,
    orderId: string,
    userId: string
  ): Promise<void> {
    try {
      // Verify order is in confirmed status
      const { data: order, error: orderError } = await this.supabase
        .from('sales_orders')
        .select('status')
        .eq('id', orderId)
        .eq('company_id', companyId)
        .single()

      if (orderError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales order',
          { originalError: orderError }
        )
      }

      if (order.status !== 'confirmed') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only confirmed orders can be picked'
        )
      }

      // Update order status to picking
      const { error: updateError } = await this.supabase
        .from('sales_orders')
        .update({
          status: 'picking',
          updated_at: new Date().toISOString(),
        } as SalesOrderUpdate)
        .eq('id', orderId)
        .eq('company_id', companyId)

      if (updateError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to update order status',
          { originalError: updateError }
        )
      }

      // Log audit trail
      await this.logAudit(companyId, userId, 'start_picking', 'sales_order', orderId)
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error starting picking',
        { originalError: error }
      )
    }
  }

  /**
   * Complete picking process
   */
  async completePicking(
    companyId: string,
    orderId: string,
    pickedItems: PickedItem[],
    userId: string
  ): Promise<void> {
    try {
      // Verify order is in picking status
      const { data: order, error: orderError } = await this.supabase
        .from('sales_orders')
        .select('status, warehouse_id')
        .eq('id', orderId)
        .eq('company_id', companyId)
        .single()

      if (orderError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales order',
          { originalError: orderError }
        )
      }

      if (order.status !== 'picking') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Order must be in picking status'
        )
      }

      // Update shipped quantities for each item
      for (const pickedItem of pickedItems) {
        const { error: itemError } = await this.supabase
          .from('sales_order_items')
          .update({
            shipped_quantity: pickedItem.quantity_picked,
          } as SalesOrderItemUpdate)
          .eq('id', pickedItem.sales_order_item_id)

        if (itemError) {
          throw new ApiError(
            ErrorCode.DATABASE_ERROR,
            'Failed to update order item',
            { originalError: itemError }
          )
        }

        // Store batch/serial information if provided
        if (pickedItem.batch_number || pickedItem.serial_numbers) {
          // This would typically be stored in a separate picking_details table
          // For now, we'll skip this as the table doesn't exist yet
        }
      }

      // Update order status to packed
      const { error: updateError } = await this.supabase
        .from('sales_orders')
        .update({
          status: 'packed',
          updated_at: new Date().toISOString(),
        } as SalesOrderUpdate)
        .eq('id', orderId)
        .eq('company_id', companyId)

      if (updateError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to update order status',
          { originalError: updateError }
        )
      }

      // Log audit trail
      await this.logAudit(companyId, userId, 'complete_picking', 'sales_order', orderId, {
        picked_items: pickedItems.length,
      })
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error completing picking',
        { originalError: error }
      )
    }
  }

  /**
   * Complete packing process
   */
  async completePacking(
    companyId: string,
    orderId: string,
    packingData: PackingData,
    userId: string
  ): Promise<void> {
    try {
      // Verify order is in packed status
      const { data: order, error: orderError } = await this.supabase
        .from('sales_orders')
        .select('status')
        .eq('id', orderId)
        .eq('company_id', companyId)
        .single()

      if (orderError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales order',
          { originalError: orderError }
        )
      }

      if (order.status !== 'packed') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Order must be in packed status'
        )
      }

      // Store packing information
      // This would typically be stored in a separate packing_slips table
      // For now, we'll store it in the notes field or a JSON column

      // Log audit trail
      await this.logAudit(companyId, userId, 'complete_packing', 'sales_order', orderId, {
        packing_slip_number: packingData.packing_slip_number,
        number_of_boxes: packingData.number_of_boxes,
      })
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error completing packing',
        { originalError: error }
      )
    }
  }

  /**
   * Create shipment and update inventory
   */
  async createShipment(
    companyId: string,
    orderId: string,
    shipmentData: ShipmentData,
    userId: string
  ): Promise<void> {
    try {
      // Preferred path: consume the reservation, write the outbound ledger entries
      // and advance the status in one transaction. This also removes the ordering
      // hazard where shipping was rejected against the order's own reservation.
      const rpc = await callErpCommand(this.supabase, 'erp_ship_order', {
        p_seller_id: companyId,
        p_order_id: orderId,
        p_user_id: userId,
        p_carrier: shipmentData.carrier ?? null,
        p_tracking_number: shipmentData.tracking_number ?? null,
      })

      if (rpc.available) {
        await this.logAudit(companyId, userId, 'create_shipment', 'sales_order', orderId, {
          shipment_number: shipmentData.shipment_number,
          carrier: shipmentData.carrier,
          tracking_number: shipmentData.tracking_number,
        })
        return
      }

      // Fallback when the transactional migration is not applied.
      // Get order with items
      const { data: order, error: orderError } = await this.supabase
        .from('sales_orders')
        .select(`
          *,
          sales_order_items(*)
        `)
        .eq('id', orderId)
        .eq('company_id', companyId)
        .single()

      if (orderError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales order',
          { originalError: orderError }
        )
      }

      if (order.status !== 'packed') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only packed orders can be shipped'
        )
      }

      // Create inventory transactions for shipped items
      const items = order.sales_order_items as any[]
      for (const item of items) {
        if (item.shipped_quantity > 0) {
          // ORDER MATTERS: the reservation is released BEFORE the outbound movement.
          //
          // recordTransaction('out') checks `available_quantity`, which excludes
          // this order's own reservation. Recording first therefore made a fully
          // reserved order fail its own shipment with "Insufficient inventory"
          // whenever the reserved stock was the only stock on hand.
          await this.inventoryService.releaseReservedInventory(
            companyId,
            item.product_id,
            order.warehouse_id,
            item.shipped_quantity
          )

          try {
            // Create outbound inventory transaction
            await this.inventoryService.recordTransaction(
              companyId,
              {
                product_id: item.product_id,
                warehouse_id: order.warehouse_id,
                transaction_type: 'out',
                quantity: item.shipped_quantity,
                reference_type: 'sales_order',
                reference_id: orderId,
                notes: `Shipped via ${shipmentData.carrier} - Tracking: ${shipmentData.tracking_number}`,
              },
              userId
            )
          } catch (movementError) {
            // Re-apply the reservation so a failed movement does not silently free
            // stock that is still committed to this order.
            try {
              await this.inventoryService.reserveInventory(
                companyId,
                item.product_id,
                order.warehouse_id,
                item.shipped_quantity
              )
            } catch (reReserveError) {
              console.error(
                '[Fulfillment] Failed to restore reservation after shipment error',
                { orderId, productId: item.product_id, reReserveError }
              )
            }
            throw movementError
          }
        }
      }

      // Update order status to shipped
      const { error: updateError } = await this.supabase
        .from('sales_orders')
        .update({
          status: 'shipped',
          updated_at: new Date().toISOString(),
        } as SalesOrderUpdate)
        .eq('id', orderId)
        .eq('company_id', companyId)

      if (updateError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to update order status',
          { originalError: updateError }
        )
      }

      // Store shipment information
      // This would typically be stored in a separate shipments table
      // For now, we'll log it in the audit trail

      // Log audit trail
      await this.logAudit(companyId, userId, 'create_shipment', 'sales_order', orderId, {
        shipment_number: shipmentData.shipment_number,
        carrier: shipmentData.carrier,
        tracking_number: shipmentData.tracking_number,
      })
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error creating shipment',
        { originalError: error }
      )
    }
  }

  /**
   * Generate delivery note
   */
  async generateDeliveryNote(
    companyId: string,
    orderId: string,
    deliveryData: DeliveryNoteData,
    userId: string
  ): Promise<void> {
    try {
      // Verify order is shipped
      const { data: order, error: orderError } = await this.supabase
        .from('sales_orders')
        .select('status')
        .eq('id', orderId)
        .eq('company_id', companyId)
        .single()

      if (orderError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales order',
          { originalError: orderError }
        )
      }

      if (order.status !== 'shipped') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only shipped orders can have delivery notes'
        )
      }

      // Store delivery note information
      // This would typically be stored in a separate delivery_notes table

      // Log audit trail
      await this.logAudit(companyId, userId, 'generate_delivery_note', 'sales_order', orderId, {
        delivery_note_number: deliveryData.delivery_note_number,
        delivery_date: deliveryData.delivery_date,
      })
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error generating delivery note',
        { originalError: error }
      )
    }
  }

  /**
   * Mark order as delivered
   */
  async markAsDelivered(
    companyId: string,
    orderId: string,
    deliveryData: DeliveryNoteData,
    userId: string
  ): Promise<void> {
    try {
      // Verify order is shipped
      const { data: order, error: orderError } = await this.supabase
        .from('sales_orders')
        .select('status')
        .eq('id', orderId)
        .eq('company_id', companyId)
        .single()

      if (orderError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales order',
          { originalError: orderError }
        )
      }

      if (order.status !== 'shipped') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only shipped orders can be marked as delivered'
        )
      }

      // Update order status to delivered
      const { error: updateError } = await this.supabase
        .from('sales_orders')
        .update({
          status: 'delivered',
          updated_at: new Date().toISOString(),
        } as SalesOrderUpdate)
        .eq('id', orderId)
        .eq('company_id', companyId)

      if (updateError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to update order status',
          { originalError: updateError }
        )
      }

      // Log audit trail
      await this.logAudit(companyId, userId, 'mark_delivered', 'sales_order', orderId, {
        delivery_date: deliveryData.delivery_date,
        received_by: deliveryData.received_by,
      })
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error marking order as delivered',
        { originalError: error }
      )
    }
  }

  /**
   * Get shipment tracking information
   */
  async getShipmentTracking(
    companyId: string,
    orderId: string
  ): Promise<any> {
    try {
      // No carrier tracking integration exists. Previously this returned an
      // invented "in transit" timeline for every order.
      return {
        status: 'unknown',
        current_location: null,
        estimated_delivery: null,
        tracking_events: [],
        insufficientData: true,
        message: 'Carrier tracking is not integrated; check the carrier website with the AWB number',
      }
    } catch (error) {
      throw new ApiError(
        ErrorCode.EXTERNAL_SERVICE_ERROR,
        'Failed to fetch shipment tracking',
        { originalError: error }
      )
    }
  }

  /**
   * Log audit trail
   */
  private async logAudit(
    companyId: string,
    userId: string,
    action: string,
    entityType: string,
    entityId: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    try {
      await this.supabase.from('erp_audit_logs').insert({
        company_id: companyId,
        user_id: userId,
        action,
        entity_type: entityType,
        entity_id: entityId,
        metadata,
        ip_address: null,
        user_agent: null,
      })
    } catch (error) {
      // Log error but don't throw - audit logging should not break the main flow
      console.error('Failed to log audit trail:', error)
    }
  }
}
