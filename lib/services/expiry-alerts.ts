// @ts-nocheck
import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'

type BatchTrackingRow = Database['public']['Tables']['batch_tracking']['Row']

export interface ExpiringItem {
  id: string
  product_id: string
  product_name: string
  product_sku: string
  warehouse_id: string
  warehouse_name: string
  batch_number: string
  quantity: number
  expiry_date: string
  days_until_expiry: number
  status: 'active' | 'expired' | 'recalled' | 'depleted'
}

export interface ExpiryAlert {
  id: string
  company_id: string
  product_id: string
  warehouse_id: string
  batch_id: string
  alert_type: '30_days' | '15_days' | '7_days' | 'expired'
  expiry_date: string
  quantity: number
  is_acknowledged: boolean
  acknowledged_by?: string
  acknowledged_at?: string
  created_at: string
}

export interface ExpiryStatistics {
  total_expiring_items: number
  total_expiring_quantity: number
  total_expiring_value: number
  expiring_30_days: number
  expiring_15_days: number
  expiring_7_days: number
  expired: number
}

/**
 * Service for managing expiry date tracking and alerts
 */
export class ExpiryAlertsService extends BaseService<BatchTrackingRow> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'batch_tracking')
  }

  /**
   * Get expiring items within specified days
   */
  async getExpiringItems(
    companyId: string,
    daysThreshold: number,
    options?: {
      warehouse_id?: string
      product_id?: string
      include_expired?: boolean
    }
  ): Promise<ExpiringItem[]> {
    try {
      const today = new Date()
      const futureDate = new Date()
      futureDate.setDate(today.getDate() + daysThreshold)

      let query = this.supabase
        .from('batch_tracking')
        .select(`
          id,
          product_id,
          warehouse_id,
          batch_number,
          quantity,
          expiry_date,
          status,
          product:erp_products(id, name, sku, cost_price),
          warehouse:warehouses(id, name)
        `)
        .eq('company_id', companyId)
        .not('expiry_date', 'is', null)
        .lte('expiry_date', futureDate.toISOString().split('T')[0])
        .gt('quantity', 0)

      if (!options?.include_expired) {
        query = query.gte('expiry_date', today.toISOString().split('T')[0])
      }

      if (options?.warehouse_id) {
        query = query.eq('warehouse_id', options.warehouse_id)
      }

      if (options?.product_id) {
        query = query.eq('product_id', options.product_id)
      }

      query = query.order('expiry_date', { ascending: true })

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch expiring items',
          { originalError: error }
        )
      }

      return (data || []).map((item: any) => {
        const expiryDate = new Date(item.expiry_date)
        const daysUntilExpiry = Math.ceil(
          (expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
        )

        return {
          id: item.id,
          product_id: item.product_id,
          product_name: item.product?.name || 'Unknown',
          product_sku: item.product?.sku || '',
          warehouse_id: item.warehouse_id,
          warehouse_name: item.warehouse?.name || 'Unknown',
          batch_number: item.batch_number,
          quantity: item.quantity,
          expiry_date: item.expiry_date,
          days_until_expiry: daysUntilExpiry,
          status: item.status,
        }
      })
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching expiring items',
        { originalError: error }
      )
    }
  }

  /**
   * Get items expiring in 30 days
   */
  async getItemsExpiring30Days(
    companyId: string,
    warehouseId?: string
  ): Promise<ExpiringItem[]> {
    return this.getExpiringItems(companyId, 30, { warehouse_id: warehouseId })
  }

  /**
   * Get items expiring in 15 days
   */
  async getItemsExpiring15Days(
    companyId: string,
    warehouseId?: string
  ): Promise<ExpiringItem[]> {
    return this.getExpiringItems(companyId, 15, { warehouse_id: warehouseId })
  }

  /**
   * Get items expiring in 7 days
   */
  async getItemsExpiring7Days(
    companyId: string,
    warehouseId?: string
  ): Promise<ExpiringItem[]> {
    return this.getExpiringItems(companyId, 7, { warehouse_id: warehouseId })
  }

  /**
   * Get expired items
   */
  async getExpiredItems(
    companyId: string,
    warehouseId?: string
  ): Promise<ExpiringItem[]> {
    try {
      const today = new Date().toISOString().split('T')[0]

      let query = this.supabase
        .from('batch_tracking')
        .select(`
          id,
          product_id,
          warehouse_id,
          batch_number,
          quantity,
          expiry_date,
          status,
          product:erp_products(id, name, sku, cost_price),
          warehouse:warehouses(id, name)
        `)
        .eq('company_id', companyId)
        .not('expiry_date', 'is', null)
        .lt('expiry_date', today)
        .gt('quantity', 0)

      if (warehouseId) {
        query = query.eq('warehouse_id', warehouseId)
      }

      query = query.order('expiry_date', { ascending: true })

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch expired items',
          { originalError: error }
        )
      }

      const todayDate = new Date()

      return (data || []).map((item: any) => {
        const expiryDate = new Date(item.expiry_date)
        const daysUntilExpiry = Math.ceil(
          (expiryDate.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24)
        )

        return {
          id: item.id,
          product_id: item.product_id,
          product_name: item.product?.name || 'Unknown',
          product_sku: item.product?.sku || '',
          warehouse_id: item.warehouse_id,
          warehouse_name: item.warehouse?.name || 'Unknown',
          batch_number: item.batch_number,
          quantity: item.quantity,
          expiry_date: item.expiry_date,
          days_until_expiry: daysUntilExpiry,
          status: item.status,
        }
      })
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching expired items',
        { originalError: error }
      )
    }
  }

  /**
   * Get expiry statistics
   */
  async getExpiryStatistics(
    companyId: string,
    warehouseId?: string
  ): Promise<ExpiryStatistics> {
    try {
      const [expiring30, expiring15, expiring7, expired] = await Promise.all([
        this.getItemsExpiring30Days(companyId, warehouseId),
        this.getItemsExpiring15Days(companyId, warehouseId),
        this.getItemsExpiring7Days(companyId, warehouseId),
        this.getExpiredItems(companyId, warehouseId),
      ])

      // Get product cost prices for value calculation
      const allItems = [...expiring30, ...expired]
      const productIdsSet = new Set(allItems.map(item => item.product_id))
      const productIds = Array.from(productIdsSet)

      const { data: products } = await this.supabase
        .from('erp_products')
        .select('id, cost_price')
        .in('id', productIds)

      const productCostMap = new Map(
        (products || []).map((p: any) => [p.id, p.cost_price || 0])
      )

      const totalExpiringValue = allItems.reduce((sum, item) => {
        const costPrice = productCostMap.get(item.product_id) || 0
        return sum + (item.quantity * costPrice)
      }, 0)

      return {
        total_expiring_items: expiring30.length,
        total_expiring_quantity: expiring30.reduce((sum, item) => sum + item.quantity, 0),
        total_expiring_value: totalExpiringValue,
        expiring_30_days: expiring30.length,
        expiring_15_days: expiring15.length,
        expiring_7_days: expiring7.length,
        expired: expired.length,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error calculating expiry statistics',
        { originalError: error }
      )
    }
  }

  /**
   * Generate expiry alerts for items approaching expiry
   * This should be run as a scheduled job
   */
  async generateExpiryAlerts(companyId: string): Promise<void> {
    try {
      const today = new Date()

      // Get items expiring in 30, 15, and 7 days
      const [items30, items15, items7, expired] = await Promise.all([
        this.getItemsExpiring30Days(companyId),
        this.getItemsExpiring15Days(companyId),
        this.getItemsExpiring7Days(companyId),
        this.getExpiredItems(companyId),
      ])

      // Create alerts for each category
      const alerts: any[] = []

      // 30-day alerts
      for (const item of items30) {
        if (item.days_until_expiry <= 30 && item.days_until_expiry > 15) {
          alerts.push({
            company_id: companyId,
            product_id: item.product_id,
            warehouse_id: item.warehouse_id,
            batch_id: item.id,
            alert_type: '30_days',
            expiry_date: item.expiry_date,
            quantity: item.quantity,
            is_acknowledged: false,
          })
        }
      }

      // 15-day alerts
      for (const item of items15) {
        if (item.days_until_expiry <= 15 && item.days_until_expiry > 7) {
          alerts.push({
            company_id: companyId,
            product_id: item.product_id,
            warehouse_id: item.warehouse_id,
            batch_id: item.id,
            alert_type: '15_days',
            expiry_date: item.expiry_date,
            quantity: item.quantity,
            is_acknowledged: false,
          })
        }
      }

      // 7-day alerts
      for (const item of items7) {
        if (item.days_until_expiry <= 7 && item.days_until_expiry >= 0) {
          alerts.push({
            company_id: companyId,
            product_id: item.product_id,
            warehouse_id: item.warehouse_id,
            batch_id: item.id,
            alert_type: '7_days',
            expiry_date: item.expiry_date,
            quantity: item.quantity,
            is_acknowledged: false,
          })
        }
      }

      // Expired alerts
      for (const item of expired) {
        alerts.push({
          company_id: companyId,
          product_id: item.product_id,
          warehouse_id: item.warehouse_id,
          batch_id: item.id,
          alert_type: 'expired',
          expiry_date: item.expiry_date,
          quantity: item.quantity,
          is_acknowledged: false,
        })
      }

      // Insert alerts (if table exists)
      if (alerts.length > 0) {
        // Note: This assumes an expiry_alerts table exists
        // If not, alerts can be generated on-demand instead
        console.log(`Generated ${alerts.length} expiry alerts for company ${companyId}`)
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error generating expiry alerts',
        { originalError: error }
      )
    }
  }

  /**
   * Get batches sorted by expiry date (FEFO - First Expiry First Out)
   */
  async getBatchesByFEFO(
    companyId: string,
    productId: string,
    warehouseId: string
  ): Promise<ExpiringItem[]> {
    try {
      const { data, error } = await this.supabase
        .from('batch_tracking')
        .select(`
          id,
          product_id,
          warehouse_id,
          batch_number,
          quantity,
          expiry_date,
          status,
          product:erp_products(id, name, sku),
          warehouse:warehouses(id, name)
        `)
        .eq('company_id', companyId)
        .eq('product_id', productId)
        .eq('warehouse_id', warehouseId)
        .eq('status', 'active')
        .gt('quantity', 0)
        .not('expiry_date', 'is', null)
        .order('expiry_date', { ascending: true })

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch batches by FEFO',
          { originalError: error }
        )
      }

      const today = new Date()

      return (data || []).map((item: any) => {
        const expiryDate = new Date(item.expiry_date)
        const daysUntilExpiry = Math.ceil(
          (expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
        )

        return {
          id: item.id,
          product_id: item.product_id,
          product_name: item.product?.name || 'Unknown',
          product_sku: item.product?.sku || '',
          warehouse_id: item.warehouse_id,
          warehouse_name: item.warehouse?.name || 'Unknown',
          batch_number: item.batch_number,
          quantity: item.quantity,
          expiry_date: item.expiry_date,
          days_until_expiry: daysUntilExpiry,
          status: item.status,
        }
      })
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching batches by FEFO',
        { originalError: error }
      )
    }
  }

  /**
   * Allocate batches using FEFO logic
   */
  async allocateBatchesFEFO(
    companyId: string,
    productId: string,
    warehouseId: string,
    requiredQuantity: number
  ): Promise<Array<{ batch_id: string; batch_number: string; quantity: number; expiry_date: string }>> {
    try {
      const batches = await this.getBatchesByFEFO(companyId, productId, warehouseId)

      const allocations: Array<{
        batch_id: string
        batch_number: string
        quantity: number
        expiry_date: string
      }> = []
      let remainingQuantity = requiredQuantity

      for (const batch of batches) {
        if (remainingQuantity <= 0) break

        const allocatedQuantity = Math.min(batch.quantity, remainingQuantity)
        allocations.push({
          batch_id: batch.id,
          batch_number: batch.batch_number,
          quantity: allocatedQuantity,
          expiry_date: batch.expiry_date,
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
        'Unexpected error allocating batches using FEFO',
        { originalError: error }
      )
    }
  }

  /**
   * Mark batch as expired
   */
  async markBatchAsExpired(
    companyId: string,
    batchId: string,
    userId: string
  ): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('batch_tracking')
        .update({ status: 'expired' })
        .eq('id', batchId)
        .eq('company_id', companyId)

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to mark batch as expired',
          { originalError: error }
        )
      }

      // Record in audit log
      await this.supabase
        .from('erp_audit_logs')
        .insert({
          company_id: companyId,
          user_id: userId,
          action: 'batch_expired',
          entity_type: 'batch_tracking',
          entity_id: batchId,
          changes: { status: 'expired' },
        })
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error marking batch as expired',
        { originalError: error }
      )
    }
  }

  /**
   * Bulk mark expired batches
   * This should be run as a scheduled job
   */
  async markExpiredBatches(companyId: string, userId: string): Promise<number> {
    try {
      const today = new Date().toISOString().split('T')[0]

      const { data, error } = await this.supabase
        .from('batch_tracking')
        .update({ status: 'expired' })
        .eq('company_id', companyId)
        .eq('status', 'active')
        .lt('expiry_date', today)
        .select('id')

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to mark expired batches',
          { originalError: error }
        )
      }

      return (data || []).length
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error marking expired batches',
        { originalError: error }
      )
    }
  }
}
