# RBAC System Documentation

## Overview

The Role-Based Access Control (RBAC) system provides comprehensive permission management for the ERP application. It allows fine-grained control over what users can do within the system based on their assigned roles.

## Architecture

### Components

1. **RBACService** (`lib/services/rbac.ts`)
   - Core service for managing roles, permissions, and access control
   - Handles role assignment, permission checking, and audit logging

2. **usePermissions Hook** (`hooks/usePermissions.ts`)
   - React hook for accessing user permissions in components
   - Provides synchronous and asynchronous permission checking

3. **PermissionGate Component** (`components/common/PermissionGate.tsx`)
   - Conditional rendering based on permissions
   - Multiple variants for different use cases

4. **Seed Roles** (`lib/services/seed-roles.ts`)
   - Default system roles and seeding utilities
   - Role statistics and validation

## Default System Roles

The system comes with 7 predefined roles:

1. **SUPER_ADMIN** - Full system access with all permissions
2. **ADMIN** - Administrative access with most permissions
3. **MANAGER** - Management level access with approval permissions
4. **SALES_REP** - Sales focused permissions
5. **WAREHOUSE_STAFF** - Warehouse and inventory management
6. **ACCOUNTANT** - Financial and accounting permissions
7. **VIEWER** - Read-only access to most modules

## Usage Examples

### 1. Using the RBACService

```typescript
import { createClient } from '@/lib/supabase'
import { RBACService } from '@/lib/services/rbac'

const supabase = createClient()
const rbacService = new RBACService(supabase)

// Get user permissions
const permissions = await rbacService.getUserPermissions(userId, companyId)

// Check if user has permission
const canCreate = await rbacService.hasPermission(userId, companyId, {
  module: 'products',
  action: 'create'
})

// Assign a role to user
await rbacService.assignRole(userId, roleId, companyId, assignedBy)

// Create custom role
const customRole = await rbacService.createCustomRole(companyId, {
  code: 'CUSTOM_ROLE',
  name: 'Custom Role',
  description: 'A custom role for specific needs',
  permissions: [
    {
      module: 'products',
      actions: ['read', 'create']
    }
  ]
})
```

### 2. Using the usePermissions Hook

```typescript
import { usePermissions } from '@/hooks/usePermissions'

function MyComponent() {
  const { hasPermission, loading, permissions } = usePermissions()

  if (loading) {
    return <div>Loading permissions...</div>
  }

  const canCreateProduct = hasPermission('products', 'create')

  return (
    <div>
      {canCreateProduct && (
        <button>Create Product</button>
      )}
    </div>
  )
}
```

### 3. Using PermissionGate Component

```typescript
import { PermissionGate, AccessDenied } from '@/components/common/PermissionGate'

function ProductsPage() {
  return (
    <div>
      <h1>Products</h1>
      
      {/* Simple permission gate */}
      <PermissionGate 
        module="products" 
        action="create"
        fallback={<AccessDenied />}
      >
        <button>Create New Product</button>
      </PermissionGate>

      {/* Multiple permissions (require all) */}
      <MultiPermissionGate
        permissions={[
          { module: 'products', action: 'update' },
          { module: 'products', action: 'delete' }
        ]}
        requireAll={true}
      >
        <button>Advanced Actions</button>
      </MultiPermissionGate>

      {/* Role-based gate */}
      <RoleGate allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
        <button>Admin Only Action</button>
      </RoleGate>
    </div>
  )
}
```

### 4. Using Higher-Order Components

```typescript
import { withPermission, withRole } from '@/components/common/PermissionGate'

// Wrap component with permission check
const ProtectedComponent = withPermission(
  MyComponent,
  'products',
  'create'
)

// Wrap component with role check
const AdminComponent = withRole(
  MyAdminComponent,
  ['SUPER_ADMIN', 'ADMIN']
)
```

### 5. Using Specialized Hooks

```typescript
import { 
  useHasPermission, 
  useHasAllPermissions, 
  useHasAnyPermission 
} from '@/hooks/usePermissions'

function MyComponent() {
  // Check single permission
  const canCreate = useHasPermission('products', 'create')

  // Check if user has all permissions
  const hasAllPerms = useHasAllPermissions([
    { module: 'products', action: 'create' },
    { module: 'products', action: 'update' }
  ])

  // Check if user has any permission
  const hasAnyPerm = useHasAnyPermission([
    { module: 'products', action: 'create' },
    { module: 'inventory', action: 'create' }
  ])

  return <div>...</div>
}
```

## Seeding Default Roles

To seed the default system roles into your database:

1. Ensure your database schema includes the `roles` and `user_roles` tables
2. Run the seed script:

```bash
npx tsx scripts/seed-default-roles.ts
```

Or programmatically:

```typescript
import { createClient } from '@supabase/supabase-js'
import { seedDefaultRoles } from '@/lib/services/seed-roles'

const supabase = createClient(url, key)
await seedDefaultRoles(supabase)
```

## Permission Structure

Permissions are structured as follows:

```typescript
interface Permission {
  module: ModuleName  // e.g., 'products', 'inventory', 'sales_orders'
  actions: ActionType[]  // e.g., ['create', 'read', 'update', 'delete']
  conditions?: Record<string, any>  // Optional conditions for advanced rules
}
```

### Available Modules

- `dashboard`
- `inventory`
- `products`
- `purchase_orders`
- `sales_orders`
- `quotations`
- `customers`
- `suppliers`
- `warehouses`
- `manufacturing`
- `finance`
- `accounting`
- `hr`
- `crm`
- `reports`
- `settings`
- `users`
- `audit_logs`

### Available Actions

- `create` - Create new records
- `read` - View records
- `update` - Modify existing records
- `delete` - Remove records
- `approve` - Approve workflows
- `reject` - Reject workflows
- `export` - Export data
- `import` - Import data
- `print` - Print documents

## Audit Logging

The RBAC system includes audit logging capabilities:

```typescript
// Log an audit entry
await rbacService.logAudit({
  company_id: companyId,
  user_id: userId,
  action: 'create',
  module: 'products',
  record_id: productId,
  new_values: { name: 'New Product' },
  ip_address: req.ip,
  user_agent: req.headers['user-agent']
})

// Get audit logs
const logs = await rbacService.getAuditLogs({
  companyId,
  userId: 'optional-user-id',
  module: 'products',
  startDate: '2024-01-01',
  endDate: '2024-12-31',
  limit: 50
})
```

## Creating Custom Roles

Companies can create custom roles tailored to their needs:

```typescript
const customRole = await rbacService.createCustomRole(companyId, {
  code: 'WAREHOUSE_MANAGER',
  name: 'Warehouse Manager',
  description: 'Manages warehouse operations with approval rights',
  permissions: [
    {
      module: 'inventory',
      actions: ['create', 'read', 'update', 'delete', 'approve']
    },
    {
      module: 'warehouses',
      actions: ['read', 'update']
    },
    {
      module: 'products',
      actions: ['read']
    }
  ]
})
```

## Best Practices

1. **Use PermissionGate for UI Elements**
   - Wrap buttons, links, and sections with PermissionGate
   - Provide meaningful fallback content

2. **Check Permissions on Server Side**
   - Always verify permissions on API routes
   - Don't rely solely on client-side checks

3. **Use Specific Permissions**
   - Be granular with permissions
   - Avoid giving more access than necessary

4. **Audit Important Actions**
   - Log all critical operations
   - Include relevant context in audit logs

5. **Regular Permission Reviews**
   - Periodically review user roles
   - Remove unnecessary permissions

6. **Custom Roles for Specific Needs**
   - Create custom roles for unique requirements
   - Don't modify system roles

## Database Schema Requirements

The RBAC system requires the following tables:

```sql
-- Roles table
CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  permissions JSONB NOT NULL DEFAULT '[]',
  is_system_role BOOLEAN DEFAULT false,
  company_id UUID REFERENCES companies(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(code, company_id)
);

-- User roles junction table
CREATE TABLE user_roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id),
  role_id UUID NOT NULL REFERENCES roles(id),
  company_id UUID NOT NULL,
  assigned_by UUID REFERENCES profiles(id),
  assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, role_id, company_id)
);

-- Audit logs table
CREATE TABLE erp_audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES profiles(id),
  action VARCHAR(50) NOT NULL,
  module VARCHAR(50) NOT NULL,
  record_id UUID,
  old_values JSONB,
  new_values JSONB,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## Troubleshooting

### Permissions Not Loading

1. Check if user is authenticated
2. Verify company_id is set correctly
3. Check if roles are assigned to the user
4. Ensure roles table is seeded with default roles

### Permission Checks Failing

1. Verify the module and action names are correct
2. Check if the role has the required permissions
3. Look at the permissions array in the database
4. Check browser console for errors

### Audit Logs Not Recording

1. Verify the erp_audit_logs table exists
2. Check if the user has permission to write to the table
3. Ensure all required fields are provided
4. Check for database errors in logs

## Future Enhancements

- [ ] Conditional permissions based on resource ownership
- [ ] Time-based permissions (temporary access)
- [ ] Permission inheritance and hierarchies
- [ ] Permission templates for quick role creation
- [ ] Advanced audit log filtering and search
- [ ] Permission analytics and reporting
