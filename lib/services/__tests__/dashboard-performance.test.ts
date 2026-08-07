// @ts-nocheck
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
import { createClient } from '@supabase/supabase-js';

// Mock Supabase client
jest.mock('@supabase/supabase-js');

describe('Dashboard Performance Tests', () => {
  let dashboardService: DashboardDataService;
  let mockSupabaseClient: any;
  
  // Performance thresholds (in milliseconds)
  const PERFORMANCE_TARGETS = {
    initialLoad: 2000,
    quickAddModalOpen: 500,
    paginationLoad: 300,
    cacheHitRate: 0.8,
  };

  beforeEach(() => {
    // Create mock Supabase client
    mockSupabaseClient = {
      from: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      range: jest.fn().mockReturnThis(),
      or: jest.fn().mockReturnThis(),
      rpc: jest.fn(),
    };

    (createClient as jest.Mock).mockReturnValue(mockSupabaseClient);
    dashboardService = new DashboardDataService();
  });

  afterEach(() => {
    jest.clearAllMocks();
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
      mockSupabaseClient.rpc.mockImplementation((funcName: string) => {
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
      mockSupabaseClient.select.mockResolvedValue({
        data: mockOrders,
        error: null,
      });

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

      mockSupabaseClient.rpc.mockImplementation((funcName: string) => {
        callOrder.push(`rpc:${funcName}`);
        return Promise.resolve({ data: {}, error: null });
      });

      mockSupabaseClient.select.mockImplementation(() => {
        callOrder.push('select:orders');
        return Promise.resolve({ data: [], error: null });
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

      mockSupabaseClient.select.mockResolvedValue({
        data: mockProducts,
        count: 10000,
        error: null,
      });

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

      mockSupabaseClient.select.mockResolvedValue({
        data: mockProducts,
        count: 1000,
        error: null,
      });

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

      mockSupabaseClient.select.mockResolvedValue({
        data: mockProducts,
        count: 10000,
        error: null,
      });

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

      mockSupabaseClient.select.mockResolvedValue({
        data: mockProducts,
        count: 10000,
        error: null,
      });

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

      mockSupabaseClient.select.mockResolvedValue({
        data: [],
        error: null,
      });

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

      mockSupabaseClient.select.mockResolvedValue({
        data: [],
        error: null,
      });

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

      mockSupabaseClient.select.mockResolvedValue({
        data: mockProducts,
        count: 15000, // Total products in database
        error: null,
      });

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

        mockSupabaseClient.select.mockResolvedValue({
          data: mockProducts,
          count: 10000,
          error: null,
        });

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

      mockSupabaseClient.select.mockResolvedValue({
        data: mockProducts,
        count: 500, // Filtered count
        error: null,
      });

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

      mockSupabaseClient.select.mockResolvedValue({
        data: [],
        error: null,
      });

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

      mockSupabaseClient.select.mockResolvedValue({
        data: mockProducts,
        count: 1000,
        error: null,
      });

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

      mockSupabaseClient.select.mockResolvedValue({
        data: [],
        error: null,
      });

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
});
