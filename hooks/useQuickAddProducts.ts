/**
 * useQuickAddProducts Hook
 * 
 * Custom hook for fetching and managing paginated Quick Add products.
 * Implements infinite scroll, search debouncing, and category filtering.
 * 
 * Requirements: 2.1, 2.2, 2.3, 7.3
 */

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { getDashboardService, QuickAddProduct } from '@/lib/services/dashboard-data';
import { DashboardErrorHandler } from '@/lib/services/dashboard-error-handler';
import toast from 'react-hot-toast';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface UseQuickAddProductsReturn {
  products: QuickAddProduct[];
  loading: boolean;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  search: (query: string) => void;
  filterByCategory: (category: string | null) => void;
  total: number;
  error: Error | null;
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Debounce function to delay execution until after a specified delay
 * @param func Function to debounce
 * @param delay Delay in milliseconds
 * @returns Debounced function
 */
function debounce<T extends (...args: any[]) => any>(
  func: T,
  delay: number
): (...args: Parameters<T>) => void {
  let timeoutId: NodeJS.Timeout;
  
  return function(this: any, ...args: Parameters<T>) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      func.apply(this, args);
    }, delay);
  };
}

// ============================================================================
// useQuickAddProducts Hook
// ============================================================================

/**
 * Hook for fetching paginated Quick Add products with search and filtering
 * 
 * Features:
 * - Pagination state management
 * - Infinite scroll support via loadMore function
 * - Debounced search (300ms)
 * - Category filtering
 * - Automatic pagination reset on filter changes
 * - Error handling with user feedback
 * 
 * @returns Products data, loading state, pagination controls, and filters
 */
export function useQuickAddProducts(): UseQuickAddProductsReturn {
  const [products, setProducts] = useState<QuickAddProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<Error | null>(null);

  // Get dashboard service instance (singleton)
  const dashboardService = useMemo(() => getDashboardService(), []);

  // Track if we're currently loading to prevent duplicate requests
  const isLoadingRef = useRef(false);

  /**
   * Load products for a specific page
   * Handles both initial load and pagination with retry logic
   */
  const loadProducts = useCallback(async (pageNum: number, append: boolean = true) => {
    // Prevent duplicate requests
    if (isLoadingRef.current) {
      return;
    }

    isLoadingRef.current = true;
    setLoading(true);
    setError(null);

    try {
      // Determine context based on whether this is pagination or initial load
      const context = pageNum > 0 ? 'pagination' : 'quick_add_products';

      // Fetch products with retry logic
      const result = await DashboardErrorHandler.retryWithBackoff(
        () => dashboardService.fetchQuickAddProducts({
          page: pageNum,
          pageSize: 50,
          searchQuery: searchQuery || undefined,
          category: category || undefined
        }),
        {
          maxRetries: 3,
          baseDelay: 1000,
          onRetry: (attempt) => {
            console.log(`Retrying products fetch (attempt ${attempt}/3)`);
          }
        }
      );

      // Update products - either append or replace based on mode
      setProducts(prev => append && pageNum > 0 ? [...prev, ...result.products] : result.products);
      setHasMore(result.hasMore);
      setTotal(result.total);
    } catch (err) {
      const error = err as Error;
      setError(error);
      
      // Use error handler for consistent error messaging
      const context = pageNum > 0 ? 'pagination' : 'quick_add_products';
      await DashboardErrorHandler.handleFetchError(error, context);
    } finally {
      setLoading(false);
      isLoadingRef.current = false;
    }
  }, [searchQuery, category, dashboardService]);

  /**
   * Load more products for infinite scroll
   * Increments page and appends results
   */
  const loadMore = useCallback(async () => {
    if (!loading && hasMore && !isLoadingRef.current) {
      const nextPage = page + 1;
      setPage(nextPage);
      await loadProducts(nextPage, true);
    }
  }, [loading, hasMore, page, loadProducts]);

  /**
   * Debounced search function
   * Delays search execution by 300ms to reduce computation
   */
  const debouncedSearch = useMemo(
    () => debounce((query: string) => {
      setSearchQuery(query);
      setPage(0);
      setProducts([]);
      setHasMore(true);
    }, 300),
    []
  );

  /**
   * Category filter function
   * Resets pagination when category changes
   */
  const filterByCategory = useCallback((cat: string | null) => {
    setCategory(cat);
    setPage(0);
    setProducts([]);
    setHasMore(true);
  }, []);

  /**
   * Load initial products when search or category changes
   * Resets to page 0 with fresh data
   */
  useEffect(() => {
    loadProducts(0, false);
  }, [searchQuery, category]);

  return {
    products,
    loading,
    hasMore,
    loadMore,
    search: debouncedSearch,
    filterByCategory,
    total,
    error
  };
}
