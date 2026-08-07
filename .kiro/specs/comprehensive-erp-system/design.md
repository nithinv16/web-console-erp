# Design Document - Comprehensive ERP System

## Overview

This design document outlines the architecture and implementation approach for transforming the existing DukaaOn ERP system into a fully functional, comprehensive enterprise resource planning solution. The system will leverage the existing Next.js 14 frontend with Material-UI, Supabase backend with PostgreSQL, and TypeScript throughout.

### Current State Analysis

**Existing Infrastructure:**
- Next.js 14 with App Router
- Material-UI (MUI) v5 for UI components
- Supabase for authentication, database, and storage
- TypeScript for type safety
- React Hook Form for form management
- Existing database schema with basic ERP tables

**Existing Functionality:**
- Basic authentication with OTP
- Seller/wholesaler/manufacturer profiles
- Basic product management
- Simple order management
- Delivery tracking
- Basic inventory tracking

**Gaps to Address:**
- No role-based access control (RBAC)
- Limited inventory management (no batch/serial/expiry tracking)
- No purchase order workflow
- No financial accounting integration
- No manufacturing/production planning
- No HR management
- Limited reporting and analytics
- No workflow automation
- No document management
- No API layer for integrations

### Design Goals

1. **Modularity**: Build independent, loosely coupled modules that can be enabled/disabled per company
2. **Scalability**: Support thousands of concurrent users and millions of transactions
3. **Performance**: Sub-2-second response times for all operations
4. **Security**: Enterprise-grade security with RBAC, audit trails, and data encryption
5. **Usability**: Intuitive UI with mobile responsiveness
6. **Extensibility**: Easy to add new modules and customize workflows
7. **Reliability**: 99.9% uptime with automated backups and disaster recovery

## Architecture

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         Client Layer                             │
├─────────────────────────────────────────────────────────────────┤
│  Next.js 14 App Router │ Material-UI Components │ React Hooks   │
│  TypeScript │ React Hook Form │ State Management (Context API)  │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      API/Service Layer                           │
├─────────────────────────────────────────────────────────────────┤
│  API Services │ Business Logic │ Validation │ Error Handling    │
│  RBAC Middleware │ Audit Logging │ Caching Layer                │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Data Access Layer                           │
├─────────────────────────────────────────────────────────────────┤
│  Supabase Client │ Query Builders │ Transaction Management      │
│  Real-time Subscriptions │ File Storage Access                  │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Database Layer                              │
├─────────────────────────────────────────────────────────────────┤
│  PostgreSQL (Supabase) │ Row Level Security │ Triggers          │
│  Indexes │ Views │ Functions │ Materialized Views               │
└─────────────────────────────────────────────────────────────────┘
```

### Technology Stack

**Frontend:**
- Next.js 14 (App Router)
- React 18
- TypeScript 5.2
- Material-UI v5
- React Hook Form
- Date-fns for date handling
- Recharts for data visualization
- React Hot Toast for notifications

**Backend:**
- Supabase (PostgreSQL 15)
- Supabase Auth
- Supabase Storage
- Supabase Realtime
- Row Level Security (RLS)

**Development Tools:**
- ESLint for code quality
- TypeScript for type checking
- Git for version control



## Components and Interfaces

### 1. Authentication & Authorization Module

**Components:**
- `AuthProvider`: Context provider for authentication state
- `LoginPage`: OTP-based login interface
- `PermissionGate`: Component to conditionally render based on permissions
- `RoleGuard`: Route protection based on user roles

**Key Interfaces:**

```typescript
interface EnhancedUser {
  id: string
  email: string
  phone_number: string
  role: UserRole
  company_id: string
  department_id?: string
  employee_id?: string
  permissions: Permission[]
  is_active: boolean
}

interface Permission {
  module: ModuleName
  actions: ActionType[]
  conditions?: Record<string, any>
}

interface Role {
  id: string
  code: string
  name: string
  permissions: Permission[]
  is_system_role: boolean
}
```

**Services:**
- `AuthService`: Handle authentication operations
- `RBACService`: Manage roles, permissions, and access control
- `AuditService`: Log all user actions

**Database Tables:**
- `profiles` (enhanced with RBAC fields)
- `roles`
- `user_roles`
- `departments`
- `erp_audit_logs`

### 2. Multi-Company & Multi-Warehouse Module

**Components:**
- `CompanySelector`: Switch between companies
- `CompanySettings`: Configure company details
- `WarehouseManagement`: CRUD operations for warehouses
- `WarehouseSelector`: Select active warehouse

**Key Interfaces:**

```typescript
interface Company {
  id: string
  name: string
  registration_number?: string
  gst_number?: string
  pan_number?: string
  address: Address
  settings: CompanySettings
  subscription_plan: string
  subscription_status: string
}

interface Warehouse {
  id: string
  company_id: string
  code: string
  name: string
  address: Address
  manager_id?: string
  capacity?: number
  current_utilization: number
  status: 'active' | 'inactive'
}

interface Address {
  street: string
  city: string
  state: string
  postal_code: string
  country: string
}
```

**Services:**
- `CompanyService`: Manage company operations
- `WarehouseService`: Manage warehouse operations

**Database Tables:**
- `companies`
- `warehouses`
- `erp_system_settings`

### 3. Advanced Inventory Management Module

**Components:**
- `InventoryDashboard`: Overview of inventory across warehouses
- `ProductManagement`: CRUD for products with advanced tracking
- `StockAdjustment`: Adjust inventory with reason codes
- `StockTransfer`: Transfer between warehouses
- `CycleCount`: Physical inventory counting
- `BatchLotTracking`: Manage batch and lot numbers
- `ExpiryManagement`: Track and alert on expiring products
- `BarcodeScanner`: Scan barcodes for inventory operations

**Key Interfaces:**

```typescript
interface Product {
  id: string
  company_id: string
  sku: string
  name: string
  category_id?: string
  brand?: string
  description?: string
  unit_of_measure: string
  cost_price: number
  selling_price: number
  mrp?: number
  tax_rate: number
  hsn_code?: string
  barcode?: string
  min_stock_level: number
  max_stock_level?: number
  reorder_point?: number
  lead_time_days?: number
  tracking_method: 'none' | 'batch' | 'serial' | 'expiry'
  status: 'active' | 'inactive' | 'discontinued'
}

interface InventoryTransaction {
  id: string
  company_id: string
  product_id: string
  warehouse_id: string
  transaction_type: 'in' | 'out' | 'transfer' | 'adjustment'
  quantity: number
  unit_cost?: number
  reference_type?: string
  reference_id?: string
  batch_number?: string
  serial_number?: string
  expiry_date?: string
  notes?: string
  created_by: string
}

interface CurrentInventory {
  id: string
  company_id: string
  product_id: string
  warehouse_id: string
  quantity: number
  reserved_quantity: number
  available_quantity: number
  average_cost: number
}
```

**Services:**
- `InventoryService`: Core inventory operations
- `StockMovementService`: Handle stock movements
- `BarcodeService`: Barcode generation and scanning

**Database Tables:**
- `erp_products`
- `product_categories`
- `inventory_transactions`
- `current_inventory`
- `batch_tracking`
- `serial_tracking`



### 4. Purchase Order Management Module

**Components:**
- `PurchaseOrderList`: View all purchase orders
- `PurchaseOrderForm`: Create/edit purchase orders
- `PurchaseOrderApproval`: Approval workflow interface
- `GoodsReceiptNote`: Record received goods
- `SupplierPerformance`: Track supplier metrics

**Key Interfaces:**

```typescript
interface PurchaseOrder {
  id: string
  company_id: string
  po_number: string
  supplier_id: string
  warehouse_id: string
  order_date: string
  expected_delivery_date?: string
  status: 'draft' | 'pending_approval' | 'approved' | 'sent' | 'partial' | 'received' | 'cancelled'
  subtotal: number
  tax_amount: number
  total_amount: number
  payment_terms?: string
  notes?: string
  items: PurchaseOrderItem[]
  created_by: string
  approved_by?: string
}

interface PurchaseOrderItem {
  id: string
  purchase_order_id: string
  product_id: string
  quantity: number
  unit_price: number
  tax_rate: number
  tax_amount: number
  total_amount: number
  received_quantity: number
}

interface Supplier {
  id: string
  company_id: string
  supplier_code: string
  name: string
  contact_person?: string
  email?: string
  phone?: string
  address: Address
  gst_number?: string
  payment_terms?: string
  credit_limit?: number
  rating?: number
  status: 'active' | 'inactive' | 'blacklisted'
  performance_metrics: SupplierMetrics
}

interface SupplierMetrics {
  on_time_delivery_rate: number
  quality_rating: number
  average_lead_time: number
  total_orders: number
  total_value: number
}
```

**Services:**
- `PurchaseOrderService`: Manage purchase orders
- `SupplierService`: Manage suppliers
- `ApprovalWorkflowService`: Handle approval routing

**Database Tables:**
- `purchase_orders`
- `purchase_order_items`
- `suppliers`
- `goods_receipt_notes`
- `supplier_performance`

### 5. Sales Order & Quotation Module

**Components:**
- `QuotationList`: View all quotations
- `QuotationForm`: Create/edit quotations
- `SalesOrderList`: View all sales orders
- `SalesOrderForm`: Create/edit sales orders
- `OrderFulfillment`: Pick, pack, ship interface
- `InvoiceGeneration`: Generate invoices from orders
- `PricingRules`: Configure pricing and discounts

**Key Interfaces:**

```typescript
interface Quotation {
  id: string
  company_id: string
  quotation_number: string
  customer_id: string
  quotation_date: string
  valid_until: string
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired'
  subtotal: number
  discount_amount: number
  tax_amount: number
  total_amount: number
  items: QuotationItem[]
  terms_and_conditions?: string
  notes?: string
}

interface SalesOrder {
  id: string
  company_id: string
  so_number: string
  customer_id: string
  warehouse_id: string
  order_date: string
  delivery_date?: string
  status: 'draft' | 'confirmed' | 'picking' | 'packed' | 'shipped' | 'delivered' | 'cancelled'
  subtotal: number
  discount_amount: number
  tax_amount: number
  total_amount: number
  payment_status: 'pending' | 'partial' | 'paid'
  shipping_address: Address
  items: SalesOrderItem[]
  created_by: string
}

interface Customer {
  id: string
  company_id: string
  customer_code: string
  name: string
  contact_person?: string
  email?: string
  phone?: string
  address: Address
  gst_number?: string
  customer_type: 'individual' | 'business'
  credit_limit?: number
  payment_terms?: string
  status: 'active' | 'inactive' | 'blocked'
  sales_rep_id?: string
}
```

**Services:**
- `QuotationService`: Manage quotations
- `SalesOrderService`: Manage sales orders
- `CustomerService`: Manage customers
- `PricingService`: Calculate prices and discounts

**Database Tables:**
- `quotations`
- `quotation_items`
- `sales_orders`
- `sales_order_items`
- `customers`
- `pricing_rules`

### 6. Financial Management & Accounting Module

**Components:**
- `ChartOfAccounts`: Manage account hierarchy
- `JournalEntry`: Create manual journal entries
- `AccountsPayable`: Manage supplier invoices and payments
- `AccountsReceivable`: Manage customer invoices and payments
- `BankReconciliation`: Reconcile bank statements
- `FinancialReports`: P&L, Balance Sheet, Cash Flow
- `TaxManagement`: GST calculations and reports

**Key Interfaces:**

```typescript
interface Account {
  id: string
  company_id: string
  account_code: string
  account_name: string
  account_type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense'
  parent_id?: string
  is_active: boolean
  balance: number
}

interface JournalEntry {
  id: string
  company_id: string
  entry_number: string
  entry_date: string
  reference?: string
  description: string
  status: 'draft' | 'posted' | 'cancelled'
  lines: JournalEntryLine[]
  created_by: string
}

interface JournalEntryLine {
  id: string
  journal_entry_id: string
  account_id: string
  debit_amount: number
  credit_amount: number
  description?: string
}

interface Invoice {
  id: string
  company_id: string
  invoice_number: string
  invoice_type: 'sales' | 'purchase'
  customer_id?: string
  supplier_id?: string
  invoice_date: string
  due_date?: string
  subtotal: number
  tax_amount: number
  total_amount: number
  paid_amount: number
  balance_amount: number
  status: 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'cancelled'
  items: InvoiceItem[]
}
```

**Services:**
- `AccountingService`: Core accounting operations
- `InvoiceService`: Manage invoices
- `PaymentService`: Process payments
- `TaxService`: Calculate taxes
- `ReportingService`: Generate financial reports

**Database Tables:**
- `chart_of_accounts`
- `journal_entries`
- `journal_entry_lines`
- `invoices`
- `invoice_items`
- `payments`
- `tax_transactions`



### 7. Manufacturing & Production Module

**Components:**
- `BillOfMaterials`: Define product recipes
- `ProductionOrderList`: View production orders
- `ProductionOrderForm`: Create production orders
- `WorkOrderManagement`: Shop floor operations
- `QualityControl`: Quality checks and defect tracking
- `ProductionSchedule`: Visual production planning

**Key Interfaces:**

```typescript
interface BillOfMaterials {
  id: string
  company_id: string
  product_id: string
  bom_number: string
  version: number
  is_active: boolean
  items: BOMItem[]
  operations: BOMOperation[]
}

interface BOMItem {
  id: string
  bom_id: string
  component_product_id: string
  quantity: number
  unit_of_measure: string
  scrap_percentage: number
}

interface ProductionOrder {
  id: string
  company_id: string
  po_number: string
  product_id: string
  bom_id: string
  warehouse_id: string
  quantity_to_produce: number
  quantity_produced: number
  start_date: string
  end_date?: string
  status: 'draft' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled'
  priority: number
  notes?: string
}

interface QualityCheck {
  id: string
  production_order_id: string
  check_type: string
  inspector_id: string
  check_date: string
  passed: boolean
  defects_found: number
  notes?: string
}
```

**Services:**
- `BOMService`: Manage bills of materials
- `ProductionService`: Manage production orders
- `QualityService`: Quality control operations

**Database Tables:**
- `bills_of_materials`
- `bom_items`
- `bom_operations`
- `production_orders`
- `work_orders`
- `quality_checks`

### 8. Human Resources Module

**Components:**
- `EmployeeManagement`: CRUD for employees
- `AttendanceTracking`: Clock in/out and attendance records
- `LeaveManagement`: Leave requests and approvals
- `PayrollProcessing`: Calculate and generate payslips
- `PerformanceReviews`: Track employee performance
- `TrainingRecords`: Manage training and certifications

**Key Interfaces:**

```typescript
interface Employee {
  id: string
  company_id: string
  employee_code: string
  first_name: string
  last_name: string
  email?: string
  phone?: string
  department_id?: string
  position?: string
  salary?: number
  hire_date?: string
  status: 'active' | 'inactive' | 'terminated'
  address?: Address
  emergency_contact?: EmergencyContact
}

interface Attendance {
  id: string
  employee_id: string
  date: string
  clock_in?: string
  clock_out?: string
  total_hours?: number
  status: 'present' | 'absent' | 'half_day' | 'leave'
  notes?: string
}

interface LeaveRequest {
  id: string
  employee_id: string
  leave_type: string
  start_date: string
  end_date: string
  days_count: number
  reason?: string
  status: 'pending' | 'approved' | 'rejected'
  approved_by?: string
}

interface Payroll {
  id: string
  employee_id: string
  period_start: string
  period_end: string
  basic_salary: number
  allowances: number
  deductions: number
  net_salary: number
  status: 'draft' | 'processed' | 'paid'
}
```

**Services:**
- `EmployeeService`: Manage employees
- `AttendanceService`: Track attendance
- `LeaveService`: Manage leave requests
- `PayrollService`: Process payroll

**Database Tables:**
- `employees`
- `attendance_records`
- `leave_requests`
- `leave_balances`
- `payroll_records`
- `performance_reviews`

### 9. CRM & Customer Management Module

**Components:**
- `CustomerPortfolio`: View all customers
- `CustomerDetails`: Detailed customer view
- `SalesPipeline`: Visual sales funnel
- `LeadManagement`: Track leads and conversions
- `CustomerInteractions`: Log calls, emails, meetings
- `SupportTickets`: Customer support tracking

**Key Interfaces:**

```typescript
interface Lead {
  id: string
  company_id: string
  name: string
  email?: string
  phone?: string
  source: string
  status: 'new' | 'contacted' | 'qualified' | 'proposal' | 'won' | 'lost'
  value?: number
  probability?: number
  assigned_to?: string
  notes?: string
}

interface Opportunity {
  id: string
  company_id: string
  customer_id?: string
  lead_id?: string
  name: string
  value: number
  stage: string
  probability: number
  expected_close_date?: string
  status: 'open' | 'won' | 'lost'
}

interface CustomerInteraction {
  id: string
  customer_id: string
  interaction_type: 'call' | 'email' | 'meeting' | 'note'
  subject: string
  description?: string
  interaction_date: string
  created_by: string
}

interface SupportTicket {
  id: string
  customer_id: string
  ticket_number: string
  subject: string
  description: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  status: 'open' | 'in_progress' | 'resolved' | 'closed'
  assigned_to?: string
  created_at: string
  resolved_at?: string
}
```

**Services:**
- `LeadService`: Manage leads
- `OpportunityService`: Track opportunities
- `InteractionService`: Log customer interactions
- `SupportService`: Manage support tickets

**Database Tables:**
- `leads`
- `opportunities`
- `customer_interactions`
- `support_tickets`
- `customer_segments`



### 10. Business Intelligence & Reporting Module

**Components:**
- `ExecutiveDashboard`: High-level KPIs
- `SalesDashboard`: Sales metrics and trends
- `InventoryDashboard`: Stock levels and movements
- `FinancialDashboard`: Financial performance
- `CustomReportBuilder`: Build custom reports
- `ReportScheduler`: Schedule automated reports

**Key Interfaces:**

```typescript
interface Dashboard {
  id: string
  name: string
  user_id: string
  widgets: DashboardWidget[]
  layout: LayoutConfig
  is_default: boolean
}

interface DashboardWidget {
  id: string
  type: 'chart' | 'table' | 'metric' | 'list'
  title: string
  data_source: string
  configuration: WidgetConfig
  position: { x: number; y: number; w: number; h: number }
}

interface Report {
  id: string
  company_id: string
  name: string
  description?: string
  report_type: string
  parameters: ReportParameter[]
  schedule?: ReportSchedule
  format: 'pdf' | 'excel' | 'csv'
}

interface ReportSchedule {
  frequency: 'daily' | 'weekly' | 'monthly'
  time: string
  recipients: string[]
  is_active: boolean
}
```

**Services:**
- `DashboardService`: Manage dashboards
- `ReportService`: Generate reports
- `AnalyticsService`: Calculate metrics and KPIs

**Database Tables:**
- `dashboards`
- `dashboard_widgets`
- `reports`
- `report_schedules`
- `report_history`

## Data Models

### Core Entity Relationships

```
Company (1) ──── (N) Warehouses
Company (1) ──── (N) Employees
Company (1) ──── (N) Departments
Company (1) ──── (N) Products
Company (1) ──── (N) Customers
Company (1) ──── (N) Suppliers

Product (1) ──── (N) Inventory Transactions
Product (1) ──── (N) Current Inventory (per warehouse)
Product (1) ──── (N) Purchase Order Items
Product (1) ──── (N) Sales Order Items

Supplier (1) ──── (N) Purchase Orders
Customer (1) ──── (N) Sales Orders
Customer (1) ──── (N) Quotations

Purchase Order (1) ──── (N) Purchase Order Items
Sales Order (1) ──── (N) Sales Order Items
Sales Order (1) ──── (1) Invoice

Employee (1) ──── (N) Attendance Records
Employee (1) ──── (N) Leave Requests
Employee (1) ──── (N) Payroll Records
```

### Database Schema Enhancements

**New Tables Required:**
1. `roles` - Define system and custom roles
2. `user_roles` - Junction table for user-role assignments
3. `batch_tracking` - Track batch numbers and quantities
4. `serial_tracking` - Track individual serial numbers
5. `quotations` - Sales quotations
6. `quotation_items` - Quotation line items
7. `bills_of_materials` - Product recipes
8. `bom_items` - BOM components
9. `production_orders` - Manufacturing orders
10. `work_orders` - Shop floor work orders
11. `quality_checks` - Quality control records
12. `attendance_records` - Employee attendance
13. `leave_requests` - Leave applications
14. `leave_balances` - Employee leave balances
15. `payroll_records` - Payroll processing
16. `leads` - Sales leads
17. `opportunities` - Sales opportunities
18. `customer_interactions` - CRM interactions
19. `support_tickets` - Customer support
20. `dashboards` - User dashboards
21. `reports` - Report definitions
22. `report_schedules` - Scheduled reports
23. `workflow_definitions` - Approval workflows
24. `workflow_instances` - Workflow executions
25. `document_attachments` - File attachments

**Enhanced Existing Tables:**
- `profiles` - Add RBAC fields (department_id, permissions, is_active)
- `erp_products` - Add tracking_method, batch_enabled, serial_enabled
- `current_inventory` - Add reserved_quantity, available_quantity
- `companies` - Add subscription_plan, subscription_status

## Error Handling

### Error Handling Strategy

**Client-Side:**
- Form validation using React Hook Form with Yup schemas
- User-friendly error messages with toast notifications
- Graceful degradation for network failures
- Retry mechanisms for failed requests

**Server-Side:**
- Structured error responses with error codes
- Detailed error logging for debugging
- Transaction rollback on failures
- Validation at database level with constraints

**Error Types:**

```typescript
enum ErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  AUTHENTICATION_ERROR = 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR = 'AUTHORIZATION_ERROR',
  NOT_FOUND = 'NOT_FOUND',
  CONFLICT = 'CONFLICT',
  DATABASE_ERROR = 'DATABASE_ERROR',
  EXTERNAL_SERVICE_ERROR = 'EXTERNAL_SERVICE_ERROR',
  INTERNAL_ERROR = 'INTERNAL_ERROR'
}

interface ApiError {
  code: ErrorCode
  message: string
  details?: Record<string, any>
  timestamp: string
}
```

### Validation Rules

**Product Validation:**
- SKU must be unique per company
- Cost price must be less than selling price
- Min stock level must be less than max stock level
- Reorder point must be between min and max levels

**Order Validation:**
- Order total must match sum of line items
- Customer credit limit check before order confirmation
- Inventory availability check before order confirmation
- Delivery date must be after order date

**Financial Validation:**
- Journal entries must balance (debits = credits)
- Invoice total must match sum of line items
- Payment amount cannot exceed invoice balance
- Fiscal period must be open for posting



## Testing Strategy

### Testing Approach

**Unit Testing:**
- Test individual service functions
- Test utility functions and helpers
- Test data transformations
- Mock external dependencies

**Integration Testing:**
- Test API endpoints
- Test database operations
- Test authentication flows
- Test RBAC enforcement

**End-to-End Testing:**
- Test critical user workflows
- Test order-to-cash process
- Test procure-to-pay process
- Test manufacturing workflows

**Performance Testing:**
- Load testing with concurrent users
- Database query performance
- API response time benchmarks
- Memory leak detection

**Security Testing:**
- Authentication bypass attempts
- Authorization boundary testing
- SQL injection prevention
- XSS prevention
- CSRF protection

### Test Coverage Goals

- Unit tests: 80% code coverage
- Integration tests: All API endpoints
- E2E tests: Critical business workflows
- Performance tests: Key operations under load

### Testing Tools

- Jest for unit testing
- React Testing Library for component testing
- Cypress for E2E testing
- k6 or Artillery for load testing

## Performance Optimization

### Frontend Optimization

**Code Splitting:**
- Route-based code splitting with Next.js
- Dynamic imports for heavy components
- Lazy loading for non-critical features

**Caching:**
- Browser caching for static assets
- Service worker for offline support
- React Query for server state caching

**Rendering:**
- Server-side rendering for initial load
- Incremental static regeneration for reports
- Virtual scrolling for large lists
- Pagination for data tables

### Backend Optimization

**Database:**
- Proper indexing on frequently queried columns
- Materialized views for complex reports
- Connection pooling
- Query optimization with EXPLAIN ANALYZE
- Partitioning for large tables (orders, transactions)

**Caching Strategy:**
- Redis for session storage
- Cache frequently accessed data (products, customers)
- Cache invalidation on updates
- TTL-based cache expiration

**API Optimization:**
- Response compression (gzip)
- Pagination for list endpoints
- Field selection to reduce payload size
- Batch operations for bulk updates
- Async processing for heavy operations

### Scalability Considerations

**Horizontal Scaling:**
- Stateless API design
- Load balancing across instances
- Database read replicas
- CDN for static assets

**Vertical Scaling:**
- Database connection pooling
- Efficient query patterns
- Resource monitoring and alerts

## Security Measures

### Authentication Security

- OTP-based authentication with rate limiting
- Session management with secure cookies
- Token expiration and refresh
- Multi-factor authentication (future)
- Password complexity requirements (if password auth added)

### Authorization Security

- Role-based access control (RBAC)
- Row-level security (RLS) in database
- Permission checks at API level
- Audit logging for all actions
- Principle of least privilege

### Data Security

- Encryption at rest (Supabase default)
- Encryption in transit (HTTPS/TLS)
- Sensitive data masking in logs
- PII data protection
- Secure file upload validation

### Application Security

- Input validation and sanitization
- SQL injection prevention (parameterized queries)
- XSS prevention (React default escaping)
- CSRF protection
- Rate limiting on API endpoints
- Security headers (CSP, HSTS, etc.)

### Compliance

- GDPR compliance for data privacy
- GST compliance for Indian tax regulations
- Audit trail for all transactions
- Data retention policies
- Right to be forgotten implementation

## Deployment Strategy

### Environment Setup

**Development:**
- Local Supabase instance or dev project
- Hot reload for rapid development
- Debug logging enabled

**Staging:**
- Separate Supabase project
- Production-like data (anonymized)
- Integration testing environment

**Production:**
- Production Supabase project
- Automated backups
- Monitoring and alerting
- CDN for static assets

### CI/CD Pipeline

```
Code Push → GitHub
    ↓
Automated Tests (Jest, Cypress)
    ↓
Build (Next.js)
    ↓
Deploy to Vercel (Staging)
    ↓
Manual Approval
    ↓
Deploy to Vercel (Production)
```

### Monitoring & Observability

**Application Monitoring:**
- Error tracking with Sentry
- Performance monitoring
- User session recording (optional)
- Custom event tracking

**Infrastructure Monitoring:**
- Supabase dashboard metrics
- Vercel analytics
- Database performance metrics
- API response times

**Alerting:**
- Error rate thresholds
- Response time degradation
- Database connection issues
- Storage quota warnings

### Backup & Disaster Recovery

**Backup Strategy:**
- Automated daily database backups (Supabase)
- Point-in-time recovery capability
- File storage backups
- Configuration backups

**Recovery Plan:**
- RTO (Recovery Time Objective): 4 hours
- RPO (Recovery Point Objective): 24 hours
- Documented recovery procedures
- Regular disaster recovery drills

## Migration Strategy

### Phase 1: Foundation (Weeks 1-4)
- Enhance database schema with new tables
- Implement RBAC system
- Update authentication context
- Create base API services
- Set up audit logging

### Phase 2: Core Modules (Weeks 5-12)
- Advanced inventory management
- Purchase order management
- Sales order & quotation management
- Supplier & customer management
- Basic financial accounting

### Phase 3: Advanced Features (Weeks 13-20)
- Manufacturing & production
- HR management
- CRM features
- Document management
- Workflow automation

### Phase 4: Analytics & Optimization (Weeks 21-24)
- Business intelligence dashboards
- Custom report builder
- Performance optimization
- Mobile responsiveness
- API documentation

### Phase 5: Testing & Launch (Weeks 25-28)
- Comprehensive testing
- User acceptance testing
- Performance tuning
- Security audit
- Production deployment

### Data Migration

**Existing Data:**
- Migrate existing products to erp_products
- Migrate existing orders to sales_orders
- Migrate existing profiles with RBAC fields
- Create default roles and permissions

**Migration Scripts:**
- SQL scripts for schema changes
- Data transformation scripts
- Validation scripts
- Rollback procedures

## Integration Points

### External Integrations

**Payment Gateways:**
- Razorpay for Indian payments
- Stripe for international payments
- Webhook handlers for payment status

**Logistics:**
- Delhivery API for shipment tracking
- Blue Dart API integration
- Automated shipping label generation

**Communication:**
- WhatsApp Business API for notifications
- SMS gateway for OTP and alerts
- Email service (SendGrid/AWS SES)

**Accounting:**
- Tally integration for accounting sync
- GST portal integration
- Bank statement import

### API Design

**RESTful Endpoints:**
```
GET    /api/v1/products
POST   /api/v1/products
GET    /api/v1/products/:id
PUT    /api/v1/products/:id
DELETE /api/v1/products/:id

GET    /api/v1/orders
POST   /api/v1/orders
GET    /api/v1/orders/:id
PUT    /api/v1/orders/:id

GET    /api/v1/inventory/:warehouseId
POST   /api/v1/inventory/transfer
POST   /api/v1/inventory/adjustment
```

**Webhook Endpoints:**
```
POST /api/webhooks/payment
POST /api/webhooks/shipment
POST /api/webhooks/order
```

**Authentication:**
- Bearer token authentication
- API key for external integrations
- Rate limiting per API key

## Future Enhancements

### Planned Features

1. **AI/ML Integration:**
   - Demand forecasting
   - Inventory optimization
   - Price optimization
   - Anomaly detection

2. **Mobile Apps:**
   - Native iOS app
   - Native Android app
   - Offline-first architecture

3. **Advanced Analytics:**
   - Predictive analytics
   - Customer lifetime value
   - Churn prediction
   - Sales forecasting

4. **Marketplace Integration:**
   - Amazon integration
   - Flipkart integration
   - Multi-channel inventory sync

5. **IoT Integration:**
   - RFID tracking
   - IoT sensors for warehouse
   - Real-time asset tracking

6. **Blockchain:**
   - Supply chain traceability
   - Smart contracts for payments
   - Immutable audit trail

## Conclusion

This design provides a comprehensive blueprint for transforming the existing ERP system into a fully functional, enterprise-grade solution. The modular architecture allows for incremental development and deployment, while the technology choices leverage modern, scalable platforms. The focus on security, performance, and user experience ensures the system will meet the needs of wholesalers, manufacturers, and distributors in a competitive market.
