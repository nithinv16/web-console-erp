// @ts-nocheck
/**
 * Document Tags Service
 * 
 * Handles document tag operations including:
 * - Tag creation and management
 * - Tag usage tracking
 * - Popular tags retrieval
 * 
 * Requirements: 12.4
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { BaseService } from './base';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { DocumentTag } from '@/types/erp';

export class DocumentTagService extends BaseService<DocumentTag> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'document_tags');
  }

  /**
   * Get all tags for a company
   */
  async getTagsByCompany(companyId: string): Promise<DocumentTag[]> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .order('name');

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get document tags',
          { originalError: error }
        );
      }

      return data as DocumentTag[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get document tags',
        { originalError: error }
      );
    }
  }

  /**
   * Get popular tags (most used)
   */
  async getPopularTags(companyId: string, limit: number = 20): Promise<DocumentTag[]> {
    try {
      const { data, error } = await this.supabase.rpc('get_popular_tags', {
        p_company_id: companyId,
        p_limit: limit,
      });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get popular tags',
          { originalError: error }
        );
      }

      return data as DocumentTag[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get popular tags',
        { originalError: error }
      );
    }
  }

  /**
   * Create a new tag
   */
  async createTag(
    companyId: string,
    name: string,
    color?: string,
    description?: string
  ): Promise<DocumentTag> {
    try {
      // Check if tag already exists
      const { data: existing } = await this.supabase
        .from(this.tableName)
        .select('id')
        .eq('company_id', companyId)
        .eq('name', name)
        .single();

      if (existing) {
        throw new ApiError(
          ErrorCode.CONFLICT,
          'Tag with this name already exists'
        );
      }

      return await this.create({
        company_id: companyId,
        name,
        color,
        description,
        usage_count: 0,
      } as Partial<DocumentTag>);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to create tag',
        { originalError: error }
      );
    }
  }

  /**
   * Update a tag
   */
  async updateTag(
    tagId: string,
    updates: {
      name?: string;
      color?: string;
      description?: string;
    }
  ): Promise<DocumentTag> {
    try {
      return await this.update(tagId, updates as Partial<DocumentTag>);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to update tag',
        { originalError: error }
      );
    }
  }

  /**
   * Delete a tag
   */
  async deleteTag(tagId: string): Promise<void> {
    try {
      await this.delete(tagId);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to delete tag',
        { originalError: error }
      );
    }
  }

  /**
   * Search tags by name
   */
  async searchTags(companyId: string, searchTerm: string): Promise<DocumentTag[]> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .ilike('name', `%${searchTerm}%`)
        .order('usage_count', { ascending: false })
        .limit(10);

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to search tags',
          { originalError: error }
        );
      }

      return data as DocumentTag[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to search tags',
        { originalError: error }
      );
    }
  }

  /**
   * Create default tags for a new company
   */
  async createDefaultTags(companyId: string): Promise<DocumentTag[]> {
    const defaultTags = [
      {
        company_id: companyId,
        name: 'Important',
        color: '#F44336',
        description: 'High priority documents',
      },
      {
        company_id: companyId,
        name: 'Urgent',
        color: '#FF9800',
        description: 'Time-sensitive documents',
      },
      {
        company_id: companyId,
        name: 'Confidential',
        color: '#9C27B0',
        description: 'Sensitive information',
      },
      {
        company_id: companyId,
        name: 'Legal',
        color: '#2196F3',
        description: 'Legal documents and contracts',
      },
      {
        company_id: companyId,
        name: 'Financial',
        color: '#4CAF50',
        description: 'Financial records and statements',
      },
      {
        company_id: companyId,
        name: 'HR',
        color: '#00BCD4',
        description: 'Human resources documents',
      },
    ];

    return await this.bulkCreate(defaultTags as Partial<DocumentTag>[]);
  }

  /**
   * Get tag usage statistics
   */
  async getTagStatistics(companyId: string): Promise<{
    total_tags: number;
    total_usage: number;
    average_usage: number;
    most_used_tag?: DocumentTag;
  }> {
    try {
      const tags = await this.getTagsByCompany(companyId);

      const totalTags = tags.length;
      const totalUsage = tags.reduce((sum, tag) => sum + tag.usage_count, 0);
      const averageUsage = totalTags > 0 ? totalUsage / totalTags : 0;
      const mostUsedTag = tags.reduce((max, tag) => 
        tag.usage_count > (max?.usage_count || 0) ? tag : max, 
        tags[0]
      );

      return {
        total_tags: totalTags,
        total_usage: totalUsage,
        average_usage: Math.round(averageUsage * 100) / 100,
        most_used_tag: mostUsedTag,
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get tag statistics',
        { originalError: error }
      );
    }
  }
}
