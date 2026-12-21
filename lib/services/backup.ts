/**
 * Backup Service
 * 
 * Handles database backup and restore operations for the ERP system.
 * Provides automated scheduling, manual triggers, and restore functionality.
 */

import { createClient } from '@/lib/supabase'
import { ApiError, ErrorCode, NotConfiguredError, NotImplementedError } from '@/lib/utils/errors'

export interface BackupConfig {
  id: string
  company_id: string
  schedule_type: 'daily' | 'weekly' | 'monthly' | 'manual'
  schedule_time?: string // HH:MM format
  schedule_day?: number // 0-6 for weekly, 1-31 for monthly
  is_active: boolean
  retention_days: number
  include_files: boolean
  notification_emails: string[]
  created_at: string
  updated_at: string
}

export interface BackupRecord {
  id: string
  company_id: string
  backup_type: 'full' | 'incremental' | 'manual'
  status: 'pending' | 'in_progress' | 'completed' | 'failed'
  file_path?: string
  file_size?: number
  started_at: string
  completed_at?: string
  error_message?: string
  created_by?: string
  metadata?: Record<string, any>
}

export interface RestoreRequest {
  backup_id: string
  restore_type: 'full' | 'selective'
  tables?: string[]
  verify_before_restore: boolean
}

export class BackupService {
  /**
   * Handle Supabase errors and convert to ApiError
   */
  private handleError(error: any, context?: string): never {
    if (error instanceof ApiError) throw error
    
    throw new ApiError(
      ErrorCode.DATABASE_ERROR,
      context || 'Backup operation failed',
      { originalError: error }
    )
  }

  /**
   * Get backup configuration for a company
   */
  async getBackupConfig(companyId: string): Promise<BackupConfig | null> {
    const supabase = createClient()
    
    const { data, error } = await supabase
      .from('backup_configs')
      .select('*')
      .eq('company_id', companyId)
      .single()
    
    if (error) {
      if (error.code === 'PGRST116') return null // No config found
      this.handleError(error, 'Failed to get backup configuration')
    }
    
    return data
  }

  /**
   * Create or update backup configuration
   */
  async saveBackupConfig(config: Partial<BackupConfig>): Promise<BackupConfig> {
    const supabase = createClient()
    
    const { data, error } = await supabase
      .from('backup_configs')
      .upsert({
        ...config,
        updated_at: new Date().toISOString()
      })
      .select()
      .single()
    
    if (error) this.handleError(error, 'Failed to save backup configuration')
    
    return data
  }

  /**
   * Trigger a manual backup
   */
  async createManualBackup(companyId: string, userId: string): Promise<BackupRecord> {
    const supabase = createClient()
    
    // Create backup record
    const { data: backup, error: backupError } = await supabase
      .from('backup_records')
      .insert({
        company_id: companyId,
        backup_type: 'manual',
        status: 'pending',
        started_at: new Date().toISOString(),
        created_by: userId
      })
      .select()
      .single()
    
    if (backupError) this.handleError(backupError, 'Failed to create backup record')
    
    // Trigger backup process (this would typically call a backend function)
    try {
      await this.executeBackup(backup.id)
    } catch (error) {
      // Update backup record with error
      await supabase
        .from('backup_records')
        .update({
          status: 'failed',
          error_message: error instanceof Error ? error.message : 'Unknown error',
          completed_at: new Date().toISOString()
        })
        .eq('id', backup.id)
      
      throw error
    }
    
    return backup
  }

  /**
   * Execute backup process
   * Note: In production, this should be handled by a backend service/function
   */
  private async executeBackup(backupId: string): Promise<void> {
    const supabase = createClient()
    
    // Update status to in_progress
    await supabase
      .from('backup_records')
      .update({ status: 'in_progress' })
      .eq('id', backupId)
    
    // There is no backup worker (pg_dump/export + upload). The SQL helper
    // create_database_backup only marks the record 'completed' with a file
    // path that is never written, so it is not called. Fail so the record
    // ends up 'failed' (see createBackup) instead of a fake completed backup.
    throw new NotConfiguredError(
      'Database backups are not configured: no backup worker is deployed. Use Supabase point-in-time recovery / scheduled backups from the Supabase dashboard.',
      { integration: 'backup_worker', backupId }
    )
  }
  /**
   * Get backup history
   */
  async getBackupHistory(
    companyId: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<{ data: BackupRecord[]; count: number }> {
    const supabase = createClient()
    
    const { data, error, count } = await supabase
      .from('backup_records')
      .select('*', { count: 'exact' })
      .eq('company_id', companyId)
      .order('started_at', { ascending: false })
      .range(offset, offset + limit - 1)
    
    if (error) this.handleError(error, 'Failed to get backup history')
    
    return { data: data || [], count: count || 0 }
  }

  /**
   * Download backup file
   */
  async downloadBackup(backupId: string): Promise<{ url: string; filename: string }> {
    const supabase = createClient()
    
    // Get backup record
    const { data: backup, error: backupError } = await supabase
      .from('backup_records')
      .select('*')
      .eq('id', backupId)
      .single()
    
    if (backupError) this.handleError(backupError, 'Failed to get backup record')
    
    if (!backup.file_path) {
      throw new Error('Backup file not found')
    }
    
    // Generate signed URL for download
    const { data: urlData, error: urlError } = await supabase
      .storage
      .from('backups')
      .createSignedUrl(backup.file_path, 3600) // 1 hour expiry
    
    if (urlError) this.handleError(urlError, 'Failed to generate download URL')
    
    return {
      url: urlData.signedUrl,
      filename: backup.file_path.split('/').pop() || 'backup.sql'
    }
  }

  /**
   * Verify backup integrity
   */
  async verifyBackup(backupId: string): Promise<{ valid: boolean; message: string }> {
    const supabase = createClient()
    
    const { data, error } = await supabase.rpc('verify_backup', {
      backup_id: backupId
    })
    
    if (error) this.handleError(error, 'Failed to verify backup')
    
    return data
  }

  /**
   * Restore from backup
   */
  async restoreBackup(request: RestoreRequest): Promise<{ success: boolean; message: string }> {
    const supabase = createClient()
    
    // Verify backup before restore if requested
    if (request.verify_before_restore) {
      const verification = await this.verifyBackup(request.backup_id)
      if (!verification.valid) {
        throw new Error(`Backup verification failed: ${verification.message}`)
      }
    }
    
    // restore_from_backup does not restore anything (no backup files are
    // produced); never report a successful restore.
    throw new NotImplementedError(
      'Restore from backup is not implemented; restore via the Supabase dashboard',
      { backupId: request.backup_id }
    )
  }

  /**
   * Delete old backups based on retention policy
   */
  async cleanupOldBackups(companyId: string): Promise<number> {
    const supabase = createClient()
    
    // Get retention policy
    const config = await this.getBackupConfig(companyId)
    if (!config) return 0
    
    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() - config.retention_days)
    
    // Get old backups
    const { data: oldBackups, error: fetchError } = await supabase
      .from('backup_records')
      .select('id, file_path')
      .eq('company_id', companyId)
      .lt('started_at', cutoffDate.toISOString())
      .eq('status', 'completed')
    
    if (fetchError) this.handleError(fetchError, 'Failed to fetch old backups')
    
    if (!oldBackups || oldBackups.length === 0) return 0
    
    // Delete files from storage
    const filePaths = oldBackups
      .filter(b => b.file_path)
      .map(b => b.file_path!)
    
    if (filePaths.length > 0) {
      await supabase.storage.from('backups').remove(filePaths)
    }
    
    // Delete records
    const { error: deleteError } = await supabase
      .from('backup_records')
      .delete()
      .in('id', oldBackups.map(b => b.id))
    
    if (deleteError) this.handleError(deleteError, 'Failed to delete old backups')
    
    return oldBackups.length
  }

  /**
   * Get backup statistics
   */
  async getBackupStats(companyId: string): Promise<{
    total_backups: number
    successful_backups: number
    failed_backups: number
    total_size: number
    last_backup_date?: string
    next_scheduled_backup?: string
  }> {
    const supabase = createClient()
    
    const { data, error } = await supabase.rpc('get_backup_statistics', {
      p_company_id: companyId
    })
    
    if (error) this.handleError(error, 'Failed to get backup statistics')
    
    return data
  }

  /**
   * Test backup configuration
   */
  async testBackupConfig(companyId: string): Promise<{ success: boolean; message: string }> {
    try {
      // Verify storage access
      const supabase = createClient()
      const { error: storageError } = await supabase
        .storage
        .from('backups')
        .list(`${companyId}/test`)
      
      if (storageError) {
        return {
          success: false,
          message: `Storage access failed: ${storageError.message}`
        }
      }
      
      // Verify database function exists
      const { data: functionTest, error: functionError } = await supabase.rpc('test_backup_function')
      
      if (functionError) {
        return {
          success: false,
          message: `Backup function not available: ${functionError.message}`
        }
      }
      
      return {
        success: true,
        message: 'Backup configuration is valid'
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }
}

export const backupService = new BackupService()
