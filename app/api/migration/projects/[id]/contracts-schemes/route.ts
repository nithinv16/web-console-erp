/**
 * Contracts and Schemes Import API
 * 
 * POST /api/migration/projects/[id]/contracts-schemes
 * Import contracts and promotional schemes for a migration project
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { contractsSchemesImporter, ContractsSchemesImportConfig } from '@/lib/services/migration/contracts-schemes-importer';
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
    const config: ContractsSchemesImportConfig = {
      projectId,
      companyId: project.company_id,
      userId: user.id,
      includeContracts: body.includeContracts !== false,
      includeSchemes: body.includeSchemes !== false
    };

    // Import contracts and schemes
    const result = await contractsSchemesImporter.importAllContractsAndSchemes(config, {
      contracts: body.contracts,
      schemes: body.schemes
    });

    // Log audit trail
    await supabase
      .from('migration_audit_log')
      .insert({
        project_id: projectId,
        action: 'contracts_schemes_import',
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
    console.error('Contracts and schemes import error:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to import contracts and schemes') },
      { status: 500 }
    );
  }
}

/**
 * GET /api/migration/projects/[id]/contracts-schemes
 * Get contracts and schemes import status and summary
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
      .eq('project_id', projectId)
      .in('entity_type', ['contract', 'scheme']);

    if (stagingError) {
      throw stagingError;
    }

    // Calculate summary
    let contractCount = 0;
    let schemeCount = 0;

    stagingData?.forEach(record => {
      if (record.entity_type === 'contract') {
        contractCount++;
      } else if (record.entity_type === 'scheme') {
        schemeCount++;
      }
    });

    // Get latest audit log entry
    const { data: auditLog } = await supabase
      .from('migration_audit_log')
      .select('*')
      .eq('project_id', projectId)
      .eq('action', 'contracts_schemes_import')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    return NextResponse.json({
      summary: {
        contracts: contractCount,
        schemes: schemeCount
      },
      latestImport: auditLog
    });
  } catch (error: any) {
    console.error('Get contracts and schemes status error:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to get contracts and schemes status') },
      { status: 500 }
    );
  }
}
