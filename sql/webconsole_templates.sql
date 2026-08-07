-- ============================================================================
-- WEB-CONSOLE Template Configuration
-- Run this ONLY to add web-console specific templates
-- Uses existing valid categories: order, payment, delivery, marketing, support
-- ============================================================================

INSERT INTO whatsapp_template_config (template_key, template_name, authkey_template_id, category, description, variable_count, is_automatic, is_enabled, trigger_event) VALUES

-- AI/Support Templates (using 'support' category)
('AI_RESPONSE', 'AI Agent Response', NULL, 'support', 'General AI response - var1 (message)', 1, false, false, NULL),
('SALES_SUMMARY', 'Daily Sales Summary', NULL, 'marketing', 'Daily sales - var1-5 (date, total, orders, top_product, comparison)', 5, true, false, 'schedule.daily_summary'),
('CREDIT_ALERT', 'Credit Balance Alert', NULL, 'payment', 'Credit alert - var1-3 (customer, amount, due_date)', 3, true, false, 'credit.alert'),

-- Admin Notifications (using 'support' category)
('ADMIN_ALERT', 'Admin Alert', NULL, 'support', 'Admin notification - var1 (message)', 1, false, false, NULL),

-- Scheduled Reports (using 'marketing' category)
('WEEKLY_REPORT', 'Weekly Business Report', NULL, 'marketing', 'Weekly summary - var1-5', 5, true, false, 'schedule.weekly'),

-- Payment Reminders
('PAYMENT_COLLECTION_REMINDER', 'Payment Collection Reminder', NULL, 'payment', 'Pending payments - var1-3', 3, true, false, 'schedule.payment_collection')

ON CONFLICT (template_key) DO NOTHING;
