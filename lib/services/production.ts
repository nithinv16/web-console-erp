/**
 * Production Order Management Service
 * 
 * Handles production planning, scheduling, material availability checking,
 * material reservation, and production order execution.
 * 
 * Requirements: 9.2, 9.6, 9.9
 */

import { createClient } from '@/lib/supabase';
import { escapeOrValue } from '@/lib/utils/postgrest';

export interface ProductionOrder {
  id: string;
  company_id: string;
  work_order_number: string;
  product_id: string;
  sales_order_id?: string;
  quantity_to_produce: number;
  quantity_produced: number;
  status: 'planned' | 'released' | 'in_progress' | 'completed' | 'cancelled' | 'on_hold';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  production_line_id?: string;
  warehouse_id?: string;
  planned_start_date?: string;
  planned_end_date?: string;
  actual_start_date?: string;
  actual_end_date?: string;
  due_date?: string;
  estimated_cost?: number;
  actual_cost?: number;
  notes?: string;
  created_by?: string;
  assigned_to?: string;
  created_at: string;
  updated_at: string;
}

export interface MaterialRequirement {
  id: string;
  work_order_id: string;
  product_id: string;
  product_name: string;
  sku: string;
  required_quantity: number;
  available_quantity: number;
  reserved_quantity: number;
  allocated_quantity: number;
  shortage: number;
  unit_of_measure: string;
  is_available: boolean;
  warehouse_id?: string;
}

export interface MaterialReservation {
  id: string;
  work_order_id: string;
  product_id: string;
  warehouse_id: string;
  batch_number?: string;
  serial_number?: string;
  quantity_reserved: number;
  quantity_consumed: number;
  reserved_at: string;
  reserved_by: string;
  status: 'reserved' | 'consumed' | 'released';
}

export interface ProductionSchedule {
  id: string;
  company_id: string;
  work_order_id: string;
  production_line_id?: string;
  scheduled_date: string;
  scheduled_start_time?: string;
  scheduled_end_time?: string;
  estimated_duration_hours?: number;
  priority_score: number;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'rescheduled';
  actual_start_time?: string;
  actual_end_time?: string;
  notes?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export class ProductionService {
  private supabase;

  constructor() {
    this.supabase = createClient();
  }

  /**
   * Get all production orders for a company
   */
  async getProductionOrders(
    companyId: string,
    filters?: {
      status?: string | string[];
      priority?: string | string[];
      product_id?: string;
      warehouse_id?: string;
      date_from?: string;
      date_to?: string;
      search?: string;
    }
  ): Promise<{ data: ProductionOrder[] | null; error: any }> {
    try {
      let query = this.supabase
        .from('production_orders')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (filters?.status) {
        if (Array.isArray(filters.status)) {
          query = query.in('status', filters.status);
        } else {
          query = query.eq('status', filters.status);
        }
      }

      if (filters?.priority) {
        if (Array.isArray(filters.priority)) {
          query = query.in('priority', filters.priority);
        } else {
          query = query.eq('priority', filters.priority);
        }
      }

      if (filters?.product_id) {
        query = query.eq('product_id', filters.product_id);
      }

      if (filters?.warehouse_id) {
        query = query.eq('warehouse_id', filters.warehouse_id);
      }

      if (filters?.date_from) {
        query = query.gte('planned_start_date', filters.date_from);
      }

      if (filters?.date_to) {
        query = query.lte('planned_end_date', filters.date_to);
      }

      if (filters?.search) {
        query = query.or(
          `work_order_number.ilike.%${escapeOrValue(filters.search)}%,notes.ilike.%${escapeOrValue(filters.search)}%`
        );
      }

      const { data, error } = await query;

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching production orders:', error);
      return { data: null, error };
    }
  }

  /**
   * Get a single production order by ID
   */
  async getProductionOrderById(
    orderId: string
  ): Promise<{ data: ProductionOrder | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('production_orders')
        .select('*')
        .eq('id', orderId)
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching production order:', error);
      return { data: null, error };
    }
  }

  /**
   * Create a new production order
   */
  async createProductionOrder(
    input: Omit<ProductionOrder, 'id' | 'created_at' | 'updated_at'>
  ): Promise<{ data: ProductionOrder | null; error: any }> {
    try {
      // Generate work order number if not provided
      if (!input.work_order_number) {
        const { data: numberData } = await this.generateWorkOrderNumber(input.company_id);
        if (numberData) {
          input.work_order_number = numberData;
        }
      }

      const { data, error } = await this.supabase
        .from('production_orders')
        .insert(input)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error creating production order:', error);
      return { data: null, error };
    }
  }

  /**
   * Update a production order
   */
  async updateProductionOrder(
    orderId: string,
    updates: Partial<ProductionOrder>
  ): Promise<{ data: ProductionOrder | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('production_orders')
        .update(updates)
        .eq('id', orderId)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error updating production order:', error);
      return { data: null, error };
    }
  }

  /**
   * Delete a production order
   */
  async deleteProductionOrder(
    orderId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { error } = await this.supabase
        .from('production_orders')
        .delete()
        .eq('id', orderId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error deleting production order:', error);
      return { success: false, error };
    }
  }

  /**
   * Check material availability for a production order
   */
  async checkMaterialAvailability(
    companyId: string,
    productId: string,
    quantity: number,
    warehouseId?: string
  ): Promise<{ data: MaterialRequirement[] | null; error: any }> {
    try {
      // Get BOM for the product
      const { data: bomItems, error: bomError } = await this.supabase
        .from('bom_items')
        .select(`
          *,
          component:erp_products!bom_items_component_id_fkey(
            id,
            sku,
            name,
            unit_of_measure
          )
        `)
        .eq('bom_id', productId);

      if (bomError) throw bomError;

      if (!bomItems || bomItems.length === 0) {
        return { data: [], error: null };
      }

      const requirements: MaterialRequirement[] = [];

      for (const item of bomItems) {
        const requiredQty = item.quantity * quantity;

        // Get available inventory
        let inventoryQuery = this.supabase
          .from('inventory')
          .select('quantity_available, quantity_reserved')
          .eq('product_id', item.component_id)
          .eq('company_id', companyId);

        if (warehouseId) {
          inventoryQuery = inventoryQuery.eq('warehouse_id', warehouseId);
        }

        const { data: inventory } = await inventoryQuery;

        const availableQty = inventory?.reduce((sum, inv) => sum + inv.quantity_available, 0) || 0;
        const reservedQty = inventory?.reduce((sum, inv) => sum + inv.quantity_reserved, 0) || 0;
        const shortage = Math.max(0, requiredQty - availableQty);

        requirements.push({
          id: item.id,
          work_order_id: '',
          product_id: item.component_id,
          product_name: item.component.name,
          sku: item.component.sku,
          required_quantity: requiredQty,
          available_quantity: availableQty,
          reserved_quantity: reservedQty,
          allocated_quantity: 0,
          shortage,
          unit_of_measure: item.component.unit_of_measure,
          is_available: shortage === 0,
          warehouse_id: warehouseId,
        });
      }

      return { data: requirements, error: null };
    } catch (error) {
      console.error('Error checking material availability:', error);
      return { data: null, error };
    }
  }

  /**
   * Reserve materials for a production order
   */
  async reserveMaterials(
    workOrderId: string,
    materials: Array<{
      product_id: string;
      warehouse_id: string;
      quantity: number;
      batch_number?: string;
      serial_number?: string;
    }>,
    userId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const reservations = materials.map(m => ({
        work_order_id: workOrderId,
        product_id: m.product_id,
        warehouse_id: m.warehouse_id,
        batch_number: m.batch_number,
        serial_number: m.serial_number,
        quantity_reserved: m.quantity,
        quantity_consumed: 0,
        reserved_by: userId,
        status: 'reserved' as const,
      }));

      const { error } = await this.supabase
        .from('material_reservations')
        .insert(reservations);

      if (error) throw error;

      // Update inventory reserved quantities
      for (const material of materials) {
        await this.supabase.rpc('update_inventory_reservation', {
          p_product_id: material.product_id,
          p_warehouse_id: material.warehouse_id,
          p_quantity: material.quantity,
        });
      }

      return { success: true, error: null };
    } catch (error) {
      console.error('Error reserving materials:', error);
      return { success: false, error };
    }
  }

  /**
   * Release material reservations
   */
  async releaseMaterialReservations(
    workOrderId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      // Get reservations
      const { data: reservations } = await this.supabase
        .from('material_reservations')
        .select('*')
        .eq('work_order_id', workOrderId)
        .eq('status', 'reserved');

      if (reservations) {
        // Update inventory
        for (const reservation of reservations) {
          await this.supabase.rpc('update_inventory_reservation', {
            p_product_id: reservation.product_id,
            p_warehouse_id: reservation.warehouse_id,
            p_quantity: -reservation.quantity_reserved,
          });
        }

        // Update reservation status
        await this.supabase
          .from('material_reservations')
          .update({ status: 'released' })
          .eq('work_order_id', workOrderId)
          .eq('status', 'reserved');
      }

      return { success: true, error: null };
    } catch (error) {
      console.error('Error releasing material reservations:', error);
      return { success: false, error };
    }
  }

  /**
   * Create production schedule
   */
  async createProductionSchedule(
    input: Omit<ProductionSchedule, 'id' | 'created_at' | 'updated_at'>
  ): Promise<{ data: ProductionSchedule | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('production_schedules')
        .insert(input)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error creating production schedule:', error);
      return { data: null, error };
    }
  }

  /**
   * Get production schedules for a work order
   */
  async getProductionSchedules(
    workOrderId: string
  ): Promise<{ data: ProductionSchedule[] | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('production_schedules')
        .select('*')
        .eq('work_order_id', workOrderId)
        .order('scheduled_date', { ascending: true });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching production schedules:', error);
      return { data: null, error };
    }
  }

  /**
   * Update production schedule
   */
  async updateProductionSchedule(
    scheduleId: string,
    updates: Partial<ProductionSchedule>
  ): Promise<{ data: ProductionSchedule | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('production_schedules')
        .update(updates)
        .eq('id', scheduleId)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error updating production schedule:', error);
      return { data: null, error };
    }
  }

  /**
   * Get material requirements for a work order
   */
  async getMaterialRequirements(
    workOrderId: string
  ): Promise<{ data: MaterialRequirement[] | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('material_requirements')
        .select('*')
        .eq('work_order_id', workOrderId);

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching material requirements:', error);
      return { data: null, error };
    }
  }

  /**
   * Generate work order number
   */
  async generateWorkOrderNumber(
    companyId: string
  ): Promise<{ data: string | null; error: any }> {
    try {
      const { data, error } = await this.supabase.rpc('generate_work_order_number', {
        p_company_id: companyId,
      });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error generating work order number:', error);
      // Fallback to simple generation
      const timestamp = Date.now();
      return { data: `WO-${timestamp}`, error: null };
    }
  }

  /**
   * Change production order status
   */
  async changeStatus(
    orderId: string,
    newStatus: ProductionOrder['status'],
    userId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const updates: Partial<ProductionOrder> = {
        status: newStatus,
      };

      // Set timestamps based on status
      if (newStatus === 'in_progress' && !updates.actual_start_date) {
        updates.actual_start_date = new Date().toISOString();
      } else if (newStatus === 'completed' && !updates.actual_end_date) {
        updates.actual_end_date = new Date().toISOString();
      }

      const { error } = await this.supabase
        .from('production_orders')
        .update(updates)
        .eq('id', orderId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error changing production order status:', error);
      return { success: false, error };
    }
  }

  /**
   * Get production orders by priority for scheduling
   */
  async getOrdersByPriority(
    companyId: string,
    status?: string[]
  ): Promise<{ data: ProductionOrder[] | null; error: any }> {
    try {
      let query = this.supabase
        .from('production_orders')
        .select('*')
        .eq('company_id', companyId);

      if (status && status.length > 0) {
        query = query.in('status', status);
      }

      // Order by priority (urgent > high > medium > low) and due date
      query = query.order('priority', { ascending: false }).order('due_date', { ascending: true });

      const { data, error } = await query;

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching orders by priority:', error);
      return { data: null, error };
    }
  }
}

export const productionService = new ProductionService();
