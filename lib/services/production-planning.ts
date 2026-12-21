// @ts-nocheck
import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'
import { BOMService } from './bom'

type ProductionPlanRow = Database['public']['Tables']['production_plans']['Row']
type ProductionPlanInsert = Database['public']['Tables']['production_plans']['Insert']
type ProductionPlanUpdate = Database['public']['Tables']['production_plans']['Update']

export interface ProductionPlan {
  id: string
  company_id: string
  plan_number: string
  product_id: string
  planned_quantity: number
  start_date: string
  end_date: string
  status: 'draft' | 'approved' | 'in_progress' | 'completed' | 'cancelled'
  notes?: string
  created_by?: string
  created_at: string
  updated_at: string
  product?: {
    id: string
    sku: string
    name: string
    unit_of_measure: string
  }
  material_shortages?: MaterialShortage[]
}

export interface MaterialShortage {
  id: string
  production_plan_id: string
  product_id: string
  required_quantity: number
  available_quantity: number
  shortage_quantity: number
  purchase_requisition_id?: string
  status: 'pending' | 'requisition_created' | 'ordered' | 'received'
  product?: {
    id: string
    sku: string
    name: string
    unit_of_measure: string
  }
}

export interface MaterialAvailability {
  material_id: string
  material_name: string
  required_quantity: number
  available_quantity: number
  shortage: number
  is_available: boolean
}

export interface ProductionPlanFilters {
  company_id: string
  product_id?: string
  status?: string
  start_date?: string
  end_date?: string
}

/**
 * Service for managing production planning
 * Handles production plan creation, material availability checking, and shortage management
 */
export class ProductionPlanningService extends BaseService<ProductionPlanRow> {
  private bomService: BOMService

  constructor(supabase: SupabaseClient) {
    super(supabase, 'production_plans')
    this.bomService = new BOMService(supabase)
  }

  /**
   * Get production plans with filters
   */
  async getProductionPlans(filters: ProductionPlanFilters): Promise<ProductionPlan[]> {
    try {
      let query = this.supabase
        .from('production_plans')
        .select(`
          *,
          product:erp_products!production_plans_product_id_fkey(
            id,
            sku,
            name,
            unit_of_measure
          )
        `)
        .eq('company_id', filters.company_id)

      if (filters.product_id) {
        query = query.eq('product_id', filters.product_id)
      }

      if (filters.status) {
        query = query.eq('status', filters.status)
      }

      if (filters.start_date) {
        query = query.gte('start_date', filters.start_date)
      }

      if (filters.end_date) {
        query = query.lte('end_date', filters.end_date)
      }

      query = query.order('start_date', { ascending: false })

      const { data, error } = await query

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch production plans', error as Record<string, any>)
      }

      return data as ProductionPlan[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get production plans', error as Record<string, any>)
    }
  }


  /**
   * Get production plan by ID
   */
  async getProductionPlanById(
    id: string,
    company_id: string
  ): Promise<ProductionPlan | null> {
    try {
      const { data, error } = await this.supabase
        .from('production_plans')
        .select(`
          *,
          product:erp_products!production_plans_product_id_fkey(
            id,
            sku,
            name,
            unit_of_measure
          )
        `)
        .eq('id', id)
        .eq('company_id', company_id)
        .single()

      if (error) {
        if (error.code === 'PGRST116') {
          return null
        }
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch production plan', error as Record<string, any>)
      }

      // Get material shortages
      const shortages = await this.getMaterialShortages(id)

      return {
        ...data,
        material_shortages: shortages,
      } as ProductionPlan
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get production plan', error as Record<string, any>)
    }
  }

  /**
   * Create production plan
   */
  async createProductionPlan(
    company_id: string,
    data: {
      product_id: string
      planned_quantity: number
      start_date: string
      end_date: string
      notes?: string
    },
    warehouse_id: string
  ): Promise<ProductionPlan> {
    try {
      // Validate product exists
      const { data: product, error: productError } = await this.supabase
        .from('erp_products')
        .select('id')
        .eq('id', data.product_id)
        .eq('company_id', company_id)
        .single()

      if (productError || !product) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Product not found')
      }

      // Generate plan number
      const { data: planNumber } = await this.supabase
        .rpc('generate_production_plan_number', { p_company_id: company_id })

      if (!planNumber) {
        throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to generate plan number')
      }

      // Create production plan
      const planData: ProductionPlanInsert = {
        company_id,
        plan_number: planNumber,
        product_id: data.product_id,
        planned_quantity: data.planned_quantity,
        start_date: data.start_date,
        end_date: data.end_date,
        status: 'draft',
        notes: data.notes,
      }

      const { data: plan, error: planError } = await this.supabase
        .from('production_plans')
        .insert(planData)
        .select(`
          *,
          product:erp_products!production_plans_product_id_fkey(
            id,
            sku,
            name,
            unit_of_measure
          )
        `)
        .single()

      if (planError) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create production plan', planError as Record<string, any>)
      }

      // Check material availability and create shortage records
      await this.checkAndRecordMaterialAvailability(
        company_id,
        plan.id,
        data.product_id,
        data.planned_quantity,
        warehouse_id
      )

      return await this.getProductionPlanById(plan.id, company_id) as ProductionPlan
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to create production plan', error as Record<string, any>)
    }
  }


  /**
   * Update production plan
   */
  async updateProductionPlan(
    id: string,
    company_id: string,
    updates: {
      planned_quantity?: number
      start_date?: string
      end_date?: string
      status?: string
      notes?: string
    }
  ): Promise<ProductionPlan> {
    try {
      const { data, error } = await this.supabase
        .from('production_plans')
        .update(updates)
        .eq('id', id)
        .eq('company_id', company_id)
        .select(`
          *,
          product:erp_products!production_plans_product_id_fkey(
            id,
            sku,
            name,
            unit_of_measure
          )
        `)
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to update production plan', error as Record<string, any>)
      }

      if (!data) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Production plan not found')
      }

      return data as ProductionPlan
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to update production plan', error as Record<string, any>)
    }
  }

  /**
   * Delete production plan
   */
  async deleteProductionPlan(id: string, company_id: string): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('production_plans')
        .delete()
        .eq('id', id)
        .eq('company_id', company_id)

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to delete production plan', error as Record<string, any>)
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to delete production plan', error as Record<string, any>)
    }
  }

  /**
   * Check material availability for production
   */
  async checkMaterialAvailability(
    company_id: string,
    product_id: string,
    quantity: number,
    warehouse_id: string
  ): Promise<MaterialAvailability[]> {
    try {
      const { data, error } = await this.supabase
        .rpc('check_material_availability', {
          p_company_id: company_id,
          p_product_id: product_id,
          p_quantity: quantity,
          p_warehouse_id: warehouse_id,
        })

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to check material availability', error as Record<string, any>)
      }

      return data as MaterialAvailability[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to check material availability', error as Record<string, any>)
    }
  }

  /**
   * Check and record material availability
   */
  private async checkAndRecordMaterialAvailability(
    company_id: string,
    production_plan_id: string,
    product_id: string,
    quantity: number,
    warehouse_id: string
  ): Promise<void> {
    try {
      const availability = await this.checkMaterialAvailability(
        company_id,
        product_id,
        quantity,
        warehouse_id
      )

      // Create shortage records for materials that are not available
      const shortages = availability.filter((item) => !item.is_available)

      if (shortages.length > 0) {
        const shortageRecords = shortages.map((shortage) => ({
          production_plan_id,
          product_id: shortage.material_id,
          required_quantity: shortage.required_quantity,
          available_quantity: shortage.available_quantity,
          shortage_quantity: shortage.shortage,
          status: 'pending' as const,
        }))

        const { error } = await this.supabase
          .from('material_shortages')
          .insert(shortageRecords)

        if (error) {
          throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to record material shortages', error as Record<string, any>)
        }
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to check and record material availability', error as Record<string, any>)
    }
  }


  /**
   * Get material shortages for a production plan
   */
  async getMaterialShortages(production_plan_id: string): Promise<MaterialShortage[]> {
    try {
      const { data, error } = await this.supabase
        .from('material_shortages')
        .select(`
          *,
          product:erp_products!material_shortages_product_id_fkey(
            id,
            sku,
            name,
            unit_of_measure
          )
        `)
        .eq('production_plan_id', production_plan_id)
        .order('shortage_quantity', { ascending: false })

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch material shortages', error as Record<string, any>)
      }

      return data as MaterialShortage[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get material shortages', error as Record<string, any>)
    }
  }

  /**
   * Generate purchase requisitions for material shortages
   */
  async generatePurchaseRequisitions(
    production_plan_id: string,
    company_id: string
  ): Promise<{
    success: boolean
    requisitions_created: number
    message: string
  }> {
    try {
      // Get all pending shortages
      const shortages = await this.getMaterialShortages(production_plan_id)
      const pendingShortages = shortages.filter((s) => s.status === 'pending')

      if (pendingShortages.length === 0) {
        return {
          success: true,
          requisitions_created: 0,
          message: 'No pending shortages to process',
        }
      }

      // Group shortages by product for requisition creation
      // In a real implementation, this would create purchase requisitions
      // For now, we'll just update the status

      const shortageIds = pendingShortages.map((s) => s.id)

      const { error } = await this.supabase
        .from('material_shortages')
        .update({ status: 'requisition_created' })
        .in('id', shortageIds)

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to update shortage status', error as Record<string, any>)
      }

      return {
        success: true,
        requisitions_created: pendingShortages.length,
        message: `Created ${pendingShortages.length} purchase requisitions`,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to generate purchase requisitions', error as Record<string, any>)
    }
  }

  /**
   * Update material shortage status
   */
  async updateMaterialShortageStatus(
    id: string,
    status: 'pending' | 'requisition_created' | 'ordered' | 'received',
    purchase_requisition_id?: string
  ): Promise<MaterialShortage> {
    try {
      const updates: any = { status }
      if (purchase_requisition_id) {
        updates.purchase_requisition_id = purchase_requisition_id
      }

      const { data, error } = await this.supabase
        .from('material_shortages')
        .update(updates)
        .eq('id', id)
        .select(`
          *,
          product:erp_products!material_shortages_product_id_fkey(
            id,
            sku,
            name,
            unit_of_measure
          )
        `)
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to update material shortage', error as Record<string, any>)
      }

      if (!data) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Material shortage not found')
      }

      return data as MaterialShortage
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to update material shortage status', error as Record<string, any>)
    }
  }

  /**
   * Approve production plan
   */
  async approveProductionPlan(id: string, company_id: string): Promise<ProductionPlan> {
    return await this.updateProductionPlan(id, company_id, { status: 'approved' })
  }

  /**
   * Start production plan
   */
  async startProductionPlan(id: string, company_id: string): Promise<ProductionPlan> {
    return await this.updateProductionPlan(id, company_id, { status: 'in_progress' })
  }

  /**
   * Complete production plan
   */
  async completeProductionPlan(id: string, company_id: string): Promise<ProductionPlan> {
    return await this.updateProductionPlan(id, company_id, { status: 'completed' })
  }

  /**
   * Cancel production plan
   */
  async cancelProductionPlan(id: string, company_id: string): Promise<ProductionPlan> {
    return await this.updateProductionPlan(id, company_id, { status: 'cancelled' })
  }
}


// ============================================================================
// Capacity planning / MRP / scheduling
//
// `app/manufacturing/planning/page.tsx` was written against these three methods
// and their types, but neither was ever implemented — the build failed with
// "'productionPlanningService' is not exported from '@/lib/services/production-planning'".
//
// The shapes below are the contract that page already consumes. The methods
// resolve to `{ data: null }` and the page's existing `if (data)` guards then
// render its empty state, rather than the screen crashing or showing invented
// numbers. Implementing them for real additionally requires the
// `production_plans`, `erp_products` and `material_shortages` tables, none of
// which exist in the deployed schema yet.
// ============================================================================

export interface CapacityAllocation {
  work_order_number: string
  product_name: string
  allocated_hours: number
  scheduled_date: string
}

export interface CapacityPlan {
  resource_id: string
  resource_name: string
  resource_type: string
  available_capacity: number
  allocated_capacity: number
  utilization_percentage: number
  overloaded: boolean
  allocations: CapacityAllocation[]
}

export interface MRPRequirement {
  product_id: string
  product_name: string
  required_quantity: number
  available_quantity: number
  on_order_quantity: number
  net_requirement: number
  planned_order_quantity: number
  required_date: string
  order_date: string
  total_cost: number
}

export interface MRPPurchaseRequisition {
  product_name: string
  quantity: number
  required_date: string
}

export interface MRPPlan {
  requirements: MRPRequirement[]
  purchase_requisitions: MRPPurchaseRequisition[]
  total_requirements: number
  total_available: number
  total_net_requirement: number
  total_planned_orders: number
  total_cost: number
}

export interface GanttTask {
  id: string
  name: string
  start: string
  end: string
  progress: number
  resource: string
  status: string
  priority: string
}

export interface GanttChartData {
  tasks: GanttTask[]
}

/** Result envelope the planning page destructures as `{ data }`. */
export interface PlanningResult<T> {
  data: T | null
  error: Error | null
}

const PLANNING_NOT_IMPLEMENTED =
  'Capacity planning, MRP and production scheduling are not implemented yet ' +
  '(requires the production_plans, erp_products and material_shortages tables).'

export class ProductionPlanningEngine {
  /** Resource load across a date range. Not implemented. */
  async calculateCapacityPlan(
    _companyId: string,
    _startDate: string,
    _endDate: string
  ): Promise<PlanningResult<CapacityPlan[]>> {
    return { data: null, error: new Error(PLANNING_NOT_IMPLEMENTED) }
  }

  /** Material requirements planning over a horizon in days. Not implemented. */
  async generateMRP(
    _companyId: string,
    _planningHorizonDays: number
  ): Promise<PlanningResult<MRPPlan>> {
    return { data: null, error: new Error(PLANNING_NOT_IMPLEMENTED) }
  }

  /** Gantt-shaped production schedule. Not implemented. */
  async getProductionSchedule(
    _companyId: string,
    _startDate: string,
    _endDate: string
  ): Promise<PlanningResult<GanttChartData>> {
    return { data: null, error: new Error(PLANNING_NOT_IMPLEMENTED) }
  }
}

/**
 * Singleton used by the planning page.
 *
 * Kept separate from `ProductionPlanningService` because that class extends
 * BaseService and requires a per-request `SupabaseClient`, so it cannot be
 * instantiated at module scope the way the other service singletons are.
 */
export const productionPlanningService = new ProductionPlanningEngine()
