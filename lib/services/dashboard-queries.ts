// @ts-nocheck
/**
 * Dashboard Queries Service
 * 
 * Provides optimized database queries for dashboard data.
 * Uses specific column selection, aggregation functions, and pagination.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../../types/database';
import { BusinessStats, Order, QuickAddProduct, PaginatedResult } from './dashboard-data';
import { escapeOrValue } from '@/lib/utils/postgrest';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface QueryOptions {
  userId: string;
  limit?: number;
  offset?: number;
  filters?: {
    searchQuery?: string;
    category?: string;
  };
}

// ============================================================================
// Dashboard Queries Class
// ============================================================================

export class DashboardQueries {
  /**
   * Get business statistics using SQL RPC functions for aggregated stats
   * Fetches order and product stats in parallel for optimal performance
   * 
   * Requirements: 1.4, 4.1, 4.5
   */
  static async getBusinessStats(
    supabase: SupabaseClient<Database>,
    userId: string
  ): Promise<BusinessStats> {
    try {
      // Validate userId
      if (!userId) {
        throw new Error('User ID is required to fetch business stats');
      }

      // Call SQL RPC functions for aggregated stats in parallel
      const [orderStatsResult, productStatsResult] = await Promise.all([
        supabase.rpc('get_order_stats', { seller_id: userId }),
        supabase.rpc('get_product_stats', { seller_id: userId })
      ]);

      // Check for errors - check both error property and if result is null/undefined
      if (orderStatsResult.error || (!orderStatsResult.data && orderStatsResult.error === null)) {
        const error = orderStatsResult.error;
        
        // Log error details in a way that works even if object is empty
        const errorInfo = {
          message: error?.message || String(error?.message) || 'Unknown error',
          code: error?.code || String(error?.code) || 'NO_CODE',
          details: error?.details || String(error?.details) || 'No details',
          hint: error?.hint || String(error?.hint) || 'No hint',
          name: error?.name || 'Error',
          toString: String(error),
          json: JSON.stringify(error, null, 2)
        };
        
        // Log error with all details in a single message to bypass hydration monitor
        const errorLog = `❌ Error fetching order stats:
  Message: ${errorInfo.message}
  Code: ${errorInfo.code}
  Details: ${errorInfo.details}
  Hint: ${errorInfo.hint}
  Error type: ${typeof error}
  Error keys: ${Object.keys(error || {}).join(', ')}
  Full JSON: ${errorInfo.json}`;
        
        console.error(errorLog);
        
        // Log critical info separately for visibility
        console.error('ERROR_CODE:', errorInfo.code);
        console.error('ERROR_MESSAGE:', errorInfo.message);
        
        // Handle specific error codes
        if (errorInfo.code === '42703') {
          console.error('💡 Fix: Column does not exist. Run the SQL migration in supabase/migrations/20261031000000_security_hardening.sql');
          console.error('📖 See: DATABASE_SETUP_FIX.md for detailed instructions');
        } else if (errorInfo.code === '42883') {
          console.error('💡 Fix: Function get_order_stats does not exist. Run the SQL migration:');
          console.error('   supabase/migrations/20261031000000_security_hardening.sql');
        } else if (errorInfo.message?.includes('function') || errorInfo.message?.includes('does not exist')) {
          console.error('💡 Fix: The get_order_stats function is missing. Please run:');
          console.error('   supabase/migrations/20261031000000_security_hardening.sql');
        }
        
        // Create a more descriptive error
        const errorMessage = errorInfo.message || `RPC call failed with code: ${errorInfo.code}`;
        throw new Error(`Failed to fetch order stats: ${errorMessage}`);
      }

      if (productStatsResult.error) {
        const error = productStatsResult.error;
        
        // Log error details in a way that works even if object is empty
        const errorInfo = {
          message: error?.message || String(error?.message) || 'Unknown error',
          code: error?.code || String(error?.code) || 'NO_CODE',
          details: error?.details || String(error?.details) || 'No details',
          hint: error?.hint || String(error?.hint) || 'No hint',
          name: error?.name || 'Error',
          toString: String(error),
          json: JSON.stringify(error, null, 2)
        };
        
        console.error('❌ Error fetching product stats:');
        console.error('  Message:', errorInfo.message);
        console.error('  Code:', errorInfo.code);
        console.error('  Details:', errorInfo.details);
        console.error('  Hint:', errorInfo.hint);
        console.error('  Full error JSON:', errorInfo.json);
        console.error('  Error object:', error);
        
        // Handle specific error codes
        if (errorInfo.code === '42703') {
          console.error('💡 Fix: Column does not exist. Run the SQL migration in supabase/migrations/20261031000000_security_hardening.sql');
          console.error('📖 See: DATABASE_SETUP_FIX.md for detailed instructions');
        } else if (errorInfo.code === '42883') {
          console.error('💡 Fix: Function get_product_stats does not exist. Run the SQL migration:');
          console.error('   supabase/migrations/20261031000000_security_hardening.sql');
        }
        
        // Create a more descriptive error
        const errorMessage = errorInfo.message || `RPC call failed with code: ${errorInfo.code}`;
        throw new Error(`Failed to fetch product stats: ${errorMessage}`);
      }

      const orderStats = orderStatsResult.data;
      const productStats = productStatsResult.data;

      // Validate that data was returned
      if (!orderStats || (Array.isArray(orderStats) && orderStats.length === 0)) {
        console.warn('⚠️ get_order_stats returned no data. Function may not exist or returned empty result.');
        console.warn('💡 Run the SQL migration: supabase/migrations/20261031000000_security_hardening.sql');
        console.warn('💡 Or run: supabase/migrations/20261031000000_security_hardening.sql');
        
        // Try to get product stats if available
        const productStatsData = Array.isArray(productStats) ? productStats[0] : productStats;
        
        // Return default values instead of throwing
        return {
          totalOrders: 0,
          pendingOrders: 0,
          revenue: { today: 0, thisMonth: 0, thisYear: 0 },
          totalProducts: Number(productStatsData?.total || 0),
          lowStockProducts: Number(productStatsData?.low_stock || 0),
          customers: { total: 0, new: 0, repeat: 0 }
        };
      }

      // Handle array response (RPC functions can return arrays)
      const orderStatsData = Array.isArray(orderStats) ? orderStats[0] : orderStats;
      const productStatsData = Array.isArray(productStats) ? productStats[0] : productStats;
      
      // Additional validation
      if (!orderStatsData) {
        console.warn('⚠️ get_order_stats returned null or undefined data');
        console.warn('💡 The function may need to be recreated. Run: supabase/migrations/20261031000000_security_hardening.sql');
        return {
          totalOrders: 0,
          pendingOrders: 0,
          revenue: { today: 0, thisMonth: 0, thisYear: 0 },
          totalProducts: Number(productStatsData?.total || 0),
          lowStockProducts: Number(productStatsData?.low_stock || 0),
          customers: { total: 0, new: 0, repeat: 0 }
        };
      }

      // Return formatted BusinessStats object
      return {
        totalOrders: Number(orderStatsData?.total || 0),
        pendingOrders: Number(orderStatsData?.pending || 0),
        revenue: {
          today: Number(orderStatsData?.today_revenue || 0),
          thisMonth: Number(orderStatsData?.month_revenue || 0),
          thisYear: Number(orderStatsData?.year_revenue || 0)
        },
        totalProducts: Number(productStatsData?.total || 0),
        lowStockProducts: Number(productStatsData?.low_stock || 0),
        customers: {
          total: Number(orderStatsData?.unique_customers || 0),
          new: Number(orderStatsData?.new_customers || 0),
          repeat: Number(orderStatsData?.repeat_customers || 0)
        }
      };
    } catch (error) {
      console.error('Error in getBusinessStats:', error);
      throw error;
    }
  }

  /**
   * Get recent orders with specific columns only
   * Limits to 5 most recent orders, ordered by created_at descending
   * 
   * Requirements: 1.1, 4.2
   */
  static async getRecentOrders(
    supabase: SupabaseClient<Database>,
    userId: string
  ): Promise<Order[]> {
    try {
      // First get the orders - use user_id as that's where the customer ID is stored
      const { data: ordersData, error: ordersError } = await supabase
        .from('orders')
        .select('id, order_number, retailer_id, user_id, seller_id, total_amount, status, created_at')
        .eq('seller_id', userId)
        .order('created_at', { ascending: false })
        .limit(5);

      if (ordersError) {
        console.error('Error fetching recent orders:', ordersError);
        throw ordersError;
      }

      if (!ordersData || ordersData.length === 0) {
        return [];
      }

      // Get customer details from profiles table
      // Use user_id (not retailer_id, which is null in your schema)
      console.log('📊 Dashboard Debug - Raw orders:', ordersData);
      
      const customerIds = ordersData
        .map(order => {
          const uid = (order as any).user_id || order.retailer_id;
          console.log(`  Order ${order.order_number}: user_id=${(order as any).user_id}, retailer_id=${order.retailer_id}, using=${uid}`);
          return uid;
        })
        .filter(id => id !== null && id !== undefined);
      
      console.log('📊 Dashboard Debug:');
      console.log('Orders fetched:', ordersData.length);
      console.log('Customer IDs (from user_id):', customerIds);
      
      let customersData = null;
      
      // Only query if we have valid customer IDs
      if (customerIds.length > 0) {
        const { data, error: customersError } = await supabase
          .from('profiles')
          .select('id, business_details')
          .in('id', customerIds);

        if (customersError) {
          console.error('Error fetching customer details:', customersError);
          // Continue without customer names rather than failing
        } else {
          customersData = data;
          console.log('Profiles fetched:', customersData);
        }
      } else {
        console.warn('⚠️ No valid customer IDs found in orders');
      }

      // Create a map of customer details
      // Extract shopName or ownerName from business_details JSON
      const customerMap = new Map(
        (customersData || []).map(r => {
          let name = 'Unknown Customer';
          console.log(`🔍 Processing profile ${r.id}:`, r.business_details);
          if (r.business_details) {
            // business_details is a JSON object with shopName, ownerName, etc.
            name = r.business_details.shopName || r.business_details.ownerName || 'Unknown Customer';
            console.log(`   → Extracted name: "${name}"`);
          } else {
            console.log('   → No business_details found');
          }
          return [r.id, name];
        })
      );
      console.log('Final customer map:', Object.fromEntries(customerMap));

      // Transform the data to match Order interface
      return ordersData.map(order => {
        const customerId = (order as any).user_id || order.retailer_id;
        const customerName = customerMap.has(customerId) 
          ? customerMap.get(customerId)! 
          : 'Unknown Customer';
        
        console.log(`📦 Order ${order.order_number}: customerId=${customerId}, name="${customerName}"`);
        
        return {
          id: order.id,
          order_number: order.order_number,
          retailer_id: order.retailer_id || (order as any).user_id, // For backward compatibility
          seller_id: order.seller_id,
          total_amount: order.total_amount,
          status: order.status as 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled',
          created_at: order.created_at,
          retailer: { business_name: customerName }
        };
      }) as Order[];
    } catch (error) {
      console.error('Error in getRecentOrders:', error);
      throw error;
    }
  }

  /**
   * Get paginated Quick Add products with search and category filters
   * Returns products array and total count
   * 
   * Requirements: 2.1, 2.2, 2.3, 4.4
   */
  static async getQuickAddProducts(
    supabase: SupabaseClient<Database>,
    options: QueryOptions
  ): Promise<PaginatedResult<QuickAddProduct>> {
    try {
      const { limit = 50, offset = 0, filters } = options;

      // Build query with specific columns
      let query = supabase
        .from('master_products')
        .select('id, name, brand, category, subcategory, min_qty, unit', { count: 'exact' });

      // Implement search filter using OR query on name, brand, category
      if (filters?.searchQuery) {
        const searchTerm = filters.searchQuery;
        query = query.or(
          `name.ilike.%${escapeOrValue(searchTerm)}%,brand.ilike.%${escapeOrValue(searchTerm)}%,category.ilike.%${escapeOrValue(searchTerm)}%`
        );
      }

      // Implement category filter
      if (filters?.category) {
        query = query.eq('category', filters.category);
      }

      // Add pagination with LIMIT and OFFSET
      query = query
        .range(offset, offset + limit - 1)
        .order('name');

      // Execute query
      const { data, count, error } = await query;

      if (error) {
        console.error('Error fetching quick add products:', error);
        throw error;
      }

      // Format products array
      const products: QuickAddProduct[] = (data || []).map(p => ({
        id: p.id.toString(),
        name: p.name,
        brand: p.brand,
        category: p.category,
        subcategory: p.subcategory,
        minQty: p.min_qty?.toString() || '1',
        selected: false,
        price: '0',
        stock: '0',
        unit: p.unit || 'pcs'
      }));

      // Return products array and total count
      const total = count || 0;
      const hasMore = offset + products.length < total;

      return {
        products,
        hasMore,
        total
      };
    } catch (error) {
      console.error('Error in getQuickAddProducts:', error);
      throw error;
    }
  }
}
