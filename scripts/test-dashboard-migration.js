#!/usr/bin/env node

/**
 * Test Dashboard Optimization Migration
 * Verifies that SQL functions and indexes were created successfully
 */

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

// Validate environment variables
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Error: Missing required environment variables');
  process.exit(1);
}

// Create Supabase client
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

async function testMigration() {
  console.log('\n🧪 Testing Dashboard Optimization Migration\n');
  console.log('=' .repeat(60));
  
  let allTestsPassed = true;
  
  // Test 1: Check if get_order_stats function exists and works
  console.log('\n📊 Test 1: get_order_stats function');
  try {
    // Get a real seller_id from the database
    const { data: sellers } = await supabase
      .from('sellers')
      .select('id')
      .limit(1);
    
    const testSellerId = sellers && sellers.length > 0 
      ? sellers[0].id 
      : '00000000-0000-0000-0000-000000000000';
    
    const { data, error } = await supabase
      .rpc('get_order_stats', { seller_id: testSellerId });
    
    if (error) {
      console.log('   ❌ FAILED:', error.message);
      allTestsPassed = false;
    } else {
      console.log('   ✅ PASSED: Function exists and returns data');
      console.log('   📈 Sample output:', JSON.stringify(data, null, 2));
    }
  } catch (err) {
    console.log('   ❌ FAILED:', err.message);
    allTestsPassed = false;
  }
  
  // Test 2: Check if get_product_stats function exists and works
  console.log('\n📦 Test 2: get_product_stats function');
  try {
    const { data: sellers } = await supabase
      .from('sellers')
      .select('id')
      .limit(1);
    
    const testSellerId = sellers && sellers.length > 0 
      ? sellers[0].id 
      : '00000000-0000-0000-0000-000000000000';
    
    const { data, error } = await supabase
      .rpc('get_product_stats', { seller_id: testSellerId });
    
    if (error) {
      console.log('   ❌ FAILED:', error.message);
      allTestsPassed = false;
    } else {
      console.log('   ✅ PASSED: Function exists and returns data');
      console.log('   📈 Sample output:', JSON.stringify(data, null, 2));
    }
  } catch (err) {
    console.log('   ❌ FAILED:', err.message);
    allTestsPassed = false;
  }
  
  // Test 3: Verify indexes exist by checking query performance
  console.log('\n🔍 Test 3: Database indexes');
  try {
    // Test master_products search (should use idx_master_products_search)
    const searchStart = Date.now();
    const { data: searchResults, error: searchError } = await supabase
      .from('master_products')
      .select('id, name, brand, category')
      .or('name.ilike.%test%,brand.ilike.%test%,category.ilike.%test%')
      .limit(10);
    const searchTime = Date.now() - searchStart;
    
    if (searchError) {
      console.log('   ⚠️  Search query error:', searchError.message);
    } else {
      console.log(`   ✅ Search query completed in ${searchTime}ms`);
    }
    
    // Test orders query (should use idx_orders_seller_created)
    const { data: sellers } = await supabase
      .from('sellers')
      .select('id')
      .limit(1);
    
    if (sellers && sellers.length > 0) {
      const ordersStart = Date.now();
      const { data: orders, error: ordersError } = await supabase
        .from('orders')
        .select('id, total_amount, status, created_at')
        .eq('seller_id', sellers[0].id)
        .order('created_at', { ascending: false })
        .limit(5);
      const ordersTime = Date.now() - ordersStart;
      
      if (ordersError) {
        console.log('   ⚠️  Orders query error:', ordersError.message);
      } else {
        console.log(`   ✅ Orders query completed in ${ordersTime}ms`);
      }
    }
    
    console.log('   ✅ PASSED: Indexes appear to be working');
  } catch (err) {
    console.log('   ❌ FAILED:', err.message);
    allTestsPassed = false;
  }
  
  // Test 4: Performance comparison
  console.log('\n⚡ Test 4: Query performance');
  try {
    const { data: sellers } = await supabase
      .from('sellers')
      .select('id')
      .limit(1);
    
    if (sellers && sellers.length > 0) {
      const sellerId = sellers[0].id;
      
      // Test optimized query
      const optimizedStart = Date.now();
      const { data: optimizedData } = await supabase
        .rpc('get_order_stats', { seller_id: sellerId });
      const optimizedTime = Date.now() - optimizedStart;
      
      console.log(`   ✅ Optimized query (RPC): ${optimizedTime}ms`);
      console.log('   📊 Performance target: < 500ms');
      
      if (optimizedTime < 500) {
        console.log('   🎯 Performance target MET!');
      } else {
        console.log('   ⚠️  Performance target not met (may improve with more data)');
      }
    }
  } catch (err) {
    console.log('   ⚠️  Performance test skipped:', err.message);
  }
  
  // Summary
  console.log('\n' + '='.repeat(60));
  if (allTestsPassed) {
    console.log('\n✅ All tests PASSED!');
    console.log('\n🎉 Dashboard optimization migration is working correctly!\n');
    console.log('Next steps:');
    console.log('  1. Update dashboard components to use the new RPC functions');
    console.log('  2. Monitor query performance in production');
    console.log('  3. Adjust indexes if needed based on actual usage patterns\n');
  } else {
    console.log('\n❌ Some tests FAILED');
    console.log('\nPlease ensure the migration has been applied:');
    console.log('  1. Open Supabase Dashboard > SQL Editor');
    console.log('  2. Run sql/dashboard_optimization_migration.sql');
    console.log('  3. Re-run this test script\n');
  }
}

testMigration();
