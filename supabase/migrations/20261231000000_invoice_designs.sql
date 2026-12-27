-- Invoice designs (F11): the seller designs a bill once (logo, colour, language, paper,
-- optional fields, payment details, terms); every channel (print, PDF, share) renders the
-- STORED invoice with the design version the bill was issued under.
--
--   invoice_designs           a named design for a document type and paper, with an
--                             editable draft
--   invoice_design_versions   immutable published snapshots (settings incl. the logo)
--   invoice_design_defaults   the design in force per seller, document type and paper
--                             class ('page' = A4/A5, 'roll' = thermal)
--   invoices.design_version_id / roll_design_version_id
--                             set when a sales bill or credit note is created, from the
--                             defaults at that moment; later design changes never touch
--                             them. Older bills (NULL) render with the built-in design.
--   invoice_share_events      each share / print / download attempt; separate from the
--                             bill, so retrying a failed share never creates a bill.
-- Renderers always show identity, title, number, date, buyer, quantities, rates, tax
-- breakdown and totals; a design can only add or hide optional parts.

BEGIN;

CREATE TABLE IF NOT EXISTS invoice_designs (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name               TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
    doc_type           TEXT NOT NULL DEFAULT 'invoice' CHECK (doc_type IN ('invoice', 'credit_note')),
    paper              TEXT NOT NULL DEFAULT 'a4' CHECK (paper IN ('a4', 'a5', 'thermal80', 'thermal58')),
    draft_settings     JSONB NOT NULL DEFAULT '{}'::JSONB,
    current_version_id UUID,
    has_unpublished    BOOLEAN NOT NULL DEFAULT TRUE,
    is_archived        BOOLEAN NOT NULL DEFAULT FALSE,
    created_by         UUID,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_invoice_designs_name ON invoice_designs (seller_id, lower(btrim(name))) WHERE NOT is_archived;

CREATE TABLE IF NOT EXISTS invoice_design_versions (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id     UUID NOT NULL,
    design_id     UUID NOT NULL REFERENCES invoice_designs(id) ON DELETE RESTRICT,
    version       INT NOT NULL,
    name          TEXT NOT NULL,
    doc_type      TEXT NOT NULL,
    paper         TEXT NOT NULL,
    settings      JSONB NOT NULL,
    published_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_by  UUID,
    CONSTRAINT invoice_design_versions_unique UNIQUE (design_id, version)
);
ALTER TABLE invoice_designs DROP CONSTRAINT IF EXISTS invoice_designs_current_version_fk;
ALTER TABLE invoice_designs ADD CONSTRAINT invoice_designs_current_version_fk
    FOREIGN KEY (current_version_id) REFERENCES invoice_design_versions(id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS invoice_design_defaults (
    seller_id    UUID NOT NULL,
    doc_type     TEXT NOT NULL CHECK (doc_type IN ('invoice', 'credit_note')),
    paper_class  TEXT NOT NULL CHECK (paper_class IN ('page', 'roll')),
    design_id    UUID NOT NULL REFERENCES invoice_designs(id) ON DELETE CASCADE,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (seller_id, doc_type, paper_class)
);

CREATE TABLE IF NOT EXISTS invoice_share_events (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id          UUID NOT NULL,
    invoice_id         UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    channel            TEXT NOT NULL CHECK (channel IN ('share_sheet', 'whatsapp', 'download', 'print')),
    recipient          TEXT CHECK (recipient IS NULL OR length(recipient) <= 40),
    status             TEXT NOT NULL CHECK (status IN ('started', 'done', 'cancelled', 'failed')),
    error              TEXT CHECK (error IS NULL OR length(error) <= 300),
    design_version_id  UUID REFERENCES invoice_design_versions(id) ON DELETE SET NULL,
    paper              TEXT,
    attempt_of         UUID REFERENCES invoice_share_events(id) ON DELETE SET NULL,
    created_by         UUID,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_invoice_share_events_invoice ON invoice_share_events (invoice_id, created_at DESC);

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS design_version_id UUID;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS roll_design_version_id UUID;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoices_design_version_fk') THEN
        ALTER TABLE invoices ADD CONSTRAINT invoices_design_version_fk
            FOREIGN KEY (design_version_id) REFERENCES invoice_design_versions(id) ON DELETE RESTRICT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoices_roll_design_version_fk') THEN
        ALTER TABLE invoices ADD CONSTRAINT invoices_roll_design_version_fk
            FOREIGN KEY (roll_design_version_id) REFERENCES invoice_design_versions(id) ON DELETE RESTRICT;
    END IF;
END;
$$;

DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['invoice_designs', 'invoice_design_versions', 'invoice_design_defaults', 'invoice_share_events'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I', v_t || '_seller_read', v_t);
        EXECUTE format('CREATE POLICY %I ON %I FOR SELECT TO authenticated USING (seller_id = auth.uid())',
                       v_t || '_seller_read', v_t);
        EXECUTE format('REVOKE ALL ON %I FROM anon', v_t);
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON %I FROM authenticated', v_t);
        EXECUTE format('GRANT SELECT ON %I TO authenticated', v_t);
        EXECUTE format('GRANT ALL ON %I TO service_role', v_t);
    END LOOP;
END;
$$;

-- Published versions never change.
CREATE OR REPLACE FUNCTION erp_guard_design_version()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    RAISE EXCEPTION 'A published design version cannot be changed or removed' USING ERRCODE = '42501';
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_design_version ON invoice_design_versions;
CREATE TRIGGER trg_guard_design_version BEFORE UPDATE OR DELETE ON invoice_design_versions
    FOR EACH ROW EXECUTE FUNCTION erp_guard_design_version();

-- -----------------------------------------------------------------------------
-- Settings: only known keys, checked types and sizes.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_clean_design_settings(p JSONB)
RETURNS JSONB LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp
AS $$
DECLARE
    v JSONB := '{}'::JSONB;
    v_show JSONB := '{}'::JSONB;
    v_pay JSONB := '{}'::JSONB;
    k TEXT;
    v_logo TEXT;
BEGIN
    IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RETURN '{}'::JSONB; END IF;
    IF length(p::TEXT) > 400000 THEN RAISE EXCEPTION 'The design is too large (logo at most about 250 KB)' USING ERRCODE = '22023'; END IF;
    IF p ? 'accent' THEN
        IF NOT (p->>'accent' ~ '^#[0-9A-Fa-f]{6}$') THEN RAISE EXCEPTION 'The colour must look like #1F4E79' USING ERRCODE = '22023'; END IF;
        v := v || jsonb_build_object('accent', p->>'accent');
    END IF;
    IF p ? 'language' THEN
        IF p->>'language' NOT IN ('en', 'hi', 'ml', 'ta') THEN RAISE EXCEPTION 'Language must be en, hi, ml or ta' USING ERRCODE = '22023'; END IF;
        v := v || jsonb_build_object('language', p->>'language');
    END IF;
    IF p ? 'font_scale' THEN
        IF p->>'font_scale' NOT IN ('small', 'normal', 'large') THEN RAISE EXCEPTION 'Text size must be small, normal or large' USING ERRCODE = '22023'; END IF;
        v := v || jsonb_build_object('font_scale', p->>'font_scale');
    END IF;
    IF p ? 'header_style' THEN
        IF p->>'header_style' NOT IN ('band', 'plain') THEN RAISE EXCEPTION 'Header style must be band or plain' USING ERRCODE = '22023'; END IF;
        v := v || jsonb_build_object('header_style', p->>'header_style');
    END IF;
    IF p ? 'logo_position' THEN
        IF p->>'logo_position' NOT IN ('left', 'right') THEN RAISE EXCEPTION 'Logo position must be left or right' USING ERRCODE = '22023'; END IF;
        v := v || jsonb_build_object('logo_position', p->>'logo_position');
    END IF;
    v_logo := NULLIF(p->>'logo', '');
    IF v_logo IS NOT NULL THEN
        IF v_logo !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$' OR length(v_logo) > 350000 THEN
            RAISE EXCEPTION 'The logo must be a PNG, JPEG or WebP image of at most about 250 KB' USING ERRCODE = '22023';
        END IF;
        v := v || jsonb_build_object('logo', v_logo);
    END IF;
    FOREACH k IN ARRAY ARRAY['terms_text', 'footer_text'] LOOP
        IF p ? k THEN
            IF length(COALESCE(p->>k, '')) > 1500 THEN RAISE EXCEPTION '% is too long (1500 characters)', k USING ERRCODE = '22023'; END IF;
            v := v || jsonb_build_object(k, COALESCE(p->>k, ''));
        END IF;
    END LOOP;
    IF jsonb_typeof(p->'show') = 'object' THEN
        FOREACH k IN ARRAY ARRAY['hsn', 'discount', 'line_tax', 'amount_in_words', 'bank_details', 'upi', 'terms', 'notes',
                                 'signature', 'customer_address', 'customer_gstin', 'balance', 'batch', 'logo', 'footer'] LOOP
            IF p->'show' ? k THEN v_show := v_show || jsonb_build_object(k, COALESCE((p->'show'->>k)::BOOLEAN, FALSE)); END IF;
        END LOOP;
        v := v || jsonb_build_object('show', v_show);
    END IF;
    IF jsonb_typeof(p->'payment') = 'object' THEN
        FOREACH k IN ARRAY ARRAY['bank_name', 'account_name', 'account_number', 'ifsc', 'upi_id'] LOOP
            IF p->'payment' ? k THEN
                IF length(COALESCE(p->'payment'->>k, '')) > 80 THEN RAISE EXCEPTION 'Payment detail % is too long', k USING ERRCODE = '22023'; END IF;
                v_pay := v_pay || jsonb_build_object(k, btrim(COALESCE(p->'payment'->>k, '')));
            END IF;
        END LOOP;
        v := v || jsonb_build_object('payment', v_pay);
    END IF;
    RETURN v;
END;
$$;

-- -----------------------------------------------------------------------------
-- Commands
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_save_invoice_design(p_seller_id UUID, p_id UUID, p_name TEXT, p_doc_type TEXT, p_paper TEXT, p_settings JSONB)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_id UUID := p_id; v_settings JSONB := erp_clean_design_settings(p_settings); d invoice_designs;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_name IS NULL OR length(btrim(p_name)) = 0 THEN RAISE EXCEPTION 'Name the design' USING ERRCODE = '22023'; END IF;
    IF COALESCE(p_doc_type, 'invoice') NOT IN ('invoice', 'credit_note') THEN RAISE EXCEPTION 'Unknown document type' USING ERRCODE = '22023'; END IF;
    IF COALESCE(p_paper, 'a4') NOT IN ('a4', 'a5', 'thermal80', 'thermal58') THEN RAISE EXCEPTION 'Unknown paper size' USING ERRCODE = '22023'; END IF;
    IF EXISTS (SELECT 1 FROM invoice_designs WHERE seller_id = p_seller_id AND NOT is_archived
                AND lower(btrim(name)) = lower(btrim(p_name)) AND id IS DISTINCT FROM p_id) THEN
        RAISE EXCEPTION 'You already have a design called %', btrim(p_name) USING ERRCODE = '23505';
    END IF;
    IF v_id IS NULL THEN
        INSERT INTO invoice_designs (seller_id, name, doc_type, paper, draft_settings, created_by)
        VALUES (p_seller_id, btrim(p_name), COALESCE(p_doc_type, 'invoice'), COALESCE(p_paper, 'a4'), v_settings, auth.uid())
        RETURNING id INTO v_id;
    ELSE
        SELECT * INTO d FROM invoice_designs WHERE id = v_id AND seller_id = p_seller_id FOR UPDATE;
        IF NOT FOUND OR d.is_archived THEN RAISE EXCEPTION 'Design % not found', v_id USING ERRCODE = 'P0002'; END IF;
        IF d.current_version_id IS NOT NULL AND (d.doc_type <> COALESCE(p_doc_type, d.doc_type) OR d.paper <> COALESCE(p_paper, d.paper)) THEN
            RAISE EXCEPTION 'A published design keeps its document type and paper; duplicate it to make one for another paper' USING ERRCODE = '23514';
        END IF;
        UPDATE invoice_designs SET name = btrim(p_name), doc_type = COALESCE(p_doc_type, doc_type), paper = COALESCE(p_paper, paper),
               draft_settings = v_settings, has_unpublished = TRUE, updated_at = NOW()
         WHERE id = v_id;
    END IF;
    RETURN jsonb_build_object('design_id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION erp_publish_invoice_design(p_seller_id UUID, p_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE d invoice_designs; v_ver INT; v_vid UUID; v_class TEXT; v_default BOOLEAN := FALSE;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO d FROM invoice_designs WHERE id = p_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND OR d.is_archived THEN RAISE EXCEPTION 'Design % not found', p_id USING ERRCODE = 'P0002'; END IF;
    IF NOT d.has_unpublished AND d.current_version_id IS NOT NULL THEN
        RETURN jsonb_build_object('design_id', d.id, 'version_id', d.current_version_id, 'unchanged', TRUE);
    END IF;
    SELECT COALESCE(MAX(version), 0) + 1 INTO v_ver FROM invoice_design_versions WHERE design_id = d.id;
    INSERT INTO invoice_design_versions (seller_id, design_id, version, name, doc_type, paper, settings, published_by)
    VALUES (p_seller_id, d.id, v_ver, d.name, d.doc_type, d.paper, d.draft_settings, auth.uid())
    RETURNING id INTO v_vid;
    UPDATE invoice_designs SET current_version_id = v_vid, has_unpublished = FALSE, updated_at = NOW() WHERE id = d.id;
    -- The first published design for its document and paper becomes the default.
    v_class := CASE WHEN d.paper LIKE 'thermal%' THEN 'roll' ELSE 'page' END;
    INSERT INTO invoice_design_defaults (seller_id, doc_type, paper_class, design_id)
    VALUES (p_seller_id, d.doc_type, v_class, d.id)
    ON CONFLICT (seller_id, doc_type, paper_class) DO NOTHING;
    v_default := EXISTS (SELECT 1 FROM invoice_design_defaults WHERE seller_id = p_seller_id AND doc_type = d.doc_type
                           AND paper_class = v_class AND design_id = d.id);
    RETURN jsonb_build_object('design_id', d.id, 'version_id', v_vid, 'version', v_ver, 'is_default', v_default);
END;
$$;

CREATE OR REPLACE FUNCTION erp_set_default_invoice_design(p_seller_id UUID, p_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE d invoice_designs; v_class TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO d FROM invoice_designs WHERE id = p_id AND seller_id = p_seller_id;
    IF NOT FOUND OR d.is_archived THEN RAISE EXCEPTION 'Design % not found', p_id USING ERRCODE = 'P0002'; END IF;
    IF d.current_version_id IS NULL THEN RAISE EXCEPTION 'Publish the design before making it the default' USING ERRCODE = '23514'; END IF;
    v_class := CASE WHEN d.paper LIKE 'thermal%' THEN 'roll' ELSE 'page' END;
    INSERT INTO invoice_design_defaults (seller_id, doc_type, paper_class, design_id)
    VALUES (p_seller_id, d.doc_type, v_class, d.id)
    ON CONFLICT (seller_id, doc_type, paper_class) DO UPDATE SET design_id = EXCLUDED.design_id, updated_at = NOW();
    RETURN jsonb_build_object('design_id', d.id, 'doc_type', d.doc_type, 'paper_class', v_class);
END;
$$;

CREATE OR REPLACE FUNCTION erp_duplicate_invoice_design(p_seller_id UUID, p_id UUID, p_name TEXT, p_paper TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE d invoice_designs; v_settings JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO d FROM invoice_designs WHERE id = p_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Design % not found', p_id USING ERRCODE = 'P0002'; END IF;
    v_settings := CASE WHEN d.has_unpublished OR d.current_version_id IS NULL THEN d.draft_settings
                       ELSE (SELECT settings FROM invoice_design_versions WHERE id = d.current_version_id) END;
    RETURN erp_save_invoice_design(p_seller_id, NULL, p_name, d.doc_type, COALESCE(p_paper, d.paper), v_settings);
END;
$$;

-- Bring an earlier published version back into the draft (publish it to use it again).
CREATE OR REPLACE FUNCTION erp_restore_invoice_design(p_seller_id UUID, p_id UUID, p_version_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v RECORD;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO v FROM invoice_design_versions WHERE id = p_version_id AND design_id = p_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'That version is not part of this design' USING ERRCODE = 'P0002'; END IF;
    UPDATE invoice_designs SET draft_settings = v.settings, has_unpublished = TRUE, updated_at = NOW()
     WHERE id = p_id AND seller_id = p_seller_id AND NOT is_archived;
    IF NOT FOUND THEN RAISE EXCEPTION 'Design % not found', p_id USING ERRCODE = 'P0002'; END IF;
    RETURN jsonb_build_object('design_id', p_id, 'restored_version', v.version);
END;
$$;

CREATE OR REPLACE FUNCTION erp_archive_invoice_design(p_seller_id UUID, p_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF EXISTS (SELECT 1 FROM invoice_design_defaults WHERE seller_id = p_seller_id AND design_id = p_id) THEN
        RAISE EXCEPTION 'This design is a default. Make another design the default first.' USING ERRCODE = '23514';
    END IF;
    UPDATE invoice_designs SET is_archived = TRUE, updated_at = NOW() WHERE id = p_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Design % not found', p_id USING ERRCODE = 'P0002'; END IF;
    RETURN jsonb_build_object('design_id', p_id, 'archived', TRUE);
END;
$$;

-- Record a share / print / download attempt (no bill, payment or stock is touched).
CREATE OR REPLACE FUNCTION erp_log_invoice_share(p_seller_id UUID, p_invoice_id UUID, p_channel TEXT, p_status TEXT,
                                                 p_recipient TEXT DEFAULT NULL, p_error TEXT DEFAULT NULL, p_paper TEXT DEFAULT NULL,
                                                 p_attempt_of UUID DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE i RECORD; v_id UUID; v_recipient TEXT := NULLIF(regexp_replace(COALESCE(p_recipient, ''), '[^0-9+]', '', 'g'), '');
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT id, design_version_id, roll_design_version_id INTO i FROM invoices WHERE id = p_invoice_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invoice % not found', p_invoice_id USING ERRCODE = 'P0002'; END IF;
    IF p_channel NOT IN ('share_sheet', 'whatsapp', 'download', 'print') THEN RAISE EXCEPTION 'Unknown channel' USING ERRCODE = '22023'; END IF;
    IF p_status NOT IN ('started', 'done', 'cancelled', 'failed') THEN RAISE EXCEPTION 'Unknown status' USING ERRCODE = '22023'; END IF;
    IF v_recipient IS NOT NULL AND v_recipient !~ '^(\+?91)?[6-9][0-9]{9}$' THEN
        RAISE EXCEPTION 'The recipient must be an Indian mobile number' USING ERRCODE = '22023';
    END IF;
    IF p_attempt_of IS NOT NULL AND NOT EXISTS (SELECT 1 FROM invoice_share_events WHERE id = p_attempt_of AND invoice_id = p_invoice_id) THEN
        RAISE EXCEPTION 'The earlier attempt is not for this bill' USING ERRCODE = '22023';
    END IF;
    INSERT INTO invoice_share_events (seller_id, invoice_id, channel, recipient, status, error, design_version_id, paper, attempt_of, created_by)
    VALUES (p_seller_id, p_invoice_id, p_channel, v_recipient, p_status, left(p_error, 300),
            CASE WHEN p_paper LIKE 'thermal%' THEN i.roll_design_version_id ELSE i.design_version_id END, p_paper, p_attempt_of, auth.uid())
    RETURNING id INTO v_id;
    RETURN jsonb_build_object('event_id', v_id);
END;
$$;

-- -----------------------------------------------------------------------------
-- Bills take the designs in force when they are created.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_invoice_assign_design()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_doc TEXT;
BEGIN
    IF NEW.invoice_type <> 'sales' THEN RETURN NEW; END IF;
    v_doc := CASE WHEN NEW.reverses_invoice_id IS NOT NULL THEN 'credit_note' ELSE 'invoice' END;
    IF NEW.design_version_id IS NULL THEN
        SELECT d.current_version_id INTO NEW.design_version_id
          FROM invoice_design_defaults x JOIN invoice_designs d ON d.id = x.design_id
         WHERE x.seller_id = NEW.seller_id AND x.paper_class = 'page' AND x.doc_type IN (v_doc, 'invoice')
         ORDER BY (x.doc_type = v_doc) DESC LIMIT 1;
    END IF;
    IF NEW.roll_design_version_id IS NULL THEN
        SELECT d.current_version_id INTO NEW.roll_design_version_id
          FROM invoice_design_defaults x JOIN invoice_designs d ON d.id = x.design_id
         WHERE x.seller_id = NEW.seller_id AND x.paper_class = 'roll' AND x.doc_type IN (v_doc, 'invoice')
         ORDER BY (x.doc_type = v_doc) DESC LIMIT 1;
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_invoice_assign_design ON invoices;
CREATE TRIGGER trg_invoice_assign_design BEFORE INSERT ON invoices FOR EACH ROW EXECUTE FUNCTION erp_invoice_assign_design();

-- A bill's design cannot be switched afterwards (reprints stay as issued).
CREATE OR REPLACE FUNCTION erp_invoice_keep_design()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    NEW.design_version_id := OLD.design_version_id;
    NEW.roll_design_version_id := OLD.roll_design_version_id;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_invoice_keep_design ON invoices;
CREATE TRIGGER trg_invoice_keep_design BEFORE UPDATE OF design_version_id, roll_design_version_id ON invoices
    FOR EACH ROW EXECUTE FUNCTION erp_invoice_keep_design();

DO $$
DECLARE v_fn TEXT;
BEGIN
    FOREACH v_fn IN ARRAY ARRAY['erp_invoice_assign_design()', 'erp_invoice_keep_design()', 'erp_guard_design_version()'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
    END LOOP;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_clean_design_settings(jsonb)',
        'erp_save_invoice_design(uuid, uuid, text, text, text, jsonb)',
        'erp_publish_invoice_design(uuid, uuid)',
        'erp_set_default_invoice_design(uuid, uuid)',
        'erp_duplicate_invoice_design(uuid, uuid, text, text)',
        'erp_restore_invoice_design(uuid, uuid, uuid)',
        'erp_archive_invoice_design(uuid, uuid)',
        'erp_log_invoice_share(uuid, uuid, text, text, text, text, text, uuid)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
