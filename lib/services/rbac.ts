import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import {
  Role,
  UserRole,
  Permission,
  ModuleName,
  ActionType,
  PermissionCheck,
  AccessControlContext,
  AuditLog,
} from '@/types/rbac'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { escapeOrValue } from '@/lib/utils/postgrest'

/**
 * RBAC Service for managing roles, permissions, and access control
 * Implements role-based access control with granular permission checking
 */
export class RBACService extends BaseService<Role> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'roles')
  }

  /**
   * Get all roles for a company
   */
  async getRolesByCompany(companyId: string): Promise<Role[]> {
    try {
      const { data, error } = await this.supabase
        .from('roles')
        .select('*')
        .or(`company_id.eq.${escapeOrValue(companyId)},is_system_role.eq.true`)
        .order('name')

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch roles',
          { originalError: error, companyId }
        )
      }

      return data as Role[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching roles',
        { originalError: error }
      )
    }
  }

  /**
   * Get user roles with full role details
   */
  async getUserRoles(userId: string, companyId: string): Promise<Role[]> {
    try {
      const { data, error } = await this.supabase
        .from('user_roles')
        .select(`
          role_id,
          roles (*)
        `)
        .eq('user_id', userId)
        .eq('company_id', companyId)

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch user roles',
          { originalError: error, userId, companyId }
        )
      }

      return data?.map((ur: any) => ur.roles).filter(Boolean) || []
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching user roles',
        { originalError: error }
      )
    }
  }

  /**
   * Assign a role to a user
   */
  async assignRole(
    userId: string,
    roleId: string,
    companyId: string,
    assignedBy?: string
  ): Promise<UserRole> {
    try {
      // Check if role assignment already exists
      const { data: existing } = await this.supabase
        .from('user_roles')
        .select('*')
        .eq('user_id', userId)
        .eq('role_id', roleId)
        .eq('company_id', companyId)
        .single()

      if (existing) {
        throw new ApiError(
          ErrorCode.CONFLICT,
          'User already has this role assigned',
          { userId, roleId, companyId }
        )
      }

      const { data, error } = await this.supabase
        .from('user_roles')
        .insert({
          user_id: userId,
          role_id: roleId,
          company_id: companyId,
          assigned_by: assignedBy,
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to assign role',
          { originalError: error, userId, roleId }
        )
      }

      return data as UserRole
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error assigning role',
        { originalError: error }
      )
    }
  }

  /**
   * Remove a role from a user
   */
  async removeRole(
    userId: string,
    roleId: string,
    companyId: string
  ): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('user_roles')
        .delete()
        .eq('user_id', userId)
        .eq('role_id', roleId)
        .eq('company_id', companyId)

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to remove role',
          { originalError: error, userId, roleId }
        )
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error removing role',
        { originalError: error }
      )
    }
  }

  /**
   * Get all permissions for a user by aggregating their roles
   */
  async getUserPermissions(
    userId: string,
    companyId: string
  ): Promise<Permission[]> {
    try {
      const roles = await this.getUserRoles(userId, companyId)
      
      // Aggregate permissions from all roles
      const permissionsMap = new Map<string, Permission>()
      
      roles.forEach((role) => {
        role.permissions.forEach((permission) => {
          const key = permission.module
          const existing = permissionsMap.get(key)
          
          if (existing) {
            // Merge actions, removing duplicates
            const mergedActions = Array.from(
              new Set([...existing.actions, ...permission.actions])
            )
            permissionsMap.set(key, {
              ...existing,
              actions: mergedActions,
            })
          } else {
            permissionsMap.set(key, { ...permission })
          }
        })
      })

      return Array.from(permissionsMap.values())
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching user permissions',
        { originalError: error }
      )
    }
  }

  /**
   * Check if a user has a specific permission
   */
  async hasPermission(
    userId: string,
    companyId: string,
    check: PermissionCheck
  ): Promise<boolean> {
    try {
      const permissions = await this.getUserPermissions(userId, companyId)
      
      return this.checkPermission(permissions, check)
    } catch (error) {
      console.error('Error checking permission:', error)
      return false
    }
  }

  /**
   * Check permission against a list of permissions (utility function)
   */
  checkPermission(
    permissions: Permission[],
    check: PermissionCheck
  ): boolean {
    const modulePermission = permissions.find((p) => p.module === check.module)
    
    if (!modulePermission) {
      return false
    }

    return modulePermission.actions.includes(check.action)
  }

  /**
   * Check if user can access a specific resource
   * This is a more advanced check that can include conditions
   */
  async canAccess(
    userId: string,
    companyId: string,
    module: ModuleName,
    action: ActionType,
    resourceId?: string
  ): Promise<boolean> {
    try {
      const hasBasicPermission = await this.hasPermission(userId, companyId, {
        module,
        action,
        resourceId,
      })

      if (!hasBasicPermission) {
        return false
      }

      // Additional resource-level checks can be implemented here
      // For example, checking if user owns the resource or is in the same department
      
      return true
    } catch (error) {
      console.error('Error checking access:', error)
      return false
    }
  }

  /**
   * Create a custom role for a company
   */
  async createCustomRole(
    companyId: string,
    roleData: {
      code: string
      name: string
      description?: string
      permissions: Permission[]
    }
  ): Promise<Role> {
    try {
      // Check if role code already exists for this company
      const { data: existing } = await this.supabase
        .from('roles')
        .select('*')
        .eq('code', roleData.code)
        .eq('company_id', companyId)
        .single()

      if (existing) {
        throw new ApiError(
          ErrorCode.CONFLICT,
          'Role code already exists for this company',
          { code: roleData.code, companyId }
        )
      }

      const { data, error } = await this.supabase
        .from('roles')
        .insert({
          code: roleData.code,
          name: roleData.name,
          description: roleData.description,
          permissions: roleData.permissions,
          is_system_role: false,
          company_id: companyId,
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create custom role',
          { originalError: error, roleData }
        )
      }

      return data as Role
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error creating custom role',
        { originalError: error }
      )
    }
  }

  /**
   * Update role permissions
   */
  async updateRolePermissions(
    roleId: string,
    permissions: Permission[]
  ): Promise<Role> {
    try {
      // Check if it's a system role
      const role = await this.getById(roleId)
      
      if (!role) {
        throw new ApiError(
          ErrorCode.NOT_FOUND,
          'Role not found',
          { roleId }
        )
      }

      if (role.is_system_role) {
        throw new ApiError(
          ErrorCode.AUTHORIZATION_ERROR,
          'Cannot modify system role permissions',
          { roleId }
        )
      }

      return await this.update(roleId, { permissions } as Partial<Role>)
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error updating role permissions',
        { originalError: error }
      )
    }
  }

  /**
   * Get access control context for a user
   * This provides all the information needed for permission checks
   */
  async getAccessControlContext(
    userId: string,
    companyId: string
  ): Promise<AccessControlContext> {
    try {
      const roles = await this.getUserRoles(userId, companyId)
      const permissions = await this.getUserPermissions(userId, companyId)

      // Get user's department
      const { data: profile } = await this.supabase
        .from('profiles')
        .select('department_id')
        .eq('id', userId)
        .single()

      return {
        userId,
        companyId,
        departmentId: profile?.department_id,
        roles,
        permissions,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error getting access control context',
        { originalError: error }
      )
    }
  }

  /**
   * Log an audit entry
   */
  async logAudit(
    auditData: Omit<AuditLog, 'id' | 'created_at'>
  ): Promise<AuditLog> {
    try {
      const { data, error } = await this.supabase
        .from('erp_audit_logs')
        .insert(auditData)
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to log audit entry',
          { originalError: error }
        )
      }

      return data as AuditLog
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error logging audit entry',
        { originalError: error }
      )
    }
  }

  /**
   * Get audit logs with filtering
   */
  async getAuditLogs(options: {
    companyId: string
    userId?: string
    module?: ModuleName
    startDate?: string
    endDate?: string
    limit?: number
    offset?: number
  }): Promise<AuditLog[]> {
    try {
      let query = this.supabase
        .from('erp_audit_logs')
        .select('*')
        .eq('company_id', options.companyId)

      if (options.userId) {
        query = query.eq('user_id', options.userId)
      }

      if (options.module) {
        query = query.eq('module', options.module)
      }

      if (options.startDate) {
        query = query.gte('created_at', options.startDate)
      }

      if (options.endDate) {
        query = query.lte('created_at', options.endDate)
      }

      query = query.order('created_at', { ascending: false })

      if (options.limit) {
        query = query.limit(options.limit)
      }

      if (options.offset) {
        query = query.range(
          options.offset,
          options.offset + (options.limit || 50) - 1
        )
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch audit logs',
          { originalError: error }
        )
      }

      return data as AuditLog[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching audit logs',
        { originalError: error }
      )
    }
  }
}

/**
 * Default system roles with predefined permissions
 */
export const DEFAULT_ROLES = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Administrator',
    description: 'Full system access with all permissions',
    is_system_role: true,
    permissions: [
      {
        module: 'dashboard' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'inventory' as ModuleName,
        actions: ['create', 'read', 'update', 'delete'] as ActionType[],
      },
      {
        module: 'products' as ModuleName,
        actions: ['create', 'read', 'update', 'delete', 'import', 'export'] as ActionType[],
      },
      {
        module: 'purchase_orders' as ModuleName,
        actions: ['create', 'read', 'update', 'delete', 'approve', 'reject'] as ActionType[],
      },
      {
        module: 'sales_orders' as ModuleName,
        actions: ['create', 'read', 'update', 'delete', 'approve'] as ActionType[],
      },
      {
        module: 'quotations' as ModuleName,
        actions: ['create', 'read', 'update', 'delete'] as ActionType[],
      },
      {
        module: 'customers' as ModuleName,
        actions: ['create', 'read', 'update', 'delete', 'export'] as ActionType[],
      },
      {
        module: 'suppliers' as ModuleName,
        actions: ['create', 'read', 'update', 'delete', 'export'] as ActionType[],
      },
      {
        module: 'warehouses' as ModuleName,
        actions: ['create', 'read', 'update', 'delete'] as ActionType[],
      },
      {
        module: 'manufacturing' as ModuleName,
        actions: ['create', 'read', 'update', 'delete', 'approve'] as ActionType[],
      },
      {
        module: 'finance' as ModuleName,
        actions: ['create', 'read', 'update', 'delete', 'approve'] as ActionType[],
      },
      {
        module: 'accounting' as ModuleName,
        actions: ['create', 'read', 'update', 'delete'] as ActionType[],
      },
      {
        module: 'hr' as ModuleName,
        actions: ['create', 'read', 'update', 'delete', 'approve'] as ActionType[],
      },
      {
        module: 'crm' as ModuleName,
        actions: ['create', 'read', 'update', 'delete'] as ActionType[],
      },
      {
        module: 'reports' as ModuleName,
        actions: ['read', 'export', 'print'] as ActionType[],
      },
      {
        module: 'settings' as ModuleName,
        actions: ['read', 'update'] as ActionType[],
      },
      {
        module: 'users' as ModuleName,
        actions: ['create', 'read', 'update', 'delete'] as ActionType[],
      },
      {
        module: 'audit_logs' as ModuleName,
        actions: ['read', 'export'] as ActionType[],
      },
    ],
  },
  {
    code: 'ADMIN',
    name: 'Administrator',
    description: 'Administrative access with most permissions',
    is_system_role: true,
    permissions: [
      {
        module: 'dashboard' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'inventory' as ModuleName,
        actions: ['create', 'read', 'update', 'delete'] as ActionType[],
      },
      {
        module: 'products' as ModuleName,
        actions: ['create', 'read', 'update', 'delete', 'import', 'export'] as ActionType[],
      },
      {
        module: 'purchase_orders' as ModuleName,
        actions: ['create', 'read', 'update', 'approve'] as ActionType[],
      },
      {
        module: 'sales_orders' as ModuleName,
        actions: ['create', 'read', 'update', 'approve'] as ActionType[],
      },
      {
        module: 'quotations' as ModuleName,
        actions: ['create', 'read', 'update', 'delete'] as ActionType[],
      },
      {
        module: 'customers' as ModuleName,
        actions: ['create', 'read', 'update', 'export'] as ActionType[],
      },
      {
        module: 'suppliers' as ModuleName,
        actions: ['create', 'read', 'update', 'export'] as ActionType[],
      },
      {
        module: 'warehouses' as ModuleName,
        actions: ['read', 'update'] as ActionType[],
      },
      {
        module: 'reports' as ModuleName,
        actions: ['read', 'export', 'print'] as ActionType[],
      },
      {
        module: 'settings' as ModuleName,
        actions: ['read', 'update'] as ActionType[],
      },
      {
        module: 'users' as ModuleName,
        actions: ['create', 'read', 'update'] as ActionType[],
      },
    ],
  },
  {
    code: 'MANAGER',
    name: 'Manager',
    description: 'Management level access with approval permissions',
    is_system_role: true,
    permissions: [
      {
        module: 'dashboard' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'inventory' as ModuleName,
        actions: ['read', 'update'] as ActionType[],
      },
      {
        module: 'products' as ModuleName,
        actions: ['read', 'update', 'export'] as ActionType[],
      },
      {
        module: 'purchase_orders' as ModuleName,
        actions: ['create', 'read', 'update', 'approve', 'reject'] as ActionType[],
      },
      {
        module: 'sales_orders' as ModuleName,
        actions: ['create', 'read', 'update', 'approve'] as ActionType[],
      },
      {
        module: 'quotations' as ModuleName,
        actions: ['create', 'read', 'update'] as ActionType[],
      },
      {
        module: 'customers' as ModuleName,
        actions: ['read', 'update', 'export'] as ActionType[],
      },
      {
        module: 'suppliers' as ModuleName,
        actions: ['read', 'update', 'export'] as ActionType[],
      },
      {
        module: 'reports' as ModuleName,
        actions: ['read', 'export', 'print'] as ActionType[],
      },
    ],
  },
  {
    code: 'SALES_REP',
    name: 'Sales Representative',
    description: 'Sales focused permissions',
    is_system_role: true,
    permissions: [
      {
        module: 'dashboard' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'products' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'sales_orders' as ModuleName,
        actions: ['create', 'read', 'update'] as ActionType[],
      },
      {
        module: 'quotations' as ModuleName,
        actions: ['create', 'read', 'update'] as ActionType[],
      },
      {
        module: 'customers' as ModuleName,
        actions: ['create', 'read', 'update'] as ActionType[],
      },
      {
        module: 'crm' as ModuleName,
        actions: ['create', 'read', 'update'] as ActionType[],
      },
      {
        module: 'reports' as ModuleName,
        actions: ['read', 'print'] as ActionType[],
      },
    ],
  },
  {
    code: 'WAREHOUSE_STAFF',
    name: 'Warehouse Staff',
    description: 'Warehouse and inventory management permissions',
    is_system_role: true,
    permissions: [
      {
        module: 'dashboard' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'inventory' as ModuleName,
        actions: ['create', 'read', 'update'] as ActionType[],
      },
      {
        module: 'products' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'purchase_orders' as ModuleName,
        actions: ['read', 'update'] as ActionType[],
      },
      {
        module: 'sales_orders' as ModuleName,
        actions: ['read', 'update'] as ActionType[],
      },
      {
        module: 'warehouses' as ModuleName,
        actions: ['read'] as ActionType[],
      },
    ],
  },
  {
    code: 'ACCOUNTANT',
    name: 'Accountant',
    description: 'Financial and accounting permissions',
    is_system_role: true,
    permissions: [
      {
        module: 'dashboard' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'finance' as ModuleName,
        actions: ['create', 'read', 'update'] as ActionType[],
      },
      {
        module: 'accounting' as ModuleName,
        actions: ['create', 'read', 'update'] as ActionType[],
      },
      {
        module: 'purchase_orders' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'sales_orders' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'customers' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'suppliers' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'reports' as ModuleName,
        actions: ['read', 'export', 'print'] as ActionType[],
      },
    ],
  },
  {
    code: 'VIEWER',
    name: 'Viewer',
    description: 'Read-only access to most modules',
    is_system_role: true,
    permissions: [
      {
        module: 'dashboard' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'inventory' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'products' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'purchase_orders' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'sales_orders' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'customers' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'suppliers' as ModuleName,
        actions: ['read'] as ActionType[],
      },
      {
        module: 'reports' as ModuleName,
        actions: ['read', 'print'] as ActionType[],
      },
    ],
  },
]
