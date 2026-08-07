-- OCR Accuracy Metrics Migration
-- Task: 21.11 - Add accuracy metrics
-- Requirements: 22.10

-- Table: ocr_documents
-- Stores OCR processed documents with vendor information for accuracy tracking
CREATE TABLE IF NOT EXISTS ocr_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID REFERENCES vendors(id),
  document_type TEXT NOT NULL CHECK (document_type IN ('invoice', 'receipt', 'bill', 'statement', 'other')),
  file_path TEXT,
  file_name TEXT,
  extracted_data JSONB DEFAULT '{}'::jsonb,
  confidence_scores JSONB DEFAULT '{}'::jsonb,
  processing_status TEXT NOT NULL DEFAULT 'pending' CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed', 'needs_review')),
  processing_time_ms INTEGER,
  ocr_provider TEXT CHECK (ocr_provider IN ('google', 'azure', 'aws', 'tesseract')),
  image_quality TEXT CHECK (image_quality IN ('excellent', 'good', 'fair', 'poor')),
  needs_manual_review BOOLEAN DEFAULT false,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_ocr_documents_vendor_id ON ocr_documents(vendor_id);
CREATE INDEX IF NOT EXISTS idx_ocr_documents_created_at ON ocr_documents(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ocr_documents_processing_status ON ocr_documents(processing_status);
CREATE INDEX IF NOT EXISTS idx_ocr_documents_needs_review ON ocr_documents(needs_manual_review) WHERE needs_manual_review = true;
CREATE INDEX IF NOT EXISTS idx_ocr_documents_document_type ON ocr_documents(document_type);

-- Table: vendor_accuracy_cache
-- Caches vendor accuracy metrics for performance
CREATE TABLE IF NOT EXISTS vendor_accuracy_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  total_documents INTEGER DEFAULT 0,
  documents_with_corrections INTEGER DEFAULT 0,
  accuracy_rate DECIMAL(5, 4) CHECK (accuracy_rate >= 0 AND accuracy_rate <= 1),
  average_confidence DECIMAL(5, 4) CHECK (average_confidence >= 0 AND average_confidence <= 1),
  needs_manual_review BOOLEAN DEFAULT false,
  field_accuracy JSONB DEFAULT '{}'::jsonb,
  trend TEXT CHECK (trend IN ('improving', 'stable', 'declining')),
  calculated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT vendor_accuracy_cache_unique UNIQUE (vendor_id, period_start, period_end)
);

CREATE INDEX IF NOT EXISTS idx_vendor_accuracy_cache_vendor_id ON vendor_accuracy_cache(vendor_id);
CREATE INDEX IF NOT EXISTS idx_vendor_accuracy_cache_period ON vendor_accuracy_cache(period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_vendor_accuracy_cache_needs_review ON vendor_accuracy_cache(needs_manual_review) WHERE needs_manual_review = true;
CREATE INDEX IF NOT EXISTS idx_vendor_accuracy_cache_calculated_at ON vendor_accuracy_cache(calculated_at DESC);

-- Table: accuracy_reports
-- Stores generated accuracy reports
CREATE TABLE IF NOT EXISTS accuracy_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type TEXT NOT NULL CHECK (report_type IN ('overall', 'vendor', 'field', 'trend')),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  report_data JSONB NOT NULL,
  generated_by UUID REFERENCES auth.users(id),
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  file_path TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_accuracy_reports_report_type ON accuracy_reports(report_type);
CREATE INDEX IF NOT EXISTS idx_accuracy_reports_period ON accuracy_reports(period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_accuracy_reports_generated_at ON accuracy_reports(generated_at DESC);

-- Function: Calculate vendor accuracy for a period
CREATE OR REPLACE FUNCTION calculate_vendor_accuracy(
  p_vendor_id UUID,
  p_start_date TIMESTAMP WITH TIME ZONE,
  p_end_date TIMESTAMP WITH TIME ZONE
)
RETURNS TABLE (
  total_documents BIGINT,
  documents_with_corrections BIGINT,
  accuracy_rate DECIMAL,
  average_confidence DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  WITH document_stats AS (
    SELECT
      COUNT(DISTINCT d.id) as total_docs,
      COUNT(DISTINCT c.document_id) as docs_with_corrections,
      AVG((d.confidence_scores->>'overall')::DECIMAL) as avg_confidence
    FROM ocr_documents d
    LEFT JOIN ocr_corrections c ON c.document_id = d.id
    WHERE d.vendor_id = p_vendor_id
      AND d.created_at BETWEEN p_start_date AND p_end_date
      AND d.processing_status = 'completed'
  )
  SELECT
    total_docs,
    docs_with_corrections,
    CASE 
      WHEN total_docs > 0 THEN (total_docs - docs_with_corrections)::DECIMAL / total_docs
      ELSE 0
    END as accuracy_rate,
    COALESCE(avg_confidence, 0) as average_confidence
  FROM document_stats;
END;
$$ LANGUAGE plpgsql;

-- Function: Get vendors needing manual review
CREATE OR REPLACE FUNCTION get_vendors_needing_review(
  p_start_date TIMESTAMP WITH TIME ZONE,
  p_end_date TIMESTAMP WITH TIME ZONE,
  p_accuracy_threshold DECIMAL DEFAULT 0.85
)
RETURNS TABLE (
  vendor_id UUID,
  vendor_name TEXT,
  vendor_gstin TEXT,
  total_documents BIGINT,
  accuracy_rate DECIMAL,
  average_confidence DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    v.id as vendor_id,
    v.name as vendor_name,
    v.gstin as vendor_gstin,
    stats.total_documents,
    stats.accuracy_rate,
    stats.average_confidence
  FROM vendors v
  CROSS JOIN LATERAL calculate_vendor_accuracy(v.id, p_start_date, p_end_date) stats
  WHERE stats.total_documents > 0
    AND (stats.accuracy_rate < p_accuracy_threshold OR stats.average_confidence < 0.80)
  ORDER BY stats.accuracy_rate ASC;
END;
$$ LANGUAGE plpgsql;

-- Function: Update vendor accuracy cache
CREATE OR REPLACE FUNCTION update_vendor_accuracy_cache(
  p_vendor_id UUID,
  p_period_start DATE,
  p_period_end DATE
)
RETURNS VOID AS $$
DECLARE
  v_stats RECORD;
  v_field_accuracy JSONB;
BEGIN
  -- Calculate accuracy stats
  SELECT * INTO v_stats
  FROM calculate_vendor_accuracy(
    p_vendor_id,
    p_period_start::TIMESTAMP WITH TIME ZONE,
    p_period_end::TIMESTAMP WITH TIME ZONE
  );
  
  -- Calculate field-level accuracy (simplified)
  SELECT jsonb_object_agg(
    field_name,
    jsonb_build_object(
      'total', COUNT(*),
      'corrected', COUNT(*) FILTER (WHERE c.id IS NOT NULL),
      'accuracy', CASE 
        WHEN COUNT(*) > 0 THEN 
          (COUNT(*) - COUNT(*) FILTER (WHERE c.id IS NOT NULL))::DECIMAL / COUNT(*)
        ELSE 0
      END
    )
  ) INTO v_field_accuracy
  FROM (
    SELECT DISTINCT 
      d.id,
      jsonb_object_keys(d.extracted_data) as field_name
    FROM ocr_documents d
    WHERE d.vendor_id = p_vendor_id
      AND d.created_at BETWEEN p_period_start AND p_period_end
  ) fields
  LEFT JOIN ocr_corrections c ON c.document_id = fields.id AND c.field_name = fields.field_name;
  
  -- Insert or update cache
  INSERT INTO vendor_accuracy_cache (
    vendor_id,
    period_start,
    period_end,
    total_documents,
    documents_with_corrections,
    accuracy_rate,
    average_confidence,
    needs_manual_review,
    field_accuracy,
    calculated_at
  ) VALUES (
    p_vendor_id,
    p_period_start,
    p_period_end,
    v_stats.total_documents,
    v_stats.documents_with_corrections,
    v_stats.accuracy_rate,
    v_stats.average_confidence,
    v_stats.accuracy_rate < 0.85 OR v_stats.average_confidence < 0.80,
    v_field_accuracy,
    NOW()
  )
  ON CONFLICT (vendor_id, period_start, period_end)
  DO UPDATE SET
    total_documents = EXCLUDED.total_documents,
    documents_with_corrections = EXCLUDED.documents_with_corrections,
    accuracy_rate = EXCLUDED.accuracy_rate,
    average_confidence = EXCLUDED.average_confidence,
    needs_manual_review = EXCLUDED.needs_manual_review,
    field_accuracy = EXCLUDED.field_accuracy,
    calculated_at = NOW(),
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql;

-- Function: Get accuracy trend
CREATE OR REPLACE FUNCTION get_accuracy_trend(
  p_days INTEGER DEFAULT 30,
  p_vendor_id UUID DEFAULT NULL
)
RETURNS TABLE (
  date DATE,
  accuracy DECIMAL,
  confidence DECIMAL,
  documents_processed BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    d.created_at::DATE as date,
    AVG(CASE 
      WHEN c.document_id IS NULL THEN 1.0
      ELSE 0.0
    END) as accuracy,
    AVG((d.confidence_scores->>'overall')::DECIMAL) as confidence,
    COUNT(DISTINCT d.id) as documents_processed
  FROM ocr_documents d
  LEFT JOIN ocr_corrections c ON c.document_id = d.id
  WHERE d.created_at >= NOW() - (p_days || ' days')::INTERVAL
    AND d.processing_status = 'completed'
    AND (p_vendor_id IS NULL OR d.vendor_id = p_vendor_id)
  GROUP BY d.created_at::DATE
  ORDER BY date DESC;
END;
$$ LANGUAGE plpgsql;

-- Trigger: Update updated_at timestamp
CREATE TRIGGER update_ocr_documents_updated_at
  BEFORE UPDATE ON ocr_documents
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_vendor_accuracy_cache_updated_at
  BEFORE UPDATE ON vendor_accuracy_cache
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Trigger: Auto-flag documents needing review
CREATE OR REPLACE FUNCTION auto_flag_needs_review()
RETURNS TRIGGER AS $$
BEGIN
  -- Flag if confidence is low
  IF (NEW.confidence_scores->>'overall')::DECIMAL < 0.80 THEN
    NEW.needs_manual_review = true;
    NEW.processing_status = 'needs_review';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_auto_flag_needs_review
  BEFORE INSERT OR UPDATE ON ocr_documents
  FOR EACH ROW
  EXECUTE FUNCTION auto_flag_needs_review();

-- Row Level Security (RLS)
ALTER TABLE ocr_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_accuracy_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE accuracy_reports ENABLE ROW LEVEL SECURITY;

-- RLS Policies for ocr_documents
CREATE POLICY "Users can view documents from their company"
  ON ocr_documents FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM vendors v
      WHERE v.id = ocr_documents.vendor_id
      AND v.company_id IN (
        SELECT company_id FROM user_companies WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can insert documents for their company"
  ON ocr_documents FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM vendors v
      WHERE v.id = ocr_documents.vendor_id
      AND v.company_id IN (
        SELECT company_id FROM user_companies WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can update documents from their company"
  ON ocr_documents FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM vendors v
      WHERE v.id = ocr_documents.vendor_id
      AND v.company_id IN (
        SELECT company_id FROM user_companies WHERE user_id = auth.uid()
      )
    )
  );

-- RLS Policies for vendor_accuracy_cache
CREATE POLICY "Users can view accuracy cache for their company vendors"
  ON vendor_accuracy_cache FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM vendors v
      WHERE v.id = vendor_accuracy_cache.vendor_id
      AND v.company_id IN (
        SELECT company_id FROM user_companies WHERE user_id = auth.uid()
      )
    )
  );

-- RLS Policies for accuracy_reports
CREATE POLICY "Users can view their own reports"
  ON accuracy_reports FOR SELECT
  USING (generated_by = auth.uid());

CREATE POLICY "Users can insert their own reports"
  ON accuracy_reports FOR INSERT
  WITH CHECK (generated_by = auth.uid());

-- Comments
COMMENT ON TABLE ocr_documents IS 'Stores OCR processed documents with vendor information for accuracy tracking';
COMMENT ON TABLE vendor_accuracy_cache IS 'Caches vendor accuracy metrics for performance optimization';
COMMENT ON TABLE accuracy_reports IS 'Stores generated accuracy reports for historical tracking';

COMMENT ON FUNCTION calculate_vendor_accuracy IS 'Calculate OCR accuracy metrics for a specific vendor and time period';
COMMENT ON FUNCTION get_vendors_needing_review IS 'Get list of vendors with accuracy below threshold requiring manual review';
COMMENT ON FUNCTION update_vendor_accuracy_cache IS 'Update cached accuracy metrics for a vendor and period';
COMMENT ON FUNCTION get_accuracy_trend IS 'Get accuracy trend over time for overall system or specific vendor';
