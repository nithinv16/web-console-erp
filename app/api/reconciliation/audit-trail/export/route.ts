/**
 * Audit Trail Export API
 * 
 * Export audit trail for compliance and reporting
 * 
 * Task: 22.10 - Maintain audit trail
 * Requirements: 23.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { reconciliationAuditTrail } from '@/lib/services/reconciliation/reconciliation-audit-trail';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/reconciliation/audit-trail/export
 * Export audit trail in JSON or CSV format
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    
    const companyId = searchParams.get('companyId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const format = searchParams.get('format') || 'json';

    if (!companyId || !startDate || !endDate) {
      return NextResponse.json(
        { error: 'Company ID, start date, and end date are required' },
        { status: 400 }
      );
    }

    if (!['json', 'csv'].includes(format)) {
      return NextResponse.json(
        { error: 'Format must be json or csv' },
        { status: 400 }
      );
    }

    const exportData = await reconciliationAuditTrail.exportAuditLog({
      companyId,
      startDate,
      endDate,
      format: format as 'json' | 'csv',
    });

    const contentType = format === 'csv' 
      ? 'text/csv' 
      : 'application/json';
    
    const filename = `reconciliation-audit-trail-${startDate}-to-${endDate}.${format}`;

    return new NextResponse(exportData, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error('Error exporting audit trail:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { error: 'Failed to export audit trail' },
      { status: 500 }
    );
  }
}
