// @ts-nocheck
import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { BatchTracking, SerialTracking } from '@/types/erp'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'

type BatchTrackingRow = Database['public']['Tables']['batch_tracking']['Row']
type BatchTrackingInsert = Database['public']['Tables']['batch_tracking']['Insert']
type SerialTrackingRow = Database['public']['Tables']['serial_tracking']['Row']
type SerialTrackingInsert = Database['public']['Tables']['serial_tracking']['Insert']

export interface BatchData {
  product_id: string
  warehouse_id: string
  batch_number: string
  quantity: number
  manufacturing_date?: string
  expiry_date?: string
  supplier_id?: string
  purchase_order_id?: string
  notes?: string
}

export interface SerialData {
  product_id: string
  warehouse_id: string
  serial_number: string
  batch_number?: string
  purchase_order_id?: string
  warranty_expiry_date?: string
  notes?: string
}

export interface BatchAllocation {
  batch_id: string
  batch_number: string
  quantity: number
}

export interface SerialAllocation {
  serial_id: string
  serial_number: string
}

export interface BatchHistoryEntry {
  id: string
  tracking_type: 'batch' | 'serial'
  tracking_id: string
  transaction_type: string
  quantity?: number
  from_warehouse_id?: string
  to_warehouse_id?: string
  reference_type?: string
  reference_id?: string
  notes?: string
  created_by?: string
  created_at: string
}

/**
 * Service for managing batch and serial number tracking
 */
export class BatchTrackingService extends BaseService<BatchTrackingRow> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'batch_tracking')
  }

  // ============================================================================
  // Batch Tracking Operations
  // ============================================================================

  /**
   * Create a new batch
   */
  async createBatch(
    companyId: string,
    batchData: BatchData,
    userId: string
  ): Promise<BatchTracking> {
    try {
      // Validate batch number
      if (!batchData.batch_number || batchData.batch_number.trim() === '') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Batch number is required'
        )
      }

      // Validate quantity
      if (batchData.quantity <= 0) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Batch quantity must be greater than 0'
        )
      }

      // Check if batch already exists
      const { data: existing } = await this.supabase
        .from('batch_tracking')
        .select('id')
        .eq('company_id', companyId)
        .eq('product_id', batchData.product_id)
        .eq('warehouse_id', batchData.warehouse_id)
        .eq('batch_number', batchData.batch_number)
        .single()

      if (existing) {
        throw new ApiError(
          ErrorCode.CONFLICT,
          'Batch number already exists for this product in this warehouse'
        )
      }

      // Create batch
      const { data, error } = await this.supabase
        .from('batch_tracking')
        .insert({
          company_id: companyId,
          ...batchData,
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create batch',
          { originalError: error }
        )
      }

      // Record history
      await this.recordHistory(
        companyId,
        'batch',
        data.id,
        'received',
        batchData.quantity,
        undefined,
        batchData.warehouse_id,
        batchData.purchase_order_id ? 'purchase_order' : undefined,
        batchData.purchase_order_id,
        `Batch ${batchData.batch_number} received`,
        userId
      )

      return data as BatchTracking
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error creating batch',
        { originalError: error }
      )
    }
  }

  /**
   * Update batch quantity
   */
  async updateBatchQuantity(
    companyId: string,
    batchId: string,
    quantityChange: number,
    transactionType: 'issued' | 'adjusted' | 'returned',
    referenceType?: string,
    referenceId?: string,
    notes?: string,
    userId?: string
  ): Promise<BatchTracking> {
    try {
      // Get current batch
      const { data: batch, error: fetchError } = await this.supabase
        .from('batch_tracking')
        .select('*')
        .eq('id', batchId)
        .eq('company_id', companyId)
        .single()

      if (fetchError || !batch) {
        throw new ApiError(
          ErrorCode.NOT_FOUND,
          'Batch not found'
        )
      }

      // Calculate new quantity
      const newQuantity = batch.quantity + quantityChange

      if (newQuantity < 0) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Insufficient batch quantity',
          { available: batch.quantity, requested: Math.abs(quantityChange) }
        )
      }

      // Update batch
      const { data, error } = await this.supabase
        .from('batch_tracking')
        .update({ quantity: newQuantity })
        .eq('id', batchId)
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to update batch quantity',
          { originalError: error }
        )
      }

      // Record history
      await this.recordHistory(
        companyId,
        'batch',
        batchId,
        transactionType,
        Math.abs(quantityChange),
        undefined,
        batch.warehouse_id,
        referenceType,
        referenceId,
        notes,
        userId
      )

      return data as BatchTracking
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error updating batch quantity',
        { originalError: error }
      )
    }
  }

  /**
   * Get available batches for a product (FEFO - First Expiry First Out)
   */
  async getAvailableBatches(
    companyId: string,
    productId: string,
    warehouseId: string
  ): Promise<BatchTracking[]> {
    try {
      const { data, error } = await this.supabase
        .rpc('get_available_batches', {
          p_company_id: companyId,
          p_product_id: productId,
          p_warehouse_id: warehouseId,
        })

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch available batches',
          { originalError: error }
        )
      }

      return (data || []) as BatchTracking[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching available batches',
        { originalError: error }
      )
    }
  }

  /**
   * Allocate batches for a transaction using FEFO logic
   */
  async allocateBatches(
    companyId: string,
    productId: string,
    warehouseId: string,
    requiredQuantity: number
  ): Promise<BatchAllocation[]> {
    try {
      const availableBatches = await this.getAvailableBatches(
        companyId,
        productId,
        warehouseId
      )

      const allocations: BatchAllocation[] = []
      let remainingQuantity = requiredQuantity

      for (const batch of availableBatches) {
        if (remainingQuantity <= 0) break

        const allocatedQuantity = Math.min(batch.quantity, remainingQuantity)
        allocations.push({
          batch_id: batch.id,
          batch_number: batch.batch_number,
          quantity: allocatedQuantity,
        })

        remainingQuantity -= allocatedQuantity
      }

      if (remainingQuantity > 0) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Insufficient batch quantity available',
          { required: requiredQuantity, available: requiredQuantity - remainingQuantity }
        )
      }

      return allocations
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error allocating batches',
        { originalError: error }
      )
    }
  }

  /**
   * Get batch details
   */
  async getBatchDetails(
    companyId: string,
    batchId: string
  ): Promise<BatchTracking> {
    try {
      const { data, error } = await this.supabase
        .from('batch_tracking')
        .select('*')
        .eq('id', batchId)
        .eq('company_id', companyId)
        .single()

      if (error || !data) {
        throw new ApiError(
          ErrorCode.NOT_FOUND,
          'Batch not found'
        )
      }

      return data as BatchTracking
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching batch details',
        { originalError: error }
      )
    }
  }

  // ============================================================================
  // Serial Number Tracking Operations
  // ============================================================================

  /**
   * Create a new serial number
   */
  async createSerial(
    companyId: string,
    serialData: SerialData,
    userId: string
  ): Promise<SerialTracking> {
    try {
      // Validate serial number
      if (!serialData.serial_number || serialData.serial_number.trim() === '') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Serial number is required'
        )
      }

      // Check if serial number already exists
      const { data: existing } = await this.supabase
        .from('serial_tracking')
        .select('id')
        .eq('company_id', companyId)
        .eq('serial_number', serialData.serial_number)
        .single()

      if (existing) {
        throw new ApiError(
          ErrorCode.CONFLICT,
          'Serial number already exists'
        )
      }

      // Create serial
      const { data, error } = await this.supabase
        .from('serial_tracking')
        .insert({
          company_id: companyId,
          ...serialData,
          status: 'available',
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create serial number',
          { originalError: error }
        )
      }

      // Record history
      await this.recordHistory(
        companyId,
        'serial',
        data.id,
        'received',
        undefined,
        undefined,
        serialData.warehouse_id,
        serialData.purchase_order_id ? 'purchase_order' : undefined,
        serialData.purchase_order_id,
        `Serial ${serialData.serial_number} received`,
        userId
      )

      return data as SerialTracking
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error creating serial number',
        { originalError: error }
      )
    }
  }

  /**
   * Bulk create serial numbers
   */
  async createSerialsBulk(
    companyId: string,
    serialDataList: SerialData[],
    userId: string
  ): Promise<SerialTracking[]> {
    try {
      // Validate all serial numbers are unique
      const serialNumbers = serialDataList.map(s => s.serial_number)
      const uniqueSerials = new Set(serialNumbers)
      
      if (uniqueSerials.size !== serialNumbers.length) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Duplicate serial numbers in the list'
        )
      }

      // Check if any serial numbers already exist
      const { data: existing } = await this.supabase
        .from('serial_tracking')
        .select('serial_number')
        .eq('company_id', companyId)
        .in('serial_number', serialNumbers)

      if (existing && existing.length > 0) {
        throw new ApiError(
          ErrorCode.CONFLICT,
          'Some serial numbers already exist',
          { existing: existing.map(e => e.serial_number) }
        )
      }

      // Create all serials
      const { data, error } = await this.supabase
        .from('serial_tracking')
        .insert(
          serialDataList.map(serialData => ({
            company_id: companyId,
            ...serialData,
            status: 'available',
          }))
        )
        .select()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create serial numbers',
          { originalError: error }
        )
      }

      // Record history for all serials
      for (const serial of data) {
        await this.recordHistory(
          companyId,
          'serial',
          serial.id,
          'received',
          undefined,
          undefined,
          serial.warehouse_id,
          serial.purchase_order_id ? 'purchase_order' : undefined,
          serial.purchase_order_id,
          `Serial ${serial.serial_number} received`,
          userId
        )
      }

      return data as SerialTracking[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error creating serial numbers in bulk',
        { originalError: error }
      )
    }
  }

  /**
   * Update serial number status
   */
  async updateSerialStatus(
    companyId: string,
    serialId: string,
    status: 'available' | 'reserved' | 'sold' | 'defective' | 'returned' | 'scrapped',
    salesOrderId?: string,
    customerId?: string,
    notes?: string,
    userId?: string
  ): Promise<SerialTracking> {
    try {
      const updateData: any = { status }
      
      if (salesOrderId) updateData.sales_order_id = salesOrderId
      if (customerId) updateData.customer_id = customerId

      const { data, error } = await this.supabase
        .from('serial_tracking')
        .update(updateData)
        .eq('id', serialId)
        .eq('company_id', companyId)
        .select()
        .single()

      if (error || !data) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to update serial number status',
          { originalError: error }
        )
      }

      // Record history
      const transactionType = status === 'sold' ? 'issued' : 
                             status === 'returned' ? 'returned' :
                             status === 'scrapped' ? 'scrapped' : 'adjusted'

      await this.recordHistory(
        companyId,
        'serial',
        serialId,
        transactionType,
        undefined,
        undefined,
        data.warehouse_id,
        salesOrderId ? 'sales_order' : undefined,
        salesOrderId,
        notes || `Serial status changed to ${status}`,
        userId
      )

      return data as SerialTracking
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error updating serial number status',
        { originalError: error }
      )
    }
  }

  /**
   * Get available serial numbers for a product
   */
  async getAvailableSerials(
    companyId: string,
    productId: string,
    warehouseId: string
  ): Promise<SerialTracking[]> {
    try {
      const { data, error } = await this.supabase
        .rpc('get_available_serial_numbers', {
          p_company_id: companyId,
          p_product_id: productId,
          p_warehouse_id: warehouseId,
        })

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch available serial numbers',
          { originalError: error }
        )
      }

      return (data || []) as SerialTracking[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching available serial numbers',
        { originalError: error }
      )
    }
  }

  /**
   * Allocate serial numbers for a transaction
   */
  async allocateSerials(
    companyId: string,
    productId: string,
    warehouseId: string,
    requiredQuantity: number
  ): Promise<SerialAllocation[]> {
    try {
      const availableSerials = await this.getAvailableSerials(
        companyId,
        productId,
        warehouseId
      )

      if (availableSerials.length < requiredQuantity) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Insufficient serial numbers available',
          { required: requiredQuantity, available: availableSerials.length }
        )
      }

      return availableSerials.slice(0, requiredQuantity).map(serial => ({
        serial_id: serial.id,
        serial_number: serial.serial_number,
      }))
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error allocating serial numbers',
        { originalError: error }
      )
    }
  }

  /**
   * Get serial number details
   */
  async getSerialDetails(
    companyId: string,
    serialId: string
  ): Promise<SerialTracking> {
    try {
      const { data, error } = await this.supabase
        .from('serial_tracking')
        .select('*')
        .eq('id', serialId)
        .eq('company_id', companyId)
        .single()

      if (error || !data) {
        throw new ApiError(
          ErrorCode.NOT_FOUND,
          'Serial number not found'
        )
      }

      return data as SerialTracking
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching serial number details',
        { originalError: error }
      )
    }
  }

  /**
   * Search serial number
   */
  async searchSerial(
    companyId: string,
    serialNumber: string
  ): Promise<SerialTracking | null> {
    try {
      const { data, error } = await this.supabase
        .from('serial_tracking')
        .select('*')
        .eq('company_id', companyId)
        .eq('serial_number', serialNumber)
        .single()

      if (error) {
        if (error.code === 'PGRST116') {
          return null // Not found
        }
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to search serial number',
          { originalError: error }
        )
      }

      return data as SerialTracking
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error searching serial number',
        { originalError: error }
      )
    }
  }

  // ============================================================================
  // History Operations
  // ============================================================================

  /**
   * Record batch/serial history
   */
  private async recordHistory(
    companyId: string,
    trackingType: 'batch' | 'serial',
    trackingId: string,
    transactionType: string,
    quantity?: number,
    fromWarehouseId?: string,
    toWarehouseId?: string,
    referenceType?: string,
    referenceId?: string,
    notes?: string,
    userId?: string
  ): Promise<void> {
    try {
      await this.supabase
        .from('batch_serial_history')
        .insert({
          company_id: companyId,
          tracking_type: trackingType,
          tracking_id: trackingId,
          transaction_type: transactionType,
          quantity,
          from_warehouse_id: fromWarehouseId,
          to_warehouse_id: toWarehouseId,
          reference_type: referenceType,
          reference_id: referenceId,
          notes,
          created_by: userId,
        })
    } catch (error) {
      // Log error but don't throw - history is important but not critical
      console.error('Failed to record batch/serial history:', error)
    }
  }

  /**
   * Get batch history
   */
  async getBatchHistory(
    companyId: string,
    batchId: string
  ): Promise<BatchHistoryEntry[]> {
    try {
      const { data, error } = await this.supabase
        .from('batch_serial_history')
        .select('*')
        .eq('company_id', companyId)
        .eq('tracking_type', 'batch')
        .eq('tracking_id', batchId)
        .order('created_at', { ascending: false })

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch batch history',
          { originalError: error }
        )
      }

      return (data || []) as BatchHistoryEntry[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching batch history',
        { originalError: error }
      )
    }
  }

  /**
   * Get serial history
   */
  async getSerialHistory(
    companyId: string,
    serialId: string
  ): Promise<BatchHistoryEntry[]> {
    try {
      const { data, error } = await this.supabase
        .from('batch_serial_history')
        .select('*')
        .eq('company_id', companyId)
        .eq('tracking_type', 'serial')
        .eq('tracking_id', serialId)
        .order('created_at', { ascending: false })

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch serial history',
          { originalError: error }
        )
      }

      return (data || []) as BatchHistoryEntry[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching serial history',
        { originalError: error }
      )
    }
  }

  // ============================================================================
  // Validation Operations
  // ============================================================================

  /**
   * Validate batch number for a transaction
   */
  async validateBatch(
    companyId: string,
    productId: string,
    warehouseId: string,
    batchNumber: string,
    requiredQuantity: number
  ): Promise<{ valid: boolean; batch?: BatchTracking; error?: string }> {
    try {
      const { data, error } = await this.supabase
        .from('batch_tracking')
        .select('*')
        .eq('company_id', companyId)
        .eq('product_id', productId)
        .eq('warehouse_id', warehouseId)
        .eq('batch_number', batchNumber)
        .single()

      if (error || !data) {
        return { valid: false, error: 'Batch not found' }
      }

      if (data.status !== 'active') {
        return { valid: false, error: `Batch is ${data.status}` }
      }

      if (data.quantity < requiredQuantity) {
        return { 
          valid: false, 
          error: `Insufficient quantity (available: ${data.quantity}, required: ${requiredQuantity})` 
        }
      }

      return { valid: true, batch: data as BatchTracking }
    } catch (error) {
      return { valid: false, error: 'Error validating batch' }
    }
  }

  /**
   * Validate serial number for a transaction
   */
  async validateSerial(
    companyId: string,
    productId: string,
    warehouseId: string,
    serialNumber: string
  ): Promise<{ valid: boolean; serial?: SerialTracking; error?: string }> {
    try {
      const { data, error } = await this.supabase
        .from('serial_tracking')
        .select('*')
        .eq('company_id', companyId)
        .eq('product_id', productId)
        .eq('warehouse_id', warehouseId)
        .eq('serial_number', serialNumber)
        .single()

      if (error || !data) {
        return { valid: false, error: 'Serial number not found' }
      }

      if (data.status !== 'available') {
        return { valid: false, error: `Serial number is ${data.status}` }
      }

      return { valid: true, serial: data as SerialTracking }
    } catch (error) {
      return { valid: false, error: 'Error validating serial number' }
    }
  }
}
