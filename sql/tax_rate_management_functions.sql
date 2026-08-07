-- =====================================================
-- Tax Rate Management Functions
-- Support for bulk updates and rate history
-- =====================================================

-- Function to create a new tax rate and close existing one
CREATE OR REPLACE FUNCTION create_tax_rate_with_history(
  p_hsn_code VARCHAR(20),
  p_description TEXT,
  p_cgst_rate DECIMAL(5,2),
  p_sgst_rate DECIMAL(5,2),
  p_igst_rate DECIMAL(5,2),
  p_cess_rate DECIMAL(5,2),
  p_effective_from DATE,
  p_close_existing BOOLEAN DEFAULT true
)
RETURNS TABLE (
  id UUID,
  hsn_code VARCHAR(20),
  description TEXT,
  cgst_rate DECIMAL(5,2),
  sgst_rate DECIMAL(5,2),
  igst_rate DECIMAL(5,2),
  cess_rate DECIMAL(5,2),
  effective_from DATE,
  effective_to DATE,
  is_active BOOLEAN,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_new_rate_id UUID;
  v_day_before DATE;
BEGIN
  -- If closing existing rate, update its effective_to date
  IF p_close_existing THEN
    v_day_before := p_effective_from - INTERVAL '1 day';
    
    UPDATE hsn_tax_rates
    SET 
      effective_to = v_day_before,
      updated_at = NOW()
    WHERE 
      hsn_tax_rates.hsn_code = p_hsn_code
      AND is_active = true
      AND effective_to IS NULL;
  END IF;

  -- Insert new rate
  INSERT INTO hsn_tax_rates (
    hsn_code,
    description,
    cgst_rate,
    sgst_rate,
    igst_rate,
    cess_rate,
    effective_from,
    is_active
  ) VALUES (
    p_hsn_code,
    p_description,
    p_cgst_rate,
    p_sgst_rate,
    p_igst_rate,
    p_cess_rate,
    p_effective_from,
    true
  )
  RETURNING hsn_tax_rates.id INTO v_new_rate_id;

  -- Return the newly created rate
  RETURN QUERY
  SELECT 
    r.id,
    r.hsn_code,
    r.description,
    r.cgst_rate,
    r.sgst_rate,
    r.igst_rate,
    r.cess_rate,
    r.effective_from,
    r.effective_to,
    r.is_active,
    r.created_at,
    r.updated_at
  FROM hsn_tax_rates r
  WHERE r.id = v_new_rate_id;
END;
$$;

-- Function to get current tax rate for a specific date
CREATE OR REPLACE FUNCTION get_tax_rate_for_date(
  p_hsn_code VARCHAR(20),
  p_as_of_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  id UUID,
  hsn_code VARCHAR(20),
  description TEXT,
  cgst_rate DECIMAL(5,2),
  sgst_rate DECIMAL(5,2),
  igst_rate DECIMAL(5,2),
  cess_rate DECIMAL(5,2),
  effective_from DATE,
  effective_to DATE,
  is_active BOOLEAN
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    r.id,
    r.hsn_code,
    r.description,
    r.cgst_rate,
    r.sgst_rate,
    r.igst_rate,
    r.cess_rate,
    r.effective_from,
    r.effective_to,
    r.is_active
  FROM hsn_tax_rates r
  WHERE 
    r.hsn_code = p_hsn_code
    AND r.is_active = true
    AND r.effective_from <= p_as_of_date
    AND (r.effective_to IS NULL OR r.effective_to >= p_as_of_date)
  ORDER BY r.effective_from DESC
  LIMIT 1;
END;
$$;

-- Function to validate tax rate consistency
CREATE OR REPLACE FUNCTION validate_tax_rate_consistency(
  p_cgst_rate DECIMAL(5,2),
  p_sgst_rate DECIMAL(5,2),
  p_igst_rate DECIMAL(5,2)
)
RETURNS TABLE (
  is_valid BOOLEAN,
  error_message TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_total_intrastate DECIMAL(5,2);
  v_difference DECIMAL(5,2);
BEGIN
  v_total_intrastate := p_cgst_rate + p_sgst_rate;
  v_difference := ABS(v_total_intrastate - p_igst_rate);

  IF v_difference > 0.01 THEN
    RETURN QUERY
    SELECT 
      false,
      FORMAT('CGST (%s%%) + SGST (%s%%) = %s%% does not equal IGST (%s%%)', 
        p_cgst_rate, p_sgst_rate, v_total_intrastate, p_igst_rate);
  ELSE
    RETURN QUERY
    SELECT true, NULL::TEXT;
  END IF;
END;
$$;

-- Function to get rate changes between two dates
CREATE OR REPLACE FUNCTION get_rate_changes_between_dates(
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE (
  hsn_code VARCHAR(20),
  description TEXT,
  old_cgst_rate DECIMAL(5,2),
  old_sgst_rate DECIMAL(5,2),
  old_igst_rate DECIMAL(5,2),
  new_cgst_rate DECIMAL(5,2),
  new_sgst_rate DECIMAL(5,2),
  new_igst_rate DECIMAL(5,2),
  effective_from DATE
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  WITH rate_changes AS (
    SELECT 
      r.hsn_code,
      r.description,
      r.cgst_rate,
      r.sgst_rate,
      r.igst_rate,
      r.effective_from,
      LAG(r.cgst_rate) OVER (PARTITION BY r.hsn_code ORDER BY r.effective_from) as prev_cgst,
      LAG(r.sgst_rate) OVER (PARTITION BY r.hsn_code ORDER BY r.effective_from) as prev_sgst,
      LAG(r.igst_rate) OVER (PARTITION BY r.hsn_code ORDER BY r.effective_from) as prev_igst
    FROM hsn_tax_rates r
    WHERE 
      r.effective_from BETWEEN p_start_date AND p_end_date
      AND r.is_active = true
  )
  SELECT 
    rc.hsn_code,
    rc.description,
    rc.prev_cgst,
    rc.prev_sgst,
    rc.prev_igst,
    rc.cgst_rate,
    rc.sgst_rate,
    rc.igst_rate,
    rc.effective_from
  FROM rate_changes rc
  WHERE 
    rc.prev_cgst IS NOT NULL
    AND (
      rc.cgst_rate != rc.prev_cgst 
      OR rc.sgst_rate != rc.prev_sgst 
      OR rc.igst_rate != rc.prev_igst
    )
  ORDER BY rc.effective_from, rc.hsn_code;
END;
$$;

-- Trigger to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_hsn_tax_rates_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_hsn_tax_rates_updated_at ON hsn_tax_rates;
CREATE TRIGGER trigger_update_hsn_tax_rates_updated_at
  BEFORE UPDATE ON hsn_tax_rates
  FOR EACH ROW
  EXECUTE FUNCTION update_hsn_tax_rates_updated_at();

-- Grant permissions
GRANT EXECUTE ON FUNCTION create_tax_rate_with_history TO authenticated;
GRANT EXECUTE ON FUNCTION get_tax_rate_for_date TO authenticated;
GRANT EXECUTE ON FUNCTION validate_tax_rate_consistency TO authenticated;
GRANT EXECUTE ON FUNCTION get_rate_changes_between_dates TO authenticated;

-- Comments
COMMENT ON FUNCTION create_tax_rate_with_history IS 'Creates a new tax rate version and optionally closes the existing one';
COMMENT ON FUNCTION get_tax_rate_for_date IS 'Retrieves the applicable tax rate for a specific HSN code and date';
COMMENT ON FUNCTION validate_tax_rate_consistency IS 'Validates that CGST + SGST equals IGST';
COMMENT ON FUNCTION get_rate_changes_between_dates IS 'Returns all tax rate changes between two dates';
