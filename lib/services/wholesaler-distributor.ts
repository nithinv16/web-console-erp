// @ts-nocheck
/**
 * Wholesaler & Distributor Service
 * 
 * Comprehensive service for wholesaler and distributor operations including:
 * - Picking list generation
 * - Multi-warehouse optimization
 * - Consignment stock tracking
 * - Delivery challans
 * - Secondary sales tracking
 * - Distributor reports
 * 
 * @module services/wholesaler-distributor
 */

import { supabase } from '@/lib/supabase';
import { BaseService } from './base';

// =====================================================
// Picking Lists
// =====================================================

export interface PickingList {
  id: string;
  picking_list_number: string;
  warehouse_id?: string;
  picker_id?: string;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  picking_date: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  total_items: number;
  picked_items: number;
  started_at?: string;
  completed_at?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
  company_id: string;
}

export interface PickingListItem {
  id: string;
  picking_list_id: string;
  sales_order_id?: string;
  product_id: string;
  location_code?: string;
  quantity_ordered: number;
  quantity_picked: number;
  status: 'pending' | 'picked' | 'short';
  picked_at?: string;
  notes?: string;
  created_at: string;
}

// =====================================================
// Consignment Stock
// =====================================================

export interface ConsignmentStock {
  id: string;
  consignment_number: string;
  customer_id: string;
  warehouse_id?: string;
  status: 'sent' | 'partial_sold' | 'fully_sold' | 'returned';
  sent_date: string;
  expected_return_date?: string;
  actual_return_date?: string;
  total_value: number;
  sold_value: number;
  returned_value: number;
  notes?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
  company_id: string;
}

// =====================================================
// Delivery Challans
// =====================================================

export interface DeliveryChallan {
  id: string;
  challan_number: string;
  customer_id: string;
  warehouse_id?: string;
  delivery_date: string;
  vehicle_number?: string;
  driver_name?: string;
  driver_phone?: string;
  transporter_name?: string;
  lr_number?: string;
  lr_date?: string;
  status: 'draft' | 'dispatched' | 'in_transit' | 'delivered' | 'cancelled';
  dispatched_at?: string;
  delivered_at?: string;
  delivery_location?: { lat: number; lng: number; address?: string };
  signature_image?: string;
  delivery_notes?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
  company_id: string;
}

// =====================================================
// Secondary Sales
// =====================================================

export interface SecondarySale {
  id: string;
  distributor_id: string;
  retailer_id?: string;
  retailer_name: string;
  sale_date: string;
  product_id: string;
  quantity: number;
  rate: number;
  amount: number;
  reported_by?: string;
  reported_at: string;
  verified: boolean;
  verified_by?: string;
  verified_at?: string;
  notes?: string;
  created_at: string;
  company_id: string;
}

export class WholesalerDistributorService extends BaseService {
  // =====================================================
  // Picking Lists
  // =====================================================

  /**
   * Generate picking list from sales orders
   */
  async generatePickingList(input: {
    warehouse_id?: string;
    sales_order_ids: string[];
    priority?: 'low' | 'normal' | 'high' | 'urgent';
    picking_date?: string;
  }): Promise<PickingList> {
    try {
      // Generate picking list number
      const pickingNumber = await this.generatePickingNumber();

      // Get order items
      const { data: orderItems, error: itemsError } = await supabase
        .from('sales_order_items')
        .select('*, product:products(id, name, location_code)')
        .in('sales_order_id', input.sales_order_ids);

      if (itemsError) throw this.handleError(itemsError);

      // Create picking list
      const { data: pickingList, error: listError } = await supabase
        .from('picking_lists')
        .insert({
          picking_list_number: pickingNumber,
          warehouse_id: input.warehouse_id,
          status: 'pending',
          picking_date: input.picking_date || new Date().toISOString().split('T')[0],
          priority: input.priority || 'normal',
          total_items: orderItems?.length || 0,
          picked_items: 0,
        })
        .select()
        .single();

      if (listError) throw this.handleError(listError);

      // Create picking list items grouped by location
      const items = orderItems?.map(item => ({
        picking_list_id: pickingList.id,
        sales_order_id: item.sales_order_id,
        product_id: item.product_id,
        location_code: item.product?.location_code,
        quantity_ordered: item.quantity,
        quantity_picked: 0,
        status: 'pending' as const,
      })) || [];

      if (items.length > 0) {
        const { error: insertError } = await supabase
          .from('picking_list_items')
          .insert(items);

        if (insertError) throw this.handleError(insertError);
      }

      return pickingList;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  private async generatePickingNumber(): Promise<string> {
    const { data } = await supabase
      .from('picking_lists')
      .select('picking_list_number')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (!data) return 'PL-0001';

    const lastNumber = parseInt(data.picking_list_number.split('-')[1] || '0');
    return `PL-${String(lastNumber + 1).padStart(4, '0')}`;
  }

  /**
   * Update picking list item status
   */
  async updatePickingItem(
    itemId: string,
    quantityPicked: number
  ): Promise<void> {
    try {
      const { data: item, error: fetchError } = await supabase
        .from('picking_list_items')
        .select('quantity_ordered')
        .eq('id', itemId)
        .single();

      if (fetchError) throw this.handleError(fetchError);

      const status = quantityPicked >= item.quantity_ordered ? 'picked' : 'short';

      const { error } = await supabase
        .from('picking_list_items')
        .update({
          quantity_picked: quantityPicked,
          status,
          picked_at: new Date().toISOString(),
        })
        .eq('id', itemId);

      if (error) throw this.handleError(error);
    } catch (error) {
      throw this.handleError(error);
    }
  }

  // =====================================================
  // Multi-Warehouse Optimization
  // =====================================================

  /**
   * Suggest optimal warehouse for order fulfillment
   */
  async suggestOptimalWarehouse(input: {
    customer_location: { lat: number; lng: number };
    product_ids: string[];
    quantities: number[];
  }): Promise<{
    warehouse_id: string;
    warehouse_name: string;
    distance_km: number;
    stock_availability: number; // percentage
    reason: string;
  }[]> {
    try {
      // Get warehouses with stock
      const { data: warehouses, error } = await supabase
        .from('warehouses')
        .select(`
          id,
          name,
          address,
          latitude,
          longitude
        `)
        .eq('is_active', true);

      if (error) throw this.handleError(error);

      // Calculate stock availability and distance for each warehouse
      const suggestions = await Promise.all(
        (warehouses || []).map(async (warehouse) => {
          // Calculate distance (simplified - in production use proper geolocation)
          const distance = this.calculateDistance(
            input.customer_location.lat,
            input.customer_location.lng,
            warehouse.latitude || 0,
            warehouse.longitude || 0
          );

          // Check stock availability
          const { data: stock } = await supabase
            .from('inventory')
            .select('product_id, quantity_available')
            .eq('warehouse_id', warehouse.id)
            .in('product_id', input.product_ids);

          const stockMap = new Map(
            stock?.map(s => [s.product_id, s.quantity_available]) || []
          );

          let availableCount = 0;
          input.product_ids.forEach((productId, index) => {
            const available = stockMap.get(productId) || 0;
            if (available >= input.quantities[index]) {
              availableCount++;
            }
          });

          const availability = (availableCount / input.product_ids.length) * 100;

          return {
            warehouse_id: warehouse.id,
            warehouse_name: warehouse.name,
            distance_km: Math.round(distance),
            stock_availability: Math.round(availability),
            reason: availability === 100
              ? 'Full stock available'
              : availability > 0
              ? 'Partial stock available'
              : 'No stock available',
          };
        })
      );

      // Sort by availability first, then by distance
      return suggestions.sort((a, b) => {
        if (b.stock_availability !== a.stock_availability) {
          return b.stock_availability - a.stock_availability;
        }
        return a.distance_km - b.distance_km;
      });
    } catch (error) {
      throw this.handleError(error);
    }
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) *
        Math.cos(this.toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private toRad(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  // =====================================================
  // Consignment Stock
  // =====================================================

  /**
   * Create consignment stock
   */
  async createConsignment(input: {
    customer_id: string;
    warehouse_id?: string;
    sent_date: string;
    expected_return_date?: string;
    items: Array<{
      product_id: string;
      quantity_sent: number;
      rate: number;
    }>;
    notes?: string;
  }): Promise<ConsignmentStock> {
    try {
      const consignmentNumber = await this.generateConsignmentNumber();

      const { data: consignment, error: consignmentError } = await supabase
        .from('consignment_stock')
        .insert({
          consignment_number: consignmentNumber,
          customer_id: input.customer_id,
          warehouse_id: input.warehouse_id,
          sent_date: input.sent_date,
          expected_return_date: input.expected_return_date,
          status: 'sent',
          notes: input.notes,
        })
        .select()
        .single();

      if (consignmentError) throw this.handleError(consignmentError);

      // Create consignment items
      const items = input.items.map(item => ({
        consignment_id: consignment.id,
        product_id: item.product_id,
        quantity_sent: item.quantity_sent,
        rate: item.rate,
      }));

      const { error: itemsError } = await supabase
        .from('consignment_stock_items')
        .insert(items);

      if (itemsError) throw this.handleError(itemsError);

      return consignment;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  private async generateConsignmentNumber(): Promise<string> {
    const { data } = await supabase
      .from('consignment_stock')
      .select('consignment_number')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (!data) return 'CS-0001';

    const lastNumber = parseInt(data.consignment_number.split('-')[1] || '0');
    return `CS-${String(lastNumber + 1).padStart(4, '0')}`;
  }

  /**
   * Record consignment sale
   */
  async recordConsignmentSale(
    consignmentId: string,
    productId: string,
    quantitySold: number
  ): Promise<void> {
    try {
      const { data: item, error: fetchError } = await supabase
        .from('consignment_stock_items')
        .select('quantity_sent, quantity_sold')
        .eq('consignment_id', consignmentId)
        .eq('product_id', productId)
        .single();

      if (fetchError) throw this.handleError(fetchError);

      const newQuantitySold = item.quantity_sold + quantitySold;

      if (newQuantitySold > item.quantity_sent) {
        throw new Error('Quantity sold cannot exceed quantity sent');
      }

      const { error } = await supabase
        .from('consignment_stock_items')
        .update({ quantity_sold: newQuantitySold })
        .eq('consignment_id', consignmentId)
        .eq('product_id', productId);

      if (error) throw this.handleError(error);
    } catch (error) {
      throw this.handleError(error);
    }
  }

  // =====================================================
  // Delivery Challans
  // =====================================================

  /**
   * Create delivery challan with multiple invoices
   */
  async createDeliveryChallan(input: {
    customer_id: string;
    warehouse_id?: string;
    delivery_date: string;
    invoice_ids: string[];
    vehicle_number?: string;
    driver_name?: string;
    driver_phone?: string;
    transporter_name?: string;
    lr_number?: string;
    lr_date?: string;
  }): Promise<DeliveryChallan> {
    try {
      const challanNumber = await this.generateChallanNumber();

      const { data: challan, error: challanError } = await supabase
        .from('delivery_challans')
        .insert({
          challan_number: challanNumber,
          customer_id: input.customer_id,
          warehouse_id: input.warehouse_id,
          delivery_date: input.delivery_date,
          vehicle_number: input.vehicle_number,
          driver_name: input.driver_name,
          driver_phone: input.driver_phone,
          transporter_name: input.transporter_name,
          lr_number: input.lr_number,
          lr_date: input.lr_date,
          status: 'draft',
        })
        .select()
        .single();

      if (challanError) throw this.handleError(challanError);

      // Link invoices to challan
      const invoiceLinks = input.invoice_ids.map(invoiceId => ({
        challan_id: challan.id,
        invoice_id: invoiceId,
      }));

      const { error: linksError } = await supabase
        .from('delivery_challan_invoices')
        .insert(invoiceLinks);

      if (linksError) throw this.handleError(linksError);

      return challan;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  private async generateChallanNumber(): Promise<string> {
    const { data } = await supabase
      .from('delivery_challans')
      .select('challan_number')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (!data) return 'DC-0001';

    const lastNumber = parseInt(data.challan_number.split('-')[1] || '0');
    return `DC-${String(lastNumber + 1).padStart(4, '0')}`;
  }

  // =====================================================
  // Secondary Sales
  // =====================================================

  /**
   * Record secondary sale
   */
  async recordSecondarySale(input: {
    distributor_id: string;
    retailer_id?: string;
    retailer_name: string;
    sale_date: string;
    product_id: string;
    quantity: number;
    rate: number;
    notes?: string;
  }): Promise<SecondarySale> {
    try {
      const amount = input.quantity * input.rate;

      const { data, error } = await supabase
        .from('secondary_sales')
        .insert({
          distributor_id: input.distributor_id,
          retailer_id: input.retailer_id,
          retailer_name: input.retailer_name,
          sale_date: input.sale_date,
          product_id: input.product_id,
          quantity: input.quantity,
          rate: input.rate,
          amount,
          notes: input.notes,
        })
        .select()
        .single();

      if (error) throw this.handleError(error);

      return data;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  // =====================================================
  // Distributor Reports
  // =====================================================

  /**
   * Get distributor dashboard metrics
   */
  async getDistributorDashboard(distributorId: string, fromDate: string, toDate: string): Promise<{
    territory_sales: Array<{ territory: string; sales: number }>;
    retailer_outstanding: Array<{ retailer_id: string; retailer_name: string; outstanding: number }>;
    scheme_performance: Array<{ scheme_name: string; discount_given: number; sales: number }>;
    inventory_turnover: number;
  }> {
    try {
      // This is a simplified version - in production, implement proper aggregations
      return {
        territory_sales: [],
        retailer_outstanding: [],
        scheme_performance: [],
        inventory_turnover: 0,
      };
    } catch (error) {
      throw this.handleError(error);
    }
  }
}

export const wholesalerDistributorService = new WholesalerDistributorService();
