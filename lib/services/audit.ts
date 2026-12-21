import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
/**
 * Audit Service
 * 
 * Provides audit logging functionality for tracking user actions across the system.
 * Implements requirements 1.5, 1.6, 17.2, 17.3 for audit trails and security logging.
 */

import { createClient } from '@/lib/supabase';
import { AuditLog, ModuleName } from '@/types/rbac';

export interface CreateAuditLogParams {
  userId: string;
  companyId: string;
  action: string;
  module: ModuleName;
  recordId?: string;
  oldValues?: Record<string, any>;
  newValues?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

export interface AuditLogFilter {
  companyId?: string;
  userId?: string;
  module?: ModuleName;
  action?: string;
  startDate?: string;
  endDate?: string;
  recordId?: string;
  ipAddress?: string;
  searchTerm?: string;
  limit?: number;
  offset?: number;
}

export interface AuditReportParams {
  companyId: string;
  reportType: 'user_activity' | 'data_changes' | 'security_events' | 'compliance';
  startDate: string;
  endDate: string;
  userId?: string;
  module?: ModuleName;
}

export interface AuditRetentionPolicy {
  id?: string;
  company_id: string;
  retention_days: number;
  archive_enabled: boolean;
  archive_location?: string;
  auto_cleanup_enabled: boolean;
  created_at?: string;
  updated_at?: string;
}

export class AuditService {
  private supabase = createClient();
  private static auditDisabled = false; // Track if audit logging is disabled
  private static warningShown = false;  // Only show warning once

  /**
   * Check if audit logging is enabled
   * Can be disabled via environment variable for seller apps without audit tables
   */
  private static isAuditEnabled(): boolean {
    // Allow disabling audit via environment variable
    if (process.env.NEXT_PUBLIC_DISABLE_AUDIT_LOGGING === 'true') {
      return false;
    }
    // If already detected as disabled, don't try again
    if (AuditService.auditDisabled) {
      return false;
    }
    return true;
  }

  /**
   * Create an audit log entry
   */
  async createAuditLog(params: CreateAuditLogParams): Promise<{ success: boolean; error?: string }> {
    // Skip silently if audit logging is disabled
    if (!AuditService.isAuditEnabled()) {
      return { success: false, error: 'Audit logging disabled' };
    }

    try {
      const { error } = await this.supabase
        .from('erp_audit_logs')
        .insert({
          user_id: params.userId,
          company_id: params.companyId,
          action: params.action,
          module: params.module,
          record_id: params.recordId,
          old_values: params.oldValues,
          new_values: params.newValues,
          ip_address: params.ipAddress,
          user_agent: params.userAgent,
        });

      if (error) {
        // Mark audit as disabled to avoid future attempts
        AuditService.auditDisabled = true;
        
        // Only show warning once in development (for debugging)
        if (!AuditService.warningShown && process.env.NODE_ENV === 'development') {
          AuditService.warningShown = true;
          console.warn('⚠️ Audit logging disabled (optional feature)');
          console.warn('💡 To enable: Run supabase/migrations/20261031000000_security_hardening.sql');
        }
        
        // Always fail silently - audit logging is optional and shouldn't break the app
        return { success: false, error: 'Audit logging unavailable' };
      }

      return { success: true };
    } catch (error) {
      // Mark audit as disabled on any error
      AuditService.auditDisabled = true;
      
      // Fail silently - audit logging is optional
      return { success: false, error: 'Audit logging unavailable' };
    }
  }

  /**
   * Log authentication events
   */
  async logAuthEvent(
    userId: string,
    action: 'login' | 'logout' | 'login_failed' | 'session_timeout',
    metadata?: Record<string, any>
  ): Promise<void> {
    // For seller app, we don't need company_id - just use 'default'
    // company_id is only needed for multi-company ERP features
    // This fails silently if audit logging is unavailable
    await this.createAuditLog({
      userId,
      companyId: 'default', // Single company/seller mode
      action,
      module: 'users',
      newValues: metadata,
    });
  }

  /**
   * Log data access events
   */
  async logDataAccess(
    userId: string,
    companyId: string,
    module: ModuleName,
    recordId: string,
    action: 'view' | 'export' | 'print'
  ): Promise<void> {
    try {
      await this.createAuditLog({
        userId,
        companyId,
        action,
        module,
        recordId,
      });
    } catch (error) {
      console.error('Error logging data access:', error);
    }
  }

  /**
   * Log data modification events
   */
  async logDataModification(
    userId: string,
    companyId: string,
    module: ModuleName,
    recordId: string,
    action: 'create' | 'update' | 'delete',
    oldValues?: Record<string, any>,
    newValues?: Record<string, any>
  ): Promise<void> {
    try {
      await this.createAuditLog({
        userId,
        companyId,
        action,
        module,
        recordId,
        oldValues,
        newValues,
      });
    } catch (error) {
      console.error('Error logging data modification:', error);
    }
  }

  /**
   * Get audit logs with enhanced filtering and search
   */
  async getAuditLogs(filter: AuditLogFilter): Promise<{ data: AuditLog[] | null; count?: number; error?: string }> {
    try {
      let query = this.supabase
        .from('erp_audit_logs')
        .select('*, profiles!erp_audit_logs_user_id_fkey(phone_number, business_details)', { count: 'exact' })
        .order('created_at', { ascending: false });

      if (filter.companyId) {
        query = query.eq('company_id', filter.companyId);
      }

      if (filter.userId) {
        query = query.eq('user_id', filter.userId);
      }

      if (filter.module) {
        query = query.eq('module', filter.module);
      }

      if (filter.action) {
        query = query.eq('action', filter.action);
      }

      if (filter.recordId) {
        query = query.eq('record_id', filter.recordId);
      }

      if (filter.ipAddress) {
        query = query.eq('ip_address', filter.ipAddress);
      }

      if (filter.startDate) {
        query = query.gte('created_at', filter.startDate);
      }

      if (filter.endDate) {
        query = query.lte('created_at', filter.endDate);
      }

      // Search across multiple fields
      if (filter.searchTerm) {
        query = query.or(`action.ilike.%${sanitizePostgRestFilterValue(filter.searchTerm)}%,record_id.ilike.%${sanitizePostgRestFilterValue(filter.searchTerm)}%,ip_address.ilike.%${sanitizePostgRestFilterValue(filter.searchTerm)}%`);
      }

      if (filter.limit) {
        query = query.limit(filter.limit);
      }

      if (filter.offset) {
        query = query.range(filter.offset, filter.offset + (filter.limit || 50) - 1);
      }

      const { data, error, count } = await query;

      if (error) {
        console.error('Error fetching audit logs:', error);
        return { data: null, error: error.message };
      }

      return { data: data as AuditLog[], count: count || 0 };
    } catch (error) {
      console.error('Unexpected error in getAuditLogs:', error);
      return { data: null, error: 'Failed to fetch audit logs' };
    }
  }

  /**
   * Get audit logs for a specific record
   */
  async getRecordAuditTrail(
    companyId: string,
    module: ModuleName,
    recordId: string
  ): Promise<{ data: AuditLog[] | null; error?: string }> {
    try {
      const { data, error } = await this.supabase
        .from('erp_audit_logs')
        .select('*')
        .eq('company_id', companyId)
        .eq('module', module)
        .eq('record_id', recordId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching record audit trail:', error);
        return { data: null, error: error.message };
      }

      return { data: data as AuditLog[] };
    } catch (error) {
      console.error('Unexpected error in getRecordAuditTrail:', error);
      return { data: null, error: 'Failed to fetch record audit trail' };
    }
  }

  /**
   * Get user activity summary
   */
  async getUserActivitySummary(
    userId: string,
    startDate: string,
    endDate: string
  ): Promise<{ data: any | null; error?: string }> {
    try {
      const { data, error } = await this.supabase
        .rpc('get_user_activity_summary', {
          p_user_id: userId,
          p_start_date: startDate,
          p_end_date: endDate,
        });

      if (error) {
        console.error('Error fetching user activity summary:', error);
        return { data: null, error: error.message };
      }

      return { data };
    } catch (error) {
      console.error('Unexpected error in getUserActivitySummary:', error);
      return { data: null, error: 'Failed to fetch user activity summary' };
    }
  }

  /**
   * Generate audit report
   */
  async generateAuditReport(params: AuditReportParams): Promise<{ data: any | null; error?: string }> {
    try {
      const { data, error } = await this.supabase
        .rpc('generate_audit_report', {
          p_company_id: params.companyId,
          p_report_type: params.reportType,
          p_start_date: params.startDate,
          p_end_date: params.endDate,
          p_user_id: params.userId,
          p_module: params.module,
        });

      if (error) {
        console.error('Error generating audit report:', error);
        return { data: null, error: error.message };
      }

      return { data };
    } catch (error) {
      console.error('Unexpected error in generateAuditReport:', error);
      return { data: null, error: 'Failed to generate audit report' };
    }
  }

  /**
   * Export audit logs to CSV
   */
  async exportAuditLogs(filter: AuditLogFilter): Promise<{ data: string | null; error?: string }> {
    try {
      // Fetch all matching logs without pagination
      const { data: logs, error } = await this.getAuditLogs({
        ...filter,
        limit: 10000, // Max export limit
        offset: 0,
      });

      if (error || !logs) {
        return { data: null, error: error || 'No data to export' };
      }

      // Convert to CSV
      const headers = ['Timestamp', 'User ID', 'Company ID', 'Module', 'Action', 'Record ID', 'IP Address', 'User Agent'];
      const csvRows = [headers.join(',')];

      logs.forEach((log) => {
        const row = [
          log.created_at,
          log.user_id,
          log.company_id,
          log.module,
          log.action,
          log.record_id || '',
          log.ip_address || '',
          log.user_agent ? `"${log.user_agent.replace(/"/g, '""')}"` : '',
        ];
        csvRows.push(row.join(','));
      });

      return { data: csvRows.join('\n') };
    } catch (error) {
      console.error('Unexpected error in exportAuditLogs:', error);
      return { data: null, error: 'Failed to export audit logs' };
    }
  }

  /**
   * Get audit retention policy
   */
  async getRetentionPolicy(companyId: string): Promise<{ data: AuditRetentionPolicy | null; error?: string }> {
    try {
      const { data, error } = await this.supabase
        .from('audit_retention_policies')
        .select('*')
        .eq('company_id', companyId)
        .single();

      if (error && error.code !== 'PGRST116') { // PGRST116 is "not found"
        console.error('Error fetching retention policy:', error);
        return { data: null, error: error.message };
      }

      return { data: data as AuditRetentionPolicy | null };
    } catch (error) {
      console.error('Unexpected error in getRetentionPolicy:', error);
      return { data: null, error: 'Failed to fetch retention policy' };
    }
  }

  /**
   * Set audit retention policy
   */
  async setRetentionPolicy(policy: AuditRetentionPolicy): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabase
        .from('audit_retention_policies')
        .upsert({
          company_id: policy.company_id,
          retention_days: policy.retention_days,
          archive_enabled: policy.archive_enabled,
          archive_location: policy.archive_location,
          auto_cleanup_enabled: policy.auto_cleanup_enabled,
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'company_id',
        });

      if (error) {
        console.error('Error setting retention policy:', error);
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      console.error('Unexpected error in setRetentionPolicy:', error);
      return { success: false, error: 'Failed to set retention policy' };
    }
  }

  /**
   * Clean up old audit logs based on retention policy
   */
  async cleanupOldLogs(companyId?: string, daysToKeep?: number): Promise<{ success: boolean; deletedCount?: number; error?: string }> {
    try {
      let retentionDays = daysToKeep;

      // If company ID provided, get their retention policy
      if (companyId && !daysToKeep) {
        const { data: policy } = await this.getRetentionPolicy(companyId);
        retentionDays = policy?.retention_days || 365;
      }

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - (retentionDays || 365));

      let query = this.supabase
        .from('erp_audit_logs')
        .delete()
        .lt('created_at', cutoffDate.toISOString());

      if (companyId) {
        query = query.eq('company_id', companyId);
      }

      const { error, count } = await query;

      if (error) {
        console.error('Error cleaning up old logs:', error);
        return { success: false, error: error.message };
      }

      return { success: true, deletedCount: count || 0 };
    } catch (error) {
      console.error('Unexpected error in cleanupOldLogs:', error);
      return { success: false, error: 'Failed to cleanup old logs' };
    }
  }

  /**
   * Archive old audit logs
   */
  async archiveOldLogs(companyId: string): Promise<{ success: boolean; archivedCount?: number; error?: string }> {
    try {
      const { data: policy } = await this.getRetentionPolicy(companyId);
      
      if (!policy || !policy.archive_enabled) {
        return { success: false, error: 'Archiving not enabled for this company' };
      }

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - policy.retention_days);

      // Fetch logs to archive
      const { data: logsToArchive, error: fetchError } = await this.supabase
        .from('erp_audit_logs')
        .select('*')
        .eq('company_id', companyId)
        .lt('created_at', cutoffDate.toISOString());

      if (fetchError) {
        return { success: false, error: fetchError.message };
      }

      if (!logsToArchive || logsToArchive.length === 0) {
        return { success: true, archivedCount: 0 };
      }

      // Insert into archive table
      const { error: archiveError } = await this.supabase
        .from('erp_audit_logs_archive')
        .insert(logsToArchive);

      if (archiveError) {
        return { success: false, error: archiveError.message };
      }

      // Delete from main table
      const { error: deleteError } = await this.supabase
        .from('erp_audit_logs')
        .delete()
        .eq('company_id', companyId)
        .lt('created_at', cutoffDate.toISOString());

      if (deleteError) {
        return { success: false, error: deleteError.message };
      }

      return { success: true, archivedCount: logsToArchive.length };
    } catch (error) {
      console.error('Unexpected error in archiveOldLogs:', error);
      return { success: false, error: 'Failed to archive old logs' };
    }
  }

  /**
   * Get audit statistics
   */
  async getAuditStatistics(companyId: string, startDate: string, endDate: string): Promise<{ data: any | null; error?: string }> {
    try {
      const { data, error } = await this.supabase
        .rpc('get_audit_statistics', {
          p_company_id: companyId,
          p_start_date: startDate,
          p_end_date: endDate,
        });

      if (error) {
        console.error('Error fetching audit statistics:', error);
        return { data: null, error: error.message };
      }

      return { data };
    } catch (error) {
      console.error('Unexpected error in getAuditStatistics:', error);
      return { data: null, error: 'Failed to fetch audit statistics' };
    }
  }
}

// Export singleton instance
export const auditService = new AuditService();
