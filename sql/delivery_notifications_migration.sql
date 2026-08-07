-- Delivery Notifications Migration
-- Adds support for real-time delivery updates via SMS/WhatsApp

-- Create delivery_notifications table
CREATE TABLE IF NOT EXISTS delivery_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('dispatched', 'in_transit', 'nearby', 'delivered', 'failed')),
  message TEXT NOT NULL,
  estimated_delivery_time TIMESTAMPTZ,
  current_lat DECIMAL(10, 8),
  current_lng DECIMAL(11, 8),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notification_type TEXT NOT NULL CHECK (notification_type IN ('sms', 'whatsapp', 'both', 'none')),
  delivery_confirmed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_delivery_notifications_order_id 
  ON delivery_notifications(order_id);

CREATE INDEX IF NOT EXISTS idx_delivery_notifications_status 
  ON delivery_notifications(status);

CREATE INDEX IF NOT EXISTS idx_delivery_notifications_sent_at 
  ON delivery_notifications(sent_at DESC);

-- Add RLS policies
ALTER TABLE delivery_notifications ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view notifications for their company's orders
CREATE POLICY delivery_notifications_select_policy ON delivery_notifications
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = delivery_notifications.order_id
      AND o.company_id = auth.jwt() ->> 'company_id'
    )
  );

-- Policy: Users can insert notifications for their company's orders
CREATE POLICY delivery_notifications_insert_policy ON delivery_notifications
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = delivery_notifications.order_id
      AND o.company_id = auth.jwt() ->> 'company_id'
    )
  );

-- Policy: Users can update notifications for their company's orders
CREATE POLICY delivery_notifications_update_policy ON delivery_notifications
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = delivery_notifications.order_id
      AND o.company_id = auth.jwt() ->> 'company_id'
    )
  );

-- Add trigger for updated_at
CREATE OR REPLACE FUNCTION update_delivery_notifications_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER delivery_notifications_updated_at_trigger
  BEFORE UPDATE ON delivery_notifications
  FOR EACH ROW
  EXECUTE FUNCTION update_delivery_notifications_updated_at();

-- Add estimated_delivery_time column to orders table if not exists
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'orders' 
    AND column_name = 'estimated_delivery_time'
  ) THEN
    ALTER TABLE orders ADD COLUMN estimated_delivery_time TIMESTAMPTZ;
  END IF;
END $$;

-- Add delivery_lat and delivery_lng columns to orders table if not exists
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'orders' 
    AND column_name = 'delivery_lat'
  ) THEN
    ALTER TABLE orders ADD COLUMN delivery_lat DECIMAL(10, 8);
    ALTER TABLE orders ADD COLUMN delivery_lng DECIMAL(11, 8);
  END IF;
END $$;

-- Add delivery_notes column to orders table if not exists
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'orders' 
    AND column_name = 'delivery_notes'
  ) THEN
    ALTER TABLE orders ADD COLUMN delivery_notes TEXT;
  END IF;
END $$;

-- Create function to get latest delivery status
CREATE OR REPLACE FUNCTION get_latest_delivery_status(p_order_id UUID)
RETURNS TABLE (
  status TEXT,
  message TEXT,
  estimated_delivery_time TIMESTAMPTZ,
  sent_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    dn.status,
    dn.message,
    dn.estimated_delivery_time,
    dn.sent_at
  FROM delivery_notifications dn
  WHERE dn.order_id = p_order_id
  ORDER BY dn.sent_at DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to calculate estimated delivery time
CREATE OR REPLACE FUNCTION calculate_estimated_delivery_time(
  p_current_lat DECIMAL,
  p_current_lng DECIMAL,
  p_destination_lat DECIMAL,
  p_destination_lng DECIMAL,
  p_average_speed_kmh INTEGER DEFAULT 30
)
RETURNS TIMESTAMPTZ AS $$
DECLARE
  v_distance_km DECIMAL;
  v_time_hours DECIMAL;
  v_buffer_hours DECIMAL;
  v_total_hours DECIMAL;
  v_estimated_time TIMESTAMPTZ;
BEGIN
  -- Calculate distance using Haversine formula
  v_distance_km := (
    6371 * acos(
      cos(radians(p_current_lat)) * 
      cos(radians(p_destination_lat)) * 
      cos(radians(p_destination_lng) - radians(p_current_lng)) + 
      sin(radians(p_current_lat)) * 
      sin(radians(p_destination_lat))
    )
  );
  
  -- Calculate time in hours
  v_time_hours := v_distance_km / p_average_speed_kmh;
  
  -- Add 20% buffer for traffic, stops, etc.
  v_buffer_hours := v_time_hours * 0.2;
  v_total_hours := v_time_hours + v_buffer_hours;
  
  -- Calculate estimated time
  v_estimated_time := NOW() + (v_total_hours || ' hours')::INTERVAL;
  
  RETURN v_estimated_time;
END;
$$ LANGUAGE plpgsql;

-- Grant permissions
GRANT SELECT, INSERT, UPDATE ON delivery_notifications TO authenticated;
GRANT EXECUTE ON FUNCTION get_latest_delivery_status TO authenticated;
GRANT EXECUTE ON FUNCTION calculate_estimated_delivery_time TO authenticated;

-- Add comments
COMMENT ON TABLE delivery_notifications IS 'Stores delivery notification history for real-time customer updates';
COMMENT ON COLUMN delivery_notifications.status IS 'Current delivery status: dispatched, in_transit, nearby, delivered, failed';
COMMENT ON COLUMN delivery_notifications.notification_type IS 'Type of notification sent: sms, whatsapp, both, or none';
COMMENT ON COLUMN delivery_notifications.estimated_delivery_time IS 'Calculated estimated time of arrival';
COMMENT ON FUNCTION get_latest_delivery_status IS 'Returns the most recent delivery status for an order';
COMMENT ON FUNCTION calculate_estimated_delivery_time IS 'Calculates ETA based on distance and average speed';
