/**
 * RBAC enforcement tests: role management, assignment, permission aggregation and checks,
 * access-control context and audit logging (lib/services/rbac.ts) against the chainable
 * Supabase mock (lib/__tests__/helpers/supabase-mock). No database is needed.
 * Requirements: 1.1, 1.2, 1.3, 1.4
 */

import { RBACService } from '@/lib/services/rbac'
import { ModuleName, ActionType, Permission } from '@/types/rbac'
import { ErrorCode } from '@/lib/utils/errors'
import { createSupabaseMock, filterValue, queue, type SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'

const perm = (module: string, actions: string[]): Permission => ({
  module: module as ModuleName,
  actions: actions as ActionType[],
})

const roleRow = (id: string, code: string, permissions: Permission[]) => ({
  role_id: id,
  roles: { id, code, name: code, permissions },
})

describe('RBAC Enforcement', () => {
  let db: SupabaseMock
  let rbacService: RBACService

  const givenUserRoles = (...rows: any[]) => db.setTable('user_roles:select', { data: rows })

  beforeEach(() => {
    db = createSupabaseMock()
    rbacService = new RBACService(db as any)
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => jest.restoreAllMocks())

  describe('Role Management', () => {
    it('should retrieve all roles for a company including system roles', async () => {
      db.setTable('roles', {
        data: [
          { id: 'role-1', code: 'ADMIN', name: 'Administrator', is_system_role: true },
          { id: 'role-2', code: 'CUSTOM_ROLE', name: 'Custom Role', is_system_role: false, company_id: 'company-123' },
        ],
      })

      const roles = await rbacService.getRolesByCompany('company-123')

      expect(roles).toHaveLength(2)
      const q = db.queriesFor('roles')[0]
      expect(q.filters).toEqual([{ method: 'or', args: ['company_id.eq.company-123,is_system_role.eq.true'] }])
      expect(q.modifiers).toEqual([{ method: 'order', args: ['name'] }])
    })

    it('should create custom role for company', async () => {
      db.setTable('roles:select', { data: [] }) // no existing role with that code
      db.setTable('roles:insert', ({ payload }) => ({ data: [{ id: 'role-new', ...payload }] }))

      const role = await rbacService.createCustomRole('company-123', {
        code: 'WAREHOUSE_MANAGER',
        name: 'Warehouse Manager',
        permissions: [perm('inventory', ['create', 'read', 'update'])],
      })

      expect(role).toMatchObject({ code: 'WAREHOUSE_MANAGER', is_system_role: false, company_id: 'company-123' })
      expect(db.queriesFor('roles', 'insert')[0].payload.permissions).toEqual([perm('inventory', ['create', 'read', 'update'])])
    })

    it('should prevent modification of system roles', async () => {
      db.setTable('roles:select', { data: [{ id: 'role-1', code: 'SUPER_ADMIN', is_system_role: true }] })

      await expect(rbacService.updateRolePermissions('role-1', [])).rejects.toMatchObject({
        code: ErrorCode.AUTHORIZATION_ERROR,
        message: 'Cannot modify system role permissions',
      })
      expect(db.queriesFor('roles', 'update')).toHaveLength(0)
    })

    it('should update permissions of a custom role', async () => {
      db.setTable('roles:select', { data: [{ id: 'role-2', is_system_role: false }] })
      db.setTable('roles:update', ({ payload }) => ({ data: [{ id: 'role-2', ...payload }] }))

      const updated = await rbacService.updateRolePermissions('role-2', [perm('orders', ['read'])])

      expect(updated.permissions).toEqual([perm('orders', ['read'])])
    })

    it('should report a missing role', async () => {
      db.setTable('roles:select', { data: [] })

      await expect(rbacService.updateRolePermissions('nope', [])).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND })
    })

    it('should prevent duplicate role codes per company', async () => {
      db.setTable('roles:select', { data: [{ id: 'existing-role', code: 'DUPLICATE_CODE' }] })

      await expect(
        rbacService.createCustomRole('company-123', { code: 'DUPLICATE_CODE', name: 'Duplicate Role', permissions: [] })
      ).rejects.toMatchObject({ code: ErrorCode.CONFLICT, message: 'Role code already exists for this company' })
      expect(db.queriesFor('roles', 'insert')).toHaveLength(0)
    })
  })

  describe('User Role Assignment', () => {
    it('should assign role to user', async () => {
      db.setTable('user_roles:select', { data: [] })
      db.setTable('user_roles:insert', ({ payload }) => ({ data: [{ id: 'ur-1', ...payload }] }))

      const userRole = await rbacService.assignRole('user-123', 'role-1', 'company-123', 'admin-123')

      expect(userRole).toMatchObject({ user_id: 'user-123', role_id: 'role-1', company_id: 'company-123', assigned_by: 'admin-123' })
    })

    it('should prevent duplicate role assignments', async () => {
      db.setTable('user_roles:select', { data: [{ id: 'existing-ur', user_id: 'user-123', role_id: 'role-1' }] })

      await expect(rbacService.assignRole('user-123', 'role-1', 'company-123')).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
        message: 'User already has this role assigned',
      })
    })

    it('should remove role from user within the company', async () => {
      await rbacService.removeRole('user-123', 'role-1', 'company-123')

      const q = db.queriesFor('user_roles', 'delete')[0]
      expect(q.filters).toEqual([
        { method: 'eq', args: ['user_id', 'user-123'] },
        { method: 'eq', args: ['role_id', 'role-1'] },
        { method: 'eq', args: ['company_id', 'company-123'] },
      ])
    })

    it('should retrieve all roles for a user', async () => {
      givenUserRoles(roleRow('role-1', 'MANAGER', [perm('products', ['read', 'update'])]), { role_id: 'gone', roles: null })

      const roles = await rbacService.getUserRoles('user-123', 'company-123')

      expect(roles.map(r => r.code)).toEqual(['MANAGER'])
      expect(filterValue(db.queriesFor('user_roles')[0], 'eq', 'company_id')).toBe('company-123')
    })
  })

  describe('Permission Aggregation', () => {
    it('should aggregate permissions from multiple roles', async () => {
      givenUserRoles(
        roleRow('role-1', 'ROLE1', [perm('products', ['read', 'create'])]),
        roleRow('role-2', 'ROLE2', [perm('products', ['read', 'update']), perm('orders', ['read'])])
      )

      const permissions = await rbacService.getUserPermissions('user-123', 'company-123')

      expect(permissions).toEqual([perm('products', ['read', 'create', 'update']), perm('orders', ['read'])])
    })

    it('should handle user with no roles', async () => {
      givenUserRoles()

      await expect(rbacService.getUserPermissions('user-123', 'company-123')).resolves.toEqual([])
    })
  })

  describe('Permission Checking', () => {
    it('should allow access when user has required permission', async () => {
      givenUserRoles(roleRow('role-1', 'MANAGER', [perm('products', ['read', 'create', 'update'])]))

      await expect(
        rbacService.hasPermission('user-123', 'company-123', { module: 'products' as ModuleName, action: 'update' as ActionType })
      ).resolves.toBe(true)
    })

    it('should deny access when user lacks required permission', async () => {
      givenUserRoles(roleRow('role-1', 'VIEWER', [perm('products', ['read'])]))

      await expect(
        rbacService.hasPermission('user-123', 'company-123', { module: 'products' as ModuleName, action: 'delete' as ActionType })
      ).resolves.toBe(false)
    })

    it('should fail closed when roles cannot be loaded', async () => {
      db.setTable('user_roles:select', { error: { message: 'permission denied' } })

      await expect(
        rbacService.hasPermission('user-123', 'company-123', { module: 'products' as ModuleName, action: 'read' as ActionType })
      ).resolves.toBe(false)
    })

    it('should check permission using utility function', () => {
      const permissions = [perm('inventory', ['read', 'update']), perm('orders', ['read', 'create'])]

      expect(rbacService.checkPermission(permissions, { module: 'inventory' as ModuleName, action: 'read' as ActionType })).toBe(true)
      expect(rbacService.checkPermission(permissions, { module: 'inventory' as ModuleName, action: 'delete' as ActionType })).toBe(false)
    })

    it('should handle module not in permissions list', () => {
      expect(
        rbacService.checkPermission([perm('products', ['read'])], { module: 'finance' as ModuleName, action: 'read' as ActionType })
      ).toBe(false)
    })
  })

  describe('Resource-Level Access Control', () => {
    it('should check basic permission for resource access', async () => {
      givenUserRoles(roleRow('role-1', 'MANAGER', [perm('orders', ['read', 'update'])]))

      await expect(
        rbacService.canAccess('user-123', 'company-123', 'orders' as ModuleName, 'update' as ActionType, 'order-123')
      ).resolves.toBe(true)
    })

    it('should deny access to resource without permission', async () => {
      givenUserRoles(roleRow('role-1', 'VIEWER', [perm('orders', ['read'])]))

      await expect(
        rbacService.canAccess('user-123', 'company-123', 'orders' as ModuleName, 'delete' as ActionType, 'order-123')
      ).resolves.toBe(false)
    })
  })

  describe('Access Control Context', () => {
    it('should retrieve the complete access control context including department', async () => {
      givenUserRoles(roleRow('role-1', 'HR_STAFF', [perm('hr', ['read'])]))
      db.setTable('profiles', { data: [{ department_id: 'hr-dept' }] })

      const context = await rbacService.getAccessControlContext('user-123', 'company-123')

      expect(context).toEqual({
        userId: 'user-123',
        companyId: 'company-123',
        departmentId: 'hr-dept',
        roles: [expect.objectContaining({ code: 'HR_STAFF' })],
        permissions: [perm('hr', ['read'])],
      })
      expect(filterValue(db.queriesFor('profiles')[0], 'eq', 'id')).toBe('user-123')
    })

    it('should leave the department undefined when the profile has none', async () => {
      givenUserRoles()
      db.setTable('profiles', { data: [] })

      const context = await rbacService.getAccessControlContext('user-123', 'company-123')

      expect(context.departmentId).toBeUndefined()
    })
  })

  describe('Audit Logging', () => {
    it('should log audit entry for user actions', async () => {
      db.setTable('erp_audit_logs:insert', ({ payload }) => ({ data: [{ id: 'audit-1', ...payload }] }))

      const auditLog = await rbacService.logAudit({
        user_id: 'user-123',
        company_id: 'company-123',
        module: 'products' as ModuleName,
        action: 'create',
        entity_type: 'product',
        entity_id: 'prod-123',
        description: 'Created new product',
      } as any)

      expect(auditLog).toMatchObject({ id: 'audit-1', user_id: 'user-123', module: 'products' })
    })

    it('should surface audit insert failures', async () => {
      db.setTable('erp_audit_logs:insert', { error: { code: '42501', message: 'rls' } })

      await expect(rbacService.logAudit({ user_id: 'someone-else' } as any)).rejects.toMatchObject({
        code: ErrorCode.DATABASE_ERROR,
      })
    })

    it('should retrieve audit logs with filtering and paging', async () => {
      db.setTable('erp_audit_logs', {
        data: [
          { id: 'audit-1', user_id: 'user-123', module: 'products', action: 'create' },
          { id: 'audit-2', user_id: 'user-123', module: 'products', action: 'update' },
        ],
      })

      const logs = await rbacService.getAuditLogs({
        companyId: 'company-123',
        userId: 'user-123',
        module: 'products' as ModuleName,
        limit: 10,
        offset: 20,
      })

      expect(logs).toHaveLength(2)
      const q = db.queriesFor('erp_audit_logs')[0]
      expect(q.filters).toEqual([
        { method: 'eq', args: ['company_id', 'company-123'] },
        { method: 'eq', args: ['user_id', 'user-123'] },
        { method: 'eq', args: ['module', 'products'] },
      ])
      expect(q.modifiers).toEqual([
        { method: 'order', args: ['created_at', { ascending: false }] },
        { method: 'limit', args: [10] },
        { method: 'range', args: [20, 29] },
      ])
    })

    it('should support date range filtering for audit logs', async () => {
      db.setTable('erp_audit_logs', queue({ data: [] }))

      await rbacService.getAuditLogs({ companyId: 'company-123', startDate: '2024-01-01', endDate: '2024-01-31' })

      const q = db.queriesFor('erp_audit_logs')[0]
      expect(filterValue(q, 'gte', 'created_at')).toBe('2024-01-01')
      expect(filterValue(q, 'lte', 'created_at')).toBe('2024-01-31')
    })
  })
})
