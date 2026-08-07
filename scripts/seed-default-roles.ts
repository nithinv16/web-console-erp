/**
 * Script to seed default system roles into the database
 * Run this script after setting up the database schema
 * 
 * Usage:
 * npx tsx scripts/seed-default-roles.ts
 */

import { createClient } from '@supabase/supabase-js'
import { seedDefaultRoles } from '../lib/services/seed-roles'
import * as dotenv from 'dotenv'
import * as path from 'path'

// Load environment variables
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') })

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceKey) {
    console.error('Error: Missing required environment variables')
    console.error('Please ensure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set in .env.local')
    process.exit(1)
  }

  console.log('Connecting to Supabase...')
  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })

  console.log('Connected successfully')
  console.log('Starting role seeding process...\n')

  try {
    await seedDefaultRoles(supabase)
    console.log('\n✓ Successfully seeded all default roles')
    process.exit(0)
  } catch (error) {
    console.error('\n✗ Error seeding roles:', error)
    process.exit(1)
  }
}

main()
