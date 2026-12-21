/**
 * RBAC System Usage Examples
 * This file contains practical examples of how to use the RBAC system
 */

import React from 'react'
import { Button, Box, Typography } from '@mui/material'
import { 
  PermissionGate, 
  MultiPermissionGate, 
  RoleGate,
  AccessDenied,
  withPermission,
  withRole
} from '@/components/common/PermissionGate'
import { 
  usePermissions, 
  useHasPermission,
  useHasAllPermissions,
  useHasAnyPermission
} from '@/hooks/usePermissions'

// Example 1: Simple Permission Gate
export function Example1_SimplePermissionGate() {
  return (
    <Box>
      <Typography variant="h6">Products Management</Typography>
      
      {/* Only show create button if user has permission */}
      <PermissionGate module="products" action="create">
        <Button variant="contained" color="primary">
          Create New Product
        </Button>
      </PermissionGate>

      {/* Show custom fallback if no permission */}
      <PermissionGate 
        module="products" 
        action="delete"
        fallback={
          <Typography color="text.secondary">
            You don&apos;t have permission to delete products
          </Typography>
        }
      >
        <Button variant="contained" color="error">
          Delete Product
        </Button>
      </PermissionGate>
    </Box>
  )
}

// Example 2: Multiple Permissions
export function Example2_MultiplePermissions() {
  return (
    <Box>
      <Typography variant="h6">Advanced Actions</Typography>
      
      {/* Require ALL permissions */}
      <MultiPermissionGate
        permissions={[
          { module: 'products', action: 'update' },
          { module: 'products', action: 'delete' }
        ]}
        requireAll={true}
        fallback={<AccessDenied message="You need both update and delete permissions" />}
      >
        <Button variant="contained">
          Bulk Edit & Delete
        </Button>
      </MultiPermissionGate>

      {/* Require ANY permission */}
      <MultiPermissionGate
        permissions={[
          { module: 'products', action: 'create' },
          { module: 'inventory', action: 'create' }
        ]}
        requireAll={false}
      >
        <Button variant="contained">
          Add Items
        </Button>
      </MultiPermissionGate>
    </Box>
  )
}

// Example 3: Role-Based Gate
export function Example3_RoleBasedGate() {
  return (
    <Box>
      <Typography variant="h6">Admin Panel</Typography>
      
      {/* Only for specific roles */}
      <RoleGate 
        allowedRoles={['SUPER_ADMIN', 'ADMIN']}
        fallback={<AccessDenied message="Admin access required" />}
      >
        <Box>
          <Button variant="contained">System Settings</Button>
          <Button variant="contained">User Management</Button>
          <Button variant="contained">Audit Logs</Button>
        </Box>
      </RoleGate>
    </Box>
  )
}

// Example 4: Using usePermissions Hook
export function Example4_UsePermissionsHook() {
  const { hasPermission, loading, permissions, context } = usePermissions()

  if (loading) {
    return <div>Loading permissions...</div>
  }

  const canCreateProduct = hasPermission('products', 'create')
  const canUpdateProduct = hasPermission('products', 'update')
  const canDeleteProduct = hasPermission('products', 'delete')

  return (
    <Box>
      <Typography variant="h6">Your Permissions</Typography>
      <Typography>Can Create: {canCreateProduct ? 'Yes' : 'No'}</Typography>
      <Typography>Can Update: {canUpdateProduct ? 'Yes' : 'No'}</Typography>
      <Typography>Can Delete: {canDeleteProduct ? 'Yes' : 'No'}</Typography>
      
      <Typography variant="subtitle2" sx={{ mt: 2 }}>
        Your Roles: {context?.roles.map(r => r.name).join(', ')}
      </Typography>
      
      <Typography variant="subtitle2">
        Total Permissions: {permissions.length}
      </Typography>
    </Box>
  )
}

// Example 5: Specialized Permission Hooks
export function Example5_SpecializedHooks() {
  // Check single permission
  const canCreateProduct = useHasPermission('products', 'create')

  // Check if user has ALL permissions
  const canManageProducts = useHasAllPermissions([
    { module: 'products', action: 'create' },
    { module: 'products', action: 'update' },
    { module: 'products', action: 'delete' }
  ])

  // Check if user has ANY permission
  const canAccessInventory = useHasAnyPermission([
    { module: 'inventory', action: 'read' },
    { module: 'products', action: 'read' }
  ])

  return (
    <Box>
      <Typography variant="h6">Permission Checks</Typography>
      
      {canCreateProduct && (
        <Button>Create Product</Button>
      )}
      
      {canManageProducts && (
        <Button>Full Product Management</Button>
      )}
      
      {canAccessInventory && (
        <Button>View Inventory</Button>
      )}
    </Box>
  )
}

// Example 6: Higher-Order Components
const ProductCreateButton = () => (
  <Button variant="contained">Create Product</Button>
)

const AdminPanel = () => (
  <Box>
    <Typography variant="h6">Admin Panel</Typography>
    <Button>Manage Users</Button>
    <Button>System Settings</Button>
  </Box>
)

// Wrap components with permission checks
export const ProtectedProductCreateButton = withPermission(
  ProductCreateButton,
  'products',
  'create',
  <Typography color="text.secondary">No permission to create products</Typography>
)

export const ProtectedAdminPanel = withRole(
  AdminPanel,
  ['SUPER_ADMIN', 'ADMIN'],
  <AccessDenied message="Admin access required" />
)

// Example 7: Conditional Rendering in Complex Components
export function Example7_ComplexConditionalRendering() {
  const { hasPermission } = usePermissions()

  const canCreate = hasPermission('sales_orders', 'create')
  const canApprove = hasPermission('sales_orders', 'approve')
  const canDelete = hasPermission('sales_orders', 'delete')

  return (
    <Box>
      <Typography variant="h6">Sales Order Actions</Typography>
      
      <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
        {canCreate && (
          <Button variant="contained" color="primary">
            Create Order
          </Button>
        )}
        
        {canApprove && (
          <Button variant="contained" color="success">
            Approve Order
          </Button>
        )}
        
        {canDelete && (
          <Button variant="contained" color="error">
            Delete Order
          </Button>
        )}
        
        {!canCreate && !canApprove && !canDelete && (
          <Typography color="text.secondary">
            You don&apos;t have any permissions for sales orders
          </Typography>
        )}
      </Box>
    </Box>
  )
}

// Example 8: Async Permission Checking
export function Example8_AsyncPermissionCheck() {
  const { canAccess } = usePermissions()
  const [hasAccess, setHasAccess] = React.useState<boolean | null>(null)

  React.useEffect(() => {
    const checkAccess = async () => {
      // Check if user can access a specific resource
      const access = await canAccess('products', 'update', 'product-123')
      setHasAccess(access)
    }
    
    checkAccess()
  }, [canAccess])

  if (hasAccess === null) {
    return <div>Checking access...</div>
  }

  return (
    <Box>
      {hasAccess ? (
        <Button variant="contained">Edit Product</Button>
      ) : (
        <Typography color="error">
          You cannot edit this product
        </Typography>
      )}
    </Box>
  )
}

// Example 9: Permission-Based Navigation
export function Example9_PermissionBasedNavigation() {
  const { hasPermission } = usePermissions()

  const navigationItems = [
    {
      label: 'Dashboard',
      path: '/dashboard',
      module: 'dashboard' as const,
      action: 'read' as const,
    },
    {
      label: 'Products',
      path: '/products',
      module: 'products' as const,
      action: 'read' as const,
    },
    {
      label: 'Sales Orders',
      path: '/sales-orders',
      module: 'sales_orders' as const,
      action: 'read' as const,
    },
    {
      label: 'Reports',
      path: '/reports',
      module: 'reports' as const,
      action: 'read' as const,
    },
    {
      label: 'Settings',
      path: '/settings',
      module: 'settings' as const,
      action: 'read' as const,
    },
  ]

  const allowedItems = navigationItems.filter(item =>
    hasPermission(item.module, item.action)
  )

  return (
    <Box>
      <Typography variant="h6">Navigation Menu</Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 2 }}>
        {allowedItems.map(item => (
          <Button key={item.path} variant="outlined">
            {item.label}
          </Button>
        ))}
      </Box>
    </Box>
  )
}

// Example 10: Form Actions Based on Permissions
export function Example10_FormActionsWithPermissions() {
  const { hasPermission } = usePermissions()

  const canCreate = hasPermission('products', 'create')
  const canUpdate = hasPermission('products', 'update')
  const canDelete = hasPermission('products', 'delete')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    // Handle form submission
  }

  return (
    <Box component="form" onSubmit={handleSubmit}>
      <Typography variant="h6">Product Form</Typography>
      
      {/* Form fields here */}
      
      <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
        {canCreate && (
          <Button type="submit" variant="contained" color="primary">
            Create
          </Button>
        )}
        
        {canUpdate && (
          <Button type="submit" variant="contained" color="primary">
            Update
          </Button>
        )}
        
        {canDelete && (
          <Button variant="contained" color="error">
            Delete
          </Button>
        )}
        
        <Button variant="outlined">
          Cancel
        </Button>
      </Box>
    </Box>
  )
}
