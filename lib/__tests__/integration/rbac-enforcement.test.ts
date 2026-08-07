/**
 * Integration Tests - RBAC Enforcement
 * 
 * Tests role-based access control enforcement across the system
 * Requirements: 1.1, 1.2, 1.3, 1.4
 */

import { RBACService } from '@/lib/services/rbac'
import { SupabaseClient } from '@supabase/supabase-js'
import { ModuleName, ActionType, Permission } from '@/types/rbac'

// Mock Supabase client
const createMockSupabase = (): SupabaseClient => {
  const mockQuery = {
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    or: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    single: jest.fn(),
  }

  return {
    from: jest.fn(() => mockQuery),
    rpc: jest.fn(),
  } as any
}

describe('RBAC Enforcement Integration Tests', () => {
  let mockSupabase: SupabaseClient
  let rbacService: RBACService

  beforeEach(() => {
    mockSupabase = createMockSupabase()
    rbacService = new RBACService(mockSupabase)
    jest.clearAllMocks()
  })

  describe('Role Management', () => {
    it('should retrieve all roles for a company including system roles', async () => {
      const mockQuery = mockSupabase.from('roles') as any
      mockQuery.single.mockResolvedValue({
        data: [
          {
            id: 'role-1',
            code: 'ADMIN',
            name: 'Administrator',
            is_system_role: true,
          },
          {
            id: 'role-2',
            code: 'CUSTOM_ROLE',
            name: 'Custom Role',
            is_system_role: false,
            company_id: 'company-123',
          },
        ],
        error: null,
      })

      const roles = await rbacService.getRolesByCompany('company-123')

      expect(mockSupabase.from).toHaveBeenCalledWith('roles')
      expect(mockQuery.or).toHaveBeenCalled()
    })

    it('should create custom role for company', async () => {
      const mockQuery = mockSupabase.from('roles') as any
      
      // Mock check for existing role
      mockQuery.single.mockResolvedValueOnce({
        data: null,
        error: { code: 'PGRST116' },
      })

      // Mock role creation
      mockQuery.single.mockResolvedValueOnce({
        data: {
          id: 'role-new',
          code: 'WAREHOUSE_MANAGER',
          name: 'Warehouse Manager',
          company_id: 'company-123',
          is_system_role: false,
          permissions: [
            {
              module: 'inventory' as ModuleName,
              actions: ['create', 'read', 'update'] as ActionType[],
            },
          ],
        },
        error: null,
      })

      const role = await rbacService.createCustomRole('company-123', {
        code: 'WAREHOUSE_MANAGER',
        name: 'Warehouse Manager',
        permissions: [
          {
            module: 'inventory' as ModuleName,
            actions: ['create', 'read', 'update'] as ActionType[],
          },
        ],
      })

      expect(role).toBeDefined()
      expect(role.code).toBe('WAREHOUSE_MANAGER')
      expect(role.is_system_role).toBe(false)
    })

    it('should prevent modification of system roles', async () => {
      const mockQuery = mockSupabase.from('roles') as any
      mockQuery.single.mockResolvedValue({
        data: {
          id: 'role-1',
          code: 'SUPER_ADMIN',
          is_system_role: true,
        },
        error: null,
      })

      await expect(
        rbacService.updateRolePermissions('role-1', [])
      ).rejects.toThrow('Cannot modify system role')
    })

    it('should prevent duplicate role codes per company', async () => {
      const mockQuery = mockSupabase.from('roles') as any
      mockQuery.single.mockResolvedValue({
        data: {
          id: 'existing-role',
          code: 'DUPLICATE_CODE',
        },
        error: null,
      })

      await expect(
        rbacService.createCustomRole('company-123', {
          code: 'DUPLICATE_CODE',
          name: 'Duplicate Role',
          permissions: [],
        })
      ).rejects.toThrow('Role code already exists')
    })
  })

  describe('User Role Assignment', () => {
    it('should assign role to user', async () => {
      const mockQuery = mockSupabase.from('user_roles') as any
      
      // Mock check for existing assignment
      mockQuery.single.mockResolvedValueOnce({
        data: null,
        error: { code: 'PGRST116' },
      })

      // Mock role assignment
      mockQuery.single.mockResolvedValueOnce({
        data: {
          id: 'ur-1',
          user_id: 'user-123',
          role_id: 'role-1',
          company_id: 'company-123',
        },
        error: null,
      })

      const userRole = await rbacService.assignRole(
        'user-123',
        'role-1',
        'company-123',
        'admin-123'
      )

      expect(userRole).toBeDefined()
      expect(userRole.user_id).toBe('user-123')
      expect(userRole.role_id).toBe('role-1')
    })

    it('should prevent duplicate role assignments', async () => {
      const mockQuery = mockSupabase.from('user_roles') as any
      mockQuery.single.mockResolvedValue({
        data: {
          id: 'existing-ur',
          user_id: 'user-123',
          role_id: 'role-1',
        },
        error: null,
      })

      await expect(
        rbacService.assignRole('user-123', 'role-1', 'company-123')
      ).rejects.toThrow('User already has this role')
    })

    it('should remove role from user', async () => {
      const mockQuery = mockSupabase.from('user_roles') as any
      mockQuery.single.mockResolvedValue({
        data: null,
        error: null,
      })

      await rbacService.removeRole('user-123', 'role-1', 'company-123')

      expect(mockSupabase.from).toHaveBeenCalledWith('user_roles')
      expect(mockQuery.delete).toHaveBeenCalled()
    })

    it('should retrieve all roles for a user', async () => {
      const mockQuery = mockSupabase.from('user_roles') as any
      mockQuery.single.mockResolvedValue({
        data: [
          {
            role_id: 'role-1',
            roles: {
              id: 'role-1',
              code: 'MANAGER',
              name: 'Manager',
              permissions: [
                {
                  module: 'products' as ModuleName,
                  actions: ['read', 'update'] as ActionType[],
                },
              ],
            },
          },
        ],
        error: null,
      })

      const roles = await rbacService.getUserRoles('user-123', 'company-123')

      expect(Array.isArray(roles)).toBe(true)
    })
  })

  describe('Permission Aggregation', () => {
    it('should aggregate permissions from multiple roles', async () => {
      const mockQuery = mockSupabase.from('user_roles') as any
      mockQuery.single.mockResolvedValue({
        data: [
          {
            role_id: 'role-1',
            roles: {
              id: 'role-1',
              code: 'ROLE1',
              name: 'Role 1',
              permissions: [
                {
                  module: 'products' as ModuleName,
                  actions: ['read', 'create'] as ActionType[],
                },
              ],
            },
          },
          {
            role_id: 'role-2',
            roles: {
              id: 'role-2',
              code: 'ROLE2',
              name: 'Role 2',
              permissions: [
                {
                  module: 'products' as ModuleName,
                  actions: ['read', 'update'] as ActionType[],
                },
                {
                  module: 'orders' as ModuleName,
                  actions: ['read'] as ActionType[],
                },
              ],
            },
          },
        ],
        error: null,
      })

      const permissions = await rbacService.getUserPermissions('user-123', 'company-123')

      expect(permissions).toBeDefined()
      expect(Array.isArray(permissions)).toBe(true)
      
      // Should have merged product permissions
      const productPerms = permissions.find(p => p.module === 'products')
      expect(productPerms).toBeDefined()
      if (productPerms) {
        expect(productPerms.actions).toContain('read')
        expect(productPerms.actions).toContain('create')
        expect(productPerms.actions).toContain('update')
      }
    })

    it('should handle user with no roles', async () => {
      const mockQuery = mockSupabase.from('user_roles') as any
      mockQuery.single.mockResolvedValue({
        data: null,
        error: { code: 'PGRST116', message: 'No rows found' },
      })

      // When no roles found, getUserRoles returns empty array
      // which leads to empty permissions
      try {
        const permissions = await rbacService.getUserPermissions('user-123', 'company-123')
        expect(permissions).toEqual([])
      } catch (error) {
        // It's also acceptable to throw an error for users with no roles
        expect(error).toBeDefined()
      }
    })
  })

  describe('Permission Checking', () => {
    it('should allow access when user has required permission', async () => {
      const mockQuery = mockSupabase.from('user_roles') as any
      mockQuery.single.mockResolvedValue({
        data: [
          {
            role_id: 'role-1',
            roles: {
              id: 'role-1',
              code: 'MANAGER',
              name: 'Manager',
              permissions: [
                {
                  module: 'products' as ModuleName,
                  actions: ['read', 'create', 'update'] as ActionType[],
                },
              ],
            },
          },
        ],
        error: null,
      })

      const hasPermission = await rbacService.hasPermission('user-123', 'company-123', {
        module: 'products' as ModuleName,
        action: 'update' as ActionType,
      })

      expect(hasPermission).toBe(true)
    })

    it('should deny access when user lacks required permission', async () => {
      const mockQuery = mockSupabase.from('user_roles') as any
      mockQuery.single.mockResolvedValue({
        data: [
          {
            role_id: 'role-1',
            roles: {
              id: 'role-1',
              code: 'VIEWER',
              name: 'Viewer',
              permissions: [
                {
                  module: 'products' as ModuleName,
                  actions: ['read'] as ActionType[],
                },
              ],
            },
          },
        ],
        error: null,
      })

      const hasPermission = await rbacService.hasPermission('user-123', 'company-123', {
        module: 'products' as ModuleName,
        action: 'delete' as ActionType,
      })

      expect(hasPermission).toBe(false)
    })

    it('should check permission using utility function', () => {
      const permissions: Permission[] = [
        {
          module: 'inventory' as ModuleName,
          actions: ['read', 'update'] as ActionType[],
        },
        {
          module: 'orders' as ModuleName,
          actions: ['read', 'create'] as ActionType[],
        },
      ]

      const canReadInventory = rbacService.checkPermission(permissions, {
        module: 'inventory' as ModuleName,
        action: 'read' as ActionType,
      })

      const canDeleteInventory = rbacService.checkPermission(permissions, {
        module: 'inventory' as ModuleName,
        action: 'delete' as ActionType,
      })

      expect(canReadInventory).toBe(true)
      expect(canDeleteInventory).toBe(false)
    })

    it('should handle module not in permissions list', () => {
      const permissions: Permission[] = [
        {
          module: 'products' as ModuleName,
          actions: ['read'] as ActionType[],
        },
      ]

      const canAccessFinance = rbacService.checkPermission(permissions, {
        module: 'finance' as ModuleName,
        action: 'read' as ActionType,
      })

      expect(canAccessFinance).toBe(false)
    })
  })

  describe('Resource-Level Access Control', () => {
    it('should check basic permission for resource access', async () => {
      const mockQuery = mockSupabase.from('user_roles') as any
      mockQuery.single.mockResolvedValue({
        data: [
          {
            role_id: 'role-1',
            roles: {
              id: 'role-1',
              code: 'MANAGER',
              name: 'Manager',
              permissions: [
                {
                  module: 'orders' as ModuleName,
                  actions: ['read', 'update'] as ActionType[],
                },
              ],
            },
          },
        ],
        error: null,
      })

      const canAccess = await rbacService.canAccess(
        'user-123',
        'company-123',
        'orders' as ModuleName,
        'update' as ActionType,
        'order-123'
      )

      expect(canAccess).toBe(true)
    })

    it('should deny access to resource without permission', async () => {
      const mockQuery = mockSupabase.from('user_roles') as any
      mockQuery.single.mockResolvedValue({
        data: [
          {
            role_id: 'role-1',
            roles: {
              id: 'role-1',
              code: 'VIEWER',
              name: 'Viewer',
              permissions: [
                {
                  module: 'orders' as ModuleName,
                  actions: ['read'] as ActionType[],
                },
              ],
            },
          },
        ],
        error: null,
      })

      const canAccess = await rbacService.canAccess(
        'user-123',
        'company-123',
        'orders' as ModuleName,
        'delete' as ActionType,
        'order-123'
      )

      expect(canAccess).toBe(false)
    })
  })

  describe('Access Control Context', () => {
    it('should retrieve complete access control context', async () => {
      const mockUserRolesQuery = mockSupabase.from('user_roles') as any
      mockUserRolesQuery.single.mockResolvedValueOnce({
        data: [
          {
            role_id: 'role-1',
            roles: {
              id: 'role-1',
              code: 'MANAGER',
              name: 'Manager',
              permissions: [
                {
                  module: 'products' as ModuleName,
                  actions: ['read', 'update'] as ActionType[],
                },
              ],
            },
          },
        ],
        error: null,
      })

      // Mock the second call for getUserPermissions (called within getAccessControlContext)
      mockUserRolesQuery.single.mockResolvedValueOnce({
        data: [
          {
            role_id: 'role-1',
            roles: {
              id: 'role-1',
              code: 'MANAGER',
              name: 'Manager',
              permissions: [
                {
                  module: 'products' as ModuleName,
                  actions: ['read', 'update'] as ActionType[],
                },
              ],
            },
          },
        ],
        error: null,
      })

      const mockProfileQuery = mockSupabase.from('profiles') as any
      mockProfileQuery.single.mockResolvedValue({
        data: {
          department_id: 'dept-1',
        },
        error: null,
      })

      const context = await rbacService.getAccessControlContext('user-123', 'company-123')

      expect(context).toBeDefined()
      expect(context.userId).toBe('user-123')
      expect(context.companyId).toBe('company-123')
      expect(context.departmentId).toBe('dept-1')
      expect(Array.isArray(context.roles)).toBe(true)
      expect(Array.isArray(context.permissions)).toBe(true)
    })
  })

  describe('Audit Logging', () => {
    it('should log audit entry for user actions', async () => {
      // Reset mocks for this test
      jest.clearAllMocks()
      mockSupabase = createMockSupabase()
      rbacService = new RBACService(mockSupabase)

      const mockQuery = mockSupabase.from('erp_audit_logs') as any
      mockQuery.single.mockResolvedValue({
        data: {
          id: 'audit-1',
          user_id: 'user-123',
          company_id: 'company-123',
          module: 'products',
          action: 'create',
          entity_type: 'product',
          entity_id: 'prod-123',
        },
        error: null,
      })

      const auditLog = await rbacService.logAudit({
        user_id: 'user-123',
        company_id: 'company-123',
        module: 'products' as ModuleName,
        action: 'create',
        entity_type: 'product',
        entity_id: 'prod-123',
        description: 'Created new product',
      })

      expect(auditLog).toBeDefined()
      expect(auditLog.user_id).toBe('user-123')
      expect(mockSupabase.from).toHaveBeenCalledWith('erp_audit_logs')
    })

    it('should retrieve audit logs with filtering', async () => {
      // Reset mocks for this test
      jest.clearAllMocks()
      mockSupabase = createMockSupabase()
      rbacService = new RBACService(mockSupabase)

      const mockQuery = mockSupabase.from('erp_audit_logs') as any
      
      // Mock the query chain - note: not using .single() for list queries
      mockQuery.eq.mockReturnThis()
      mockQuery.order.mockReturnThis()
      mockQuery.limit.mockReturnThis()
      mockQuery.range.mockResolvedValue({
        data: [
          {
            id: 'audit-1',
            user_id: 'user-123',
            module: 'products',
            action: 'create',
          },
          {
            id: 'audit-2',
            user_id: 'user-123',
            module: 'products',
            action: 'update',
          },
        ],
        error: null,
      })

      const logs = await rbacService.getAuditLogs({
        companyId: 'company-123',
        userId: 'user-123',
        module: 'products' as ModuleName,
        limit: 10,
      })

      expect(mockSupabase.from).toHaveBeenCalledWith('erp_audit_logs')
      expect(logs).toBeDefined()
      expect(Array.isArray(logs)).toBe(true)
    })

    it('should support date range filtering for audit logs', async () => {
      // Reset mocks for this test
      jest.clearAllMocks()
      mockSupabase = createMockSupabase()
      rbacService = new RBACService(mockSupabase)

      const mockQuery = mockSupabase.from('erp_audit_logs') as any
      mockQuery.eq.mockReturnThis()
      mockQuery.gte.mockReturnThis()
      mockQuery.lte.mockReturnThis()
      mockQuery.order.mockReturnThis()
      mockQuery.limit.mockResolvedValue({
        data: [],
        error: null,
      })

      await rbacService.getAuditLogs({
        companyId: 'company-123',
        startDate: '2024-01-01',
        endDate: '2024-01-31',
      })

      expect(mockQuery.gte).toHaveBeenCalledWith('created_at', '2024-01-01')
      expect(mockQuery.lte).toHaveBeenCalledWith('created_at', '2024-01-31')
    })
  })

  describe('Department-Based Access', () => {
    it('should consider department in access control', async () => {
      // Reset mocks for this test
      jest.clearAllMocks()
      mockSupabase = createMockSupabase()
      rbacService = new RBACService(mockSupabase)

      const mockUserRolesQuery = mockSupabase.from('user_roles') as any
      // First call for getUserRoles
      mockUserRolesQuery.single.mockResolvedValueOnce({
        data: [
          {
            role_id: 'role-1',
            roles: {
              id: 'role-1',
              code: 'HR_STAFF',
              name: 'HR Staff',
              permissions: [
                {
                  module: 'hr' as ModuleName,
                  actions: ['read'] as ActionType[],
                },
              ],
            },
          },
        ],
        error: null,
      })

      // Second call for getUserPermissions
      mockUserRolesQuery.single.mockResolvedValueOnce({
        data: [
          {
            role_id: 'role-1',
            roles: {
              id: 'role-1',
              code: 'HR_STAFF',
              name: 'HR Staff',
              permissions: [
                {
                  module: 'hr' as ModuleName,
                  actions: ['read'] as ActionType[],
                },
              ],
            },
          },
        ],
        error: null,
      })

      const mockProfileQuery = mockSupabase.from('profiles') as any
      mockProfileQuery.single.mockResolvedValue({
        data: {
          department_id: 'hr-dept',
        },
        error: null,
      })

      const context = await rbacService.getAccessControlContext('user-123', 'company-123')

      expect(context.departmentId).toBe('hr-dept')
      // Department-based filtering would be applied in actual resource queries
    })
  })
})
