// @ts-nocheck
/**
 * React Query Hooks for Caching
 * 
 * Provides custom hooks for common queries with proper caching configuration
 */

import { useQuery, useMutation, useQueryClient, UseQueryOptions, UseMutationOptions } from '@tanstack/react-query'
import { cacheKeys, CACHE_CONFIG, getCacheInvalidator } from '@/lib/services/cache'
import { createClient } from '@/lib/supabase'

// Generic query hook with caching
export function useCachedQuery<TData = any, TError = Error>(
  queryKey: any[],
  queryFn: () => Promise<TData>,
  options?: Omit<UseQueryOptions<TData, TError>, 'queryKey' | 'queryFn'>
) {
  return useQuery<TData, TError>({
    queryKey,
    queryFn,
    ...options,
  })
}

// Company hooks
export function useCompany(companyId: string) {
  const supabase = createClient()
  
  return useCachedQuery(
    cacheKeys.company(companyId),
    async () => {
      const { data, error } = await supabase
        .from('companies')
        .select('*')
        .eq('id', companyId)
        .single()
      
      if (error) throw error
      return data
    },
    {
      staleTime: CACHE_CONFIG.STALE_TIME.REFERENCE,
      enabled: !!companyId,
    }
  )
}

export function useCompanySettings(companyId: string) {
  const supabase = createClient()
  
  return useCachedQuery(
    cacheKeys.companySettings(companyId),
    async () => {
      const { data, error } = await supabase
        .from('erp_system_settings')
        .select('*')
        .eq('company_id', companyId)
        .single()
      
      if (error) throw error
      return data
    },
    {
      staleTime: CACHE_CONFIG.STALE_TIME.STATIC,
      enabled: !!companyId,
    }
  )
}

// Warehouse hooks
export function useWarehouses(companyId: string) {
  const supabase = createClient()
  
  return useCachedQuery(
    cacheKeys.warehouses(companyId),
    async () => {
      const { data, error } = await supabase
        .from('warehouses')
        .select('*')
        .eq('company_id', companyId)
        .eq('status', 'active')
        .order('name')
      
      if (error) throw error
      return data
    },
    {
      staleTime: CACHE_CONFIG.STALE_TIME.REFERENCE,
      enabled: !!companyId,
    }
  )
}

// Product hooks
export function useProducts(companyId: string, filters?: any) {
  const supabase = createClient()
  
  return useCachedQuery(
    cacheKeys.products(companyId, filters),
    async () => {
      let query = supabase
        .from('erp_products')
        .select('*')
        .eq('company_id', companyId)
      
      if (filters?.status) {
        query = query.eq('status', filters.status)
      }
      if (filters?.category_id) {
        query = query.eq('category_id', filters.category_id)
      }
      if (filters?.search) {
        query = query.or(`name.ilike.%${filters.search}%,sku.ilike.%${filters.search}%`)
      }
      
      const { data, error } = await query.order('name')
      
      if (error) throw error
      return data
    },
    {
      staleTime: CACHE_CONFIG.STALE_TIME.REFERENCE,
      enabled: !!companyId,
    }
  )
}

export function useProduct(productId: string) {
  const supabase = createClient()
  
  return useCachedQuery(
    cacheKeys.product(productId),
    async () => {
      const { data, error } = await supabase
        .from('erp_products')
        .select('*, product_categories(*)')
        .eq('id', productId)
        .single()
      
      if (error) throw error
      return data
    },
    {
      staleTime: CACHE_CONFIG.STALE_TIME.REFERENCE,
      enabled: !!productId,
    }
  )
}

// Inventory hooks
export function useInventory(companyId: string, warehouseId?: string) {
  const supabase = createClient()
  
  return useCachedQuery(
    cacheKeys.inventory(companyId, warehouseId),
    async () => {
      let query = supabase
        .from('current_inventory')
        .select('*, erp_products(*), warehouses(*)')
        .eq('company_id', companyId)
      
      if (warehouseId) {
        query = query.eq('warehouse_id', warehouseId)
      }
      
      const { data, error } = await query.order('erp_products(name)')
      
      if (error) throw error
      return data
    },
    {
      staleTime: CACHE_CONFIG.STALE_TIME.TRANSACTIONAL,
      enabled: !!companyId,
    }
  )
}

// Customer hooks
export function useCustomers(companyId: string, filters?: any) {
  const supabase = createClient()
  
  return useCachedQuery(
    cacheKeys.customers(companyId, filters),
    async () => {
      let query = supabase
        .from('customers')
        .select('*')
        .eq('company_id', companyId)
      
      if (filters?.status) {
        query = query.eq('status', filters.status)
      }
      if (filters?.search) {
        query = query.or(`name.ilike.%${filters.search}%,email.ilike.%${filters.search}%`)
      }
      
      const { data, error } = await query.order('name')
      
      if (error) throw error
      return data
    },
    {
      staleTime: CACHE_CONFIG.STALE_TIME.REFERENCE,
      enabled: !!companyId,
    }
  )
}

export function useCustomer(customerId: string) {
  const supabase = createClient()
  
  return useCachedQuery(
    cacheKeys.customer(customerId),
    async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('id', customerId)
        .single()
      
      if (error) throw error
      return data
    },
    {
      staleTime: CACHE_CONFIG.STALE_TIME.REFERENCE,
      enabled: !!customerId,
    }
  )
}

// Supplier hooks
export function useSuppliers(companyId: string, filters?: any) {
  const supabase = createClient()
  
  return useCachedQuery(
    cacheKeys.suppliers(companyId, filters),
    async () => {
      let query = supabase
        .from('suppliers')
        .select('*')
        .eq('company_id', companyId)
      
      if (filters?.status) {
        query = query.eq('status', filters.status)
      }
      if (filters?.search) {
        query = query.or(`name.ilike.%${filters.search}%,email.ilike.%${filters.search}%`)
      }
      
      const { data, error } = await query.order('name')
      
      if (error) throw error
      return data
    },
    {
      staleTime: CACHE_CONFIG.STALE_TIME.REFERENCE,
      enabled: !!companyId,
    }
  )
}

// Sales Order hooks
export function useSalesOrders(companyId: string, filters?: any) {
  const supabase = createClient()
  
  return useCachedQuery(
    cacheKeys.salesOrders(companyId, filters),
    async () => {
      let query = supabase
        .from('sales_orders')
        .select('*, customers(name)')
        .eq('company_id', companyId)
      
      if (filters?.status) {
        query = query.eq('status', filters.status)
      }
      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id)
      }
      
      const { data, error } = await query.order('order_date', { ascending: false })
      
      if (error) throw error
      return data
    },
    {
      staleTime: CACHE_CONFIG.STALE_TIME.TRANSACTIONAL,
      enabled: !!companyId,
    }
  )
}

// Purchase Order hooks
export function usePurchaseOrders(companyId: string, filters?: any) {
  const supabase = createClient()
  
  return useCachedQuery(
    cacheKeys.purchaseOrders(companyId, filters),
    async () => {
      let query = supabase
        .from('purchase_orders')
        .select('*, suppliers(name)')
        .eq('company_id', companyId)
      
      if (filters?.status) {
        query = query.eq('status', filters.status)
      }
      if (filters?.supplier_id) {
        query = query.eq('supplier_id', filters.supplier_id)
      }
      
      const { data, error } = await query.order('order_date', { ascending: false })
      
      if (error) throw error
      return data
    },
    {
      staleTime: CACHE_CONFIG.STALE_TIME.TRANSACTIONAL,
      enabled: !!companyId,
    }
  )
}

// Dashboard hooks
export function useDashboard(type: string, companyId: string, period?: string) {
  const supabase = createClient()
  
  return useCachedQuery(
    cacheKeys.dashboard(type, companyId, period),
    async () => {
      // This would call your dashboard service
      // For now, returning a placeholder
      return { type, companyId, period, data: {} }
    },
    {
      staleTime: CACHE_CONFIG.STALE_TIME.REALTIME,
      enabled: !!companyId,
      refetchInterval: 60000, // Refetch every minute for dashboards
    }
  )
}

// Mutation hooks with automatic cache invalidation
export function useInvalidateCache() {
  const queryClient = useQueryClient()
  const invalidator = getCacheInvalidator()
  
  return {
    invalidateProducts: (companyId: string, productId?: string) => 
      invalidator.invalidateProducts(companyId, productId),
    invalidateInventory: (companyId: string, warehouseId?: string) => 
      invalidator.invalidateInventory(companyId, warehouseId),
    invalidateSalesOrders: (companyId: string, orderId?: string) => 
      invalidator.invalidateSalesOrders(companyId, orderId),
    invalidatePurchaseOrders: (companyId: string, orderId?: string) => 
      invalidator.invalidatePurchaseOrders(companyId, orderId),
    invalidateCustomers: (companyId: string, customerId?: string) => 
      invalidator.invalidateCustomers(companyId, customerId),
    invalidateSuppliers: (companyId: string, supplierId?: string) => 
      invalidator.invalidateSuppliers(companyId, supplierId),
    invalidateFinancial: (companyId: string) => 
      invalidator.invalidateFinancial(companyId),
    invalidateDashboards: (companyId: string) => 
      invalidator.invalidateDashboards(companyId),
  }
}

// Optimistic update helper
export function useOptimisticUpdate<TData = any>(
  queryKey: any[],
  updateFn: (oldData: TData, newData: any) => TData
) {
  const queryClient = useQueryClient()
  
  return {
    onMutate: async (newData: any) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey })
      
      // Snapshot previous value
      const previousData = queryClient.getQueryData<TData>(queryKey)
      
      // Optimistically update
      if (previousData) {
        queryClient.setQueryData<TData>(queryKey, updateFn(previousData, newData))
      }
      
      return { previousData }
    },
    onError: (err: any, newData: any, context: any) => {
      // Rollback on error
      if (context?.previousData) {
        queryClient.setQueryData(queryKey, context.previousData)
      }
    },
    onSettled: () => {
      // Refetch after mutation
      queryClient.invalidateQueries({ queryKey })
    },
  }
}
