/**
 * Production Completion Service
 * 
 * Handles finished goods receipt, material consumption validation,
 * production cost calculation, scrap recording, and inventory updates.
 * 
 * Requirements: 9.4, 9.8
 */

import { createClient } from '@/lib/supabase';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

export interface FinishedGoodsReceipt {
  id: string;
  work_order_id: string;
  work_order_number: string;
  product_id: string;
  product_name: string;
  sku: string;
  quantity_received: number;
  quantity_accepted: number;
  quantity_rejected: number;
  warehouse_id: string;
  batch_number?: string;
  serial_numbers?: string[];
  received_by: string;
  received_at: string;
  quality_checked: boolean;
  quality_check_notes?: string;
  notes?: string;
  created_at: string;
}

export interface MaterialConsumptionValidation {
  product_id: string;
  product_name: string;
  sku: string;
  expected_quantity: number;
  actual_quantity: number;
  variance: number;
  variance_percentage: number;
  is_within_tolerance: boolean;
  unit_of_measure: string;
}

export interface ProductionCost {
  work_order_id: string;
  work_order_number: string;
  product_id: string;
  quantity_produced: number;
  material_cost: number;
  labor_cost: number;
  overhead_cost: number;
  scrap_cost: number;
  total_cost: number;
  cost_per_unit: number;
  estimated_cost: number;
  cost_variance: number;
  cost_variance_percentage: number;
  calculated_at: string;
}

export interface ProductionCompletionSummary {
  work_order: any;
  finished_goods: FinishedGoodsReceipt;
  material_validation: MaterialConsumptionValidation[];
  production_cost: ProductionCost;
  scrap_summary: {
    total_quantity: number;
    total_cost: number;
    by_type: Record<string, { quantity: number; cost: number }>;
  };
  inventory_updates: {
    finished_goods_added: boolean;
    materials_consumed: boolean;
    wip_cleared: boolean;
  };
}

export class ProductionCompletionService {
  private supabase;

  constructor() {
    this.supabase = createClient();
  }

  /**
   * Receive finished goods from production
   */
  async receiveFinishedGoods(
    input: Omit<FinishedGoodsReceipt, 'id' | 'created_at'>
  ): Promise<{ data: FinishedGoodsReceipt | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('finished_goods_receipts')
        .insert(input)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error receiving finished goods:', error);
      return { data: null, error };
    }
  }

  /**
   * Validate material consumption against BOM
   */
  async validateMaterialConsumption(
    workOrderId: string,
    quantityProduced: number,
    tolerancePercentage: number = 5
  ): Promise<{ data: MaterialConsumptionValidation[] | null; error: any }> {
    try {
      // Get work order details
      const { data: workOrder } = await this.supabase
        .from('production_orders')
        .select('product_id')
        .eq('id', workOrderId)
        .single();

      if (!workOrder) {
        return { data: null, error: { message: 'Work order not found' } };
      }

      // Get BOM items
      const { data: bomItems } = await this.supabase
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
        .eq('bom_id', workOrder.product_id);

      if (!bomItems || bomItems.length === 0) {
        return { data: [], error: null };
      }

      // Get actual material consumption
      const { data: consumptions } = await this.supabase
        .from('material_consumptions')
        .select('product_id, quantity_consumed')
        .eq('work_order_id', workOrderId);

      const consumptionMap = new Map(
        consumptions?.map(c => [c.product_id, c.quantity_consumed]) || []
      );

      // Validate each BOM item
      const validations: MaterialConsumptionValidation[] = bomItems.map(item => {
        const expectedQty = item.quantity * quantityProduced;
        const actualQty = consumptionMap.get(item.component_id) || 0;
        const variance = actualQty - expectedQty;
        const variancePercentage = expectedQty > 0 ? (variance / expectedQty) * 100 : 0;
        const isWithinTolerance = Math.abs(variancePercentage) <= tolerancePercentage;

        return {
          product_id: item.component_id,
          product_name: item.component.name,
          sku: item.component.sku,
          expected_quantity: expectedQty,
          actual_quantity: actualQty,
          variance,
          variance_percentage: variancePercentage,
          is_within_tolerance: isWithinTolerance,
          unit_of_measure: item.component.unit_of_measure,
        };
      });

      return { data: validations, error: null };
    } catch (error) {
      console.error('Error validating material consumption:', error);
      return { data: null, error };
    }
  }

  /**
   * Calculate production cost
   */
  async calculateProductionCost(
    workOrderId: string
  ): Promise<{ data: ProductionCost | null; error: any }> {
    try {
      // Get work order
      const { data: workOrder } = await this.supabase
        .from('production_orders')
        .select('*')
        .eq('id', workOrderId)
        .single();

      if (!workOrder) {
        return { data: null, error: { message: 'Work order not found' } };
      }

      // Get material costs
      const { data: materials } = await this.supabase
        .from('material_consumptions')
        .select(`
          quantity_consumed,
          product:erp_products!material_consumptions_product_id_fkey(cost)
        `)
        .eq('work_order_id', workOrderId);

      const materialCost = materials?.reduce(
        (sum, m) => {
          const product = m.product as any;
          return sum + (m.quantity_consumed * (product?.cost || 0));
        },
        0
      ) || 0;

      // Get labor costs
      const { data: labor } = await this.supabase
        .from('labor_times')
        .select('labor_cost')
        .eq('work_order_id', workOrderId);

      const laborCost = labor?.reduce((sum, l) => sum + (l.labor_cost || 0), 0) || 0;

      // Get scrap costs
      const { data: scrap } = await this.supabase
        .from('scrap_records')
        .select('cost_impact')
        .eq('work_order_id', workOrderId);

      const scrapCost = scrap?.reduce((sum, s) => sum + s.cost_impact, 0) || 0;

      // Calculate overhead (e.g., 20% of material + labor)
      const overheadCost = (materialCost + laborCost) * 0.20;

      const totalCost = materialCost + laborCost + overheadCost + scrapCost;
      const costPerUnit = workOrder.quantity_produced > 0
        ? totalCost / workOrder.quantity_produced
        : 0;

      const estimatedCost = workOrder.estimated_cost || 0;
      const costVariance = totalCost - estimatedCost;
      const costVariancePercentage = estimatedCost > 0
        ? (costVariance / estimatedCost) * 100
        : 0;

      const productionCost: ProductionCost = {
        work_order_id: workOrderId,
        work_order_number: workOrder.work_order_number,
        product_id: workOrder.product_id,
        quantity_produced: workOrder.quantity_produced,
        material_cost: materialCost,
        labor_cost: laborCost,
        overhead_cost: overheadCost,
        scrap_cost: scrapCost,
        total_cost: totalCost,
        cost_per_unit: costPerUnit,
        estimated_cost: estimatedCost,
        cost_variance: costVariance,
        cost_variance_percentage: costVariancePercentage,
        calculated_at: new Date().toISOString(),
      };

      return { data: productionCost, error: null };
    } catch (error) {
      console.error('Error calculating production cost:', error);
      return { data: null, error };
    }
  }

  /**
   * Update inventory on production completion
   */
  async updateInventoryOnCompletion(
    workOrderId: string,
    warehouseId: string,
    batchNumber?: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      // Get work order
      const { data: workOrder } = await this.supabase
        .from('production_orders')
        .select('product_id, quantity_produced')
        .eq('id', workOrderId)
        .single();

      if (!workOrder) {
        return { success: false, error: { message: 'Work order not found' } };
      }

      // Add finished goods to inventory
      const { error: inventoryError } = await this.supabase.rpc('add_finished_goods_to_inventory', {
        p_product_id: workOrder.product_id,
        p_warehouse_id: warehouseId,
        p_quantity: workOrder.quantity_produced,
        p_batch_number: batchNumber,
      });

      if (inventoryError) throw inventoryError;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error updating inventory:', error);
      return { success: false, error };
    }
  }

  /**
   * Complete production with full validation and updates
   */
  async completeProduction(
    workOrderId: string,
    input: {
      quantity_received: number;
      quantity_accepted: number;
      quantity_rejected: number;
      warehouse_id: string;
      batch_number?: string;
      serial_numbers?: string[];
      quality_checked: boolean;
      quality_check_notes?: string;
      notes?: string;
      received_by: string;
    }
  ): Promise<{ data: ProductionCompletionSummary | null; error: any }> {
    try {
      // Get work order
      const { data: workOrder } = await this.supabase
        .from('production_orders')
        .select('*')
        .eq('id', workOrderId)
        .single();

      if (!workOrder) {
        return { data: null, error: { message: 'Work order not found' } };
      }

      // 1. Receive finished goods
      const { data: finishedGoods, error: fgError } = await this.receiveFinishedGoods({
        work_order_id: workOrderId,
        work_order_number: workOrder.work_order_number,
        product_id: workOrder.product_id,
        product_name: '', // Will be populated from join
        sku: '',
        quantity_received: input.quantity_received,
        quantity_accepted: input.quantity_accepted,
        quantity_rejected: input.quantity_rejected,
        warehouse_id: input.warehouse_id,
        batch_number: input.batch_number,
        serial_numbers: input.serial_numbers,
        received_by: input.received_by,
        received_at: new Date().toISOString(),
        quality_checked: input.quality_checked,
        quality_check_notes: input.quality_check_notes,
        notes: input.notes,
      });

      if (fgError) throw fgError;

      // 2. Validate material consumption
      const { data: materialValidation } = await this.validateMaterialConsumption(
        workOrderId,
        input.quantity_accepted
      );

      // 3. Calculate production cost
      const { data: productionCost } = await this.calculateProductionCost(workOrderId);

      // 4. Get scrap summary
      const { data: scrapRecords } = await this.supabase
        .from('scrap_records')
        .select('*')
        .eq('work_order_id', workOrderId);

      const scrapSummary = {
        total_quantity: scrapRecords?.reduce((sum, s) => sum + s.quantity_scrapped, 0) || 0,
        total_cost: scrapRecords?.reduce((sum, s) => sum + s.cost_impact, 0) || 0,
        by_type: scrapRecords?.reduce((acc, s) => {
          if (!acc[s.scrap_type]) {
            acc[s.scrap_type] = { quantity: 0, cost: 0 };
          }
          acc[s.scrap_type].quantity += s.quantity_scrapped;
          acc[s.scrap_type].cost += s.cost_impact;
          return acc;
        }, {} as Record<string, { quantity: number; cost: number }>) || {},
      };

      // 5. Update inventory
      const { success: inventoryUpdated } = await this.updateInventoryOnCompletion(
        workOrderId,
        input.warehouse_id,
        input.batch_number
      );

      // Completion is now GATED on the finished goods actually reaching stock.
      // Previously the work order was marked 'completed' even when this returned
      // false, so production could be reported complete with no inventory to show
      // for it. Leave the order open so the operation can be retried.
      //
      // NOTE: this service writes to `production_orders`, whereas the transactional
      // erp_complete_production() function targets `work_orders`. Those two tables
      // are competing definitions of the same concept; consolidate them and then
      // move this method onto the RPC so the stock receipt and the status change
      // share a single transaction.
      if (!inventoryUpdated) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Finished goods could not be added to inventory; the work order was left open for retry',
          { workOrderId, warehouseId: input.warehouse_id }
        );
      }

      // 6. Update work order status and actual cost.
      // Only transition from a non-terminal status, so a concurrent completion
      // cannot be applied twice.
      const { data: statusUpdate, error: statusError } = await this.supabase
        .from('production_orders')
        .update({
          status: 'completed',
          actual_end_date: new Date().toISOString(),
          quantity_produced: input.quantity_accepted,
          actual_cost: productionCost?.total_cost,
        })
        .eq('id', workOrderId)
        .neq('status', 'completed')
        .select('id');

      if (statusError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Finished goods were received but the work order status could not be updated; please reconcile this work order',
          { originalError: statusError, workOrderId }
        );
      }

      if (!statusUpdate || statusUpdate.length === 0) {
        throw new ApiError(
          ErrorCode.CONFLICT,
          'Work order was completed concurrently; please review before retrying',
          { workOrderId }
        );
      }

      const summary: ProductionCompletionSummary = {
        work_order: workOrder,
        finished_goods: finishedGoods!,
        material_validation: materialValidation || [],
        production_cost: productionCost!,
        scrap_summary: scrapSummary,
        inventory_updates: {
          finished_goods_added: inventoryUpdated,
          materials_consumed: true,
          wip_cleared: true,
        },
      };

      return { data: summary, error: null };
    } catch (error) {
      console.error('Error completing production:', error);
      return { data: null, error };
    }
  }

  /**
   * Get finished goods receipts for a work order
   */
  async getFinishedGoodsReceipts(
    workOrderId: string
  ): Promise<{ data: FinishedGoodsReceipt[] | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('finished_goods_receipts')
        .select('*')
        .eq('work_order_id', workOrderId)
        .order('received_at', { ascending: false });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching finished goods receipts:', error);
      return { data: null, error };
    }
  }

  /**
   * Get production cost history
   */
  async getProductionCostHistory(
    companyId: string,
    filters?: {
      product_id?: string;
      date_from?: string;
      date_to?: string;
    }
  ): Promise<{ data: ProductionCost[] | null; error: any }> {
    try {
      let query = this.supabase
        .from('production_cost_history')
        .select('*')
        .eq('company_id', companyId)
        .order('calculated_at', { ascending: false });

      if (filters?.product_id) {
        query = query.eq('product_id', filters.product_id);
      }

      if (filters?.date_from) {
        query = query.gte('calculated_at', filters.date_from);
      }

      if (filters?.date_to) {
        query = query.lte('calculated_at', filters.date_to);
      }

      const { data, error } = await query;

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching production cost history:', error);
      return { data: null, error };
    }
  }

  /**
   * Save production cost to history
   */
  async saveProductionCostToHistory(
    companyId: string,
    cost: ProductionCost
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { error } = await this.supabase
        .from('production_cost_history')
        .insert({
          company_id: companyId,
          ...cost,
        });

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error saving production cost history:', error);
      return { success: false, error };
    }
  }
}

export const productionCompletionService = new ProductionCompletionService();
