# Database Schema Documentation

This document provides comprehensive documentation of the DukaaOn ERP database schema.

## Table of Contents

1. [Overview](#overview)
2. [Core Tables](#core-tables)
3. [Inventory Management](#inventory-management)
4. [Purchase Management](#purchase-management)
5. [Sales Management](#sales-management)
6. [Financial Management](#financial-management)
7. [Manufacturing](#manufacturing)
8. [Human Resources](#human-resources)
9. [CRM](#crm)
10. [System Tables](#system-tables)
11. [Relationships](#relationships)
12. [Indexes](#indexes)
13. [Triggers](#triggers)
14. [Functions](#functions)

## Overview

### Database Information

- **Database**: PostgreSQL 15
- **Provider**: Supabase
- **Character Set**: UTF-8
- **Timezone**: UTC
- **Collation**: en_US.UTF-8

### Naming Conventions

- **Tables**: `snake_case` with `erp_` prefix for business tables
- **Columns**: `snake_case`
- **Primary Keys**: `id` (UUID)
- **Foreign Keys**: `{table}_id`
- **Timestamps**: `created_at`, `updated_at`
- **Soft Deletes**: `deleted_at`

### Common Columns

Most tables include these standard columns:

```sql
id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
created_at TIMESTAMPTZ DEFAULT NOW(),
updated_at TIMESTAMPTZ DEFAULT NOW(),
created_by UUID REFERENCES auth.users(id),
updated_by UUID REFERENCES auth.users(id)
```

## Core Tables

### profiles

User profile information extending Supabase Auth.

```sql
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR(255),
  phone_number VARCHAR(20),
  full_name VARCHAR(255),
  avatar_url TEXT,
  department_id UUID REFERENCES departments(id),
  employee_id UUID REFERENCES employees(id),
  is_active BOOLEAN DEFAULT true,
  last_login TIMESTAMPTZ,
  preferences JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_profiles_email ON profiles(email);
CREATE INDEX idx_profiles_phone ON profiles(phone_number);
CREATE INDEX idx_profiles_department ON profiles(department_id);
```

### roles

Role definitions for RBAC system.

```sql
CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  permissions JSONB DEFAULT '[]',
  is_system_role BOOLEAN DEFAULT false,
  company_id UUID REFERENCES companies(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_roles_code ON roles(code);
CREATE INDEX idx_roles_company ON roles(company_id);
```

### user_roles

Junction table for user-role assignments.

```sql
CREATE TABLE user_roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  role_id UUID REFERENCES roles(id) ON DELETE CASCADE,
  company_id UUID REFERENCES companies(id),
  assigned_at TIMESTAMPTZ DEFAULT NOW(),
  assigned_by UUID REFERENCES profiles(id),
  UNIQUE(user_id, role_id, company_id)
);

CREATE INDEX idx_user_roles_user ON user_roles(user_id);
CREATE INDEX idx_user_roles_role ON user_roles(role_id);
```

### companies

Multi-company support.

```sql
CREATE TABLE companies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  legal_name VARCHAR(255),
  registration_number VARCHAR(100),
  gst_number VARCHAR(20),
  pan_number VARCHAR(20),
  address_line1 VARCHAR(255),
  address_line2 VARCHAR(255),
  city VARCHAR(100),
  state VARCHAR(100),
  postal_code VARCHAR(20),
  country VARCHAR(100) DEFAULT 'India',
  phone VARCHAR(20),
  email VARCHAR(255),
  website VARCHAR(255),
  logo_url TEXT,
  fiscal_year_start INTEGER DEFAULT 4, -- April
  base_currency VARCHAR(3) DEFAULT 'INR',
  timezone VARCHAR(50) DEFAULT 'Asia/Kolkata',
  subscription_plan VARCHAR(50) DEFAULT 'free',
  subscription_status VARCHAR(20) DEFAULT 'active',
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_companies_name ON companies(name);
CREATE INDEX idx_companies_gst ON companies(gst_number);
```

### departments

Organizational departments.

```sql
CREATE TABLE departments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  parent_id UUID REFERENCES departments(id),
  manager_id UUID REFERENCES profiles(id),
  description TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, code)
);

CREATE INDEX idx_departments_company ON departments(company_id);
CREATE INDEX idx_departments_parent ON departments(parent_id);
```

## Inventory Management

### erp_products

Product master data.

```sql
CREATE TABLE erp_products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  sku VARCHAR(100) NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  category_id UUID REFERENCES product_categories(id),
  brand VARCHAR(100),
  unit_of_measure VARCHAR(20) DEFAULT 'pcs',
  cost_price DECIMAL(15,2),
  selling_price DECIMAL(15,2),
  mrp DECIMAL(15,2),
  tax_rate DECIMAL(5,2) DEFAULT 0,
  hsn_code VARCHAR(20),
  barcode VARCHAR(100),
  min_stock_level DECIMAL(15,3) DEFAULT 0,
  max_stock_level DECIMAL(15,3),
  reorder_point DECIMAL(15,3),
  reorder_quantity DECIMAL(15,3),
  lead_time_days INTEGER DEFAULT 0,
  tracking_method VARCHAR(20) DEFAULT 'none', -- none, batch, serial, expiry
  is_active BOOLEAN DEFAULT true,
  image_url TEXT,
  specifications JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id),
  updated_by UUID REFERENCES profiles(id),
  UNIQUE(company_id, sku)
);

CREATE INDEX idx_products_company ON erp_products(company_id);
CREATE INDEX idx_products_sku ON erp_products(sku);
CREATE INDEX idx_products_category ON erp_products(category_id);
CREATE INDEX idx_products_barcode ON erp_products(barcode);
CREATE INDEX idx_products_name ON erp_products USING gin(to_tsvector('english', name));
```

### product_categories

Product categorization.

```sql
CREATE TABLE product_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  parent_id UUID REFERENCES product_categories(id),
  description TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, code)
);

CREATE INDEX idx_categories_company ON product_categories(company_id);
CREATE INDEX idx_categories_parent ON product_categories(parent_id);
```

### warehouses

Warehouse/location master.

```sql
CREATE TABLE warehouses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  address_line1 VARCHAR(255),
  address_line2 VARCHAR(255),
  city VARCHAR(100),
  state VARCHAR(100),
  postal_code VARCHAR(20),
  country VARCHAR(100) DEFAULT 'India',
  manager_id UUID REFERENCES profiles(id),
  capacity DECIMAL(15,2),
  current_utilization DECIMAL(15,2) DEFAULT 0,
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, code)
);

CREATE INDEX idx_warehouses_company ON warehouses(company_id);
CREATE INDEX idx_warehouses_manager ON warehouses(manager_id);
```

### current_inventory

Real-time inventory balances.

```sql
CREATE TABLE current_inventory (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  product_id UUID REFERENCES erp_products(id) ON DELETE CASCADE,
  warehouse_id UUID REFERENCES warehouses(id) ON DELETE CASCADE,
  quantity DECIMAL(15,3) DEFAULT 0,
  reserved_quantity DECIMAL(15,3) DEFAULT 0,
  available_quantity DECIMAL(15,3) GENERATED ALWAYS AS (quantity - reserved_quantity) STORED,
  average_cost DECIMAL(15,2) DEFAULT 0,
  last_transaction_date TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, product_id, warehouse_id)
);

CREATE INDEX idx_inventory_company ON current_inventory(company_id);
CREATE INDEX idx_inventory_product ON current_inventory(product_id);
CREATE INDEX idx_inventory_warehouse ON current_inventory(warehouse_id);
CREATE INDEX idx_inventory_low_stock ON current_inventory(product_id) 
  WHERE available_quantity <= (SELECT reorder_point FROM erp_products WHERE id = product_id);
```

### inventory_transactions

All inventory movements.

```sql
CREATE TABLE inventory_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  product_id UUID REFERENCES erp_products(id),
  warehouse_id UUID REFERENCES warehouses(id),
  transaction_type VARCHAR(20) NOT NULL, -- in, out, transfer, adjustment
  quantity DECIMAL(15,3) NOT NULL,
  unit_cost DECIMAL(15,2),
  reference_type VARCHAR(50), -- purchase_order, sales_order, production_order, etc.
  reference_id UUID,
  batch_number VARCHAR(100),
  serial_number VARCHAR(100),
  expiry_date DATE,
  notes TEXT,
  transaction_date TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id)
);

CREATE INDEX idx_inv_trans_company ON inventory_transactions(company_id);
CREATE INDEX idx_inv_trans_product ON inventory_transactions(product_id);
CREATE INDEX idx_inv_trans_warehouse ON inventory_transactions(warehouse_id);
CREATE INDEX idx_inv_trans_reference ON inventory_transactions(reference_type, reference_id);
CREATE INDEX idx_inv_trans_date ON inventory_transactions(transaction_date);
```

### batch_tracking

Batch/lot number tracking.

```sql
CREATE TABLE batch_tracking (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  product_id UUID REFERENCES erp_products(id),
  warehouse_id UUID REFERENCES warehouses(id),
  batch_number VARCHAR(100) NOT NULL,
  quantity DECIMAL(15,3) DEFAULT 0,
  manufacturing_date DATE,
  expiry_date DATE,
  supplier_id UUID REFERENCES suppliers(id),
  purchase_order_id UUID REFERENCES purchase_orders(id),
  status VARCHAR(20) DEFAULT 'active', -- active, expired, quarantined
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, product_id, warehouse_id, batch_number)
);

CREATE INDEX idx_batch_company ON batch_tracking(company_id);
CREATE INDEX idx_batch_product ON batch_tracking(product_id);
CREATE INDEX idx_batch_expiry ON batch_tracking(expiry_date) WHERE status = 'active';
```

### serial_tracking

Serial number tracking.

```sql
CREATE TABLE serial_tracking (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  product_id UUID REFERENCES erp_products(id),
  warehouse_id UUID REFERENCES warehouses(id),
  serial_number VARCHAR(100) NOT NULL,
  status VARCHAR(20) DEFAULT 'in_stock', -- in_stock, sold, defective, returned
  purchase_order_id UUID REFERENCES purchase_orders(id),
  sales_order_id UUID REFERENCES sales_orders(id),
  warranty_expiry DATE,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, product_id, serial_number)
);

CREATE INDEX idx_serial_company ON serial_tracking(company_id);
CREATE INDEX idx_serial_product ON serial_tracking(product_id);
CREATE INDEX idx_serial_number ON serial_tracking(serial_number);
```

## Purchase Management

### suppliers

Supplier master data.

```sql
CREATE TABLE suppliers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  supplier_code VARCHAR(50) NOT NULL,
  name VARCHAR(255) NOT NULL,
  contact_person VARCHAR(100),
  email VARCHAR(255),
  phone VARCHAR(20),
  address_line1 VARCHAR(255),
  address_line2 VARCHAR(255),
  city VARCHAR(100),
  state VARCHAR(100),
  postal_code VARCHAR(20),
  country VARCHAR(100) DEFAULT 'India',
  gst_number VARCHAR(20),
  pan_number VARCHAR(20),
  payment_terms VARCHAR(100),
  credit_limit DECIMAL(15,2),
  rating DECIMAL(3,2), -- 0.00 to 5.00
  status VARCHAR(20) DEFAULT 'active', -- active, inactive, blacklisted
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id),
  UNIQUE(company_id, supplier_code)
);

CREATE INDEX idx_suppliers_company ON suppliers(company_id);
CREATE INDEX idx_suppliers_name ON suppliers USING gin(to_tsvector('english', name));
```

### purchase_orders

Purchase order header.

```sql
CREATE TABLE purchase_orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  po_number VARCHAR(50) NOT NULL,
  supplier_id UUID REFERENCES suppliers(id),
  warehouse_id UUID REFERENCES warehouses(id),
  order_date DATE NOT NULL,
  expected_delivery_date DATE,
  status VARCHAR(20) DEFAULT 'draft', -- draft, pending_approval, approved, sent, partial, received, cancelled
  subtotal DECIMAL(15,2) DEFAULT 0,
  discount_amount DECIMAL(15,2) DEFAULT 0,
  tax_amount DECIMAL(15,2) DEFAULT 0,
  total_amount DECIMAL(15,2) DEFAULT 0,
  payment_terms VARCHAR(100),
  notes TEXT,
  terms_and_conditions TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id),
  approved_by UUID REFERENCES profiles(id),
  approved_at TIMESTAMPTZ,
  UNIQUE(company_id, po_number)
);

CREATE INDEX idx_po_company ON purchase_orders(company_id);
CREATE INDEX idx_po_supplier ON purchase_orders(supplier_id);
CREATE INDEX idx_po_status ON purchase_orders(status);
CREATE INDEX idx_po_date ON purchase_orders(order_date);
```

### purchase_order_items

Purchase order line items.

```sql
CREATE TABLE purchase_order_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  purchase_order_id UUID REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES erp_products(id),
  quantity DECIMAL(15,3) NOT NULL,
  unit_price DECIMAL(15,2) NOT NULL,
  discount_percent DECIMAL(5,2) DEFAULT 0,
  discount_amount DECIMAL(15,2) DEFAULT 0,
  tax_rate DECIMAL(5,2) DEFAULT 0,
  tax_amount DECIMAL(15,2) DEFAULT 0,
  total_amount DECIMAL(15,2) DEFAULT 0,
  received_quantity DECIMAL(15,3) DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_po_items_po ON purchase_order_items(purchase_order_id);
CREATE INDEX idx_po_items_product ON purchase_order_items(product_id);
```

## Sales Management

### customers

Customer master data.

```sql
CREATE TABLE customers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  customer_code VARCHAR(50) NOT NULL,
  name VARCHAR(255) NOT NULL,
  customer_type VARCHAR(20) DEFAULT 'business', -- individual, business
  contact_person VARCHAR(100),
  email VARCHAR(255),
  phone VARCHAR(20),
  billing_address_line1 VARCHAR(255),
  billing_address_line2 VARCHAR(255),
  billing_city VARCHAR(100),
  billing_state VARCHAR(100),
  billing_postal_code VARCHAR(20),
  billing_country VARCHAR(100) DEFAULT 'India',
  shipping_address_line1 VARCHAR(255),
  shipping_address_line2 VARCHAR(255),
  shipping_city VARCHAR(100),
  shipping_state VARCHAR(100),
  shipping_postal_code VARCHAR(20),
  shipping_country VARCHAR(100) DEFAULT 'India',
  gst_number VARCHAR(20),
  pan_number VARCHAR(20),
  credit_limit DECIMAL(15,2),
  payment_terms VARCHAR(100),
  sales_rep_id UUID REFERENCES profiles(id),
  status VARCHAR(20) DEFAULT 'active', -- active, inactive, blocked
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id),
  UNIQUE(company_id, customer_code)
);

CREATE INDEX idx_customers_company ON customers(company_id);
CREATE INDEX idx_customers_name ON customers USING gin(to_tsvector('english', name));
CREATE INDEX idx_customers_sales_rep ON customers(sales_rep_id);
```

### quotations

Sales quotations.

```sql
CREATE TABLE quotations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  quotation_number VARCHAR(50) NOT NULL,
  customer_id UUID REFERENCES customers(id),
  quotation_date DATE NOT NULL,
  valid_until DATE,
  status VARCHAR(20) DEFAULT 'draft', -- draft, sent, accepted, rejected, expired
  subtotal DECIMAL(15,2) DEFAULT 0,
  discount_amount DECIMAL(15,2) DEFAULT 0,
  tax_amount DECIMAL(15,2) DEFAULT 0,
  total_amount DECIMAL(15,2) DEFAULT 0,
  notes TEXT,
  terms_and_conditions TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id),
  UNIQUE(company_id, quotation_number)
);

CREATE INDEX idx_quotations_company ON quotations(company_id);
CREATE INDEX idx_quotations_customer ON quotations(customer_id);
CREATE INDEX idx_quotations_status ON quotations(status);
```

### sales_orders

Sales order header.

```sql
CREATE TABLE sales_orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  so_number VARCHAR(50) NOT NULL,
  customer_id UUID REFERENCES customers(id),
  quotation_id UUID REFERENCES quotations(id),
  warehouse_id UUID REFERENCES warehouses(id),
  order_date DATE NOT NULL,
  delivery_date DATE,
  status VARCHAR(20) DEFAULT 'draft', -- draft, confirmed, picking, packed, shipped, delivered, cancelled
  payment_status VARCHAR(20) DEFAULT 'pending', -- pending, partial, paid
  subtotal DECIMAL(15,2) DEFAULT 0,
  discount_amount DECIMAL(15,2) DEFAULT 0,
  tax_amount DECIMAL(15,2) DEFAULT 0,
  shipping_charges DECIMAL(15,2) DEFAULT 0,
  total_amount DECIMAL(15,2) DEFAULT 0,
  paid_amount DECIMAL(15,2) DEFAULT 0,
  shipping_address TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id),
  UNIQUE(company_id, so_number)
);

CREATE INDEX idx_so_company ON sales_orders(company_id);
CREATE INDEX idx_so_customer ON sales_orders(customer_id);
CREATE INDEX idx_so_status ON sales_orders(status);
CREATE INDEX idx_so_date ON sales_orders(order_date);
```

## Financial Management

### chart_of_accounts

Chart of accounts.

```sql
CREATE TABLE chart_of_accounts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  account_code VARCHAR(50) NOT NULL,
  account_name VARCHAR(255) NOT NULL,
  account_type VARCHAR(20) NOT NULL, -- asset, liability, equity, revenue, expense
  parent_id UUID REFERENCES chart_of_accounts(id),
  is_active BOOLEAN DEFAULT true,
  is_system_account BOOLEAN DEFAULT false,
  balance DECIMAL(15,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, account_code)
);

CREATE INDEX idx_accounts_company ON chart_of_accounts(company_id);
CREATE INDEX idx_accounts_type ON chart_of_accounts(account_type);
CREATE INDEX idx_accounts_parent ON chart_of_accounts(parent_id);
```

### journal_entries

Journal entry header.

```sql
CREATE TABLE journal_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  entry_number VARCHAR(50) NOT NULL,
  entry_date DATE NOT NULL,
  reference VARCHAR(100),
  description TEXT,
  status VARCHAR(20) DEFAULT 'draft', -- draft, posted, cancelled
  total_debit DECIMAL(15,2) DEFAULT 0,
  total_credit DECIMAL(15,2) DEFAULT 0,
  posted_at TIMESTAMPTZ,
  posted_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id),
  UNIQUE(company_id, entry_number)
);

CREATE INDEX idx_je_company ON journal_entries(company_id);
CREATE INDEX idx_je_date ON journal_entries(entry_date);
CREATE INDEX idx_je_status ON journal_entries(status);
```

### journal_entry_lines

Journal entry line items.

```sql
CREATE TABLE journal_entry_lines (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  journal_entry_id UUID REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_id UUID REFERENCES chart_of_accounts(id),
  debit_amount DECIMAL(15,2) DEFAULT 0,
  credit_amount DECIMAL(15,2) DEFAULT 0,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_je_lines_entry ON journal_entry_lines(journal_entry_id);
CREATE INDEX idx_je_lines_account ON journal_entry_lines(account_id);
```

## Relationships

### Entity Relationship Diagram

```
companies (1) ──── (N) warehouses
companies (1) ──── (N) erp_products
companies (1) ──── (N) customers
companies (1) ──── (N) suppliers

erp_products (1) ──── (N) current_inventory
erp_products (1) ──── (N) inventory_transactions
erp_products (1) ──── (N) purchase_order_items
erp_products (1) ──── (N) sales_order_items

suppliers (1) ──── (N) purchase_orders
customers (1) ──── (N) sales_orders
customers (1) ──── (N) quotations

purchase_orders (1) ──── (N) purchase_order_items
sales_orders (1) ──── (N) sales_order_items
quotations (1) ──── (N) quotation_items
```

## Indexes

### Performance Indexes

Key indexes for query optimization:

1. **Foreign Key Indexes**: All foreign keys have indexes
2. **Search Indexes**: Full-text search on name fields
3. **Status Indexes**: Filtered indexes on status columns
4. **Date Indexes**: Indexes on date columns for reporting
5. **Composite Indexes**: Multi-column indexes for common queries

## Triggers

### Automatic Timestamp Updates

```sql
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to all tables with updated_at
CREATE TRIGGER update_products_updated_at
  BEFORE UPDATE ON erp_products
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
```

### Inventory Balance Updates

```sql
CREATE OR REPLACE FUNCTION update_inventory_balance()
RETURNS TRIGGER AS $$
BEGIN
  -- Update current_inventory when inventory_transactions change
  -- Implementation in sql/inventory_triggers.sql
END;
$$ LANGUAGE plpgsql;
```

## Functions

### Common Database Functions

See `sql/FUNCTIONS_REFERENCE.md` for complete list of database functions including:

- `get_available_inventory(product_id, warehouse_id)`
- `calculate_inventory_value(company_id)`
- `get_customer_balance(customer_id)`
- `generate_document_number(document_type, company_id)`

## Row Level Security

All tables implement RLS policies. Example:

```sql
-- Enable RLS
ALTER TABLE erp_products ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see products in their company
CREATE POLICY "Users can view products in their company"
ON erp_products FOR SELECT
USING (
  company_id IN (
    SELECT company_id 
    FROM user_companies 
    WHERE user_id = auth.uid()
  )
);
```

## Migrations

Database migrations are located in the `sql/` directory:

- `01_rbac_and_foundation_migration.sql` - Core tables
- `company_management_migration.sql` - Company tables
- `batch_serial_tracking_migration.sql` - Inventory tracking
- And more...

See `sql/README_MIGRATION.md` for migration execution order.

## Backup and Maintenance

### Backup Strategy

- **Automated Backups**: Daily via Supabase
- **Point-in-Time Recovery**: Available for last 7 days
- **Manual Backups**: Before major migrations

### Maintenance Tasks

- **Vacuum**: Weekly automated vacuum
- **Analyze**: Daily statistics update
- **Reindex**: Monthly index rebuild
- **Archive**: Quarterly data archival

## Performance Considerations

### Query Optimization

1. Use appropriate indexes
2. Avoid SELECT *
3. Use EXPLAIN ANALYZE for slow queries
4. Implement pagination for large result sets
5. Use materialized views for complex reports

### Connection Pooling

- **Max Connections**: 100
- **Pool Size**: 20
- **Idle Timeout**: 10 minutes

## References

- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
- [Supabase Database Guide](https://supabase.com/docs/guides/database)
- [SQL Migration Files](../../sql/)
