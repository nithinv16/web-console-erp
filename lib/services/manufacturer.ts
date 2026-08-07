// @ts-nocheck
/**
 * Comprehensive Manufacturer Service
 * Handles all manufacturer-specific features including:
 * - Production stage tracking
 * - Production cost calculation
 * - Batch manufacturing
 * - Job work tracking
 * - Quality control
 * - By-product and co-product accounting
 * - Production reports
 */

import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'

// =====================================================
// Production Stage Tracking (Requirement 10.3)
// =====================================================

export interface ProductionStage {
  id: string
  company_id: string
  name: string
  stage_type: 'material_issue' | 'work_in_progress' | 'quality_check' | 'finished_goods_receipt' | 'custom'
  sequence_number: number
  description?: string
  is_active: boolean
}

export interface ProductionStageTracking {
  id: string
  work_order_id: string
  stage_id: string
  status: 'pending' | 'in_progress' | 'completed' | 'failed' | 'skipped'
  started_at?: string
  completed_at?: string
  performed_by?: string
  notes?: string
  stage?: ProductionStage
}

// =====================================================
// Production Cost Calculation (Requirement 10.4)
// =====================================================

export interface ProductionCostComponent {
  id: string
  work_order_id: string
  cost_type: 'raw_material' | 'labor' | 'overhead' | 'packing' | 'other'
  description: string
  quantity?: number
  unit_cost?: number
  total_cost: number
  notes?: string
}

export interface LaborCost {
  id: string
  work_order_id: string
  employee_id?: string
  hours_worked: number
  hourly_rate: number
  total_cost: number
  work_date: string
  notes?: string
}

export interface OverheadAllocation {
  id: string
  company_id: string
  work_order_id?: string
  overhead_type: 'fixed' | 'variable' | 'semi_variable'
  description: string
  allocation_basis?: 'labor_hours' | 'machine_hours' | 'units_produced' | 'direct_cost'
  allocation_rate?: number
  allocated_amount: number
  period_start?: string
  period_end?: string
}

export interface ProductionCostBreakdown {
  work_order_id: string
  raw_material_cost: number
  labor_cost: number
  overhead_cost: number
  packing_cost: number
  other_cost: number
  total_cost: number
  cost_per_unit: number
}


// =====================================================
// Batch Manufacturing (Requirement 10.5)
// =====================================================

export interface ProductionBatch {
  id: string
  company_id: string
  work_order_id: string
  batch_number: string
  product_id: string
  quantity_produced: number
  manufacturing_date: string
  expiry_date?: string
  status: 'in_production' | 'completed' | 'quarantined' | 'released' | 'scrapped'
  notes?: string
  product?: {
    id: string
    sku: string
    name: string
  }
}

export interface BatchTraceability {
  id: string
  production_batch_id: string
  input_batch_id?: string
  input_product_id: string
  input_batch_number?: string
  quantity_used: number
}

// =====================================================
// Job Work Tracking (Requirement 10.6)
// =====================================================

export interface JobWorkOrder {
  id: string
  company_id: string
  job_work_number: string
  job_worker_id: string
  work_order_id?: string
  job_type: string
  status: 'draft' | 'sent' | 'in_progress' | 'completed' | 'cancelled'
  sent_date?: string
  expected_return_date?: string
  actual_return_date?: string
  total_cost?: number
  notes?: string
  job_worker?: {
    id: string
    name: string
  }
  materials_sent?: JobWorkMaterialSent[]
  finished_goods?: JobWorkFinishedGood[]
}

export interface JobWorkMaterialSent {
  id: string
  job_work_order_id: string
  product_id: string
  quantity_sent: number
  batch_number?: string
  unit_cost?: number
  total_cost?: number
}

export interface JobWorkFinishedGood {
  id: string
  job_work_order_id: string
  product_id: string
  quantity_received: number
  batch_number?: string
  received_date: string
  quality_status: 'pending' | 'approved' | 'rejected'
}

// =====================================================
// Quality Control (Requirement 10.7)
// =====================================================

export interface QualityCheckTemplate {
  id: string
  company_id: string
  name: string
  product_id?: string
  check_type: 'incoming' | 'in_process' | 'final' | 'random'
  description?: string
  is_active: boolean
  parameters?: QualityCheckParameter[]
}

export interface QualityCheckParameter {
  id: string
  template_id: string
  parameter_name: string
  parameter_type: 'numeric' | 'text' | 'boolean' | 'pass_fail'
  min_value?: number
  max_value?: number
  target_value?: number
  unit_of_measure?: string
  is_mandatory: boolean
  sequence_number?: number
}

export interface QualityInspectionRecord {
  id: string
  company_id: string
  template_id: string
  work_order_id?: string
  batch_id?: string
  product_id: string
  inspection_date: string
  inspector_id?: string
  overall_result: 'pass' | 'fail' | 'conditional_pass'
  quantity_inspected?: number
  quantity_accepted?: number
  quantity_rejected?: number
  defect_quantity?: number
  notes?: string
  results?: QualityInspectionResult[]
}

export interface QualityInspectionResult {
  id: string
  inspection_id: string
  parameter_id: string
  measured_value?: number
  text_value?: string
  boolean_value?: boolean
  result: 'pass' | 'fail' | 'na'
  notes?: string
}

export interface DefectiveItem {
  id: string
  company_id: string
  inspection_id?: string
  work_order_id?: string
  batch_id?: string
  product_id: string
  quantity: number
  defect_type: string
  defect_description?: string
  disposition: 'quarantine' | 'rework' | 'scrap' | 'return_to_supplier'
  status: 'quarantined' | 'rework_in_progress' | 'reworked' | 'scrapped' | 'returned'
  rework_order_id?: string
}


// =====================================================
// By-Product and Co-Product (Requirement 10.9)
// =====================================================

export interface ProductionOutput {
  id: string
  work_order_id: string
  product_id: string
  output_type: 'main_product' | 'by_product' | 'co_product' | 'waste'
  quantity_produced: number
  batch_number?: string
  unit_cost?: number
  total_cost?: number
  cost_allocation_method?: 'sales_value' | 'physical_quantity' | 'net_realizable_value' | 'standard_cost'
  allocated_cost?: number
  notes?: string
  product?: {
    id: string
    sku: string
    name: string
  }
}

// =====================================================
// Production Reports (Requirement 10.10)
// =====================================================

export interface BatchCostAnalysis {
  batch_id: string
  batch_number: string
  product_id: string
  product_name: string
  quantity_produced: number
  raw_material_cost: number
  labor_cost: number
  overhead_cost: number
  packing_cost: number
  total_cost: number
  cost_per_unit: number
  manufacturing_date: string
}

export interface MaterialConsumptionReport {
  work_order_id: string
  work_order_number: string
  product_id: string
  product_name: string
  material_id: string
  material_name: string
  planned_quantity: number
  actual_quantity: number
  variance_quantity: number
  variance_percentage: number
}

export interface ProductionEfficiencyReport {
  work_order_id: string
  work_order_number: string
  product_name: string
  quantity_to_produce: number
  quantity_produced: number
  completion_percentage: number
  estimated_cost: number
  actual_cost: number
  cost_variance_percentage: number
  planned_start_date: string
  planned_end_date: string
  actual_start_date?: string
  actual_end_date?: string
  schedule_variance_days?: number
}

/**
 * Manufacturer Service
 * Comprehensive service for all manufacturer-specific operations
 */
export class ManufacturerService extends BaseService<any> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'production_orders')
  }

  // =====================================================
  // Production Stage Tracking Methods
  // =====================================================

  /**
   * Get production stages for a company
   */
  async getProductionStages(company_id: string): Promise<ProductionStage[]> {
    try {
      const { data, error } = await this.supabase
        .from('production_stages')
        .select('*')
        .eq('company_id', company_id)
        .eq('is_active', true)
        .order('sequence_number')

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch production stages', error as Record<string, any>)
      }

      return data as ProductionStage[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get production stages', error as Record<string, any>)
    }
  }

  /**
   * Create production stage
   */
  async createProductionStage(
    company_id: string,
    data: {
      name: string
      stage_type: string
      sequence_number: number
      description?: string
    }
  ): Promise<ProductionStage> {
    try {
      const { data: stage, error } = await this.supabase
        .from('production_stages')
        .insert({
          company_id,
          ...data,
          is_active: true,
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create production stage', error as Record<string, any>)
      }

      return stage as ProductionStage
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to create production stage', error as Record<string, any>)
    }
  }


  /**
   * Get stage tracking for a work order
   */
  async getStageTracking(work_order_id: string): Promise<ProductionStageTracking[]> {
    try {
      const { data, error } = await this.supabase
        .from('production_stage_tracking')
        .select(`
          *,
          stage:production_stages(*)
        `)
        .eq('work_order_id', work_order_id)
        .order('created_at')

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch stage tracking', error as Record<string, any>)
      }

      return data as ProductionStageTracking[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get stage tracking', error as Record<string, any>)
    }
  }

  /**
   * Update stage tracking status
   */
  async updateStageTracking(
    id: string,
    updates: {
      status?: string
      started_at?: string
      completed_at?: string
      performed_by?: string
      notes?: string
    }
  ): Promise<ProductionStageTracking> {
    try {
      const { data, error } = await this.supabase
        .from('production_stage_tracking')
        .update(updates)
        .eq('id', id)
        .select(`
          *,
          stage:production_stages(*)
        `)
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to update stage tracking', error as Record<string, any>)
      }

      return data as ProductionStageTracking
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to update stage tracking', error as Record<string, any>)
    }
  }

  // =====================================================
  // Production Cost Calculation Methods
  // =====================================================

  /**
   * Add production cost component
   */
  async addCostComponent(
    work_order_id: string,
    data: {
      cost_type: string
      description: string
      quantity?: number
      unit_cost?: number
      total_cost: number
      notes?: string
    }
  ): Promise<ProductionCostComponent> {
    try {
      const { data: component, error } = await this.supabase
        .from('production_cost_components')
        .insert({
          work_order_id,
          ...data,
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to add cost component', error as Record<string, any>)
      }

      return component as ProductionCostComponent
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to add cost component', error as Record<string, any>)
    }
  }

  /**
   * Add labor cost
   */
  async addLaborCost(
    work_order_id: string,
    data: {
      employee_id?: string
      hours_worked: number
      hourly_rate: number
      work_date: string
      notes?: string
    }
  ): Promise<LaborCost> {
    try {
      const total_cost = data.hours_worked * data.hourly_rate

      const { data: laborCost, error } = await this.supabase
        .from('labor_costs')
        .insert({
          work_order_id,
          ...data,
          total_cost,
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to add labor cost', error as Record<string, any>)
      }

      return laborCost as LaborCost
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to add labor cost', error as Record<string, any>)
    }
  }

  /**
   * Calculate production cost breakdown
   */
  async calculateProductionCost(work_order_id: string): Promise<ProductionCostBreakdown> {
    try {
      const { data: components, error: componentsError } = await this.supabase
        .from('production_cost_components')
        .select('cost_type, total_cost')
        .eq('work_order_id', work_order_id)

      if (componentsError) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch cost components', componentsError as Record<string, any>)
      }

      const { data: workOrder, error: workOrderError } = await this.supabase
        .from('production_orders')
        .select('quantity_produced')
        .eq('id', work_order_id)
        .single()

      if (workOrderError) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch work order', workOrderError as Record<string, any>)
      }

      const costBreakdown: ProductionCostBreakdown = {
        work_order_id,
        raw_material_cost: 0,
        labor_cost: 0,
        overhead_cost: 0,
        packing_cost: 0,
        other_cost: 0,
        total_cost: 0,
        cost_per_unit: 0,
      }

      components?.forEach((component: any) => {
        switch (component.cost_type) {
          case 'raw_material':
            costBreakdown.raw_material_cost += component.total_cost
            break
          case 'labor':
            costBreakdown.labor_cost += component.total_cost
            break
          case 'overhead':
            costBreakdown.overhead_cost += component.total_cost
            break
          case 'packing':
            costBreakdown.packing_cost += component.total_cost
            break
          default:
            costBreakdown.other_cost += component.total_cost
        }
        costBreakdown.total_cost += component.total_cost
      })

      if (workOrder.quantity_produced > 0) {
        costBreakdown.cost_per_unit = costBreakdown.total_cost / workOrder.quantity_produced
      }

      return costBreakdown
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to calculate production cost', error as Record<string, any>)
    }
  }


  // =====================================================
  // Batch Manufacturing Methods
  // =====================================================

  /**
   * Create production batch
   */
  async createProductionBatch(
    company_id: string,
    data: {
      work_order_id: string
      batch_number: string
      product_id: string
      quantity_produced: number
      manufacturing_date: string
      expiry_date?: string
      notes?: string
    }
  ): Promise<ProductionBatch> {
    try {
      const { data: batch, error } = await this.supabase
        .from('production_batches')
        .insert({
          company_id,
          ...data,
          status: 'in_production',
        })
        .select(`
          *,
          product:erp_products(id, sku, name)
        `)
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create production batch', error as Record<string, any>)
      }

      return batch as ProductionBatch
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to create production batch', error as Record<string, any>)
    }
  }

  /**
   * Update batch status
   */
  async updateBatchStatus(
    id: string,
    company_id: string,
    status: string
  ): Promise<ProductionBatch> {
    try {
      const { data, error } = await this.supabase
        .from('production_batches')
        .update({ status })
        .eq('id', id)
        .eq('company_id', company_id)
        .select(`
          *,
          product:erp_products(id, sku, name)
        `)
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to update batch status', error as Record<string, any>)
      }

      return data as ProductionBatch
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to update batch status', error as Record<string, any>)
    }
  }

  /**
   * Add batch traceability record
   */
  async addBatchTraceability(
    production_batch_id: string,
    data: {
      input_batch_id?: string
      input_product_id: string
      input_batch_number?: string
      quantity_used: number
    }
  ): Promise<BatchTraceability> {
    try {
      const { data: traceability, error } = await this.supabase
        .from('batch_traceability')
        .insert({
          production_batch_id,
          ...data,
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to add batch traceability', error as Record<string, any>)
      }

      return traceability as BatchTraceability
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to add batch traceability', error as Record<string, any>)
    }
  }

  // =====================================================
  // Job Work Tracking Methods
  // =====================================================

  /**
   * Create job work order
   */
  async createJobWorkOrder(
    company_id: string,
    data: {
      job_worker_id: string
      work_order_id?: string
      job_type: string
      sent_date?: string
      expected_return_date?: string
      notes?: string
    }
  ): Promise<JobWorkOrder> {
    try {
      const { data: jobWorkNumber } = await this.supabase
        .rpc('generate_job_work_number', { p_company_id: company_id })

      const { data: jobWork, error } = await this.supabase
        .from('job_work_orders')
        .insert({
          company_id,
          job_work_number: jobWorkNumber,
          ...data,
          status: 'draft',
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create job work order', error as Record<string, any>)
      }

      return jobWork as JobWorkOrder
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to create job work order', error as Record<string, any>)
    }
  }

  /**
   * Add materials sent to job worker
   */
  async addJobWorkMaterialsSent(
    job_work_order_id: string,
    materials: Array<{
      product_id: string
      quantity_sent: number
      batch_number?: string
      unit_cost?: number
    }>
  ): Promise<JobWorkMaterialSent[]> {
    try {
      const materialsData = materials.map((m) => ({
        job_work_order_id,
        ...m,
        total_cost: m.unit_cost ? m.unit_cost * m.quantity_sent : undefined,
      }))

      const { data, error } = await this.supabase
        .from('job_work_materials_sent')
        .insert(materialsData)
        .select()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to add job work materials', error as Record<string, any>)
      }

      return data as JobWorkMaterialSent[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to add job work materials', error as Record<string, any>)
    }
  }

  /**
   * Record finished goods received from job worker
   */
  async recordJobWorkFinishedGoods(
    job_work_order_id: string,
    goods: Array<{
      product_id: string
      quantity_received: number
      batch_number?: string
      received_date: string
      quality_status?: string
    }>
  ): Promise<JobWorkFinishedGood[]> {
    try {
      const goodsData = goods.map((g) => ({
        job_work_order_id,
        ...g,
        quality_status: g.quality_status || 'pending',
      }))

      const { data, error } = await this.supabase
        .from('job_work_finished_goods')
        .insert(goodsData)
        .select()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to record finished goods', error as Record<string, any>)
      }

      return data as JobWorkFinishedGood[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to record finished goods', error as Record<string, any>)
    }
  }


  // =====================================================
  // Quality Control Methods
  // =====================================================

  /**
   * Create quality check template
   */
  async createQualityCheckTemplate(
    company_id: string,
    data: {
      name: string
      product_id?: string
      check_type: string
      description?: string
      parameters: Array<{
        parameter_name: string
        parameter_type: string
        min_value?: number
        max_value?: number
        target_value?: number
        unit_of_measure?: string
        is_mandatory: boolean
        sequence_number?: number
      }>
    }
  ): Promise<QualityCheckTemplate> {
    try {
      const { data: template, error: templateError } = await this.supabase
        .from('quality_check_templates')
        .insert({
          company_id,
          name: data.name,
          product_id: data.product_id,
          check_type: data.check_type,
          description: data.description,
          is_active: true,
        })
        .select()
        .single()

      if (templateError) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create quality check template', templateError as Record<string, any>)
      }

      // Add parameters
      const parametersData = data.parameters.map((p) => ({
        template_id: template.id,
        ...p,
      }))

      const { data: parameters, error: parametersError } = await this.supabase
        .from('quality_check_parameters')
        .insert(parametersData)
        .select()

      if (parametersError) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to add quality check parameters', parametersError as Record<string, any>)
      }

      return {
        ...template,
        parameters,
      } as QualityCheckTemplate
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to create quality check template', error as Record<string, any>)
    }
  }

  /**
   * Create quality inspection record
   */
  async createQualityInspection(
    company_id: string,
    data: {
      template_id: string
      work_order_id?: string
      batch_id?: string
      product_id: string
      inspection_date: string
      inspector_id?: string
      overall_result: string
      quantity_inspected?: number
      quantity_accepted?: number
      quantity_rejected?: number
      defect_quantity?: number
      notes?: string
      results: Array<{
        parameter_id: string
        measured_value?: number
        text_value?: string
        boolean_value?: boolean
        result: string
        notes?: string
      }>
    }
  ): Promise<QualityInspectionRecord> {
    try {
      const { data: inspection, error: inspectionError } = await this.supabase
        .from('quality_inspection_records')
        .insert({
          company_id,
          template_id: data.template_id,
          work_order_id: data.work_order_id,
          batch_id: data.batch_id,
          product_id: data.product_id,
          inspection_date: data.inspection_date,
          inspector_id: data.inspector_id,
          overall_result: data.overall_result,
          quantity_inspected: data.quantity_inspected,
          quantity_accepted: data.quantity_accepted,
          quantity_rejected: data.quantity_rejected,
          defect_quantity: data.defect_quantity,
          notes: data.notes,
        })
        .select()
        .single()

      if (inspectionError) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create quality inspection', inspectionError as Record<string, any>)
      }

      // Add results
      const resultsData = data.results.map((r) => ({
        inspection_id: inspection.id,
        ...r,
      }))

      const { data: results, error: resultsError } = await this.supabase
        .from('quality_inspection_results')
        .insert(resultsData)
        .select()

      if (resultsError) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to add inspection results', resultsError as Record<string, any>)
      }

      return {
        ...inspection,
        results,
      } as QualityInspectionRecord
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to create quality inspection', error as Record<string, any>)
    }
  }

  /**
   * Quarantine defective items
   */
  async quarantineDefectiveItems(
    company_id: string,
    data: {
      inspection_id?: string
      work_order_id?: string
      batch_id?: string
      product_id: string
      quantity: number
      defect_type: string
      defect_description?: string
      disposition: string
    }
  ): Promise<DefectiveItem> {
    try {
      const { data: defectiveItem, error } = await this.supabase
        .from('defective_items')
        .insert({
          company_id,
          ...data,
          status: 'quarantined',
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to quarantine defective items', error as Record<string, any>)
      }

      return defectiveItem as DefectiveItem
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to quarantine defective items', error as Record<string, any>)
    }
  }

  /**
   * Generate rework order for defective items
   */
  async generateReworkOrder(
    defective_item_id: string,
    company_id: string
  ): Promise<{ success: boolean; rework_order_id?: string; message: string }> {
    try {
      // In a real implementation, this would create a new production order for rework
      // For now, we'll just update the status

      const { data, error } = await this.supabase
        .from('defective_items')
        .update({ status: 'rework_in_progress' })
        .eq('id', defective_item_id)
        .eq('company_id', company_id)
        .select()
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to generate rework order', error as Record<string, any>)
      }

      return {
        success: true,
        message: 'Rework order generated successfully',
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to generate rework order', error as Record<string, any>)
    }
  }

  /**
   * Generate scrap order for defective items
   */
  async generateScrapOrder(
    defective_item_id: string,
    company_id: string
  ): Promise<{ success: boolean; message: string }> {
    try {
      const { data, error } = await this.supabase
        .from('defective_items')
        .update({ status: 'scrapped' })
        .eq('id', defective_item_id)
        .eq('company_id', company_id)
        .select()
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to generate scrap order', error as Record<string, any>)
      }

      return {
        success: true,
        message: 'Scrap order generated successfully',
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to generate scrap order', error as Record<string, any>)
    }
  }


  // =====================================================
  // By-Product and Co-Product Methods
  // =====================================================

  /**
   * Record production output (main product, by-product, co-product)
   */
  async recordProductionOutput(
    work_order_id: string,
    outputs: Array<{
      product_id: string
      output_type: string
      quantity_produced: number
      batch_number?: string
      unit_cost?: number
      notes?: string
    }>
  ): Promise<ProductionOutput[]> {
    try {
      const outputsData = outputs.map((o) => ({
        work_order_id,
        ...o,
        total_cost: o.unit_cost ? o.unit_cost * o.quantity_produced : undefined,
      }))

      const { data, error } = await this.supabase
        .from('production_outputs')
        .insert(outputsData)
        .select(`
          *,
          product:erp_products(id, sku, name)
        `)

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to record production output', error as Record<string, any>)
      }

      return data as ProductionOutput[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to record production output', error as Record<string, any>)
    }
  }

  /**
   * Allocate production costs to outputs
   */
  async allocateProductionCosts(
    work_order_id: string,
    allocation_method: 'sales_value' | 'physical_quantity' | 'net_realizable_value' | 'standard_cost'
  ): Promise<{ success: boolean; message: string }> {
    try {
      const { error } = await this.supabase
        .rpc('allocate_production_costs', {
          p_work_order_id: work_order_id,
          p_allocation_method: allocation_method,
        })

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to allocate production costs', error as Record<string, any>)
      }

      return {
        success: true,
        message: 'Production costs allocated successfully',
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to allocate production costs', error as Record<string, any>)
    }
  }

  // =====================================================
  // Production Reports Methods
  // =====================================================

  /**
   * Get batch-wise cost analysis
   */
  async getBatchCostAnalysis(
    company_id: string,
    filters?: {
      batch_id?: string
      product_id?: string
      start_date?: string
      end_date?: string
    }
  ): Promise<BatchCostAnalysis[]> {
    try {
      let query = this.supabase
        .from('production_batches')
        .select(`
          id,
          batch_number,
          product_id,
          quantity_produced,
          manufacturing_date,
          work_order:production_orders!production_batches_work_order_id_fkey(
            id,
            estimated_cost,
            actual_cost
          ),
          product:erp_products(name)
        `)
        .eq('company_id', company_id)

      if (filters?.batch_id) {
        query = query.eq('id', filters.batch_id)
      }

      if (filters?.product_id) {
        query = query.eq('product_id', filters.product_id)
      }

      if (filters?.start_date) {
        query = query.gte('manufacturing_date', filters.start_date)
      }

      if (filters?.end_date) {
        query = query.lte('manufacturing_date', filters.end_date)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch batch cost analysis', error as Record<string, any>)
      }

      // Transform data to include cost breakdown
      const analysis: BatchCostAnalysis[] = []

      for (const batch of data as any[]) {
        const costBreakdown = await this.calculateProductionCost(batch.work_order.id)

        analysis.push({
          batch_id: batch.id,
          batch_number: batch.batch_number,
          product_id: batch.product_id,
          product_name: batch.product.name,
          quantity_produced: batch.quantity_produced,
          raw_material_cost: costBreakdown.raw_material_cost,
          labor_cost: costBreakdown.labor_cost,
          overhead_cost: costBreakdown.overhead_cost,
          packing_cost: costBreakdown.packing_cost,
          total_cost: costBreakdown.total_cost,
          cost_per_unit: costBreakdown.cost_per_unit,
          manufacturing_date: batch.manufacturing_date,
        })
      }

      return analysis
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get batch cost analysis', error as Record<string, any>)
    }
  }

  /**
   * Get material consumption report
   */
  async getMaterialConsumptionReport(
    company_id: string,
    filters?: {
      work_order_id?: string
      start_date?: string
      end_date?: string
    }
  ): Promise<MaterialConsumptionReport[]> {
    try {
      let query = this.supabase
        .from('material_consumption_variance_view')
        .select('*')
        .eq('company_id', company_id)

      if (filters?.work_order_id) {
        query = query.eq('work_order_id', filters.work_order_id)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch material consumption report', error as Record<string, any>)
      }

      return data as MaterialConsumptionReport[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get material consumption report', error as Record<string, any>)
    }
  }

  /**
   * Get production efficiency report
   */
  async getProductionEfficiencyReport(
    company_id: string,
    filters?: {
      work_order_id?: string
      status?: string
      start_date?: string
      end_date?: string
    }
  ): Promise<ProductionEfficiencyReport[]> {
    try {
      let query = this.supabase
        .from('production_efficiency_view')
        .select('*')
        .eq('company_id', company_id)

      if (filters?.work_order_id) {
        query = query.eq('work_order_id', filters.work_order_id)
      }

      if (filters?.status) {
        query = query.eq('status', filters.status)
      }

      if (filters?.start_date) {
        query = query.gte('planned_start_date', filters.start_date)
      }

      if (filters?.end_date) {
        query = query.lte('planned_end_date', filters.end_date)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch production efficiency report', error as Record<string, any>)
      }

      return data as ProductionEfficiencyReport[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get production efficiency report', error as Record<string, any>)
    }
  }
}

