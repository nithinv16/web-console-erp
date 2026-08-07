// @ts-nocheck
/**
 * Exception Handler Service
 * 
 * Manages exception detection, categorization, and workflow for migration data.
 * Provides queue management, bulk operations, and manual review capabilities.
 * 
 * Requirements: 13.2, 13.5
 */

import { createClient } from '@/lib/supabase';

export interface ExceptionConfig {
  projectId: string;
  companyId: string;
  userId: string;
  autoResolve?: boolean;
}

export type ExceptionType =
  | 'MAPPING_MISMATCH'
  | 'DUPLICATE_RECORD'
  | 'MISSING_REFERENCE'
  | 'VALIDATION_FAILURE'
  | 'DATA_QUALITY'
  | 'TAX_CALCULATION'
  | 'BALANCE_MISMATCH';

export type ExceptionPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type ExceptionStatus = 
  | 'PENDING'
  | 'IN_REVIEW'
  | 'RESOLVED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'IGNORED';

export interface MigrationException {
  id: string;
  projectId: string;
  type: ExceptionType;
  priority: ExceptionPriority;
  status: ExceptionStatus;
  category: string;
  message: string;
  details: any;
  affectedRecords: string[];
  suggestedResolution?: string;
  assignedTo?: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionNotes?: string;
}

export interface ExceptionResolution {
  exceptionId: string;
  action: 'ACCEPT' | 'REJECT' | 'IGNORE' | 'FIX';
  notes?: string;
  fixData?: any;
}

export interface ExceptionQueueFilter {
  types?: ExceptionType[];
  priorities?: ExceptionPriority[];
  statuses?: ExceptionStatus[];
  assignedTo?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface ExceptionQueueResult {
  exceptions: MigrationException[];
  totalCount: number;
  pendingCount: number;
  resolvedCount: number;
  criticalCount: number;
}

export interface BulkOperationResult {
  success: boolean;
  totalProcessed: number;
  successCount: number;
  failureCount: number;
  errors: Array<{
    exceptionId: string;
    message: string;
  }>;
}

export class ExceptionHandler {
  private supabase = createClient();

  /**
   * Detect and create exceptions from validation results
   */
  async detectExceptions(
    config: ExceptionConfig,
    validationErrors: any[]
  ): Promise<MigrationException[]> {
    const exceptions: MigrationException[] = [];

    try {
      for (const error of validationErrors) {
        const exception = await this.createException({
          projectId: config.projectId,
          type: this.categorizeError(error.category),
          priority: this.determinePriority(error.severity),
          category: error.category,
          message: error.message,
          details: error.details,
          affectedRecords: error.affectedRecords || [],
          suggestedResolution: error.suggestedFix
        });

        exceptions.push(exception);
      }

      return exceptions;
    } catch (error: any) {
      throw new Error(`Exception detection failed: ${error.message}`);
    }
  }

  /**
   * Create a new exception
   */
  async createException(
    data: Omit<MigrationException, 'id' | 'status' | 'createdAt' | 'updatedAt'>
  ): Promise<MigrationException> {
    try {
      const { data: exception, error } = await this.supabase
        .from('migration_exceptions')
        .insert({
          project_id: data.projectId,
          type: data.type,
          priority: data.priority,
          status: 'PENDING',
          category: data.category,
          message: data.message,
          details: data.details,
          affected_records: data.affectedRecords,
          suggested_resolution: data.suggestedResolution,
          assigned_to: data.assignedTo
        })
        .select()
        .single();

      if (error) throw error;

      return this.mapToException(exception);
    } catch (error: any) {
      throw new Error(`Failed to create exception: ${error.message}`);
    }
  }

  /**
   * Get exception queue with filtering and sorting
   */
  async getExceptionQueue(
    projectId: string,
    filter?: ExceptionQueueFilter,
    sortBy: 'priority' | 'created_at' = 'priority',
    limit: number = 100,
    offset: number = 0
  ): Promise<ExceptionQueueResult> {
    try {
      let query = this.supabase
        .from('migration_exceptions')
        .select('*', { count: 'exact' })
        .eq('project_id', projectId);

      // Apply filters
      if (filter?.types && filter.types.length > 0) {
        query = query.in('type', filter.types);
      }

      if (filter?.priorities && filter.priorities.length > 0) {
        query = query.in('priority', filter.priorities);
      }

      if (filter?.statuses && filter.statuses.length > 0) {
        query = query.in('status', filter.statuses);
      }

      if (filter?.assignedTo) {
        query = query.eq('assigned_to', filter.assignedTo);
      }

      if (filter?.dateFrom) {
        query = query.gte('created_at', filter.dateFrom);
      }

      if (filter?.dateTo) {
        query = query.lte('created_at', filter.dateTo);
      }

      // Apply sorting
      if (sortBy === 'priority') {
        query = query.order('priority', { ascending: false });
      } else {
        query = query.order('created_at', { ascending: false });
      }

      // Apply pagination
      query = query.range(offset, offset + limit - 1);

      const { data: exceptions, error, count } = await query;

      if (error) throw error;

      // Get counts
      const { count: pendingCount } = await this.supabase
        .from('migration_exceptions')
        .select('*', { count: 'exact', head: true })
        .eq('project_id', projectId)
        .eq('status', 'PENDING');

      const { count: resolvedCount } = await this.supabase
        .from('migration_exceptions')
        .select('*', { count: 'exact', head: true })
        .eq('project_id', projectId)
        .in('status', ['RESOLVED', 'ACCEPTED']);

      const { count: criticalCount } = await this.supabase
        .from('migration_exceptions')
        .select('*', { count: 'exact', head: true })
        .eq('project_id', projectId)
        .eq('priority', 'CRITICAL')
        .eq('status', 'PENDING');

      return {
        exceptions: exceptions?.map(e => this.mapToException(e)) || [],
        totalCount: count || 0,
        pendingCount: pendingCount || 0,
        resolvedCount: resolvedCount || 0,
        criticalCount: criticalCount || 0
      };
    } catch (error: any) {
      throw new Error(`Failed to get exception queue: ${error.message}`);
    }
  }

  /**
   * Resolve a single exception
   */
  async resolveException(
    exceptionId: string,
    resolution: ExceptionResolution,
    userId: string
  ): Promise<MigrationException> {
    try {
      const updates: any = {
        status: resolution.action === 'FIX' ? 'RESOLVED' : resolution.action === 'ACCEPT' ? 'ACCEPTED' : resolution.action === 'REJECT' ? 'REJECTED' : 'IGNORED',
        resolved_at: new Date().toISOString(),
        resolved_by: userId,
        resolution_notes: resolution.notes,
        updated_at: new Date().toISOString()
      };

      // Apply fix if provided
      if (resolution.action === 'FIX' && resolution.fixData) {
        updates.fix_data = resolution.fixData;
      }

      const { data: exception, error } = await this.supabase
        .from('migration_exceptions')
        .update(updates)
        .eq('id', exceptionId)
        .select()
        .single();

      if (error) throw error;

      return this.mapToException(exception);
    } catch (error: any) {
      throw new Error(`Failed to resolve exception: ${error.message}`);
    }
  }

  /**
   * Bulk accept exceptions
   */
  async bulkAcceptExceptions(
    exceptionIds: string[],
    userId: string,
    notes?: string
  ): Promise<BulkOperationResult> {
    return this.bulkResolveExceptions(exceptionIds, 'ACCEPT', userId, notes);
  }

  /**
   * Bulk reject exceptions
   */
  async bulkRejectExceptions(
    exceptionIds: string[],
    userId: string,
    notes?: string
  ): Promise<BulkOperationResult> {
    return this.bulkResolveExceptions(exceptionIds, 'REJECT', userId, notes);
  }

  /**
   * Bulk ignore exceptions
   */
  async bulkIgnoreExceptions(
    exceptionIds: string[],
    userId: string,
    notes?: string
  ): Promise<BulkOperationResult> {
    return this.bulkResolveExceptions(exceptionIds, 'IGNORE', userId, notes);
  }

  /**
   * Bulk resolve exceptions
   */
  private async bulkResolveExceptions(
    exceptionIds: string[],
    action: 'ACCEPT' | 'REJECT' | 'IGNORE',
    userId: string,
    notes?: string
  ): Promise<BulkOperationResult> {
    const errors: Array<{ exceptionId: string; message: string }> = [];
    let successCount = 0;

    try {
      for (const exceptionId of exceptionIds) {
        try {
          await this.resolveException(
            exceptionId,
            { exceptionId, action, notes },
            userId
          );
          successCount++;
        } catch (error: any) {
          errors.push({
            exceptionId,
            message: error.message
          });
        }
      }

      return {
        success: errors.length === 0,
        totalProcessed: exceptionIds.length,
        successCount,
        failureCount: errors.length,
        errors
      };
    } catch (error: any) {
      throw new Error(`Bulk operation failed: ${error.message}`);
    }
  }

  /**
   * Assign exception to user for review
   */
  async assignException(
    exceptionId: string,
    userId: string
  ): Promise<MigrationException> {
    try {
      const { data: exception, error } = await this.supabase
        .from('migration_exceptions')
        .update({
          assigned_to: userId,
          status: 'IN_REVIEW',
          updated_at: new Date().toISOString()
        })
        .eq('id', exceptionId)
        .select()
        .single();

      if (error) throw error;

      return this.mapToException(exception);
    } catch (error: any) {
      throw new Error(`Failed to assign exception: ${error.message}`);
    }
  }

  /**
   * Get exceptions assigned to a user
   */
  async getAssignedExceptions(
    projectId: string,
    userId: string
  ): Promise<MigrationException[]> {
    try {
      const { data: exceptions, error } = await this.supabase
        .from('migration_exceptions')
        .select('*')
        .eq('project_id', projectId)
        .eq('assigned_to', userId)
        .eq('status', 'IN_REVIEW')
        .order('priority', { ascending: false });

      if (error) throw error;

      return exceptions?.map(e => this.mapToException(e)) || [];
    } catch (error: any) {
      throw new Error(`Failed to get assigned exceptions: ${error.message}`);
    }
  }

  /**
   * Get exception statistics
   */
  async getExceptionStats(projectId: string): Promise<{
    total: number;
    byType: Record<ExceptionType, number>;
    byPriority: Record<ExceptionPriority, number>;
    byStatus: Record<ExceptionStatus, number>;
  }> {
    try {
      const { data: exceptions, error } = await this.supabase
        .from('migration_exceptions')
        .select('type, priority, status')
        .eq('project_id', projectId);

      if (error) throw error;

      const stats = {
        total: exceptions?.length || 0,
        byType: {} as Record<ExceptionType, number>,
        byPriority: {} as Record<ExceptionPriority, number>,
        byStatus: {} as Record<ExceptionStatus, number>
      };

      exceptions?.forEach(e => {
        stats.byType[e.type as ExceptionType] = (stats.byType[e.type as ExceptionType] || 0) + 1;
        stats.byPriority[e.priority as ExceptionPriority] = (stats.byPriority[e.priority as ExceptionPriority] || 0) + 1;
        stats.byStatus[e.status as ExceptionStatus] = (stats.byStatus[e.status as ExceptionStatus] || 0) + 1;
      });

      return stats;
    } catch (error: any) {
      throw new Error(`Failed to get exception stats: ${error.message}`);
    }
  }

  /**
   * Helper: Categorize error type
   */
  private categorizeError(category: string): ExceptionType {
    const categoryMap: Record<string, ExceptionType> = {
      'TRIAL_BALANCE': 'BALANCE_MISMATCH',
      'STOCK_VALUATION': 'BALANCE_MISMATCH',
      'TRANSACTION_COUNT': 'DATA_QUALITY',
      'GST_VALIDATION': 'TAX_CALCULATION',
      'DATA_INTEGRITY': 'DATA_QUALITY'
    };

    return categoryMap[category] || 'VALIDATION_FAILURE';
  }

  /**
   * Helper: Determine priority from severity
   */
  private determinePriority(severity: string): ExceptionPriority {
    const priorityMap: Record<string, ExceptionPriority> = {
      'CRITICAL': 'CRITICAL',
      'HIGH': 'HIGH',
      'MEDIUM': 'MEDIUM',
      'LOW': 'LOW'
    };

    return priorityMap[severity] || 'MEDIUM';
  }

  /**
   * Helper: Map database record to exception
   */
  private mapToException(record: any): MigrationException {
    return {
      id: record.id,
      projectId: record.project_id,
      type: record.type,
      priority: record.priority,
      status: record.status,
      category: record.category,
      message: record.message,
      details: record.details,
      affectedRecords: record.affected_records || [],
      suggestedResolution: record.suggested_resolution,
      assignedTo: record.assigned_to,
      createdAt: record.created_at,
      updatedAt: record.updated_at,
      resolvedAt: record.resolved_at,
      resolvedBy: record.resolved_by,
      resolutionNotes: record.resolution_notes
    };
  }
}

export const exceptionHandler = new ExceptionHandler();
