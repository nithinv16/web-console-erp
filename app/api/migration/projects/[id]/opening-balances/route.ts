/**
 * Opening Balances Import API
 * 
 * POST /api/migration/projects/[id]/opening-balances
 * Import opening balances (stock and ledgers) for a migration project
 * 
 * POST /api/migration/projects/[id]/opening-balances/validate
 * Validate opening balances before import
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { openingBalancesImporter, OpeningBalancesImportConfig } from '@/lib/services/migration/opening-balances-importer';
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
    const config: OpeningBalancesImportConfig = {
      projectId,
      companyId: project.company_id,
      userId: user.id,
      openingDate: body.openingDate || new Date().toISOString().split('T')[0],
      includeStock: body.includeStock !== false,
      includeLedgers: body.includeLedgers !== false
    };

    // Import opening balances
    const result = await openingBalancesImporter.importAllOpeningBalances(config, {
      stockBalances: body.stockBalances,
      ledgerBalances: body.ledgerBalances
    });

    // Log audit trail
    await supabase
      .from('migration_audit_log')
      .insert({
        project_id: projectId,
        action: 'opening_balances_import',
        performed_by: user.id,
        details: {
          summary: result.summary,
          totalRecords: result.totalRecords,
          successfulRecords: result.successfulRecords,
          failedRecords: result.failedRecords,
          openingDate: config.openingDate
        }
      });

    return NextResponse.json({
      success: result.success,
      result
    });
  } catch (error: any) {
    console.error('Opening balances import error:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to import opening balances') },
      { status: 500 }
    );
  }
}

/**
 * GET /api/migration/projects/[id]/opening-balances
 * Get opening balances import status and summary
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

    // Get staging data summary for opening balances
    const { data: stagingData, error: stagingError } = await supabase
      .from('migration_staging_data')
      .select('entity_type, status, source_data')
      .eq('project_id', projectId)
      .in('entity_type', ['stock_opening_balance', 'ledger_opening_balance']);

    if (stagingError) {
      throw stagingError;
    }

    // Calculate summary
    let totalStockValue = 0;
    let totalDebits = 0;
    let totalCredits = 0;
    let stockCount = 0;
    let ledgerCount = 0;

    stagingData?.forEach(record => {
      if (record.entity_type === 'stock_opening_balance') {
        stockCount++;
        totalStockValue += record.source_data.total_value || 0;
      } else if (record.entity_type === 'ledger_opening_balance') {
        ledgerCount++;
        if (record.source_data.balance_type === 'DEBIT') {
          totalDebits += record.source_data.opening_balance || 0;
        } else {
          totalCredits += record.source_data.opening_balance || 0;
        }
      }
    });

    const balanceMatches = Math.abs(totalDebits - totalCredits) < 0.01;

    // Get latest audit log entry
    const { data: auditLog } = await supabase
      .from('migration_audit_log')
      .select('*')
      .eq('project_id', projectId)
      .eq('action', 'opening_balances_import')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    return NextResponse.json({
      summary: {
        stockItems: stockCount,
        totalStockValue,
        ledgerAccounts: ledgerCount,
        totalDebits,
        totalCredits,
        balanceMatches
      },
      latestImport: auditLog
    });
  } catch (error: any) {
    console.error('Get opening balances status error:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to get opening balances status') },
      { status: 500 }
    );
  }
}
