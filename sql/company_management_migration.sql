-- =====================================================
-- Company Management Module Migration
-- Task 7: Company Management Module
-- =====================================================
-- This script creates the companies table if it doesn't exist
-- and adds missing columns for comprehensive company management
-- =====================================================

-- Create companies table if it doesn't exist
CREATE TABLE IF NOT EXISTS companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    registration_number VARCHAR(100),
    gst_number VARCHAR(15),
    pan_number VARCHAR(10),
    address JSONB,
    phone VARCHAR(20),
    email VARCHAR(255),
    website VARCHAR(255),
    logo_url TEXT,
    subscription_plan VARCHAR(50) DEFAULT 'free',
    subscription_status VARCHAR(20) DEFAULT 'active',
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add missing address fields to companies table
ALTER TABLE companies ADD COLUMN IF NOT EXISTS city VARCHAR(100);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS state VARCHAR(100);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS postal_code VARCHAR(20);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS country VARCHAR(100) DEFAULT 'India';

-- Add subscription expiry tracking
ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMP WITH TIME ZONE;

-- Update existing companies to have default values
UPDATE companies 
SET 
  subscription_plan = COALESCE(subscription_plan, 'free'),
  subscription_status = COALESCE(subscription_status, 'active'),
  country = COALESCE(country, 'India')
WHERE subscription_plan IS NULL 
   OR subscription_status IS NULL 
   OR country IS NULL;

-- Create storage bucket for company assets if not exists
INSERT INTO storage.buckets (id, name, public)
VALUES ('company-assets', 'company-assets', true)
ON CONFLICT (id) DO NOTHING;

-- Set up RLS policies for company-assets bucket
-- Note: PostgreSQL doesn't support IF NOT EXISTS for CREATE POLICY, so we drop first
DROP POLICY IF EXISTS "Users can view company assets" ON storage.objects;
CREATE POLICY "Users can view company assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'company-assets');

DROP POLICY IF EXISTS "Authenticated users can upload company assets" ON storage.objects;
CREATE POLICY "Authenticated users can upload company assets"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'company-assets' 
  AND auth.role() = 'authenticated'
);

DROP POLICY IF EXISTS "Users can update their company assets" ON storage.objects;
CREATE POLICY "Users can update their company assets"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'company-assets' 
  AND auth.role() = 'authenticated'
);

DROP POLICY IF EXISTS "Users can delete their company assets" ON storage.objects;
CREATE POLICY "Users can delete their company assets"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'company-assets' 
  AND auth.role() = 'authenticated'
);

-- Create index for faster company lookups
CREATE INDEX IF NOT EXISTS idx_companies_name ON companies(name);
CREATE INDEX IF NOT EXISTS idx_companies_gst_number ON companies(gst_number) WHERE gst_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_companies_subscription_status ON companies(subscription_status);

-- Add updated_at trigger for companies table
CREATE OR REPLACE FUNCTION update_companies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS companies_updated_at_trigger ON companies;
CREATE TRIGGER companies_updated_at_trigger
    BEFORE UPDATE ON companies
    FOR EACH ROW
    EXECUTE FUNCTION update_companies_updated_at();

-- Add comment to table
COMMENT ON TABLE companies IS 'Stores company/organization information for multi-company ERP system';
COMMENT ON COLUMN companies.settings IS 'JSONB field for company-specific settings like fiscal year, currency, timezone, etc.';
COMMENT ON COLUMN companies.subscription_plan IS 'Subscription plan tier (free, basic, professional, enterprise)';
COMMENT ON COLUMN companies.subscription_status IS 'Current subscription status (active, inactive, suspended, cancelled)';
