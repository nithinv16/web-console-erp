/**
 * Document Service
 * 
 * Handles document attachment operations including:
 * - File upload to Supabase Storage
 * - Document metadata management
 * - Document versioning
 * - Document search and retrieval
 * - Access logging
 * - Soft delete with recycle bin
 * 
 * Requirements: 12.1, 12.2, 12.3, 12.6
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { BaseService } from './base';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { randomUUID, safeFileExtension } from '@/lib/utils/secure-random';
import {
  DocumentAttachment,
  DocumentAccessLog,
  DocumentCategory,
  DocumentUploadOptions,
  DocumentSearchOptions,
  DocumentStorageUsage,
  DocumentVersion,
  DocumentAccessType,
} from '@/types/erp';
import { escapeOrValue } from '@/lib/utils/postgrest';

export class DocumentService extends BaseService<DocumentAttachment> {
  private readonly STORAGE_BUCKET = 'documents';
  private readonly MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
  private readonly ALLOWED_FILE_TYPES = [
    // Documents
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'text/csv',
    // Images
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/svg+xml',
    // Archives
    'application/zip',
    'application/x-rar-compressed',
  ];

  constructor(supabase: SupabaseClient) {
    super(supabase, 'document_attachments');
  }

  /**
   * Upload a document file to Supabase Storage and create metadata record
   * Requirement: 12.1, 12.2
   */
  async uploadDocument(
    companyId: string,
    userId: string,
    options: DocumentUploadOptions
  ): Promise<DocumentAttachment> {
    try {
      const { file, ...metadata } = options;

      // Validate file
      this.validateFile(file);

      // Generate unique file path
      const fileExtension = safeFileExtension(file.name);
      const timestamp = Date.now();
      const randomString = randomUUID();
      const storagePath = `${companyId}/${timestamp}-${randomString}.${fileExtension}`;

      // Upload file to Supabase Storage
      const { data: uploadData, error: uploadError } = await this.supabase.storage
        .from(this.STORAGE_BUCKET)
        .upload(storagePath, file, {
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) {
        throw new ApiError(
          ErrorCode.EXTERNAL_SERVICE_ERROR,
          'Failed to upload file to storage',
          { originalError: uploadError }
        );
      }

      // Create document metadata record
      const documentData: Partial<DocumentAttachment> = {
        company_id: companyId,
        file_name: file.name,
        file_size: file.size,
        file_type: file.type,
        file_extension: fileExtension,
        storage_path: uploadData.path,
        storage_bucket: this.STORAGE_BUCKET,
        title: metadata.title || file.name,
        description: metadata.description,
        category: metadata.category,
        tags: metadata.tags,
        reference_type: metadata.reference_type,
        reference_id: metadata.reference_id,
        is_public: metadata.is_public || false,
        access_level: metadata.access_level || 'company',
        allowed_user_ids: metadata.allowed_user_ids,
        uploaded_by: userId,
        status: 'active',
        version: 1,
        is_latest_version: true,
      };

      const document = await this.create(documentData);

      // Log the upload
      await this.logAccess(document.id, userId, companyId, 'view');

      return document;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to upload document',
        { originalError: error }
      );
    }
  }

  /**
   * Upload a new version of an existing document
   * Requirement: 12.3
   */
  async uploadNewVersion(
    documentId: string,
    companyId: string,
    userId: string,
    file: File,
    description?: string
  ): Promise<DocumentAttachment> {
    try {
      // Get the original document
      const originalDoc = await this.getById(documentId);
      if (!originalDoc) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Original document not found');
      }

      // Validate file
      this.validateFile(file);

      // Generate unique file path
      const fileExtension = safeFileExtension(file.name);
      const timestamp = Date.now();
      const randomString = randomUUID();
      const storagePath = `${companyId}/${timestamp}-${randomString}.${fileExtension}`;

      // Upload new file
      const { data: uploadData, error: uploadError } = await this.supabase.storage
        .from(this.STORAGE_BUCKET)
        .upload(storagePath, file, {
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) {
        throw new ApiError(
          ErrorCode.EXTERNAL_SERVICE_ERROR,
          'Failed to upload new version to storage',
          { originalError: uploadError }
        );
      }

      // Create new version record
      const newVersionData: Partial<DocumentAttachment> = {
        company_id: companyId,
        file_name: file.name,
        file_size: file.size,
        file_type: file.type,
        file_extension: fileExtension,
        storage_path: uploadData.path,
        storage_bucket: this.STORAGE_BUCKET,
        title: originalDoc.title,
        description: description || originalDoc.description,
        category: originalDoc.category,
        tags: originalDoc.tags,
        reference_type: originalDoc.reference_type,
        reference_id: originalDoc.reference_id,
        is_public: originalDoc.is_public,
        access_level: originalDoc.access_level,
        allowed_user_ids: originalDoc.allowed_user_ids,
        uploaded_by: userId,
        status: 'active',
        parent_document_id: originalDoc.parent_document_id || documentId,
        is_latest_version: true,
      };

      const newVersion = await this.create(newVersionData);

      // Log the version creation
      await this.logAccess(newVersion.id, userId, companyId, 'update');

      return newVersion;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to upload new version',
        { originalError: error }
      );
    }
  }

  /**
   * Get document download URL
   * Requirement: 12.2
   */
  async getDownloadUrl(
    documentId: string,
    userId: string,
    companyId: string,
    expiresIn: number = 3600
  ): Promise<string> {
    try {
      const document = await this.getById(documentId);
      if (!document) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Document not found');
      }

      // Get signed URL for download
      const { data, error } = await this.supabase.storage
        .from(this.STORAGE_BUCKET)
        .createSignedUrl(document.storage_path, expiresIn);

      if (error || !data) {
        throw new ApiError(
          ErrorCode.EXTERNAL_SERVICE_ERROR,
          'Failed to generate download URL',
          { originalError: error }
        );
      }

      // Log the download
      await this.logAccess(documentId, userId, companyId, 'download');

      return data.signedUrl;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get download URL',
        { originalError: error }
      );
    }
  }

  /**
   * Get document preview URL (for images and PDFs)
   * Requirement: 12.3
   */
  async getPreviewUrl(
    documentId: string,
    userId: string,
    companyId: string,
    expiresIn: number = 3600
  ): Promise<string> {
    try {
      const document = await this.getById(documentId);
      if (!document) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Document not found');
      }

      // Check if file type supports preview
      const previewableTypes = [
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/gif',
        'image/webp',
      ];

      if (!previewableTypes.includes(document.file_type)) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'File type does not support preview'
        );
      }

      // Get signed URL for preview
      const { data, error } = await this.supabase.storage
        .from(this.STORAGE_BUCKET)
        .createSignedUrl(document.storage_path, expiresIn);

      if (error || !data) {
        throw new ApiError(
          ErrorCode.EXTERNAL_SERVICE_ERROR,
          'Failed to generate preview URL',
          { originalError: error }
        );
      }

      // Log the preview
      await this.logAccess(documentId, userId, companyId, 'preview');

      return data.signedUrl;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get preview URL',
        { originalError: error }
      );
    }
  }

  /**
   * Search documents with full-text search
   * Requirement: 12.6
   */
  async searchDocuments(
    companyId: string,
    options: DocumentSearchOptions
  ): Promise<DocumentAttachment[]> {
    try {
      let query = this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .eq('status', 'active');

      // Apply filters
      if (options.category) {
        query = query.eq('category', options.category);
      }

      if (options.reference_type) {
        query = query.eq('reference_type', options.reference_type);
      }

      if (options.reference_id) {
        query = query.eq('reference_id', options.reference_id);
      }

      if (options.uploaded_by) {
        query = query.eq('uploaded_by', options.uploaded_by);
      }

      if (options.tags && options.tags.length > 0) {
        query = query.contains('tags', options.tags);
      }

      if (options.date_from) {
        query = query.gte('created_at', options.date_from);
      }

      if (options.date_to) {
        query = query.lte('created_at', options.date_to);
      }

      // Full-text search
      if (options.search_term) {
        query = query.textSearch('title,description,file_name', options.search_term);
      }

      // Pagination
      if (options.limit) {
        query = query.limit(options.limit);
      }

      if (options.offset) {
        query = query.range(
          options.offset,
          options.offset + (options.limit || 50) - 1
        );
      }

      // Order by relevance and date
      query = query.order('created_at', { ascending: false });

      const { data, error } = await query;

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to search documents',
          { originalError: error }
        );
      }

      return data as DocumentAttachment[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to search documents',
        { originalError: error }
      );
    }
  }

  /**
   * Get documents by reference (e.g., all documents for a purchase order)
   * Requirement: 12.1
   */
  async getDocumentsByReference(
    companyId: string,
    referenceType: string,
    referenceId: string
  ): Promise<DocumentAttachment[]> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .eq('reference_type', referenceType)
        .eq('reference_id', referenceId)
        .eq('status', 'active')
        .eq('is_latest_version', true)
        .order('created_at', { ascending: false });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get documents by reference',
          { originalError: error }
        );
      }

      return data as DocumentAttachment[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get documents by reference',
        { originalError: error }
      );
    }
  }

  /**
   * Get all versions of a document
   * Requirement: 12.3
   */
  async getDocumentVersions(documentId: string): Promise<DocumentVersion[]> {
    try {
      // Get the document to find its parent
      const document = await this.getById(documentId);
      if (!document) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Document not found');
      }

      const parentId = document.parent_document_id || documentId;

      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('id, version, file_name, file_size, uploaded_by, created_at, is_latest_version')
        .or(`id.eq.${escapeOrValue(parentId)},parent_document_id.eq.${escapeOrValue(parentId)}`)
        .order('version', { ascending: false });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get document versions',
          { originalError: error }
        );
      }

      return data.map((v) => ({
        ...v,
        is_latest: v.is_latest_version,
      })) as DocumentVersion[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get document versions',
        { originalError: error }
      );
    }
  }

  /**
   * Soft delete a document (move to recycle bin)
   * Requirement: 12.7
   */
  async softDeleteDocument(
    documentId: string,
    userId: string,
    companyId: string
  ): Promise<void> {
    try {
      await this.update(documentId, {
        status: 'deleted',
      } as Partial<DocumentAttachment>);

      // Log the deletion
      await this.logAccess(documentId, userId, companyId, 'delete');
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to delete document',
        { originalError: error }
      );
    }
  }

  /**
   * Restore a document from recycle bin
   */
  async restoreDocument(documentId: string): Promise<DocumentAttachment> {
    try {
      return await this.update(documentId, {
        status: 'active',
        deleted_at: undefined,
        permanent_delete_at: undefined,
      } as Partial<DocumentAttachment>);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to restore document',
        { originalError: error }
      );
    }
  }

  /**
   * Permanently delete a document and its file from storage
   */
  async permanentlyDeleteDocument(documentId: string): Promise<void> {
    try {
      const document = await this.getById(documentId);
      if (!document) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Document not found');
      }

      // Delete file from storage
      const { error: storageError } = await this.supabase.storage
        .from(this.STORAGE_BUCKET)
        .remove([document.storage_path]);

      if (storageError) {
        console.error('Failed to delete file from storage:', storageError);
        // Continue with database deletion even if storage deletion fails
      }

      // Delete database record
      await this.delete(documentId);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to permanently delete document',
        { originalError: error }
      );
    }
  }

  /**
   * Get documents in recycle bin
   */
  async getDeletedDocuments(companyId: string): Promise<DocumentAttachment[]> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .eq('status', 'deleted')
        .order('deleted_at', { ascending: false });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get deleted documents',
          { originalError: error }
        );
      }

      return data as DocumentAttachment[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get deleted documents',
        { originalError: error }
      );
    }
  }

  /**
   * Get storage usage statistics for a company
   * Requirement: 12.5
   */
  async getStorageUsage(companyId: string): Promise<DocumentStorageUsage> {
    try {
      const { data, error } = await this.supabase.rpc('get_company_storage_usage', {
        p_company_id: companyId,
      });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get storage usage',
          { originalError: error }
        );
      }

      return data[0] as DocumentStorageUsage;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get storage usage',
        { originalError: error }
      );
    }
  }

  /**
   * Log document access for audit trail
   * Requirement: 12.6
   */
  async logAccess(
    documentId: string,
    userId: string,
    companyId: string,
    accessType: DocumentAccessType,
    ipAddress?: string,
    userAgent?: string
  ): Promise<void> {
    try {
      await this.supabase.from('document_access_logs').insert({
        document_id: documentId,
        user_id: userId,
        company_id: companyId,
        access_type: accessType,
        ip_address: ipAddress,
        user_agent: userAgent,
      });
    } catch (error) {
      // Don't throw error for logging failures
      console.error('Failed to log document access:', error);
    }
  }

  /**
   * Get access logs for a document
   */
  async getAccessLogs(
    documentId: string,
    limit: number = 50
  ): Promise<DocumentAccessLog[]> {
    try {
      const { data, error } = await this.supabase
        .from('document_access_logs')
        .select('*')
        .eq('document_id', documentId)
        .order('accessed_at', { ascending: false })
        .limit(limit);

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get access logs',
          { originalError: error }
        );
      }

      return data as DocumentAccessLog[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get access logs',
        { originalError: error }
      );
    }
  }

  /**
   * Update document metadata
   */
  async updateMetadata(
    documentId: string,
    metadata: {
      title?: string;
      description?: string;
      category?: string;
      tags?: string[];
    }
  ): Promise<DocumentAttachment> {
    try {
      return await this.update(documentId, metadata as Partial<DocumentAttachment>);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to update document metadata',
        { originalError: error }
      );
    }
  }

  /**
   * Validate file before upload
   */
  private validateFile(file: File): void {
    // Check file size
    if (file.size > this.MAX_FILE_SIZE) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        `File size exceeds maximum allowed size of ${this.MAX_FILE_SIZE / 1024 / 1024}MB`
      );
    }

    // Check file type
    if (!this.ALLOWED_FILE_TYPES.includes(file.type)) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        `File type ${file.type} is not allowed`
      );
    }

    // Check file name
    if (!file.name || file.name.length > 255) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Invalid file name'
      );
    }
  }

  /**
   * Get file size in human-readable format
   */
  static formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  }

  /**
   * Get file icon based on file type
   */
  static getFileIcon(fileType: string): string {
    if (fileType.startsWith('image/')) return 'Image';
    if (fileType === 'application/pdf') return 'PictureAsPdf';
    if (fileType.includes('word')) return 'Description';
    if (fileType.includes('excel') || fileType.includes('spreadsheet')) return 'TableChart';
    if (fileType.includes('powerpoint') || fileType.includes('presentation')) return 'Slideshow';
    if (fileType.includes('zip') || fileType.includes('rar')) return 'FolderZip';
    return 'InsertDriveFile';
  }
}

// ============================================================================
// Document Category Service
// ============================================================================

export class DocumentCategoryService extends BaseService<DocumentCategory> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'document_categories');
  }

  /**
   * Get all categories for a company
   */
  async getCategoriesByCompany(companyId: string): Promise<DocumentCategory[]> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('name');

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get document categories',
          { originalError: error }
        );
      }

      return data as DocumentCategory[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get document categories',
        { originalError: error }
      );
    }
  }

  /**
   * Create default categories for a new company
   */
  async createDefaultCategories(companyId: string): Promise<DocumentCategory[]> {
    const defaultCategories = [
      {
        company_id: companyId,
        code: 'invoice',
        name: 'Invoices',
        description: 'Sales and purchase invoices',
        icon: 'Receipt',
        color: '#4CAF50',
        is_system_category: true,
      },
      {
        company_id: companyId,
        code: 'contract',
        name: 'Contracts',
        description: 'Legal contracts and agreements',
        icon: 'Description',
        color: '#2196F3',
        is_system_category: true,
      },
      {
        company_id: companyId,
        code: 'receipt',
        name: 'Receipts',
        description: 'Payment receipts and acknowledgments',
        icon: 'ReceiptLong',
        color: '#FF9800',
        is_system_category: true,
      },
      {
        company_id: companyId,
        code: 'report',
        name: 'Reports',
        description: 'Business reports and analytics',
        icon: 'Assessment',
        color: '#9C27B0',
        is_system_category: true,
      },
      {
        company_id: companyId,
        code: 'certificate',
        name: 'Certificates',
        description: 'Certificates and licenses',
        icon: 'CardMembership',
        color: '#F44336',
        is_system_category: true,
      },
      {
        company_id: companyId,
        code: 'other',
        name: 'Other',
        description: 'Miscellaneous documents',
        icon: 'InsertDriveFile',
        color: '#607D8B',
        is_system_category: true,
      },
    ];

    return await this.bulkCreate(defaultCategories as Partial<DocumentCategory>[]);
  }
}
