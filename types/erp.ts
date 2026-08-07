// ERP Business Entity Type Definitions

// ============================================================================
// Common Types
// ============================================================================

export interface Address {
  street: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
}

// ============================================================================
// Document Management
// ============================================================================

export type DocumentStatus = 'active' | 'archived' | 'deleted';
export type DocumentAccessType = 'view' | 'download' | 'preview' | 'delete' | 'update';
export type DocumentAccessLevel = 'company' | 'department' | 'user';

export interface DocumentAttachment {
  id: string;
  company_id: string;
  
  // File Information
  file_name: string;
  file_size: number; // Size in bytes
  file_type: string; // MIME type
  file_extension?: string;
  storage_path: string;
  storage_bucket: string;
  
  // Document Metadata
  title?: string;
  description?: string;
  category?: string;
  tags?: string[];
  
  // Reference to related entity
  reference_type?: string; // e.g., 'purchase_order', 'sales_order', 'invoice'
  reference_id?: string;
  
  // Version Control
  version: number;
  parent_document_id?: string;
  is_latest_version: boolean;
  
  // Status and Lifecycle
  status: DocumentStatus;
  deleted_at?: string;
  permanent_delete_at?: string;
  expiry_date?: string; // Document expiry date
  expiry_reminder_sent?: boolean; // Flag for expiry reminder
  
  // Access Control
  is_public: boolean;
  access_level: DocumentAccessLevel;
  allowed_user_ids?: string[];
  
  // Audit Fields
  uploaded_by: string;
  created_at: string;
  updated_at: string;
}

export interface DocumentAccessLog {
  id: string;
  document_id: string;
  user_id: string;
  company_id: string;
  access_type: DocumentAccessType;
  ip_address?: string;
  user_agent?: string;
  accessed_at: string;
}

export interface DocumentCategory {
  id: string;
  company_id: string;
  code: string;
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  is_system_category: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DocumentTag {
  id: string;
  company_id: string;
  name: string;
  color?: string;
  description?: string;
  usage_count: number;
  created_at: string;
  updated_at: string;
}

export interface DocumentTemplate {
  id: string;
  company_id: string;
  name: string;
  description?: string;
  category?: string;
  file_name: string;
  file_size: number;
  file_type: string;
  storage_path: string;
  storage_bucket: string;
  template_fields?: Record<string, any>; // JSON fields for template variables
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface DocumentUploadOptions {
  file: File;
  title?: string;
  description?: string;
  category?: string;
  tags?: string[];
  reference_type?: string;
  reference_id?: string;
  is_public?: boolean;
  access_level?: DocumentAccessLevel;
  allowed_user_ids?: string[];
}

export interface DocumentSearchOptions {
  search_term?: string;
  category?: string;
  reference_type?: string;
  reference_id?: string;
  tags?: string[];
  uploaded_by?: string;
  date_from?: string;
  date_to?: string;
  limit?: number;
  offset?: number;
}

export interface DocumentStorageUsage {
  total_documents: number;
  total_size_bytes: number;
  total_size_mb: number;
  total_size_gb: number;
  active_documents: number;
  deleted_documents: number;
}

export interface DocumentVersion {
  id: string;
  version: number;
  file_name: string;
  file_size: number;
  uploaded_by: string;
  created_at: string;
  is_latest: boolean;
}

export interface EmergencyContact {
  name: string;
  relationship: string;
  phone: string;
}

export interface BankDetails {
  account_number: string;
  account_holder_name: string;
  bank_name: string;
  branch: string;
  ifsc_code: string;
}

// ============================================================================
// Company & Warehouse Management
// ============================================================================

export interface CompanySettings {
  fiscal_year_start?: string;
  currency?: string;
  date_format?: string;
  time_zone?: string;
  tax_settings?: {
    gst_enabled: boolean;
    default_tax_rate: number;
  };
}

export interface Company {
  id: string;
  name: string;
  registration_number?: string;
  gst_number?: string;
  pan_number?: string;
  address?: Address;
  phone?: string;
  email?: string;
  website?: string;
  logo_url?: string;
  subscription_plan: string;
  subscription_status: string;
  settings: CompanySettings;
  created_at: string;
  updated_at: string;
}

export interface Warehouse {
  id: string;
  company_id: string;
  code: string;
  name: string;
  address?: Address;
  manager_id?: string;
  capacity?: number;
  current_utilization: number;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

// ============================================================================
// Product & Inventory Management
// ============================================================================

export type TrackingMethod = 'none' | 'batch' | 'serial' | 'expiry';

export interface ProductCategory {
  id: string;
  company_id: string;
  name: string;
  description?: string;
  parent_id?: string;
  image_url?: string;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  company_id: string;
  category_id?: string;
  sku: string;
  name: string;
  description?: string;
  brand?: string;
  unit_of_measure: string;
  weight?: number;
  dimensions?: {
    length: number;
    width: number;
    height: number;
    unit: string;
  };
  cost_price: number;
  selling_price: number;
  mrp?: number;
  tax_rate: number;
  hsn_code?: string;
  barcode?: string;
  min_stock_level: number;
  max_stock_level?: number;
  reorder_point?: number;
  lead_time_days?: number;
  tracking_method: TrackingMethod;
  status: 'active' | 'inactive' | 'discontinued';
  images: string[];
  attributes: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export type TransactionType = 'in' | 'out' | 'transfer' | 'adjustment';

export interface InventoryTransaction {
  id: string;
  company_id: string;
  product_id: string;
  warehouse_id: string;
  transaction_type: TransactionType;
  quantity: number;
  unit_cost?: number;
  reference_type?: string;
  reference_id?: string;
  batch_number?: string;
  serial_number?: string;
  expiry_date?: string;
  notes?: string;
  created_by: string;
  created_at: string;
}

export interface CurrentInventory {
  id: string;
  company_id: string;
  product_id: string;
  warehouse_id: string;
  quantity: number;
  reserved_quantity: number;
  available_quantity: number;
  average_cost: number;
  last_updated: string;
}

export interface BatchTracking {
  id: string;
  company_id: string;
  product_id: string;
  warehouse_id: string;
  batch_number: string;
  quantity: number;
  manufacturing_date?: string;
  expiry_date?: string;
  supplier_id?: string;
  purchase_order_id?: string;
  notes?: string;
  status: 'active' | 'expired' | 'recalled' | 'depleted';
  created_at: string;
  updated_at: string;
}

export interface SerialTracking {
  id: string;
  company_id: string;
  product_id: string;
  warehouse_id: string;
  serial_number: string;
  batch_number?: string;
  status: 'available' | 'reserved' | 'sold' | 'defective' | 'returned' | 'scrapped';
  purchase_order_id?: string;
  sales_order_id?: string;
  customer_id?: string;
  warranty_expiry_date?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// Supplier & Purchase Management
// ============================================================================

export interface SupplierMetrics {
  on_time_delivery_rate: number;
  quality_rating: number;
  average_lead_time: number;
  total_orders: number;
  total_value: number;
}

export interface Supplier {
  id: string;
  company_id: string;
  supplier_code: string;
  name: string;
  contact_person?: string;
  email?: string;
  phone?: string;
  address?: Address;
  gst_number?: string;
  pan_number?: string;
  payment_terms?: string;
  credit_limit?: number;
  rating?: number;
  status: 'active' | 'inactive' | 'blacklisted';
  bank_details?: BankDetails;
  performance_metrics?: SupplierMetrics;
  created_at: string;
  updated_at: string;
}

export type PurchaseOrderStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'sent'
  | 'partial'
  | 'received'
  | 'cancelled';

export interface PurchaseOrder {
  id: string;
  company_id: string;
  po_number: string;
  supplier_id: string;
  warehouse_id: string;
  order_date: string;
  expected_delivery_date?: string;
  status: PurchaseOrderStatus;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  payment_terms?: string;
  notes?: string;
  items: PurchaseOrderItem[];
  created_by: string;
  approved_by?: string;
  created_at: string;
  updated_at: string;
}

export interface PurchaseOrderItem {
  id: string;
  purchase_order_id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  received_quantity: number;
  created_at: string;
}

export interface GoodsReceiptNote {
  id: string;
  company_id: string;
  grn_number: string;
  purchase_order_id: string;
  warehouse_id: string;
  receipt_date: string;
  received_by: string;
  notes?: string;
  items: GoodsReceiptItem[];
  created_at: string;
}

export interface GoodsReceiptItem {
  id: string;
  grn_id: string;
  purchase_order_item_id: string;
  product_id: string;
  quantity_received: number;
  quantity_accepted: number;
  quantity_rejected: number;
  batch_number?: string;
  expiry_date?: string;
  notes?: string;
}

// ============================================================================
// Customer & Sales Management
// ============================================================================

export interface Customer {
  id: string;
  company_id: string;
  customer_code: string;
  name: string;
  contact_person?: string;
  email?: string;
  phone?: string;
  address?: Address;
  gst_number?: string;
  pan_number?: string;
  customer_type: 'individual' | 'business';
  credit_limit?: number;
  payment_terms?: string;
  status: 'active' | 'inactive' | 'blocked';
  sales_rep_id?: string;
  created_at: string;
  updated_at: string;
}

export type QuotationStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';

export interface Quotation {
  id: string;
  company_id: string;
  quotation_number: string;
  customer_id: string;
  quotation_date: string;
  valid_until: string;
  status: QuotationStatus;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  items: QuotationItem[];
  terms_and_conditions?: string;
  notes?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface QuotationItem {
  id: string;
  quotation_id: string;
  product_id: string;
  description?: string;
  quantity: number;
  unit_price: number;
  discount_percentage: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
}

export type SalesOrderStatus =
  | 'draft'
  | 'confirmed'
  | 'picking'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface SalesOrder {
  id: string;
  company_id: string;
  so_number: string;
  customer_id: string;
  warehouse_id: string;
  order_date: string;
  delivery_date?: string;
  status: SalesOrderStatus;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  payment_status: 'pending' | 'partial' | 'paid';
  shipping_address: Address;
  items: SalesOrderItem[];
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface SalesOrderItem {
  id: string;
  sales_order_id: string;
  product_id: string;
  description?: string;
  quantity: number;
  unit_price: number;
  discount_percentage: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  shipped_quantity: number;
}

// ============================================================================
// Financial Management
// ============================================================================

export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export interface Account {
  id: string;
  company_id: string;
  account_code: string;
  account_name: string;
  account_type: AccountType;
  account_subtype?: string;
  parent_id?: string;
  level: number;
  is_active: boolean;
  is_system_account: boolean;
  balance: number;
  debit_balance: number;
  credit_balance: number;
  description?: string;
  tax_applicable?: boolean;
  currency: string;
  created_at: string;
  updated_at: string;
}

export interface AccountHierarchy extends Account {
  path: string;
  children?: AccountHierarchy[];
}

export interface AccountBalance {
  account_type: AccountType;
  total_balance: number;
  accounts: Account[];
}

export type JournalEntryStatus = 'draft' | 'posted' | 'cancelled';

export interface JournalEntry {
  id: string;
  company_id: string;
  entry_number: string;
  entry_date: string;
  reference?: string;
  description: string;
  status: JournalEntryStatus;
  lines: JournalEntryLine[];
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface JournalEntryLine {
  id: string;
  journal_entry_id: string;
  account_id: string;
  debit_amount: number;
  credit_amount: number;
  description?: string;
}

export type InvoiceType = 'sales' | 'purchase';
export type InvoiceStatus = 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'cancelled';

export interface Invoice {
  id: string;
  company_id: string;
  invoice_number: string;
  invoice_type: InvoiceType;
  customer_id?: string;
  supplier_id?: string;
  sales_order_id?: string;
  purchase_order_id?: string;
  invoice_date: string;
  due_date?: string;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  status: InvoiceStatus;
  payment_terms?: string;
  notes?: string;
  items: InvoiceItem[];
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  product_id?: string;
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
}

export type PaymentType = 'receipt' | 'payment';
export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'cancelled';

export interface Payment {
  id: string;
  company_id: string;
  payment_number: string;
  payment_type: PaymentType;
  customer_id?: string;
  supplier_id?: string;
  invoice_id?: string;
  amount: number;
  payment_method: string;
  payment_date: string;
  reference_number?: string;
  notes?: string;
  status: PaymentStatus;
  created_by: string;
  created_at: string;
}

// ============================================================================
// Manufacturing
// ============================================================================

export interface BillOfMaterials {
  id: string;
  company_id: string;
  product_id: string;
  bom_number: string;
  version: number;
  is_active: boolean;
  items: BOMItem[];
  operations: BOMOperation[];
  created_at: string;
  updated_at: string;
}

export interface BOMItem {
  id: string;
  bom_id: string;
  component_product_id: string;
  quantity: number;
  unit_of_measure: string;
  scrap_percentage: number;
}

export interface BOMOperation {
  id: string;
  bom_id: string;
  sequence: number;
  operation_name: string;
  work_center?: string;
  setup_time_minutes: number;
  run_time_minutes: number;
  cost_per_hour: number;
}

export type ProductionOrderStatus =
  | 'draft'
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface ProductionOrder {
  id: string;
  company_id: string;
  po_number: string;
  product_id: string;
  bom_id: string;
  warehouse_id: string;
  quantity_to_produce: number;
  quantity_produced: number;
  start_date: string;
  end_date?: string;
  status: ProductionOrderStatus;
  priority: number;
  notes?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface QualityCheck {
  id: string;
  company_id: string;
  production_order_id?: string;
  grn_id?: string;
  check_type: string;
  inspector_id: string;
  check_date: string;
  passed: boolean;
  defects_found: number;
  notes?: string;
  created_at: string;
}

// ============================================================================
// Human Resources
// ============================================================================

export interface Employee {
  id: string;
  company_id: string;
  department_id?: string;
  user_id?: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  email?: string;
  phone?: string;
  position?: string;
  manager_id?: string;
  salary?: number;
  hire_date?: string;
  termination_date?: string;
  status: 'active' | 'inactive' | 'terminated' | 'on_leave';
  
  // Address fields
  address_line1?: string;
  address_line2?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  country?: string;
  address?: Address; // For backward compatibility
  
  // Emergency contact
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  emergency_contact_relationship?: string;
  emergency_contact?: EmergencyContact; // For backward compatibility
  
  // Personal details
  date_of_birth?: string;
  gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  blood_group?: string;
  marital_status?: 'single' | 'married' | 'divorced' | 'widowed';
  
  // Government IDs
  pan_number?: string;
  aadhar_number?: string;
  passport_number?: string;
  driving_license?: string;
  
  // Bank details
  bank_name?: string;
  bank_account_number?: string;
  bank_ifsc_code?: string;
  bank_branch?: string;
  
  // Employment details
  employment_type?: 'full_time' | 'part_time' | 'contract' | 'intern' | 'consultant';
  probation_period_months?: number;
  notice_period_days?: number;
  
  // System fields
  permissions?: Record<string, any>;
  notes?: string;
  profile_photo_url?: string;
  created_at: string;
  updated_at: string;
  created_by?: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'half_day' | 'leave';

export interface Attendance {
  id: string;
  employee_id: string;
  date: string;
  clock_in?: string;
  clock_out?: string;
  total_hours?: number;
  status: AttendanceStatus;
  notes?: string;
  created_at: string;
}

export type LeaveStatus = 'pending' | 'approved' | 'rejected';

export interface LeaveRequest {
  id: string;
  employee_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  days_count: number;
  reason?: string;
  status: LeaveStatus;
  approved_by?: string;
  approved_at?: string;
  created_at: string;
}

export interface LeaveBalance {
  id: string;
  employee_id: string;
  leave_type: string;
  total_days: number;
  used_days: number;
  remaining_days: number;
  year: number;
}

export type PayrollStatus = 'draft' | 'processed' | 'paid';

export interface Payroll {
  id: string;
  employee_id: string;
  period_start: string;
  period_end: string;
  basic_salary: number;
  allowances: number;
  deductions: number;
  gross_salary: number;
  net_salary: number;
  status: PayrollStatus;
  payment_date?: string;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// CRM
// ============================================================================

export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'proposal' | 'won' | 'lost';

export interface Lead {
  id: string;
  company_id: string;
  name: string;
  email?: string;
  phone?: string;
  source: string;
  status: LeadStatus;
  value?: number;
  probability?: number;
  assigned_to?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export type OpportunityStatus = 'open' | 'won' | 'lost';

export interface Opportunity {
  id: string;
  company_id: string;
  customer_id?: string;
  lead_id?: string;
  name: string;
  value: number;
  stage: string;
  probability: number;
  expected_close_date?: string;
  status: OpportunityStatus;
  assigned_to?: string;
  created_at: string;
  updated_at: string;
}

export type InteractionType = 'call' | 'email' | 'meeting' | 'note';

export interface CustomerInteraction {
  id: string;
  customer_id: string;
  interaction_type: InteractionType;
  subject: string;
  description?: string;
  interaction_date: string;
  created_by: string;
  created_at: string;
}

export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface SupportTicket {
  id: string;
  company_id: string;
  customer_id: string;
  ticket_number: string;
  subject: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  assigned_to?: string;
  created_at: string;
  resolved_at?: string;
  updated_at: string;
}

// ============================================================================
// Reporting & Analytics
// ============================================================================

export interface Dashboard {
  id: string;
  name: string;
  user_id: string;
  widgets: DashboardWidget[];
  layout: LayoutConfig;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export type WidgetType = 'chart' | 'table' | 'metric' | 'list';

export interface DashboardWidget {
  id: string;
  type: WidgetType;
  title: string;
  data_source: string;
  configuration: WidgetConfig;
  position: { x: number; y: number; w: number; h: number };
}

export interface WidgetConfig {
  chart_type?: 'line' | 'bar' | 'pie' | 'area';
  metrics?: string[];
  filters?: Record<string, any>;
  refresh_interval?: number;
}

export interface LayoutConfig {
  columns: number;
  row_height: number;
}

export type ReportFormat = 'pdf' | 'excel' | 'csv';
export type ReportFrequency = 'daily' | 'weekly' | 'monthly';

export interface Report {
  id: string;
  company_id: string;
  name: string;
  description?: string;
  report_type: string;
  parameters: ReportParameter[];
  schedule?: ReportSchedule;
  format: ReportFormat;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ReportParameter {
  name: string;
  type: 'string' | 'number' | 'date' | 'boolean';
  required: boolean;
  default_value?: any;
}

export interface ReportSchedule {
  frequency: ReportFrequency;
  time: string;
  recipients: string[];
  is_active: boolean;
}

// ============================================================================
// Workflow
// ============================================================================

export type WorkflowStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface WorkflowInstance {
  id: string;
  company_id: string;
  workflow_definition_id: string;
  reference_type: string;
  reference_id: string;
  status: WorkflowStatus;
  current_step: number;
  initiated_by: string;
  created_at: string;
  updated_at: string;
}

export interface WorkflowStep {
  id: string;
  workflow_instance_id: string;
  step_number: number;
  approver_id: string;
  status: WorkflowStatus;
  comments?: string;
  actioned_at?: string;
}
