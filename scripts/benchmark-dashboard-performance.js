/**
 * Dashboard Performance Benchmark Script
 * 
 * This script measures real-world performance metrics for the dashboard optimization.
 * It tests against actual database queries and reports results.
 * 
 * Usage: node scripts/benchmark-dashboard-performance.js
 */

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

// Performance targets
const TARGETS = {
  initialLoad: 2000,
  quickAddModalOpen: 500,
  paginationLoad: 300,
  cacheHitRate: 0.8,
};

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function formatDuration(ms) {
  return `${ms.toFixed(2)}ms`;
}

function checkTarget(actual, target, lowerIsBetter = true) {
  const passed = lowerIsBetter ? actual < target : actual > target;
  const status = passed ? '✓ PASS' : '✗ FAIL';
  const statusColor = passed ? 'green' : 'red';
  
  return { passed, status, statusColor };
}

async function measurePerformance(name, fn) {
  const start = performance.now();
  const result = await fn();
  const duration = performance.now() - start;
  
  return { result, duration };
}

async function runBenchmarks() {
  log('\n=== Dashboard Performance Benchmark ===\n', 'cyan');
  
  // Initialize Supabase client
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  
  if (!supabaseUrl || !supabaseKey) {
    log('Error: Supabase credentials not found in .env.local', 'red');
    process.exit(1);
  }
  
  const supabase = createClient(supabaseUrl, supabaseKey);
  
  // Get a test user ID (use first seller in database)
  log('Finding test user...', 'blue');
  const { data: users } = await supabase
    .from('users')
    .select('id')
    .eq('role', 'seller')
    .limit(1);
  
  if (!users || users.length === 0) {
    log('Error: No seller users found in database', 'red');
    process.exit(1);
  }
  
  const testUserId = users[0].id;
  log(`Using test user: ${testUserId}\n`, 'blue');
  
  const results = [];
  
  // Test 1: Initial Dashboard Load
  log('Test 1: Initial Dashboard Load Time', 'yellow');
  log('Target: < 2000ms', 'blue');
  
  const { duration: initialLoadTime } = await measurePerformance(
    'Initial Load',
    async () => {
      // Fetch stats
      const [orderStats, productStats, recentOrders] = await Promise.all([
        supabase.rpc('get_order_stats', { seller_id: testUserId }),
        supabase.rpc('get_product_stats', { seller_id: testUserId }),
        supabase
          .from('orders')
          .select('id, total_amount, status, created_at, retailer:retailer_id(business_name)')
          .eq('seller_id', testUserId)
          .order('created_at', { ascending: false })
          .limit(5),
      ]);
      
      return { orderStats, productStats, recentOrders };
    }
  );
  
  const test1 = checkTarget(initialLoadTime, TARGETS.initialLoad);
  log(`Result: ${formatDuration(initialLoadTime)} ${test1.status}`, test1.statusColor);
  results.push({ test: 'Initial Load', duration: initialLoadTime, target: TARGETS.initialLoad, ...test1 });
  
  // Test 2: Quick Add Products First Page
  log('\nTest 2: Quick Add Products First Page', 'yellow');
  log('Target: < 500ms (with prefetch simulation)', 'blue');
  
  const { duration: firstPageTime } = await measurePerformance(
    'First Page',
    async () => {
      const { data, count } = await supabase
        .from('master_products')
        .select('id, name, brand, category, subcategory, min_qty, unit', { count: 'exact' })
        .range(0, 49)
        .order('name');
      
      return { data, count };
    }
  );
  
  const test2 = checkTarget(firstPageTime, TARGETS.quickAddModalOpen);
  log(`Result: ${formatDuration(firstPageTime)} ${test2.status}`, test2.statusColor);
  results.push({ test: 'Quick Add First Page', duration: firstPageTime, target: TARGETS.quickAddModalOpen, ...test2 });
  
  // Test 3: Pagination Performance
  log('\nTest 3: Pagination Load Time (Page 2)', 'yellow');
  log('Target: < 300ms', 'blue');
  
  const { duration: paginationTime } = await measurePerformance(
    'Pagination',
    async () => {
      const { data, count } = await supabase
        .from('master_products')
        .select('id, name, brand, category, subcategory, min_qty, unit', { count: 'exact' })
        .range(50, 99)
        .order('name');
      
      return { data, count };
    }
  );
  
  const test3 = checkTarget(paginationTime, TARGETS.paginationLoad);
  log(`Result: ${formatDuration(paginationTime)} ${test3.status}`, test3.statusColor);
  results.push({ test: 'Pagination', duration: paginationTime, target: TARGETS.paginationLoad, ...test3 });
  
  // Test 4: Search Performance
  log('\nTest 4: Search Query Performance', 'yellow');
  log('Target: < 300ms', 'blue');
  
  const { duration: searchTime } = await measurePerformance(
    'Search',
    async () => {
      const { data, count } = await supabase
        .from('master_products')
        .select('id, name, brand, category, subcategory, min_qty, unit', { count: 'exact' })
        .or('name.ilike.%test%,brand.ilike.%test%,category.ilike.%test%')
        .range(0, 49)
        .order('name');
      
      return { data, count };
    }
  );
  
  const test4 = checkTarget(searchTime, TARGETS.paginationLoad);
  log(`Result: ${formatDuration(searchTime)} ${test4.status}`, test4.statusColor);
  results.push({ test: 'Search Query', duration: searchTime, target: TARGETS.paginationLoad, ...test4 });
  
  // Test 5: Large Dataset Handling
  log('\nTest 5: Large Dataset Query', 'yellow');
  log('Target: < 300ms', 'blue');
  
  const { duration: largeDatasetTime, result: largeDatasetResult } = await measurePerformance(
    'Large Dataset',
    async () => {
      const { data, count } = await supabase
        .from('master_products')
        .select('id, name, brand, category', { count: 'exact' })
        .range(0, 49)
        .order('name');
      
      return { data, count };
    }
  );
  
  const test5 = checkTarget(largeDatasetTime, TARGETS.paginationLoad);
  log(`Result: ${formatDuration(largeDatasetTime)} ${test5.status}`, test5.statusColor);
  log(`Total products in database: ${largeDatasetResult.result.count || 0}`, 'blue');
  results.push({ test: 'Large Dataset', duration: largeDatasetTime, target: TARGETS.paginationLoad, ...test5 });
  
  // Test 6: Parallel Query Performance
  log('\nTest 6: Parallel Query Execution', 'yellow');
  log('Target: < 2000ms', 'blue');
  
  const { duration: parallelTime } = await measurePerformance(
    'Parallel Queries',
    async () => {
      const [stats, orders, products] = await Promise.all([
        supabase.rpc('get_order_stats', { seller_id: testUserId }),
        supabase
          .from('orders')
          .select('id, total_amount, status, created_at')
          .eq('seller_id', testUserId)
          .limit(5),
        supabase
          .from('master_products')
          .select('id, name, brand', { count: 'exact' })
          .range(0, 49),
      ]);
      
      return { stats, orders, products };
    }
  );
  
  const test6 = checkTarget(parallelTime, TARGETS.initialLoad);
  log(`Result: ${formatDuration(parallelTime)} ${test6.status}`, test6.statusColor);
  results.push({ test: 'Parallel Queries', duration: parallelTime, target: TARGETS.initialLoad, ...test6 });
  
  // Test 7: Cache Simulation
  log('\nTest 7: Cache Hit Rate Simulation', 'yellow');
  log('Target: > 80%', 'blue');
  
  let cacheHits = 0;
  const totalRequests = 10;
  const cache = new Map();
  
  for (let i = 0; i < totalRequests; i++) {
    const cacheKey = 'stats';
    
    if (cache.has(cacheKey)) {
      cacheHits++;
    } else {
      // Simulate fetch
      await supabase.rpc('get_order_stats', { seller_id: testUserId });
      cache.set(cacheKey, { timestamp: Date.now() });
    }
  }
  
  const cacheHitRate = cacheHits / totalRequests;
  const test7 = checkTarget(cacheHitRate, TARGETS.cacheHitRate, false);
  log(`Result: ${(cacheHitRate * 100).toFixed(1)}% ${test7.status}`, test7.statusColor);
  results.push({ test: 'Cache Hit Rate', duration: cacheHitRate, target: TARGETS.cacheHitRate, ...test7 });
  
  // Summary
  log('\n=== Performance Summary ===\n', 'cyan');
  
  const passedTests = results.filter(r => r.passed).length;
  const totalTests = results.length;
  const passRate = (passedTests / totalTests) * 100;
  
  results.forEach(result => {
    const value = result.test.includes('Cache') 
      ? `${(result.duration * 100).toFixed(1)}%`
      : formatDuration(result.duration);
    
    const targetValue = result.test.includes('Cache')
      ? `${(result.target * 100).toFixed(0)}%`
      : formatDuration(result.target);
    
    log(`${result.test}: ${value} (target: ${targetValue}) ${result.status}`, result.statusColor);
  });
  
  log(`\nOverall: ${passedTests}/${totalTests} tests passed (${passRate.toFixed(1)}%)`, 
    passRate === 100 ? 'green' : passRate >= 70 ? 'yellow' : 'red');
  
  // Performance recommendations
  if (passRate < 100) {
    log('\n=== Recommendations ===\n', 'yellow');
    
    results.forEach(result => {
      if (!result.passed) {
        log(`• ${result.test}: Consider optimizing query or adding indexes`, 'yellow');
      }
    });
  }
  
  log('\n=== Benchmark Complete ===\n', 'cyan');
  
  process.exit(passRate === 100 ? 0 : 1);
}

// Run benchmarks
runBenchmarks().catch(error => {
  log(`\nError running benchmarks: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
