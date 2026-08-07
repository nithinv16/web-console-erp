// @ts-nocheck
import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'

type ProductRow = Database['public']['Tables']['erp_products']['Row']

export interface ReorderItem {
  product_id: string
  product_name: string
  product_sku: string
  warehouse_id: string
  warehouse_name: string
  current_quantity: number
  reserved_quantity: number
  available_quantity: number
  reorder_point: number
  min_stock_level: number
  max_stock_level?: number
  lead_time_days?: number
  suggested_order_quantity: number
  average_cost: number
  estimated_order_value: number
  supplier_id?: string
  supplier_name?: string
  last_purchase_date?: string
}

export interface PurchaseRequisition {
  id: string
  company_id: string
  requisition_number: string
  product_id: string
  warehouse_id: string
  quantity: number
  estimated_cost: number
  priority: 'low' | 'medium' | 'high' | 'urgent'
  status: 'draft' | 'pending_approval' | 'approved' | 'converted' | 'cancelled'
  notes?: string
  created_by: string
  created_at: string
  updated_at: string
}

export interface ReorderAlert {
  id: string
  company_id: string
  product_id: string
  warehouse_id: string
  alert_type: 'below_reorder_point' | 'below_min_stock' | 'out_of_stock'
  current_quantity: number
  threshold_quantity: number
  severity: 'low' | 'medium' | 'high' | 'critical'
  is_acknowledged: boolean
  acknowledged_by?: string
  acknowledged_at?: string
  created_at: string
}

/**
 * Service for managing stock reorder operations
 */
export class ReorderService extends BaseService<ProductRow> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'erp_products')
  }

  /**
   * Get products that need reordering
   */
  async getReorderItems(
    companyId: string,
    filters?: {
      warehouse_id?: string
      severity?: 'low' | 'medium' | 'high' | 'critical'
    }
  ): Promise<ReorderItem[]> {
    try {
      let query = this.supabase
        .from('current_inventory')
        .select(`
          *,
          product:erp_products!inner(
            id,
            name,
            sku,
            reorder_point,
            min_stock_level,
            max_stock_level,
            lead_time_days,
            cost_price
          ),
          warehouse:warehouses(id, name)
        `)
        .eq('company_id', companyId)

      if (filters?.warehouse_id) {
        query = query.eq('warehouse_id', filters.warehouse_id)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch reorder items',
          { originalError: error }
        )
      }

      // Filter items that need reordering
      const reorderItems: ReorderItem[] = []

      for (const item of data || []) {
        const product = item.product as any
        const reorderPoint = product.reorder_point || 0
        const minStockLevel = product.min_stock_level || 0
        const maxStockLevel = product.max_stock_level
        const leadTimeDays = product.lead_time_days || 7

        // Check if item needs reordering
        if (item.quantity <= reorderPoint) {
          // Calculate suggested order quantity
          const suggestedQuantity = this.calculateSuggestedOrderQuantity(
            item.quantity,
            minStockLevel,
            maxStockLevel,
            reorderPoint
          )

          // Get supplier information (if available)
          const supplierInfo = await this.getPreferredSupplier(companyId, product.id)

          reorderItems.push({
            product_id: product.id,
            product_name: product.name,
            product_sku: product.sku,
            warehouse_id: item.warehouse_id,
            warehouse_name: item.warehouse?.name || 'Unknown',
            current_quantity: item.quantity,
            reserved_quantity: item.reserved_quantity,
            available_quantity: item.available_quantity,
            reorder_point: reorderPoint,
            min_stock_level: minStockLevel,
            max_stock_level: maxStockLevel,
            lead_time_days: leadTimeDays,
            suggested_order_quantity: suggestedQuantity,
            average_cost: item.average_cost || product.cost_price || 0,
            estimated_order_value: suggestedQuantity * (item.average_cost || product.cost_price || 0),
            supplier_id: supplierInfo?.supplier_id,
            supplier_name: supplierInfo?.supplier_name,
            last_purchase_date: supplierInfo?.last_purchase_date,
          })
        }
      }

      // Apply severity filter if specified
      if (filters?.severity) {
        return reorderItems.filter(item => {
          const severity = this.calculateSeverity(
            item.current_quantity,
            item.reorder_point,
            item.min_stock_level
          )
          return severity === filters.severity
        })
      }

      // Sort by severity (critical first)
      return reorderItems.sort((a, b) => {
        const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 }
        const aSeverity = this.calculateSeverity(a.current_quantity, a.reorder_point, a.min_stock_level)
        const bSeverity = this.calculateSeverity(b.current_quantity, b.reorder_point, b.min_stock_level)
        return severityOrder[aSeverity] - severityOrder[bSeverity]
      })
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching reorder items',
        { originalError: error }
      )
    }
  }

  /**
   * Calculate suggested order quantity
   */
  private calculateSuggestedOrderQuantity(
    currentQuantity: number,
    minStockLevel: number,
    maxStockLevel: number | undefined,
    reorderPoint: number
  ): number {
    // If max stock level is defined, order up to max
    if (maxStockLevel) {
      return Math.max(0, maxStockLevel - currentQuantity)
    }

    // Otherwise, order to bring stock to 2x reorder point or 3x min stock level
    const targetQuantity = Math.max(reorderPoint * 2, minStockLevel * 3)
    return Math.max(0, targetQuantity - currentQuantity)
  }

  /**
   * Calculate severity of reorder need
   */
  private calculateSeverity(
    currentQuantity: number,
    reorderPoint: number,
    minStockLevel: number
  ): 'low' | 'medium' | 'high' | 'critical' {
    if (currentQuantity === 0) {
      return 'critical'
    } else if (currentQuantity < minStockLevel) {
      return 'high'
    } else if (currentQuantity < reorderPoint * 0.5) {
      return 'medium'
    } else {
      return 'low'
    }
  }

  /**
   * Get preferred supplier for a product
   */
  private async getPreferredSupplier(
    companyId: string,
    productId: string
  ): Promise<{ supplier_id: string; supplier_name: string; last_purchase_date: string } | null> {
    try {
      // Get the most recent purchase order for this product
      const { data, error } = await this.supabase
        .from('purchase_order_items')
        .select(`
          purchase_order:purchase_orders!inner(
            supplier_id,
            order_date,
            supplier:suppliers(name)
          )
        `)
        .eq('purchase_order.company_id', companyId)
        .eq('product_id', productId)
        .order('purchase_order.order_date', { ascending: false })
        .limit(1)
        .single()

      if (error || !data) {
        return null
      }

      const po = data.purchase_order as any
      return {
        supplier_id: po.supplier_id,
        supplier_name: po.supplier?.name || 'Unknown',
        last_purchase_date: po.order_date,
      }
    } catch (error) {
      return null
    }
  }

  /**
   * Create purchase requisition
   */
  async createPurchaseRequisition(
    companyId: string,
    requisitionData: {
      product_id: string
      warehouse_id: string
      quantity: number
      estimated_cost: number
      priority?: 'low' | 'medium' | 'high' | 'urgent'
      notes?: string
    },
    userId: string
  ): Promise<PurchaseRequisition> {
    try {
      // Generate requisition number
      const requisitionNumber = await this.generateRequisitionNumber(companyId)

      const { data, error } = await this.supabase
        .from('purchase_requisitions')
        .insert({
          company_id: companyId,
          requisition_number: requisitionNumber,
          product_id: requisitionData.product_id,
          warehouse_id: requisitionData.warehouse_id,
          quantity: requisitionData.quantity,
          estimated_cost: requisitionData.estimated_cost,
          priority: requisitionData.priority || 'medium',
          status: 'draft',
          notes: requisitionData.notes,
          created_by: userId,
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create purchase requisition',
          { originalError: error }
        )
      }

      return data as PurchaseRequisition
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error creating purchase requisition',
        { originalError: error }
      )
    }
  }

  /**
   * Generate requisition number
   */
  private async generateRequisitionNumber(companyId: string): Promise<string> {
    const { data, error } = await this.supabase
      .from('purchase_requisitions')
      .select('requisition_number')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (error && error.code !== 'PGRST116') {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to generate requisition number',
        { originalError: error }
      )
    }

    if (data) {
      const lastNumber = parseInt(data.requisition_number.split('-')[1] || '0')
      return `PR-${String(lastNumber + 1).padStart(6, '0')}`
    }

    return 'PR-000001'
  }

  /**
   * Bulk create purchase requisitions
   */
  async bulkCreatePurchaseRequisitions(
    companyId: string,
    items: Array<{
      product_id: string
      warehouse_id: string
      quantity: number
      estimated_cost: number
      priority?: 'low' | 'medium' | 'high' | 'urgent'
      notes?: string
    }>,
    userId: string
  ): Promise<{ success: PurchaseRequisition[]; errors: Array<{ item: any; error: string }> }> {
    const success: PurchaseRequisition[] = []
    const errors: Array<{ item: any; error: string }> = []

    for (const item of items) {
      try {
        const requisition = await this.createPurchaseRequisition(companyId, item, userId)
        success.push(requisition)
      } catch (error) {
        errors.push({
          item,
          error: error instanceof ApiError ? error.message : 'Unknown error',
        })
      }
    }

    return { success, errors }
  }

  /**
   * Get reorder alerts
   */
  async getReorderAlerts(
    companyId: string,
    filters?: {
      warehouse_id?: string
      alert_type?: 'below_reorder_point' | 'below_min_stock' | 'out_of_stock'
      severity?: 'low' | 'medium' | 'high' | 'critical'
      is_acknowledged?: boolean
    }
  ): Promise<ReorderAlert[]> {
    try {
      let query = this.supabase
        .from('reorder_alerts')
        .select('*')
        .eq('company_id', companyId)

      if (filters?.warehouse_id) {
        query = query.eq('warehouse_id', filters.warehouse_id)
      }

      if (filters?.alert_type) {
        query = query.eq('alert_type', filters.alert_type)
      }

      if (filters?.severity) {
        query = query.eq('severity', filters.severity)
      }

      if (filters?.is_acknowledged !== undefined) {
        query = query.eq('is_acknowledged', filters.is_acknowledged)
      }

      query = query.order('created_at', { ascending: false })

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch reorder alerts',
          { originalError: error }
        )
      }

      return data as ReorderAlert[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching reorder alerts',
        { originalError: error }
      )
    }
  }

  /**
   * Create reorder alert
   */
  async createReorderAlert(
    companyId: string,
    alertData: {
      product_id: string
      warehouse_id: string
      alert_type: 'below_reorder_point' | 'below_min_stock' | 'out_of_stock'
      current_quantity: number
      threshold_quantity: number
      severity: 'low' | 'medium' | 'high' | 'critical'
    }
  ): Promise<ReorderAlert> {
    try {
      // Check if alert already exists
      const { data: existing } = await this.supabase
        .from('reorder_alerts')
        .select('id')
        .eq('company_id', companyId)
        .eq('product_id', alertData.product_id)
        .eq('warehouse_id', alertData.warehouse_id)
        .eq('is_acknowledged', false)
        .single()

      if (existing) {
        // Update existing alert
        const { data, error } = await this.supabase
          .from('reorder_alerts')
          .update({
            alert_type: alertData.alert_type,
            current_quantity: alertData.current_quantity,
            threshold_quantity: alertData.threshold_quantity,
            severity: alertData.severity,
          })
          .eq('id', existing.id)
          .select()
          .single()

        if (error) {
          throw new ApiError(
            ErrorCode.DATABASE_ERROR,
            'Failed to update reorder alert',
            { originalError: error }
          )
        }

        return data as ReorderAlert
      }

      // Create new alert
      const { data, error } = await this.supabase
        .from('reorder_alerts')
        .insert({
          company_id: companyId,
          ...alertData,
          is_acknowledged: false,
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create reorder alert',
          { originalError: error }
        )
      }

      return data as ReorderAlert
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error creating reorder alert',
        { originalError: error }
      )
    }
  }

  /**
   * Acknowledge reorder alert
   */
  async acknowledgeAlert(
    alertId: string,
    userId: string
  ): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('reorder_alerts')
        .update({
          is_acknowledged: true,
          acknowledged_by: userId,
          acknowledged_at: new Date().toISOString(),
        })
        .eq('id', alertId)

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to acknowledge alert',
          { originalError: error }
        )
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error acknowledging alert',
        { originalError: error }
      )
    }
  }

  /**
   * Generate reorder alerts for all products
   */
  async generateReorderAlerts(companyId: string): Promise<number> {
    try {
      const reorderItems = await this.getReorderItems(companyId)
      let alertsCreated = 0

      for (const item of reorderItems) {
        let alertType: 'below_reorder_point' | 'below_min_stock' | 'out_of_stock'
        let thresholdQuantity: number

        if (item.current_quantity === 0) {
          alertType = 'out_of_stock'
          thresholdQuantity = 0
        } else if (item.current_quantity < item.min_stock_level) {
          alertType = 'below_min_stock'
          thresholdQuantity = item.min_stock_level
        } else {
          alertType = 'below_reorder_point'
          thresholdQuantity = item.reorder_point
        }

        const severity = this.calculateSeverity(
          item.current_quantity,
          item.reorder_point,
          item.min_stock_level
        )

        await this.createReorderAlert(companyId, {
          product_id: item.product_id,
          warehouse_id: item.warehouse_id,
          alert_type: alertType,
          current_quantity: item.current_quantity,
          threshold_quantity: thresholdQuantity,
          severity,
        })

        alertsCreated++
      }

      return alertsCreated
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error generating reorder alerts',
        { originalError: error }
      )
    }
  }
}
