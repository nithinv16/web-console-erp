-- Add INSERT policy for companies table
-- Run this in Supabase SQL Editor

-- Superseded by 20261031000000_security_hardening.sql (companies.owner_id + owner-only RLS).
CREATE POLICY "Users can create companies" ON companies FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());