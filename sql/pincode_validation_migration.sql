-- =====================================================
-- PIN Code Validation Migration
-- =====================================================
-- This migration adds PIN code validation functionality
-- to ensure PIN codes match state boundaries
-- 
-- Requirements: 3.10
-- =====================================================

-- Create pincode_master table for Indian PIN codes
CREATE TABLE IF NOT EXISTS pincode_master (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  pincode VARCHAR(6) NOT NULL,
  state_code VARCHAR(10) NOT NULL,
  state_name VARCHAR(100) NOT NULL,
  district VARCHAR(100),
  city VARCHAR(100),
  area VARCHAR(255),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT pincode_length_check CHECK (LENGTH(pincode) = 6),
  CONSTRAINT pincode_numeric_check CHECK (pincode ~ '^[0-9]{6}$')
);

-- Create unique index on pincode for fast lookups
CREATE UNIQUE INDEX IF NOT EXISTS idx_pincode_master_pincode ON pincode_master(pincode) WHERE is_active = true;

-- Create index on state_code for state-wise queries
CREATE INDEX IF NOT EXISTS idx_pincode_master_state_code ON pincode_master(state_code);

-- Create index on state_name for searches
CREATE INDEX IF NOT EXISTS idx_pincode_master_state_name ON pincode_master(state_name);

-- Create GIN index for text search on area
CREATE INDEX IF NOT EXISTS idx_pincode_master_area_gin ON pincode_master USING GIN (to_tsvector('english', area));

-- Add foreign key to state_tax_rules
ALTER TABLE pincode_master 
  ADD CONSTRAINT fk_pincode_state_tax_rules 
  FOREIGN KEY (state_code) REFERENCES state_tax_rules(state_code) ON DELETE RESTRICT;

-- =====================================================
-- Triggers
-- =====================================================

-- Update updated_at timestamp
DROP TRIGGER IF EXISTS update_pincode_master_updated_at ON pincode_master;
CREATE TRIGGER update_pincode_master_updated_at
  BEFORE UPDATE ON pincode_master
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- Row Level Security
-- =====================================================

ALTER TABLE pincode_master ENABLE ROW LEVEL SECURITY;

-- PIN code master is public reference data - anyone can read
DROP POLICY IF EXISTS pincode_master_select_policy ON pincode_master;
CREATE POLICY pincode_master_select_policy ON pincode_master
  FOR SELECT
  USING (true);

-- Only admins can insert/update/delete PIN codes
DROP POLICY IF EXISTS pincode_master_admin_policy ON pincode_master;
CREATE POLICY pincode_master_admin_policy ON pincode_master
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      JOIN roles r ON ur.role_id = r.id
      WHERE ur.user_id = auth.uid()
      AND r.name IN ('admin', 'super_admin')
    )
  );

-- =====================================================
-- Sample Data - Major Indian PIN codes
-- =====================================================
-- Insert sample PIN codes for major cities
-- Note: In production, this should be populated with complete PIN code database

INSERT INTO pincode_master (pincode, state_code, state_name, district, city, area) VALUES
  -- Maharashtra
  ('400001', 'MH', 'Maharashtra', 'Mumbai', 'Mumbai', 'Fort'),
  ('400002', 'MH', 'Maharashtra', 'Mumbai', 'Mumbai', 'Kalbadevi'),
  ('411001', 'MH', 'Maharashtra', 'Pune', 'Pune', 'Pune City'),
  ('411002', 'MH', 'Maharashtra', 'Pune', 'Pune', 'Shivajinagar'),
  ('440001', 'MH', 'Maharashtra', 'Nagpur', 'Nagpur', 'Nagpur GPO'),
  
  -- Gujarat
  ('380001', 'GJ', 'Gujarat', 'Ahmedabad', 'Ahmedabad', 'Ahmedabad GPO'),
  ('380002', 'GJ', 'Gujarat', 'Ahmedabad', 'Ahmedabad', 'Sabarmati'),
  ('390001', 'GJ', 'Gujarat', 'Vadodara', 'Vadodara', 'Vadodara GPO'),
  ('395001', 'GJ', 'Gujarat', 'Surat', 'Surat', 'Surat GPO'),
  
  -- Karnataka
  ('560001', 'KA', 'Karnataka', 'Bangalore', 'Bangalore', 'Bangalore GPO'),
  ('560002', 'KA', 'Karnataka', 'Bangalore', 'Bangalore', 'Bangalore City'),
  ('560003', 'KA', 'Karnataka', 'Bangalore', 'Bangalore', 'Gandhinagar'),
  ('580001', 'KA', 'Karnataka', 'Dharwad', 'Dharwad', 'Dharwad'),
  
  -- Tamil Nadu
  ('600001', 'TN', 'Tamil Nadu', 'Chennai', 'Chennai', 'Chennai GPO'),
  ('600002', 'TN', 'Tamil Nadu', 'Chennai', 'Chennai', 'Sowcarpet'),
  ('641001', 'TN', 'Tamil Nadu', 'Coimbatore', 'Coimbatore', 'Coimbatore GPO'),
  
  -- Delhi
  ('110001', 'DL', 'Delhi', 'Central Delhi', 'New Delhi', 'Connaught Place'),
  ('110002', 'DL', 'Delhi', 'Central Delhi', 'New Delhi', 'Darya Ganj'),
  ('110003', 'DL', 'Delhi', 'Central Delhi', 'New Delhi', 'Kamla Market'),
  
  -- West Bengal
  ('700001', 'WB', 'West Bengal', 'Kolkata', 'Kolkata', 'Kolkata GPO'),
  ('700002', 'WB', 'West Bengal', 'Kolkata', 'Kolkata', 'Burrabazar'),
  
  -- Telangana
  ('500001', 'TG', 'Telangana', 'Hyderabad', 'Hyderabad', 'Hyderabad GPO'),
  ('500002', 'TG', 'Telangana', 'Hyderabad', 'Hyderabad', 'Koti'),
  
  -- Rajasthan
  ('302001', 'RJ', 'Rajasthan', 'Jaipur', 'Jaipur', 'Jaipur GPO'),
  ('302002', 'RJ', 'Rajasthan', 'Jaipur', 'Jaipur', 'Johari Bazar'),
  
  -- Uttar Pradesh
  ('201001', 'UP', 'Uttar Pradesh', 'Ghaziabad', 'Ghaziabad', 'Ghaziabad GPO'),
  ('226001', 'UP', 'Uttar Pradesh', 'Lucknow', 'Lucknow', 'Lucknow GPO'),
  ('282001', 'UP', 'Uttar Pradesh', 'Agra', 'Agra', 'Agra GPO'),
  
  -- Kerala
  ('682001', 'KL', 'Kerala', 'Ernakulam', 'Kochi', 'Kochi GPO'),
  ('695001', 'KL', 'Kerala', 'Thiruvananthapuram', 'Thiruvananthapuram', 'Trivandrum GPO'),
  
  -- Punjab
  ('141001', 'PB', 'Punjab', 'Ludhiana', 'Ludhiana', 'Ludhiana GPO'),
  ('160001', 'PB', 'Punjab', 'Chandigarh', 'Chandigarh', 'Chandigarh GPO')
ON CONFLICT DO NOTHING;

-- =====================================================
-- Helper Functions
-- =====================================================

-- Function to validate PIN code against state
CREATE OR REPLACE FUNCTION validate_pincode_state(
  p_pincode VARCHAR(6),
  p_state_code VARCHAR(10)
) RETURNS TABLE (
  is_valid BOOLEAN,
  actual_state_code VARCHAR(10),
  actual_state_name VARCHAR(100),
  message TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    CASE 
      WHEN pm.state_code = p_state_code THEN true
      ELSE false
    END as is_valid,
    pm.state_code as actual_state_code,
    pm.state_name as actual_state_name,
    CASE 
      WHEN pm.state_code = p_state_code THEN 'PIN code matches state'
      WHEN pm.state_code IS NULL THEN 'PIN code not found in database'
      ELSE 'PIN code belongs to ' || pm.state_name || ' (' || pm.state_code || '), but ' || p_state_code || ' was provided'
    END as message
  FROM pincode_master pm
  WHERE pm.pincode = p_pincode
  AND pm.is_active = true
  LIMIT 1;
  
  -- If no record found, return invalid with message
  IF NOT FOUND THEN
    RETURN QUERY
    SELECT 
      false as is_valid,
      NULL::VARCHAR(10) as actual_state_code,
      NULL::VARCHAR(100) as actual_state_name,
      'PIN code not found in database' as message;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get PIN code details
CREATE OR REPLACE FUNCTION get_pincode_details(p_pincode VARCHAR(6))
RETURNS TABLE (
  pincode VARCHAR(6),
  state_code VARCHAR(10),
  state_name VARCHAR(100),
  district VARCHAR(100),
  city VARCHAR(100),
  area VARCHAR(255)
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    pm.pincode,
    pm.state_code,
    pm.state_name,
    pm.district,
    pm.city,
    pm.area
  FROM pincode_master pm
  WHERE pm.pincode = p_pincode
  AND pm.is_active = true
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to search PIN codes by area/city
CREATE OR REPLACE FUNCTION search_pincodes(
  p_search_term TEXT,
  p_limit INTEGER DEFAULT 10
)
RETURNS TABLE (
  pincode VARCHAR(6),
  state_code VARCHAR(10),
  state_name VARCHAR(100),
  district VARCHAR(100),
  city VARCHAR(100),
  area VARCHAR(255)
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    pm.pincode,
    pm.state_code,
    pm.state_name,
    pm.district,
    pm.city,
    pm.area
  FROM pincode_master pm
  WHERE pm.is_active = true
  AND (
    pm.city ILIKE '%' || p_search_term || '%'
    OR pm.area ILIKE '%' || p_search_term || '%'
    OR pm.district ILIKE '%' || p_search_term || '%'
    OR pm.pincode = p_search_term
  )
  ORDER BY 
    CASE WHEN pm.pincode = p_search_term THEN 0 ELSE 1 END,
    pm.city,
    pm.area
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- Comments
-- =====================================================

COMMENT ON TABLE pincode_master IS 'Master table for Indian PIN codes with state mapping for validation';
COMMENT ON COLUMN pincode_master.pincode IS '6-digit Indian postal PIN code';
COMMENT ON COLUMN pincode_master.state_code IS 'State code matching state_tax_rules table';
COMMENT ON COLUMN pincode_master.state_name IS 'Full state name';
COMMENT ON COLUMN pincode_master.district IS 'District name';
COMMENT ON COLUMN pincode_master.city IS 'City name';
COMMENT ON COLUMN pincode_master.area IS 'Area/locality name';

COMMENT ON FUNCTION validate_pincode_state IS 'Validates if a PIN code belongs to the specified state';
COMMENT ON FUNCTION get_pincode_details IS 'Returns complete details for a given PIN code';
COMMENT ON FUNCTION search_pincodes IS 'Searches PIN codes by city, area, district, or PIN code';
