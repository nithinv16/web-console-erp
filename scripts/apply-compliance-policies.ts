#!/usr/bin/env node

/**
 * Apply Compliance Retention Policies
 * 
 * This script should be run daily via cron job to automatically
 * apply data retention policies and delete expired data.
 * 
 * Usage:
 *   node scripts/apply-compliance-policies.ts
 * 
 * Cron example (daily at 2 AM):
 *   0 2 * * * cd /path/to/app && node scripts/apply-compliance-policies.ts
 */

import { createClient } from '@supabase/supabase-js'
import ComplianceService from '../lib/services/compliance'

// Load environment variables
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Error: Missing Supabase credentials')
  console.error('Please set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

// Create Supabase client with service role key
const supabase = createClient(supabaseUrl, supabaseServiceKey)

async function getAllCompanies() {
  const { data, error } = await supabase
    .from('companies')
    .select('id, name')
    .eq('subscription_status', 'active')

  if (error) {
    console.error('Error fetching companies:', error)
    return []
  }

  return data || []
}

async function processExportRequests() {
  console.log('\n=== Processing Export Requests ===')
  
  const complianceService = new ComplianceService(supabase)
  
  // Get pending export requests
  const requests = await complianceService.getDataExportRequests()
  const pending = requests.filter(r => r.status === 'pending')
  
  console.log(`Found ${pending.length} pending export requests`)
  
  for (const request of pending) {
    try {
      console.log(`Processing export request ${request.id}...`)
      await complianceService.processDataExport(request.id)
      console.log(`✓ Export request ${request.id} processed`)
    } catch (error) {
      console.error(`✗ Failed to process export request ${request.id}:`, error)
    }
  }
}

async function processDeletionRequests() {
  console.log('\n=== Processing Deletion Requests ===')
  
  const complianceService = new ComplianceService(supabase)
  
  // Get approved deletion requests
  const requests = await complianceService.getDeletionRequests('approved')
  
  console.log(`Found ${requests.length} approved deletion requests`)
  
  for (const request of requests) {
    try {
      console.log(`Processing deletion request ${request.id}...`)
      await complianceService.processDataDeletion(request.id)
      console.log(`✓ Deletion request ${request.id} processed`)
    } catch (error) {
      console.error(`✗ Failed to process deletion request ${request.id}:`, error)
    }
  }
}

async function applyRetentionPolicies() {
  console.log('\n=== Applying Retention Policies ===')
  
  const companies = await getAllCompanies()
  console.log(`Found ${companies.length} active companies`)
  
  let totalDeleted = 0
  
  for (const company of companies) {
    try {
      console.log(`\nProcessing company: ${company.name} (${company.id})`)
      
      const complianceService = new ComplianceService(supabase)
      const result = await complianceService.applyRetentionPolicies(company.id)
      
      if (result.success) {
        console.log(`✓ Deleted ${result.deletedCount} expired records`)
        totalDeleted += result.deletedCount
      } else {
        console.error(`✗ Failed: ${result.error}`)
      }
    } catch (error) {
      console.error(`✗ Error processing company ${company.id}:`, error)
    }
  }
  
  console.log(`\nTotal records deleted: ${totalDeleted}`)
}

async function generateComplianceReports() {
  console.log('\n=== Generating Compliance Reports ===')
  
  const companies = await getAllCompanies()
  
  for (const company of companies) {
    try {
      console.log(`\nGenerating report for: ${company.name}`)
      
      const complianceService = new ComplianceService(supabase)
      const report = await complianceService.generateComplianceReport(company.id)
      
      console.log('Report summary:')
      console.log(`  - Export requests: ${report.data_export_requests.length}`)
      console.log(`  - Deletion requests: ${report.data_deletion_requests.length}`)
      console.log(`  - Retention policies: ${report.retention_policies.length}`)
      
      // Optionally save report to file or send via email
      // await saveReport(company.id, report)
      // await emailReport(company.id, report)
      
    } catch (error) {
      console.error(`✗ Error generating report for ${company.id}:`, error)
    }
  }
}

async function main() {
  console.log('='.repeat(60))
  console.log('Compliance Policy Application Script')
  console.log('Started at:', new Date().toISOString())
  console.log('='.repeat(60))
  
  try {
    // Process pending export requests
    await processExportRequests()
    
    // Process approved deletion requests
    await processDeletionRequests()
    
    // Apply retention policies
    await applyRetentionPolicies()
    
    // Generate compliance reports (optional)
    // await generateComplianceReports()
    
    console.log('\n' + '='.repeat(60))
    console.log('✓ Compliance policy application completed successfully')
    console.log('Finished at:', new Date().toISOString())
    console.log('='.repeat(60))
    
    process.exit(0)
  } catch (error) {
    console.error('\n' + '='.repeat(60))
    console.error('✗ Compliance policy application failed')
    console.error('Error:', error)
    console.error('='.repeat(60))
    
    process.exit(1)
  }
}

// Run the script
main()
