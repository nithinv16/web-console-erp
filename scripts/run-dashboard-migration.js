#!/usr/bin/env node

/**
 * Dashboard Optimization Migration Runner
 * 
 * This script applies the dashboard optimization migration which includes:
 * - SQL aggregation functions for order and product statistics
 * - Database indexes for improved query performance
 * 
 * Usage: node scripts/run-dashboard-migration.js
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

// Create Supabase client with service role key for admin operations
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

/**
 * Execute SQL migration file
 */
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
    
    // Split SQL into individual statements (basic split by semicolon)
    // Note: This is a simple approach. For complex SQL, consider using a proper SQL parser
    const statements = sqlContent
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--') && !s.startsWith('/*'));
    
    console.log(`📊 Found ${statements.length} SQL statements to execute\n`);
    console.log('⏳ Executing migration...\n');
    
    // Execute each statement
    let successCount = 0;
    let errorCount = 0;
    
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i] + ';';
      
      // Skip comments and empty statements
      if (statement.trim().startsWith('--') || statement.trim().length < 5) {
        continue;
      }
      
      try {
        const { data, error } = await supabase.rpc('exec_sql', { 
          sql_query: statement 
        });
        
        if (error) {
          // Try direct query execution as fallback
          const { error: directError } = await supabase.from('_').select('*').limit(0);
          
          // If exec_sql doesn't exist, we need to execute via SQL editor
          if (error.message.includes('function') && error.message.includes('does not exist')) {
            console.log('\n⚠️  Note: Direct SQL execution via API is not available.');
            console.log('Please run the migration manually using one of these methods:\n');
            console.log('Method 1: Supabase Dashboard');
            console.log('  1. Open your Supabase Dashboard');
            console.log('  2. Navigate to SQL Editor');
            console.log('  3. Copy contents of sql/dashboard_optimization_migration.sql');
            console.log('  4. Paste and click "Run"\n');
            console.log('Method 2: Supabase CLI');
            console.log('  supabase db push --file sql/dashboard_optimization_migration.sql\n');
            process.exit(0);
          }
          
          console.error(`❌ Error in statement ${i + 1}:`, error.message);
          errorCount++;
        } else {
          successCount++;
          
          // Log progress for key operations
          if (statement.includes('CREATE OR REPLACE FUNCTION')) {
            const funcName = statement.match(/FUNCTION\s+(\w+)/i)?.[1];
            console.log(`  ✓ Created function: ${funcName}`);
          } else if (statement.includes('CREATE INDEX')) {
            const indexName = statement.match(/INDEX\s+(?:IF NOT EXISTS\s+)?(\w+)/i)?.[1];
            console.log(`  ✓ Created index: ${indexName}`);
          }
        }
      } catch (err) {
        console.error(`❌ Exception in statement ${i + 1}:`, err.message);
        errorCount++;
      }
    }
    
    console.log('\n' + '='.repeat(60));
    console.log(`\n📈 Migration Summary:`);
    console.log(`   ✅ Successful: ${successCount}`);
    console.log(`   ❌ Failed: ${errorCount}`);
    
    if (errorCount === 0) {
      console.log('\n🎉 Migration completed successfully!\n');
      console.log('Next steps:');
      console.log('  1. Verify functions: SELECT routine_name FROM information_schema.routines WHERE routine_name LIKE \'get_%_stats\';');
      console.log('  2. Verify indexes: SELECT indexname FROM pg_indexes WHERE indexname LIKE \'idx_%\';');
      console.log('  3. Test query performance with the new optimizations\n');
    } else {
      console.log('\n⚠️  Migration completed with errors. Please review the output above.\n');
      process.exit(1);
    }
    
  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    console.error('\nPlease run the migration manually using the Supabase Dashboard:');
    console.error('  1. Open Supabase Dashboard > SQL Editor');
    console.error('  2. Copy contents of sql/dashboard_optimization_migration.sql');
    console.error('  3. Paste and execute\n');
    process.exit(1);
  }
}

// Run the migration
runMigration();
