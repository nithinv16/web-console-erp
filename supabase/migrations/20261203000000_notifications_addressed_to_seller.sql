-- Notifications: count and bulk-mark only rows addressed to the seller.
--
-- The console treats notifications.seller_id as the recipient (20260916000014). The
-- retailer app writes buyer-facing notices ("Your order was confirmed by the seller")
-- with user_id = buyer and no seller_id, so seller_id falls back to its default,
-- auth.uid(), which is the SELLER who acted. Those rows therefore match
-- `seller_id = seller`, and:
--   * erp_unread_notification_count counted the buyers' notices in the seller's badge;
--   * erp_mark_all_notifications_read flipped them to read, which (through the read
--     flag sync) marks them read on the buyer's phone.
--
-- A row is addressed to the seller when seller_id = seller AND user_id is NULL or the
-- seller. lib/repositories/notifications-repository.ts reads with the same rule.
--
-- Only these two functions change. erp_mark_notification_read keeps its owner check;
-- the console only calls it for addressed rows.

CREATE OR REPLACE FUNCTION erp_mark_all_notifications_read(p_seller_id UUID)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_count INTEGER;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    WITH upd AS (
        UPDATE notifications
           SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
         WHERE seller_id = p_seller_id
           AND (user_id IS NULL OR user_id = p_seller_id)
           AND is_read = FALSE
        RETURNING 1)
    SELECT count(*) INTO v_count FROM upd;

    RETURN v_count;
END;
$$;

COMMENT ON FUNCTION erp_mark_all_notifications_read(UUID) IS
    'Mark every unread notification addressed to a seller (seller_id = seller and user_id null or the seller) as read; returns how many were flipped.';

CREATE OR REPLACE FUNCTION erp_unread_notification_count(p_seller_id UUID)
RETURNS INTEGER LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_count INTEGER;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    SELECT count(*) INTO v_count
      FROM notifications
     WHERE seller_id = p_seller_id
       AND (user_id IS NULL OR user_id = p_seller_id)
       AND is_read = FALSE;

    RETURN COALESCE(v_count, 0);
END;
$$;

COMMENT ON FUNCTION erp_unread_notification_count(UUID) IS
    'Unread notifications addressed to a seller (the header bell badge).';
