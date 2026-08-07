// @ts-nocheck
/**
 * Workflow Service
 * 
 * Handles approval workflows for various entities (purchase orders, requisitions, etc.)
 * Supports configurable approval routing, threshold-based approvals, and approval history.
 * 
 * Requirements: 4.3, 20.1
 */

import { createClient } from '@/lib/api/client';
import { BaseService } from './base';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient();

export interface ApprovalWorkflow {
  id: string;
  company_id: string;
  workflow_name: string;
  entity_type: 'purchase_order' | 'purchase_requisition' | 'sales_order' | 'expense' | 'leave_request';
  approval_threshold: number;
  requires_approval: boolean;
  approval_levels: number;
  approver_roles: string[];
  approver_users: string[];
  escalation_hours: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ApprovalRequest {
  id: string;
  company_id: string;
  workflow_id: string;
  entity_type: string;
  entity_id: string;
  entity_number: string;
  requested_by: string;
  requested_at: string;
  current_level: number;
  total_levels: number;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  amount?: number;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface ApprovalStep {
  id: string;
  approval_request_id: string;
  level: number;
  approver_id: string;
  status: 'pending' | 'approved' | 'rejected' | 'skipped';
  approved_at?: string;
  rejection_reason?: string;
  comments?: string;
  created_at: string;
  updated_at: string;
}

export interface ApprovalRequestWithDetails extends ApprovalRequest {
  workflow?: ApprovalWorkflow;
  requested_by_user?: any;
  steps?: Array<ApprovalStep & { approver?: any }>;
  entity_details?: any;
}

export interface CreateApprovalRequestInput {
  company_id: string;
  entity_type: string;
  entity_id: string;
  entity_number: string;
  requested_by: string;
  amount?: number;
  notes?: string;
}

export class WorkflowService extends BaseService {
  constructor() {
    super(supabase, 'approval_workflows');
  }

  /**
   * Get approval workflows for a company
   * Requirement 4.3: Approval workflow configuration
   */
  async getWorkflows(companyId: string, entityType?: string): Promise<ApprovalWorkflow[]> {
    try {
      let query = supabase
        .from('approval_workflows')
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('workflow_name', { ascending: true });

      if (entityType) {
        query = query.eq('entity_type', entityType);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as ApprovalWorkflow[];
    } catch (error) {
      console.error('Error fetching workflows:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch workflows',
        { error }
      );
    }
  }

  /**
   * Get workflow by entity type
   */
  async getWorkflowByEntityType(
    companyId: string,
    entityType: string
  ): Promise<ApprovalWorkflow | null> {
    try {
      const { data, error } = await supabase
        .from('approval_workflows')
        .select('*')
        .eq('company_id', companyId)
        .eq('entity_type', entityType)
        .eq('is_active', true)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as ApprovalWorkflow;
    } catch (error) {
      console.error('Error fetching workflow:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch workflow',
        { error }
      );
    }
  }

  /**
   * Check if entity requires approval
   * Requirement 4.3: Route through approval workflow when exceeds threshold
   */
  async requiresApproval(
    companyId: string,
    entityType: string,
    amount: number
  ): Promise<{ required: boolean; workflow?: ApprovalWorkflow }> {
    try {
      const workflow = await this.getWorkflowByEntityType(companyId, entityType);

      if (!workflow || !workflow.requires_approval) {
        return { required: false };
      }

      const required = amount >= workflow.approval_threshold;

      return {
        required,
        workflow: required ? workflow : undefined,
      };
    } catch (error) {
      console.error('Error checking approval requirement:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to check approval requirement',
        { error }
      );
    }
  }

  /**
   * Create approval request
   * Requirement 4.3: Route through approval workflow
   */
  async createApprovalRequest(input: CreateApprovalRequestInput): Promise<ApprovalRequest> {
    try {
      // Get workflow
      const workflow = await this.getWorkflowByEntityType(input.company_id, input.entity_type);

      if (!workflow) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'No workflow configured for this entity type'
        );
      }

      // Create approval request
      const requestData = {
        company_id: input.company_id,
        workflow_id: workflow.id,
        entity_type: input.entity_type,
        entity_id: input.entity_id,
        entity_number: input.entity_number,
        requested_by: input.requested_by,
        requested_at: new Date().toISOString(),
        current_level: 1,
        total_levels: workflow.approval_levels,
        status: 'pending' as const,
        amount: input.amount,
        notes: input.notes,
      };

      const { data: request, error: requestError } = await supabase
        .from('approval_requests')
        .insert(requestData)
        .select()
        .single();

      if (requestError) throw requestError;

      // Create approval steps for each level
      const steps = [];
      for (let level = 1; level <= workflow.approval_levels; level++) {
        // Determine approver (simplified - in production, this would be more sophisticated)
        const approver = workflow.approver_users[level - 1] || workflow.approver_users[0];

        steps.push({
          approval_request_id: request.id,
          level,
          approver_id: approver,
          status: level === 1 ? 'pending' : 'pending',
        });
      }

      const { error: stepsError } = await supabase
        .from('approval_steps')
        .insert(steps);

      if (stepsError) throw stepsError;

      // TODO: Send notification to first approver
      await this.sendApprovalNotification(request.id, 1);

      return request as ApprovalRequest;
    } catch (error) {
      console.error('Error creating approval request:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create approval request',
        { error }
      );
    }
  }

  /**
   * Get approval requests for a user
   */
  async getApprovalRequestsForUser(
    userId: string,
    status?: 'pending' | 'approved' | 'rejected'
  ): Promise<ApprovalRequestWithDetails[]> {
    try {
      let query = supabase
        .from('approval_requests')
        .select(`
          *,
          workflow:approval_workflows(*),
          requested_by_user:profiles!approval_requests_requested_by_fkey(id, full_name, email),
          steps:approval_steps(
            *,
            approver:profiles(id, full_name, email)
          )
        `)
        .eq('steps.approver_id', userId)
        .order('requested_at', { ascending: false });

      if (status) {
        query = query.eq('status', status);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as ApprovalRequestWithDetails[];
    } catch (error) {
      console.error('Error fetching approval requests:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch approval requests',
        { error }
      );
    }
  }

  /**
   * Get approval request by entity
   */
  async getApprovalRequestByEntity(
    entityType: string,
    entityId: string
  ): Promise<ApprovalRequestWithDetails | null> {
    try {
      const { data, error } = await supabase
        .from('approval_requests')
        .select(`
          *,
          workflow:approval_workflows(*),
          requested_by_user:profiles!approval_requests_requested_by_fkey(id, full_name, email),
          steps:approval_steps(
            *,
            approver:profiles(id, full_name, email)
          )
        `)
        .eq('entity_type', entityType)
        .eq('entity_id', entityId)
        .order('requested_at', { ascending: false })
        .limit(1)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as ApprovalRequestWithDetails;
    } catch (error) {
      console.error('Error fetching approval request:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch approval request',
        { error }
      );
    }
  }

  /**
   * Approve a step in the approval workflow
   * Requirement 4.3: Approval workflow processing
   */
  async approveStep(
    approvalRequestId: string,
    approverId: string,
    comments?: string
  ): Promise<{ approved: boolean; completed: boolean }> {
    try {
      // Get current approval request
      const { data: request, error: requestError } = await supabase
        .from('approval_requests')
        .select('*, steps:approval_steps(*)')
        .eq('id', approvalRequestId)
        .single();

      if (requestError) throw requestError;
      if (!request) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Approval request not found');
      }

      // Find the current pending step for this approver
      const currentStep = (request.steps as ApprovalStep[]).find(
        (step) => step.approver_id === approverId && step.status === 'pending'
      );

      if (!currentStep) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'No pending approval step found for this user'
        );
      }

      // Update the step to approved
      const { error: stepError } = await supabase
        .from('approval_steps')
        .update({
          status: 'approved',
          approved_at: new Date().toISOString(),
          comments,
          updated_at: new Date().toISOString(),
        })
        .eq('id', currentStep.id);

      if (stepError) throw stepError;

      // Check if all steps are approved
      const allSteps = request.steps as ApprovalStep[];
      const allApproved = allSteps.every(
        (step) => step.id === currentStep.id || step.status === 'approved'
      );

      if (allApproved) {
        // All steps approved - mark request as approved
        await supabase
          .from('approval_requests')
          .update({
            status: 'approved',
            updated_at: new Date().toISOString(),
          })
          .eq('id', approvalRequestId);

        return { approved: true, completed: true };
      } else {
        // Move to next level
        const nextLevel = currentStep.level + 1;
        await supabase
          .from('approval_requests')
          .update({
            current_level: nextLevel,
            updated_at: new Date().toISOString(),
          })
          .eq('id', approvalRequestId);

        // Send notification to next approver
        await this.sendApprovalNotification(approvalRequestId, nextLevel);

        return { approved: true, completed: false };
      }
    } catch (error) {
      console.error('Error approving step:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to approve step',
        { error }
      );
    }
  }

  /**
   * Reject an approval request
   */
  async rejectApproval(
    approvalRequestId: string,
    approverId: string,
    reason: string
  ): Promise<void> {
    try {
      // Get current approval request
      const { data: request, error: requestError } = await supabase
        .from('approval_requests')
        .select('*, steps:approval_steps(*)')
        .eq('id', approvalRequestId)
        .single();

      if (requestError) throw requestError;
      if (!request) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Approval request not found');
      }

      // Find the current pending step for this approver
      const currentStep = (request.steps as ApprovalStep[]).find(
        (step) => step.approver_id === approverId && step.status === 'pending'
      );

      if (!currentStep) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'No pending approval step found for this user'
        );
      }

      // Update the step to rejected
      await supabase
        .from('approval_steps')
        .update({
          status: 'rejected',
          rejection_reason: reason,
          approved_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', currentStep.id);

      // Mark request as rejected
      await supabase
        .from('approval_requests')
        .update({
          status: 'rejected',
          updated_at: new Date().toISOString(),
        })
        .eq('id', approvalRequestId);

      // TODO: Send rejection notification
    } catch (error) {
      console.error('Error rejecting approval:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to reject approval',
        { error }
      );
    }
  }

  /**
   * Cancel an approval request
   */
  async cancelApprovalRequest(approvalRequestId: string): Promise<void> {
    try {
      await supabase
        .from('approval_requests')
        .update({
          status: 'cancelled',
          updated_at: new Date().toISOString(),
        })
        .eq('id', approvalRequestId);
    } catch (error) {
      console.error('Error cancelling approval request:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to cancel approval request',
        { error }
      );
    }
  }

  /**
   * Get approval history for an entity
   */
  async getApprovalHistory(
    entityType: string,
    entityId: string
  ): Promise<ApprovalRequestWithDetails[]> {
    try {
      const { data, error } = await supabase
        .from('approval_requests')
        .select(`
          *,
          workflow:approval_workflows(*),
          requested_by_user:profiles!approval_requests_requested_by_fkey(id, full_name, email),
          steps:approval_steps(
            *,
            approver:profiles(id, full_name, email)
          )
        `)
        .eq('entity_type', entityType)
        .eq('entity_id', entityId)
        .order('requested_at', { ascending: false });

      if (error) throw error;

      return data as ApprovalRequestWithDetails[];
    } catch (error) {
      console.error('Error fetching approval history:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch approval history',
        { error }
      );
    }
  }

  /**
   * Send approval notification (placeholder)
   * Requirement 20.1: Email notifications for approvers
   */
  private async sendApprovalNotification(
    approvalRequestId: string,
    level: number
  ): Promise<void> {
    try {
      // TODO: Implement email notification
      // This would integrate with an email service to notify the approver
      console.log(`Sending approval notification for request ${approvalRequestId}, level ${level}`);
    } catch (error) {
      console.error('Error sending approval notification:', error);
      // Don't throw error for notification failures
    }
  }

  /**
   * Create or update workflow configuration
   */
  async saveWorkflow(
    workflow: Omit<ApprovalWorkflow, 'id' | 'created_at' | 'updated_at'> & { id?: string }
  ): Promise<ApprovalWorkflow> {
    try {
      if (workflow.id) {
        // Update existing workflow
        const { data, error } = await supabase
          .from('approval_workflows')
          .update({ ...workflow, updated_at: new Date().toISOString() })
          .eq('id', workflow.id)
          .select()
          .single();

        if (error) throw error;
        return data as ApprovalWorkflow;
      } else {
        // Create new workflow
        const { data, error } = await supabase
          .from('approval_workflows')
          .insert(workflow)
          .select()
          .single();

        if (error) throw error;
        return data as ApprovalWorkflow;
      }
    } catch (error) {
      console.error('Error saving workflow:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to save workflow',
        { error }
      );
    }
  }
}

// Export singleton instance
export const workflowService = new WorkflowService();
