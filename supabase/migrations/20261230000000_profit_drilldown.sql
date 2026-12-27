-- Profit by bill, product and buyer (F14).
--
-- erp_profit_lines returns one row per sales bill line and per credit-note line in a
-- period: net goods revenue (taxable value: after trade discount, before GST), the cost
-- of the goods as RECORDED when they left stock (inventory_transactions.unit_cost of the
-- bill's own issue movements; a bill made from an app order uses the order's delivery
-- movements), free goods cost, and the supplier's share of a scheme in its own column.
-- The current average cost is never used: a line without a recorded issue is 'unknown'
-- and left out of definitive margins. Payments are not joined, so how a bill was paid
-- never changes its profit.
--
-- Returns: a restocked return reverses the ORIGINAL cost (and, from now on, comes back
-- into stock at that cost: erp_create_credit_note passes it); a return not put back in
-- stock (damaged) reverses the revenue only, the goods' cost stays as a loss
-- ('kept_as_loss').
--
-- Cost is only ever shown to the seller (erp_assert_seller_owner); bills and PDFs that
-- go to buyers do not carry it.

BEGIN;

-- Unit cost a sales bill's goods left stock at, for one product (NULL = not recorded).
CREATE OR REPLACE FUNCTION erp_sale_issue_unit_cost(p_invoice_id UUID, p_product_id UUID)
RETURNS NUMERIC LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT CASE WHEN SUM(t.quantity) FILTER (WHERE t.unit_cost > 0) >= SUM(t.quantity) - 0.0005
                THEN ROUND(SUM(t.quantity * t.unit_cost) FILTER (WHERE t.unit_cost > 0)
                           / NULLIF(SUM(t.quantity) FILTER (WHERE t.unit_cost > 0), 0), 4) END
      FROM invoices i
      JOIN inventory_transactions t ON t.product_id = p_product_id AND t.transaction_type = 'out'
       AND ((t.reference_type = 'invoice' AND t.reference_id = i.id)
         OR (t.reference_type = 'order' AND t.reference_id = i.source_order_id))
     WHERE i.id = p_invoice_id;
$$;

-- Live body (20261227000001) with one change marked [20261230].
CREATE OR REPLACE FUNCTION public.erp_create_credit_note(p_seller_id uuid, p_invoice_id uuid, p_lines jsonb, p_reason text DEFAULT NULL::text, p_credit_date date DEFAULT NULL::date, p_restock boolean DEFAULT true, p_warehouse_id uuid DEFAULT NULL::uuid, p_created_by uuid DEFAULT NULL::uuid, p_request_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
DECLARE
    v_existing   JSONB;
    v_invoice    RECORD;
    v_item       RECORD;
    v_elem       JSONB;
    v_item_id    UUID;
    v_product_id UUID;
    v_matches    INT;
    v_cn_id      UUID;
    v_cn_number  TEXT;
    v_date       DATE := COALESCE(p_credit_date, CURRENT_DATE);
    v_warehouse  UUID;
    v_segment    TEXT;
    v_interstate BOOLEAN;
    v_sort       INT := 0;

    v_qty        NUMERIC(14,3);
    v_prev_qty   NUMERIC(14,3);
    v_remaining  NUMERIC(14,3);
    v_ratio      NUMERIC;
    v_full       BOOLEAN;
    v_prev       RECORD;

    v_taxable    NUMERIC(14,2);
    v_cgst       NUMERIC(14,2);
    v_sgst       NUMERIC(14,2);
    v_igst       NUMERIC(14,2);
    v_cess       NUMERIC(14,2);
    v_disc       NUMERIC(14,2);
    v_tax        NUMERIC(14,2);
    v_line       NUMERIC(14,2);

    v_sum_taxable NUMERIC(15,2) := 0;
    v_sum_cgst    NUMERIC(15,2) := 0;
    v_sum_sgst    NUMERIC(15,2) := 0;
    v_sum_igst    NUMERIC(15,2) := 0;
    v_sum_cess    NUMERIC(15,2) := 0;
    v_sum_disc    NUMERIC(15,2) := 0;
    v_total       NUMERIC(15,2);
    v_applied     NUMERIC(15,2);
    v_result      JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'create_credit_note', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'A credit note needs at least one line' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_invoice FROM invoices
     WHERE id = p_invoice_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_invoice IS NULL THEN
        RAISE EXCEPTION 'Invoice % not found', p_invoice_id USING ERRCODE = 'P0002';
    END IF;
    IF v_invoice.reverses_invoice_id IS NOT NULL THEN
        RAISE EXCEPTION '% is itself a credit note', v_invoice.invoice_number USING ERRCODE = '23514';
    END IF;
    IF v_invoice.status IN ('cancelled', 'draft') THEN
        RAISE EXCEPTION 'Cannot credit a % invoice', v_invoice.status USING ERRCODE = '23514';
    END IF;

    v_segment := COALESCE(v_invoice.supply_segment, 'b2c') || '_credit';
    v_interstate := COALESCE(v_invoice.igst_amount, 0) > 0;

    -- [20261031b] Per-financial-year GST series: CN/<FY>/NNNNNN.
    v_cn_number := erp_next_gst_number(p_seller_id, 'credit_note', 'CN',
                                       erp_financial_year_label(v_date), 6);

    IF p_restock THEN
        IF p_warehouse_id IS NOT NULL THEN
            IF NOT EXISTS (SELECT 1 FROM warehouses
                            WHERE id = p_warehouse_id AND seller_id = p_seller_id) THEN
                RAISE EXCEPTION 'Warehouse % not found for this seller', p_warehouse_id
                    USING ERRCODE = 'P0002';
            END IF;
            v_warehouse := p_warehouse_id;
        ELSE
            v_warehouse := erp_ensure_default_warehouse(p_seller_id);
        END IF;
    END IF;

    INSERT INTO invoices (
        seller_id, invoice_number, invoice_type, customer_id, supplier_id,
        reverses_invoice_id, invoice_date, due_date, status,
        supply_segment, place_of_supply, buyer_name, buyer_gstin, billing_address, created_by,
        notes, subtotal, taxable_amount, tax_amount, total_amount, paid_amount)
    VALUES (
        p_seller_id, v_cn_number, v_invoice.invoice_type, v_invoice.customer_id,
        v_invoice.supplier_id, p_invoice_id, v_date, v_date, 'sent',
        v_segment, v_invoice.place_of_supply, v_invoice.buyer_name, v_invoice.buyer_gstin,
        v_invoice.billing_address, p_created_by,
        'Credit note for ' || v_invoice.invoice_number || COALESCE('. Reason: ' || p_reason, ''),
        0, 0, 0, 0, 0)
    RETURNING id INTO v_cn_id;

    FOR v_elem IN SELECT line FROM jsonb_array_elements(p_lines) AS t(line)
    LOOP
        v_sort := v_sort + 1;
        v_item_id    := NULLIF(v_elem ->> 'invoice_item_id', '')::UUID;
        v_product_id := NULLIF(v_elem ->> 'product_id', '')::UUID;

        IF v_item_id IS NULL AND v_product_id IS NOT NULL THEN
            SELECT COUNT(*), MIN(id::TEXT)::UUID INTO v_matches, v_item_id
              FROM invoice_items WHERE invoice_id = p_invoice_id AND product_id = v_product_id;
            IF v_matches = 0 THEN
                RAISE EXCEPTION 'Line %: product % is not on invoice %', v_sort, v_product_id,
                    v_invoice.invoice_number USING ERRCODE = 'P0002';
            ELSIF v_matches > 1 THEN
                RAISE EXCEPTION 'Line %: product % appears on % lines of %; pass invoice_item_id',
                    v_sort, v_product_id, v_matches, v_invoice.invoice_number USING ERRCODE = '22023';
            END IF;
        END IF;

        IF v_item_id IS NULL THEN
            RAISE EXCEPTION 'Line %: invoice_item_id is required', v_sort USING ERRCODE = '22023';
        END IF;

        SELECT * INTO v_item FROM invoice_items
         WHERE id = v_item_id AND invoice_id = p_invoice_id;
        IF v_item IS NULL THEN
            RAISE EXCEPTION 'Line %: % is not a line of invoice %', v_sort, v_item_id,
                v_invoice.invoice_number USING ERRCODE = 'P0002';
        END IF;

        v_qty := COALESCE(NULLIF(v_elem ->> 'quantity', '')::NUMERIC, 0);
        IF v_qty <= 0 THEN
            RAISE EXCEPTION 'Line %: quantity must be greater than 0', v_sort USING ERRCODE = '22023';
        END IF;

        -- What has already been credited against this line (earlier notes, and earlier
        -- lines of this note), excluding cancelled notes.
        SELECT COALESCE(SUM(-ci.quantity), 0)        AS qty,
               COALESCE(SUM(-ci.taxable_amount), 0)  AS taxable,
               COALESCE(SUM(-ci.cgst_amount), 0)     AS cgst,
               COALESCE(SUM(-ci.sgst_amount), 0)     AS sgst,
               COALESCE(SUM(-ci.igst_amount), 0)     AS igst,
               COALESCE(SUM(-COALESCE(ci.cess_amount, 0)), 0) AS cess,
               COALESCE(SUM(-COALESCE(ci.discount_amount, 0)), 0) AS disc
          INTO v_prev
          FROM invoice_items ci
          JOIN invoices cn ON cn.id = ci.invoice_id
         WHERE ci.reverses_item_id = v_item.id AND cn.status <> 'cancelled';

        v_prev_qty  := v_prev.qty;
        v_remaining := v_item.quantity - v_prev_qty;
        IF v_qty > v_remaining THEN
            RAISE EXCEPTION 'Line % (%): only % of % remain creditable, requested %',
                v_sort, v_item.description, v_remaining, v_item.quantity, v_qty
                USING ERRCODE = '23514';
        END IF;

        -- The last unit takes the remainder exactly, so prorating never leaves paise behind.
        v_full  := v_qty = v_remaining;
        v_ratio := v_qty / v_item.quantity;

        IF v_full THEN
            v_taxable := COALESCE(v_item.taxable_amount, 0) - v_prev.taxable;
            v_cgst    := COALESCE(v_item.cgst_amount, 0)    - v_prev.cgst;
            v_sgst    := COALESCE(v_item.sgst_amount, 0)    - v_prev.sgst;
            v_igst    := COALESCE(v_item.igst_amount, 0)    - v_prev.igst;
            v_cess    := COALESCE(v_item.cess_amount, 0)    - v_prev.cess;
            v_disc    := COALESCE(v_item.discount_amount, 0) - v_prev.disc;
        ELSE
            -- Prorate what the customer was CHARGED for the line, then take tax as the
            -- difference: prorating taxable and tax separately drifts by a paisa on
            -- tax-inclusive lines (e.g. half of 169.49 + 30.51 would credit 100.01).
            v_line    := ROUND(COALESCE(v_item.total_amount, 0) * v_ratio, 2);
            v_taxable := ROUND(COALESCE(v_item.taxable_amount, 0) * v_ratio, 2);
            v_cess    := ROUND(COALESCE(v_item.cess_amount, 0)    * v_ratio, 2);
            v_disc    := ROUND(COALESCE(v_item.discount_amount, 0) * v_ratio, 2);
            v_tax     := v_line - v_taxable - v_cess;
            IF COALESCE(v_item.igst_amount, 0) <> 0 THEN
                v_igst := v_tax; v_cgst := 0; v_sgst := 0;
            ELSE
                v_igst := 0;
                v_sgst := ROUND(v_tax / 2.0, 2);
                v_cgst := v_tax - v_sgst;
            END IF;
        END IF;
        v_tax := v_cgst + v_sgst + v_igst;

        INSERT INTO invoice_items (
            invoice_id, product_id, description, hsn_code, unit,
            quantity, unit_price, discount_percentage, discount_amount,
            taxable_amount, tax_rate, tax_amount,
            cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount, cess_amount,
            total_amount, sort_order, tax_rate_source, price_includes_tax, reverses_item_id)
        VALUES (
            v_cn_id, v_item.product_id, v_item.description, v_item.hsn_code, v_item.unit,
            -v_qty, v_item.unit_price, v_item.discount_percentage, -v_disc,
            -v_taxable, v_item.tax_rate, -v_tax,
            v_item.cgst_rate, -v_cgst, v_item.sgst_rate, -v_sgst, v_item.igst_rate, -v_igst, -v_cess,
            -(v_taxable + v_tax + v_cess), v_sort, v_item.tax_rate_source, v_item.price_includes_tax,
            v_item.id);

        v_sum_taxable := v_sum_taxable + v_taxable;
        v_sum_cgst    := v_sum_cgst + v_cgst;
        v_sum_sgst    := v_sum_sgst + v_sgst;
        v_sum_igst    := v_sum_igst + v_igst;
        v_sum_cess    := v_sum_cess + v_cess;
        v_sum_disc    := v_sum_disc + v_disc;

        -- Goods came back (sales) or went back (purchase). [20261230] A sales return comes
        -- back at the cost it left with (the bill's own issue movements), so a cost change
        -- since the sale does not change the profit of that sale; purchase returns leave at
        -- the current average cost.
        IF p_restock AND v_item.product_id IS NOT NULL THEN
            PERFORM erp_apply_stock_movement(
                p_seller_id, v_item.product_id, v_warehouse,
                CASE WHEN v_invoice.invoice_type = 'purchase' THEN 'out' ELSE 'in' END,
                v_qty,
                CASE WHEN v_invoice.invoice_type = 'sales' THEN erp_sale_issue_unit_cost(p_invoice_id, v_item.product_id) END,
                'credit_note', v_cn_id,
                -- [20261227] the batch the unit came back from, when named
                NULLIF(btrim(COALESCE(v_elem->>'batch_number', '')), ''), NULL,
                'Return on credit note ' || v_cn_number, p_created_by, 0);
        END IF;
    END LOOP;

    v_total := v_sum_taxable + v_sum_cgst + v_sum_sgst + v_sum_igst + v_sum_cess;

    UPDATE invoices
       SET subtotal        = -v_sum_taxable,
           taxable_amount  = -v_sum_taxable,
           discount_amount = -v_sum_disc,
           cgst_amount     = -v_sum_cgst,
           sgst_amount     = -v_sum_sgst,
           igst_amount     = -v_sum_igst,
           cess_amount     = -v_sum_cess,
           tax_amount      = -(v_sum_cgst + v_sum_sgst + v_sum_igst),
           round_off       = 0,
           total_amount    = -v_total,
           updated_at      = NOW()
     WHERE id = v_cn_id;

    -- The original was rounded to the rupee; a full credit of every line can exceed its
    -- total by that round-off, so the amount applied is capped at what is left.
    v_applied := LEAST(v_total,
                       COALESCE(v_invoice.total_amount, 0) - COALESCE(v_invoice.credited_amount, 0));

    UPDATE invoices
       SET credited_amount = COALESCE(credited_amount, 0) + v_applied,
           status = erp_settlement_status(status, total_amount, paid_amount,
                                          COALESCE(credited_amount, 0) + v_applied),
           updated_at = NOW()
     WHERE id = p_invoice_id;

    v_result := jsonb_build_object(
        'credit_note_id',     v_cn_id,
        'credit_note_number', v_cn_number,
        'reverses_invoice',   p_invoice_id,
        'supply_segment',     v_segment,
        'is_interstate',      v_interstate,
        'taxable_amount',     -v_sum_taxable,
        'tax_amount',         -(v_sum_cgst + v_sum_sgst + v_sum_igst),
        'total_amount',       -v_total,
        'applied_to_invoice', v_applied,
        -- Already paid beyond what is now owed: the customer is due a refund.
        'refund_due',         GREATEST(0, COALESCE(v_invoice.paid_amount, 0)
                                          - (COALESCE(v_invoice.total_amount, 0)
                                             - COALESCE(v_invoice.credited_amount, 0) - v_applied)),
        'restocked',          p_restock);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'create_credit_note', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$function$;

-- One row per sales line / credit-note line of bills dated p_from..p_to (or one bill and
-- its credit notes with p_invoice_id). Signed: credit-note rows are negative.
CREATE OR REPLACE FUNCTION erp_profit_lines(p_seller_id UUID, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL,
                                            p_invoice_id UUID DEFAULT NULL)
RETURNS TABLE (
    item_id UUID, invoice_id UUID, invoice_number TEXT, invoice_date DATE, is_return BOOLEAN,
    sale_invoice_id UUID, sale_invoice_number TEXT, customer_id UUID, customer_name TEXT,
    product_id UUID, product_name TEXT, description TEXT, scheme_id UUID, is_free BOOLEAN,
    quantity NUMERIC, net_revenue NUMERIC, unit_cost NUMERIC, cost NUMERIC, cost_status TEXT,
    supplier_share NUMERIC, batches TEXT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    RETURN QUERY
    WITH inv AS (
        SELECT i.id, i.invoice_number, i.invoice_date, i.customer_id, i.buyer_name, i.reverses_invoice_id,
               COALESCE(i.reverses_invoice_id, i.id) AS sale_id
          FROM invoices i
         WHERE i.seller_id = p_seller_id AND i.invoice_type = 'sales' AND i.status NOT IN ('draft', 'cancelled')
           AND (p_invoice_id IS NOT NULL OR ((p_from IS NULL OR i.invoice_date >= p_from) AND (p_to IS NULL OR i.invoice_date <= p_to)))
           AND (p_invoice_id IS NULL OR i.id = p_invoice_id OR i.reverses_invoice_id = p_invoice_id)),
    sale AS (
        SELECT s.id, s.invoice_number, s.source_order_id FROM invoices s WHERE s.id IN (SELECT sale_id FROM inv)),
    -- Recorded issue per (sale bill, product), aggregated once before any join to lines.
    issue AS (
        SELECT s.id AS sale_id, t.product_id,
               SUM(t.quantity) AS q,
               SUM(t.quantity) FILTER (WHERE t.unit_cost > 0) AS qc,
               SUM(t.quantity * t.unit_cost) FILTER (WHERE t.unit_cost > 0) AS v
          FROM sale s
          JOIN inventory_transactions t ON t.seller_id = p_seller_id AND t.transaction_type = 'out'
           AND ((t.reference_type = 'invoice' AND t.reference_id = s.id)
             OR (t.reference_type = 'order' AND t.reference_id = s.source_order_id))
         GROUP BY s.id, t.product_id),
    restocked AS (
        SELECT DISTINCT t.reference_id AS cn_id, t.product_id
          FROM inventory_transactions t
         WHERE t.seller_id = p_seller_id AND t.reference_type = 'credit_note' AND t.transaction_type = 'in'
           AND t.reference_id IN (SELECT id FROM inv WHERE reverses_invoice_id IS NOT NULL)),
    lots AS (
        SELECT m.reference_id, l.product_id, string_agg(DISTINCT l.lot_number, ', ') FILTER (WHERE l.lot_number <> '') AS nums
          FROM inventory_lot_movements m JOIN inventory_lots l ON l.id = m.lot_id
         WHERE m.seller_id = p_seller_id AND m.reference_type IN ('invoice', 'credit_note')
           AND m.reference_id IN (SELECT id FROM inv)
         GROUP BY m.reference_id, l.product_id)
    SELECT ii.id, inv.id, inv.invoice_number::TEXT, inv.invoice_date, inv.reverses_invoice_id IS NOT NULL,
           inv.sale_id, sale.invoice_number::TEXT, inv.customer_id,
           COALESCE(c.business_name, inv.buyer_name, 'Walk-in')::TEXT,
           ii.product_id, p.name::TEXT, ii.description, ii.scheme_id, COALESCE(ii.scheme_role = 'reward', FALSE),
           ii.quantity, COALESCE(ii.taxable_amount, ii.total_amount - COALESCE(ii.tax_amount, 0)),
           u.unit_cost,
           ROUND(CASE
               WHEN ii.product_id IS NULL THEN 0
               WHEN inv.reverses_invoice_id IS NOT NULL AND r.cn_id IS NULL THEN 0
               WHEN u.unit_cost IS NULL THEN NULL
               ELSE ii.quantity * u.unit_cost END, 2),
           CASE
               WHEN ii.product_id IS NULL THEN 'not_stock'
               WHEN inv.reverses_invoice_id IS NOT NULL AND r.cn_id IS NULL THEN 'kept_as_loss'
               WHEN u.unit_cost IS NULL THEN 'unknown'
               ELSE 'recorded' END,
           ROUND(CASE
               WHEN sc.id IS NULL OR COALESCE(sc.sponsor_value, 0) = 0 THEN 0
               WHEN sc.kind = 'free_goods' AND ii.scheme_role = 'reward' THEN ii.quantity * sc.sponsor_value
               WHEN sc.kind = 'discount' AND ii.scheme_role = 'qualifying'
                    THEN sign(ii.quantity) * abs(COALESCE(ii.discount_amount, 0)) * sc.sponsor_value / 100.0
               ELSE 0 END, 2),
           lots.nums
      FROM inv
      JOIN invoice_items ii ON ii.invoice_id = inv.id
      JOIN sale ON sale.id = inv.sale_id
      LEFT JOIN customers c ON c.id = inv.customer_id
      LEFT JOIN products p ON p.id = ii.product_id
      LEFT JOIN issue x ON x.sale_id = inv.sale_id AND x.product_id = ii.product_id
      LEFT JOIN LATERAL (SELECT CASE WHEN x.qc >= x.q - 0.0005 AND x.qc > 0 THEN ROUND(x.v / x.qc, 4) END AS unit_cost) u ON TRUE
      LEFT JOIN restocked r ON r.cn_id = inv.id AND r.product_id = ii.product_id
      LEFT JOIN seller_schemes sc ON sc.id = ii.scheme_id
      LEFT JOIN lots ON lots.reference_id = inv.id AND lots.product_id = ii.product_id
     ORDER BY inv.invoice_date, inv.invoice_number, ii.sort_order;
END;
$$;

-- The issue movements behind one bill (drill-through: what left stock, when, at what cost).
CREATE OR REPLACE FUNCTION erp_profit_movements(p_seller_id UUID, p_invoice_id UUID)
RETURNS TABLE (movement_id UUID, created_at TIMESTAMPTZ, reference_type TEXT, reference_id UUID, document TEXT,
               product_id UUID, product_name TEXT, direction TEXT, quantity NUMERIC, unit_cost NUMERIC, batch_number TEXT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    RETURN QUERY
    SELECT t.id, t.created_at, t.reference_type::TEXT, t.reference_id,
           COALESCE(d.invoice_number::TEXT, to_jsonb(o)->>'order_number'), t.product_id, p.name::TEXT, t.transaction_type::TEXT,
           t.quantity, t.unit_cost, t.batch_number::TEXT
      FROM invoices i
      JOIN inventory_transactions t ON t.seller_id = p_seller_id
       AND ((t.reference_type = 'invoice' AND t.reference_id = i.id)
         OR (t.reference_type = 'order' AND t.reference_id = i.source_order_id)
         OR (t.reference_type = 'credit_note' AND t.reference_id IN (SELECT id FROM invoices WHERE reverses_invoice_id = i.id)))
      LEFT JOIN invoices d ON d.id = t.reference_id
      LEFT JOIN orders o ON o.id = t.reference_id
      LEFT JOIN products p ON p.id = t.product_id
     WHERE i.id = p_invoice_id AND i.seller_id = p_seller_id
     ORDER BY t.created_at, t.id;
END;
$$;

DO $$
BEGIN
    REVOKE ALL ON FUNCTION erp_sale_issue_unit_cost(uuid, uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION erp_sale_issue_unit_cost(uuid, uuid) TO service_role;
    REVOKE ALL ON FUNCTION erp_profit_lines(uuid, date, date, uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION erp_profit_lines(uuid, date, date, uuid) TO authenticated, service_role;
    REVOKE ALL ON FUNCTION erp_profit_movements(uuid, uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION erp_profit_movements(uuid, uuid) TO authenticated, service_role;
END;
$$;

COMMIT;
