-- =====================================================
-- Period Closing Module Migration
-- Task 35: Period Closing
-- =====================================================
-- This script creates tables and functions for fiscal
-- period management, period locking, and year-end closing
-- =====================================================

-- Create fiscal_periods table
CREATE TABLE IF NOT EXISTS fiscal_periods (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    period_name VARCHAR(100) NOT NULL,
    period_type VARCHAR(20) NOT NULL CHECK (period_type IN ('monthly', 'quarterly', 'yearly')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'locked')),
    closed_by UUID REFERENCES auth.users(id),
    closed_at TIMESTAMP WITH TIME ZONE,
    year INTEGER NOT NULL,
    quarter INTEGER CHECK (quarter BETWEEN 1 AND 4),
    month INTEGER CHECK (month BETWEEN 1 AND 12),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT fiscal_periods_dates_check CHECK (end_date > start_date),
    CONSTRAINT fiscal_periods_unique_period UNIQUE (company_id, period_type, start_date, end_date)
);

-- Create indexes for fiscal_periods
CREATE INDEX IF NOT EXISTS idx_fiscal_periods_company ON fiscal_periods(company_id);
CREATE INDEX IF NOT EXISTS idx_fiscal_periods_dates ON fiscal_periods(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_fiscal_periods_status ON fiscal_periods(status);
CREATE INDEX IF NOT EXISTS idx_fiscal_periods_year ON fiscal_periods(year);
CREATE INDEX IF NOT EXISTS idx_fiscal_periods_type ON fiscal_periods(period_type);

-- Enable RLS on fiscal_periods
ALTER TABLE fiscal_periods ENABLE ROW LEVEL SECURITY;

-- RLS Policies for fiscal_periods
CREATE POLICY fiscal_periods_company_isolation ON fiscal_periods
    FOR ALL USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_fiscal_periods_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
DROP TRIGGER IF EXISTS fiscal_periods_updated_at_trigger ON fiscal_periods;
CREATE TRIGGER fiscal_periods_updated_at_trigger
    BEFORE UPDATE ON fiscal_periods
    FOR EACH ROW
    EXECUTE FUNCTION update_fiscal_periods_updated_at();

-- Function to check if journal entry date is in open period
CREATE OR REPLACE FUNCTION check_period_status()
RETURNS TRIGGER AS $$
DECLARE
    v_period_status VARCHAR(20);
BEGIN
    -- Check if the entry date falls within a closed or locked period
    SELECT status INTO v_period_status
    FROM fiscal_periods
    WHERE company_id = NEW.company_id
      AND NEW.entry_date BETWEEN start_date AND end_date
      AND status IN ('closed', 'locked')
    LIMIT 1;

    IF v_period_status IS NOT NULL THEN
        RAISE EXCEPTION 'Cannot post entries to a % period', v_period_status;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to prevent posting to closed periods
DROP TRIGGER IF EXISTS check_journal_entry_period ON journal_entries;
CREATE TRIGGER check_journal_entry_period
    BEFORE INSERT OR UPDATE ON journal_entries
    FOR EACH ROW
    WHEN (NEW.status = 'posted')
    EXECUTE FUNCTION check_period_status();

-- Function to get unbalanced journal entries
CREATE OR REPLACE FUNCTION get_unbalanced_journal_entries(
    p_company_id UUID,
    p_start_date DATE,
    p_end_date DATE
)
RETURNS TABLE (
    entry_id UUID,
    entry_number VARCHAR,
    entry_date DATE,
    total_debit DECIMAL,
    total_credit DECIMAL,
    difference DECIMAL
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        je.id,
        je.entry_number,
        je.entry_date,
        COALESCE(SUM(jel.debit_amount), 0) as total_debit,
        COALESCE(SUM(jel.credit_amount), 0) as total_credit,
        COALESCE(SUM(jel.debit_amount), 0) - COALESCE(SUM(jel.credit_amount), 0) as difference
    FROM journal_entries je
    LEFT JOIN journal_entry_lines jel ON je.id = jel.journal_entry_id
    WHERE je.company_id = p_company_id
      AND je.entry_date BETWEEN p_start_date AND p_end_date
      AND je.status = 'posted'
    GROUP BY je.id, je.entry_number, je.entry_date
    HAVING ABS(COALESCE(SUM(jel.debit_amount), 0) - COALESCE(SUM(jel.credit_amount), 0)) > 0.01;
END;
$$ LANGUAGE plpgsql;

-- Function to get period summary
CREATE OR REPLACE FUNCTION get_period_summary(
    p_company_id UUID,
    p_start_date DATE,
    p_end_date DATE
)
RETURNS TABLE (
    total_revenue DECIMAL,
    total_expenses DECIMAL,
    net_income DECIMAL,
    total_assets DECIMAL,
    total_liabilities DECIMAL,
    total_equity DECIMAL
) AS $$
BEGIN
    RETURN QUERY
    WITH period_balances AS (
        SELECT 
            coa.account_type,
            SUM(
                CASE 
                    WHEN coa.account_type IN ('asset', 'expense') 
                    THEN jel.debit_amount - jel.credit_amount
                    ELSE jel.credit_amount - jel.debit_amount
                END
            ) as balance
        FROM journal_entries je
        JOIN journal_entry_lines jel ON je.id = jel.journal_entry_id
        JOIN chart_of_accounts coa ON jel.account_id = coa.id
        WHERE je.company_id = p_company_id
          AND je.entry_date BETWEEN p_start_date AND p_end_date
          AND je.status = 'posted'
        GROUP BY coa.account_type
    )
    SELECT 
        COALESCE((SELECT balance FROM period_balances WHERE account_type = 'revenue'), 0) as total_revenue,
        COALESCE((SELECT balance FROM period_balances WHERE account_type = 'expense'), 0) as total_expenses,
        COALESCE((SELECT balance FROM period_balances WHERE account_type = 'revenue'), 0) - 
        COALESCE((SELECT balance FROM period_balances WHERE account_type = 'expense'), 0) as net_income,
        COALESCE((SELECT balance FROM period_balances WHERE account_type = 'asset'), 0) as total_assets,
        COALESCE((SELECT balance FROM period_balances WHERE account_type = 'liability'), 0) as total_liabilities,
        COALESCE((SELECT balance FROM period_balances WHERE account_type = 'equity'), 0) as total_equity;
END;
$$ LANGUAGE plpgsql;

-- Function to close income statement accounts to retained earnings
CREATE OR REPLACE FUNCTION close_income_statement_accounts(
    p_company_id UUID,
    p_period_end_date DATE,
    p_user_id UUID
)
RETURNS UUID AS $$
DECLARE
    v_net_income DECIMAL;
    v_retained_earnings_account_id UUID;
    v_journal_entry_id UUID;
    v_entry_number VARCHAR;
    v_revenue_accounts RECORD;
    v_expense_accounts RECORD;
BEGIN
    -- Get retained earnings account
    SELECT id INTO v_retained_earnings_account_id
    FROM chart_of_accounts
    WHERE company_id = p_company_id
      AND account_type = 'equity'
      AND account_subtype = 'retained_earnings'
    LIMIT 1;

    IF v_retained_earnings_account_id IS NULL THEN
        RAISE EXCEPTION 'Retained earnings account not found';
    END IF;

    -- Calculate net income
    SELECT 
        COALESCE(SUM(CASE WHEN account_type = 'revenue' THEN balance ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN account_type = 'expense' THEN balance ELSE 0 END), 0)
    INTO v_net_income
    FROM chart_of_accounts
    WHERE company_id = p_company_id
      AND account_type IN ('revenue', 'expense');

    -- Generate entry number
    v_entry_number := 'YE-' || TO_CHAR(p_period_end_date, 'YYYY-MM-DD');

    -- Create closing journal entry
    INSERT INTO journal_entries (
        company_id,
        entry_number,
        entry_date,
        description,
        status,
        created_by
    ) VALUES (
        p_company_id,
        v_entry_number,
        p_period_end_date,
        'Year-end closing entry',
        'posted',
        p_user_id
    ) RETURNING id INTO v_journal_entry_id;

    -- Close revenue accounts (debit revenue, credit retained earnings)
    FOR v_revenue_accounts IN
        SELECT id, account_name, balance
        FROM chart_of_accounts
        WHERE company_id = p_company_id
          AND account_type = 'revenue'
          AND balance != 0
    LOOP
        INSERT INTO journal_entry_lines (
            journal_entry_id,
            account_id,
            debit_amount,
            credit_amount,
            description
        ) VALUES (
            v_journal_entry_id,
            v_revenue_accounts.id,
            v_revenue_accounts.balance,
            0,
            'Close ' || v_revenue_accounts.account_name
        );
    END LOOP;

    -- Close expense accounts (credit expense, debit retained earnings)
    FOR v_expense_accounts IN
        SELECT id, account_name, balance
        FROM chart_of_accounts
        WHERE company_id = p_company_id
          AND account_type = 'expense'
          AND balance != 0
    LOOP
        INSERT INTO journal_entry_lines (
            journal_entry_id,
            account_id,
            debit_amount,
            credit_amount,
            description
        ) VALUES (
            v_journal_entry_id,
            v_expense_accounts.id,
            0,
            v_expense_accounts.balance,
            'Close ' || v_expense_accounts.account_name
        );
    END LOOP;

    -- Post net income to retained earnings
    INSERT INTO journal_entry_lines (
        journal_entry_id,
        account_id,
        debit_amount,
        credit_amount,
        description
    ) VALUES (
        v_journal_entry_id,
        v_retained_earnings_account_id,
        CASE WHEN v_net_income < 0 THEN ABS(v_net_income) ELSE 0 END,
        CASE WHEN v_net_income > 0 THEN v_net_income ELSE 0 END,
        'Net income for the period'
    );

    RETURN v_journal_entry_id;
END;
$$ LANGUAGE plpgsql;

-- Add comments
COMMENT ON TABLE fiscal_periods IS 'Fiscal periods for period closing and financial reporting';
COMMENT ON COLUMN fiscal_periods.period_type IS 'Type of period: monthly, quarterly, or yearly';
COMMENT ON COLUMN fiscal_periods.status IS 'Period status: open (can post), closed (cannot post but can reopen), locked (permanently closed)';
COMMENT ON COLUMN fiscal_periods.closed_by IS 'User who closed the period';
COMMENT ON COLUMN fiscal_periods.closed_at IS 'Timestamp when period was closed';

COMMENT ON FUNCTION check_period_status() IS 'Prevents posting journal entries to closed or locked periods';
COMMENT ON FUNCTION get_unbalanced_journal_entries(UUID, DATE, DATE) IS 'Returns journal entries where debits do not equal credits';
COMMENT ON FUNCTION get_period_summary(UUID, DATE, DATE) IS 'Returns financial summary for a period';
COMMENT ON FUNCTION close_income_statement_accounts(UUID, DATE, UUID) IS 'Closes revenue and expense accounts to retained earnings at year-end';

