/**
 * React Hook for ERP Integration
 * 
 * Provides easy access to unified ERP and seller data
 */

import { useState, useEffect } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { integrationService } from '@/lib/services/integration'
import type { UnifiedProduct, UnifiedOrder, UnifiedCustomer } from '@/lib/services/integration'

export function useERPIntegration() {
  const { user } = useAuth()
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (user?.id) {
      integrationService.getCompanyIdFromSeller(user.id)
        .then(id => {
          setCompanyId(id)
          setLoading(false)
        })
        .catch(() => {
          setLoading(false)
        })
    } else {
      setLoading(false)
    }
  }, [user])

  return {
    companyId,
    sellerId: user?.id || null,
    hasERP: !!companyId,
    loading,
    integrationService
  }
}

/**
 * Hook to get unified products
 */
export function useUnifiedProducts(options?: {
  search?: string
  category?: string
  status?: 'active' | 'inactive'
  limit?: number
  offset?: number
}) {
  const { companyId, sellerId, hasERP } = useERPIntegration()
  const [products, setProducts] = useState<UnifiedProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    if (hasERP && companyId && sellerId) {
      setLoading(true)
      integrationService.products.getUnifiedProducts({
        companyId,
        sellerId,
        ...options
      })
        .then(({ products, total }) => {
          setProducts(products)
          setTotal(total)
          setLoading(false)
        })
        .catch(error => {
          console.error('Error fetching unified products:', error)
          setLoading(false)
        })
    } else {
      setLoading(false)
    }
  }, [companyId, sellerId, hasERP, options?.search, options?.category, options?.status])

  return { products, loading, total }
}

/**
 * Hook to get unified orders
 */
export function useUnifiedOrders(options?: {
  status?: string
  search?: string
  limit?: number
  offset?: number
}) {
  const { companyId, sellerId, hasERP } = useERPIntegration()
  const [orders, setOrders] = useState<UnifiedOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    if (hasERP && companyId && sellerId) {
      setLoading(true)
      integrationService.orders.getUnifiedOrders({
        companyId,
        sellerId,
        ...options
      })
        .then(({ orders, total }) => {
          setOrders(orders)
          setTotal(total)
          setLoading(false)
        })
        .catch(error => {
          console.error('Error fetching unified orders:', error)
          setLoading(false)
        })
    } else {
      setLoading(false)
    }
  }, [companyId, sellerId, hasERP, options?.status, options?.search])

  return { orders, loading, total }
}

/**
 * Hook to get unified customers
 */
export function useUnifiedCustomers(options?: {
  search?: string
  limit?: number
  offset?: number
}) {
  const { companyId, sellerId, hasERP } = useERPIntegration()
  const [customers, setCustomers] = useState<UnifiedCustomer[]>([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    if (hasERP && companyId && sellerId) {
      setLoading(true)
      integrationService.customers.getUnifiedCustomers({
        companyId,
        sellerId,
        ...options
      })
        .then(({ customers, total }) => {
          setCustomers(customers)
          setTotal(total)
          setLoading(false)
        })
        .catch(error => {
          console.error('Error fetching unified customers:', error)
          setLoading(false)
        })
    } else {
      setLoading(false)
    }
  }, [companyId, sellerId, hasERP, options?.search])

  return { customers, loading, total }
}

