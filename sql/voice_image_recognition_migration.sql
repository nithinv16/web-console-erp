-- AI Voice & Image Recognition Schema
-- Phase 27: Field Operations Support

-- =============================================
-- Voice Recordings Table
-- =============================================
CREATE TABLE IF NOT EXISTS voice_recordings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  recording_url TEXT NOT NULL, -- S3 bucket URL
  duration_seconds INTEGER,
  language TEXT DEFAULT 'en-IN', -- 'hi-IN', 'en-IN', 'ta-IN', 'mr-IN'
  
  -- Transcription
  transcribed_text TEXT,
  confidence_score DECIMAL(5,2), -- 0-100
  transcription_status TEXT DEFAULT 'pending' CHECK (transcription_status IN ('pending', 'processing', 'completed', 'failed')),
  
  -- Intent recognition
  intent TEXT, -- 'order_entry', 'check_stock', 'create_invoice', 'payment_status'
  entities JSONB, -- Extracted entities: product names, quantities, etc.
  
  -- Processing
  processed_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_voice_recordings_org ON voice_recordings(organization_id);
CREATE INDEX idx_voice_recordings_user ON voice_recordings(user_id);
CREATE INDEX idx_voice_recordings_status ON voice_recordings(transcription_status);
CREATE INDEX idx_voice_recordings_created ON voice_recordings(created_at DESC);

-- =============================================
-- Product Images Table
-- =============================================
CREATE TABLE IF NOT EXISTS product_images (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  image_url TEXT NOT NULL, -- S3 bucket URL
  image_type TEXT CHECK (image_type IN ('packaging', 'shelf', 'label', 'barcode')),
  
  -- Recognition results
  recognized_product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  recognition_confidence DECIMAL(5,2), -- 0-100
  recognition_labels JSONB, -- AWS Rekognition labels
  
 -- OCR results (for labels)
  extracted_text TEXT,
  mrp DECIMAL(15,2),
  batch_number TEXT,
  expiry_date DATE,
  
  -- Barcode
  barcode_value TEXT,
  barcode_format TEXT, -- 'EAN13', 'UPC', 'QR'
  
  -- Processing
  processing_status TEXT DEFAULT 'pending' CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed')),
  processed_at TIMESTAMPTZ,
  error_message TEXT,
  
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_product_images_org ON product_images(organization_id);
CREATE INDEX idx_product_images_product ON product_images(product_id);
CREATE INDEX idx_product_images_type ON product_images(image_type);
CREATE INDEX idx_product_images_barcode ON product_images(barcode_value);
CREATE INDEX idx_product_images_created ON product_images(created_at DESC);

-- =============================================
-- Customer Check-ins Table (GPS)
-- =============================================
CREATE TABLE IF NOT EXISTS customer_checkins (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  
  -- Location
  latitude DECIMAL(10,8) NOT NULL,
  longitude DECIMAL(11,8) NOT NULL,
  location_accuracy DECIMAL(10,2), -- meters
  address TEXT,
  
  -- Photo verification
  checkin_photo_url TEXT,
  photo_verified BOOLEAN DEFAULT false,
  
  -- Visit details
  checkin_time TIMESTAMPTZ DEFAULT NOW(),
  checkout_time TIMESTAMPTZ,
  visit_duration_minutes INTEGER,
  visit_purpose TEXT, -- 'sales', 'collection', 'support', 'delivery'
  visit_notes TEXT,
  
  -- Distance tracking
  distance_from_office_km DECIMAL(10,2),
  travel_time_minutes INTEGER,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_checkins_org ON customer_checkins(organization_id);
CREATE INDEX idx_checkins_user ON customer_checkins(user_id);
CREATE INDEX idx_checkins_customer ON customer_checkins(customer_id);
CREATE INDEX idx_checkins_time ON customer_checkins(checkin_time DESC);
CREATE INDEX idx_checkins_location ON customer_checkins(latitude, longitude);

-- =============================================
-- Shelf Stock Analysis Table
-- =============================================
CREATE TABLE IF NOT EXISTS shelf_stock_analysis (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  shelf_photo_url TEXT NOT NULL,
  
  -- Analysis results
  detected_products JSONB, -- Array of {product_id, estimated_quantity, confidence}
  out_of_stock_products JSONB, -- Array of product_ids
  low_stock_products JSONB, -- Array of {product_id, estimated_quantity}
  
  -- Recommendations
  reorder_suggestions JSONB, -- Array of {product_id, suggested_quantity}
  total_estimated_value DECIMAL(15,2),
  
  -- Processing
  analysis_status TEXT DEFAULT 'pending' CHECK (analysis_status IN ('pending', 'processing', 'completed', 'failed')),
  analyzed_at TIMESTAMPTZ,
  error_message TEXT,
  
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_shelf_analysis_org ON shelf_stock_analysis(organization_id);
CREATE INDEX idx_shelf_analysis_customer ON shelf_stock_analysis(customer_id);
CREATE INDEX idx_shelf_analysis_status ON shelf_stock_analysis(analysis_status);
CREATE INDEX idx_shelf_analysis_created ON shelf_stock_analysis(created_at DESC);

-- =============================================
-- Voice Commands Log Table
-- =============================================
CREATE TABLE IF NOT EXISTS voice_commands_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  voice_recording_id UUID REFERENCES voice_recordings(id) ON DELETE SET NULL,
  
  -- Command
  command_text TEXT NOT NULL,
  command_type TEXT, -- 'show_stock', 'create_invoice', 'check_payment', 'find_customer'
  command_params JSONB, -- Extracted parameters
  
  -- Execution
  execution_status TEXT DEFAULT 'pending' CHECK (execution_status IN ('pending', 'executing', 'completed', 'failed')),
  execution_result JSONB,
  error_message TEXT,
  
  -- Voice feedback
  feedback_text TEXT, -- Text-to-speech response
  feedback_audio_url TEXT, -- Generated audio URL
  feedback_delivered BOOLEAN DEFAULT false,
  
  executed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_voice_commands_org ON voice_commands_log(organization_id);
CREATE INDEX idx_voice_commands_user ON voice_commands_log(user_id);
CREATE INDEX idx_voice_commands_type ON voice_commands_log(command_type);
CREATE INDEX idx_voice_commands_status ON voice_commands_log(execution_status);
CREATE INDEX idx_voice_commands_created ON voice_commands_log(created_at DESC);

-- =============================================
-- Offline Sync Queue Table
-- =============================================
CREATE TABLE IF NOT EXISTS offline_sync_queue (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  
  -- Data
  data_type TEXT NOT NULL, -- 'voice_recording', 'product_image', 'checkin', 'command'
  data_payload JSONB NOT NULL,
  local_file_path TEXT, -- For voice/image files
  file_size_bytes INTEGER,
  
  -- Sync status
  sync_status TEXT DEFAULT 'queued' CHECK (sync_status IN ('queued', 'syncing', 'completed', 'failed')),
  sync_attempts INTEGER DEFAULT 0,
  last_sync_attempt TIMESTAMPTZ,
  synced_at TIMESTAMPTZ,
  error_message TEXT,
  
  -- Priority
  priority INTEGER DEFAULT 5, -- 1-10, higher = more important
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_offline_sync_org ON offline_sync_queue(organization_id);
CREATE INDEX idx_offline_sync_user ON offline_sync_queue(user_id);
CREATE INDEX idx_offline_sync_status ON offline_sync_queue(sync_status);
CREATE INDEX idx_offline_sync_priority ON offline_sync_queue(priority DESC, created_at);

-- =============================================
-- Triggers for updated_at
-- =============================================
CREATE OR REPLACE FUNCTION update_voice_image_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- No updated_at columns in these tables, but keeping function for consistency

-- =============================================
-- Row Level Security
-- =============================================
ALTER TABLE voice_recordings ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE shelf_stock_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE voice_commands_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE offline_sync_queue ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY voice_recordings_policy ON voice_recordings
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY product_images_policy ON product_images
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY customer_checkins_policy ON customer_checkins
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY shelf_analysis_policy ON shelf_stock_analysis
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY voice_commands_policy ON voice_commands_log
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY offline_sync_policy ON offline_sync_queue
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

COMMENT ON TABLE voice_recordings IS 'Speech-to-text recordings with multilingual support';
COMMENT ON TABLE product_images IS 'Product photos for recognition, OCR, and barcode scanning';
COMMENT ON TABLE customer_checkins IS 'GPS-verified customer visit tracking';
COMMENT ON TABLE shelf_stock_analysis IS 'Shelf photo analysis for stock estimation';
COMMENT ON TABLE voice_commands_log IS 'Voice command execution log with TTS feedback';
COMMENT ON TABLE offline_sync_queue IS 'Offline data sync queue for voice/image uploads';
