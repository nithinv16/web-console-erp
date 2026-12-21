import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
/**
 * Document Templates Service
 * 
 * Handles document template operations including:
 * - Template creation and management
 * - Document creation from templates
 * - Template field configuration
 * 
 * Requirements: 12.4
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { BaseService } from './base';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { DocumentTemplate } from '@/types/erp';
import { randomUUID, safeFileExtension } from '@/lib/utils/secure-random';

export class DocumentTemplateService extends BaseService<DocumentTemplate> {
  private readonly STORAGE_BUCKET = 'documents';

  constructor(supabase: SupabaseClient) {
    super(supabase, 'document_templates');
  }

  /**
   * Get all templates for a company
   */
  async getTemplatesByCompany(companyId: string): Promise<DocumentTemplate[]> {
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
          'Failed to get document templates',
          { originalError: error }
        );
      }

      return data as DocumentTemplate[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get document templates',
        { originalError: error }
      );
    }
  }

  /**
   * Get templates by category
   */
  async getTemplatesByCategory(
    companyId: string,
    category: string
  ): Promise<DocumentTemplate[]> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .eq('category', category)
        .eq('is_active', true)
        .order('name');

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get templates by category',
          { originalError: error }
        );
      }

      return data as DocumentTemplate[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get templates by category',
        { originalError: error }
      );
    }
  }

  /**
   * Upload a new template
   */
  async uploadTemplate(
    companyId: string,
    userId: string,
    file: File,
    name: string,
    description?: string,
    category?: string,
    templateFields?: Record<string, any>
  ): Promise<DocumentTemplate> {
    try {
      // Generate unique file path
      const fileExtension = safeFileExtension(file.name);
      const timestamp = Date.now();
      const randomString = randomUUID();
      const storagePath = `${companyId}/templates/${timestamp}-${randomString}.${fileExtension}`;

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
          'Failed to upload template file',
          { originalError: uploadError }
        );
      }

      // Create template record
      const templateData: Partial<DocumentTemplate> = {
        company_id: companyId,
        name,
        description,
        category,
        file_name: file.name,
        file_size: file.size,
        file_type: file.type,
        storage_path: uploadData.path,
        storage_bucket: this.STORAGE_BUCKET,
        template_fields: templateFields,
        is_active: true,
        created_by: userId,
      };

      return await this.create(templateData);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to upload template',
        { originalError: error }
      );
    }
  }

  /**
   * Update template metadata
   */
  async updateTemplate(
    templateId: string,
    updates: {
      name?: string;
      description?: string;
      category?: string;
      template_fields?: Record<string, any>;
      is_active?: boolean;
    }
  ): Promise<DocumentTemplate> {
    try {
      return await this.update(templateId, updates as Partial<DocumentTemplate>);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to update template',
        { originalError: error }
      );
    }
  }

  /**
   * Delete a template
   */
  async deleteTemplate(templateId: string): Promise<void> {
    try {
      const template = await this.getById(templateId);
      if (!template) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Template not found');
      }

      // Delete file from storage
      const { error: storageError } = await this.supabase.storage
        .from(this.STORAGE_BUCKET)
        .remove([template.storage_path]);

      if (storageError) {
        console.error('Failed to delete template file from storage:', storageError);
      }

      // Delete database record
      await this.delete(templateId);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to delete template',
        { originalError: error }
      );
    }
  }

  /**
   * Get template download URL
   */
  async getTemplateUrl(
    templateId: string,
    expiresIn: number = 3600
  ): Promise<string> {
    try {
      const template = await this.getById(templateId);
      if (!template) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Template not found');
      }

      const { data, error } = await this.supabase.storage
        .from(this.STORAGE_BUCKET)
        .createSignedUrl(template.storage_path, expiresIn);

      if (error || !data) {
        throw new ApiError(
          ErrorCode.EXTERNAL_SERVICE_ERROR,
          'Failed to generate template URL',
          { originalError: error }
        );
      }

      return data.signedUrl;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get template URL',
        { originalError: error }
      );
    }
  }

  /**
   * Create document from template
   */
  async createDocumentFromTemplate(
    templateId: string,
    userId: string,
    title: string,
    referenceType?: string,
    referenceId?: string
  ): Promise<string> {
    try {
      const { data, error } = await this.supabase.rpc('create_document_from_template', {
        p_template_id: templateId,
        p_user_id: userId,
        p_title: title,
        p_reference_type: referenceType,
        p_reference_id: referenceId,
      });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create document from template',
          { originalError: error }
        );
      }

      return data as string;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to create document from template',
        { originalError: error }
      );
    }
  }

  /**
   * Deactivate a template (soft delete)
   */
  async deactivateTemplate(templateId: string): Promise<DocumentTemplate> {
    try {
      return await this.update(templateId, {
        is_active: false,
      } as Partial<DocumentTemplate>);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to deactivate template',
        { originalError: error }
      );
    }
  }

  /**
   * Activate a template
   */
  async activateTemplate(templateId: string): Promise<DocumentTemplate> {
    try {
      return await this.update(templateId, {
        is_active: true,
      } as Partial<DocumentTemplate>);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to activate template',
        { originalError: error }
      );
    }
  }

  /**
   * Search templates
   */
  async searchTemplates(
    companyId: string,
    searchTerm: string
  ): Promise<DocumentTemplate[]> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .or(`name.ilike.%${sanitizePostgRestFilterValue(searchTerm)}%,description.ilike.%${sanitizePostgRestFilterValue(searchTerm)}%`)
        .order('name');

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to search templates',
          { originalError: error }
        );
      }

      return data as DocumentTemplate[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to search templates',
        { originalError: error }
      );
    }
  }
}
