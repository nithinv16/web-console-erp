import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { InventoryTransaction, CurrentInventory, TransactionType } from '@/types/erp'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'
import { callErpCommand } from './erp-rpc'

type InventoryTransactionRow = Database['public']['Tables']['inventory_transactions']['Row']
type InventoryTransactionInsert = Database['public']['Tables']['inventory_transactions']['Insert']
type CurrentInventoryRow = Database['public']['Tables']['current_inventory']['Row']
type CurrentInventoryUpdate = Database['public']['Tables']['current_inventory']['Update']

export interface StockAdjustmentData {
  product_id: string
  warehouse_id: string
  quantity: number
  reason_code: string
  notes?: string
  batch_number?: string
  serial_number?: string
  expiry_date?: string
}

export interface StockTransferData {
  product_id: string
  from_warehouse_id: string
  to_warehouse_id: string
  quantity: number
  notes?: string
  batch_number?: string
  serial_number?: string
  expiry_date?: string
}

export interface InventoryBalance {
  product_id: string
  product_name: string
  product_sku: string
  warehouse_id: string
  warehouse_name: string
  quantity: number
  reserved_quantity: number
  available_quantity: number
  average_cost: number
}

/**
 * Service for managing inventory transactions and stock movements
 */
export class InventoryService extends BaseService<InventoryTransactionRow> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'inventory_transactions')
  }

  /**
   * Record an inventory transaction (in, out, transfer, adjustment)
   */
  async recordTransaction(
    companyId: string,
    transactionData: Omit<InventoryTransactionInsert, 'id' | 'company_id' | 'created_at'>,
    userId: string
  ): Promise<InventoryTransaction> {
    try {
      // Validate quantity
      if (transactionData.quantity <= 0) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Transaction quantity must be greater than 0'
        )
      }

      // Preferred path: the ledger row and the balance update commit together.
      // Previously the transaction was inserted first and the balance updated by a
      // second request, so a failure left a ledger entry with no balance change.
      const rpc = await callErpCommand<any>(this.supabase, 'erp_apply_stock_movement', {
        p_seller_id: companyId,
        p_product_id: transactionData.product_id,
        p_warehouse_id: transactionData.warehouse_id,
        p_transaction_type: transactionData.transaction_type,
        p_quantity: transactionData.quantity,
        p_unit_cost: transactionData.unit_cost ?? null,
        p_reference_type: transactionData.reference_type ?? null,
        p_reference_id: transactionData.reference_id ?? null,
        p_batch_number: transactionData.batch_number ?? null,
        p_expiry_date: transactionData.expiry_date ?? null,
        p_notes: transactionData.notes ?? null,
        p_created_by: userId,
        p_consume_reservation: (transactionData as any).consume_reservation ?? 0,
      })

      if (rpc.available) {
        const { data: created } = await this.supabase
          .from('inventory_transactions')
          .select('*')
          .eq('id', rpc.data?.transaction_id)
          .single()

        return (created || {
          id: rpc.data?.transaction_id,
          ...transactionData,
          company_id: companyId,
          created_by: userId,
        }) as InventoryTransaction
      }

      // Fallback when the transactional migration is not applied.
      // For 'out' transactions, check if sufficient inventory exists
      if (transactionData.transaction_type === 'out' || transactionData.transaction_type === 'transfer') {
        const available = await this.getAvailableQuantity(
          companyId,
          transactionData.product_id,
          transactionData.warehouse_id
        )

        if (available < transactionData.quantity) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            'Insufficient inventory available',
            { available, requested: transactionData.quantity }
          )
        }
      }

      // Create the transaction
      const { data, error } = await this.supabase
        .from('inventory_transactions')
        .insert({
          ...transactionData,
          company_id: companyId,
          created_by: userId,
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to record inventory transaction',
          { originalError: error }
        )
      }

      // Update current inventory balance
      await this.updateInventoryBalance(
        companyId,
        transactionData.product_id,
        transactionData.warehouse_id,
        transactionData.transaction_type as TransactionType,
        transactionData.quantity,
        transactionData.unit_cost
      )

      return data as InventoryTransaction
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error recording inventory transaction',
        { originalError: error }
      )
    }
  }

  /**
   * Record stock adjustment with reason code
   */
  async recordStockAdjustment(
    companyId: string,
    adjustmentData: StockAdjustmentData,
    userId: string
  ): Promise<InventoryTransaction> {
    try {
      // Determine transaction type based on quantity
      const transactionType: TransactionType = adjustmentData.quantity > 0 ? 'in' : 'out'
      const absoluteQuantity = Math.abs(adjustmentData.quantity)

      return await this.recordTransaction(
        companyId,
        {
          product_id: adjustmentData.product_id,
          warehouse_id: adjustmentData.warehouse_id,
          transaction_type: transactionType as any,
          quantity: absoluteQuantity,
          reference_type: 'adjustment',
          reference_id: adjustmentData.reason_code,
          notes: adjustmentData.notes,
          batch_number: adjustmentData.batch_number,
          expiry_date: adjustmentData.expiry_date,
        },
        userId
      )
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error recording stock adjustment',
        { originalError: error }
      )
    }
  }

  /**
   * Record stock transfer between warehouses
   */
  async recordStockTransfer(
    companyId: string,
    transferData: StockTransferData,
    userId: string
  ): Promise<{ outTransaction: InventoryTransaction; inTransaction: InventoryTransaction }> {
    try {
      // Validate warehouses are different
      if (transferData.from_warehouse_id === transferData.to_warehouse_id) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Source and destination warehouses must be different'
        )
      }

      // Check if sufficient inventory exists in source warehouse
      const available = await this.getAvailableQuantity(
        companyId,
        transferData.product_id,
        transferData.from_warehouse_id
      )

      if (available < transferData.quantity) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Insufficient inventory in source warehouse',
          { available, requested: transferData.quantity }
        )
      }

      // Preferred path: both legs of the transfer commit together. Previously the
      // outbound and inbound movements were separate calls, so a failure could
      // remove stock from the source without ever adding it to the destination.
      const rpc = await callErpCommand<any>(this.supabase, 'erp_transfer_stock', {
        p_seller_id: companyId,
        p_product_id: transferData.product_id,
        p_from_warehouse_id: transferData.from_warehouse_id,
        p_to_warehouse_id: transferData.to_warehouse_id,
        p_quantity: transferData.quantity,
        p_created_by: userId,
        p_batch_number: transferData.batch_number ?? null,
        p_expiry_date: transferData.expiry_date ?? null,
        p_notes: transferData.notes ?? null,
      })

      if (rpc.available) {
        const { data: rows } = await this.supabase
          .from('inventory_transactions')
          .select('*')
          .eq('company_id', companyId)
          .eq('reference_id', rpc.data?.reference_id)
          .order('created_at', { ascending: true })

        const outTx = (rows || []).find((r: any) => r.transaction_type === 'out')
        const inTx = (rows || []).find((r: any) => r.transaction_type === 'in')

        return {
          outTransaction: outTx as InventoryTransaction,
          inTransaction: inTx as InventoryTransaction,
        }
      }

      // Fallback when the transactional migration is not applied.
      // Generate transfer reference ID
      const transferId = `TRF-${Date.now()}`

      // Record outbound transaction from source warehouse
      const outTransaction = await this.recordTransaction(
        companyId,
        {
          product_id: transferData.product_id,
          warehouse_id: transferData.from_warehouse_id,
          transaction_type: 'out' as any,
          quantity: transferData.quantity,
          reference_type: 'transfer',
          reference_id: transferId,
          notes: `Transfer to warehouse ${transferData.to_warehouse_id}. ${transferData.notes || ''}`,
          batch_number: transferData.batch_number,
          expiry_date: transferData.expiry_date,
        },
        userId
      )

      // Record inbound transaction to destination warehouse
      const inTransaction = await this.recordTransaction(
        companyId,
        {
          product_id: transferData.product_id,
          warehouse_id: transferData.to_warehouse_id,
          transaction_type: 'in' as any,
          quantity: transferData.quantity,
          reference_type: 'transfer',
          reference_id: transferId,
          notes: `Transfer from warehouse ${transferData.from_warehouse_id}. ${transferData.notes || ''}`,
          batch_number: transferData.batch_number,
          expiry_date: transferData.expiry_date,
        },
        userId
      )

      return { outTransaction, inTransaction }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error recording stock transfer',
        { originalError: error }
      )
    }
  }

  /**
   * Get available quantity for a product in a warehouse
   */
  async getAvailableQuantity(
    companyId: string,
    productId: string,
    warehouseId: string
  ): Promise<number> {
    try {
      const { data, error } = await this.supabase
        .from('current_inventory')
        .select('available_quantity')
        .eq('company_id', companyId)
        .eq('product_id', productId)
        .eq('warehouse_id', warehouseId)
        .single()

      if (error) {
        if (error.code === 'PGRST116') {
          return 0 // No inventory record exists
        }
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch available quantity',
          { originalError: error }
        )
      }

      return data?.available_quantity || 0
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching available quantity',
        { originalError: error }
      )
    }
  }

  /**
   * Update inventory balance after a transaction
   */
  private async updateInventoryBalance(
    companyId: string,
    productId: string,
    warehouseId: string,
    transactionType: TransactionType,
    quantity: number,
    unitCost?: number
  ): Promise<void> {
    try {
      // Get current inventory record
      const { data: currentInventory, error: fetchError } = await this.supabase
        .from('current_inventory')
        .select('*')
        .eq('company_id', companyId)
        .eq('product_id', productId)
        .eq('warehouse_id', warehouseId)
        .single()

      if (fetchError && fetchError.code !== 'PGRST116') {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch current inventory',
          { originalError: fetchError }
        )
      }

      let newQuantity: number
      let newAverageCost: number | undefined

      if (currentInventory) {
        // Update existing inventory
        if (transactionType === 'in') {
          newQuantity = currentInventory.quantity + quantity

          // Update average cost using weighted average
          if (unitCost !== undefined) {
            const totalValue = (currentInventory.quantity * (currentInventory.average_cost || 0)) + (quantity * unitCost)
            newAverageCost = totalValue / newQuantity
          } else {
            newAverageCost = currentInventory.average_cost
          }
        } else {
          // 'out', 'transfer', or 'adjustment'
          newQuantity = currentInventory.quantity - quantity
          newAverageCost = currentInventory.average_cost // Cost doesn't change on outbound
        }

        // Defensive backstop: never allow an outbound movement to drive stock
        // negative. recordTransaction() checks availability up front, but only
        // for 'out'/'transfer' — an 'adjustment' reaches this branch without
        // that check, and even 'out'/'transfer' can race between the check and
        // this write. Rejecting here keeps the balance non-negative regardless
        // of caller path.
        if (newQuantity < 0) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            'Transaction would drive inventory below zero',
            { current: currentInventory.quantity, requested: quantity }
          )
        }

        // Calculate available quantity
        const availableQuantity = newQuantity - currentInventory.reserved_quantity

        // Conditional on the quantity we read, so two concurrent movements cannot
        // both compute from the same starting balance and lose one of the updates.
        const { data: updated, error: updateError } = await this.supabase
          .from('current_inventory')
          .update({
            quantity: newQuantity,
            available_quantity: availableQuantity,
            average_cost: newAverageCost,
            last_updated: new Date().toISOString(),
          })
          .eq('id', currentInventory.id)
          .eq('quantity', currentInventory.quantity)
          .select('id')

        if (updateError) {
          throw new ApiError(
            ErrorCode.DATABASE_ERROR,
            'Failed to update inventory balance',
            { originalError: updateError }
          )
        }

        if (!updated || updated.length === 0) {
          throw new ApiError(
            ErrorCode.CONFLICT,
            'Inventory balance changed concurrently; please retry',
            { product_id: productId, warehouse_id: warehouseId }
          )
        }
      } else {
        // Create new inventory record
        if (transactionType !== 'in') {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            'Cannot perform outbound transaction on non-existent inventory'
          )
        }

        const { error: insertError } = await this.supabase
          .from('current_inventory')
          .insert({
            company_id: companyId,
            product_id: productId,
            warehouse_id: warehouseId,
            quantity: quantity,
            reserved_quantity: 0,
            average_cost: unitCost || 0,
            last_updated: new Date().toISOString(),
          })

        if (insertError) {
          throw new ApiError(
            ErrorCode.DATABASE_ERROR,
            'Failed to create inventory record',
            { originalError: insertError }
          )
        }
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error updating inventory balance',
        { originalError: error }
      )
    }
  }

  /**
   * Get inventory balances for a company
   */
  async getInventoryBalances(
    companyId: string,
    filters?: {
      warehouse_id?: string
      product_id?: string
      low_stock?: boolean
    }
  ): Promise<InventoryBalance[]> {
    try {
      let query = this.supabase
        .from('current_inventory')
        .select(`
          *,
          product:erp_products(id, name, sku, reorder_point),
          warehouse:warehouses(id, name)
        `)
        .eq('company_id', companyId)

      if (filters?.warehouse_id) {
        query = query.eq('warehouse_id', filters.warehouse_id)
      }

      if (filters?.product_id) {
        query = query.eq('product_id', filters.product_id)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch inventory balances',
          { originalError: error }
        )
      }

      // Carry reorder_point through the projection so the low-stock filter does not
      // have to search the source array again. The previous implementation ran an
      // Array.find() per balance, making this step O(n^2) on large catalogues.
      let balances = (data || []).map((item: any) => ({
        product_id: item.product_id,
        product_name: item.product?.name || 'Unknown',
        product_sku: item.product?.sku || '',
        warehouse_id: item.warehouse_id,
        warehouse_name: item.warehouse?.name || 'Unknown',
        quantity: item.quantity,
        reserved_quantity: item.reserved_quantity,
        available_quantity: item.available_quantity,
        average_cost: item.average_cost || 0,
        reorder_point: item.product?.reorder_point || 0,
      }))

      // Filter for low stock if requested
      if (filters?.low_stock) {
        balances = balances.filter((balance: any) => balance.quantity <= balance.reorder_point)
      }

      return balances
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching inventory balances',
        { originalError: error }
      )
    }
  }

  /**
   * Get transaction history for a product
   */
  async getTransactionHistory(
    companyId: string,
    productId: string,
    options?: {
      warehouse_id?: string
      transaction_type?: TransactionType
      start_date?: string
      end_date?: string
      limit?: number
      offset?: number
    }
  ): Promise<{ transactions: InventoryTransaction[]; total: number }> {
    try {
      let query = this.supabase
        .from('inventory_transactions')
        .select('*', { count: 'exact' })
        .eq('company_id', companyId)
        .eq('product_id', productId)

      if (options?.warehouse_id) {
        query = query.eq('warehouse_id', options.warehouse_id)
      }

      if (options?.transaction_type) {
        query = query.eq('transaction_type', options.transaction_type)
      }

      if (options?.start_date) {
        query = query.gte('created_at', options.start_date)
      }

      if (options?.end_date) {
        query = query.lte('created_at', options.end_date)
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
          'Failed to fetch transaction history',
          { originalError: error }
        )
      }

      return {
        transactions: data as InventoryTransaction[],
        total: count || 0,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching transaction history',
        { originalError: error }
      )
    }
  }

  /**
   * Reserve inventory for an order
   */
  async reserveInventory(
    companyId: string,
    productId: string,
    warehouseId: string,
    quantity: number
  ): Promise<void> {
    try {
      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Reservation quantity must be greater than 0'
        )
      }

      // Preferred path: a single transaction that locks the inventory row, so the
      // availability check and the write cannot interleave with another caller.
      const rpc = await callErpCommand(this.supabase, 'erp_reserve_inventory', {
        p_seller_id: companyId,
        p_product_id: productId,
        p_warehouse_id: warehouseId,
        p_quantity: quantity,
      })
      if (rpc.available) return

      // Fallback for databases where the transactional migration is not applied.
      // Optimistic compare-and-set: still safe against lost updates, but the
      // check and write are two statements.
      // Read the current row so we can perform a compare-and-set update.
      const { data: currentInventory, error: fetchError } = await this.supabase
        .from('current_inventory')
        .select('*')
        .eq('company_id', companyId)
        .eq('product_id', productId)
        .eq('warehouse_id', warehouseId)
        .single()

      if (fetchError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch current inventory',
          { originalError: fetchError }
        )
      }

      const currentReserved = currentInventory.reserved_quantity || 0
      const available = currentInventory.quantity - currentReserved

      if (available < quantity) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Insufficient inventory available for reservation',
          { available, requested: quantity }
        )
      }

      const newReservedQuantity = currentReserved + quantity
      const newAvailableQuantity = currentInventory.quantity - newReservedQuantity

      // CONCURRENCY: this was a plain read-modify-write keyed only by id, so two
      // concurrent reservations could both pass the availability check and the
      // second write would clobber the first, overselling stock.
      //
      // The update is now conditional on reserved_quantity still holding the value
      // we read (an optimistic compare-and-set). If another transaction changed it
      // in between, zero rows match and we retry with fresh data.
      const { data: updated, error: updateError } = await this.supabase
        .from('current_inventory')
        .update({
          reserved_quantity: newReservedQuantity,
          available_quantity: newAvailableQuantity,
          last_updated: new Date().toISOString(),
        })
        .eq('id', currentInventory.id)
        .eq('reserved_quantity', currentReserved)
        .eq('quantity', currentInventory.quantity)
        .select('id')

      if (updateError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to reserve inventory',
          { originalError: updateError }
        )
      }

      if (!updated || updated.length === 0) {
        // Lost the race. Signal a retryable conflict rather than silently
        // reporting a reservation that did not happen.
        throw new ApiError(
          ErrorCode.CONFLICT,
          'Inventory changed while reserving; please retry',
          { product_id: productId, warehouse_id: warehouseId }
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
   * Release reserved inventory
   */
  async releaseReservedInventory(
    companyId: string,
    productId: string,
    warehouseId: string,
    quantity: number
  ): Promise<void> {
    try {
      // Preferred path: atomic release inside one locked transaction.
      const rpc = await callErpCommand(this.supabase, 'erp_release_inventory', {
        p_seller_id: companyId,
        p_product_id: productId,
        p_warehouse_id: warehouseId,
        p_quantity: quantity,
      })
      if (rpc.available) return

      // Fallback when the transactional migration is not applied.
      // Get current inventory
      const { data: currentInventory, error: fetchError } = await this.supabase
        .from('current_inventory')
        .select('*')
        .eq('company_id', companyId)
        .eq('product_id', productId)
        .eq('warehouse_id', warehouseId)
        .single()

      if (fetchError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch current inventory',
          { originalError: fetchError }
        )
      }

      // Update reserved quantity
      const currentReserved = currentInventory.reserved_quantity || 0
      const newReservedQuantity = Math.max(0, currentReserved - quantity)
      const newAvailableQuantity = currentInventory.quantity - newReservedQuantity

      // Conditional update for the same reason as reserveInventory: a concurrent
      // reservation or release must not be silently overwritten.
      const { data: updated, error: updateError } = await this.supabase
        .from('current_inventory')
        .update({
          reserved_quantity: newReservedQuantity,
          available_quantity: newAvailableQuantity,
          last_updated: new Date().toISOString(),
        })
        .eq('id', currentInventory.id)
        .eq('reserved_quantity', currentReserved)
        .eq('quantity', currentInventory.quantity)
        .select('id')

      if (updateError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to release reserved inventory',
          { originalError: updateError }
        )
      }

      if (!updated || updated.length === 0) {
        throw new ApiError(
          ErrorCode.CONFLICT,
          'Inventory changed while releasing reservation; please retry',
          { product_id: productId, warehouse_id: warehouseId }
        )
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error releasing reserved inventory',
        { originalError: error }
      )
    }
  }

  /**
   * Get inventory valuation
   */
  async getInventoryValuation(
    companyId: string,
    warehouseId?: string
  ): Promise<{ total_value: number; total_quantity: number }> {
    try {
      let query = this.supabase
        .from('current_inventory')
        .select('quantity, average_cost')
        .eq('company_id', companyId)

      if (warehouseId) {
        query = query.eq('warehouse_id', warehouseId)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch inventory valuation',
          { originalError: error }
        )
      }

      const totalValue = (data || []).reduce(
        (sum, item) => sum + (item.quantity * (item.average_cost || 0)),
        0
      )

      const totalQuantity = (data || []).reduce(
        (sum, item) => sum + item.quantity,
        0
      )

      return {
        total_value: totalValue,
        total_quantity: totalQuantity,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error calculating inventory valuation',
        { originalError: error }
      )
    }
  }
}
