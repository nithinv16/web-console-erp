// @ts-nocheck
/**
 * Work Order & Shop Floor Service
 * 
 * Handles work order execution, material consumption, labor tracking,
 * and work-in-progress management on the shop floor.
 * 
 * Requirements: 9.3
 */

import { createClient } from '@/lib/supabase';

export interface WorkOrderExecution {
  id: string;
  work_order_id: string;
  operation_sequence: number;
  operation_name: string;
  status: 'pending' | 'in_progress' | 'completed' | 'paused';
  started_at?: string;
  completed_at?: string;
  paused_at?: string;
  assigned_to?: string;
  workstation_id?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface MaterialConsumption {
  id: string;
  work_order_id: string;
  product_id: string;
  product_name: string;
  sku: string;
  quantity_consumed: number;
  unit_of_measure: string;
  warehouse_id: string;
  batch_number?: string;
  serial_number?: string;
  consumed_at: string;
  consumed_by: string;
  notes?: string;
  created_at: string;
}

export interface LaborTime {
  id: string;
  work_order_id: string;
  employee_id: string;
  employee_name: string;
  operation_name?: string;
  start_time: string;
  end_time?: string;
  duration_hours?: number;
  hourly_rate?: number;
  labor_cost?: number;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface WorkInProgress {
  id: string;
  work_order_id: string;
  work_order_number: string;
  product_id: string;
  product_name: string;
  quantity_in_progress: number;
  quantity_completed: number;
  quantity_scrapped: number;
  status: string;
  current_operation?: string;
  progress_percentage: number;
  estimated_completion?: string;
  material_cost: number;
  labor_cost: number;
  overhead_cost: number;
  total_cost: number;
  created_at: string;
  updated_at: string;
}

export interface ScrapRecord {
  id: string;
  work_order_id: string;
  product_id: string;
  quantity_scrapped: number;
  reason: string;
  scrap_type: 'material' | 'production' | 'quality';
  cost_impact: number;
  recorded_by: string;
  recorded_at: string;
  notes?: string;
}

export class WorkOrderService {
  private supabase;

  constructor() {
    this.supabase = createClient();
  }

  /**
   * Start production on a work order
   */
  async startProduction(
    workOrderId: string,
    userId: string,
    workstationId?: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      // Update work order status
      const { error: orderError } = await this.supabase
        .from('production_orders')
        .update({
          status: 'in_progress',
          actual_start_date: new Date().toISOString(),
        })
        .eq('id', workOrderId);

      if (orderError) throw orderError;

      // Create work order execution record
      const { error: execError } = await this.supabase
        .from('work_order_executions')
        .insert({
          work_order_id: workOrderId,
          operation_sequence: 1,
          operation_name: 'Production',
          status: 'in_progress',
          started_at: new Date().toISOString(),
          assigned_to: userId,
          workstation_id: workstationId,
        });

      if (execError) throw execError;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error starting production:', error);
      return { success: false, error };
    }
  }

  /**
   * Complete production on a work order
   */
  async completeProduction(
    workOrderId: string,
    quantityProduced: number,
    userId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      // Update work order
      const { error: orderError } = await this.supabase
        .from('production_orders')
        .update({
          status: 'completed',
          actual_end_date: new Date().toISOString(),
          quantity_produced: quantityProduced,
        })
        .eq('id', workOrderId);

      if (orderError) throw orderError;

      // Complete execution record
      const { error: execError } = await this.supabase
        .from('work_order_executions')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
        })
        .eq('work_order_id', workOrderId)
        .eq('status', 'in_progress');

      if (execError) throw execError;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error completing production:', error);
      return { success: false, error };
    }
  }

  /**
   * Pause production on a work order
   */
  async pauseProduction(
    workOrderId: string,
    reason?: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { error } = await this.supabase
        .from('work_order_executions')
        .update({
          status: 'paused',
          paused_at: new Date().toISOString(),
          notes: reason,
        })
        .eq('work_order_id', workOrderId)
        .eq('status', 'in_progress');

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error pausing production:', error);
      return { success: false, error };
    }
  }

  /**
   * Resume production on a work order
   */
  async resumeProduction(
    workOrderId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { error } = await this.supabase
        .from('work_order_executions')
        .update({
          status: 'in_progress',
          paused_at: null,
        })
        .eq('work_order_id', workOrderId)
        .eq('status', 'paused');

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error resuming production:', error);
      return { success: false, error };
    }
  }

  /**
   * Record material consumption
   */
  async recordMaterialConsumption(
    input: Omit<MaterialConsumption, 'id' | 'created_at'>
  ): Promise<{ data: MaterialConsumption | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('material_consumptions')
        .insert(input)
        .select()
        .single();

      if (error) throw error;

      // Update inventory
      await this.supabase.rpc('consume_inventory', {
        p_product_id: input.product_id,
        p_warehouse_id: input.warehouse_id,
        p_quantity: input.quantity_consumed,
        p_batch_number: input.batch_number,
      });

      return { data, error: null };
    } catch (error) {
      console.error('Error recording material consumption:', error);
      return { data: null, error };
    }
  }

  /**
   * Get material consumptions for a work order
   */
  async getMaterialConsumptions(
    workOrderId: string
  ): Promise<{ data: MaterialConsumption[] | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('material_consumptions')
        .select('*')
        .eq('work_order_id', workOrderId)
        .order('consumed_at', { ascending: false });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching material consumptions:', error);
      return { data: null, error };
    }
  }

  /**
   * Start labor time tracking
   */
  async startLaborTime(
    workOrderId: string,
    employeeId: string,
    employeeName: string,
    operationName?: string
  ): Promise<{ data: LaborTime | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('labor_times')
        .insert({
          work_order_id: workOrderId,
          employee_id: employeeId,
          employee_name: employeeName,
          operation_name: operationName,
          start_time: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error starting labor time:', error);
      return { data: null, error };
    }
  }

  /**
   * End labor time tracking
   */
  async endLaborTime(
    laborTimeId: string,
    hourlyRate?: number
  ): Promise<{ data: LaborTime | null; error: any }> {
    try {
      const endTime = new Date().toISOString();

      // Get the labor time record
      const { data: laborTime } = await this.supabase
        .from('labor_times')
        .select('*')
        .eq('id', laborTimeId)
        .single();

      if (!laborTime) {
        return { data: null, error: { message: 'Labor time record not found' } };
      }

      // Calculate duration
      const startTime = new Date(laborTime.start_time);
      const endTimeDate = new Date(endTime);
      const durationHours = (endTimeDate.getTime() - startTime.getTime()) / (1000 * 60 * 60);
      const laborCost = hourlyRate ? durationHours * hourlyRate : undefined;

      const { data, error } = await this.supabase
        .from('labor_times')
        .update({
          end_time: endTime,
          duration_hours: durationHours,
          hourly_rate: hourlyRate,
          labor_cost: laborCost,
        })
        .eq('id', laborTimeId)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error ending labor time:', error);
      return { data: null, error };
    }
  }

  /**
   * Get labor times for a work order
   */
  async getLaborTimes(
    workOrderId: string
  ): Promise<{ data: LaborTime[] | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('labor_times')
        .select('*')
        .eq('work_order_id', workOrderId)
        .order('start_time', { ascending: false });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching labor times:', error);
      return { data: null, error };
    }
  }

  /**
   * Get work in progress for a company
   */
  async getWorkInProgress(
    companyId: string
  ): Promise<{ data: WorkInProgress[] | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('work_in_progress_view')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching work in progress:', error);
      return { data: null, error };
    }
  }

  /**
   * Get work in progress for a specific work order
   */
  async getWorkInProgressByOrder(
    workOrderId: string
  ): Promise<{ data: WorkInProgress | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('work_in_progress_view')
        .select('*')
        .eq('work_order_id', workOrderId)
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching work in progress:', error);
      return { data: null, error };
    }
  }

  /**
   * Record scrap
   */
  async recordScrap(
    input: Omit<ScrapRecord, 'id'>
  ): Promise<{ data: ScrapRecord | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('scrap_records')
        .insert(input)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error recording scrap:', error);
      return { data: null, error };
    }
  }

  /**
   * Get scrap records for a work order
   */
  async getScrapRecords(
    workOrderId: string
  ): Promise<{ data: ScrapRecord[] | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('scrap_records')
        .select('*')
        .eq('work_order_id', workOrderId)
        .order('recorded_at', { ascending: false });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching scrap records:', error);
      return { data: null, error };
    }
  }

  /**
   * Update work order progress
   */
  async updateProgress(
    workOrderId: string,
    quantityCompleted: number,
    quantityScrapped?: number
  ): Promise<{ success: boolean; error: any }> {
    try {
      const updates: any = {
        quantity_produced: quantityCompleted,
      };

      const { error } = await this.supabase
        .from('production_orders')
        .update(updates)
        .eq('id', workOrderId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error updating progress:', error);
      return { success: false, error };
    }
  }

  /**
   * Get work order execution details
   */
  async getWorkOrderExecution(
    workOrderId: string
  ): Promise<{ data: WorkOrderExecution | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('work_order_executions')
        .select('*')
        .eq('work_order_id', workOrderId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching work order execution:', error);
      return { data: null, error };
    }
  }
}

export const workOrderService = new WorkOrderService();
