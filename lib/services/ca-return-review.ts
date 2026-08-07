// @ts-nocheck
/**
 * CA Return Review Service
 * 
 * Handles the workflow for CA partners to review, comment on, and approve
 * GST returns and other compliance filings submitted by clients.
 * 
 * Requirements: 6.4, 6.6
 */

import { createClient } from '@/lib/supabase';

export interface CorrectionRequest {
  field: string;
  current_value: any;
  issue: string;
  suggested_correction?: string;
  priority: 'low' | 'medium' | 'high';
}

export interface ReviewComment {
  section: string;
  comment: string;
  timestamp: string;
  ca_name: string;
}

export interface ReviewSubmission {
  task_id: string;
  action: 'approve' | 'request_corrections' | 'reject';
  ca_comments?: string;
  corrections?: CorrectionRequest[];
  rejection_reason?: string;
}

export interface NotificationPayload {
  client_id: string;
  ca_id: string;
  task_id: string;
  notification_type: 'correction_request' | 'approval' | 'rejection';
  message: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
}

export class CAReturnReviewService {
  private supabase;

  constructor() {
    this.supabase = createClient();
  }

  /**
   * Get filing task details for review
   */
  async getTaskForReview(taskId: string) {
    try {
      const { data: task, error } = await this.supabase
        .from('filing_tasks')
        .select(`
          *,
          client:profiles!client_id (
            id,
            full_name,
            email,
            company_name,
            gstin
          ),
          ca:ca_partners!ca_id (
            id,
            name,
            email
          )
        `)
        .eq('id', taskId)
        .single();

      if (error) throw error;

      return {
        success: true,
        task
      };
    } catch (error) {
      console.error('Error fetching task for review:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch task'
      };
    }
  }

  /**
   * Submit CA review with approval or correction requests
   */
  async submitReview(review: ReviewSubmission) {
    try {
      const { task_id, action, ca_comments, corrections, rejection_reason } = review;

      // Validate action
      if (!['approve', 'request_corrections', 'reject'].includes(action)) {
        throw new Error('Invalid review action');
      }

      // Get current task
      const { data: task, error: taskError } = await this.supabase
        .from('filing_tasks')
        .select('*, client:profiles!client_id(id, full_name, email)')
        .eq('id', task_id)
        .single();

      if (taskError) throw taskError;

      // Prepare update data
      const updateData: any = {
        ca_comments,
        ca_review_date: new Date().toISOString()
      };

      // Handle different actions
      switch (action) {
        case 'approve':
          updateData.status = 'approved';
          updateData.approval_date = new Date().toISOString();
          break;

        case 'request_corrections':
          if (!corrections || corrections.length === 0) {
            throw new Error('Corrections are required when requesting corrections');
          }
          updateData.status = 'draft'; // Send back to draft for corrections
          updateData.ca_requested_corrections = corrections;
          break;

        case 'reject':
          if (!rejection_reason) {
            throw new Error('Rejection reason is required');
          }
          updateData.status = 'rejected';
          updateData.ca_comments = `${ca_comments || ''}\n\nRejection Reason: ${rejection_reason}`.trim();
          break;
      }

      // Update task using the helper function
      const { error: updateError } = await this.supabase
        .rpc('update_filing_task_status', {
          p_task_id: task_id,
          p_new_status: updateData.status,
          p_ca_comments: updateData.ca_comments
        });

      if (updateError) throw updateError;

      // If there are corrections, update them separately
      if (action === 'request_corrections' && corrections) {
        const { error: correctionsError } = await this.supabase
          .from('filing_tasks')
          .update({ ca_requested_corrections: corrections })
          .eq('id', task_id);

        if (correctionsError) throw correctionsError;
      }

      // Send notification to client
      await this.sendClientNotification({
        client_id: task.client_id,
        ca_id: task.ca_id,
        task_id: task_id,
        notification_type: action === 'approve' ? 'approval' : 
                          action === 'reject' ? 'rejection' : 'correction_request',
        message: this.buildNotificationMessage(action, task, ca_comments),
        priority: action === 'reject' ? 'high' : 'normal'
      });

      // Log communication
      await this.logCommunication({
        client_id: task.client_id,
        ca_id: task.ca_id,
        filing_task_id: task_id,
        message_type: action === 'approve' ? 'approval' : 
                     action === 'reject' ? 'rejection' : 'correction_request',
        subject: `${task.return_type} - ${task.period} Review`,
        message: ca_comments || this.buildNotificationMessage(action, task, ca_comments),
        priority: action === 'reject' ? 'high' : 'normal'
      });

      return {
        success: true,
        message: `Review submitted successfully. Task status: ${updateData.status}`
      };
    } catch (error) {
      console.error('Error submitting review:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to submit review'
      };
    }
  }

  /**
   * Add a comment to a filing task
   */
  async addComment(taskId: string, comment: string, section?: string) {
    try {
      // Get current task
      const { data: task, error: taskError } = await this.supabase
        .from('filing_tasks')
        .select('ca_comments, ca_id')
        .eq('id', taskId)
        .single();

      if (taskError) throw taskError;

      // Get CA name
      const { data: ca, error: caError } = await this.supabase
        .from('ca_partners')
        .select('name')
        .eq('id', task.ca_id)
        .single();

      if (caError) throw caError;

      // Build new comment
      const timestamp = new Date().toISOString();
      const newComment = `[${timestamp}] ${ca.name}${section ? ` (${section})` : ''}: ${comment}`;

      // Append to existing comments
      const updatedComments = task.ca_comments 
        ? `${task.ca_comments}\n\n${newComment}`
        : newComment;

      // Update task
      const { error: updateError } = await this.supabase
        .from('filing_tasks')
        .update({ ca_comments: updatedComments })
        .eq('id', taskId);

      if (updateError) throw updateError;

      return {
        success: true,
        message: 'Comment added successfully'
      };
    } catch (error) {
      console.error('Error adding comment:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to add comment'
      };
    }
  }

  /**
   * Get correction requests for a task
   */
  async getCorrectionRequests(taskId: string) {
    try {
      const { data: task, error } = await this.supabase
        .from('filing_tasks')
        .select('ca_requested_corrections, status')
        .eq('id', taskId)
        .single();

      if (error) throw error;

      return {
        success: true,
        corrections: task.ca_requested_corrections || [],
        status: task.status
      };
    } catch (error) {
      console.error('Error fetching correction requests:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch corrections'
      };
    }
  }

  /**
   * Mark corrections as resolved
   */
  async markCorrectionsResolved(taskId: string, clientResponse: string) {
    try {
      const { error } = await this.supabase
        .from('filing_tasks')
        .update({
          ca_requested_corrections: null,
          client_response: clientResponse,
          status: 'under_review',
          submitted_to_ca_date: new Date().toISOString()
        })
        .eq('id', taskId);

      if (error) throw error;

      return {
        success: true,
        message: 'Corrections marked as resolved. Task resubmitted for review.'
      };
    } catch (error) {
      console.error('Error marking corrections resolved:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to mark corrections resolved'
      };
    }
  }

  /**
   * Get review history for a task
   */
  async getReviewHistory(taskId: string) {
    try {
      const { data: communications, error } = await this.supabase
        .from('ca_communications')
        .select(`
          *,
          sender:profiles!sender_id(full_name)
        `)
        .eq('filing_task_id', taskId)
        .order('created_at', { ascending: true });

      if (error) throw error;

      return {
        success: true,
        history: communications || []
      };
    } catch (error) {
      console.error('Error fetching review history:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch review history'
      };
    }
  }

  /**
   * Send notification to client
   */
  private async sendClientNotification(notification: NotificationPayload) {
    try {
      // This would integrate with your notification system
      // For now, we'll just log it
      console.log('Sending notification to client:', notification);

      // You could also insert into a notifications table
      // or send email/SMS/WhatsApp notification here

      return { success: true };
    } catch (error) {
      console.error('Error sending notification:', error);
      return { success: false };
    }
  }

  /**
   * Log communication between CA and client
   */
  private async logCommunication(communication: {
    client_id: string;
    ca_id: string;
    filing_task_id: string;
    message_type: string;
    subject: string;
    message: string;
    priority: string;
  }) {
    try {
      // Get current user (CA)
      const { data: { user } } = await this.supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const { error } = await this.supabase
        .from('ca_communications')
        .insert({
          client_id: communication.client_id,
          ca_id: communication.ca_id,
          filing_task_id: communication.filing_task_id,
          sender_type: 'ca',
          sender_id: user.id,
          message_type: communication.message_type,
          subject: communication.subject,
          message: communication.message,
          priority: communication.priority
        });

      if (error) throw error;

      return { success: true };
    } catch (error) {
      console.error('Error logging communication:', error);
      return { success: false };
    }
  }

  /**
   * Build notification message based on action
   */
  private buildNotificationMessage(
    action: string,
    task: any,
    comments?: string
  ): string {
    const client = task.client as any;
    const returnInfo = `${task.return_type} for ${task.period}`;

    switch (action) {
      case 'approve':
        return `Your ${returnInfo} has been approved by your CA and is ready for filing.${comments ? `\n\nCA Comments: ${comments}` : ''}`;

      case 'reject':
        return `Your ${returnInfo} has been rejected by your CA. Please review the comments and resubmit.${comments ? `\n\nCA Comments: ${comments}` : ''}`;

      case 'request_corrections':
        return `Your CA has requested corrections for ${returnInfo}. Please review the correction requests and resubmit.${comments ? `\n\nCA Comments: ${comments}` : ''}`;

      default:
        return `Your ${returnInfo} has been reviewed by your CA.`;
    }
  }

  /**
   * Get tasks pending review for a CA
   */
  async getPendingReviewTasks(caId: string, limit: number = 10) {
    try {
      const { data: tasks, error } = await this.supabase
        .from('filing_tasks')
        .select(`
          *,
          client:profiles!client_id(
            id,
            full_name,
            email,
            company_name
          )
        `)
        .eq('ca_id', caId)
        .eq('status', 'under_review')
        .order('submitted_to_ca_date', { ascending: true })
        .limit(limit);

      if (error) throw error;

      return {
        success: true,
        tasks: tasks || []
      };
    } catch (error) {
      console.error('Error fetching pending review tasks:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch tasks'
      };
    }
  }

  /**
   * Get review statistics for a CA
   */
  async getReviewStatistics(caId: string, startDate?: string, endDate?: string) {
    try {
      let query = this.supabase
        .from('filing_tasks')
        .select('status, ca_review_date, approval_date, submitted_to_ca_date')
        .eq('ca_id', caId);

      if (startDate) {
        query = query.gte('submitted_to_ca_date', startDate);
      }
      if (endDate) {
        query = query.lte('submitted_to_ca_date', endDate);
      }

      const { data: tasks, error } = await query;

      if (error) throw error;

      // Calculate statistics
      const stats = {
        total_reviewed: tasks?.length || 0,
        approved: tasks?.filter(t => t.status === 'approved' || t.status === 'filed').length || 0,
        rejected: tasks?.filter(t => t.status === 'rejected').length || 0,
        corrections_requested: tasks?.filter(t => t.status === 'draft' && t.ca_review_date).length || 0,
        average_review_time_hours: 0
      };

      // Calculate average review time
      const reviewedTasks = tasks?.filter(t => t.submitted_to_ca_date && t.ca_review_date) || [];
      if (reviewedTasks.length > 0) {
        const totalHours = reviewedTasks.reduce((sum, task) => {
          const submitted = new Date(task.submitted_to_ca_date).getTime();
          const reviewed = new Date(task.ca_review_date).getTime();
          return sum + (reviewed - submitted) / (1000 * 60 * 60);
        }, 0);
        stats.average_review_time_hours = totalHours / reviewedTasks.length;
      }

      return {
        success: true,
        statistics: stats
      };
    } catch (error) {
      console.error('Error fetching review statistics:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch statistics'
      };
    }
  }
}

// Export singleton instance
export const caReturnReviewService = new CAReturnReviewService();
