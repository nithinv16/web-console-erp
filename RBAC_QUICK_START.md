# RBAC System Quick Start Guide

## 🚀 Getting Started in 5 Minutes

### Step 1: Seed Default Roles (One-time setup)

```bash
npx tsx scripts/seed-default-roles.ts
```

This will create 7 default system roles in your database.

### Step 2: Assign a Role to a User

```typescript
import { createClient } from '@/lib/supabase'
import { RBACService } from '@/lib/services/rbac'

const supabase = createClient()
const rbacService = new RBACService(supabase)

// Assign ADMIN role to a user
await rbacService.assignRole(
  'user-id-here',
  'role-id-here',
  'company-id-here'
)
```

Or use the helper function:

```typescript
import { assignDefaultRole } from '@/lib/services/seed-roles'

await assignDefaultRole(
  supabase,
  'user-id-here',
  'company-id-here',
  'ADMIN' // role code
)
```

### Step 3: Protect UI Components

```typescript
import { PermissionGate } from '@/components/common/PermissionGate'

function ProductsPage() {
  return (
    <div>
      <h1>Products</h1>
      
      {/* Only show button if user can create products */}
      <PermissionGate module="products" action="create">
        <button>Create New Product</button>
      </PermissionGate>
    </div>
  )
}
```

### Step 4: Check Permissions in Code

```typescript
import { usePermissions } from '@/hooks/usePermissions'

function MyComponent() {
  const { hasPermission } = usePermissions()
  
  const canEdit = hasPermission('products', 'update')
  
  return (
    <div>
      {canEdit && <button>Edit</button>}
    </div>
  )
}
```

## 📚 Common Use Cases

### Use Case 1: Show/Hide Buttons Based on Permissions

```typescript
<PermissionGate module="products" action="delete">
  <Button color="error">Delete</Button>
</PermissionGate>
```

### Use Case 2: Protect Entire Pages

```typescript
import { RoleGate } from '@/components/common/PermissionGate'

function AdminPage() {
  return (
    <RoleGate allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
      <div>Admin content here</div>
    </RoleGate>
  )
}
```

### Use Case 3: Check Multiple Permissions

```typescript
import { MultiPermissionGate } from '@/components/common/PermissionGate'

<MultiPermissionGate
  permissions={[
    { module: 'products', action: 'update' },
    { module: 'products', action: 'delete' }
  ]}
  requireAll={true}
>
  <Button>Advanced Actions</Button>
</MultiPermissionGate>
```

### Use Case 4: Conditional Logic in Code

```typescript
const { hasPermission } = usePermissions()

const handleSubmit = () => {
  if (hasPermission('products', 'create')) {
    // Create product
  } else {
    toast.error('You do not have permission to create products')
  }
}
```

### Use Case 5: Server-Side Permission Check

```typescript
// In API route
import { createClient } from '@/lib/supabase-server'
import { RBACService } from '@/lib/services/rbac'

export async function POST(request: Request) {
  const supabase = createClient()
  const rbacService = new RBACService(supabase)
  
  const { data: { user } } = await supabase.auth.getUser()
  
  const hasPermission = await rbacService.hasPermission(
    user.id,
    companyId,
    { module: 'products', action: 'create' }
  )
  
  if (!hasPermission) {
    return new Response('Forbidden', { status: 403 })
  }
  
  // Process request
}
```

## 🎯 Available Roles

| Role Code | Description | Use Case |
|-----------|-------------|----------|
| `SUPER_ADMIN` | Full system access | System administrators |
| `ADMIN` | Administrative access | Company administrators |
| `MANAGER` | Management with approvals | Department managers |
| `SALES_REP` | Sales-focused | Sales team members |
| `WAREHOUSE_STAFF` | Inventory management | Warehouse operators |
| `ACCOUNTANT` | Financial permissions | Finance team |
| `VIEWER` | Read-only access | Auditors, viewers |

## 🔑 Available Modules

- `dashboard` - Dashboard access
- `inventory` - Inventory management
- `products` - Product management
- `purchase_orders` - Purchase orders
- `sales_orders` - Sales orders
- `quotations` - Quotations
- `customers` - Customer management
- `suppliers` - Supplier management
- `warehouses` - Warehouse management
- `manufacturing` - Manufacturing
- `finance` - Finance
- `accounting` - Accounting
- `hr` - Human resources
- `crm` - CRM
- `reports` - Reports
- `settings` - Settings
- `users` - User management
- `audit_logs` - Audit logs

## ⚡ Available Actions

- `create` - Create new records
- `read` - View records
- `update` - Modify records
- `delete` - Remove records
- `approve` - Approve workflows
- `reject` - Reject workflows
- `export` - Export data
- `import` - Import data
- `print` - Print documents

## 🛠️ Useful Hooks

```typescript
// Check single permission
const canCreate = useHasPermission('products', 'create')

// Check if user has ALL permissions
const canManage = useHasAllPermissions([
  { module: 'products', action: 'create' },
  { module: 'products', action: 'update' },
  { module: 'products', action: 'delete' }
])

// Check if user has ANY permission
const canAccess = useHasAnyPermission([
  { module: 'products', action: 'read' },
  { module: 'inventory', action: 'read' }
])
```

## 📝 Creating Custom Roles

```typescript
const customRole = await rbacService.createCustomRole(companyId, {
  code: 'CUSTOM_ROLE',
  name: 'Custom Role Name',
  description: 'Description of the role',
  permissions: [
    {
      module: 'products',
      actions: ['read', 'create', 'update']
    },
    {
      module: 'inventory',
      actions: ['read']
    }
  ]
})
```

## 🔍 Audit Logging

```typescript
// Log an action
await rbacService.logAudit({
  company_id: companyId,
  user_id: userId,
  action: 'create',
  module: 'products',
  record_id: productId,
  new_values: { name: 'New Product', price: 100 }
})

// Get audit logs
const logs = await rbacService.getAuditLogs({
  companyId,
  module: 'products',
  limit: 50
})
```

## 🐛 Troubleshooting

### Permissions not loading?

1. Check if user is authenticated
2. Verify company_id is set
3. Check if roles are assigned to the user
4. Look at browser console for errors

### Permission check always returns false?

1. Verify the module and action names are correct
2. Check if the role has the required permissions
3. Ensure roles are seeded in the database
4. Check the permissions array in the database

### Can't create custom roles?

1. Ensure you're not trying to modify system roles
2. Check if role code is unique for the company
3. Verify permissions structure is valid

## 📖 More Information

- Full documentation: `lib/services/RBAC_README.md`
- Usage examples: `lib/services/rbac-examples.tsx`
- Implementation details: `RBAC_IMPLEMENTATION_SUMMARY.md`

## 🎉 You're Ready!

You now have a fully functional RBAC system. Start protecting your UI components and API routes with permission checks!
