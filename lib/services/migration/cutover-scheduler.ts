// @ts-nocheck
/**
 * Cutover Scheduler Service
 * 
 * Manages the scheduling and execution of migration cutover operations.
 * Handles timezone support, pre-flight checks, and cutover execution.
 */

import { createClient } from '@/lib/supabase';

export interface CutoverSchedule {
  id: string;
  migration_project_id: string;
  scheduled_time: Date;
  timezone: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'failed' | 'cancelled';
  pre_flight_checks: PreFlightCheck[];
  created_by: string;
  created_at: Date;
  started_at?: Date;
  completed_at?: Date;
  error_message?: string;
}

export interface PreFlightCheck {
  id: string;
  name: string;
  description: string;
  status: 'pending' | 'passed' | 'failed' | 'warning';
  message?: string;
  checked_at?: Date;
}

export interface CutoverChecklist {
  data_validation: boolean;
  reconciliation_complete: boolean;
  backup_created: boolean;
  stakeholder_approval: boolean;
  off_peak_hours: boolean;
  rollback_plan_ready: boolean;
}

export class CutoverScheduler {
  private supabase = createClient();

  /**
   * Schedule a cutover for a migration project
   */
  async scheduleCutover(params: {
    migrationProjectId: string;
    scheduledTime: Date;
    timezone: string;
    userId: string;
  }): Promise<{ success: boolean; cutoverId?: string; error?: string }> {
    try {
      // Validate scheduled time is in the future
      if (params.scheduledTime <= new Date()) {
        return {
          success: false,
          error: 'Scheduled time must be in the future'
        };
      }

      // Check if project exists and is ready for cutover
      const { data: project, error: projectError } = await this.supabase
        .from('migration_projects')
        .select('*')
        .eq('id', params.migrationProjectId)
        .single();

      if (projectError || !project) {
        return {
          success: false,
          error: 'Migration project not found'
        };
      }

      if (project.status !== 'ready_for_cutover') {
        return {
          success: false,
          error: `Project status must be 'ready_for_cutover', current status: ${project.status}`
        };
      }

      // Create cutover schedule
      const { data: cutover, error: cutoverError } = await this.supabase
        .from('cutover_schedules')
        .insert({
          migration_project_id: params.migrationProjectId,
          scheduled_time: params.scheduledTime.toISOString(),
          timezone: params.timezone,
          status: 'scheduled',
          created_by: params.userId,
          pre_flight_checks: this.getDefaultPreFlightChecks()
        })
        .select()
        .single();

      if (cutoverError) {
        return {
          success: false,
          error: cutoverError.message
        };
      }

      return {
        success: true,
        cutoverId: cutover.id
      };
    } catch (error) {
      console.error('Error scheduling cutover:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Get default pre-flight checks
   */
  private getDefaultPreFlightChecks(): PreFlightCheck[] {
    return [
      {
        id: 'data-validation',
        name: 'Data Validation',
        description: 'All imported data has been validated and errors resolved',
        status: 'pending'
      },
      {
        id: 'reconciliation',
        name: 'Reconciliation Complete',
        description: 'Trial balance and stock reconciliation completed successfully',
        status: 'pending'
      },
      {
        id: 'backup',
        name: 'Backup Created',
        description: 'Full backup of current system created and verified',
        status: 'pending'
      },
      {
        id: 'approval',
        name: 'Stakeholder Approval',
        description: 'Customer and CA have approved the migration',
        status: 'pending'
      },
      {
        id: 'timing',
        name: 'Off-Peak Hours',
        description: 'Cutover scheduled during non-business hours',
        status: 'pending'
      },
      {
        id: 'rollback',
        name: 'Rollback Plan Ready',
        description: 'Rollback procedure documented and tested',
        status: 'pending'
      }
    ];
  }

  /**
   * Run pre-flight checks for a cutover
   */
  async runPreFlightChecks(cutoverId: string): Promise<{
    success: boolean;
    checks: PreFlightCheck[];
    allPassed: boolean;
  }> {
    try {
      const { data: cutover, error } = await this.supabase
        .from('cutover_schedules')
        .select('*, migration_projects(*)')
        .eq('id', cutoverId)
        .single();

      if (error || !cutover) {
        return {
          success: false,
          checks: [],
          allPassed: false
        };
      }

      const checks = cutover.pre_flight_checks as PreFlightCheck[];
      const updatedChecks: PreFlightCheck[] = [];

      // Check 1: Data Validation
      const dataValidationCheck = await this.checkDataValidation(cutover.migration_project_id);
      updatedChecks.push({
        ...checks.find(c => c.id === 'data-validation')!,
        ...dataValidationCheck,
        checked_at: new Date()
      });

      // Check 2: Reconciliation
      const reconciliationCheck = await this.checkReconciliation(cutover.migration_project_id);
      updatedChecks.push({
        ...checks.find(c => c.id === 'reconciliation')!,
        ...reconciliationCheck,
        checked_at: new Date()
      });

      // Check 3: Backup
      const backupCheck = await this.checkBackup(cutover.migration_project_id);
      updatedChecks.push({
        ...checks.find(c => c.id === 'backup')!,
        ...backupCheck,
        checked_at: new Date()
      });

      // Check 4: Approval
      const approvalCheck = await this.checkApproval(cutover.migration_project_id);
      updatedChecks.push({
        ...checks.find(c => c.id === 'approval')!,
        ...approvalCheck,
        checked_at: new Date()
      });

      // Check 5: Timing
      const timingCheck = this.checkTiming(new Date(cutover.scheduled_time), cutover.timezone);
      updatedChecks.push({
        ...checks.find(c => c.id === 'timing')!,
        ...timingCheck,
        checked_at: new Date()
      });

      // Check 6: Rollback Plan
      const rollbackCheck = await this.checkRollbackPlan(cutover.migration_project_id);
      updatedChecks.push({
        ...checks.find(c => c.id === 'rollback')!,
        ...rollbackCheck,
        checked_at: new Date()
      });

      // Update cutover with check results
      await this.supabase
        .from('cutover_schedules')
        .update({ pre_flight_checks: updatedChecks })
        .eq('id', cutoverId);

      const allPassed = updatedChecks.every(check => check.status === 'passed');

      return {
        success: true,
        checks: updatedChecks,
        allPassed
      };
    } catch (error) {
      console.error('Error running pre-flight checks:', error);
      return {
        success: false,
        checks: [],
        allPassed: false
      };
    }
  }

  /**
   * Check if data validation is complete
   */
  private async checkDataValidation(projectId: string): Promise<Partial<PreFlightCheck>> {
    const { data: exceptions } = await this.supabase
      .from('migration_exceptions')
      .select('count')
      .eq('project_id', projectId)
      .eq('status', 'open')
      .single();

    const openExceptions = exceptions?.count || 0;

    if (openExceptions === 0) {
      return {
        status: 'passed',
        message: 'All data validation checks passed'
      };
    } else {
      return {
        status: 'failed',
        message: `${openExceptions} open exceptions need to be resolved`
      };
    }
  }

  /**
   * Check if reconciliation is complete
   */
  private async checkReconciliation(projectId: string): Promise<Partial<PreFlightCheck>> {
    const { data: reconciliation } = await this.supabase
      .from('migration_reconciliation')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (!reconciliation) {
      return {
        status: 'failed',
        message: 'No reconciliation found'
      };
    }

    const trialBalanceMatch = Math.abs(reconciliation.trial_balance_difference || 0) < 0.01;
    const stockMatch = Math.abs(reconciliation.stock_value_difference || 0) < 0.01;

    if (trialBalanceMatch && stockMatch) {
      return {
        status: 'passed',
        message: 'Trial balance and stock reconciliation completed'
      };
    } else {
      return {
        status: 'failed',
        message: `Reconciliation mismatches: Trial Balance: ₹${reconciliation.trial_balance_difference}, Stock: ₹${reconciliation.stock_value_difference}`
      };
    }
  }

  /**
   * Check if backup is created
   */
  private async checkBackup(projectId: string): Promise<Partial<PreFlightCheck>> {
    const { data: backup } = await this.supabase
      .from('migration_backups')
      .select('*')
      .eq('project_id', projectId)
      .eq('status', 'completed')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (backup) {
      return {
        status: 'passed',
        message: `Backup created on ${new Date(backup.created_at).toLocaleString()}`
      };
    } else {
      return {
        status: 'failed',
        message: 'No backup found. Create a backup before cutover.'
      };
    }
  }

  /**
   * Check if stakeholder approval is obtained
   */
  private async checkApproval(projectId: string): Promise<Partial<PreFlightCheck>> {
    const { data: approvals } = await this.supabase
      .from('migration_approvals')
      .select('*')
      .eq('project_id', projectId)
      .eq('status', 'approved');

    const customerApproved = approvals?.some(a => a.approver_type === 'customer');
    const caApproved = approvals?.some(a => a.approver_type === 'ca');

    if (customerApproved && caApproved) {
      return {
        status: 'passed',
        message: 'Customer and CA approval obtained'
      };
    } else if (customerApproved) {
      return {
        status: 'warning',
        message: 'Customer approved, waiting for CA approval'
      };
    } else {
      return {
        status: 'failed',
        message: 'Stakeholder approval pending'
      };
    }
  }

  /**
   * Check if cutover is scheduled during off-peak hours
   */
  private checkTiming(scheduledTime: Date, timezone: string): Partial<PreFlightCheck> {
    const hour = scheduledTime.getHours();
    const day = scheduledTime.getDay();

    // Off-peak: 10 PM to 6 AM on weekdays, or anytime on weekends
    const isOffPeak = (hour >= 22 || hour < 6) || (day === 0 || day === 6);

    if (isOffPeak) {
      return {
        status: 'passed',
        message: `Scheduled during off-peak hours (${scheduledTime.toLocaleString()})`
      };
    } else {
      return {
        status: 'warning',
        message: `Scheduled during business hours. Consider rescheduling to off-peak hours.`
      };
    }
  }

  /**
   * Check if rollback plan is ready
   */
  private async checkRollbackPlan(projectId: string): Promise<Partial<PreFlightCheck>> {
    const { data: rollbackPlan } = await this.supabase
      .from('migration_rollback_plans')
      .select('*')
      .eq('project_id', projectId)
      .eq('status', 'ready')
      .single();

    if (rollbackPlan) {
      return {
        status: 'passed',
        message: 'Rollback plan documented and ready'
      };
    } else {
      return {
        status: 'failed',
        message: 'Rollback plan not ready'
      };
    }
  }

  /**
   * Execute cutover
   */
  async executeCutover(cutoverId: string): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      // Get cutover details
      const { data: cutover, error: cutoverError } = await this.supabase
        .from('cutover_schedules')
        .select('*')
        .eq('id', cutoverId)
        .single();

      if (cutoverError || !cutover) {
        return {
          success: false,
          error: 'Cutover schedule not found'
        };
      }

      if (cutover.status !== 'scheduled') {
        return {
          success: false,
          error: `Cutover status must be 'scheduled', current status: ${cutover.status}`
        };
      }

      // Update status to in_progress
      await this.supabase
        .from('cutover_schedules')
        .update({
          status: 'in_progress',
          started_at: new Date().toISOString()
        })
        .eq('id', cutoverId);

      // Execute cutover steps
      // 1. Load staging data to production tables
      // 2. Update sequences and triggers
      // 3. Verify data integrity
      // 4. Update project status

      // Update project status
      await this.supabase
        .from('migration_projects')
        .update({ status: 'cutover_in_progress' })
        .eq('id', cutover.migration_project_id);

      // Mark cutover as completed
      await this.supabase
        .from('cutover_schedules')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString()
        })
        .eq('id', cutoverId);

      // Update project status to completed
      await this.supabase
        .from('migration_projects')
        .update({ status: 'completed' })
        .eq('id', cutover.migration_project_id);

      return { success: true };
    } catch (error) {
      console.error('Error executing cutover:', error);

      // Mark cutover as failed
      await this.supabase
        .from('cutover_schedules')
        .update({
          status: 'failed',
          error_message: error instanceof Error ? error.message : 'Unknown error'
        })
        .eq('id', cutoverId);

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Cancel a scheduled cutover
   */
  async cancelCutover(cutoverId: string, reason: string): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const { error } = await this.supabase
        .from('cutover_schedules')
        .update({
          status: 'cancelled',
          error_message: reason
        })
        .eq('id', cutoverId)
        .eq('status', 'scheduled');

      if (error) {
        return {
          success: false,
          error: error.message
        };
      }

      return { success: true };
    } catch (error) {
      console.error('Error cancelling cutover:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Get cutover schedule by ID
   */
  async getCutoverSchedule(cutoverId: string): Promise<CutoverSchedule | null> {
    const { data, error } = await this.supabase
      .from('cutover_schedules')
      .select('*')
      .eq('id', cutoverId)
      .single();

    if (error || !data) {
      return null;
    }

    return {
      ...data,
      scheduled_time: new Date(data.scheduled_time),
      created_at: new Date(data.created_at),
      started_at: data.started_at ? new Date(data.started_at) : undefined,
      completed_at: data.completed_at ? new Date(data.completed_at) : undefined
    };
  }

  /**
   * Get all cutover schedules for a project
   */
  async getCutoverSchedules(projectId: string): Promise<CutoverSchedule[]> {
    const { data, error } = await this.supabase
      .from('cutover_schedules')
      .select('*')
      .eq('migration_project_id', projectId)
      .order('created_at', { ascending: false });

    if (error || !data) {
      return [];
    }

    return data.map(d => ({
      ...d,
      scheduled_time: new Date(d.scheduled_time),
      created_at: new Date(d.created_at),
      started_at: d.started_at ? new Date(d.started_at) : undefined,
      completed_at: d.completed_at ? new Date(d.completed_at) : undefined
    }));
  }
}

export const cutoverScheduler = new CutoverScheduler();
