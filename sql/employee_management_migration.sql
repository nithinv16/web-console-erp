-- =====================================================
-- Employee Management Migration Script
-- Task 42: Employee Management
-- =====================================================
-- This script creates the employees table and related
-- structures for employee management
-- =====================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- PART 1: EMPLOYEES TABLE
-- =====================================================

-- Employees table
CREATE TABLE IF NOT EXISTS employees (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    department_id UUID REFERENCES departments(id),
    user_id UUID REFERENCES auth.users(id), -- Link to auth user if employee has system access
    employee_code VARCHAR(50) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(20),
    position VARCHAR(100),
    manager_id UUID REFERENCES employees(id), -- Self-referencing for organizational hierarchy
    salary DECIMAL(15,2),
    hire_date DATE,
    termination_date DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'terminated', 'on_leave')),
    
    -- Address information
    address_line1 VARCHAR(255),
    address_line2 VARCHAR(255),
    city VARCHAR(100),
    state VARCHAR(100),
    postal_code VARCHAR(20),
    country VARCHAR(100) DEFAULT 'India',
    
    -- Emergency contact
    emergency_contact_name VARCHAR(255),
    emergency_contact_phone VARCHAR(20),
    emergency_contact_relationship VARCHAR(50),
    
    -- Additional details
    date_of_birth DATE,
    gender VARCHAR(20) CHECK (gender IN ('male', 'female', 'other', 'prefer_not_to_say')),
    blood_group VARCHAR(10),
    marital_status VARCHAR(20) CHECK (marital_status IN ('single', 'married', 'divorced', 'widowed')),
    
    -- Government IDs
    pan_number VARCHAR(20),
    aadhar_number VARCHAR(20),
    passport_number VARCHAR(20),
    driving_license VARCHAR(20),
    
    -- Bank details
    bank_name VARCHAR(100),
    bank_account_number VARCHAR(50),
    bank_ifsc_code VARCHAR(20),
    bank_branch VARCHAR(100),
    
    -- Employment details
    employment_type VARCHAR(20) CHECK (employment_type IN ('full_time', 'part_time', 'contract', 'intern', 'consultant')),
    probation_period_months INTEGER DEFAULT 3,
    notice_period_days INTEGER DEFAULT 30,
    
    -- System fields
    permissions JSONB DEFAULT '{}',
    notes TEXT,
    profile_photo_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id),
    
    UNIQUE(company_id, employee_code),
    UNIQUE(company_id, email),
    CHECK (termination_date IS NULL OR termination_date >= hire_date)
);

-- =====================================================
-- PART 2: INDEXES
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_employees_company_id ON employees(company_id);
CREATE INDEX IF NOT EXISTS idx_employees_department_id ON employees(department_id);
CREATE INDEX IF NOT EXISTS idx_employees_user_id ON employees(user_id);
CREATE INDEX IF NOT EXISTS idx_employees_manager_id ON employees(manager_id);
CREATE INDEX IF NOT EXISTS idx_employees_status ON employees(status);
CREATE INDEX IF NOT EXISTS idx_employees_employee_code ON employees(employee_code);
CREATE INDEX IF NOT EXISTS idx_employees_email ON employees(email);
CREATE INDEX IF NOT EXISTS idx_employees_hire_date ON employees(hire_date);
CREATE INDEX IF NOT EXISTS idx_employees_name ON employees(first_name, last_name);

-- =====================================================
-- PART 3: ROW LEVEL SECURITY (RLS)
-- =====================================================

ALTER TABLE employees ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view employees in their company
CREATE POLICY "Users can view their company's employees" ON employees
    FOR SELECT USING (
        company_id IN (
            SELECT c.id FROM companies c
            JOIN auth.users u ON u.id = auth.uid()
            WHERE c.created_by = u.email OR c.id = ANY(
                SELECT company_id FROM employees WHERE user_id = u.id
            )
        )
    );

-- Policy: Users can manage employees in their company (with proper permissions)
CREATE POLICY "Users can manage their company's employees" ON employees
    FOR ALL USING (
        company_id IN (
            SELECT c.id FROM companies c
            JOIN auth.users u ON u.id = auth.uid()
            WHERE c.created_by = u.email OR c.id = ANY(
                SELECT company_id FROM employees WHERE user_id = u.id
            )
        )
    );

-- =====================================================
-- PART 4: TRIGGERS
-- =====================================================

-- Trigger to update updated_at timestamp
CREATE TRIGGER update_employees_updated_at 
    BEFORE UPDATE ON employees
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- PART 5: HELPER FUNCTIONS
-- =====================================================

-- Function to get employee full name
CREATE OR REPLACE FUNCTION get_employee_full_name(employee_id UUID)
RETURNS TEXT AS $$
DECLARE
    full_name TEXT;
BEGIN
    SELECT CONCAT(first_name, ' ', last_name) INTO full_name
    FROM employees
    WHERE id = employee_id;
    
    RETURN full_name;
END;
$$ LANGUAGE plpgsql;

-- Function to get employee hierarchy (reporting chain)
CREATE OR REPLACE FUNCTION get_employee_hierarchy(employee_id UUID)
RETURNS TABLE (
    id UUID,
    employee_code VARCHAR,
    full_name TEXT,
    position VARCHAR,
    level INTEGER
) AS $$
WITH RECURSIVE employee_hierarchy AS (
    -- Base case: the employee
    SELECT 
        e.id,
        e.employee_code,
        CONCAT(e.first_name, ' ', e.last_name) as full_name,
        e.position,
        0 as level,
        e.manager_id
    FROM employees e
    WHERE e.id = employee_id
    
    UNION ALL
    
    -- Recursive case: managers up the chain
    SELECT 
        e.id,
        e.employee_code,
        CONCAT(e.first_name, ' ', e.last_name) as full_name,
        e.position,
        eh.level + 1,
        e.manager_id
    FROM employees e
    INNER JOIN employee_hierarchy eh ON e.id = eh.manager_id
)
SELECT 
    eh.id,
    eh.employee_code,
    eh.full_name,
    eh.position,
    eh.level
FROM employee_hierarchy eh
ORDER BY eh.level;
$$ LANGUAGE sql;

-- Function to get direct reports
CREATE OR REPLACE FUNCTION get_direct_reports(manager_id UUID)
RETURNS TABLE (
    id UUID,
    employee_code VARCHAR,
    full_name TEXT,
    position VARCHAR,
    email VARCHAR,
    phone VARCHAR,
    status VARCHAR
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        e.id,
        e.employee_code,
        CONCAT(e.first_name, ' ', e.last_name) as full_name,
        e.position,
        e.email,
        e.phone,
        e.status
    FROM employees e
    WHERE e.manager_id = get_direct_reports.manager_id
    AND e.status = 'active'
    ORDER BY e.first_name, e.last_name;
END;
$$ LANGUAGE plpgsql;

-- Function to get all subordinates (recursive)
CREATE OR REPLACE FUNCTION get_all_subordinates(manager_id UUID)
RETURNS TABLE (
    id UUID,
    employee_code VARCHAR,
    full_name TEXT,
    position VARCHAR,
    level INTEGER
) AS $$
WITH RECURSIVE subordinates AS (
    -- Base case: direct reports
    SELECT 
        e.id,
        e.employee_code,
        CONCAT(e.first_name, ' ', e.last_name) as full_name,
        e.position,
        1 as level
    FROM employees e
    WHERE e.manager_id = get_all_subordinates.manager_id
    AND e.status = 'active'
    
    UNION ALL
    
    -- Recursive case: reports of reports
    SELECT 
        e.id,
        e.employee_code,
        CONCAT(e.first_name, ' ', e.last_name) as full_name,
        e.position,
        s.level + 1
    FROM employees e
    INNER JOIN subordinates s ON e.manager_id = s.id
    WHERE e.status = 'active'
)
SELECT * FROM subordinates
ORDER BY level, full_name;
$$ LANGUAGE sql;

-- =====================================================
-- PART 6: SAMPLE DATA (Optional - for testing)
-- =====================================================

-- This section can be used to insert sample employees for testing
-- Uncomment and modify as needed

/*
-- Insert sample employees for existing companies
INSERT INTO employees (
    company_id, 
    employee_code, 
    first_name, 
    last_name, 
    email, 
    phone, 
    position, 
    status,
    hire_date,
    employment_type
)
SELECT 
    c.id,
    'EMP001',
    'John',
    'Doe',
    'john.doe@example.com',
    '+91-9876543210',
    'General Manager',
    'active',
    CURRENT_DATE - INTERVAL '2 years',
    'full_time'
FROM companies c
WHERE NOT EXISTS (
    SELECT 1 FROM employees e 
    WHERE e.company_id = c.id AND e.employee_code = 'EMP001'
)
LIMIT 1;
*/

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================
