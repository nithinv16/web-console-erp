-- Email Templates Migration
-- Requirements: 15.6

-- Create email_templates table
CREATE TABLE IF NOT EXISTS email_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  template_code VARCHAR(100) NOT NULL,
  template_name VARCHAR(255) NOT NULL,
  category VARCHAR(100),
  description TEXT,
  subject TEXT NOT NULL,
  body_html TEXT NOT NULL,
  body_text TEXT,
  variables JSONB DEFAULT '[]'::jsonb,
  merge_fields JSONB DEFAULT '[]'::jsonb,
  version INTEGER DEFAULT 1,
  is_active BOOLEAN DEFAULT true,
  is_default BOOLEAN DEFAULT false,
  created_by UUID REFERENCES profiles(id),
  updated_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(company_id, template_code, version)
);

-- Create email_template_versions table for version history
CREATE TABLE IF NOT EXISTS email_template_versions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_id UUID NOT NULL REFERENCES email_templates(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  subject TEXT NOT NULL,
  body_html TEXT NOT NULL,
  body_text TEXT,
  variables JSONB DEFAULT '[]'::jsonb,
  merge_fields JSONB DEFAULT '[]'::jsonb,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  change_notes TEXT,
  UNIQUE(template_id, version)
);

-- Create email_template_categories table
CREATE TABLE IF NOT EXISTS email_template_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code VARCHAR(100) NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  icon VARCHAR(50),
  sort_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(company_id, code)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_email_templates_company ON email_templates(company_id);
CREATE INDEX IF NOT EXISTS idx_email_templates_code ON email_templates(template_code);
CREATE INDEX IF NOT EXISTS idx_email_templates_category ON email_templates(category);
CREATE INDEX IF NOT EXISTS idx_email_templates_active ON email_templates(is_active);
CREATE INDEX IF NOT EXISTS idx_email_template_versions_template ON email_template_versions(template_id);
CREATE INDEX IF NOT EXISTS idx_email_template_categories_company ON email_template_categories(company_id);

-- Create updated_at trigger
CREATE OR REPLACE FUNCTION update_email_template_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER email_templates_updated_at
  BEFORE UPDATE ON email_templates
  FOR EACH ROW
  EXECUTE FUNCTION update_email_template_updated_at();

CREATE TRIGGER email_template_categories_updated_at
  BEFORE UPDATE ON email_template_categories
  FOR EACH ROW
  EXECUTE FUNCTION update_email_template_updated_at();

-- Insert default categories
INSERT INTO email_template_categories (company_id, code, name, description, icon, sort_order)
SELECT 
  c.id,
  'sales',
  'Sales',
  'Sales and order related emails',
  'ShoppingCart',
  1
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM email_template_categories 
  WHERE company_id = c.id AND code = 'sales'
);

INSERT INTO email_template_categories (company_id, code, name, description, icon, sort_order)
SELECT 
  c.id,
  'procurement',
  'Procurement',
  'Purchase order and supplier emails',
  'LocalShipping',
  2
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM email_template_categories 
  WHERE company_id = c.id AND code = 'procurement'
);

INSERT INTO email_template_categories (company_id, code, name, description, icon, sort_order)
SELECT 
  c.id,
  'finance',
  'Finance',
  'Invoice and payment emails',
  'AccountBalance',
  3
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM email_template_categories 
  WHERE company_id = c.id AND code = 'finance'
);

INSERT INTO email_template_categories (company_id, code, name, description, icon, sort_order)
SELECT 
  c.id,
  'inventory',
  'Inventory',
  'Stock and inventory alerts',
  'Inventory',
  4
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM email_template_categories 
  WHERE company_id = c.id AND code = 'inventory'
);

INSERT INTO email_template_categories (company_id, code, name, description, icon, sort_order)
SELECT 
  c.id,
  'system',
  'System',
  'System notifications and alerts',
  'Settings',
  5
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM email_template_categories 
  WHERE company_id = c.id AND code = 'system'
);

-- Insert default email templates
INSERT INTO email_templates (company_id, template_code, template_name, category, description, subject, body_html, body_text, variables, is_default)
SELECT 
  c.id,
  'order_confirmation',
  'Order Confirmation',
  'sales',
  'Sent to customers when their order is confirmed',
  'Order Confirmation - {{order_number}}',
  '<html><body><h1>Order Confirmed</h1><p>Dear {{customer_name}},</p><p>Your order <strong>{{order_number}}</strong> has been confirmed.</p><p><strong>Order Details:</strong></p><ul><li>Order Date: {{order_date}}</li><li>Total Amount: {{total_amount}}</li><li>Expected Delivery: {{delivery_date}}</li></ul><p>Thank you for your business!</p><p>Best regards,<br>{{company_name}}</p></body></html>',
  'Order Confirmed\n\nDear {{customer_name}},\n\nYour order {{order_number}} has been confirmed.\n\nOrder Details:\n- Order Date: {{order_date}}\n- Total Amount: {{total_amount}}\n- Expected Delivery: {{delivery_date}}\n\nThank you for your business!\n\nBest regards,\n{{company_name}}',
  '["customer_name", "order_number", "order_date", "total_amount", "delivery_date", "company_name"]'::jsonb,
  true
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM email_templates 
  WHERE company_id = c.id AND template_code = 'order_confirmation'
);

INSERT INTO email_templates (company_id, template_code, template_name, category, description, subject, body_html, body_text, variables, is_default)
SELECT 
  c.id,
  'invoice_notification',
  'Invoice Notification',
  'finance',
  'Sent to customers when an invoice is generated',
  'Invoice {{invoice_number}} from {{company_name}}',
  '<html><body><h1>Invoice</h1><p>Dear {{customer_name}},</p><p>Please find your invoice <strong>{{invoice_number}}</strong> attached.</p><p><strong>Invoice Details:</strong></p><ul><li>Invoice Date: {{invoice_date}}</li><li>Due Date: {{due_date}}</li><li>Amount: {{total_amount}}</li></ul><p>Please make payment by the due date.</p><p>Best regards,<br>{{company_name}}</p></body></html>',
  'Invoice\n\nDear {{customer_name}},\n\nPlease find your invoice {{invoice_number}} attached.\n\nInvoice Details:\n- Invoice Date: {{invoice_date}}\n- Due Date: {{due_date}}\n- Amount: {{total_amount}}\n\nPlease make payment by the due date.\n\nBest regards,\n{{company_name}}',
  '["customer_name", "invoice_number", "invoice_date", "due_date", "total_amount", "company_name"]'::jsonb,
  true
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM email_templates 
  WHERE company_id = c.id AND template_code = 'invoice_notification'
);

INSERT INTO email_templates (company_id, template_code, template_name, category, description, subject, body_html, body_text, variables, is_default)
SELECT 
  c.id,
  'payment_reminder',
  'Payment Reminder',
  'finance',
  'Sent to customers for overdue payments',
  'Payment Reminder - Invoice {{invoice_number}}',
  '<html><body><h1>Payment Reminder</h1><p>Dear {{customer_name}},</p><p>This is a friendly reminder that invoice <strong>{{invoice_number}}</strong> is overdue.</p><p><strong>Invoice Details:</strong></p><ul><li>Invoice Date: {{invoice_date}}</li><li>Due Date: {{due_date}}</li><li>Amount Due: {{amount_due}}</li><li>Days Overdue: {{days_overdue}}</li></ul><p>Please arrange payment at your earliest convenience.</p><p>Best regards,<br>{{company_name}}</p></body></html>',
  'Payment Reminder\n\nDear {{customer_name}},\n\nThis is a friendly reminder that invoice {{invoice_number}} is overdue.\n\nInvoice Details:\n- Invoice Date: {{invoice_date}}\n- Due Date: {{due_date}}\n- Amount Due: {{amount_due}}\n- Days Overdue: {{days_overdue}}\n\nPlease arrange payment at your earliest convenience.\n\nBest regards,\n{{company_name}}',
  '["customer_name", "invoice_number", "invoice_date", "due_date", "amount_due", "days_overdue", "company_name"]'::jsonb,
  true
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM email_templates 
  WHERE company_id = c.id AND template_code = 'payment_reminder'
);

INSERT INTO email_templates (company_id, template_code, template_name, category, description, subject, body_html, body_text, variables, is_default)
SELECT 
  c.id,
  'low_stock_alert',
  'Low Stock Alert',
  'inventory',
  'Sent to inventory managers when stock is low',
  'Low Stock Alert - {{product_name}}',
  '<html><body><h1>Low Stock Alert</h1><p>Dear {{recipient_name}},</p><p>The following product is running low on stock:</p><p><strong>Product:</strong> {{product_name}}<br><strong>SKU:</strong> {{product_sku}}<br><strong>Current Stock:</strong> {{current_stock}}<br><strong>Reorder Point:</strong> {{reorder_point}}<br><strong>Warehouse:</strong> {{warehouse_name}}</p><p>Please review and take necessary action.</p><p>Best regards,<br>{{company_name}}</p></body></html>',
  'Low Stock Alert\n\nDear {{recipient_name}},\n\nThe following product is running low on stock:\n\nProduct: {{product_name}}\nSKU: {{product_sku}}\nCurrent Stock: {{current_stock}}\nReorder Point: {{reorder_point}}\nWarehouse: {{warehouse_name}}\n\nPlease review and take necessary action.\n\nBest regards,\n{{company_name}}',
  '["recipient_name", "product_name", "product_sku", "current_stock", "reorder_point", "warehouse_name", "company_name"]'::jsonb,
  true
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM email_templates 
  WHERE company_id = c.id AND template_code = 'low_stock_alert'
);

INSERT INTO email_templates (company_id, template_code, template_name, category, description, subject, body_html, body_text, variables, is_default)
SELECT 
  c.id,
  'purchase_order_sent',
  'Purchase Order Sent',
  'procurement',
  'Sent to suppliers when a purchase order is created',
  'Purchase Order {{po_number}} from {{company_name}}',
  '<html><body><h1>Purchase Order</h1><p>Dear {{supplier_name}},</p><p>Please find our purchase order <strong>{{po_number}}</strong> below.</p><p><strong>Order Details:</strong></p><ul><li>PO Date: {{po_date}}</li><li>Expected Delivery: {{expected_delivery}}</li><li>Total Amount: {{total_amount}}</li></ul><p>Please confirm receipt and expected delivery date.</p><p>Best regards,<br>{{company_name}}</p></body></html>',
  'Purchase Order\n\nDear {{supplier_name}},\n\nPlease find our purchase order {{po_number}} below.\n\nOrder Details:\n- PO Date: {{po_date}}\n- Expected Delivery: {{expected_delivery}}\n- Total Amount: {{total_amount}}\n\nPlease confirm receipt and expected delivery date.\n\nBest regards,\n{{company_name}}',
  '["supplier_name", "po_number", "po_date", "expected_delivery", "total_amount", "company_name"]'::jsonb,
  true
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM email_templates 
  WHERE company_id = c.id AND template_code = 'purchase_order_sent'
);

-- Enable RLS
ALTER TABLE email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_template_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_template_categories ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY email_templates_select_policy ON email_templates
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY email_templates_insert_policy ON email_templates
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY email_templates_update_policy ON email_templates
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY email_templates_delete_policy ON email_templates
  FOR DELETE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Similar policies for other tables
CREATE POLICY email_template_versions_select_policy ON email_template_versions
  FOR SELECT USING (
    template_id IN (
      SELECT id FROM email_templates WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY email_template_categories_select_policy ON email_template_categories
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY email_template_categories_insert_policy ON email_template_categories
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY email_template_categories_update_policy ON email_template_categories
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON email_templates TO authenticated;
GRANT SELECT, INSERT ON email_template_versions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON email_template_categories TO authenticated;

-- Comments
COMMENT ON TABLE email_templates IS 'Email templates with merge fields and versioning support';
COMMENT ON TABLE email_template_versions IS 'Version history for email templates';
COMMENT ON TABLE email_template_categories IS 'Categories for organizing email templates';
COMMENT ON COLUMN email_templates.variables IS 'Array of variable names used in the template';
COMMENT ON COLUMN email_templates.merge_fields IS 'Array of merge field definitions with metadata';
COMMENT ON COLUMN email_templates.version IS 'Current version number of the template';
COMMENT ON COLUMN email_templates.is_default IS 'Whether this is a system default template';
