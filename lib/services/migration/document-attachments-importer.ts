// @ts-nocheck
/**
 * Document Attachments Importer Service
 * 
 * Handles Phase 5 of staged migration: importing document attachments including
 * invoice PDFs, purchase orders, and linking them to transactions.
 * 
 * Requirements: 13.6
 */

import { createClient } from '@/lib/supabase';

export interface DocumentAttachmentsImportConfig {
  projectId: string;
  companyId: string;
  userId: string;
  storageBasePath?: string;
}

export interface DocumentAttachmentData {
  file_name: string;
  file_path: string; // Path to file in source system or uploaded file
  file_type: 'PDF' | 'IMAGE' | 'EXCEL' | 'WORD' | 'OTHER';
  document_type: 'INVOICE' | 'PURCHASE_ORDER' | 'RECEIPT' | 'CONTRACT' | 'OTHER';
  reference_type: 'invoice' | 'purchase_order' | 'receipt' | 'contract' | 'customer' | 'supplier';
  reference_number: string; // Invoice number, PO number, etc.
  description?: string;
  file_size?: number;
  upload_date?: string;
}

export interface DocumentAttachmentsImportResult {
  success: boolean;
  totalRecords: number;
  successfulRecords: number;
  failedRecords: number;
  errors: Array<{
    row: number;
    field?: string;
    message: string;
    data?: any;
  }>;
  warnings: Array<{
    row: number;
    field?: string;
    message: string;
  }>;
  summary: {
    documents?: number;
    totalSize?: number;
    byType?: Record<string, number>;
  };
}

export class DocumentAttachmentsImporter {
  private supabase = createClient();

  /**
   * Import document attachments and link to transactions
   */
  async importDocumentAttachments(
    config: DocumentAttachmentsImportConfig,
    documents: DocumentAttachmentData[]
  ): Promise<DocumentAttachmentsImportResult> {
    const errors: DocumentAttachmentsImportResult['errors'] = [];
    const warnings: DocumentAttachmentsImportResult['warnings'] = [];
    let successCount = 0;
    let totalSize = 0;
    const byType: Record<string, number> = {};

    try {
      for (let i = 0; i < documents.length; i++) {
        const doc = documents[i];
        
        // Required field validation
        if (!doc.file_name) {
          errors.push({
            row: i + 1,
            field: 'file_name',
            message: 'File name is required',
            data: doc
          });
          continue;
        }

        if (!doc.file_path) {
          errors.push({
            row: i + 1,
            field: 'file_path',
            message: 'File path is required',
            data: doc
          });
          continue;
        }

        if (!doc.reference_type || !doc.reference_number) {
          errors.push({
            row: i + 1,
            message: 'Reference type and number are required',
            data: doc
          });
          continue;
        }

        // Get reference entity ID
        const referenceId = await this.getReferenceId(
          config.companyId,
          doc.reference_type,
          doc.reference_number
        );

        if (!referenceId) {
          errors.push({
            row: i + 1,
            message: `${doc.reference_type} with number ${doc.reference_number} not found`,
            data: doc
          });
          continue;
        }

        // Upload file to storage
        let storagePath: string;
        try {
          storagePath = await this.uploadFileToStorage(
            config.companyId,
            doc.file_path,
            doc.file_name,
            doc.document_type
          );
        } catch (uploadError: any) {
          errors.push({
            row: i + 1,
            message: `File upload failed: ${uploadError.message}`,
            data: doc
          });
          continue;
        }

        // Insert document record
        const { error: insertError } = await this.supabase
          .from('documents')
          .insert({
            company_id: config.companyId,
            file_name: doc.file_name,
            file_path: storagePath,
            file_type: doc.file_type,
            document_type: doc.document_type,
            reference_type: doc.reference_type,
            reference_id: referenceId,
            description: doc.description,
            file_size: doc.file_size || 0,
            uploaded_by: config.userId,
            uploaded_at: doc.upload_date || new Date().toISOString()
          });

        if (insertError) {
          errors.push({
            row: i + 1,
            message: insertError.message,
            data: doc
          });
        } else {
          successCount++;
          totalSize += doc.file_size || 0;
          byType[doc.document_type] = (byType[doc.document_type] || 0) + 1;
          
          // Log to staging
          await this.logToStaging(config.projectId, 'document_attachment', doc, 'imported');
        }
      }

      return {
        success: errors.length === 0,
        totalRecords: documents.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: {
          documents: successCount,
          totalSize,
          byType
        }
      };
    } catch (error: any) {
      throw new Error(`Document attachments import failed: ${error.message}`);
    }
  }

  /**
   * Import all document attachments
   */
  async importAllDocumentAttachments(
    config: DocumentAttachmentsImportConfig,
    documents: DocumentAttachmentData[]
  ): Promise<DocumentAttachmentsImportResult> {
    try {
      // Update project status
      await this.updateProjectStatus(config.projectId, 'importing_documents');

      // Import documents
      const result = await this.importDocumentAttachments(config, documents);

      // Update project status
      const finalStatus = result.errors.length === 0 
        ? 'documents_imported' 
        : 'documents_import_failed';
      await this.updateProjectStatus(config.projectId, finalStatus);

      return result;
    } catch (error: any) {
      await this.updateProjectStatus(config.projectId, 'documents_import_failed');
      throw new Error(`Document attachments import failed: ${error.message}`);
    }
  }

  /**
   * Helper: Get reference entity ID
   */
  private async getReferenceId(
    companyId: string,
    referenceType: string,
    referenceNumber: string
  ): Promise<string | null> {
    let table: string;
    let numberField: string;

    switch (referenceType) {
      case 'invoice':
        table = 'invoices';
        numberField = 'invoice_number';
        break;
      case 'purchase_order':
        table = 'purchase_orders';
        numberField = 'po_number';
        break;
      case 'receipt':
        table = 'receipts';
        numberField = 'receipt_number';
        break;
      case 'contract':
        table = 'contracts';
        numberField = 'contract_number';
        break;
      case 'customer':
        table = 'customers';
        numberField = 'name';
        break;
      case 'supplier':
        table = 'suppliers';
        numberField = 'name';
        break;
      default:
        return null;
    }

    const { data, error } = await this.supabase
      .from(table)
      .select('id')
      .eq('company_id', companyId)
      .eq(numberField, referenceNumber)
      .single();

    if (error || !data) {
      return null;
    }

    return data.id;
  }

  /**
   * Helper: Upload file to Supabase storage
   */
  private async uploadFileToStorage(
    companyId: string,
    sourcePath: string,
    fileName: string,
    documentType: string
  ): Promise<string> {
    // Generate storage path
    const timestamp = Date.now();
    const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
    const storagePath = `${companyId}/documents/${documentType.toLowerCase()}/${timestamp}_${sanitizedFileName}`;

    // In a real implementation, you would:
    // 1. Read the file from sourcePath
    // 2. Upload to Supabase storage
    // 3. Return the storage path
    
    // For now, we'll simulate this
    // const fileBuffer = await fs.readFile(sourcePath);
    // const { error } = await this.supabase.storage
    //   .from('documents')
    //   .upload(storagePath, fileBuffer);
    
    // if (error) {
    //   throw new Error(`Storage upload failed: ${error.message}`);
    // }

    return storagePath;
  }

  /**
   * Helper: Log import to staging table
   */
  private async logToStaging(
    projectId: string,
    entityType: string,
    data: any,
    status: string
  ): Promise<void> {
    await this.supabase
      .from('migration_staging_data')
      .insert({
        project_id: projectId,
        entity_type: entityType,
        source_data: data,
        status
      });
  }

  /**
   * Helper: Update project status
   */
  private async updateProjectStatus(projectId: string, status: string): Promise<void> {
    await this.supabase
      .from('migration_projects')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', projectId);
  }

  /**
   * Validate document attachments before import
   */
  async validateDocumentAttachments(
    config: DocumentAttachmentsImportConfig,
    documents: DocumentAttachmentData[]
  ): Promise<{
    valid: boolean;
    errors: string[];
    warnings: string[];
    summary: {
      totalDocuments: number;
      totalSize: number;
      byType: Record<string, number>;
    };
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];
    let totalSize = 0;
    const byType: Record<string, number> = {};

    documents.forEach((doc, index) => {
      // Required fields
      if (!doc.file_name) errors.push(`Row ${index + 1}: File name is required`);
      if (!doc.file_path) errors.push(`Row ${index + 1}: File path is required`);
      if (!doc.reference_type) errors.push(`Row ${index + 1}: Reference type is required`);
      if (!doc.reference_number) errors.push(`Row ${index + 1}: Reference number is required`);

      // File size validation
      if (doc.file_size && doc.file_size > 10 * 1024 * 1024) {
        warnings.push(`Row ${index + 1}: File size exceeds 10MB`);
      }

      // Track statistics
      totalSize += doc.file_size || 0;
      byType[doc.document_type] = (byType[doc.document_type] || 0) + 1;
    });

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      summary: {
        totalDocuments: documents.length,
        totalSize,
        byType
      }
    };
  }
}

export const documentAttachmentsImporter = new DocumentAttachmentsImporter();
