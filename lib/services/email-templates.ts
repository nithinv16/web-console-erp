// @ts-nocheck
/**
 * Email Template Service
 * 
 * Manages email templates with merge fields, versioning, and preview functionality
 * Requirements: 15.6
 */

import { createClient } from '@/lib/api/client';
import { BaseService } from './base';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient();

export interface EmailTemplate {
  id: string;
  company_id: string;
  template_code: string;
  template_name: string;
  category?: string;
  description?: string;
  subject: string;
  body_html: string;
  body_text?: string;
  variables: string[];
  merge_fields: MergeField[];
  version: number;
  is_active: boolean;
  is_default: boolean;
  created_by?: string;
  updated_by?: string;
  created_at: string;
  updated_at: string;
}

export interface EmailTemplateVersion {
  id: string;
  template_id: string;
  version: number;
  subject: string;
  body_html: string;
  body_text?: string;
  variables: string[];
  merge_fields: MergeField[];
  created_by?: string;
  created_at: string;
  change_notes?: string;
}

export interface EmailTemplateCategory {
  id: string;
  company_id: string;
  code: string;
  name: string;
  description?: string;
  icon?: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MergeField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'currency' | 'boolean';
  description?: string;
  default_value?: any;
  required?: boolean;
  format?: string;
}

export interface CreateEmailTemplateInput {
  company_id: string;
  template_code: string;
  template_name: string;
  category?: string;
  description?: string;
  subject: string;
  body_html: string;
  body_text?: string;
  variables?: string[];
  merge_fields?: MergeField[];
  is_active?: boolean;
  created_by?: string;
}

export interface UpdateEmailTemplateInput {
  template_name?: string;
  category?: string;
  description?: string;
  subject?: string;
  body_html?: string;
  body_text?: string;
  variables?: string[];
  merge_fields?: MergeField[];
  is_active?: boolean;
  updated_by?: string;
  change_notes?: string;
}

export interface RenderTemplateInput {
  template_id?: string;
  template_code?: string;
  company_id: string;
  variables: Record<string, any>;
}

export interface RenderedTemplate {
  subject: string;
  body_html: string;
  body_text?: string;
  variables_used: string[];
  missing_variables: string[];
}

export class EmailTemplateService extends BaseService<EmailTemplate> {
  constructor() {
    super(supabase, 'email_templates');
  }

  /**
   * Get all templates for a company
   */
  async getTemplates(
    companyId: string,
    options?: {
      category?: string;
      active_only?: boolean;
      include_default?: boolean;
    }
  ): Promise<EmailTemplate[]> {
    try {
      let query = supabase
        .from('email_templates')
        .select('*')
        .eq('company_id', companyId)
        .order('template_name', { ascending: true });

      if (options?.category) {
        query = query.eq('category', options.category);
      }

      if (options?.active_only) {
        query = query.eq('is_active', true);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as EmailTemplate[];
    } catch (error) {
      console.error('Error fetching templates:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch email templates',
        { error }
      );
    }
  }

  /**
   * Get template by code
   */
  async getTemplateByCode(
    companyId: string,
    templateCode: string
  ): Promise<EmailTemplate | null> {
    try {
      const { data, error } = await supabase
        .from('email_templates')
        .select('*')
        .eq('company_id', companyId)
        .eq('template_code', templateCode)
        .eq('is_active', true)
        .order('version', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      return data as EmailTemplate | null;
    } catch (error) {
      console.error('Error fetching template by code:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch email template',
        { error }
      );
    }
  }

  /**
   * Create a new template
   */
  async createTemplate(input: CreateEmailTemplateInput): Promise<EmailTemplate> {
    try {
      // Extract variables from template content
      const extractedVariables = this.extractVariables(input.body_html);
      const variables = input.variables || extractedVariables;

      // Validate template
      this.validateTemplate(input.subject, input.body_html, variables);

      const templateData = {
        ...input,
        variables,
        merge_fields: input.merge_fields || this.generateMergeFields(variables),
        version: 1,
        is_active: input.is_active !== false,
        is_default: false,
      };

      const { data, error } = await supabase
        .from('email_templates')
        .insert(templateData)
        .select()
        .single();

      if (error) throw error;

      // Create initial version
      await this.createVersion(data.id, {
        version: 1,
        subject: data.subject,
        body_html: data.body_html,
        body_text: data.body_text,
        variables: data.variables,
        merge_fields: data.merge_fields,
        created_by: input.created_by,
        change_notes: 'Initial version',
      });

      return data as EmailTemplate;
    } catch (error) {
      console.error('Error creating template:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create email template',
        { error }
      );
    }
  }

  /**
   * Update a template (creates new version)
   */
  async updateTemplate(
    templateId: string,
    input: UpdateEmailTemplateInput
  ): Promise<EmailTemplate> {
    try {
      // Get current template
      const current = await this.getById(templateId);
      if (!current) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Template not found');
      }

      // Extract variables if body changed
      let variables = input.variables;
      if (input.body_html && !variables) {
        variables = this.extractVariables(input.body_html);
      }

      // Validate if content changed
      if (input.subject || input.body_html) {
        this.validateTemplate(
          input.subject || current.subject,
          input.body_html || current.body_html,
          variables || current.variables
        );
      }

      // Increment version if content changed
      const contentChanged =
        input.subject !== undefined ||
        input.body_html !== undefined ||
        input.body_text !== undefined;

      const newVersion = contentChanged ? current.version + 1 : current.version;

      const updateData: any = {
        ...input,
        version: newVersion,
      };

      if (variables) {
        updateData.variables = variables;
        updateData.merge_fields =
          input.merge_fields || this.generateMergeFields(variables);
      }

      const { data, error } = await supabase
        .from('email_templates')
        .update(updateData)
        .eq('id', templateId)
        .select()
        .single();

      if (error) throw error;

      // Create version history if content changed
      if (contentChanged) {
        await this.createVersion(templateId, {
          version: newVersion,
          subject: data.subject,
          body_html: data.body_html,
          body_text: data.body_text,
          variables: data.variables,
          merge_fields: data.merge_fields,
          created_by: input.updated_by,
          change_notes: input.change_notes || 'Template updated',
        });
      }

      return data as EmailTemplate;
    } catch (error) {
      console.error('Error updating template:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update email template',
        { error }
      );
    }
  }

  /**
   * Delete a template
   */
  async deleteTemplate(templateId: string): Promise<void> {
    try {
      // Check if it's a default template
      const template = await this.getById(templateId);
      if (template?.is_default) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Cannot delete default template'
        );
      }

      await this.delete(templateId);
    } catch (error) {
      console.error('Error deleting template:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete email template',
        { error }
      );
    }
  }

  /**
   * Duplicate a template
   */
  async duplicateTemplate(
    templateId: string,
    newCode: string,
    newName: string,
    userId?: string
  ): Promise<EmailTemplate> {
    try {
      const original = await this.getById(templateId);
      if (!original) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Template not found');
      }

      return await this.createTemplate({
        company_id: original.company_id,
        template_code: newCode,
        template_name: newName,
        category: original.category,
        description: `Copy of ${original.template_name}`,
        subject: original.subject,
        body_html: original.body_html,
        body_text: original.body_text,
        variables: original.variables,
        merge_fields: original.merge_fields,
        is_active: true,
        created_by: userId,
      });
    } catch (error) {
      console.error('Error duplicating template:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to duplicate email template',
        { error }
      );
    }
  }

  /**
   * Get template versions
   */
  async getTemplateVersions(templateId: string): Promise<EmailTemplateVersion[]> {
    try {
      const { data, error } = await supabase
        .from('email_template_versions')
        .select('*')
        .eq('template_id', templateId)
        .order('version', { ascending: false });

      if (error) throw error;

      return data as EmailTemplateVersion[];
    } catch (error) {
      console.error('Error fetching template versions:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch template versions',
        { error }
      );
    }
  }

  /**
   * Restore a template version
   */
  async restoreVersion(
    templateId: string,
    versionNumber: number,
    userId?: string
  ): Promise<EmailTemplate> {
    try {
      // Get the version
      const { data: version, error: versionError } = await supabase
        .from('email_template_versions')
        .select('*')
        .eq('template_id', templateId)
        .eq('version', versionNumber)
        .single();

      if (versionError) throw versionError;

      // Update template with version content
      return await this.updateTemplate(templateId, {
        subject: version.subject,
        body_html: version.body_html,
        body_text: version.body_text,
        variables: version.variables,
        merge_fields: version.merge_fields,
        updated_by: userId,
        change_notes: `Restored from version ${versionNumber}`,
      });
    } catch (error) {
      console.error('Error restoring template version:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to restore template version',
        { error }
      );
    }
  }

  /**
   * Render template with variables
   */
  async renderTemplate(input: RenderTemplateInput): Promise<RenderedTemplate> {
    try {
      // Get template
      let template: EmailTemplate | null = null;

      if (input.template_id) {
        template = await this.getById(input.template_id);
      } else if (input.template_code) {
        template = await this.getTemplateByCode(input.company_id, input.template_code);
      }

      if (!template) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Template not found');
      }

      // Render subject and body
      const renderedSubject = this.replaceVariables(template.subject, input.variables);
      const renderedBodyHtml = this.replaceVariables(template.body_html, input.variables);
      const renderedBodyText = template.body_text
        ? this.replaceVariables(template.body_text, input.variables)
        : undefined;

      // Find missing variables
      const missingVariables = template.variables.filter(
        (v) => !(v in input.variables)
      );

      return {
        subject: renderedSubject,
        body_html: renderedBodyHtml,
        body_text: renderedBodyText,
        variables_used: template.variables,
        missing_variables: missingVariables,
      };
    } catch (error) {
      console.error('Error rendering template:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to render email template',
        { error }
      );
    }
  }

  /**
   * Preview template with sample data
   */
  async previewTemplate(
    templateId: string,
    sampleData?: Record<string, any>
  ): Promise<RenderedTemplate> {
    try {
      const template = await this.getById(templateId);
      if (!template) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Template not found');
      }

      // Generate sample data for missing variables
      const variables = { ...sampleData };
      template.variables.forEach((varName) => {
        if (!(varName in variables)) {
          variables[varName] = this.generateSampleValue(varName);
        }
      });

      return await this.renderTemplate({
        template_id: templateId,
        company_id: template.company_id,
        variables,
      });
    } catch (error) {
      console.error('Error previewing template:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to preview email template',
        { error }
      );
    }
  }

  /**
   * Get template categories
   */
  async getCategories(companyId: string): Promise<EmailTemplateCategory[]> {
    try {
      const { data, error } = await supabase
        .from('email_template_categories')
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (error) throw error;

      return data as EmailTemplateCategory[];
    } catch (error) {
      console.error('Error fetching categories:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch template categories',
        { error }
      );
    }
  }

  /**
   * Create version history entry
   */
  private async createVersion(
    templateId: string,
    versionData: Omit<EmailTemplateVersion, 'id' | 'template_id' | 'created_at'>
  ): Promise<void> {
    try {
      const { error } = await supabase
        .from('email_template_versions')
        .insert({
          template_id: templateId,
          ...versionData,
        });

      if (error) throw error;
    } catch (error) {
      console.error('Error creating template version:', error);
      // Don't throw - version history is not critical
    }
  }

  /**
   * Extract variables from template content
   */
  private extractVariables(content: string): string[] {
    const regex = /\{\{([^}]+)\}\}/g;
    const variables = new Set<string>();
    let match;

    while ((match = regex.exec(content)) !== null) {
      variables.add(match[1].trim());
    }

    return Array.from(variables);
  }

  /**
   * Replace variables in content
   */
  private replaceVariables(
    content: string,
    variables: Record<string, any>
  ): string {
    let result = content;

    Object.entries(variables).forEach(([key, value]) => {
      const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g');
      result = result.replace(regex, String(value ?? ''));
    });

    return result;
  }

  /**
   * Generate merge fields from variable names
   */
  private generateMergeFields(variables: string[]): MergeField[] {
    return variables.map((varName) => ({
      name: varName,
      label: this.formatLabel(varName),
      type: this.inferType(varName),
      description: `Value for ${this.formatLabel(varName)}`,
      required: true,
    }));
  }

  /**
   * Format variable name as label
   */
  private formatLabel(varName: string): string {
    return varName
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  /**
   * Infer type from variable name
   */
  private inferType(varName: string): MergeField['type'] {
    const lowerName = varName.toLowerCase();

    if (lowerName.includes('date')) return 'date';
    if (lowerName.includes('amount') || lowerName.includes('price') || lowerName.includes('total')) {
      return 'currency';
    }
    if (lowerName.includes('quantity') || lowerName.includes('count')) {
      return 'number';
    }
    if (lowerName.includes('is_') || lowerName.includes('has_')) {
      return 'boolean';
    }

    return 'text';
  }

  /**
   * Generate sample value for variable
   */
  private generateSampleValue(varName: string): any {
    const lowerName = varName.toLowerCase();

    if (lowerName.includes('name')) return 'John Doe';
    if (lowerName.includes('email')) return 'john.doe@example.com';
    if (lowerName.includes('phone')) return '+1 234 567 8900';
    if (lowerName.includes('date')) return new Date().toLocaleDateString();
    if (lowerName.includes('amount') || lowerName.includes('price') || lowerName.includes('total')) {
      return '₹1,234.56';
    }
    if (lowerName.includes('number') || lowerName.includes('id')) return '12345';
    if (lowerName.includes('company')) return 'Acme Corporation';
    if (lowerName.includes('address')) return '123 Main St, City, State 12345';

    return `[${this.formatLabel(varName)}]`;
  }

  /**
   * Validate template
   */
  private validateTemplate(
    subject: string,
    bodyHtml: string,
    variables: string[]
  ): void {
    const errors: string[] = [];

    // Check subject
    if (!subject || subject.trim().length === 0) {
      errors.push('Subject is required');
    }

    // Check body
    if (!bodyHtml || bodyHtml.trim().length === 0) {
      errors.push('Body is required');
    }

    // Check for unclosed variables
    const openBraces = (bodyHtml.match(/\{\{/g) || []).length;
    const closeBraces = (bodyHtml.match(/\}\}/g) || []).length;
    if (openBraces !== closeBraces) {
      errors.push('Unclosed variable brackets in body');
    }

    // Check for invalid HTML (basic check)
    const openTags = (bodyHtml.match(/<[^/][^>]*>/g) || []).length;
    const closeTags = (bodyHtml.match(/<\/[^>]+>/g) || []).length;
    if (openTags !== closeTags) {
      errors.push('Unclosed HTML tags in body');
    }

    if (errors.length > 0) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Template validation failed',
        { errors }
      );
    }
  }

  /**
   * Test template rendering
   */
  async testTemplate(
    templateId: string,
    testData: Record<string, any>
  ): Promise<{ success: boolean; rendered?: RenderedTemplate; error?: string }> {
    try {
      const rendered = await this.renderTemplate({
        template_id: templateId,
        company_id: testData.company_id,
        variables: testData,
      });

      return {
        success: true,
        rendered,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}

// Export singleton instance
export const emailTemplateService = new EmailTemplateService();
