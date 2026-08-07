# Production Readiness Integration Guide

## Overview

This document ensures all production readiness features integrate seamlessly with your existing Supabase backend, database schema, and implemented services.

## Existing Infrastructure Audit

### ✅ Already Implemented

**Database Foundation:**
- Supabase PostgreSQL with RLS policies
- Multi-tenant architecture with company_id isolation
- Core tables: companies, profiles, products, customers, suppliers, invoices, orders
- RBAC system with roles and user_roles tables
- Batch/serial tracking tables
- Inventory management with current_inventory and transactions
- Chart of accounts and financial management
- Warehouse management
- Employee and department management

**Services Layer:**
- Product service with barcode support
- Customer and supplier management
- Invoice generation and management
- Sales order and purchase order workflows
- Inventory tracking with batch/serial support
- Warehouse operations
- RBAC and permission management
- Audit logging
- Notification system
- Document management
- Workflow engine
- Payment gateway integration (Razorpay, Paytm, PhonePe)
- WhatsApp Business API integration
- PWA with offline support
- Multi-language support (i18n)

**AI Services (Existing):**
- GST engine for tax calculations
- TDS compliance engine
- E-invoice and e-waybill generation
- Inventory intelligence
- Smart pricing engine
- Credit risk AI
- Fraud detection
- NLP engine for voice commands
- OCR capabilities (basic)


## Required Database Schema Extensions

### 1. Customer-Specific Pricing Tables

```sql
-- Extends existing customers table
ALTER TABLE customers ADD COLUMN IF NOT EXISTS customer_type VARCHAR(10) CHECK (customer_type IN ('B2B', 'B2C')) DEFAULT 'B2B';
ALTER TABLE customers ADD COLUMN IF NOT EXISTS price_list_id UUID REFERENCES price_lists(id);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS credit_days INTEGER DEFAULT 30;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS credit_limit_currency VARCHAR(3) DEFAULT 'INR';

-- New price lists table
CREATE TABLE IF NOT EXISTS price_lists (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  is_default BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(company_id, name)
);

-- Product prices per price list
CREATE TABLE IF NOT EXISTS product_prices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE CASCADE,
  price_list_id UUID NOT NULL REFERENCES price_lists(id) ON DELETE CASCADE,
  price DECIMAL(15,2) NOT NULL,
  min_quantity INTEGER DEFAULT 1,
  max_quantity INTEGER,
  effective_from DATE DEFAULT CURRENT_DATE,
  effective_to DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(product_id, price_list_id, min_quantity)
);

CREATE INDEX idx_product_prices_product ON product_prices(product_id);
CREATE INDEX idx_product_prices_price_list ON product_prices(price_list_id);
CREATE INDEX idx_product_prices_company ON product_prices(company_id);

-- Schemes table
CREATE TABLE IF NOT EXISTS schemes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  scheme_type VARCHAR(50) CHECK (scheme_type IN ('flat_discount', 'percentage', 'buy_x_get_y', 'volume_slab', 'value_slab')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN DEFAULT true,
  priority INTEGER DEFAULT 1,
  can_stack BOOLEAN DEFAULT false,
  rules JSONB NOT NULL DEFAULT '{}',
  applicable_products JSONB DEFAULT '[]',
  applicable_customers JSONB DEFAULT '[]',
  applicable_customer_types JSONB DEFAULT '[]',
  budget_limit DECIMAL(15,2),
  budget_used DECIMAL(15,2) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(company_id, code)
);

-- Scheme utilization tracking
CREATE TABLE IF NOT EXISTS scheme_utilization (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  scheme_id UUID NOT NULL REFERENCES schemes(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
  sales_order_id UUID REFERENCES sales_orders(id) ON DELETE SET NULL,
  customer_id UUID NOT NULL REFERENCES customers(id),
  discount_amount DECIMAL(15,2) NOT NULL,
  quantity_sold INTEGER,
  revenue_impact DECIMAL(15,2),
  margin_impact DECIMAL(15,2),
  applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_schemes_company ON schemes(company_id);
CREATE INDEX idx_schemes_active ON schemes(is_active, start_date, end_date);
CREATE INDEX idx_scheme_utilization_scheme ON scheme_utilization(scheme_id);
CREATE INDEX idx_scheme_utilization_customer ON scheme_utilization(customer_id);

### 2. State-wise Tax Rules Tables

```sql
-- State tax masters
CREATE TABLE IF NOT EXISTS state_tax_rules (
  state_code VARCHAR(2) PRIMARY KEY,
  state_name VARCHAR(100) NOT NULL,
  gst_state_code VARCHAR(2) NOT NULL,
  cess_applicable BOOLEAN DEFAULT false,
  cess_rate DECIMAL(5,2) DEFAULT 0,
  special_rules JSONB DEFAULT '{}',
  is_union_territory BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- HSN tax rates with history
CREATE TABLE IF NOT EXISTS hsn_tax_rates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  hsn_code VARCHAR(20) NOT NULL,
  description TEXT,
  cgst_rate DECIMAL(5,2) NOT NULL,
  sgst_rate DECIMAL(5,2) NOT NULL,
  igst_rate DECIMAL(5,2) NOT NULL,
  cess_rate DECIMAL(5,2) DEFAULT 0,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(hsn_code, effective_from)
);

CREATE INDEX idx_hsn_tax_rates_hsn ON hsn_tax_rates(hsn_code);
CREATE INDEX idx_hsn_tax_rates_active ON hsn_tax_rates(is_active, effective_from, effective_to);

-- Extend products table with HSN
ALTER TABLE erp_products ADD COLUMN IF NOT EXISTS hsn_code VARCHAR(20);
ALTER TABLE erp_products ADD COLUMN IF NOT EXISTS sac_code VARCHAR(20);
ALTER TABLE erp_products ADD COLUMN IF NOT EXISTS is_service BOOLEAN DEFAULT false;

-- Extend companies table with state
ALTER TABLE companies ADD COLUMN IF NOT EXISTS state_code VARCHAR(2) REFERENCES state_tax_rules(state_code);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS place_of_supply VARCHAR(2);

-- Extend customers table with state
ALTER TABLE customers ADD COLUMN IF NOT EXISTS state_code VARCHAR(2) REFERENCES state_tax_rules(state_code);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS place_of_supply VARCHAR(2);

### 3. E-Invoice & E-Waybill Tables

```sql
-- E-invoice details (extends invoices)
CREATE TABLE IF NOT EXISTS einvoice_details (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  irn VARCHAR(64) UNIQUE NOT NULL,
  ack_no VARCHAR(50),
  ack_date TIMESTAMP WITH TIME ZONE,
  signed_invoice TEXT,
  signed_qr_code TEXT,
  qr_code_image TEXT,
  status VARCHAR(20) CHECK (status IN ('generated', 'cancelled', 'failed')),
  error_message TEXT,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  cancelled_at TIMESTAMP WITH TIME ZONE,
  cancelled_reason TEXT,
  UNIQUE(invoice_id)
);

-- E-waybill details
CREATE TABLE IF NOT EXISTS ewaybill_details (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES invoices(id) ON DELETE CASCADE,
  ewaybill_no VARCHAR(20) UNIQUE NOT NULL,
  ewaybill_date TIMESTAMP WITH TIME ZONE NOT NULL,
  valid_upto TIMESTAMP WITH TIME ZONE NOT NULL,
  vehicle_no VARCHAR(20),
  transporter_id UUID REFERENCES suppliers(id),
  transporter_name VARCHAR(255),
  transport_mode VARCHAR(20) CHECK (transport_mode IN ('road', 'rail', 'air', 'ship')),
  distance_km INTEGER,
  part_a_status VARCHAR(20) DEFAULT 'generated',
  part_b_status VARCHAR(20) DEFAULT 'pending',
  status VARCHAR(20) CHECK (status IN ('active', 'cancelled', 'expired')),
  cancelled_at TIMESTAMP WITH TIME ZONE,
  cancelled_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_einvoice_invoice ON einvoice_details(invoice_id);
CREATE INDEX idx_einvoice_irn ON einvoice_details(irn);
CREATE INDEX idx_ewaybill_invoice ON ewaybill_details(invoice_id);
CREATE INDEX idx_ewaybill_no ON ewaybill_details(ewaybill_no);
CREATE INDEX idx_ewaybill_valid ON ewaybill_details(valid_upto);

### 4. CA Partner Portal Tables

```sql
-- CA partners
CREATE TABLE IF NOT EXISTS ca_partners (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  firm_name VARCHAR(255),
  pan VARCHAR(10) UNIQUE NOT NULL,
  membership_number VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  phone VARCHAR(20),
  address JSONB,
  specialization TEXT[],
  years_of_experience INTEGER,
  rating DECIMAL(3,2) DEFAULT 0,
  total_clients INTEGER DEFAULT 0,
  is_verified BOOLEAN DEFAULT false,
  verification_documents JSONB,
  dsc_details JSONB,
  status VARCHAR(20) CHECK (status IN ('pending', 'active', 'suspended', 'inactive')) DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Client-CA assignments
CREATE TABLE IF NOT EXISTS client_ca_assignments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  client_company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  ca_id UUID NOT NULL REFERENCES ca_partners(id) ON DELETE CASCADE,
  service_types TEXT[] NOT NULL, -- ['gst_filing', 'tds_filing', 'audit', 'advisory']
  fee_structure JSONB NOT NULL,
  contract_start_date DATE NOT NULL,
  contract_end_date DATE,
  is_active BOOLEAN DEFAULT true,
  assigned_by UUID REFERENCES auth.users(id),
  assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(client_company_id, ca_id)
);

-- GST filing tasks
CREATE TABLE IF NOT EXISTS gst_filing_tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  ca_id UUID REFERENCES ca_partners(id),
  return_type VARCHAR(20) NOT NULL, -- 'GSTR1', 'GSTR3B', 'GSTR9', etc.
  period VARCHAR(10) NOT NULL, -- 'Jan-2024', 'Q1-2024', 'FY2023-24'
  financial_year VARCHAR(10) NOT NULL,
  status VARCHAR(20) CHECK (status IN ('draft', 'under_review', 'approved', 'filed', 'rejected')) DEFAULT 'draft',
  prepared_data JSONB,
  ca_comments TEXT,
  client_comments TEXT,
  filed_date TIMESTAMP WITH TIME ZONE,
  ack_number VARCHAR(50),
  filing_reference VARCHAR(100),
  due_date DATE NOT NULL,
  late_fee DECIMAL(10,2) DEFAULT 0,
  interest DECIMAL(10,2) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(company_id, return_type, period)
);

CREATE INDEX idx_ca_partners_status ON ca_partners(status, is_verified);
CREATE INDEX idx_client_ca_company ON client_ca_assignments(client_company_id);
CREATE INDEX idx_client_ca_ca ON client_ca_assignments(ca_id);
CREATE INDEX idx_gst_filing_company ON gst_filing_tasks(company_id);
CREATE INDEX idx_gst_filing_ca ON gst_filing_tasks(ca_id);
CREATE INDEX idx_gst_filing_status ON gst_filing_tasks(status, due_date);

### 5. AI Automation Tables

```sql
-- AI document processing (integrates with existing document management)
CREATE TABLE IF NOT EXISTS ai_documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  file_name VARCHAR(255) NOT NULL,
  file_type VARCHAR(50) CHECK (file_type IN ('invoice', 'receipt', 'bank_statement', 'gst_return', 'purchase_order')),
  file_url TEXT NOT NULL,
  file_size INTEGER,
  mime_type VARCHAR(100),
  upload_source VARCHAR(50) DEFAULT 'manual',
  processing_status VARCHAR(50) CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed')) DEFAULT 'pending',
  ocr_confidence DECIMAL(5,4),
  extracted_data JSONB,
  validation_status VARCHAR(50) CHECK (validation_status IN ('pending', 'validated', 'needs_review')) DEFAULT 'pending',
  validation_notes TEXT,
  linked_invoice_id UUID REFERENCES invoices(id),
  linked_purchase_order_id UUID REFERENCES purchase_orders(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- OCR field extractions with confidence
CREATE TABLE IF NOT EXISTS ai_ocr_extractions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES ai_documents(id) ON DELETE CASCADE,
  field_name VARCHAR(100) NOT NULL,
  extracted_value TEXT,
  confidence_score DECIMAL(5,4),
  bounding_box JSONB,
  is_validated BOOLEAN DEFAULT false,
  corrected_value TEXT,
  correction_user_id UUID REFERENCES auth.users(id),
  correction_timestamp TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Bank reconciliation
CREATE TABLE IF NOT EXISTS ai_bank_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  bank_account VARCHAR(100),
  transaction_date DATE NOT NULL,
  description TEXT NOT NULL,
  debit_amount DECIMAL(15,2),
  credit_amount DECIMAL(15,2),
  balance DECIMAL(15,2),
  reference_number VARCHAR(100),
  transaction_type VARCHAR(50),
  raw_data JSONB,
  reconciliation_status VARCHAR(50) CHECK (reconciliation_status IN ('unmatched', 'matched', 'partially_matched', 'disputed')) DEFAULT 'unmatched',
  matched_invoice_id UUID REFERENCES invoices(id),
  matched_payment_id UUID,
  match_confidence DECIMAL(5,4),
  matched_by VARCHAR(20) CHECK (matched_by IN ('ai', 'manual')),
  matched_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_ai_documents_company ON ai_documents(company_id);
CREATE INDEX idx_ai_documents_status ON ai_documents(processing_status);
CREATE INDEX idx_ai_documents_type ON ai_documents(file_type);
CREATE INDEX idx_ai_ocr_document ON ai_ocr_extractions(document_id);
CREATE INDEX idx_ai_bank_company ON ai_bank_transactions(company_id);
CREATE INDEX idx_ai_bank_status ON ai_bank_transactions(reconciliation_status);
CREATE INDEX idx_ai_bank_date ON ai_bank_transactions(transaction_date);

-- AI demand forecasting
CREATE TABLE IF NOT EXISTS ai_demand_forecasts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE CASCADE,
  warehouse_id UUID REFERENCES warehouses(id),
  forecast_date DATE NOT NULL,
  forecast_period VARCHAR(20) CHECK (forecast_period IN ('daily', 'weekly', 'monthly')),
  predicted_demand DECIMAL(10,2) NOT NULL,
  confidence_interval_lower DECIMAL(10,2),
  confidence_interval_upper DECIMAL(10,2),
  confidence_score DECIMAL(5,4),
  actual_demand DECIMAL(10,2),
  forecast_accuracy DECIMAL(5,4),
  factors JSONB, -- seasonality, promotions, trends
  model_version VARCHAR(50),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(product_id, warehouse_id, forecast_date, forecast_period)
);

-- AI anomaly detection
CREATE TABLE IF NOT EXISTS ai_anomalies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  anomaly_type VARCHAR(50) CHECK (anomaly_type IN ('duplicate_invoice', 'suspicious_gstin', 'unusual_returns', 'round_number_pattern', 'employee_behavior', 'inventory_shrinkage', 'pricing_anomaly')),
  severity VARCHAR(20) CHECK (severity IN ('low', 'medium', 'high', 'critical')) DEFAULT 'medium',
  description TEXT NOT NULL,
  affected_entity_type VARCHAR(50),
  affected_entity_id UUID,
  detection_score DECIMAL(5,4),
  evidence JSONB,
  status VARCHAR(20) CHECK (status IN ('detected', 'investigating', 'resolved', 'false_positive')) DEFAULT 'detected',
  assigned_to UUID REFERENCES auth.users(id),
  resolution_notes TEXT,
  detected_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  resolved_at TIMESTAMP WITH TIME ZONE
);

-- AI model performance tracking
CREATE TABLE IF NOT EXISTS ai_model_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  model_name VARCHAR(100) NOT NULL,
  model_version VARCHAR(50) NOT NULL,
  metric_type VARCHAR(50) NOT NULL, -- 'accuracy', 'precision', 'recall', 'f1_score', 'mape'
  metric_value DECIMAL(10,6) NOT NULL,
  dataset_size INTEGER,
  evaluation_date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_ai_forecasts_product ON ai_demand_forecasts(product_id, forecast_date);
CREATE INDEX idx_ai_forecasts_warehouse ON ai_demand_forecasts(warehouse_id);
CREATE INDEX idx_ai_anomalies_company ON ai_anomalies(company_id);
CREATE INDEX idx_ai_anomalies_type ON ai_anomalies(anomaly_type, severity);
CREATE INDEX idx_ai_anomalies_status ON ai_anomalies(status);
CREATE INDEX idx_ai_model_metrics_name ON ai_model_metrics(model_name, model_version);

```

## Service Integration Points

### 1. Pricing Engine Integration

**Integrates with:**
- Existing `product.ts` service
- Existing `sales-order.ts` service
- Existing `invoice.ts` service

**New Service:** `lib/services/pricing-engine.ts`

```typescript
import { supabase } from '@/lib/supabase';
import { Database } from '@/types/database';

export class PricingEngine {
  // Get customer-specific price
  async getCustomerPrice(customerId: string, productId: string, quantity: number) {
    // 1. Check customer's assigned price list
    const { data: customer } = await supabase
      .from('customers')
      .select('price_list_id')
      .eq('id', customerId)
      .single();
    
    // 2. Get price from price list or default
    const { data: price } = await supabase
      .from('product_prices')
      .select('*')
      .eq('product_id', productId)
      .eq('price_list_id', customer?.price_list_id || 'default')
      .lte('min_quantity', quantity)
      .order('min_quantity', { ascending: false })
      .limit(1)
      .single();
    
    return price;
  }
  
  // Apply schemes to line items
  async applySchemes(lineItems: LineItem[], customerId: string) {
    // Fetch active schemes applicable to customer
    // Calculate discounts based on scheme rules
    // Return scheme results with discount breakdown
  }
}
```

### 2. Tax Engine Integration

**Integrates with:**
- Existing `tax.ts` service
- Existing `gst-engine.ts` AI service
- Existing `invoice.ts` service

**Enhanced Service:** `lib/services/tax-engine.ts`

```typescript
export class TaxEngine {
  // Determine supply type based on state codes
  determineSupplyType(sellerState: string, buyerState: string): 'intrastate' | 'interstate' {
    return sellerState === buyerState ? 'intrastate' : 'interstate';
  }
  
  // Calculate tax with state-specific rules
  async calculateTax(invoice: InvoiceData) {
    const supplyType = this.determineSupplyType(
      invoice.sellerState,
      invoice.buyerState
    );
    
    // Get HSN tax rates from database
    const { data: taxRates } = await supabase
      .from('hsn_tax_rates')
      .select('*')
      .eq('hsn_code', invoice.hsnCode)
      .eq('is_active', true)
      .lte('effective_from', new Date())
      .order('effective_from', { ascending: false })
      .limit(1)
      .single();
    
    // Calculate CGST/SGST or IGST based on supply type
    // Apply cess if applicable
    // Return tax breakup
  }
}
```


### 3. E-Invoice Service Integration

**Integrates with:**
- Existing `einvoice-generator.ts` AI service
- Existing `eway-bill-generator.ts` AI service
- Existing `invoice.ts` service

**Enhanced Service:** `lib/services/einvoice-service.ts`

```typescript
export class EInvoiceService {
  private gspConnector: GSPConnector;
  
  async generateEInvoice(invoice: Invoice) {
    // 1. Check if invoice qualifies for e-invoice
    if (!this.requiresEInvoice(invoice)) {
      return null;
    }
    
    // 2. Prepare payload in GST format
    const payload = this.prepareEInvoicePayload(invoice);
    
    // 3. Call GSP API
    const result = await this.gspConnector.generateIRN(payload);
    
    // 4. Store e-invoice details in database
    await supabase.from('einvoice_details').insert({
      company_id: invoice.company_id,
      invoice_id: invoice.id,
      irn: result.irn,
      ack_no: result.ackNo,
      ack_date: result.ackDate,
      signed_invoice: result.signedInvoice,
      signed_qr_code: result.qrCode,
      status: 'generated'
    });
    
    return result;
  }
  
  private requiresEInvoice(invoice: Invoice): boolean {
    // Check B2B, threshold, etc.
    return invoice.customer_type === 'B2B' && 
           invoice.total_amount >= 1000000; // ₹10 lakh
  }
}
```

### 4. Payment Gateway Integration

**Integrates with:**
- Existing payment gateway services (Razorpay, Paytm, PhonePe)
- Existing `invoice.ts` service

**Enhanced Service:** `lib/services/payment-reconciliation.ts`

```typescript
export class PaymentReconciliation {
  async reconcilePayment(gatewayPayment: GatewayPayment) {
    // 1. Find matching invoice by reference
    const { data: invoice } = await supabase
      .from('invoices')
      .select('*')
      .eq('invoice_number', gatewayPayment.reference)
      .single();
    
    // 2. Update invoice payment status
    if (invoice) {
      await supabase
        .from('invoices')
        .update({
          payment_status: 'paid',
          paid_amount: gatewayPayment.amount,
          paid_date: gatewayPayment.date
        })
        .eq('id', invoice.id);
    }
    
    // 3. Record payment transaction
    // 4. Send confirmation via WhatsApp
  }
}
```


### 5. AI OCR Service Integration

**Integrates with:**
- Existing document management service
- Existing `invoice.ts` service
- New AI document processing tables

**New Service:** `lib/services/ai/ocr-service.ts`

```typescript
export class OCRService {
  private ocrProvider: 'gcp' | 'azure' | 'aws';
  
  async processInvoiceImage(file: File, companyId: string, userId: string) {
    // 1. Upload to storage
    const fileUrl = await this.uploadToStorage(file);
    
    // 2. Create AI document record
    const { data: document } = await supabase
      .from('ai_documents')
      .insert({
        company_id: companyId,
        user_id: userId,
        file_name: file.name,
        file_type: 'invoice',
        file_url: fileUrl,
        processing_status: 'processing'
      })
      .select()
      .single();
    
    // 3. Call OCR API
    const extractedData = await this.callOCRAPI(fileUrl);
    
    // 4. Store extracted fields
    for (const field of extractedData.fields) {
      await supabase.from('ai_ocr_extractions').insert({
        document_id: document.id,
        field_name: field.name,
        extracted_value: field.value,
        confidence_score: field.confidence,
        bounding_box: field.boundingBox
      });
    }
    
    // 5. Update document status
    await supabase
      .from('ai_documents')
      .update({
        processing_status: 'completed',
        extracted_data: extractedData,
        ocr_confidence: extractedData.averageConfidence
      })
      .eq('id', document.id);
    
    return extractedData;
  }
  
  async createInvoiceFromOCR(documentId: string) {
    // Fetch extracted data
    // Map to invoice structure
    // Create invoice in database
    // Link document to invoice
  }
}
```

### 6. AI Bank Reconciliation Integration

**Integrates with:**
- Existing `bank-reconciliation.ts` service
- Existing `invoice.ts` service
- New AI bank transactions table

**New Service:** `lib/services/ai/bank-reconciliation-ai.ts`

```typescript
export class BankReconciliationAI {
  async importBankStatement(file: File, companyId: string) {
    // 1. Parse bank statement (CSV/PDF/Excel)
    const transactions = await this.parseBankStatement(file);
    
    // 2. Store in ai_bank_transactions
    for (const txn of transactions) {
      await supabase.from('ai_bank_transactions').insert({
        company_id: companyId,
        transaction_date: txn.date,
        description: txn.description,
        debit_amount: txn.debit,
        credit_amount: txn.credit,
        reference_number: txn.reference,
        raw_data: txn
      });
    }
    
    // 3. Auto-match transactions
    await this.autoMatchTransactions(companyId);
  }
  
  async autoMatchTransactions(companyId: string) {
    // Fetch unmatched bank transactions
    const { data: bankTxns } = await supabase
      .from('ai_bank_transactions')
      .select('*')
      .eq('company_id', companyId)
      .eq('reconciliation_status', 'unmatched');
    
    // Fetch unpaid invoices
    const { data: invoices } = await supabase
      .from('invoices')
      .select('*')
      .eq('company_id', companyId)
      .eq('payment_status', 'pending');
    
    // Fuzzy match using amount, date, vendor name
    for (const txn of bankTxns) {
      const match = this.findBestMatch(txn, invoices);
      if (match.confidence > 0.85) {
        await this.recordMatch(txn, match.invoice, match.confidence);
      }
    }
  }
}
```


## Database Type Extensions

Update `types/database.ts` to include new tables:

```typescript
// Add to Database interface
export interface Database {
  public: {
    Tables: {
      // ... existing tables ...
      
      price_lists: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          description: string | null;
          effective_from: string;
          effective_to: string | null;
          is_default: boolean;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: { /* ... */ };
        Update: { /* ... */ };
      };
      
      product_prices: {
        Row: {
          id: string;
          company_id: string;
          product_id: string;
          price_list_id: string;
          price: number;
          min_quantity: number;
          max_quantity: number | null;
          effective_from: string;
          effective_to: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: { /* ... */ };
        Update: { /* ... */ };
      };
      
      schemes: {
        Row: {
          id: string;
          company_id: string;
          code: string;
          name: string;
          description: string | null;
          scheme_type: 'flat_discount' | 'percentage' | 'buy_x_get_y' | 'volume_slab' | 'value_slab';
          start_date: string;
          end_date: string;
          is_active: boolean;
          priority: number;
          can_stack: boolean;
          rules: any;
          applicable_products: any;
          applicable_customers: any;
          applicable_customer_types: any;
          budget_limit: number | null;
          budget_used: number;
          created_at: string;
          updated_at: string;
        };
        Insert: { /* ... */ };
        Update: { /* ... */ };
      };
      
      // Add all other new tables...
    };
  };
}
```

## API Route Integration

### New API Routes to Create

1. **Pricing APIs:**
   - `app/api/pricing/customer-price/route.ts` - Get customer-specific price
   - `app/api/pricing/schemes/route.ts` - Manage schemes
   - `app/api/pricing/schemes/[id]/simulate/route.ts` - Simulate scheme impact

2. **E-Invoice APIs:**
   - `app/api/einvoice/generate/route.ts` - Generate e-invoice
   - `app/api/einvoice/cancel/route.ts` - Cancel e-invoice
   - `app/api/ewaybill/generate/route.ts` - Generate e-waybill
   - `app/api/ewaybill/update-vehicle/route.ts` - Update Part-B

3. **CA Portal APIs:**
   - `app/api/ca/clients/route.ts` - CA's client list
   - `app/api/ca/filing-tasks/route.ts` - Filing tasks
   - `app/api/ca/filing-tasks/[id]/review/route.ts` - Review and approve

4. **AI APIs:**
   - `app/api/ai/ocr/process/route.ts` - Process document OCR
   - `app/api/ai/reconciliation/bank/route.ts` - Bank reconciliation
   - `app/api/ai/forecasting/demand/route.ts` - Demand forecasting
   - `app/api/ai/anomalies/detect/route.ts` - Anomaly detection
   - `app/api/ai/assistant/query/route.ts` - Conversational AI


## Migration Strategy

### Phase 1: Database Schema Migration

```bash
# Run the production readiness migration
psql $DATABASE_URL -f sql/production_readiness_migration.sql
```

Create `sql/production_readiness_migration.sql` with all the schema changes above.

### Phase 2: Data Migration

1. **Migrate existing customers to B2B/B2C:**
```sql
UPDATE customers 
SET customer_type = CASE 
  WHEN gstin IS NOT NULL AND gstin != '' THEN 'B2B'
  ELSE 'B2C'
END;
```

2. **Create default price lists:**
```sql
INSERT INTO price_lists (company_id, name, is_default, is_active)
SELECT id, 'Default Price List', true, true
FROM companies;
```

3. **Migrate product prices:**
```sql
INSERT INTO product_prices (company_id, product_id, price_list_id, price)
SELECT 
  p.company_id,
  p.id,
  pl.id,
  p.selling_price
FROM erp_products p
JOIN price_lists pl ON pl.company_id = p.company_id AND pl.is_default = true;
```

4. **Populate state tax rules:**
```sql
-- Insert all Indian states with GST codes
INSERT INTO state_tax_rules (state_code, state_name, gst_state_code) VALUES
('AN', 'Andaman and Nicobar Islands', '35'),
('AP', 'Andhra Pradesh', '37'),
-- ... all 36 states/UTs
```

### Phase 3: Service Layer Integration

1. **Update existing services to use new tables**
2. **Create new service classes**
3. **Add API routes**
4. **Update frontend components**

### Phase 4: Testing

1. **Unit tests for new services**
2. **Integration tests for workflows**
3. **E2E tests for critical paths**
4. **Load testing for performance**

## RLS Policy Updates

Add RLS policies for all new tables:

```sql
-- Price lists
CREATE POLICY "Users can view company price lists" ON price_lists
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM user_roles 
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

-- Similar policies for all new tables
```

## Monitoring & Observability

### Key Metrics to Track

1. **OCR Performance:**
   - Average confidence score
   - Processing time per document
   - Manual correction rate

2. **Reconciliation:**
   - Auto-match percentage
   - Time saved vs manual
   - Exception rate

3. **E-Invoice:**
   - Generation success rate
   - API response time
   - Error rate by type

4. **Pricing:**
   - Scheme utilization rate
   - Discount impact on margin
   - Price list coverage

### Logging Strategy

```typescript
// Add structured logging
import { logger } from '@/lib/logger';

logger.info('OCR processing started', {
  documentId,
  fileType,
  fileSize,
  companyId
});

logger.error('E-invoice generation failed', {
  invoiceId,
  error: error.message,
  gspResponse
});
```


## Frontend Integration

### Component Updates

1. **Invoice Form Enhancement:**
```typescript
// components/finance/InvoiceForm.tsx
// Add customer type selection (B2B/B2C)
// Show/hide GSTIN field based on type
// Auto-apply customer price list
// Show applicable schemes
// Generate e-invoice button for B2B
```

2. **Product Form Enhancement:**
```typescript
// components/products/ProductForm.tsx
// Add HSN code field
// Add price list management
// Show pricing tiers
```

3. **New Components:**
```typescript
// components/pricing/PriceListManager.tsx
// components/pricing/SchemeBuilder.tsx
// components/ca/FilingTaskList.tsx
// components/ai/OCRDocumentUpload.tsx
// components/ai/BankReconciliationDashboard.tsx
// components/ai/DemandForecastChart.tsx
```

### Hooks Integration

```typescript
// hooks/usePricing.ts
export function usePricing() {
  const getCustomerPrice = async (customerId, productId, quantity) => {
    const response = await fetch('/api/pricing/customer-price', {
      method: 'POST',
      body: JSON.stringify({ customerId, productId, quantity })
    });
    return response.json();
  };
  
  return { getCustomerPrice };
}

// hooks/useEInvoice.ts
export function useEInvoice() {
  const generateEInvoice = async (invoiceId) => {
    const response = await fetch('/api/einvoice/generate', {
      method: 'POST',
      body: JSON.stringify({ invoiceId })
    });
    return response.json();
  };
  
  return { generateEInvoice };
}
```

## Environment Variables

Add to `.env.local`:

```bash
# GSP API Configuration
GSP_API_URL=https://gsp.adaequare.com
GSP_USERNAME=your_username
GSP_PASSWORD=your_password
GSP_GSTIN=your_gstin

# AI Service Configuration
OCR_PROVIDER=gcp # or 'azure', 'aws'
GCP_PROJECT_ID=your_project_id
GCP_CREDENTIALS=path_to_credentials.json

# Azure Form Recognizer
AZURE_FORM_RECOGNIZER_ENDPOINT=https://your-resource.cognitiveservices.azure.com/
AZURE_FORM_RECOGNIZER_KEY=your_key

# AWS Textract
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_key
AWS_SECRET_ACCESS_KEY=your_secret

# AI Model Configuration
AI_MODEL_ENDPOINT=http://localhost:8000
AI_MODEL_API_KEY=your_api_key

# Feature Flags
ENABLE_AI_OCR=true
ENABLE_AI_RECONCILIATION=true
ENABLE_AI_FORECASTING=true
ENABLE_EINVOICE=true
ENABLE_CA_PORTAL=true
```

## Testing Checklist

### Unit Tests
- [ ] Pricing engine calculations
- [ ] Tax calculations for all states
- [ ] Scheme application logic
- [ ] OCR data extraction
- [ ] Bank transaction matching
- [ ] Demand forecasting algorithms

### Integration Tests
- [ ] E-invoice generation flow
- [ ] E-waybill generation flow
- [ ] Payment reconciliation
- [ ] GST filing workflow
- [ ] CA approval workflow

### E2E Tests
- [ ] Create B2B invoice with e-invoice
- [ ] Create B2C invoice without e-invoice
- [ ] Apply customer-specific pricing
- [ ] Apply and track schemes
- [ ] Upload and process invoice via OCR
- [ ] Reconcile bank statement
- [ ] CA reviews and files GST return


## Deployment Checklist

### Pre-Deployment
- [ ] Run database migrations on staging
- [ ] Test all new APIs on staging
- [ ] Verify RLS policies work correctly
- [ ] Load test with production-like data
- [ ] Security audit of new endpoints
- [ ] Performance benchmarking

### Deployment
- [ ] Backup production database
- [ ] Run migrations on production
- [ ] Deploy new services
- [ ] Update environment variables
- [ ] Verify health checks pass
- [ ] Monitor error rates

### Post-Deployment
- [ ] Verify critical workflows work
- [ ] Monitor performance metrics
- [ ] Check error logs
- [ ] Validate data integrity
- [ ] User acceptance testing
- [ ] Rollback plan ready

## Rollback Plan

If issues are detected:

1. **Database Rollback:**
```sql
-- Revert schema changes
DROP TABLE IF EXISTS ai_anomalies CASCADE;
DROP TABLE IF EXISTS ai_demand_forecasts CASCADE;
-- ... drop all new tables in reverse order
```

2. **Service Rollback:**
```bash
# Revert to previous deployment
git revert <commit-hash>
npm run deploy
```

3. **Data Recovery:**
```bash
# Restore from backup
pg_restore -d $DATABASE_URL backup.dump
```

## Support & Maintenance

### Monitoring Dashboards

1. **OCR Dashboard:**
   - Documents processed per day
   - Average confidence score
   - Manual correction rate
   - Processing time trends

2. **Reconciliation Dashboard:**
   - Auto-match percentage
   - Unmatched transactions
   - Exception trends
   - Time saved metrics

3. **E-Invoice Dashboard:**
   - Generation success rate
   - API response times
   - Error distribution
   - Daily volume

4. **AI Performance Dashboard:**
   - Model accuracy trends
   - Prediction confidence
   - Anomaly detection rate
   - User feedback scores

### Alert Configuration

```typescript
const alerts = {
  critical: {
    ocrFailureRate: '>10% for 15 minutes',
    einvoiceAPIDown: 'immediate',
    databaseConnectionLost: 'immediate',
    aiModelAccuracyDrop: '<80% for 1 hour'
  },
  warning: {
    reconciliationRate: '<75% for 1 day',
    ocrConfidence: '<85% average for 1 day',
    schemeUtilization: '<20% for active schemes',
    forecastAccuracy: 'MAPE >40% for 3 days'
  }
};
```

## Documentation Updates

Update the following documentation:

1. **User Guides:**
   - How to set up customer-specific pricing
   - How to create and manage schemes
   - How to use OCR for invoice entry
   - How to reconcile bank statements
   - How to work with CA portal

2. **API Documentation:**
   - New pricing endpoints
   - E-invoice/e-waybill endpoints
   - AI service endpoints
   - CA portal endpoints

3. **Developer Guides:**
   - Database schema changes
   - Service integration patterns
   - Testing strategies
   - Deployment procedures

## Success Metrics

Track these KPIs to measure success:

1. **Operational Efficiency:**
   - Time to create invoice: Target <2 minutes (from 5 minutes)
   - Bank reconciliation time: Target <30 minutes (from 4 hours)
   - GST filing preparation: Target <2 hours (from 2 days)

2. **Accuracy:**
   - OCR accuracy: Target >95%
   - Auto-match rate: Target >85%
   - Forecast accuracy: Target MAPE <30%

3. **Business Impact:**
   - Scheme ROI: Track incremental revenue vs discount cost
   - Stockout reduction: Target 30% reduction
   - Compliance score: Target 100% on-time filing

4. **User Adoption:**
   - % of invoices using OCR: Target >60%
   - % of transactions auto-reconciled: Target >80%
   - CA portal active users: Target 50+ CAs in 6 months

## Conclusion

This integration guide ensures all production readiness features work seamlessly with your existing Supabase backend. The phased approach allows for incremental rollout with minimal risk, while comprehensive testing and monitoring ensure reliability.

**Next Steps:**
1. Review and approve this integration plan
2. Create detailed task breakdown in tasks.md
3. Begin Phase 1: Database schema migration
4. Implement services incrementally
5. Test thoroughly before production deployment

