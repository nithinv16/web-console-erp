#!/usr/bin/env node

/**
 * Benchmark Dashboard Queries
 * Measures actual query performance with the optimization
 */

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Error: Missing environment variables');
  process.exit(1);
}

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

async function benchmark() {
  console.log('\n⚡ Dashboard Query Performance Benchmark\n');
  console.log('=' .repeat(60));
  
  try {
    // Get a test seller
    const { data: sellers } = await supabase
      .from('sellers')
      .select('id')
      .limit(1);
    
    if (!sellers || sellers.length === 0) {
      console.log('\n⚠️  No sellers found in database');
      console.log('Benchmark requires at least one seller with data\n');
      return;
    }
    
    const sellerId = sellers[0].id;
    console.log(`\n📊 Testing with seller: ${sellerId}\n`);
    
    // Benchmark 1: Order Stats (Optimized)
    console.log('1️⃣  Order Statistics (Optimized RPC)');
    const orderStatsStart = Date.now();
    const { data: orderStats, error: orderError } = await supabase
      .rpc('get_order_stats', { seller_id: sellerId });
    const orderStatsTime = Date.now() - orderStatsStart;
    
    if (orderError) {
      console.log(`   ❌ Error: ${orderError.message}`);
    } else {
      console.log(`   ⏱️  Time: ${orderStatsTime}ms`);
      console.log(`   📈 Result: ${JSON.stringify(orderStats[0])}`);
      console.log(`   ${orderStatsTime < 500 ? '✅' : '⚠️'} Target: <500ms`);
    }
    
    // Benchmark 2: Product Stats (Optimized)
    console.log('\n2️⃣  Product Statistics (Optimized RPC)');
    const productStatsStart = Date.now();
    const { data: productStats, error: productError } = await supabase
      .rpc('get_product_stats', { seller_id: sellerId });
    const productStatsTime = Date.now() - productStatsStart;
    
    if (productError) {
      console.log(`   ❌ Error: ${productError.message}`);
    } else {
      console.log(`   ⏱️  Time: ${productStatsTime}ms`);
      console.log(`   📈 Result: ${JSON.stringify(productStats[0])}`);
      console.log(`   ${productStatsTime < 500 ? '✅' : '⚠️'} Target: <500ms`);
    }
    
    // Benchmark 3: Recent Orders (Indexed)
    console.log('\n3️⃣  Recent Orders (Indexed Query)');
    const recentOrdersStart = Date.now();
    const { data: recentOrders, error: ordersError } = await supabase
      .from('orders')
      .select('id, total_amount, status, created_at, retailer:retailer_id(business_name)')
      .eq('seller_id', sellerId)
      .order('created_at', { ascending: false })
      .limit(5);
    const recentOrdersTime = Date.now() - recentOrdersStart;
    
    if (ordersError) {
      console.log(`   ❌ Error: ${ordersError.message}`);
    } else {
      console.log(`   ⏱️  Time: ${recentOrdersTime}ms`);
      console.log(`   📊 Found: ${recentOrders?.length || 0} orders`);
      console.log(`   ${recentOrdersTime < 300 ? '✅' : '⚠️'} Target: <300ms`);
    }
    
    // Benchmark 4: Quick Add Products Search (Indexed)
    console.log('\n4️⃣  Quick Add Products Search (Indexed)');
    const searchStart = Date.now();
    const { data: searchResults, error: searchError } = await supabase
      .from('master_products')
      .select('id, name, brand, category', { count: 'exact' })
      .or('name.ilike.%test%,brand.ilike.%test%,category.ilike.%test%')
      .range(0, 49)
      .order('name');
    const searchTime = Date.now() - searchStart;
    
    if (searchError) {
      console.log(`   ❌ Error: ${searchError.message}`);
    } else {
      console.log(`   ⏱️  Time: ${searchTime}ms`);
      console.log(`   📊 Found: ${searchResults?.length || 0} products`);
      console.log(`   ${searchTime < 300 ? '✅' : '⚠️'} Target: <300ms`);
    }
    
    // Benchmark 5: Quick Add Products Pagination (Indexed)
    console.log('\n5️⃣  Quick Add Products Pagination (Indexed)');
    const paginationStart = Date.now();
    const { data: paginatedResults, error: paginationError } = await supabase
      .from('master_products')
      .select('id, name, brand, category, subcategory, min_qty, unit', { count: 'exact' })
      .range(0, 49)
      .order('name');
    const paginationTime = Date.now() - paginationStart;
    
    if (paginationError) {
      console.log(`   ❌ Error: ${paginationError.message}`);
    } else {
      console.log(`   ⏱️  Time: ${paginationTime}ms`);
      console.log(`   📊 Found: ${paginatedResults?.length || 0} products`);
      console.log(`   ${paginationTime < 300 ? '✅' : '⚠️'} Target: <300ms`);
    }
    
    // Benchmark 6: Parallel Queries (Dashboard Load Simulation)
    console.log('\n6️⃣  Parallel Dashboard Load (Simulated)');
    const parallelStart = Date.now();
    const [statsResult, ordersResult] = await Promise.all([
      supabase.rpc('get_order_stats', { seller_id: sellerId }),
      supabase.from('orders')
        .select('id, total_amount, status, created_at')
        .eq('seller_id', sellerId)
        .order('created_at', { ascending: false })
        .limit(5)
    ]);
    const parallelTime = Date.now() - parallelStart;
    
    console.log(`   ⏱️  Time: ${parallelTime}ms`);
    console.log(`   📊 Stats: ${statsResult.data ? 'OK' : 'Error'}`);
    console.log(`   📊 Orders: ${ordersResult.data?.length || 0} items`);
    console.log(`   ${parallelTime < 2000 ? '✅' : '⚠️'} Target: <2000ms (2 seconds)`);
    
    // Summary
    console.log('\n' + '='.repeat(60));
    console.log('\n📊 Performance Summary\n');
    
    const results = [
      { name: 'Order Stats', time: orderStatsTime, target: 500 },
      { name: 'Product Stats', time: productStatsTime, target: 500 },
      { name: 'Recent Orders', time: recentOrdersTime, target: 300 },
      { name: 'Product Search', time: searchTime, target: 300 },
      { name: 'Pagination', time: paginationTime, target: 300 },
      { name: 'Dashboard Load', time: parallelTime, target: 2000 }
    ];
    
    const allPassed = results.every(r => r.time < r.target);
    
    results.forEach(r => {
      const status = r.time < r.target ? '✅' : '⚠️';
      const percentage = Math.round((r.time / r.target) * 100);
      console.log(`${status} ${r.name.padEnd(20)} ${r.time}ms / ${r.target}ms (${percentage}%)`);
    });
    
    console.log('\n' + '='.repeat(60));
    
    if (allPassed) {
      console.log('\n🎉 All performance targets MET!');
      console.log('\nDashboard optimization is working perfectly!\n');
    } else {
      console.log('\n⚠️  Some targets not met');
      console.log('\nNote: Performance may improve with:');
      console.log('  - More data in the database');
      console.log('  - Database VACUUM ANALYZE');
      console.log('  - Warm cache (run benchmark again)\n');
    }
    
    // Recommendations
    console.log('💡 Recommendations:\n');
    if (parallelTime < 2000) {
      console.log('  ✅ Dashboard load time is excellent');
    } else {
      console.log('  ⚠️  Consider implementing caching layer');
    }
    
    if (searchTime < 300 && paginationTime < 300) {
      console.log('  ✅ Quick Add modal will be very responsive');
    } else {
      console.log('  ⚠️  Consider prefetching Quick Add products');
    }
    
    console.log('\n');
    
  } catch (error) {
    console.error('\n❌ Benchmark failed:', error.message);
    console.error('\nPlease ensure:');
    console.error('  1. Migration has been applied');
    console.error('  2. Database has some test data');
    console.error('  3. Environment variables are correct\n');
  }
}

benchmark();
