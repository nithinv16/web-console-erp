// DEV-ONLY SCRIPT. Loads .env.local, which points at the PRODUCTION Supabase project.
// Run from the repo root with ALLOW_PROD_SCRIPTS=yes only if you really mean to hit that project.
require('dotenv').config({ path: '.env.local' });
console.error(`[${require('path').basename(__filename)}] target Supabase project: ${process.env.NEXT_PUBLIC_SUPABASE_URL || '(unset)'}`);
if (process.env.ALLOW_PROD_SCRIPTS !== 'yes') {
  console.error('Refusing to run: set ALLOW_PROD_SCRIPTS=yes to run this script against the project above.');
  process.exit(1);
}
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

console.log('Environment variables:');
console.log('URL:', process.env.NEXT_PUBLIC_SUPABASE_URL);
console.log('Key exists:', !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

async function testConnection() {
  try {
    console.log('Testing Supabase connection...');
    
    // Simple test query
    const { data, error } = await supabase
      .from('companies')
      .select('id, name')
      .limit(1);
    
    if (error) {
      console.error('Connection error:', error);
      return;
    }
    
    console.log('Connection successful!');
    console.log('Companies found:', data);
    
  } catch (err) {
    console.error('Unexpected error:', err);
  }
}

testConnection();