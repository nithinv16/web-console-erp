-- =====================================================
-- Migration Validation Test Script
-- =====================================================
-- Run this script after applying the migration to verify
-- that all components were created successfully
-- =====================================================

-- Test 1: Verify all tables exist
DO $$
DECLARE
    missing_tables TEXT[];
    expected_tables TEXT[] := ARRAY[
        'roles', 'user_roles', 'batch_tracking', 'serial_tracking',
        'expiry_alerts', 'reorder_alerts'
    ];
    tbl TEXT;
BEGIN
    RAISE NOTICE 'Test 1: Checking if all tables exist...';
    
    FOREACH tbl IN ARRAY expected_tables
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_name = tbl
        ) THEN
            missing_tables := array_append(missing_tables, tbl);
        END IF;
    END LOOP;
    
    IF array_length(missing_tables, 1) IS NULL THEN
        RAISE NOTICE '✓ All tables created successfully';
    ELSE
        RAISE WARNING '✗ Missing tables: %', array_to_string(missing_tables, ', ');
    END IF;
END $$;

-- Test 2: Verify profiles table enhancements
DO $$
DECLARE
    missing_columns TEXT[];
    expected_columns TEXT[] := ARRAY[
        'department_id', 'employee_id', 'permissions', 
        'is_active', 'last_login', 'last_activity'
    ];
    col TEXT;
BEGIN
    RAISE NOTICE 'Test 2: Checking profiles table enhancements...';
    
    FOREACH col IN ARRAY expected_columns
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_name = 'profiles' AND column_name = col
        ) THEN
            missing_columns := array_append(missing_columns, col);
        END IF;
    END LOOP;
    
    IF array_length(missing_columns, 1) IS NULL THEN
        RAISE NOTICE '✓ All profile columns added successfully';
    ELSE
        RAISE WARNING '✗ Missing columns in profiles: %', array_to_string(missing_columns, ', ');
    END IF;
END $$;

-- Test 3: Verify erp_products enhancements
DO $$
DECLARE
    missing_columns TEXT[];
    expected_columns TEXT[] := ARRAY[
        'tracking_method', 'batch_enabled', 'serial_enabled', 'expiry_enabled'
    ];
    col TEXT;
BEGIN
    RAISE NOTICE 'Test 3: Checking erp_products table enhancements...';
    
    FOREACH col IN ARRAY expected_columns
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_name = 'erp_products' AND column_name = col
        ) THEN
            missing_columns := array_append(missing_columns, col);
        END IF;
    END LOOP;
    
    IF array_length(missing_columns, 1) IS NULL THEN
        RAISE NOTICE '✓ All erp_products columns added successfully';
    ELSE
        RAISE WARNING '✗ Missing columns in erp_products: %', array_to_string(missing_columns, ', ');
    END IF;
END $$;

-- Test 4: Verify indexes
DO $$
DECLARE
    index_count INTEGER;
BEGIN
    RAISE NOTICE 'Test 4: Checking indexes...';
    
    SELECT COUNT(*) INTO index_count
    FROM pg_indexes 
    WHERE schemaname = 'public' 
    AND indexname LIKE 'idx_%'
    AND indexname IN (
        'idx_roles_company_id', 'idx_user_roles_user_id',
        'idx_batch_tracking_product_id', 'idx_serial_tracking_serial_number'
    );
    
    IF index_count >= 4 THEN
        RAISE NOTICE '✓ Key indexes created successfully (% indexes found)', index_count;
    ELSE
        RAISE WARNING '✗ Some indexes may be missing (only % found)', index_count;
    END IF;
END $$;

-- Test 5: Verify functions
DO $$
DECLARE
    missing_functions TEXT[];
    expected_functions TEXT[] := ARRAY[
        'calculate_current_inventory', 'update_current_inventory',
        'update_batch_tracking', 'generate_expiry_alerts',
        'generate_reorder_alerts', 'get_inventory_valuation',
        'has_permission', 'create_default_roles'
    ];
    func TEXT;
BEGIN
    RAISE NOTICE 'Test 5: Checking database functions...';
    
    FOREACH func IN ARRAY expected_functions
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.routines 
            WHERE routine_schema = 'public' 
            AND routine_name = func
            AND routine_type = 'FUNCTION'
        ) THEN
            missing_functions := array_append(missing_functions, func);
        END IF;
    END LOOP;
    
    IF array_length(missing_functions, 1) IS NULL THEN
        RAISE NOTICE '✓ All functions created successfully';
    ELSE
        RAISE WARNING '✗ Missing functions: %', array_to_string(missing_functions, ', ');
    END IF;
END $$;

-- Test 6: Verify views
DO $$
DECLARE
    missing_views TEXT[];
    expected_views TEXT[] := ARRAY[
        'user_permissions_view', 'inventory_with_batches',
        'products_needing_reorder', 'expiring_products'
    ];
    v TEXT;
BEGIN
    RAISE NOTICE 'Test 6: Checking views...';
    
    FOREACH v IN ARRAY expected_views
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.views 
            WHERE table_schema = 'public' AND table_name = v
        ) THEN
            missing_views := array_append(missing_views, v);
        END IF;
    END LOOP;
    
    IF array_length(missing_views, 1) IS NULL THEN
        RAISE NOTICE '✓ All views created successfully';
    ELSE
        RAISE WARNING '✗ Missing views: %', array_to_string(missing_views, ', ');
    END IF;
END $$;

-- Test 7: Verify RLS is enabled
DO $$
DECLARE
    tables_without_rls TEXT[];
    expected_rls_tables TEXT[] := ARRAY[
        'roles', 'user_roles', 'batch_tracking', 
        'serial_tracking', 'expiry_alerts', 'reorder_alerts'
    ];
    tbl TEXT;
BEGIN
    RAISE NOTICE 'Test 7: Checking Row Level Security...';
    
    FOREACH tbl IN ARRAY expected_rls_tables
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_tables 
            WHERE schemaname = 'public' 
            AND tablename = tbl 
            AND rowsecurity = true
        ) THEN
            tables_without_rls := array_append(tables_without_rls, tbl);
        END IF;
    END LOOP;
    
    IF array_length(tables_without_rls, 1) IS NULL THEN
        RAISE NOTICE '✓ RLS enabled on all required tables';
    ELSE
        RAISE WARNING '✗ RLS not enabled on: %', array_to_string(tables_without_rls, ', ');
    END IF;
END $$;

-- Test 8: Test function execution (basic smoke test)
DO $$
DECLARE
    test_result BOOLEAN;
BEGIN
    RAISE NOTICE 'Test 8: Testing function execution...';
    
    -- Test has_permission function (should return false for non-existent user)
    SELECT has_permission(
        '00000000-0000-0000-0000-000000000000'::UUID,
        '00000000-0000-0000-0000-000000000000'::UUID,
        'inventory',
        'read'
    ) INTO test_result;
    
    RAISE NOTICE '✓ Functions are executable (has_permission returned: %)', test_result;
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING '✗ Function execution test failed: %', SQLERRM;
END $$;

-- Summary
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Migration Validation Complete';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Review the output above for any warnings';
    RAISE NOTICE 'All ✓ marks indicate successful validation';
    RAISE NOTICE 'Any ✗ marks indicate issues that need attention';
END $$;
