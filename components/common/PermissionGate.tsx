'use client'
import React, { ReactNode } from 'react'
import { Box, CircularProgress, Alert } from '@mui/material'
import { usePermissions } from '@/hooks/usePermissions'
import { ModuleName, ActionType } from '@/types/rbac'

interface PermissionGateProps {
  children: ReactNode
  module: ModuleName
  action: ActionType
  fallback?: ReactNode
  showError?: boolean
  loadingComponent?: ReactNode
}

/**
 * PermissionGate component for conditional rendering based on permissions
 * Only renders children if user has the required permission
 */
export function PermissionGate({
  children,
  module,
  action,
  fallback = null,
  showError = false,
  loadingComponent,
}: PermissionGateProps) {
  const { hasPermission, loading, error } = usePermissions()

  if (loading) {
    return (
      <>
        {loadingComponent || (
          <Box display="flex" justifyContent="center" alignItems="center" p={2}>
            <CircularProgress size={24} />
          </Box>
        )}
      </>
    )
  }

  if (error && showError) {
    return (
      <Alert severity="error" sx={{ m: 2 }}>
        Error loading permissions: {error.message}
      </Alert>
    )
  }

  const permitted = hasPermission(module, action)

  if (!permitted) {
    return <>{fallback}</>
  }

  return <>{children}</>
}

interface MultiPermissionGateProps {
  children: ReactNode
  permissions: Array<{ module: ModuleName; action: ActionType }>
  requireAll?: boolean
  fallback?: ReactNode
  showError?: boolean
  loadingComponent?: ReactNode
}

/**
 * MultiPermissionGate component for checking multiple permissions
 * Can require all permissions or any permission based on requireAll prop
 */
export function MultiPermissionGate({
  children,
  permissions,
  requireAll = true,
  fallback = null,
  showError = false,
  loadingComponent,
}: MultiPermissionGateProps) {
  const { hasPermission, loading, error } = usePermissions()

  if (loading) {
    return (
      <>
        {loadingComponent || (
          <Box display="flex" justifyContent="center" alignItems="center" p={2}>
            <CircularProgress size={24} />
          </Box>
        )}
      </>
    )
  }

  if (error && showError) {
    return (
      <Alert severity="error" sx={{ m: 2 }}>
        Error loading permissions: {error.message}
      </Alert>
    )
  }

  const permitted = requireAll
    ? permissions.every((p) => hasPermission(p.module, p.action))
    : permissions.some((p) => hasPermission(p.module, p.action))

  if (!permitted) {
    return <>{fallback}</>
  }

  return <>{children}</>
}

interface RoleGateProps {
  children: ReactNode
  allowedRoles: string[]
  fallback?: ReactNode
  showError?: boolean
  loadingComponent?: ReactNode
}

/**
 * RoleGate component for conditional rendering based on user roles
 * Only renders children if user has one of the allowed roles
 */
export function RoleGate({
  children,
  allowedRoles,
  fallback = null,
  showError = false,
  loadingComponent,
}: RoleGateProps) {
  const { context, loading, error } = usePermissions()

  if (loading) {
    return (
      <>
        {loadingComponent || (
          <Box display="flex" justifyContent="center" alignItems="center" p={2}>
            <CircularProgress size={24} />
          </Box>
        )}
      </>
    )
  }

  if (error && showError) {
    return (
      <Alert severity="error" sx={{ m: 2 }}>
        Error loading permissions: {error.message}
      </Alert>
    )
  }

  if (!context) {
    return <>{fallback}</>
  }

  const hasRole = context.roles.some((role) =>
    allowedRoles.includes(role.code)
  )

  if (!hasRole) {
    return <>{fallback}</>
  }

  return <>{children}</>
}

interface AccessDeniedProps {
  message?: string
  showDetails?: boolean
}

/**
 * AccessDenied component to display when user doesn't have permission
 */
export function AccessDenied({
  message = 'You do not have permission to access this resource.',
  showDetails = false,
}: AccessDeniedProps) {
  return (
    <Box
      display="flex"
      justifyContent="center"
      alignItems="center"
      minHeight="200px"
      p={3}
    >
      <Alert severity="warning" sx={{ maxWidth: 600 }}>
        <strong>Access Denied</strong>
        <br />
        {message}
        {showDetails && (
          <>
            <br />
            <br />
            Please contact your administrator if you believe you should have
            access to this resource.
          </>
        )}
      </Alert>
    </Box>
  )
}

/**
 * Higher-order component to wrap a component with permission checking
 */
export function withPermission<P extends object>(
  Component: React.ComponentType<P>,
  module: ModuleName,
  action: ActionType,
  fallback?: ReactNode
) {
  return function PermissionWrappedComponent(props: P) {
    return (
      <PermissionGate
        module={module}
        action={action}
        fallback={fallback || <AccessDenied />}
      >
        <Component {...props} />
      </PermissionGate>
    )
  }
}

/**
 * Higher-order component to wrap a component with role checking
 */
export function withRole<P extends object>(
  Component: React.ComponentType<P>,
  allowedRoles: string[],
  fallback?: ReactNode
) {
  return function RoleWrappedComponent(props: P) {
    return (
      <RoleGate
        allowedRoles={allowedRoles}
        fallback={fallback || <AccessDenied />}
      >
        <Component {...props} />
      </RoleGate>
    )
  }
}
