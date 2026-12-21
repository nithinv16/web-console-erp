/**
 * Master Data Import API
 * 
 * POST /api/migration/projects/[id]/master-data
 * Import master data (products, customers, suppliers, etc.) for a migration project
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { masterDataImporter, MasterDataImportConfig } from '@/lib/services/migration/master-data-importer';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = createClient();
    
    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const projectId = (await params).id;
    const body = await request.json();

    // Verify project exists and user has access
    const { data: project, error: projectError } = await supabase
      .from('migration_projects')
      .select('*, companies!inner(id)')
      .eq('id', projectId)
      .single();

    if (projectError || !project) {
      return NextResponse.json(
        { error: 'Migration project not found' },
        { status: 404 }
      );
    }

    // Prepare import configuration
    const config: MasterDataImportConfig = {
      projectId,
      companyId: project.company_id,
      userId: user.id,
      includeProducts: body.includeProducts !== false,
      includeCustomers: body.includeCustomers !== false,
      includeSuppliers: body.includeSuppliers !== false,
      includeTaxMasters: body.includeTaxMasters !== false,
      includeWarehouses: body.includeWarehouses !== false,
      includePriceLists: body.includePriceLists !== false,
      includeChartOfAccounts: body.includeChartOfAccounts !== false
    };

    // Import master data
    const result = await masterDataImporter.importAllMasterData(config, {
      products: body.products,
      customers: body.customers,
      suppliers: body.suppliers,
      taxMasters: body.taxMasters,
      warehouses: body.warehouses,
      priceLists: body.priceLists,
      accounts: body.accounts
    });

    // Log audit trail
    await supabase
      .from('migration_audit_log')
      .insert({
        project_id: projectId,
        action: 'master_data_import',
        performed_by: user.id,
        details: {
          summary: result.summary,
          totalRecords: result.totalRecords,
          successfulRecords: result.successfulRecords,
          failedRecords: result.failedRecords
        }
      });

    return NextResponse.json({
      success: result.success,
      result
    });
  } catch (error: any) {
    console.error('Master data import error:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to import master data') },
      { status: 500 }
    );
  }
}

/**
 * GET /api/migration/projects/[id]/master-data
 * Get master data import status and summary
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = createClient();
    
    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const projectId = (await params).id;

    // Get staging data summary
    const { data: stagingData, error: stagingError } = await supabase
      .from('migration_staging_data')
      .select('entity_type, status')
      .eq('project_id', projectId);

    if (stagingError) {
      throw stagingError;
    }

    // Group by entity type and status
    const summary: Record<string, Record<string, number>> = {};
    
    stagingData?.forEach(record => {
      if (!summary[record.entity_type]) {
        summary[record.entity_type] = {};
      }
      summary[record.entity_type][record.status] = 
        (summary[record.entity_type][record.status] || 0) + 1;
    });

    // Get latest audit log entry
    const { data: auditLog } = await supabase
      .from('migration_audit_log')
      .select('*')
      .eq('project_id', projectId)
      .eq('action', 'master_data_import')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    return NextResponse.json({
      summary,
      latestImport: auditLog
    });
  } catch (error: any) {
    console.error('Get master data status error:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to get master data status') },
      { status: 500 }
    );
  }
}
