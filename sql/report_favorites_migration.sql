-- Report Favorites Migration
-- Requirements: 16.10
-- Allows users to save report configurations as favorites for quick access

-- ============================================================================
-- USER FAVORITE REPORTS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_favorite_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  report_id TEXT NOT NULL,
  report_name TEXT NOT NULL,
  saved_configuration JSONB, -- Stores filters, parameters, etc.
  display_order INTEGER DEFAULT 0,
  is_shared BOOLEAN DEFAULT false,
  shared_with_team_ids UUID[], -- Array of team IDs if shared
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure user can't have duplicate favorites for same report
  UNIQUE(user_id, report_id)
);

-- ============================================================================
-- SHARED REPORT FAVORITES TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS shared_report_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  favorite_id UUID NOT NULL REFERENCES user_favorite_reports(id) ON DELETE CASCADE,
  shared_by_user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  shared_with_user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  shared_with_team_id UUID, -- Reference to teams table if exists
  access_level TEXT CHECK (access_level IN ('view', 'edit')) DEFAULT 'view',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure unique sharing per user/team
  UNIQUE(favorite_id, shared_with_user_id),
  UNIQUE(favorite_id, shared_with_team_id)
);

-- ============================================================================
-- INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_user_favorite_reports_user_id 
  ON user_favorite_reports(user_id);

CREATE INDEX IF NOT EXISTS idx_user_favorite_reports_report_id 
  ON user_favorite_reports(report_id);

CREATE INDEX IF NOT EXISTS idx_user_favorite_reports_is_shared 
  ON user_favorite_reports(is_shared) WHERE is_shared = true;

CREATE INDEX IF NOT EXISTS idx_shared_report_favorites_shared_with_user 
  ON shared_report_favorites(shared_with_user_id);

CREATE INDEX IF NOT EXISTS idx_shared_report_favorites_shared_with_team 
  ON shared_report_favorites(shared_with_team_id);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE user_favorite_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_report_favorites ENABLE ROW LEVEL SECURITY;

-- Users can view their own favorites
CREATE POLICY user_favorite_reports_select_own 
  ON user_favorite_reports FOR SELECT 
  USING (auth.uid() = user_id);

-- Users can view favorites shared with them
CREATE POLICY user_favorite_reports_select_shared 
  ON user_favorite_reports FOR SELECT 
  USING (
    is_shared = true AND (
      auth.uid() = ANY(shared_with_team_ids) OR
      EXISTS (
        SELECT 1 FROM shared_report_favorites 
        WHERE favorite_id = user_favorite_reports.id 
        AND shared_with_user_id = auth.uid()
      )
    )
  );

-- Users can insert their own favorites
CREATE POLICY user_favorite_reports_insert_own 
  ON user_favorite_reports FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own favorites
CREATE POLICY user_favorite_reports_update_own 
  ON user_favorite_reports FOR UPDATE 
  USING (auth.uid() = user_id);

-- Users can delete their own favorites
CREATE POLICY user_favorite_reports_delete_own 
  ON user_favorite_reports FOR DELETE 
  USING (auth.uid() = user_id);

-- Shared favorites policies
CREATE POLICY shared_report_favorites_select 
  ON shared_report_favorites FOR SELECT 
  USING (
    shared_by_user_id = auth.uid() OR 
    shared_with_user_id = auth.uid()
  );

CREATE POLICY shared_report_favorites_insert 
  ON shared_report_favorites FOR INSERT 
  WITH CHECK (shared_by_user_id = auth.uid());

CREATE POLICY shared_report_favorites_delete 
  ON shared_report_favorites FOR DELETE 
  USING (shared_by_user_id = auth.uid());

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_user_favorite_reports_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update updated_at
CREATE TRIGGER user_favorite_reports_updated_at_trigger
  BEFORE UPDATE ON user_favorite_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_user_favorite_reports_updated_at();

-- Function to get user's accessible favorites (own + shared)
CREATE OR REPLACE FUNCTION get_user_accessible_favorites(p_user_id UUID)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  report_id TEXT,
  report_name TEXT,
  saved_configuration JSONB,
  display_order INTEGER,
  is_shared BOOLEAN,
  is_owner BOOLEAN,
  access_level TEXT,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ufr.id,
    ufr.user_id,
    ufr.report_id,
    ufr.report_name,
    ufr.saved_configuration,
    ufr.display_order,
    ufr.is_shared,
    (ufr.user_id = p_user_id) as is_owner,
    CASE 
      WHEN ufr.user_id = p_user_id THEN 'owner'
      ELSE COALESCE(srf.access_level, 'view')
    END as access_level,
    ufr.created_at,
    ufr.updated_at
  FROM user_favorite_reports ufr
  LEFT JOIN shared_report_favorites srf 
    ON srf.favorite_id = ufr.id 
    AND srf.shared_with_user_id = p_user_id
  WHERE 
    ufr.user_id = p_user_id OR
    (ufr.is_shared = true AND srf.shared_with_user_id = p_user_id)
  ORDER BY ufr.display_order, ufr.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE user_favorite_reports IS 'Stores user favorite report configurations for quick access';
COMMENT ON TABLE shared_report_favorites IS 'Manages sharing of favorite reports between users and teams';
COMMENT ON COLUMN user_favorite_reports.saved_configuration IS 'JSON object storing report filters, parameters, and display preferences';
COMMENT ON COLUMN user_favorite_reports.display_order IS 'Order in which favorites are displayed (lower numbers first)';
COMMENT ON COLUMN user_favorite_reports.is_shared IS 'Whether this favorite is shared with other users/teams';
COMMENT ON COLUMN user_favorite_reports.shared_with_team_ids IS 'Array of team IDs this favorite is shared with';
