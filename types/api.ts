// API Request/Response Type Definitions

// ============================================================================
// Common API Types
// ============================================================================

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: ApiError;
  message?: string;
  meta?: ResponseMeta;
}

export interface ApiError {
  code: ErrorCode;
  message: string;
  details?: Record<string, any>;
  timestamp: string;
}

export enum ErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  AUTHENTICATION_ERROR = 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR = 'AUTHORIZATION_ERROR',
  NOT_FOUND = 'NOT_FOUND',
  CONFLICT = 'CONFLICT',
  DATABASE_ERROR = 'DATABASE_ERROR',
  EXTERNAL_SERVICE_ERROR = 'EXTERNAL_SERVICE_ERROR',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
}

export interface ResponseMeta {
  page?: number;
  per_page?: number;
  total?: number;
  total_pages?: number;
}

export interface PaginationParams {
  page?: number;
  per_page?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
}

export interface FilterParams {
  search?: string;
  status?: string;
  date_from?: string;
  date_to?: string;
  [key: string]: any;
}

// ============================================================================
// Authentication & Authorization
// ============================================================================

export interface LoginRequest {
  phone_number: string;
  otp?: string;
}

export interface LoginResponse {
  user: {
    id: string;
    phone_number: string;
    email?: string;
    role: string;
    company_id?: string;
  };
  session: {
    access_token: string;
    refresh_token: string;
    expires_at: string;
  };
}

export interface RefreshTokenRequest {
  refresh_token: string;
}

export interface VerifyOTPRequest {
  phone_number: string;
  otp: string;
}

// ============================================================================
// Product Management
// ============================================================================

export interface CreateProductRequest {
  company_id: string;
  category_id?: string;
  sku: string;
  name: string;
  description?: string;
  brand?: string;
  unit_of_measure: string;
  cost_price: number;
  selling_price: number;
  mrp?: number;
  tax_rate: number;
  hsn_code?: string;
  barcode?: string;
  min_stock_level: number;
  max_stock_level?: number;
  reorder_point?: number;
  tracking_method: 'none' | 'batch' | 'serial' | 'expiry';
  images?: string[];
  attributes?: Record<string, any>;
}

export interface UpdateProductRequest extends Partial<CreateProductRequest> {
  id: string;
}

export interface ProductListRequest extends PaginationParams, FilterParams {
  company_id: string;
  category_id?: string;
  status?: 'active' | 'inactive' | 'discontinued';
}

export interface ProductListResponse {
  products: any[];
  meta: ResponseMeta;
}

// ============================================================================
// Inventory Management
// ============================================================================

export interface CreateInventoryTransactionRequest {
  company_id: string;
  product_id: string;
  warehouse_id: string;
  transaction_type: 'in' | 'out' | 'transfer' | 'adjustment';
  quantity: number;
  unit_cost?: number;
  reference_type?: string;
  reference_id?: string;
  batch_number?: string;
  serial_number?: string;
  expiry_date?: string;
  notes?: string;
}

export interface StockAdjustmentRequest {
  company_id: string;
  warehouse_id: string;
  product_id: string;
  adjustment_quantity: number;
  reason_code: string;
  notes?: string;
}

export interface StockTransferRequest {
  company_id: string;
  product_id: string;
  from_warehouse_id: string;
  to_warehouse_id: string;
  quantity: number;
  batch_number?: string;
  notes?: string;
}

export interface InventoryBalanceRequest {
  company_id: string;
  warehouse_id?: string;
  product_id?: string;
}

export interface InventoryBalanceResponse {
  balances: Array<{
    product_id: string;
    product_name: string;
    warehouse_id: string;
    warehouse_name: string;
    quantity: number;
    reserved_quantity: number;
    available_quantity: number;
    average_cost: number;
  }>;
}

// ============================================================================
// Purchase Order Management
// ============================================================================

export interface CreatePurchaseOrderRequest {
  company_id: string;
  supplier_id: string;
  warehouse_id: string;
  order_date: string;
  expected_delivery_date?: string;
  payment_terms?: string;
  notes?: string;
  items: Array<{
    product_id: string;
    quantity: number;
    unit_price: number;
    tax_rate: number;
  }>;
}

export interface UpdatePurchaseOrderRequest extends Partial<CreatePurchaseOrderRequest> {
  id: string;
  status?: 'draft' | 'pending_approval' | 'approved' | 'sent' | 'partial' | 'received' | 'cancelled';
}

export interface ApprovePurchaseOrderRequest {
  id: string;
  approved_by: string;
  comments?: string;
}

export interface CreateGoodsReceiptRequest {
  company_id: string;
  purchase_order_id: string;
  warehouse_id: string;
  receipt_date: string;
  received_by: string;
  notes?: string;
  items: Array<{
    purchase_order_item_id: string;
    product_id: string;
    quantity_received: number;
    quantity_accepted: number;
    quantity_rejected: number;
    batch_number?: string;
    expiry_date?: string;
    notes?: string;
  }>;
}

// ============================================================================
// Sales Order Management
// ============================================================================

export interface CreateQuotationRequest {
  company_id: string;
  customer_id: string;
  quotation_date: string;
  valid_until: string;
  terms_and_conditions?: string;
  notes?: string;
  items: Array<{
    product_id: string;
    description?: string;
    quantity: number;
    unit_price: number;
    discount_percentage: number;
    tax_rate: number;
  }>;
}

export interface ConvertQuotationToOrderRequest {
  quotation_id: string;
  warehouse_id: string;
  delivery_date?: string;
}

export interface CreateSalesOrderRequest {
  company_id: string;
  customer_id: string;
  warehouse_id: string;
  order_date: string;
  delivery_date?: string;
  shipping_address: {
    street: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
  };
  payment_terms?: string;
  notes?: string;
  items: Array<{
    product_id: string;
    description?: string;
    quantity: number;
    unit_price: number;
    discount_percentage: number;
    tax_rate: number;
  }>;
}

export interface UpdateSalesOrderRequest extends Partial<CreateSalesOrderRequest> {
  id: string;
  status?: 'draft' | 'confirmed' | 'picking' | 'packed' | 'shipped' | 'delivered' | 'cancelled';
}

export interface CreateShipmentRequest {
  sales_order_id: string;
  shipment_date: string;
  tracking_number?: string;
  carrier?: string;
  items: Array<{
    sales_order_item_id: string;
    quantity_shipped: number;
    batch_number?: string;
    serial_numbers?: string[];
  }>;
}

// ============================================================================
// Customer & Supplier Management
// ============================================================================

export interface CreateCustomerRequest {
  company_id: string;
  name: string;
  contact_person?: string;
  email?: string;
  phone?: string;
  address?: {
    street: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
  };
  gst_number?: string;
  pan_number?: string;
  customer_type: 'individual' | 'business';
  credit_limit?: number;
  payment_terms?: string;
  sales_rep_id?: string;
}

export interface UpdateCustomerRequest extends Partial<CreateCustomerRequest> {
  id: string;
  status?: 'active' | 'inactive' | 'blocked';
}

export interface CreateSupplierRequest {
  company_id: string;
  name: string;
  contact_person?: string;
  email?: string;
  phone?: string;
  address?: {
    street: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
  };
  gst_number?: string;
  pan_number?: string;
  payment_terms?: string;
  credit_limit?: number;
  bank_details?: {
    account_number: string;
    account_holder_name: string;
    bank_name: string;
    branch: string;
    ifsc_code: string;
  };
}

export interface UpdateSupplierRequest extends Partial<CreateSupplierRequest> {
  id: string;
  status?: 'active' | 'inactive' | 'blacklisted';
  rating?: number;
}

// ============================================================================
// Financial Management
// ============================================================================

export interface CreateInvoiceRequest {
  company_id: string;
  invoice_type: 'sales' | 'purchase';
  customer_id?: string;
  supplier_id?: string;
  sales_order_id?: string;
  purchase_order_id?: string;
  invoice_date: string;
  due_date?: string;
  payment_terms?: string;
  notes?: string;
  items: Array<{
    product_id?: string;
    description: string;
    quantity: number;
    unit_price: number;
    tax_rate: number;
  }>;
}

export interface RecordPaymentRequest {
  company_id: string;
  payment_type: 'receipt' | 'payment';
  customer_id?: string;
  supplier_id?: string;
  invoice_id?: string;
  amount: number;
  payment_method: string;
  payment_date: string;
  reference_number?: string;
  notes?: string;
}

export interface CreateJournalEntryRequest {
  company_id: string;
  entry_date: string;
  reference?: string;
  description: string;
  lines: Array<{
    account_id: string;
    debit_amount: number;
    credit_amount: number;
    description?: string;
  }>;
}

// ============================================================================
// Manufacturing
// ============================================================================

export interface CreateBOMRequest {
  company_id: string;
  product_id: string;
  version: number;
  items: Array<{
    component_product_id: string;
    quantity: number;
    unit_of_measure: string;
    scrap_percentage: number;
  }>;
  operations: Array<{
    sequence: number;
    operation_name: string;
    work_center?: string;
    setup_time_minutes: number;
    run_time_minutes: number;
    cost_per_hour: number;
  }>;
}

export interface CreateProductionOrderRequest {
  company_id: string;
  product_id: string;
  bom_id: string;
  warehouse_id: string;
  quantity_to_produce: number;
  start_date: string;
  priority: number;
  notes?: string;
}

export interface UpdateProductionOrderRequest {
  id: string;
  status?: 'draft' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  quantity_produced?: number;
  end_date?: string;
}

export interface RecordProductionRequest {
  production_order_id: string;
  quantity_produced: number;
  material_consumption: Array<{
    product_id: string;
    quantity_consumed: number;
    batch_number?: string;
  }>;
  labor_hours?: number;
  notes?: string;
}

// ============================================================================
// HR Management
// ============================================================================

export interface CreateEmployeeRequest {
  company_id: string;
  department_id?: string;
  first_name: string;
  last_name: string;
  email?: string;
  phone?: string;
  position?: string;
  salary?: number;
  hire_date?: string;
  address?: {
    street: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
  };
  emergency_contact?: {
    name: string;
    relationship: string;
    phone: string;
  };
}

export interface RecordAttendanceRequest {
  employee_id: string;
  date: string;
  clock_in?: string;
  clock_out?: string;
  status: 'present' | 'absent' | 'half_day' | 'leave';
  notes?: string;
}

export interface CreateLeaveRequestRequest {
  employee_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason?: string;
}

export interface ApproveLeaveRequest {
  id: string;
  approved_by: string;
  status: 'approved' | 'rejected';
  comments?: string;
}

export interface ProcessPayrollRequest {
  employee_id: string;
  period_start: string;
  period_end: string;
  basic_salary: number;
  allowances: number;
  deductions: number;
}

// ============================================================================
// CRM
// ============================================================================

export interface CreateLeadRequest {
  company_id: string;
  name: string;
  email?: string;
  phone?: string;
  source: string;
  value?: number;
  assigned_to?: string;
  notes?: string;
}

export interface ConvertLeadToCustomerRequest {
  lead_id: string;
  customer_data: CreateCustomerRequest;
}

export interface CreateOpportunityRequest {
  company_id: string;
  customer_id?: string;
  lead_id?: string;
  name: string;
  value: number;
  stage: string;
  probability: number;
  expected_close_date?: string;
  assigned_to?: string;
}

export interface LogInteractionRequest {
  customer_id: string;
  interaction_type: 'call' | 'email' | 'meeting' | 'note';
  subject: string;
  description?: string;
  interaction_date: string;
}

export interface CreateSupportTicketRequest {
  company_id: string;
  customer_id: string;
  subject: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assigned_to?: string;
}

// ============================================================================
// Reporting
// ============================================================================

export interface GenerateReportRequest {
  report_type: string;
  parameters: Record<string, any>;
  format: 'pdf' | 'excel' | 'csv';
  date_from?: string;
  date_to?: string;
}

export interface ScheduleReportRequest {
  report_id: string;
  frequency: 'daily' | 'weekly' | 'monthly';
  time: string;
  recipients: string[];
}

export interface DashboardDataRequest {
  company_id: string;
  dashboard_type: 'executive' | 'sales' | 'inventory' | 'financial';
  date_from?: string;
  date_to?: string;
}

// ============================================================================
// Bulk Operations
// ============================================================================

export interface BulkImportRequest {
  entity_type: string;
  data: any[];
  options?: {
    update_existing?: boolean;
    skip_validation?: boolean;
  };
}

export interface BulkImportResponse {
  success_count: number;
  error_count: number;
  errors: Array<{
    row: number;
    field?: string;
    message: string;
  }>;
}

export interface BulkUpdateRequest {
  entity_type: string;
  ids: string[];
  updates: Record<string, any>;
}

export interface BulkDeleteRequest {
  entity_type: string;
  ids: string[];
}

// ============================================================================
// Webhook
// ============================================================================

export interface WebhookPayload {
  event: string;
  timestamp: string;
  data: any;
  signature: string;
}

export interface RegisterWebhookRequest {
  url: string;
  events: string[];
  secret: string;
  is_active: boolean;
}
