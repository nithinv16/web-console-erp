/**
 * Workflow Engine Service
 * 
 * Comprehensive workflow engine for automating business processes.
 * Supports workflow definition, execution, approval routing, and notifications.
 * 
 * Requirements: 4.3, 15.2, 15.5, 20.1
 */

import { createClient } from '@/lib/api/client';
import { BaseService } from './base';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient();

// =====================================================
// TYPES & INTERFACES
// =====================================================

export type WorkflowType = 'approval' | 'sequential' | 'parallel' | 'conditional';
export type TriggerType = 'manual' | 'automatic' | 'scheduled';
export type StepType = 'approval' | 'notification' | 'action' | 'condition' | 'wait';
export type AssigneeType = 'user' | 'role' | 'department' | 'dynamic';
export type WorkflowStatus = 'pending' | 'in_progress' | 'completed' | 'rejected' | 'cancelled' | 'failed';
export type StepStatus = 'pending' | 'in_progress' | 'completed' | 'skipped' | 'failed';
export type ActionTaken = 'approved' | 'rejected' | 'completed' | 'skipped';
export type NotificationChannel = 'email' | 'sms' | 'in_app' | 'push';

export interface WorkflowDefinition {
  id: string;
  company_id: string;
  workflow_code: string;
  workflow_name: string;
  description?: string;
  entity_type: string;
  workflow_type: WorkflowType;
  trigger_type: TriggerType;
  trigger_conditions?: Record<string, any>;
  is_active: boolean;
  version: number;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface WorkflowStep {
  id: string;
  workflow_definition_id: string;
  step_number: number;
  step_name: string;
  step_type: StepType;
  step_config: Record<string, any>;
  assignee_type?: AssigneeType;
  assignee_ids?: string[];
  timeout_hours?: number;
  escalation_config?: Record<string, any>;
  is_required: boolean;
  parallel_execution: boolean;
  created_at: string;
  updated_at: string;
}

export interface WorkflowTransition {
  id: string;
  workflow_definition_id: string;
  from_step_id?: string;
  to_step_id?: string;
  condition_type?: string;
  condition_expression?: Record<string, any>;
  priority: number;
  created_at: string;
}

export interface WorkflowInstance {
  id: string;
  company_id: string;
  workflow_definition_id: string;
  instance_name?: string;
  entity_type: string;
  entity_id: string;
  entity_reference?: string;
  status: WorkflowStatus;
  current_step_id?: string;
  started_at: string;
  completed_at?: string;
  cancelled_at?: string;
  cancelled_by?: string;
  cancellation_reason?: string;
  initiated_by?: string;
  context_data?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface WorkflowStepInstance {
  id: string;
  workflow_instance_id: string;
  workflow_step_id: string;
  step_number: number;
  step_name: string;
  status: StepStatus;
  assigned_to?: string;
  started_at?: string;
  completed_at?: string;
  completed_by?: string;
  action_taken?: ActionTaken;
  comments?: string;
  attachments?: any[];
  execution_data?: Record<string, any>;
  error_message?: string;
  retry_count: number;
  created_at: string;
  updated_at: string;
}

export interface WorkflowHistory {
  id: string;
  workflow_instance_id: string;
  workflow_step_instance_id?: string;
  action_type: string;
  action_by?: string;
  action_at: string;
  from_status?: string;
  to_status?: string;
  comments?: string;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface WorkflowNotification {
  id: string;
  workflow_instance_id: string;
  workflow_step_instance_id?: string;
  notification_type: string;
  recipient_id: string;
  channel: NotificationChannel;
  subject?: string;
  message: string;
  sent_at?: string;
  read_at?: string;
  status: string;
  error_message?: string;
  created_at: string;
}

export interface CreateWorkflowDefinitionInput {
  company_id: string;
  workflow_code: string;
  workflow_name: string;
  description?: string;
  entity_type: string;
  workflow_type: WorkflowType;
  trigger_type: TriggerType;
  trigger_conditions?: Record<string, any>;
  steps: Omit<WorkflowStep, 'id' | 'workflow_definition_id' | 'created_at' | 'updated_at'>[];
  transitions?: Omit<WorkflowTransition, 'id' | 'workflow_definition_id' | 'created_at'>[];
}

export interface StartWorkflowInput {
  company_id: string;
  workflow_code: string;
  entity_type: string;
  entity_id: string;
  entity_reference?: string;
  initiated_by: string;
  context_data?: Record<string, any>;
}

export interface CompleteStepInput {
  step_instance_id: string;
  completed_by: string;
  action_taken: ActionTaken;
  comments?: string;
  attachments?: any[];
  execution_data?: Record<string, any>;
}

// =====================================================
// WORKFLOW ENGINE SERVICE
// =====================================================

export class WorkflowEngineService extends BaseService {
  constructor() {
    super(supabase, 'workflow_definitions');
  }

  // =====================================================
  // WORKFLOW DEFINITION MANAGEMENT
  // =====================================================

  /**
   * Create a new workflow definition
   * Requirement 15.2: Allow configuration of approval rules and routing
   */
  async createWorkflowDefinition(input: CreateWorkflowDefinitionInput): Promise<WorkflowDefinition> {
    try {
      // Create workflow definition
      const { data: definition, error: defError } = await supabase
        .from('workflow_definitions')
        .insert({
          company_id: input.company_id,
          workflow_code: input.workflow_code,
          workflow_name: input.workflow_name,
          description: input.description,
          entity_type: input.entity_type,
          workflow_type: input.workflow_type,
          trigger_type: input.trigger_type,
          trigger_conditions: input.trigger_conditions,
          is_active: true,
          version: 1,
        })
        .select()
        .single();

      if (defError) throw defError;

      // Create workflow steps
      const stepsToInsert = input.steps.map((step) => ({
        ...step,
        workflow_definition_id: definition.id,
      }));

      const { data: steps, error: stepsError } = await supabase
        .from('workflow_steps')
        .insert(stepsToInsert)
        .select();

      if (stepsError) throw stepsError;

      // Create transitions if provided
      if (input.transitions && input.transitions.length > 0) {
        const transitionsToInsert = input.transitions.map((transition) => ({
          ...transition,
          workflow_definition_id: definition.id,
        }));

        const { error: transError } = await supabase
          .from('workflow_transitions')
          .insert(transitionsToInsert);

        if (transError) throw transError;
      }

      return definition as WorkflowDefinition;
    } catch (error) {
      console.error('Error creating workflow definition:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create workflow definition',
        { error }
      );
    }
  }

  /**
   * Get workflow definition by code
   */
  async getWorkflowDefinition(
    companyId: string,
    workflowCode: string
  ): Promise<WorkflowDefinition | null> {
    try {
      const { data, error } = await supabase
        .from('workflow_definitions')
        .select('*')
        .eq('company_id', companyId)
        .eq('workflow_code', workflowCode)
        .eq('is_active', true)
        .order('version', { ascending: false })
        .limit(1)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as WorkflowDefinition;
    } catch (error) {
      console.error('Error fetching workflow definition:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch workflow definition',
        { error }
      );
    }
  }

  /**
   * Get workflow steps for a definition
   */
  async getWorkflowSteps(workflowDefinitionId: string): Promise<WorkflowStep[]> {
    try {
      const { data, error } = await supabase
        .from('workflow_steps')
        .select('*')
        .eq('workflow_definition_id', workflowDefinitionId)
        .order('step_number', { ascending: true });

      if (error) throw error;

      return data as WorkflowStep[];
    } catch (error) {
      console.error('Error fetching workflow steps:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch workflow steps',
        { error }
      );
    }
  }

  /**
   * Get all workflow definitions for a company
   */
  async getWorkflowDefinitions(
    companyId: string,
    entityType?: string
  ): Promise<WorkflowDefinition[]> {
    try {
      let query = supabase
        .from('workflow_definitions')
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('workflow_name', { ascending: true });

      if (entityType) {
        query = query.eq('entity_type', entityType);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as WorkflowDefinition[];
    } catch (error) {
      console.error('Error fetching workflow definitions:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch workflow definitions',
        { error }
      );
    }
  }

  /**
   * Update workflow definition
   */
  async updateWorkflowDefinition(
    id: string,
    updates: Partial<WorkflowDefinition>
  ): Promise<WorkflowDefinition> {
    try {
      const { data, error } = await supabase
        .from('workflow_definitions')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data as WorkflowDefinition;
    } catch (error) {
      console.error('Error updating workflow definition:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update workflow definition',
        { error }
      );
    }
  }

  /**
   * Deactivate workflow definition
   */
  async deactivateWorkflowDefinition(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('workflow_definitions')
        .update({ is_active: false })
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deactivating workflow definition:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to deactivate workflow definition',
        { error }
      );
    }
  }

  // =====================================================
  // WORKFLOW INSTANCE EXECUTION
  // =====================================================

  /**
   * Start a new workflow instance
   * Requirement 15.5: Automatically route documents when conditions are met
   * Requirement 20.1: Notify approvers via email and in-app
   */
  async startWorkflow(input: StartWorkflowInput): Promise<WorkflowInstance> {
    try {
      // Get workflow definition
      const definition = await this.getWorkflowDefinition(
        input.company_id,
        input.workflow_code
      );

      if (!definition) {
        throw new ApiError(
          ErrorCode.NOT_FOUND,
          `Workflow definition not found: ${input.workflow_code}`
        );
      }

      // Get workflow steps
      const steps = await this.getWorkflowSteps(definition.id);

      if (steps.length === 0) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Workflow has no steps defined'
        );
      }

      // Create workflow instance
      const { data: instance, error: instanceError } = await supabase
        .from('workflow_instances')
        .insert({
          company_id: input.company_id,
          workflow_definition_id: definition.id,
          instance_name: `${definition.workflow_name} - ${input.entity_reference || input.entity_id}`,
          entity_type: input.entity_type,
          entity_id: input.entity_id,
          entity_reference: input.entity_reference,
          status: 'in_progress',
          current_step_id: steps[0].id,
          initiated_by: input.initiated_by,
          context_data: input.context_data,
        })
        .select()
        .single();

      if (instanceError) throw instanceError;

      // Create step instances
      const stepInstances = steps.map((step) => ({
        workflow_instance_id: instance.id,
        workflow_step_id: step.id,
        step_number: step.step_number,
        step_name: step.step_name,
        status: step.step_number === 1 ? 'pending' : 'pending',
        assigned_to: this.determineAssignee(step, input.context_data),
      }));

      const { error: stepsError } = await supabase
        .from('workflow_step_instances')
        .insert(stepInstances);

      if (stepsError) throw stepsError;

      // Log workflow start
      await this.logWorkflowHistory({
        workflow_instance_id: instance.id,
        action_type: 'started',
        action_by: input.initiated_by,
        to_status: 'in_progress',
        comments: 'Workflow started',
      });

      // Send notification for first step
      await this.notifyStepAssignee(instance.id, steps[0].id);

      return instance as WorkflowInstance;
    } catch (error) {
      console.error('Error starting workflow:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to start workflow',
        { error }
      );
    }
  }

  /**
   * Complete a workflow step
   * Requirement 4.3: Approval workflow processing
   */
  async completeStep(input: CompleteStepInput): Promise<{
    completed: boolean;
    workflowCompleted: boolean;
    /** True when the step was rejected: the workflow stops (status 'rejected'). */
    rejected?: boolean;
    nextStep?: WorkflowStep;
  }> {
    try {
      // Get step instance
      const { data: stepInstance, error: stepError } = await supabase
        .from('workflow_step_instances')
        .select('*, workflow_instance:workflow_instances(*)')
        .eq('id', input.step_instance_id)
        .single();

      if (stepError) throw stepError;
      if (!stepInstance) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Step instance not found');
      }

      if (stepInstance.status === 'completed' || stepInstance.status === 'skipped') {
        throw new ApiError(ErrorCode.VALIDATION_ERROR, 'This step has already been completed');
      }
      const instanceStatus = stepInstance.workflow_instance?.status;
      if (instanceStatus && instanceStatus !== 'pending' && instanceStatus !== 'in_progress') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          `The workflow is ${instanceStatus} and can no longer be acted on`
        );
      }

      // Update step instance
      const { error: updateError } = await supabase
        .from('workflow_step_instances')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
          completed_by: input.completed_by,
          action_taken: input.action_taken,
          comments: input.comments,
          attachments: input.attachments,
          execution_data: input.execution_data,
        })
        .eq('id', input.step_instance_id);

      if (updateError) throw updateError;

      // Log step completion
      await this.logWorkflowHistory({
        workflow_instance_id: stepInstance.workflow_instance_id,
        workflow_step_instance_id: input.step_instance_id,
        action_type: input.action_taken || 'step_completed',
        action_by: input.completed_by,
        from_status: 'pending',
        to_status: 'completed',
        comments: input.comments,
      });

      // A rejection ends the workflow: it does not advance to the next approver.
      if (input.action_taken === 'rejected') {
        await this.rejectWorkflow(
          stepInstance.workflow_instance_id,
          input.completed_by,
          input.comments
        );
        return { completed: true, workflowCompleted: true, rejected: true };
      }

      // Check if workflow is complete
      const { data: allSteps, error: allStepsError } = await supabase
        .from('workflow_step_instances')
        .select('*')
        .eq('workflow_instance_id', stepInstance.workflow_instance_id);

      if (allStepsError) throw allStepsError;

      const allCompleted = allSteps.every(
        (step: any) => step.status === 'completed' || step.status === 'skipped'
      );

      if (allCompleted) {
        // Complete workflow
        await this.completeWorkflow(stepInstance.workflow_instance_id, input.completed_by);
        return { completed: true, workflowCompleted: true };
      }

      // Move to next step
      const nextStep = await this.getNextStep(
        stepInstance.workflow_instance_id,
        stepInstance.workflow_step_id,
        input.action_taken
      );

      if (nextStep) {
        await this.activateNextStep(stepInstance.workflow_instance_id, nextStep.id);
        return { completed: true, workflowCompleted: false, nextStep };
      }

      return { completed: true, workflowCompleted: false };
    } catch (error) {
      console.error('Error completing step:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to complete step',
        { error }
      );
    }
  }

  /**
   * Get next step based on transitions
   */
  private async getNextStep(
    workflowInstanceId: string,
    currentStepId: string,
    actionTaken?: ActionTaken
  ): Promise<WorkflowStep | null> {
    try {
      // Get workflow instance
      const { data: instance, error: instanceError } = await supabase
        .from('workflow_instances')
        .select('*')
        .eq('id', workflowInstanceId)
        .single();

      if (instanceError) throw instanceError;

      // Get all steps for this workflow
      const steps = await this.getWorkflowSteps(instance.workflow_definition_id);

      // Get current step
      const currentStep = steps.find((s) => s.id === currentStepId);
      if (!currentStep) return null;

      // Simple sequential logic - get next step by number
      const nextStep = steps.find((s) => s.step_number === currentStep.step_number + 1);

      return nextStep || null;
    } catch (error) {
      console.error('Error getting next step:', error);
      return null;
    }
  }

  /**
   * Activate next step
   */
  private async activateNextStep(workflowInstanceId: string, nextStepId: string): Promise<void> {
    // Update workflow instance current step
    const { error: instanceError } = await supabase
      .from('workflow_instances')
      .update({ current_step_id: nextStepId })
      .eq('id', workflowInstanceId);
    if (instanceError) throw instanceError;

    // Update step instance status
    const { data: stepInstances, error: stepsError } = await supabase
      .from('workflow_step_instances')
      .select('*')
      .eq('workflow_instance_id', workflowInstanceId)
      .eq('workflow_step_id', nextStepId);
    if (stepsError) throw stepsError;

    if (stepInstances && stepInstances.length > 0) {
      const { error: stepError } = await supabase
        .from('workflow_step_instances')
        .update({
          status: 'pending',
          started_at: new Date().toISOString(),
        })
        .eq('id', stepInstances[0].id);
      if (stepError) throw stepError;

      // Send notification (best effort)
      await this.notifyStepAssignee(workflowInstanceId, nextStepId);
    }
  }

  /**
   * Stop a workflow after a rejection: the instance becomes 'rejected' and the steps
   * that were still waiting are skipped.
   */
  private async rejectWorkflow(
    workflowInstanceId: string,
    rejectedBy: string,
    comments?: string
  ): Promise<void> {
    const { error } = await supabase
      .from('workflow_instances')
      .update({
        status: 'rejected',
        completed_at: new Date().toISOString(),
      })
      .eq('id', workflowInstanceId);
    if (error) throw error;

    const { error: skipError } = await supabase
      .from('workflow_step_instances')
      .update({ status: 'skipped' })
      .eq('workflow_instance_id', workflowInstanceId)
      .eq('status', 'pending');
    if (skipError) throw skipError;

    await this.logWorkflowHistory({
      workflow_instance_id: workflowInstanceId,
      action_type: 'rejected',
      action_by: rejectedBy,
      from_status: 'in_progress',
      to_status: 'rejected',
      comments: comments || 'Workflow rejected',
    });
  }

  /**
   * Complete workflow
   */
  private async completeWorkflow(workflowInstanceId: string, completedBy: string): Promise<void> {
    const { error } = await supabase
      .from('workflow_instances')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
      })
      .eq('id', workflowInstanceId);
    if (error) throw error;

    await this.logWorkflowHistory({
      workflow_instance_id: workflowInstanceId,
      action_type: 'completed',
      action_by: completedBy,
      from_status: 'in_progress',
      to_status: 'completed',
      comments: 'Workflow completed',
    });
  }

  /**
   * Cancel workflow
   */
  async cancelWorkflow(
    workflowInstanceId: string,
    cancelledBy: string,
    reason: string
  ): Promise<void> {
    try {
      const { error: updateError } = await supabase
        .from('workflow_instances')
        .update({
          status: 'cancelled',
          cancelled_at: new Date().toISOString(),
          cancelled_by: cancelledBy,
          cancellation_reason: reason,
        })
        .eq('id', workflowInstanceId);
      if (updateError) throw updateError;
      await this.logWorkflowHistory({
        workflow_instance_id: workflowInstanceId,
        action_type: 'cancelled',
        action_by: cancelledBy,
        to_status: 'cancelled',
        comments: reason,
      });
    } catch (error) {
      console.error('Error cancelling workflow:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to cancel workflow',
        { error }
      );
    }
  }

  // =====================================================
  // WORKFLOW QUERIES
  // =====================================================

  /**
   * Get workflow instance by entity
   */
  async getWorkflowByEntity(
    entityType: string,
    entityId: string
  ): Promise<WorkflowInstance | null> {
    try {
      const { data, error } = await supabase
        .from('workflow_instances')
        .select('*')
        .eq('entity_type', entityType)
        .eq('entity_id', entityId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as WorkflowInstance;
    } catch (error) {
      console.error('Error fetching workflow by entity:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch workflow',
        { error }
      );
    }
  }

  /**
   * Get pending tasks for a user
   * Requirement 20.4: Notify assigned users
   */
  async getUserPendingTasks(userId: string): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .rpc('get_user_pending_workflow_tasks', { user_id: userId });

      if (error) throw error;

      return data || [];
    } catch (error) {
      console.error('Error fetching user pending tasks:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch pending tasks',
        { error }
      );
    }
  }

  /**
   * Get workflow history
   */
  async getWorkflowHistory(workflowInstanceId: string): Promise<WorkflowHistory[]> {
    try {
      const { data, error } = await supabase
        .from('workflow_history')
        .select(`
          *,
          action_by_user:profiles!workflow_history_action_by_fkey(id, full_name, email)
        `)
        .eq('workflow_instance_id', workflowInstanceId)
        .order('action_at', { ascending: false });

      if (error) throw error;

      return data as WorkflowHistory[];
    } catch (error) {
      console.error('Error fetching workflow history:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch workflow history',
        { error }
      );
    }
  }

  // =====================================================
  // HELPER METHODS
  // =====================================================

  /**
   * Determine assignee for a step
   */
  private determineAssignee(step: WorkflowStep, contextData?: Record<string, any>): string | undefined {
    if (!step.assignee_ids || step.assignee_ids.length === 0) {
      return undefined;
    }

    // Simple logic - assign to first user in list
    // In production, this would be more sophisticated based on assignee_type
    return step.assignee_ids[0];
  }

  /**
   * Log workflow history
   */
  private async logWorkflowHistory(
    history: Omit<WorkflowHistory, 'id' | 'created_at' | 'action_at'> & { action_at?: string }
  ): Promise<void> {
    try {
      await supabase.from('workflow_history').insert({
        ...history,
        action_at: history.action_at || new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error logging workflow history:', error);
    }
  }

  /**
   * Send notification to step assignee
   * Requirement 20.1: Notify approvers via email and in-app
   */
  private async notifyStepAssignee(
    workflowInstanceId: string,
    stepId: string
  ): Promise<void> {
    try {
      // Get step instance
      const { data: stepInstances } = await supabase
        .from('workflow_step_instances')
        .select('*')
        .eq('workflow_instance_id', workflowInstanceId)
        .eq('workflow_step_id', stepId);

      if (!stepInstances || stepInstances.length === 0) return;

      const stepInstance = stepInstances[0];
      if (!stepInstance.assigned_to) return;

      // Get workflow instance
      const { data: instance } = await supabase
        .from('workflow_instances')
        .select('*')
        .eq('id', workflowInstanceId)
        .single();

      if (!instance) return;

      // Create notification
      await supabase.from('workflow_notifications').insert({
        workflow_instance_id: workflowInstanceId,
        workflow_step_instance_id: stepInstance.id,
        notification_type: 'assignment',
        recipient_id: stepInstance.assigned_to,
        channel: 'in_app',
        subject: `New task: ${stepInstance.step_name}`,
        message: `You have been assigned a new task: ${stepInstance.step_name} for ${instance.entity_reference || instance.entity_type}`,
        status: 'pending',
      });

      // TODO: Send actual email/SMS notification
      console.log(`Notification sent for step ${stepId} to user ${stepInstance.assigned_to}`);
    } catch (error) {
      console.error('Error sending notification:', error);
    }
  }
}

// Export singleton instance
export const workflowEngineService = new WorkflowEngineService();
