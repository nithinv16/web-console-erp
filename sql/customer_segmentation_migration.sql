-- Customer Segmentation Migration
-- Requirements: 7.7 - Customer segmentation by revenue, region, and product preferences
-- Task 52: Customer Segmentation

-- =====================================================================================
-- CUSTOMER SEGMENTS TABLE
-- =====================================================================================
-- Stores custom segment definitions
CREATE TABLE IF NOT EXISTS customer_segments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    segment_name VARCHAR(100) NOT NULL,
    segment_type VARCHAR(50) NOT NULL, -- 'rfm', 'custom', 'revenue', 'region', 'product'
    description TEXT,
    
    -- Segment criteria (stored as JSONB for flexibility)
    criteria JSONB NOT NULL DEFAULT '{}',
    
    -- RFM scores (if applicable)
    rfm_recency_min INTEGER,
    rfm_recency_max INTEGER,
    rfm_frequency_min INTEGER,
    rfm_frequency_max INTEGER,
    rfm_monetary_min DECIMAL(15, 2),
    rfm_monetary_max DECIMAL(15, 2),
    
    -- Segment metadata
    customer_count INTEGER DEFAULT 0,
    total_revenue DECIMAL(15, 2) DEFAULT 0,
    average_order_value DECIMAL(15, 2) DEFAULT 0,
    last_calculated_at TIMESTAMP WITH TIME ZONE,
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    is_system_segment BOOLEAN DEFAULT false, -- System-generated vs user-created
    
    -- Audit fields
    created_by UUID REFERENCES profiles(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT unique_segment_name_per_company UNIQUE(company_id, segment_name)
);

-- =====================================================================================
-- CUSTOMER SEGMENT MEMBERS TABLE
-- =====================================================================================
-- Junction table linking customers to segments
CREATE TABLE IF NOT EXISTS customer_segment_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    segment_id UUID NOT NULL REFERENCES customer_segments(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    
    -- RFM scores for this customer
    rfm_recency_score INTEGER, -- 1-5 (5 = most recent)
    rfm_frequency_score INTEGER, -- 1-5 (5 = most frequent)
    rfm_monetary_score INTEGER, -- 1-5 (5 = highest value)
    rfm_score VARCHAR(3), -- Combined score e.g., "555"
    
    -- Customer metrics at time of segmentation
    last_order_date TIMESTAMP WITH TIME ZONE,
    days_since_last_order INTEGER,
    total_orders INTEGER DEFAULT 0,
    total_revenue DECIMAL(15, 2) DEFAULT 0,
    average_order_value DECIMAL(15, 2) DEFAULT 0,
    
    -- Audit fields
    added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    calculated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT unique_customer_per_segment UNIQUE(segment_id, customer_id)
);

-- =====================================================================================
-- MARKETING CAMPAIGNS TABLE
-- =====================================================================================
-- Stores targeted marketing campaigns
CREATE TABLE IF NOT EXISTS marketing_campaigns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    campaign_name VARCHAR(200) NOT NULL,
    campaign_type VARCHAR(50) NOT NULL, -- 'email', 'sms', 'notification', 'discount'
    description TEXT,
    
    -- Campaign targeting
    target_segment_ids UUID[] DEFAULT '{}', -- Array of segment IDs
    
    -- Campaign content
    subject VARCHAR(500),
    message TEXT,
    
    -- Discount/Offer details (if applicable)
    discount_type VARCHAR(50), -- 'percentage', 'fixed', 'free_shipping'
    discount_value DECIMAL(15, 2),
    offer_code VARCHAR(50),
    
    -- Campaign schedule
    start_date TIMESTAMP WITH TIME ZONE,
    end_date TIMESTAMP WITH TIME ZONE,
    
    -- Campaign status
    status VARCHAR(50) DEFAULT 'draft', -- 'draft', 'scheduled', 'active', 'completed', 'cancelled'
    
    -- Campaign metrics
    target_customer_count INTEGER DEFAULT 0,
    sent_count INTEGER DEFAULT 0,
    opened_count INTEGER DEFAULT 0,
    clicked_count INTEGER DEFAULT 0,
    converted_count INTEGER DEFAULT 0,
    revenue_generated DECIMAL(15, 2) DEFAULT 0,
    
    -- Audit fields
    created_by UUID REFERENCES profiles(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT unique_campaign_name_per_company UNIQUE(company_id, campaign_name)
);

-- =====================================================================================
-- CAMPAIGN RECIPIENTS TABLE
-- =====================================================================================
-- Tracks individual campaign recipients and their responses
CREATE TABLE IF NOT EXISTS campaign_recipients (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    campaign_id UUID NOT NULL REFERENCES marketing_campaigns(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    
    -- Delivery status
    sent_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    opened_at TIMESTAMP WITH TIME ZONE,
    clicked_at TIMESTAMP WITH TIME ZONE,
    
    -- Conversion tracking
    converted BOOLEAN DEFAULT false,
    conversion_date TIMESTAMP WITH TIME ZONE,
    conversion_value DECIMAL(15, 2),
    order_id UUID, -- Reference to sales_orders if applicable
    
    -- Delivery details
    delivery_status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'sent', 'delivered', 'failed', 'bounced'
    delivery_error TEXT,
    
    -- Audit fields
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT unique_campaign_recipient UNIQUE(campaign_id, customer_id)
);

-- =====================================================================================
-- INDEXES
-- =====================================================================================

-- Customer Segments indexes
CREATE INDEX idx_customer_segments_company ON customer_segments(company_id);
CREATE INDEX idx_customer_segments_type ON customer_segments(segment_type);
CREATE INDEX idx_customer_segments_active ON customer_segments(is_active);
CREATE INDEX idx_customer_segments_criteria ON customer_segments USING gin(criteria);

-- Customer Segment Members indexes
CREATE INDEX idx_segment_members_segment ON customer_segment_members(segment_id);
CREATE INDEX idx_segment_members_customer ON customer_segment_members(customer_id);
CREATE INDEX idx_segment_members_rfm_score ON customer_segment_members(rfm_score);
CREATE INDEX idx_segment_members_recency ON customer_segment_members(rfm_recency_score);
CREATE INDEX idx_segment_members_frequency ON customer_segment_members(rfm_frequency_score);
CREATE INDEX idx_segment_members_monetary ON customer_segment_members(rfm_monetary_score);

-- Marketing Campaigns indexes
CREATE INDEX idx_campaigns_company ON marketing_campaigns(company_id);
CREATE INDEX idx_campaigns_status ON marketing_campaigns(status);
CREATE INDEX idx_campaigns_dates ON marketing_campaigns(start_date, end_date);
CREATE INDEX idx_campaigns_segments ON marketing_campaigns USING gin(target_segment_ids);

-- Campaign Recipients indexes
CREATE INDEX idx_campaign_recipients_campaign ON campaign_recipients(campaign_id);
CREATE INDEX idx_campaign_recipients_customer ON campaign_recipients(customer_id);
CREATE INDEX idx_campaign_recipients_status ON campaign_recipients(delivery_status);
CREATE INDEX idx_campaign_recipients_converted ON campaign_recipients(converted);

-- =====================================================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================================================

-- Enable RLS
ALTER TABLE customer_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_segment_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketing_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_recipients ENABLE ROW LEVEL SECURITY;

-- Customer Segments policies
CREATE POLICY customer_segments_select_policy ON customer_segments
    FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY customer_segments_insert_policy ON customer_segments
    FOR INSERT
    WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY customer_segments_update_policy ON customer_segments
    FOR UPDATE
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY customer_segments_delete_policy ON customer_segments
    FOR DELETE
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        AND is_system_segment = false
    );

-- Customer Segment Members policies
CREATE POLICY segment_members_select_policy ON customer_segment_members
    FOR SELECT
    USING (
        segment_id IN (
            SELECT id FROM customer_segments WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY segment_members_insert_policy ON customer_segment_members
    FOR INSERT
    WITH CHECK (
        segment_id IN (
            SELECT id FROM customer_segments WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY segment_members_delete_policy ON customer_segment_members
    FOR DELETE
    USING (
        segment_id IN (
            SELECT id FROM customer_segments WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- Marketing Campaigns policies
CREATE POLICY campaigns_select_policy ON marketing_campaigns
    FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY campaigns_insert_policy ON marketing_campaigns
    FOR INSERT
    WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY campaigns_update_policy ON marketing_campaigns
    FOR UPDATE
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY campaigns_delete_policy ON marketing_campaigns
    FOR DELETE
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- Campaign Recipients policies
CREATE POLICY recipients_select_policy ON campaign_recipients
    FOR SELECT
    USING (
        campaign_id IN (
            SELECT id FROM marketing_campaigns WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY recipients_insert_policy ON campaign_recipients
    FOR INSERT
    WITH CHECK (
        campaign_id IN (
            SELECT id FROM marketing_campaigns WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY recipients_update_policy ON campaign_recipients
    FOR UPDATE
    USING (
        campaign_id IN (
            SELECT id FROM marketing_campaigns WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- =====================================================================================
-- FUNCTIONS
-- =====================================================================================

-- Function to calculate RFM scores for all customers in a company
CREATE OR REPLACE FUNCTION calculate_rfm_scores(p_company_id UUID)
RETURNS TABLE(
    customer_id UUID,
    recency_score INTEGER,
    frequency_score INTEGER,
    monetary_score INTEGER,
    rfm_score VARCHAR(3),
    last_order_date TIMESTAMP WITH TIME ZONE,
    days_since_last_order INTEGER,
    total_orders INTEGER,
    total_revenue DECIMAL(15, 2)
) AS $$
BEGIN
    RETURN QUERY
    WITH customer_metrics AS (
        SELECT 
            c.id,
            MAX(so.order_date) as last_order,
            EXTRACT(DAY FROM (NOW() - MAX(so.order_date)))::INTEGER as days_since_last,
            COUNT(so.id)::INTEGER as order_count,
            COALESCE(SUM(so.total_amount), 0) as revenue
        FROM customers c
        LEFT JOIN sales_orders so ON so.customer_id = c.id AND so.status != 'cancelled'
        WHERE c.company_id = p_company_id AND c.status = 'active'
        GROUP BY c.id
    ),
    rfm_percentiles AS (
        SELECT
            PERCENTILE_CONT(0.2) WITHIN GROUP (ORDER BY days_since_last) as r_20,
            PERCENTILE_CONT(0.4) WITHIN GROUP (ORDER BY days_since_last) as r_40,
            PERCENTILE_CONT(0.6) WITHIN GROUP (ORDER BY days_since_last) as r_60,
            PERCENTILE_CONT(0.8) WITHIN GROUP (ORDER BY days_since_last) as r_80,
            PERCENTILE_CONT(0.2) WITHIN GROUP (ORDER BY order_count) as f_20,
            PERCENTILE_CONT(0.4) WITHIN GROUP (ORDER BY order_count) as f_40,
            PERCENTILE_CONT(0.6) WITHIN GROUP (ORDER BY order_count) as f_60,
            PERCENTILE_CONT(0.8) WITHIN GROUP (ORDER BY order_count) as f_80,
            PERCENTILE_CONT(0.2) WITHIN GROUP (ORDER BY revenue) as m_20,
            PERCENTILE_CONT(0.4) WITHIN GROUP (ORDER BY revenue) as m_40,
            PERCENTILE_CONT(0.6) WITHIN GROUP (ORDER BY revenue) as m_60,
            PERCENTILE_CONT(0.8) WITHIN GROUP (ORDER BY revenue) as m_80
        FROM customer_metrics
    )
    SELECT
        cm.id,
        CASE 
            WHEN cm.days_since_last <= rp.r_20 THEN 5
            WHEN cm.days_since_last <= rp.r_40 THEN 4
            WHEN cm.days_since_last <= rp.r_60 THEN 3
            WHEN cm.days_since_last <= rp.r_80 THEN 2
            ELSE 1
        END::INTEGER as recency_score,
        CASE 
            WHEN cm.order_count >= rp.f_80 THEN 5
            WHEN cm.order_count >= rp.f_60 THEN 4
            WHEN cm.order_count >= rp.f_40 THEN 3
            WHEN cm.order_count >= rp.f_20 THEN 2
            ELSE 1
        END::INTEGER as frequency_score,
        CASE 
            WHEN cm.revenue >= rp.m_80 THEN 5
            WHEN cm.revenue >= rp.m_60 THEN 4
            WHEN cm.revenue >= rp.m_40 THEN 3
            WHEN cm.revenue >= rp.m_20 THEN 2
            ELSE 1
        END::INTEGER as monetary_score,
        (
            CASE 
                WHEN cm.days_since_last <= rp.r_20 THEN '5'
                WHEN cm.days_since_last <= rp.r_40 THEN '4'
                WHEN cm.days_since_last <= rp.r_60 THEN '3'
                WHEN cm.days_since_last <= rp.r_80 THEN '2'
                ELSE '1'
            END ||
            CASE 
                WHEN cm.order_count >= rp.f_80 THEN '5'
                WHEN cm.order_count >= rp.f_60 THEN '4'
                WHEN cm.order_count >= rp.f_40 THEN '3'
                WHEN cm.order_count >= rp.f_20 THEN '2'
                ELSE '1'
            END ||
            CASE 
                WHEN cm.revenue >= rp.m_80 THEN '5'
                WHEN cm.revenue >= rp.m_60 THEN '4'
                WHEN cm.revenue >= rp.m_40 THEN '3'
                WHEN cm.revenue >= rp.m_20 THEN '2'
                ELSE '1'
            END
        )::VARCHAR(3) as rfm_score,
        cm.last_order,
        cm.days_since_last,
        cm.order_count,
        cm.revenue
    FROM customer_metrics cm
    CROSS JOIN rfm_percentiles rp;
END;
$$ LANGUAGE plpgsql;

-- Function to update segment member counts
CREATE OR REPLACE FUNCTION update_segment_counts()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE customer_segments
    SET 
        customer_count = (
            SELECT COUNT(*) 
            FROM customer_segment_members 
            WHERE segment_id = NEW.segment_id
        ),
        total_revenue = (
            SELECT COALESCE(SUM(total_revenue), 0)
            FROM customer_segment_members
            WHERE segment_id = NEW.segment_id
        ),
        average_order_value = (
            SELECT COALESCE(AVG(average_order_value), 0)
            FROM customer_segment_members
            WHERE segment_id = NEW.segment_id
        ),
        last_calculated_at = NOW()
    WHERE id = NEW.segment_id;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update segment counts
CREATE TRIGGER update_segment_counts_trigger
AFTER INSERT OR DELETE ON customer_segment_members
FOR EACH ROW
EXECUTE FUNCTION update_segment_counts();

-- =====================================================================================
-- SEED DATA - Default RFM Segments
-- =====================================================================================

-- Insert default RFM segments (will be created per company on first use)
-- These are templates that can be instantiated per company

COMMENT ON TABLE customer_segments IS 'Stores customer segment definitions including RFM and custom segments';
COMMENT ON TABLE customer_segment_members IS 'Junction table linking customers to segments with their RFM scores';
COMMENT ON TABLE marketing_campaigns IS 'Stores targeted marketing campaigns for customer segments';
COMMENT ON TABLE campaign_recipients IS 'Tracks individual campaign recipients and their responses';

