// RBAC (Role-Based Access Control) Type Definitions

export type ModuleName =
  | 'dashboard'
  | 'inventory'
  | 'products'
  | 'purchase_orders'
  | 'sales_orders'
  | 'quotations'
  | 'customers'
  | 'suppliers'
  | 'warehouses'
  | 'manufacturing'
  | 'finance'
  | 'accounting'
  | 'hr'
  | 'crm'
  | 'reports'
  | 'settings'
  | 'users'
  | 'audit_logs';

export type ActionType =
  | 'create'
  | 'read'
  | 'update'
  | 'delete'
  | 'approve'
  | 'reject'
  | 'export'
  | 'import'
  | 'print';

export interface Permission {
  module: ModuleName;
  actions: ActionType[];
  conditions?: Record<string, any>;
}

export interface Role {
  id: string;
  code: string;
  name: string;
  description?: string;
  permissions: Permission[];
  is_system_role: boolean;
  company_id?: string;
  created_at: string;
  updated_at: string;
}

export interface UserRole {
  id: string;
  user_id: string;
  role_id: string;
  company_id: string;
  assigned_by?: string;
  assigned_at: string;
}

export interface EnhancedUser {
  id: string;
  email?: string;
  phone_number: string;
  role: 'retailer' | 'seller' | 'wholesaler' | 'manufacturer';
  company_id?: string;
  department_id?: string;
  employee_id?: string;
  permissions: Permission[];
  is_active: boolean;
  last_login?: string;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  company_id: string;
  user_id: string;
  action: string;
  module: ModuleName;
  record_id?: string;
  old_values?: Record<string, any>;
  new_values?: Record<string, any>;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

export interface Department {
  id: string;
  company_id: string;
  name: string;
  description?: string;
  manager_id?: string;
  budget?: number;
  created_at: string;
  updated_at: string;
}

// Permission checking utilities types
export interface PermissionCheck {
  module: ModuleName;
  action: ActionType;
  resourceId?: string;
}

export interface AccessControlContext {
  userId: string;
  companyId: string;
  departmentId?: string;
  roles: Role[];
  permissions: Permission[];
}
