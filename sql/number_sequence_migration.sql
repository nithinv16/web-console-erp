-- Number Sequence Configuration Migration
-- This migration creates tables for managing number sequences for various document types
-- Requirements: 15.4

-- Create number_sequences table
CREATE TABLE IF NOT EXISTS number_sequences (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  sequence_name VARCHAR(100) NOT NULL,
  description TEXT,
  prefix VARCHAR(20),
  suffix VARCHAR(20),
  padding INTEGER DEFAULT 6 CHECK (padding >= 1 AND padding <= 15),
  current_value INTEGER DEFAULT 0 CHECK (current_value >= 0),
  increment_by INTEGER DEFAULT 1 CHECK (increment_by >= 1),
  reset_frequency VARCHAR(20) DEFAULT 'never' CHECK (reset_frequency IN ('never', 'daily', 'monthly', 'yearly', 'fiscal_year')),
  last_reset_date DATE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id),
  UNIQUE(company_id, sequence_name)
);

-- Create number_sequence_history table to track generated numbers
CREATE TABLE IF NOT EXISTS number_sequence_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sequence_id UUID NOT NULL REFERENCES number_sequences(id) ON DELETE CASCADE,
  generated_number VARCHAR(100) NOT NULL,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  generated_by UUID REFERENCES profiles(id),
  reference_type VARCHAR(50),
  reference_id UUID
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_number_sequences_company ON number_sequences(company_id);
CREATE INDEX IF NOT EXISTS idx_number_sequences_name ON number_sequences(company_id, sequence_name);
CREATE INDEX IF NOT EXISTS idx_number_sequence_history_sequence ON number_sequence_history(sequence_id);
CREATE INDEX IF NOT EXISTS idx_number_sequence_history_reference ON number_sequence_history(reference_type, reference_id);

-- Enable Row Level Security
ALTER TABLE number_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE number_sequence_history ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for number_sequences
CREATE POLICY "Users can view number sequences for their company"
  ON number_sequences FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can create number sequences for their company"
  ON number_sequences FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can update number sequences for their company"
  ON number_sequences FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can delete number sequences for their company"
  ON number_sequences FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Create RLS policies for number_sequence_history
CREATE POLICY "Users can view number sequence history for their company"
  ON number_sequence_history FOR SELECT
  USING (
    sequence_id IN (
      SELECT id FROM number_sequences WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can create number sequence history for their company"
  ON number_sequence_history FOR INSERT
  WITH CHECK (
    sequence_id IN (
      SELECT id FROM number_sequences WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Create function to get next number
CREATE OR REPLACE FUNCTION get_next_sequence_number(
  p_company_id UUID,
  p_sequence_name VARCHAR,
  p_reference_type VARCHAR DEFAULT NULL,
  p_reference_id UUID DEFAULT NULL
)
RETURNS VARCHAR
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_sequence_id UUID;
  v_prefix VARCHAR;
  v_suffix VARCHAR;
  v_padding INTEGER;
  v_current_value INTEGER;
  v_increment_by INTEGER;
  v_reset_frequency VARCHAR;
  v_last_reset_date DATE;
  v_should_reset BOOLEAN := FALSE;
  v_next_value INTEGER;
  v_generated_number VARCHAR;
  v_year VARCHAR;
  v_month VARCHAR;
  v_day VARCHAR;
BEGIN
  -- Get sequence configuration
  SELECT id, prefix, suffix, padding, current_value, increment_by, reset_frequency, last_reset_date
  INTO v_sequence_id, v_prefix, v_suffix, v_padding, v_current_value, v_increment_by, v_reset_frequency, v_last_reset_date
  FROM number_sequences
  WHERE company_id = p_company_id
    AND sequence_name = p_sequence_name
    AND is_active = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Number sequence % not found for company', p_sequence_name;
  END IF;

  -- Check if reset is needed
  IF v_reset_frequency = 'daily' AND (v_last_reset_date IS NULL OR v_last_reset_date < CURRENT_DATE) THEN
    v_should_reset := TRUE;
  ELSIF v_reset_frequency = 'monthly' AND (v_last_reset_date IS NULL OR DATE_TRUNC('month', v_last_reset_date) < DATE_TRUNC('month', CURRENT_DATE)) THEN
    v_should_reset := TRUE;
  ELSIF v_reset_frequency = 'yearly' AND (v_last_reset_date IS NULL OR DATE_TRUNC('year', v_last_reset_date) < DATE_TRUNC('year', CURRENT_DATE)) THEN
    v_should_reset := TRUE;
  END IF;

  -- Reset if needed
  IF v_should_reset THEN
    v_next_value := 1;
  ELSE
    v_next_value := v_current_value + v_increment_by;
  END IF;

  -- Build the number with dynamic placeholders
  v_generated_number := COALESCE(v_prefix, '');
  
  -- Replace placeholders in prefix
  v_year := TO_CHAR(CURRENT_DATE, 'YYYY');
  v_month := TO_CHAR(CURRENT_DATE, 'MM');
  v_day := TO_CHAR(CURRENT_DATE, 'DD');
  
  v_generated_number := REPLACE(v_generated_number, '{YYYY}', v_year);
  v_generated_number := REPLACE(v_generated_number, '{YY}', SUBSTRING(v_year, 3, 2));
  v_generated_number := REPLACE(v_generated_number, '{MM}', v_month);
  v_generated_number := REPLACE(v_generated_number, '{DD}', v_day);
  
  -- Add padded number
  v_generated_number := v_generated_number || LPAD(v_next_value::TEXT, v_padding, '0');
  
  -- Add suffix with placeholders
  IF v_suffix IS NOT NULL THEN
    v_suffix := REPLACE(v_suffix, '{YYYY}', v_year);
    v_suffix := REPLACE(v_suffix, '{YY}', SUBSTRING(v_year, 3, 2));
    v_suffix := REPLACE(v_suffix, '{MM}', v_month);
    v_suffix := REPLACE(v_suffix, '{DD}', v_day);
    v_generated_number := v_generated_number || v_suffix;
  END IF;

  -- Update sequence
  UPDATE number_sequences
  SET current_value = v_next_value,
      last_reset_date = CASE WHEN v_should_reset THEN CURRENT_DATE ELSE last_reset_date END,
      updated_at = NOW()
  WHERE id = v_sequence_id;

  -- Record in history
  INSERT INTO number_sequence_history (sequence_id, generated_number, generated_by, reference_type, reference_id)
  VALUES (v_sequence_id, v_generated_number, auth.uid(), p_reference_type, p_reference_id);

  RETURN v_generated_number;
END;
$$;

-- Create function to preview number format
CREATE OR REPLACE FUNCTION preview_sequence_number(
  p_prefix VARCHAR,
  p_suffix VARCHAR,
  p_padding INTEGER,
  p_sample_value INTEGER DEFAULT 1
)
RETURNS VARCHAR
LANGUAGE plpgsql
AS $$
DECLARE
  v_generated_number VARCHAR;
  v_year VARCHAR;
  v_month VARCHAR;
  v_day VARCHAR;
BEGIN
  v_generated_number := COALESCE(p_prefix, '');
  
  -- Replace placeholders
  v_year := TO_CHAR(CURRENT_DATE, 'YYYY');
  v_month := TO_CHAR(CURRENT_DATE, 'MM');
  v_day := TO_CHAR(CURRENT_DATE, 'DD');
  
  v_generated_number := REPLACE(v_generated_number, '{YYYY}', v_year);
  v_generated_number := REPLACE(v_generated_number, '{YY}', SUBSTRING(v_year, 3, 2));
  v_generated_number := REPLACE(v_generated_number, '{MM}', v_month);
  v_generated_number := REPLACE(v_generated_number, '{DD}', v_day);
  
  -- Add padded number
  v_generated_number := v_generated_number || LPAD(p_sample_value::TEXT, p_padding, '0');
  
  -- Add suffix
  IF p_suffix IS NOT NULL THEN
    p_suffix := REPLACE(p_suffix, '{YYYY}', v_year);
    p_suffix := REPLACE(p_suffix, '{YY}', SUBSTRING(v_year, 3, 2));
    p_suffix := REPLACE(p_suffix, '{MM}', v_month);
    p_suffix := REPLACE(p_suffix, '{DD}', v_day);
    v_generated_number := v_generated_number || p_suffix;
  END IF;

  RETURN v_generated_number;
END;
$$;

-- Insert default number sequences for common document types
INSERT INTO number_sequences (company_id, sequence_name, description, prefix, padding, reset_frequency)
SELECT 
  c.id,
  'purchase_order',
  'Purchase Order Number Sequence',
  'PO{YYYY}',
  6,
  'yearly'
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM number_sequences ns 
  WHERE ns.company_id = c.id AND ns.sequence_name = 'purchase_order'
);

INSERT INTO number_sequences (company_id, sequence_name, description, prefix, padding, reset_frequency)
SELECT 
  c.id,
  'sales_order',
  'Sales Order Number Sequence',
  'SO{YYYY}',
  6,
  'yearly'
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM number_sequences ns 
  WHERE ns.company_id = c.id AND ns.sequence_name = 'sales_order'
);

INSERT INTO number_sequences (company_id, sequence_name, description, prefix, padding, reset_frequency)
SELECT 
  c.id,
  'invoice',
  'Invoice Number Sequence',
  'INV{YYYY}',
  6,
  'yearly'
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM number_sequences ns 
  WHERE ns.company_id = c.id AND ns.sequence_name = 'invoice'
);

INSERT INTO number_sequences (company_id, sequence_name, description, prefix, padding, reset_frequency)
SELECT 
  c.id,
  'quotation',
  'Quotation Number Sequence',
  'QT{YYYY}',
  6,
  'yearly'
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM number_sequences ns 
  WHERE ns.company_id = c.id AND ns.sequence_name = 'quotation'
);

INSERT INTO number_sequences (company_id, sequence_name, description, prefix, padding, reset_frequency)
SELECT 
  c.id,
  'production_order',
  'Production Order Number Sequence',
  'MO{YYYY}',
  6,
  'yearly'
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM number_sequences ns 
  WHERE ns.company_id = c.id AND ns.sequence_name = 'production_order'
);

-- Add comments
COMMENT ON TABLE number_sequences IS 'Stores number sequence configurations for automatic document numbering';
COMMENT ON TABLE number_sequence_history IS 'Tracks all generated numbers for audit trail';
COMMENT ON FUNCTION get_next_sequence_number IS 'Generates the next number in a sequence with automatic reset support';
COMMENT ON FUNCTION preview_sequence_number IS 'Previews how a number will be formatted without incrementing the sequence';
