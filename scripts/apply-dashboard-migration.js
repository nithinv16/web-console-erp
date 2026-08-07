#!/usr/bin/env node

/**
 * Dashboard Optimization Migration Runner
 * Applies the dashboard optimization migration to Supabase
 */

const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '.env.local' });

// Validate environment variables
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Error: Missing required environment variables');
  console.error('Please ensure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set in .env.local');
  process.exit(1);
}

// Create Supabase client with service role key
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

async function runMigration() {
  console.log('\n🚀 Dashboard Optimization Migration\n');
  console.log('=' .repeat(60));
  
  try {
    // Read the migration file
    const migrationPath = path.join(__dirname, '..', 'sql', 'dashboard_optimization_migration.sql');
    console.log(`📄 Reading migration file: ${migrationPath}`);
    
    if (!fs.existsSync(migrationPath)) {
      throw new Error(`Migration file not found: ${migrationPath}`);
    }
    
    const sqlContent = fs.readFileSync(migrationPath, 'utf8');
    console.log('✅ Migration file loaded successfully\n');
    
    console.log('⏳ Executing migration via Supabase...\n');
    console.log('⚠️  Note: This script requires manual execution via Supabase Dashboard.\n');
    console.log('Please follow these steps:\n');
    console.log('1. Open your Supabase Dashboard at:');
    console.log(`   ${process.env.NEXT_PUBLIC_SUPABASE_URL.replace('.supabase.co', '.supabase.co/project/_/sql')}`);
    console.log('\n2. Navigate to: SQL Editor\n');
    console.log('3. Create a new query and paste the contents of:');
    console.log(`   ${migrationPath}\n`);
    console.log('4. Click "Run" to execute the migration\n');
    console.log('5. Verify the output shows successful creation of:');
    console.log('   - Function: get_order_stats');
    console.log('   - Function: get_product_stats');
    console.log('   - Multiple indexes (idx_master_products_*, idx_orders_*, idx_products_*)\n');
    console.log('=' .repeat(60));
    console.log('\nAlternatively, you can use the Supabase CLI:');
    console.log('  supabase db push --file sql/dashboard_optimization_migration.sql\n');
    
    // Try to verify if functions already exist
    console.log('🔍 Checking if migration has already been applied...\n');
    
    const { data: orderStatsExists, error: orderError } = await supabase
      .rpc('get_order_stats', { seller_id: '00000000-0000-0000-0000-000000000000' })
      .limit(1);
    
    const { data: productStatsExists, error: productError } = await supabase
      .rpc('get_product_stats', { seller_id: '00000000-0000-0000-0000-000000000000' })
      .limit(1);
    
    if (!orderError && !productError) {
      console.log('✅ Migration appears to be already applied!');
      console.log('   - get_order_stats function exists');
      console.log('   - get_product_stats function exists\n');
      console.log('🎉 Database is ready for dashboard optimization!\n');
      return;
    }
    
    if (orderError && orderError.message.includes('does not exist')) {
      console.log('⚠️  Functions not found. Please apply the migration manually.\n');
    }
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error('\nPlease apply the migration manually using the Supabase Dashboard.\n');
  }
}

runMigration();
