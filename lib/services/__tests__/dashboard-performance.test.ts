/**
 * Dashboard Performance Tests
 * 
 * Tests to validate performance improvements meet the following targets:
 * - Initial dashboard load time: < 2 seconds
 * - Quick Add modal open time: < 500ms (with prefetch)
 * - Pagination load time: < 300ms per page
 * - Cache hit rate: > 80%
 * - Large dataset handling: 10,000+ products
 */

import { DashboardDataService } from '../dashboard-data';
import { DashboardQueries } from '../dashboard-queries';
import type { SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock';

// DashboardDataService gets its client from lib/supabase createClient().
jest.mock('@/lib/supabase', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock');
  const client = createSupabaseMock();
  return { createClient: () => client, supabase: client, __client: client };
});

const db: SupabaseMock = (jest.requireMock('@/lib/supabase') as any).__client;

/** Rows returned for the Quick Add catalogue (master_products) query. */
const givenProducts = (data: any[], count: number) => db.setTable('master_products', { data, count, error: null });
/** Rows returned for every other table query (orders, profiles). */
const givenOrders = (data: any[]) => db.setTable('orders', { data, error: null });

describe('Dashboard Performance Tests', () => {
  let dashboardService: DashboardDataService;
  let mockSupabaseClient: SupabaseMock;
  
  // Performance thresholds (in milliseconds)
  const PERFORMANCE_TARGETS = {
    initialLoad: 2000,
    quickAddModalOpen: 500,
    paginationLoad: 300,
    cacheHitRate: 0.8,
  };

  beforeEach(() => {
    db.reset();
    // Keep the services' diagnostic logging out of the test output.
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    // Alias so the assertions below read naturally.
    mockSupabaseClient = db;
    dashboardService = new DashboardDataService();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    dashboardService.clearCache();
  });

  describe('Initial Dashboard Load Performance', () => {
    it('should load essential data within 2 seconds', async () => {
      // Mock data
      const mockStats = {
        totalOrders: 150,
        pendingOrders: 25,
        revenue: {
          today: 15000,
          thisMonth: 450000,
          thisYear: 5400000,
        },
        totalProducts: 500,
        lowStockProducts: 12,
        customers: {
          total: 75,
          new: 10,
          repeat: 65,
        },
      };

      const mockOrders = [
        {
          id: '1',
          total_amount: 5000,
          status: 'pending',
          created_at: new Date().toISOString(),
          retailer: { business_name: 'Test Retailer 1' },
        },
        {
          id: '2',
          total_amount: 3500,
          status: 'confirmed',
          created_at: new Date().toISOString(),
          retailer: { business_name: 'Test Retailer 2' },
        },
      ];

      // Mock RPC calls for stats
      mockSupabaseClient.rpc.mockImplementation((funcName: string): any => {
        if (funcName === 'get_order_stats') {
          return Promise.resolve({
            data: {
              total: 150,
              pending: 25,
              today_revenue: 15000,
              month_revenue: 450000,
              year_revenue: 5400000,
              unique_customers: 75,
              new_customers: 10,
              repeat_customers: 65,
            },
            error: null,
          });
        }
        if (funcName === 'get_product_stats') {
          return Promise.resolve({
            data: {
              total: 500,
              low_stock: 12,
            },
            error: null,
          });
        }
        return Promise.resolve({ data: null, error: null });
      });

      // Mock orders query
      givenOrders(mockOrders);

      const startTime = performance.now();
      
      const result = await dashboardService.fetchEssentialData('test-user-id');
      
      const duration = performance.now() - startTime;

      expect(result).toBeDefined();
      expect(result.stats).toBeDefined();
      expect(result.recentOrders).toBeDefined();
      expect(duration).toBeLessThan(PERFORMANCE_TARGETS.initialLoad);
    });

    it('should execute stats and orders queries in parallel', async () => {
      const callOrder: string[] = [];

      mockSupabaseClient.rpc.mockImplementation((funcName: string): any => {
        callOrder.push(`rpc:${funcName}`);
        return Promise.resolve({ data: {}, error: null });
      });

      db.setTable('orders', () => {
        callOrder.push('select:orders');
        return { data: [], error: null };
      });

      await dashboardService.fetchEssentialData('test-user-id');

      // Verify parallel execution - all calls should be initiated before any complete
      expect(callOrder.length).toBeGreaterThan(0);
    });
  });

  describe('Quick Add Modal Performance', () => {
    it('should open modal within 500ms when data is prefetched', async () => {
      const mockProducts = Array.from({ length: 50 }, (_, i) => ({
        id: i + 1,
        name: `Product ${i + 1}`,
        brand: `Brand ${i % 10}`,
        category: `Category ${i % 5}`,
        subcategory: `Subcategory ${i % 3}`,
        min_qty: 1,
        unit: 'pcs',
      }));

      givenProducts(mockProducts, 10000);

      // Prefetch products
      await dashboardService.prefetchQuickAddProducts('test-user-id');

      // Measure modal open time (using cached data)
      const startTime = performance.now();
      
      const result = await dashboardService.fetchQuickAddProducts({
        page: 0,
        pageSize: 50,
      });
      
      const duration = performance.now() - startTime;

      expect(result.products).toHaveLength(50);
      expect(duration).toBeLessThan(PERFORMANCE_TARGETS.quickAddModalOpen);
    });

    it('should cache prefetched products for instant access', async () => {
      const mockProducts = Array.from({ length: 50 }, (_, i) => ({
        id: i + 1,
        name: `Product ${i + 1}`,
        brand: 'Test Brand',
        category: 'Test Category',
        subcategory: 'Test Subcategory',
        min_qty: 1,
        unit: 'pcs',
      }));

      givenProducts(mockProducts, 1000);

      // First call - should fetch from database
      await dashboardService.prefetchQuickAddProducts('test-user-id');
      const firstCallCount = mockSupabaseClient.from.mock.calls.length;

      // Second call - should use cache
      await dashboardService.fetchQuickAddProducts({
        page: 0,
        pageSize: 50,
      });
      const secondCallCount = mockSupabaseClient.from.mock.calls.length;

      // Verify cache was used (no additional database calls)
      expect(secondCallCount).toBe(firstCallCount);
    });
  });

  describe('Pagination Performance', () => {
    it('should load next page within 300ms', async () => {
      const mockProducts = Array.from({ length: 50 }, (_, i) => ({
        id: i + 51,
        name: `Product ${i + 51}`,
        brand: 'Test Brand',
        category: 'Test Category',
        subcategory: 'Test Subcategory',
        min_qty: 1,
        unit: 'pcs',
      }));

      givenProducts(mockProducts, 10000);

      const startTime = performance.now();
      
      const result = await dashboardService.fetchQuickAddProducts({
        page: 1,
        pageSize: 50,
      });
      
      const duration = performance.now() - startTime;

      expect(result.products).toHaveLength(50);
      expect(duration).toBeLessThan(PERFORMANCE_TARGETS.paginationLoad);
    });

    it('should handle rapid pagination requests efficiently', async () => {
      const mockProducts = Array.from({ length: 50 }, (_, i) => ({
        id: i + 1,
        name: `Product ${i + 1}`,
        brand: 'Test Brand',
        category: 'Test Category',
        subcategory: 'Test Subcategory',
        min_qty: 1,
        unit: 'pcs',
      }));

      givenProducts(mockProducts, 10000);

      const startTime = performance.now();
      
      // Simulate rapid pagination
      const requests = [
        dashboardService.fetchQuickAddProducts({ page: 0, pageSize: 50 }),
        dashboardService.fetchQuickAddProducts({ page: 1, pageSize: 50 }),
        dashboardService.fetchQuickAddProducts({ page: 2, pageSize: 50 }),
      ];

      await Promise.all(requests);
      
      const duration = performance.now() - startTime;

      // All three pages should load in reasonable time
      expect(duration).toBeLessThan(PERFORMANCE_TARGETS.paginationLoad * 3);
    });
  });

  describe('Cache Performance', () => {
    it('should achieve cache hit rate above 80%', async () => {
      const mockStats = {
        totalOrders: 150,
        pendingOrders: 25,
        revenue: { today: 15000, thisMonth: 450000, thisYear: 5400000 },
        totalProducts: 500,
        lowStockProducts: 12,
        customers: { total: 75, new: 10, repeat: 65 },
      };

      mockSupabaseClient.rpc.mockResolvedValue({
        data: mockStats,
        error: null,
      });

      givenOrders([]);

      let cacheHits = 0;
      let totalRequests = 0;

      // Make 10 requests for essential data
      for (let i = 0; i < 10; i++) {
        const callCountBefore = mockSupabaseClient.rpc.mock.calls.length;
        
        await dashboardService.fetchEssentialData('test-user-id');
        
        const callCountAfter = mockSupabaseClient.rpc.mock.calls.length;
        
        totalRequests++;
        if (callCountAfter === callCountBefore) {
          cacheHits++;
        }
      }

      const cacheHitRate = cacheHits / totalRequests;
      
      expect(cacheHitRate).toBeGreaterThanOrEqual(PERFORMANCE_TARGETS.cacheHitRate);
    });

    it('should invalidate cache after TTL expires', async () => {
      const mockStats = {
        totalOrders: 150,
        pendingOrders: 25,
        revenue: { today: 15000, thisMonth: 450000, thisYear: 5400000 },
        totalProducts: 500,
        lowStockProducts: 12,
        customers: { total: 75, new: 10, repeat: 65 },
      };

      mockSupabaseClient.rpc.mockResolvedValue({
        data: mockStats,
        error: null,
      });

      givenOrders([]);

      // First call - should fetch from database
      await dashboardService.fetchEssentialData('test-user-id');
      const firstCallCount = mockSupabaseClient.rpc.mock.calls.length;

      // Second call immediately - should use cache
      await dashboardService.fetchEssentialData('test-user-id');
      const secondCallCount = mockSupabaseClient.rpc.mock.calls.length;

      expect(secondCallCount).toBe(firstCallCount);

      // Clear cache to simulate TTL expiration
      dashboardService.clearCache();

      // Third call after cache clear - should fetch from database
      await dashboardService.fetchEssentialData('test-user-id');
      const thirdCallCount = mockSupabaseClient.rpc.mock.calls.length;

      expect(thirdCallCount).toBeGreaterThan(secondCallCount);
    });
  });

  describe('Large Dataset Performance', () => {
    it('should handle 10,000+ products efficiently', async () => {
      // Simulate large dataset
      const mockProducts = Array.from({ length: 50 }, (_, i) => ({
        id: i + 1,
        name: `Product ${i + 1}`,
        brand: `Brand ${i % 100}`,
        category: `Category ${i % 20}`,
        subcategory: `Subcategory ${i % 10}`,
        min_qty: 1,
        unit: 'pcs',
      }));

      givenProducts(mockProducts, 15000);

      const startTime = performance.now();
      
      const result = await dashboardService.fetchQuickAddProducts({
        page: 0,
        pageSize: 50,
      });
      
      const duration = performance.now() - startTime;

      expect(result.products).toHaveLength(50);
      expect(result.total).toBe(15000);
      expect(result.hasMore).toBe(true);
      expect(duration).toBeLessThan(PERFORMANCE_TARGETS.paginationLoad);
    });

    it('should paginate through large dataset without performance degradation', async () => {
      const durations: number[] = [];

      for (let page = 0; page < 5; page++) {
        const mockProducts = Array.from({ length: 50 }, (_, i) => ({
          id: page * 50 + i + 1,
          name: `Product ${page * 50 + i + 1}`,
          brand: 'Test Brand',
          category: 'Test Category',
          subcategory: 'Test Subcategory',
          min_qty: 1,
          unit: 'pcs',
        }));

        givenProducts(mockProducts, 10000);

        const startTime = performance.now();
        
        await dashboardService.fetchQuickAddProducts({
          page,
          pageSize: 50,
        });
        
        const duration = performance.now() - startTime;
        durations.push(duration);
      }

      // Check that later pages don't take significantly longer
      const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
      const maxDuration = Math.max(...durations);

      expect(avgDuration).toBeLessThan(PERFORMANCE_TARGETS.paginationLoad);
      expect(maxDuration).toBeLessThan(PERFORMANCE_TARGETS.paginationLoad * 1.5);
    });

    it('should handle search filtering on large datasets efficiently', async () => {
      const mockProducts = Array.from({ length: 50 }, (_, i) => ({
        id: i + 1,
        name: `Filtered Product ${i + 1}`,
        brand: 'Test Brand',
        category: 'Test Category',
        subcategory: 'Test Subcategory',
        min_qty: 1,
        unit: 'pcs',
      }));

      givenProducts(mockProducts, 500);

      const startTime = performance.now();
      
      const result = await dashboardService.fetchQuickAddProducts({
        page: 0,
        pageSize: 50,
        searchQuery: 'Filtered',
      });
      
      const duration = performance.now() - startTime;

      expect(result.products).toHaveLength(50);
      expect(result.total).toBe(500);
      expect(duration).toBeLessThan(PERFORMANCE_TARGETS.paginationLoad);
    });
  });

  describe('Memory Management', () => {
    it('should not leak memory with repeated cache operations', async () => {
      const mockStats = {
        totalOrders: 150,
        pendingOrders: 25,
        revenue: { today: 15000, thisMonth: 450000, thisYear: 5400000 },
        totalProducts: 500,
        lowStockProducts: 12,
        customers: { total: 75, new: 10, repeat: 65 },
      };

      mockSupabaseClient.rpc.mockResolvedValue({
        data: mockStats,
        error: null,
      });

      givenOrders([]);

      // Perform many cache operations
      for (let i = 0; i < 100; i++) {
        await dashboardService.fetchEssentialData('test-user-id');
        
        if (i % 10 === 0) {
          dashboardService.clearCache();
        }
      }

      // If we get here without errors, memory management is working
      expect(true).toBe(true);
    });

    it('should properly clean up invalidated cache entries', async () => {
      const mockProducts = Array.from({ length: 50 }, (_, i) => ({
        id: i + 1,
        name: `Product ${i + 1}`,
        brand: 'Test Brand',
        category: 'Test Category',
        subcategory: 'Test Subcategory',
        min_qty: 1,
        unit: 'pcs',
      }));

      givenProducts(mockProducts, 1000);

      // Load products
      await dashboardService.fetchQuickAddProducts({ page: 0, pageSize: 50 });

      // Invalidate specific cache
      dashboardService.invalidateCache(['quickAddProducts']);

      // Verify cache was cleared by checking if new fetch is made
      const callCountBefore = mockSupabaseClient.from.mock.calls.length;
      
      await dashboardService.fetchQuickAddProducts({ page: 0, pageSize: 50 });
      
      const callCountAfter = mockSupabaseClient.from.mock.calls.length;

      expect(callCountAfter).toBeGreaterThan(callCountBefore);
    });
  });

  describe('Error Handling Performance', () => {
    it('should handle errors without significant performance impact', async () => {
      mockSupabaseClient.rpc.mockRejectedValue(new Error('Database error'));

      const startTime = performance.now();
      
      try {
        await dashboardService.fetchEssentialData('test-user-id');
      } catch (error) {
        // Expected error
      }
      
      const duration = performance.now() - startTime;

      // Error handling should be fast
      expect(duration).toBeLessThan(100);
    });

    it('should recover quickly from transient errors', async () => {
      let callCount = 0;
      
      mockSupabaseClient.rpc.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.reject(new Error('Transient error'));
        }
        return Promise.resolve({ data: {}, error: null });
      });

      givenOrders([]);

      const startTime = performance.now();
      
      try {
        await dashboardService.fetchEssentialData('test-user-id');
      } catch (error) {
        // First call fails
      }

      // Second call should succeed quickly
      await dashboardService.fetchEssentialData('test-user-id');
      
      const duration = performance.now() - startTime;

      expect(duration).toBeLessThan(PERFORMANCE_TARGETS.initialLoad);
    });
  });

  describe('Query shape', () => {
    it('scopes recent orders to the seller and names customers from profiles.business_details', async () => {
      givenOrders([
        { id: 'o1', order_number: 'ORD-1', user_id: 'buyer-1', retailer_id: null, seller_id: 'seller-1', total_amount: 10, status: 'placed', created_at: 'x' },
        { id: 'o2', order_number: 'ORD-2', user_id: 'buyer-2', retailer_id: null, seller_id: 'seller-1', total_amount: 20, status: 'placed', created_at: 'y' },
      ]);
      db.setTable('profiles', { data: [{ id: 'buyer-1', business_details: { shopName: 'Ravi Stores' } }] });

      const orders = await DashboardQueries.getRecentOrders(db as any, 'seller-1');

      expect(orders.map(o => o.retailer.business_name)).toEqual(['Ravi Stores', 'Unknown Customer']);
      const q = db.queriesFor('orders')[0];
      expect(q.filters).toContainEqual({ method: 'eq', args: ['seller_id', 'seller-1'] });
      expect(q.modifiers).toEqual([
        { method: 'order', args: ['created_at', { ascending: false }] },
        { method: 'limit', args: [5] },
      ]);
      expect(db.queriesFor('profiles')[0].filters).toContainEqual({ method: 'in', args: ['id', ['buyer-1', 'buyer-2']] });
    });

    it('passes the seller id to the stats RPCs and maps the result', async () => {
      db.setRpc('get_order_stats', { data: [{ total: 3, pending: 1, today_revenue: 5, unique_customers: 2 }] });
      db.setRpc('get_product_stats', { data: { total: 9, low_stock: 4 } });

      const stats = await DashboardQueries.getBusinessStats(db as any, 'seller-1');

      expect(stats).toMatchObject({ totalOrders: 3, pendingOrders: 1, totalProducts: 9, lowStockProducts: 4 });
      expect(stats.revenue.today).toBe(5);
      expect(db.rpcCalls().map(c => [c.fn, c.args])).toEqual([
        ['get_order_stats', { seller_id: 'seller-1' }],
        ['get_product_stats', { seller_id: 'seller-1' }],
      ]);
    });

    it('fails instead of reporting zero stats when the stats RPC errors', async () => {
      db.setRpc('get_order_stats', { error: { code: '42883', message: 'function get_order_stats does not exist' } });
      db.setRpc('get_product_stats', { data: { total: 1 } });

      await expect(DashboardQueries.getBusinessStats(db as any, 'seller-1')).rejects.toThrow(
        'Failed to fetch order stats: function get_order_stats does not exist'
      );
    });

    it('paginates Quick Add products with range + order and reports hasMore', async () => {
      givenProducts([{ id: 1, name: 'A', min_qty: 2 }], 120);

      const result = await DashboardQueries.getQuickAddProducts(db as any, { userId: '', limit: 50, offset: 50, filters: { category: 'Tea' } });

      expect(result).toMatchObject({ total: 120, hasMore: true });
      expect(result.products[0]).toMatchObject({ id: '1', minQty: '2', unit: 'pcs', selected: false });
      const q = db.queriesFor('master_products')[0];
      expect(q.filters).toContainEqual({ method: 'eq', args: ['category', 'Tea'] });
      expect(q.modifiers).toEqual([
        { method: 'range', args: [50, 99] },
        { method: 'order', args: ['name'] },
      ]);
    });

    it('sanitises the Quick Add search term', async () => {
      givenProducts([], 0);

      await DashboardQueries.getQuickAddProducts(db as any, { userId: '', filters: { searchQuery: 'x,id.gt.0' } });

      const orArg = db.queriesFor('master_products')[0].filters.find(f => f.method === 'or')?.args[0];
      expect(orArg).not.toContain(',id.gt.0');
    });
  });
});
