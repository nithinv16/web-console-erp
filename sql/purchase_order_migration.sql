-- Purchase Order Management Migration
-- Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9

-- =====================================================
-- PURCHASE ORDERS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS purchase_orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    po_number VARCHAR(50) NOT NULL,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    order_date DATE NOT NULL DEFAULT CURRENT_DATE,
    expected_delivery_date DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'confirmed', 'partial', 'received', 'cancelled')),
    subtotal DECIMAL(15, 2) NOT NULL DEFAULT 0,
    tax_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    discount_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    total_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    notes TEXT,
    terms_and_conditions TEXT,
    created_by UUID NOT NULL REFERENCES profiles(id),
    approved_by UUID REFERENCES profiles(id),
    approved_at TIMESTAMP WITH TIME ZONE,
    sent_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id, po_number)
);

-- Indexes for purchase_orders
CREATE INDEX idx_purchase_orders_company ON purchase_orders(company_id);
CREATE INDEX idx_purchase_orders_supplier ON purchase_orders(supplier_id);
CREATE INDEX idx_purchase_orders_warehouse ON purchase_orders(warehouse_id);
CREATE INDEX idx_purchase_orders_status ON purchase_orders(status);
CREATE INDEX idx_purchase_orders_order_date ON purchase_orders(order_date);
CREATE INDEX idx_purchase_orders_po_number ON purchase_orders(po_number);

-- =====================================================
-- PURCHASE ORDER ITEMS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS purchase_order_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    description TEXT,
    quantity DECIMAL(15, 3) NOT NULL CHECK (quantity > 0),
    unit_price DECIMAL(15, 2) NOT NULL CHECK (unit_price >= 0),
    tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 100),
    tax_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    discount_percent DECIMAL(5, 2) NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 100),
    discount_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    line_total DECIMAL(15, 2) NOT NULL DEFAULT 0,
    received_quantity DECIMAL(15, 3) NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for purchase_order_items
CREATE INDEX idx_purchase_order_items_po ON purchase_order_items(purchase_order_id);
CREATE INDEX idx_purchase_order_items_product ON purchase_order_items(product_id);

-- =====================================================
-- GOODS RECEIPT NOTES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS goods_receipt_notes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
    grn_number VARCHAR(50) NOT NULL,
    receipt_date DATE NOT NULL DEFAULT CURRENT_DATE,
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    received_by UUID NOT NULL REFERENCES profiles(id),
    notes TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'completed', 'cancelled')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id, grn_number)
);

-- Indexes for goods_receipt_notes
CREATE INDEX idx_goods_receipt_notes_company ON goods_receipt_notes(company_id);
CREATE INDEX idx_goods_receipt_notes_po ON goods_receipt_notes(purchase_order_id);
CREATE INDEX idx_goods_receipt_notes_warehouse ON goods_receipt_notes(warehouse_id);
CREATE INDEX idx_goods_receipt_notes_grn_number ON goods_receipt_notes(grn_number);

-- =====================================================
-- GOODS RECEIPT ITEMS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS goods_receipt_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    grn_id UUID NOT NULL REFERENCES goods_receipt_notes(id) ON DELETE CASCADE,
    purchase_order_item_id UUID NOT NULL REFERENCES purchase_order_items(id) ON DELETE RESTRICT,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    ordered_quantity DECIMAL(15, 3) NOT NULL,
    received_quantity DECIMAL(15, 3) NOT NULL CHECK (received_quantity >= 0),
    rejected_quantity DECIMAL(15, 3) NOT NULL DEFAULT 0 CHECK (rejected_quantity >= 0),
    batch_number VARCHAR(100),
    serial_numbers TEXT[], -- Array of serial numbers
    expiry_date DATE,
    quality_status VARCHAR(20) DEFAULT 'pending' CHECK (quality_status IN ('pending', 'passed', 'failed')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for goods_receipt_items
CREATE INDEX idx_goods_receipt_items_grn ON goods_receipt_items(grn_id);
CREATE INDEX idx_goods_receipt_items_po_item ON goods_receipt_items(purchase_order_item_id);
CREATE INDEX idx_goods_receipt_items_product ON goods_receipt_items(product_id);

-- =====================================================
-- PURCHASE REQUISITIONS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS purchase_requisitions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    pr_number VARCHAR(50) NOT NULL,
    requested_by UUID NOT NULL REFERENCES profiles(id),
    department VARCHAR(100),
    request_date DATE NOT NULL DEFAULT CURRENT_DATE,
    required_by_date DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'rejected', 'converted', 'cancelled')),
    notes TEXT,
    approved_by UUID REFERENCES profiles(id),
    approved_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id, pr_number)
);

-- Indexes for purchase_requisitions
CREATE INDEX idx_purchase_requisitions_company ON purchase_requisitions(company_id);
CREATE INDEX idx_purchase_requisitions_requested_by ON purchase_requisitions(requested_by);
CREATE INDEX idx_purchase_requisitions_status ON purchase_requisitions(status);

-- =====================================================
-- PURCHASE REQUISITION ITEMS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS purchase_requisition_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pr_id UUID NOT NULL REFERENCES purchase_requisitions(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    description TEXT,
    quantity DECIMAL(15, 3) NOT NULL CHECK (quantity > 0),
    estimated_unit_price DECIMAL(15, 2),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for purchase_requisition_items
CREATE INDEX idx_purchase_requisition_items_pr ON purchase_requisition_items(pr_id);
CREATE INDEX idx_purchase_requisition_items_product ON purchase_requisition_items(product_id);

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to update purchase order status based on received quantities
CREATE OR REPLACE FUNCTION update_purchase_order_status()
RETURNS TRIGGER AS $$
DECLARE
    total_items INTEGER;
    fully_received_items INTEGER;
    partially_received_items INTEGER;
BEGIN
    -- Count items
    SELECT 
        COUNT(*),
        COUNT(*) FILTER (WHERE received_quantity >= quantity),
        COUNT(*) FILTER (WHERE received_quantity > 0 AND received_quantity < quantity)
    INTO total_items, fully_received_items, partially_received_items
    FROM purchase_order_items
    WHERE purchase_order_id = NEW.purchase_order_id;

    -- Update PO status
    IF fully_received_items = total_items THEN
        UPDATE purchase_orders 
        SET status = 'received', updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.purchase_order_id;
    ELSIF partially_received_items > 0 OR fully_received_items > 0 THEN
        UPDATE purchase_orders 
        SET status = 'partial', updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.purchase_order_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update PO status when items are received
CREATE TRIGGER trigger_update_po_status
AFTER UPDATE OF received_quantity ON purchase_order_items
FOR EACH ROW
EXECUTE FUNCTION update_purchase_order_status();

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER update_purchase_orders_updated_at
BEFORE UPDATE ON purchase_orders
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_purchase_order_items_updated_at
BEFORE UPDATE ON purchase_order_items
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_goods_receipt_notes_updated_at
BEFORE UPDATE ON goods_receipt_notes
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_goods_receipt_items_updated_at
BEFORE UPDATE ON goods_receipt_items
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_purchase_requisitions_updated_at
BEFORE UPDATE ON purchase_requisitions
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_purchase_requisition_items_updated_at
BEFORE UPDATE ON purchase_requisition_items
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

-- Enable RLS
ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE goods_receipt_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE goods_receipt_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_requisitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_requisition_items ENABLE ROW LEVEL SECURITY;

-- RLS Policies for purchase_orders
CREATE POLICY purchase_orders_select_policy ON purchase_orders
    FOR SELECT USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY purchase_orders_insert_policy ON purchase_orders
    FOR INSERT WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY purchase_orders_update_policy ON purchase_orders
    FOR UPDATE USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY purchase_orders_delete_policy ON purchase_orders
    FOR DELETE USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- RLS Policies for purchase_order_items
CREATE POLICY purchase_order_items_select_policy ON purchase_order_items
    FOR SELECT USING (
        purchase_order_id IN (
            SELECT id FROM purchase_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY purchase_order_items_insert_policy ON purchase_order_items
    FOR INSERT WITH CHECK (
        purchase_order_id IN (
            SELECT id FROM purchase_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY purchase_order_items_update_policy ON purchase_order_items
    FOR UPDATE USING (
        purchase_order_id IN (
            SELECT id FROM purchase_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY purchase_order_items_delete_policy ON purchase_order_items
    FOR DELETE USING (
        purchase_order_id IN (
            SELECT id FROM purchase_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- Similar RLS policies for other tables (goods_receipt_notes, goods_receipt_items, purchase_requisitions, purchase_requisition_items)
-- Following the same pattern as above

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE purchase_orders IS 'Stores purchase orders to suppliers';
COMMENT ON TABLE purchase_order_items IS 'Stores line items for purchase orders';
COMMENT ON TABLE goods_receipt_notes IS 'Stores goods receipt notes for received items';
COMMENT ON TABLE goods_receipt_items IS 'Stores individual items received against purchase orders';
COMMENT ON TABLE purchase_requisitions IS 'Stores internal purchase requisitions';
COMMENT ON TABLE purchase_requisition_items IS 'Stores items in purchase requisitions';

-- =====================================================
-- SAMPLE DATA (Optional - for testing)
-- =====================================================

-- Note: Sample data would be inserted here for testing purposes
-- This would include sample purchase orders, items, etc.
