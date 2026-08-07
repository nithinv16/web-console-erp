-- Accounts Receivable Migration
-- Creates tables for customer invoices, payments, and related functionality
-- Requirements: 8.1, 20.3

-- Customer Invoices Table
CREATE TABLE IF NOT EXISTS customer_invoices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    invoice_number VARCHAR(50) NOT NULL,
    customer_id UUID NOT NULL REFERENCES customers(id),
    customer_name VARCHAR(255),
    sales_order_id UUID REFERENCES sales_orders(id),
    invoice_date DATE NOT NULL,
    due_date DATE NOT NULL,
    subtotal DECIMAL(15, 2) NOT NULL DEFAULT 0,
    tax_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    discount_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    total_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    paid_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    balance_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'partial', 'paid', 'overdue', 'cancelled')),
    payment_terms TEXT,
    notes TEXT,
    created_by UUID NOT NULL REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(company_id, invoice_number)
);

-- Customer Invoice Items Table
CREATE TABLE IF NOT EXISTS customer_invoice_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    invoice_id UUID NOT NULL REFERENCES customer_invoices(id) ON DELETE CASCADE,
    product_id UUID REFERENCES erp_products(id),
    description TEXT NOT NULL,
    quantity DECIMAL(15, 3) NOT NULL,
    unit_price DECIMAL(15, 2) NOT NULL,
    discount_percentage DECIMAL(5, 2) NOT NULL DEFAULT 0,
    discount_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 0,
    tax_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    total_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Payments Table (for both payables and receivables)
CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    payment_number VARCHAR(50) NOT NULL,
    payment_type VARCHAR(20) NOT NULL CHECK (payment_type IN ('payment', 'receipt')),
    party_type VARCHAR(20) NOT NULL CHECK (party_type IN ('supplier', 'customer')),
    party_id UUID NOT NULL,
    payment_date DATE NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    payment_method VARCHAR(50) NOT NULL,
    reference_number VARCHAR(100),
    bank_account_id UUID,
    notes TEXT,
    created_by UUID NOT NULL REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(company_id, payment_number)
);

-- Payment Allocations Table
CREATE TABLE IF NOT EXISTS payment_allocations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
    invoice_id UUID NOT NULL,
    invoice_type VARCHAR(30) NOT NULL CHECK (invoice_type IN ('supplier_invoice', 'customer_invoice')),
    allocated_amount DECIMAL(15, 2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Supplier Invoices Table (for accounts payable)
CREATE TABLE IF NOT EXISTS supplier_invoices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    invoice_number VARCHAR(50) NOT NULL,
    supplier_id UUID NOT NULL REFERENCES suppliers(id),
    supplier_name VARCHAR(255),
    purchase_order_id UUID REFERENCES purchase_orders(id),
    invoice_date DATE NOT NULL,
    due_date DATE NOT NULL,
    subtotal DECIMAL(15, 2) NOT NULL DEFAULT 0,
    tax_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    total_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    paid_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    balance_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'partial', 'paid', 'overdue', 'cancelled')),
    payment_terms TEXT,
    notes TEXT,
    created_by UUID NOT NULL REFERENCES auth.users(id),
    approved_by UUID REFERENCES auth.users(id),
    approved_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(company_id, invoice_number)
);

-- Supplier Invoice Items Table
CREATE TABLE IF NOT EXISTS supplier_invoice_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    invoice_id UUID NOT NULL REFERENCES supplier_invoices(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    quantity DECIMAL(15, 3) NOT NULL,
    unit_price DECIMAL(15, 2) NOT NULL,
    tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 0,
    tax_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    total_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_customer_invoices_company_id ON customer_invoices(company_id);
CREATE INDEX IF NOT EXISTS idx_customer_invoices_customer_id ON customer_invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_invoices_sales_order_id ON customer_invoices(sales_order_id);
CREATE INDEX IF NOT EXISTS idx_customer_invoices_status ON customer_invoices(status);
CREATE INDEX IF NOT EXISTS idx_customer_invoices_invoice_date ON customer_invoices(invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_customer_invoices_due_date ON customer_invoices(due_date);
CREATE INDEX IF NOT EXISTS idx_customer_invoices_balance ON customer_invoices(balance_amount) WHERE balance_amount > 0;

CREATE INDEX IF NOT EXISTS idx_customer_invoice_items_invoice_id ON customer_invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_customer_invoice_items_product_id ON customer_invoice_items(product_id);

CREATE INDEX IF NOT EXISTS idx_payments_company_id ON payments(company_id);
CREATE INDEX IF NOT EXISTS idx_payments_party ON payments(party_type, party_id);
CREATE INDEX IF NOT EXISTS idx_payments_payment_date ON payments(payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_payments_type ON payments(payment_type);

CREATE INDEX IF NOT EXISTS idx_payment_allocations_payment_id ON payment_allocations(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_invoice ON payment_allocations(invoice_type, invoice_id);

CREATE INDEX IF NOT EXISTS idx_supplier_invoices_company_id ON supplier_invoices(company_id);
CREATE INDEX IF NOT EXISTS idx_supplier_invoices_supplier_id ON supplier_invoices(supplier_id);
CREATE INDEX IF NOT EXISTS idx_supplier_invoices_purchase_order_id ON supplier_invoices(purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_supplier_invoices_status ON supplier_invoices(status);
CREATE INDEX IF NOT EXISTS idx_supplier_invoices_invoice_date ON supplier_invoices(invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_supplier_invoices_due_date ON supplier_invoices(due_date);
CREATE INDEX IF NOT EXISTS idx_supplier_invoices_balance ON supplier_invoices(balance_amount) WHERE balance_amount > 0;

CREATE INDEX IF NOT EXISTS idx_supplier_invoice_items_invoice_id ON supplier_invoice_items(invoice_id);

-- Row Level Security (RLS) Policies
ALTER TABLE customer_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_invoice_items ENABLE ROW LEVEL SECURITY;

-- RLS Policies for customer_invoices
CREATE POLICY customer_invoices_company_isolation ON customer_invoices
    FOR ALL USING (
        company_id IN (
            SELECT company_id FROM employees 
            WHERE auth_user_id = auth.uid()
        )
    );

-- RLS Policies for customer_invoice_items
CREATE POLICY customer_invoice_items_company_isolation ON customer_invoice_items
    FOR ALL USING (
        invoice_id IN (
            SELECT id FROM customer_invoices
            WHERE company_id IN (
                SELECT company_id FROM employees 
                WHERE auth_user_id = auth.uid()
            )
        )
    );

-- RLS Policies for payments
CREATE POLICY payments_company_isolation ON payments
    FOR ALL USING (
        company_id IN (
            SELECT company_id FROM employees 
            WHERE auth_user_id = auth.uid()
        )
    );

-- RLS Policies for payment_allocations
CREATE POLICY payment_allocations_company_isolation ON payment_allocations
    FOR ALL USING (
        payment_id IN (
            SELECT id FROM payments
            WHERE company_id IN (
                SELECT company_id FROM employees 
                WHERE auth_user_id = auth.uid()
            )
        )
    );

-- RLS Policies for supplier_invoices
CREATE POLICY supplier_invoices_company_isolation ON supplier_invoices
    FOR ALL USING (
        company_id IN (
            SELECT company_id FROM employees 
            WHERE auth_user_id = auth.uid()
        )
    );

-- RLS Policies for supplier_invoice_items
CREATE POLICY supplier_invoice_items_company_isolation ON supplier_invoice_items
    FOR ALL USING (
        invoice_id IN (
            SELECT id FROM supplier_invoices
            WHERE company_id IN (
                SELECT company_id FROM employees 
                WHERE auth_user_id = auth.uid()
            )
        )
    );

-- Triggers for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_customer_invoices_updated_at
    BEFORE UPDATE ON customer_invoices
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_supplier_invoices_updated_at
    BEFORE UPDATE ON supplier_invoices
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Function to calculate invoice totals
CREATE OR REPLACE FUNCTION calculate_invoice_totals()
RETURNS TRIGGER AS $$
BEGIN
    -- Calculate balance amount
    NEW.balance_amount := NEW.total_amount - NEW.paid_amount;
    
    -- Update status based on payment
    IF NEW.balance_amount <= 0.01 THEN
        NEW.status := 'paid';
    ELSIF NEW.paid_amount > 0 THEN
        IF NEW.status NOT IN ('overdue', 'cancelled') THEN
            NEW.status := 'partial';
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER calculate_customer_invoice_totals
    BEFORE INSERT OR UPDATE ON customer_invoices
    FOR EACH ROW
    EXECUTE FUNCTION calculate_invoice_totals();

CREATE TRIGGER calculate_supplier_invoice_totals
    BEFORE INSERT OR UPDATE ON supplier_invoices
    FOR EACH ROW
    EXECUTE FUNCTION calculate_invoice_totals();

-- Function to check overdue invoices (to be called by scheduled job)
CREATE OR REPLACE FUNCTION mark_overdue_invoices()
RETURNS INTEGER AS $$
DECLARE
    updated_count INTEGER;
BEGIN
    -- Mark customer invoices as overdue
    UPDATE customer_invoices
    SET status = 'overdue'
    WHERE status IN ('sent', 'partial')
    AND due_date < CURRENT_DATE
    AND balance_amount > 0;
    
    GET DIAGNOSTICS updated_count = ROW_COUNT;
    
    -- Mark supplier invoices as overdue
    UPDATE supplier_invoices
    SET status = 'overdue'
    WHERE status IN ('approved', 'partial')
    AND due_date < CURRENT_DATE
    AND balance_amount > 0;
    
    GET DIAGNOSTICS updated_count = updated_count + ROW_COUNT;
    
    RETURN updated_count;
END;
$$ LANGUAGE plpgsql;

-- View for accounts receivable aging
CREATE OR REPLACE VIEW accounts_receivable_aging AS
SELECT 
    ci.customer_id,
    c.name AS customer_name,
    SUM(CASE 
        WHEN ci.due_date >= CURRENT_DATE THEN ci.balance_amount 
        ELSE 0 
    END) AS current,
    SUM(CASE 
        WHEN ci.due_date < CURRENT_DATE 
        AND ci.due_date >= CURRENT_DATE - INTERVAL '30 days' 
        THEN ci.balance_amount 
        ELSE 0 
    END) AS days_30,
    SUM(CASE 
        WHEN ci.due_date < CURRENT_DATE - INTERVAL '30 days' 
        AND ci.due_date >= CURRENT_DATE - INTERVAL '60 days' 
        THEN ci.balance_amount 
        ELSE 0 
    END) AS days_60,
    SUM(CASE 
        WHEN ci.due_date < CURRENT_DATE - INTERVAL '60 days' 
        AND ci.due_date >= CURRENT_DATE - INTERVAL '90 days' 
        THEN ci.balance_amount 
        ELSE 0 
    END) AS days_90,
    SUM(CASE 
        WHEN ci.due_date < CURRENT_DATE - INTERVAL '90 days' 
        THEN ci.balance_amount 
        ELSE 0 
    END) AS days_90_plus,
    SUM(ci.balance_amount) AS total
FROM customer_invoices ci
JOIN customers c ON ci.customer_id = c.id
WHERE ci.status NOT IN ('paid', 'cancelled')
GROUP BY ci.customer_id, c.name;

-- View for accounts payable aging
CREATE OR REPLACE VIEW accounts_payable_aging AS
SELECT 
    si.supplier_id,
    s.name AS supplier_name,
    SUM(CASE 
        WHEN si.due_date >= CURRENT_DATE THEN si.balance_amount 
        ELSE 0 
    END) AS current,
    SUM(CASE 
        WHEN si.due_date < CURRENT_DATE 
        AND si.due_date >= CURRENT_DATE - INTERVAL '30 days' 
        THEN si.balance_amount 
        ELSE 0 
    END) AS days_30,
    SUM(CASE 
        WHEN si.due_date < CURRENT_DATE - INTERVAL '30 days' 
        AND si.due_date >= CURRENT_DATE - INTERVAL '60 days' 
        THEN si.balance_amount 
        ELSE 0 
    END) AS days_60,
    SUM(CASE 
        WHEN si.due_date < CURRENT_DATE - INTERVAL '60 days' 
        AND si.due_date >= CURRENT_DATE - INTERVAL '90 days' 
        THEN si.balance_amount 
        ELSE 0 
    END) AS days_90,
    SUM(CASE 
        WHEN si.due_date < CURRENT_DATE - INTERVAL '90 days' 
        THEN si.balance_amount 
        ELSE 0 
    END) AS days_90_plus,
    SUM(si.balance_amount) AS total
FROM supplier_invoices si
JOIN suppliers s ON si.supplier_id = s.id
WHERE si.status NOT IN ('paid', 'cancelled')
GROUP BY si.supplier_id, s.name;

-- Comments
COMMENT ON TABLE customer_invoices IS 'Customer invoices for accounts receivable';
COMMENT ON TABLE customer_invoice_items IS 'Line items for customer invoices';
COMMENT ON TABLE supplier_invoices IS 'Supplier invoices for accounts payable';
COMMENT ON TABLE supplier_invoice_items IS 'Line items for supplier invoices';
COMMENT ON TABLE payments IS 'Payment records for both payables and receivables';
COMMENT ON TABLE payment_allocations IS 'Allocation of payments to invoices';
COMMENT ON VIEW accounts_receivable_aging IS 'Aging report for accounts receivable';
COMMENT ON VIEW accounts_payable_aging IS 'Aging report for accounts payable';
