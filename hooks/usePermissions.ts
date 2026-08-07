'use client'
import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import { RBACService } from '@/lib/services/rbac'
import {
  Permission,
  ModuleName,
  ActionType,
  PermissionCheck,
  AccessControlContext,
} from '@/types/rbac'

interface UsePermissionsReturn {
  permissions: Permission[]
  loading: boolean
  error: Error | null
  hasPermission: (module: ModuleName, action: ActionType) => boolean
  canAccess: (module: ModuleName, action: ActionType, resourceId?: string) => Promise<boolean>
  checkPermission: (check: PermissionCheck) => boolean
  context: AccessControlContext | null
  refreshPermissions: () => Promise<void>
}

/**
 * Hook for checking user permissions
 * Provides utilities to check if the current user has specific permissions
 */
export function usePermissions(): UsePermissionsReturn {
  const { user, sellerDetails } = useAuth()
  const [permissions, setPermissions] = useState<Permission[]>([])
  const [context, setContext] = useState<AccessControlContext | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const supabase = createClient()
  const rbacService = new RBACService(supabase)

  const loadPermissions = useCallback(async () => {
    if (!user?.id) {
      setPermissions([])
      setContext(null)
      setLoading(false)
      return
    }

    // Use seller details id as company_id for now
    // In the future, this should come from a proper company_id field in the user profile
    const companyId = sellerDetails?.id

    if (!companyId) {
      setPermissions([])
      setContext(null)
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      setError(null)

      // Load user permissions
      const userPermissions = await rbacService.getUserPermissions(
        user.id,
        companyId
      )
      setPermissions(userPermissions)

      // Load full access control context
      const accessContext = await rbacService.getAccessControlContext(
        user.id,
        companyId
      )
      setContext(accessContext)
    } catch (err) {
      console.error('Error loading permissions:', err)
      setError(err instanceof Error ? err : new Error('Failed to load permissions'))
      setPermissions([])
      setContext(null)
    } finally {
      setLoading(false)
    }
  }, [user?.id, sellerDetails?.id])

  useEffect(() => {
    loadPermissions()
  }, [loadPermissions])

  /**
   * Check if user has a specific permission (synchronous)
   */
  const hasPermission = useCallback(
    (module: ModuleName, action: ActionType): boolean => {
      if (!permissions.length) {
        return false
      }

      return rbacService.checkPermission(permissions, { module, action })
    },
    [permissions]
  )

  /**
   * Check if user can access a resource (asynchronous, includes additional checks)
   */
  const canAccess = useCallback(
    async (
      module: ModuleName,
      action: ActionType,
      resourceId?: string
    ): Promise<boolean> => {
      if (!user?.id) {
        return false
      }

      const companyId = sellerDetails?.id
      if (!companyId) {
        return false
      }

      try {
        return await rbacService.canAccess(
          user.id,
          companyId,
          module,
          action,
          resourceId
        )
      } catch (err) {
        console.error('Error checking access:', err)
        return false
      }
    },
    [user?.id, sellerDetails?.id]
  )

  /**
   * Check permission with full PermissionCheck object
   */
  const checkPermission = useCallback(
    (check: PermissionCheck): boolean => {
      if (!permissions.length) {
        return false
      }

      return rbacService.checkPermission(permissions, check)
    },
    [permissions]
  )

  /**
   * Refresh permissions from the server
   */
  const refreshPermissions = useCallback(async () => {
    await loadPermissions()
  }, [loadPermissions])

  return {
    permissions,
    loading,
    error,
    hasPermission,
    canAccess,
    checkPermission,
    context,
    refreshPermissions,
  }
}

/**
 * Hook for checking a specific permission
 * Useful when you only need to check one permission
 */
export function useHasPermission(
  module: ModuleName,
  action: ActionType
): boolean {
  const { hasPermission } = usePermissions()
  return hasPermission(module, action)
}

/**
 * Hook for checking multiple permissions
 * Returns true only if user has ALL specified permissions
 */
export function useHasAllPermissions(
  checks: Array<{ module: ModuleName; action: ActionType }>
): boolean {
  const { hasPermission } = usePermissions()
  
  return checks.every((check) => hasPermission(check.module, check.action))
}

/**
 * Hook for checking multiple permissions
 * Returns true if user has ANY of the specified permissions
 */
export function useHasAnyPermission(
  checks: Array<{ module: ModuleName; action: ActionType }>
): boolean {
  const { hasPermission } = usePermissions()
  
  return checks.some((check) => hasPermission(check.module, check.action))
}
