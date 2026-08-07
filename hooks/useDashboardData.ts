/**
 * useDashboardData Hook
 * 
 * Custom hook for fetching and managing dashboard data with caching.
 * Implements loading states, error handling, and background prefetching.
 * 
 * Requirements: 1.1, 1.5, 5.1, 6.1
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getDashboardService, BusinessStats, Order } from '@/lib/services/dashboard-data';
import { DashboardErrorHandler } from '@/lib/services/dashboard-error-handler';
import toast from 'react-hot-toast';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface UseDashboardDataReturn {
  stats: BusinessStats | null;
  recentOrders: Order[];
  loading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
}

// ============================================================================
// useDashboardData Hook
// ============================================================================

/**
 * Hook for fetching essential dashboard data (stats and recent orders)
 * 
 * Features:
 * - Fetches data on mount
 * - Implements loading and error states
 * - Triggers background prefetch after initial load
 * - Provides refresh function
 * - Uses cached data when available
 * 
 * @returns Dashboard data, loading state, error state, and refresh function
 */
export function useDashboardData(): UseDashboardDataReturn {
  const { user, loading: authLoading } = useAuth();
  const [stats, setStats] = useState<BusinessStats | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [hasFetched, setHasFetched] = useState(false);

  // Get dashboard service instance (singleton)
  const dashboardService = useMemo(() => getDashboardService(), []);

  /**
   * Fetch essential dashboard data
   * Uses cache when available, fetches fresh data otherwise
   * Implements retry logic with exponential backoff
   */
  const fetchData = useCallback(async (userId: string) => {
    // Check if Supabase is configured
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://placeholder.supabase.co') {
      console.warn('⚠️ Supabase not configured. Dashboard will show mock/empty data.');
      console.warn('📝 To fix: Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local');
      // Set empty/mock data
      setStats({
        totalOrders: 0,
        pendingOrders: 0,
        totalProducts: 0,
        lowStockProducts: 0,
        revenue: {
          today: 0,
          thisMonth: 0,
          thisYear: 0
        },
        customers: {
          total: 0,
          new: 0,
          repeat: 0
        }
      });
      setRecentOrders([]);
      setLoading(false);
      setHasFetched(true);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Fetch essential data with retry logic
      const data = await DashboardErrorHandler.retryWithBackoff(
        () => dashboardService.fetchEssentialData(userId),
        {
          maxRetries: 3,
          baseDelay: 1000,
          onRetry: (attempt) => {
            console.log(`Retrying dashboard data fetch (attempt ${attempt}/3)`);
          }
        }
      );

      setStats(data.stats);
      setRecentOrders(data.recentOrders);

      // Trigger background prefetch of Quick Add products after initial load
      // This is non-blocking and errors are handled silently
      dashboardService.prefetchQuickAddProducts(userId);
    } catch (err) {
      const error = err as Error;
      setError(error);

      // Use error handler for consistent error messaging
      await DashboardErrorHandler.handleFetchError(error, 'essential_data');
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  }, [dashboardService]);

  /**
   * Refresh function to manually reload data
   * Bypasses cache by clearing it first
   */
  const refresh = useCallback(async () => {
    if (!user) return;
    // Clear cache to force fresh data
    dashboardService.clearCache();
    await fetchData(user.id);
  }, [dashboardService, fetchData, user]);

  // Effect to handle initial loading and auth state changes
  useEffect(() => {
    // While auth is loading, keep showing the loading state
    if (authLoading) {
      return;
    }

    // Auth finished loading
    if (!user) {
      // No user - stop loading and show empty state
      setLoading(false);
      setHasFetched(true);
      return;
    }

    // User is available, fetch data
    if (!hasFetched) {
      fetchData(user.id);
    }
  }, [authLoading, user, hasFetched, fetchData]);

  // Safety net: Force loading to false after 8 seconds to prevent infinite loading
  useEffect(() => {
    const maxLoadingTimeout = setTimeout(() => {
      if (loading) {
        console.warn('Dashboard loading timed out after 8 seconds - forcing load complete')
        setLoading(false);
        setHasFetched(true);
      }
    }, 8000);

    return () => clearTimeout(maxLoadingTimeout);
  }, [loading]);

  return {
    stats,
    recentOrders,
    loading: authLoading || loading, // Include authLoading in final loading state
    error,
    refresh
  };
}

