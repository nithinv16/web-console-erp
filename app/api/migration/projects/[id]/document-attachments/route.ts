/**
 * Document Attachments Import API
 * 
 * POST /api/migration/projects/[id]/document-attachments
 * Import document attachments for a migration project
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { documentAttachmentsImporter, DocumentAttachmentsImportConfig } from '@/lib/services/migration/document-attachments-importer';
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
    const config: DocumentAttachmentsImportConfig = {
      projectId,
      companyId: project.company_id,
      userId: user.id,
      storageBasePath: body.storageBasePath
    };

    // Import document attachments
    const result = await documentAttachmentsImporter.importAllDocumentAttachments(
      config,
      body.documents
    );

    // Log audit trail
    await supabase
      .from('migration_audit_log')
      .insert({
        project_id: projectId,
        action: 'document_attachments_import',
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
    console.error('Document attachments import error:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to import document attachments') },
      { status: 500 }
    );
  }
}

/**
 * GET /api/migration/projects/[id]/document-attachments
 * Get document attachments import status and summary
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
      .select('entity_type, status, source_data')
      .eq('project_id', projectId)
      .eq('entity_type', 'document_attachment');

    if (stagingError) {
      throw stagingError;
    }

    // Calculate summary
    let documentCount = 0;
    let totalSize = 0;
    const byType: Record<string, number> = {};

    stagingData?.forEach(record => {
      documentCount++;
      totalSize += record.source_data.file_size || 0;
      const docType = record.source_data.document_type;
      byType[docType] = (byType[docType] || 0) + 1;
    });

    // Get latest audit log entry
    const { data: auditLog } = await supabase
      .from('migration_audit_log')
      .select('*')
      .eq('project_id', projectId)
      .eq('action', 'document_attachments_import')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    return NextResponse.json({
      summary: {
        documents: documentCount,
        totalSize,
        byType
      },
      latestImport: auditLog
    });
  } catch (error: any) {
    console.error('Get document attachments status error:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to get document attachments status') },
      { status: 500 }
    );
  }
}
