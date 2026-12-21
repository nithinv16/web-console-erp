/**
 * Historical Transactions Import API
 * 
 * POST /api/migration/projects/[id]/historical-transactions
 * Import historical transactions (invoices, receipts, payments) for a migration project
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { historicalTransactionsImporter, HistoricalTransactionsImportConfig } from '@/lib/services/migration/historical-transactions-importer';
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
    const config: HistoricalTransactionsImportConfig = {
      projectId,
      companyId: project.company_id,
      userId: user.id,
      startDate: body.startDate || new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // Default: 1 year ago
      endDate: body.endDate || new Date().toISOString().split('T')[0],
      includeInvoices: body.includeInvoices !== false,
      includeReceipts: body.includeReceipts !== false,
      includePayments: body.includePayments !== false,
      preserveSequence: body.preserveSequence !== false
    };

    // Import historical transactions
    const result = await historicalTransactionsImporter.importAllHistoricalTransactions(config, {
      invoices: body.invoices,
      receipts: body.receipts,
      payments: body.payments
    });

    // Log audit trail
    await supabase
      .from('migration_audit_log')
      .insert({
        project_id: projectId,
        action: 'historical_transactions_import',
        performed_by: user.id,
        details: {
          summary: result.summary,
          totalRecords: result.totalRecords,
          successfulRecords: result.successfulRecords,
          failedRecords: result.failedRecords,
          dateRange: {
            startDate: config.startDate,
            endDate: config.endDate
          }
        }
      });

    return NextResponse.json({
      success: result.success,
      result
    });
  } catch (error: any) {
    console.error('Historical transactions import error:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to import historical transactions') },
      { status: 500 }
    );
  }
}

/**
 * GET /api/migration/projects/[id]/historical-transactions
 * Get historical transactions import status and summary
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

    // Get staging data summary for historical transactions
    const { data: stagingData, error: stagingError } = await supabase
      .from('migration_staging_data')
      .select('entity_type, status, source_data')
      .eq('project_id', projectId)
      .in('entity_type', ['historical_invoice', 'historical_receipt', 'historical_payment']);

    if (stagingError) {
      throw stagingError;
    }

    // Calculate summary
    let invoiceCount = 0;
    let receiptCount = 0;
    let paymentCount = 0;
    let totalInvoiceAmount = 0;
    let totalReceiptAmount = 0;
    let totalPaymentAmount = 0;

    stagingData?.forEach(record => {
      if (record.entity_type === 'historical_invoice') {
        invoiceCount++;
        totalInvoiceAmount += record.source_data.total_amount || 0;
      } else if (record.entity_type === 'historical_receipt') {
        receiptCount++;
        totalReceiptAmount += record.source_data.amount || 0;
      } else if (record.entity_type === 'historical_payment') {
        paymentCount++;
        totalPaymentAmount += record.source_data.amount || 0;
      }
    });

    // Get latest audit log entry
    const { data: auditLog } = await supabase
      .from('migration_audit_log')
      .select('*')
      .eq('project_id', projectId)
      .eq('action', 'historical_transactions_import')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    return NextResponse.json({
      summary: {
        invoices: invoiceCount,
        totalInvoiceAmount,
        receipts: receiptCount,
        totalReceiptAmount,
        payments: paymentCount,
        totalPaymentAmount
      },
      latestImport: auditLog
    });
  } catch (error: any) {
    console.error('Get historical transactions status error:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to get historical transactions status') },
      { status: 500 }
    );
  }
}
