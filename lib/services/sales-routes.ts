// @ts-nocheck
/**
 * Sales Routes Service
 * 
 * Manages route-wise order collection for field sales representatives.
 * Supports GPS check-in/check-out and mobile order taking.
 * 
 * @module services/sales-routes
 */

import { supabase } from '@/lib/supabase';
import { BaseService } from './base';

export interface SalesRoute {
  id: string;
  route_code: string;
  route_name: string;
  territory?: string;
  sales_rep_id?: string;
  visit_frequency?: string;
  estimated_duration_minutes?: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  company_id: string;
}

export interface RouteVisit {
  id: string;
  route_id: string;
  sales_rep_id: string;
  customer_id?: string;
  visit_date: string;
  check_in_time?: string;
  check_out_time?: string;
  check_in_location?: { lat: number; lng: number; address?: string };
  check_out_location?: { lat: number; lng: number; address?: string };
  order_taken: boolean;
  order_id?: string;
  notes?: string;
  photos?: string[];
  created_at: string;
  company_id: string;
}

export class SalesRoutesService extends BaseService {
  /**
   * Create a new sales route
   */
  async createRoute(input: {
    route_code: string;
    route_name: string;
    territory?: string;
    sales_rep_id?: string;
    visit_frequency?: string;
    estimated_duration_minutes?: number;
  }): Promise<SalesRoute> {
    try {
      const { data, error } = await supabase
        .from('sales_routes')
        .insert(input)
        .select()
        .single();

      if (error) throw this.handleError(error);

      return data;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Get all routes with filters
   */
  async getRoutes(filters?: {
    sales_rep_id?: string;
    territory?: string;
    is_active?: boolean;
  }): Promise<SalesRoute[]> {
    try {
      let query = supabase.from('sales_routes').select('*');

      if (filters?.sales_rep_id) {
        query = query.eq('sales_rep_id', filters.sales_rep_id);
      }

      if (filters?.territory) {
        query = query.eq('territory', filters.territory);
      }

      if (filters?.is_active !== undefined) {
        query = query.eq('is_active', filters.is_active);
      }

      query = query.order('route_code', { ascending: true });

      const { data, error } = await query;

      if (error) throw this.handleError(error);

      return data || [];
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Assign customers to a route
   */
  async assignCustomersToRoute(
    routeId: string,
    customers: Array<{
      customer_id: string;
      visit_day?: string;
      visit_sequence?: number;
    }>
  ): Promise<void> {
    try {
      const assignments = customers.map(c => ({
        route_id: routeId,
        customer_id: c.customer_id,
        visit_day: c.visit_day,
        visit_sequence: c.visit_sequence,
      }));

      const { error } = await supabase
        .from('customer_routes')
        .insert(assignments);

      if (error) throw this.handleError(error);
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Get customers for a route
   */
  async getRouteCustomers(routeId: string): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('customer_routes')
        .select(`
          *,
          customer:customers(id, name, address, phone, email)
        `)
        .eq('route_id', routeId)
        .order('visit_sequence', { ascending: true });

      if (error) throw this.handleError(error);

      return data || [];
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Check in to a customer visit
   */
  async checkIn(input: {
    route_id: string;
    sales_rep_id: string;
    customer_id?: string;
    location: { lat: number; lng: number; address?: string };
    notes?: string;
  }): Promise<RouteVisit> {
    try {
      const { data, error } = await supabase
        .from('route_visits')
        .insert({
          route_id: input.route_id,
          sales_rep_id: input.sales_rep_id,
          customer_id: input.customer_id,
          visit_date: new Date().toISOString().split('T')[0],
          check_in_time: new Date().toISOString(),
          check_in_location: input.location,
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

  /**
   * Check out from a customer visit
   */
  async checkOut(
    visitId: string,
    location: { lat: number; lng: number; address?: string },
    orderTaken: boolean = false,
    orderId?: string
  ): Promise<RouteVisit> {
    try {
      const { data, error } = await supabase
        .from('route_visits')
        .update({
          check_out_time: new Date().toISOString(),
          check_out_location: location,
          order_taken: orderTaken,
          order_id: orderId,
        })
        .eq('id', visitId)
        .select()
        .single();

      if (error) throw this.handleError(error);

      return data;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Get visits for a date range
   */
  async getVisits(filters: {
    sales_rep_id?: string;
    route_id?: string;
    from_date?: string;
    to_date?: string;
  }): Promise<RouteVisit[]> {
    try {
      let query = supabase
        .from('route_visits')
        .select(`
          *,
          route:sales_routes(route_code, route_name),
          customer:customers(id, name, address)
        `);

      if (filters.sales_rep_id) {
        query = query.eq('sales_rep_id', filters.sales_rep_id);
      }

      if (filters.route_id) {
        query = query.eq('route_id', filters.route_id);
      }

      if (filters.from_date) {
        query = query.gte('visit_date', filters.from_date);
      }

      if (filters.to_date) {
        query = query.lte('visit_date', filters.to_date);
      }

      query = query.order('visit_date', { ascending: false });

      const { data, error } = await query;

      if (error) throw this.handleError(error);

      return data || [];
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Get sales rep performance metrics
   */
  async getSalesRepPerformance(
    salesRepId: string,
    fromDate: string,
    toDate: string
  ): Promise<{
    total_visits: number;
    orders_taken: number;
    conversion_rate: number;
    average_visit_duration_minutes: number;
  }> {
    try {
      const { data: visits, error } = await supabase
        .from('route_visits')
        .select('*')
        .eq('sales_rep_id', salesRepId)
        .gte('visit_date', fromDate)
        .lte('visit_date', toDate);

      if (error) throw this.handleError(error);

      const totalVisits = visits?.length || 0;
      const ordersTaken = visits?.filter(v => v.order_taken).length || 0;
      const conversionRate = totalVisits > 0 ? (ordersTaken / totalVisits) * 100 : 0;

      // Calculate average visit duration
      const durations = visits
        ?.filter(v => v.check_in_time && v.check_out_time)
        .map(v => {
          const checkIn = new Date(v.check_in_time!);
          const checkOut = new Date(v.check_out_time!);
          return (checkOut.getTime() - checkIn.getTime()) / (1000 * 60); // minutes
        }) || [];

      const averageDuration = durations.length > 0
        ? durations.reduce((sum, d) => sum + d, 0) / durations.length
        : 0;

      return {
        total_visits: totalVisits,
        orders_taken: ordersTaken,
        conversion_rate: conversionRate,
        average_visit_duration_minutes: Math.round(averageDuration),
      };
    } catch (error) {
      throw this.handleError(error);
    }
  }
}

export const salesRoutesService = new SalesRoutesService();
