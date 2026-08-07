-- =====================================================
-- Bank Reconciliation Migration
-- =====================================================
-- Description: Creates tables and functions for bank reconciliation
-- Requirements: 8.7
-- =====================================================

-- Bank Accounts Table
CREATE TABLE IF NOT EXISTS bank_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
    bank_name VARCHAR(255) NOT NULL,
    account_number VARCHAR(50) NOT NULL,
    account_holder_name VARCHAR(255) NOT NULL,
    branch VARCHAR(255),
    ifsc_code VARCHAR(20),
    currency VARCHAR(3) DEFAULT 'INR',
    opening_balance DECIMAL(15, 2) DEFAULT 0,
    current_balance DECIMAL(15, 2) DEFAULT 0,
    last_reconciled_date DATE,
    last_reconciled_balance DECIMAL(15, 2),
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id, account_number)
);

-- Bank Statements Table
CREATE TABLE IF NOT EXISTS bank_statements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    bank_account_id UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
    statement_date DATE NOT NULL,
    opening_balance DECIMAL(15, 2) NOT NULL,
    closing_balance DECIMAL(15, 2) NOT NULL,
    total_debits DECIMAL(15, 2) DEFAULT 0,
    total_credits DECIMAL(15, 2) DEFAULT 0,
    transaction_count INTEGER DEFAULT 0,
    imported_by UUID NOT NULL REFERENCES auth.users(id),
    imported_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    file_name VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Bank Transactions Table
CREATE TABLE IF NOT EXISTS bank_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    bank_statement_id UUID NOT NULL REFERENCES bank_statements(id) ON DELETE CASCADE,
    bank_account_id UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
    transaction_date DATE NOT NULL,
    value_date DATE,
    description TEXT NOT NULL,
    reference_number VARCHAR(100),
    debit_amount DECIMAL(15, 2) DEFAULT 0,
    credit_amount DECIMAL(15, 2) DEFAULT 0,
    balance DECIMAL(15, 2) NOT NULL,
    transaction_type VARCHAR(50),
    cheque_number VARCHAR(50),
    matched BOOLEAN DEFAULT FALSE,
    matched_journal_entry_id UUID REFERENCES journal_entries(id),
    matched_by UUID REFERENCES auth.users(id),
    matched_at TIMESTAMP WITH TIME ZONE,
    reconciliation_id UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Reconciliations Table
CREATE TABLE IF NOT EXISTS reconciliations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    bank_account_id UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
    reconciliation_date DATE NOT NULL,
    statement_opening_balance DECIMAL(15, 2) NOT NULL,
    statement_closing_balance DECIMAL(15, 2) NOT NULL,
    book_opening_balance DECIMAL(15, 2) NOT NULL,
    book_closing_balance DECIMAL(15, 2) NOT NULL,
    matched_transactions_count INTEGER DEFAULT 0,
    unmatched_bank_transactions_count INTEGER DEFAULT 0,
    unmatched_book_transactions_count INTEGER DEFAULT 0,
    difference DECIMAL(15, 2) DEFAULT 0,
    status VARCHAR(20) DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'cancelled')),
    reconciled_by UUID NOT NULL REFERENCES auth.users(id),
    completed_at TIMESTAMP WITH TIME ZONE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Reconciliation Items Table
CREATE TABLE IF NOT EXISTS reconciliation_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reconciliation_id UUID NOT NULL REFERENCES reconciliations(id) ON DELETE CASCADE,
    bank_transaction_id UUID REFERENCES bank_transactions(id),
    journal_entry_id UUID REFERENCES journal_entries(id),
    matched BOOLEAN DEFAULT FALSE,
    difference_amount DECIMAL(15, 2) DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Add matched_bank_transaction_id to journal_entry_lines if not exists
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'journal_entry_lines' 
        AND column_name = 'matched_bank_transaction_id'
    ) THEN
        ALTER TABLE journal_entry_lines 
        ADD COLUMN matched_bank_transaction_id UUID REFERENCES bank_transactions(id);
    END IF;
END $$;

-- =====================================================
-- Indexes
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_bank_accounts_company ON bank_accounts(company_id);
CREATE INDEX IF NOT EXISTS idx_bank_accounts_account ON bank_accounts(account_id);
CREATE INDEX IF NOT EXISTS idx_bank_statements_account ON bank_statements(bank_account_id);
CREATE INDEX IF NOT EXISTS idx_bank_statements_date ON bank_statements(statement_date);
CREATE INDEX IF NOT EXISTS idx_bank_transactions_statement ON bank_transactions(bank_statement_id);
CREATE INDEX IF NOT EXISTS idx_bank_transactions_account ON bank_transactions(bank_account_id);
CREATE INDEX IF NOT EXISTS idx_bank_transactions_date ON bank_transactions(transaction_date);
CREATE INDEX IF NOT EXISTS idx_bank_transactions_matched ON bank_transactions(matched);
CREATE INDEX IF NOT EXISTS idx_bank_transactions_journal ON bank_transactions(matched_journal_entry_id);
CREATE INDEX IF NOT EXISTS idx_reconciliations_company ON reconciliations(company_id);
CREATE INDEX IF NOT EXISTS idx_reconciliations_account ON reconciliations(bank_account_id);
CREATE INDEX IF NOT EXISTS idx_reconciliations_date ON reconciliations(reconciliation_date);
CREATE INDEX IF NOT EXISTS idx_reconciliation_items_reconciliation ON reconciliation_items(reconciliation_id);
CREATE INDEX IF NOT EXISTS idx_journal_entry_lines_bank_txn ON journal_entry_lines(matched_bank_transaction_id);

-- =====================================================
-- Row Level Security (RLS)
-- =====================================================

ALTER TABLE bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_statements ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE reconciliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE reconciliation_items ENABLE ROW LEVEL SECURITY;

-- Bank Accounts Policies
CREATE POLICY bank_accounts_select_policy ON bank_accounts
    FOR SELECT USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY bank_accounts_insert_policy ON bank_accounts
    FOR INSERT WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY bank_accounts_update_policy ON bank_accounts
    FOR UPDATE USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY bank_accounts_delete_policy ON bank_accounts
    FOR DELETE USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- Bank Statements Policies
CREATE POLICY bank_statements_select_policy ON bank_statements
    FOR SELECT USING (
        bank_account_id IN (
            SELECT id FROM bank_accounts WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY bank_statements_insert_policy ON bank_statements
    FOR INSERT WITH CHECK (
        bank_account_id IN (
            SELECT id FROM bank_accounts WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- Bank Transactions Policies
CREATE POLICY bank_transactions_select_policy ON bank_transactions
    FOR SELECT USING (
        bank_account_id IN (
            SELECT id FROM bank_accounts WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY bank_transactions_insert_policy ON bank_transactions
    FOR INSERT WITH CHECK (
        bank_account_id IN (
            SELECT id FROM bank_accounts WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY bank_transactions_update_policy ON bank_transactions
    FOR UPDATE USING (
        bank_account_id IN (
            SELECT id FROM bank_accounts WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- Reconciliations Policies
CREATE POLICY reconciliations_select_policy ON reconciliations
    FOR SELECT USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY reconciliations_insert_policy ON reconciliations
    FOR INSERT WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY reconciliations_update_policy ON reconciliations
    FOR UPDATE USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- Reconciliation Items Policies
CREATE POLICY reconciliation_items_select_policy ON reconciliation_items
    FOR SELECT USING (
        reconciliation_id IN (
            SELECT id FROM reconciliations WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY reconciliation_items_insert_policy ON reconciliation_items
    FOR INSERT WITH CHECK (
        reconciliation_id IN (
            SELECT id FROM reconciliations WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- =====================================================
-- Functions
-- =====================================================

-- Function to update bank account balance
CREATE OR REPLACE FUNCTION update_bank_account_balance()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE bank_accounts
        SET current_balance = current_balance + NEW.credit_amount - NEW.debit_amount,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.bank_account_id;
    ELSIF TG_OP = 'UPDATE' THEN
        UPDATE bank_accounts
        SET current_balance = current_balance - OLD.credit_amount + OLD.debit_amount + NEW.credit_amount - NEW.debit_amount,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.bank_account_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE bank_accounts
        SET current_balance = current_balance - OLD.credit_amount + OLD.debit_amount,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = OLD.bank_account_id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update bank account balance
DROP TRIGGER IF EXISTS trigger_update_bank_account_balance ON bank_transactions;
CREATE TRIGGER trigger_update_bank_account_balance
    AFTER INSERT OR UPDATE OR DELETE ON bank_transactions
    FOR EACH ROW
    EXECUTE FUNCTION update_bank_account_balance();

-- Function to update reconciliation counts
CREATE OR REPLACE FUNCTION update_reconciliation_counts()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
        UPDATE reconciliations
        SET 
            matched_transactions_count = (
                SELECT COUNT(*) FROM bank_transactions 
                WHERE reconciliation_id = NEW.reconciliation_id AND matched = TRUE
            ),
            unmatched_bank_transactions_count = (
                SELECT COUNT(*) FROM bank_transactions 
                WHERE reconciliation_id = NEW.reconciliation_id AND matched = FALSE
            ),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.reconciliation_id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update reconciliation counts
DROP TRIGGER IF EXISTS trigger_update_reconciliation_counts ON bank_transactions;
CREATE TRIGGER trigger_update_reconciliation_counts
    AFTER INSERT OR UPDATE ON bank_transactions
    FOR EACH ROW
    WHEN (NEW.reconciliation_id IS NOT NULL)
    EXECUTE FUNCTION update_reconciliation_counts();

-- Function to get reconciliation summary
CREATE OR REPLACE FUNCTION get_reconciliation_summary(p_reconciliation_id UUID)
RETURNS TABLE (
    total_bank_transactions INTEGER,
    total_book_transactions INTEGER,
    matched_count INTEGER,
    unmatched_bank_count INTEGER,
    unmatched_book_count INTEGER,
    total_difference DECIMAL(15, 2)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        (SELECT COUNT(*)::INTEGER FROM bank_transactions WHERE reconciliation_id = p_reconciliation_id),
        (SELECT COUNT(*)::INTEGER FROM journal_entry_lines WHERE matched_bank_transaction_id IN (
            SELECT id FROM bank_transactions WHERE reconciliation_id = p_reconciliation_id
        )),
        (SELECT COUNT(*)::INTEGER FROM bank_transactions WHERE reconciliation_id = p_reconciliation_id AND matched = TRUE),
        (SELECT COUNT(*)::INTEGER FROM bank_transactions WHERE reconciliation_id = p_reconciliation_id AND matched = FALSE),
        (SELECT COUNT(*)::INTEGER FROM journal_entry_lines 
         WHERE account_id = (SELECT account_id FROM bank_accounts WHERE id = (
             SELECT bank_account_id FROM reconciliations WHERE id = p_reconciliation_id
         ))
         AND matched_bank_transaction_id IS NULL),
        (SELECT difference FROM reconciliations WHERE id = p_reconciliation_id);
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Comments
-- =====================================================

COMMENT ON TABLE bank_accounts IS 'Stores bank account information for companies';
COMMENT ON TABLE bank_statements IS 'Stores imported bank statements';
COMMENT ON TABLE bank_transactions IS 'Stores individual transactions from bank statements';
COMMENT ON TABLE reconciliations IS 'Stores bank reconciliation records';
COMMENT ON TABLE reconciliation_items IS 'Stores matched/unmatched items in a reconciliation';

-- =====================================================
-- Completion Message
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE 'Bank Reconciliation migration completed successfully';
    RAISE NOTICE 'Created tables: bank_accounts, bank_statements, bank_transactions, reconciliations, reconciliation_items';
    RAISE NOTICE 'Created indexes for performance optimization';
    RAISE NOTICE 'Enabled Row Level Security (RLS) policies';
    RAISE NOTICE 'Created functions: update_bank_account_balance, update_reconciliation_counts, get_reconciliation_summary';
END $$;
