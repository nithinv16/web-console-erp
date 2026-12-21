import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
/**
 * Support Service
 * 
 * Handles customer support ticket management including creation, assignment,
 * SLA tracking, escalation, and resolution.
 * 
 * Requirements: 7.8, 20.5
 */

import { createClient as createSessionClient } from '@/lib/supabase';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createSessionClient();

export interface SupportTicket {
  id: string;
  ticket_number: string;
  customer_id: string;
  company_id: string;
  subject: string;
  description: string;
  category?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'waiting_customer' | 'resolved' | 'closed' | 'cancelled';
  assigned_to?: string;
  assigned_to_name?: string;
  assigned_team?: string;
  sla_due_date?: string;
  sla_breached: boolean;
  first_response_at?: string;
  first_response_sla_minutes: number;
  resolution_sla_hours: number;
  escalation_level: number;
  escalated_at?: string;
  escalated_to?: string;
  escalation_reason?: string;
  resolved_at?: string;
  resolved_by?: string;
  resolution_notes?: string;
  customer_satisfaction_rating?: number;
  source: 'portal' | 'email' | 'phone' | 'chat' | 'web_form';
  created_by: string;
  created_by_name?: string;
  created_at: string;
  updated_at?: string;
  closed_at?: string;
  customer_name?: string;
}

export interface TicketComment {
  id: string;
  ticket_id: string;
  comment: string;
  is_internal: boolean;
  is_resolution: boolean;
  created_by: string;
  created_by_name?: string;
  created_at: string;
  updated_at?: string;
}

export interface TicketAttachment {
  id: string;
  ticket_id: string;
  file_name: string;
  file_path: string;
  file_size?: number;
  file_type?: string;
  uploaded_by: string;
  uploaded_at: string;
}

export interface TicketHistory {
  id: string;
  ticket_id: string;
  field_name: string;
  old_value?: string;
  new_value?: string;
  changed_by: string;
  changed_by_name?: string;
  changed_at: string;
}

export interface SLAConfiguration {
  id: string;
  company_id: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  first_response_minutes: number;
  resolution_hours: number;
  escalation_hours?: number;
  is_active: boolean;
}

export interface EscalationRule {
  id: string;
  company_id: string;
  name: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  hours_before_escalation: number;
  escalate_to_user_id?: string;
  escalate_to_team?: string;
  notification_template?: string;
  is_active: boolean;
}

export interface TicketStats {
  total_tickets: number;
  open_tickets: number;
  in_progress_tickets: number;
  resolved_tickets: number;
  closed_tickets: number;
  sla_breached_tickets: number;
  avg_resolution_time_hours: number;
  avg_first_response_minutes: number;
}

export interface TicketFilters {
  status?: string;
  priority?: string;
  assigned_to?: string;
  customer_id?: string;
  category?: string;
  sla_breached?: boolean;
  date_from?: string;
  date_to?: string;
  search?: string;
}

export class SupportService {
  protected ticketsTable = 'support_tickets';
  protected commentsTable = 'ticket_comments';
  protected attachmentsTable = 'ticket_attachments';
  protected historyTable = 'ticket_history';
  protected slaConfigTable = 'sla_configurations';
  protected escalationRulesTable = 'escalation_rules';

  /**
   * Get all tickets with filters
   * Requirement 7.8: Customer support ticket tracking
   */
  async getTickets(
    companyId: string,
    filters?: TicketFilters,
    limit: number = 100
  ): Promise<SupportTicket[]> {
    try {
      let query = supabase
        .from(this.ticketsTable)
        .select(`
          *,
          customers!inner(name),
          assigned_to_profile:profiles!support_tickets_assigned_to_fkey(id, email),
          created_by_profile:profiles!support_tickets_created_by_fkey(id, email)
        `)
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.priority) {
        query = query.eq('priority', filters.priority);
      }

      if (filters?.assigned_to) {
        query = query.eq('assigned_to', filters.assigned_to);
      }

      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id);
      }

      if (filters?.category) {
        query = query.eq('category', filters.category);
      }

      if (filters?.sla_breached !== undefined) {
        query = query.eq('sla_breached', filters.sla_breached);
      }

      if (filters?.date_from) {
        query = query.gte('created_at', filters.date_from);
      }

      if (filters?.date_to) {
        query = query.lte('created_at', filters.date_to);
      }

      if (filters?.search) {
        query = query.or(`ticket_number.ilike.%${sanitizePostgRestFilterValue(filters.search)}%,subject.ilike.%${sanitizePostgRestFilterValue(filters.search)}%,description.ilike.%${sanitizePostgRestFilterValue(filters.search)}%`);
      }

      const { data, error } = await query;

      if (error) throw error;

      return (data as any[]).map(ticket => ({
        ...ticket,
        customer_name: ticket.customers?.name,
        assigned_to_name: ticket.assigned_to_profile?.email,
        created_by_name: ticket.created_by_profile?.email,
      })) as SupportTicket[];
    } catch (error) {
      console.error('Error fetching tickets:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch tickets',
        { error }
      );
    }
  }

  /**
   * Get ticket by ID
   */
  async getTicketById(id: string): Promise<SupportTicket | null> {
    try {
      const { data, error } = await supabase
        .from(this.ticketsTable)
        .select(`
          *,
          customers(name, email, phone),
          assigned_to_profile:profiles!support_tickets_assigned_to_fkey(id, email),
          created_by_profile:profiles!support_tickets_created_by_fkey(id, email),
          resolved_by_profile:profiles!support_tickets_resolved_by_fkey(id, email)
        `)
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return {
        ...data,
        customer_name: (data as any).customers?.name,
        assigned_to_name: (data as any).assigned_to_profile?.email,
        created_by_name: (data as any).created_by_profile?.email,
      } as SupportTicket;
    } catch (error) {
      console.error('Error fetching ticket:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch ticket',
        { error }
      );
    }
  }

  /**
   * Create a new support ticket
   * Requirement 7.8: Add customer portal for ticket submission
   */
  async createTicket(request: {
    customer_id: string;
    company_id: string;
    subject: string;
    description: string;
    category?: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    source?: 'portal' | 'email' | 'phone' | 'chat' | 'web_form';
    created_by: string;
  }): Promise<SupportTicket> {
    try {
      // Generate ticket number
      const { data: ticketNumberData, error: ticketNumberError } = await supabase
        .rpc('generate_ticket_number', { p_company_id: request.company_id });

      if (ticketNumberError) throw ticketNumberError;

      const ticketData = {
        ...request,
        ticket_number: ticketNumberData,
        priority: request.priority || 'medium',
        source: request.source || 'portal',
        status: 'open',
      };

      const { data, error } = await supabase
        .from(this.ticketsTable)
        .insert(ticketData)
        .select()
        .single();

      if (error) throw error;

      return data as SupportTicket;
    } catch (error) {
      console.error('Error creating ticket:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create ticket',
        { error }
      );
    }
  }

  /**
   * Update a ticket
   */
  async updateTicket(
    id: string,
    request: Partial<SupportTicket>
  ): Promise<SupportTicket> {
    try {
      const updateData: any = {
        ...request,
        updated_at: new Date().toISOString(),
      };

      // Remove fields that shouldn't be updated
      delete updateData.id;
      delete updateData.ticket_number;
      delete updateData.company_id;
      delete updateData.created_at;
      delete updateData.created_by;

      // If resolving, set resolved_at
      if (request.status === 'resolved' && !updateData.resolved_at) {
        updateData.resolved_at = new Date().toISOString();
      }

      // If closing, set closed_at
      if (request.status === 'closed' && !updateData.closed_at) {
        updateData.closed_at = new Date().toISOString();
      }

      const { data, error } = await supabase
        .from(this.ticketsTable)
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data as SupportTicket;
    } catch (error) {
      console.error('Error updating ticket:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update ticket',
        { error }
      );
    }
  }

  /**
   * Assign ticket to user
   * Requirement 7.8: Add ticket assignment and routing
   */
  async assignTicket(
    ticketId: string,
    assignedTo: string,
    assignedTeam?: string
  ): Promise<SupportTicket> {
    try {
      const updateData: any = {
        assigned_to: assignedTo,
        assigned_team: assignedTeam,
        status: 'in_progress',
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from(this.ticketsTable)
        .update(updateData)
        .eq('id', ticketId)
        .select()
        .single();

      if (error) throw error;

      return data as SupportTicket;
    } catch (error) {
      console.error('Error assigning ticket:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to assign ticket',
        { error }
      );
    }
  }

  /**
   * Escalate ticket
   * Requirement 7.8: Create ticket escalation rules
   */
  async escalateTicket(
    ticketId: string,
    escalatedTo: string,
    escalationReason: string
  ): Promise<void> {
    try {
      const { error } = await supabase
        .rpc('escalate_ticket', {
          p_ticket_id: ticketId,
          p_escalated_to: escalatedTo,
          p_escalation_reason: escalationReason,
        });

      if (error) throw error;
    } catch (error) {
      console.error('Error escalating ticket:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to escalate ticket',
        { error }
      );
    }
  }

  /**
   * Resolve ticket
   */
  async resolveTicket(
    ticketId: string,
    resolutionNotes: string,
    resolvedBy: string
  ): Promise<SupportTicket> {
    try {
      const updateData = {
        status: 'resolved',
        resolved_at: new Date().toISOString(),
        resolved_by: resolvedBy,
        resolution_notes: resolutionNotes,
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from(this.ticketsTable)
        .update(updateData)
        .eq('id', ticketId)
        .select()
        .single();

      if (error) throw error;

      // Add resolution comment
      await this.addComment({
        ticket_id: ticketId,
        comment: resolutionNotes,
        is_internal: false,
        is_resolution: true,
        created_by: resolvedBy,
      });

      return data as SupportTicket;
    } catch (error) {
      console.error('Error resolving ticket:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to resolve ticket',
        { error }
      );
    }
  }

  /**
   * Close ticket
   */
  async closeTicket(ticketId: string): Promise<SupportTicket> {
    try {
      const updateData = {
        status: 'closed',
        closed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from(this.ticketsTable)
        .update(updateData)
        .eq('id', ticketId)
        .select()
        .single();

      if (error) throw error;

      return data as SupportTicket;
    } catch (error) {
      console.error('Error closing ticket:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to close ticket',
        { error }
      );
    }
  }

  /**
   * Get ticket comments
   */
  async getComments(ticketId: string): Promise<TicketComment[]> {
    try {
      const { data, error } = await supabase
        .from(this.commentsTable)
        .select(`
          *,
          profiles!ticket_comments_created_by_fkey(email)
        `)
        .eq('ticket_id', ticketId)
        .order('created_at', { ascending: true });

      if (error) throw error;

      return (data as any[]).map(comment => ({
        ...comment,
        created_by_name: comment.profiles?.email,
      })) as TicketComment[];
    } catch (error) {
      console.error('Error fetching comments:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch comments',
        { error }
      );
    }
  }

  /**
   * Add comment to ticket
   */
  async addComment(request: {
    ticket_id: string;
    comment: string;
    is_internal?: boolean;
    is_resolution?: boolean;
    created_by: string;
  }): Promise<TicketComment> {
    try {
      const commentData = {
        ...request,
        is_internal: request.is_internal || false,
        is_resolution: request.is_resolution || false,
      };

      const { data, error } = await supabase
        .from(this.commentsTable)
        .insert(commentData)
        .select()
        .single();

      if (error) throw error;

      // Update first_response_at if this is the first response
      if (!request.is_internal) {
        const ticket = await this.getTicketById(request.ticket_id);
        if (ticket && !ticket.first_response_at) {
          await supabase
            .from(this.ticketsTable)
            .update({ first_response_at: new Date().toISOString() })
            .eq('id', request.ticket_id);
        }
      }

      return data as TicketComment;
    } catch (error) {
      console.error('Error adding comment:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to add comment',
        { error }
      );
    }
  }

  /**
   * Get ticket history
   */
  async getHistory(ticketId: string): Promise<TicketHistory[]> {
    try {
      const { data, error } = await supabase
        .from(this.historyTable)
        .select(`
          *,
          profiles!ticket_history_changed_by_fkey(email)
        `)
        .eq('ticket_id', ticketId)
        .order('changed_at', { ascending: false });

      if (error) throw error;

      return (data as any[]).map(history => ({
        ...history,
        changed_by_name: history.profiles?.email,
      })) as TicketHistory[];
    } catch (error) {
      console.error('Error fetching history:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch history',
        { error }
      );
    }
  }

  /**
   * Get ticket statistics
   * Requirement 20.5: SLA tracking
   */
  async getTicketStats(companyId: string): Promise<TicketStats> {
    try {
      const { data, error } = await supabase
        .rpc('get_ticket_stats', { p_company_id: companyId });

      if (error) throw error;

      return data[0] as TicketStats;
    } catch (error) {
      console.error('Error fetching ticket stats:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch ticket stats',
        { error }
      );
    }
  }

  /**
   * Get tickets due for escalation
   * Requirement 7.8: Create ticket escalation rules
   */
  async getTicketsForEscalation(companyId: string): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .rpc('get_tickets_for_escalation', { p_company_id: companyId });

      if (error) throw error;

      return data || [];
    } catch (error) {
      console.error('Error fetching tickets for escalation:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch tickets for escalation',
        { error }
      );
    }
  }

  /**
   * Get SLA configurations
   */
  async getSLAConfigurations(companyId: string): Promise<SLAConfiguration[]> {
    try {
      const { data, error } = await supabase
        .from(this.slaConfigTable)
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('priority', { ascending: false });

      if (error) throw error;

      return data as SLAConfiguration[];
    } catch (error) {
      console.error('Error fetching SLA configurations:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch SLA configurations',
        { error }
      );
    }
  }

  /**
   * Create or update SLA configuration
   */
  async upsertSLAConfiguration(config: Omit<SLAConfiguration, 'id'>): Promise<SLAConfiguration> {
    try {
      const { data, error } = await supabase
        .from(this.slaConfigTable)
        .upsert(config, {
          onConflict: 'company_id,priority',
        })
        .select()
        .single();

      if (error) throw error;

      return data as SLAConfiguration;
    } catch (error) {
      console.error('Error upserting SLA configuration:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to save SLA configuration',
        { error }
      );
    }
  }

  /**
   * Get escalation rules
   */
  async getEscalationRules(companyId: string): Promise<EscalationRule[]> {
    try {
      const { data, error } = await supabase
        .from(this.escalationRulesTable)
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('hours_before_escalation', { ascending: true });

      if (error) throw error;

      return data as EscalationRule[];
    } catch (error) {
      console.error('Error fetching escalation rules:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch escalation rules',
        { error }
      );
    }
  }

  /**
   * Create escalation rule
   */
  async createEscalationRule(rule: Omit<EscalationRule, 'id' | 'created_at' | 'updated_at'>): Promise<EscalationRule> {
    try {
      const { data, error } = await supabase
        .from(this.escalationRulesTable)
        .insert(rule)
        .select()
        .single();

      if (error) throw error;

      return data as EscalationRule;
    } catch (error) {
      console.error('Error creating escalation rule:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create escalation rule',
        { error }
      );
    }
  }

  /**
   * Update escalation rule
   */
  async updateEscalationRule(id: string, rule: Partial<EscalationRule>): Promise<EscalationRule> {
    try {
      const { data, error } = await supabase
        .from(this.escalationRulesTable)
        .update(rule)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data as EscalationRule;
    } catch (error) {
      console.error('Error updating escalation rule:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update escalation rule',
        { error }
      );
    }
  }

  /**
   * Delete escalation rule
   */
  async deleteEscalationRule(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from(this.escalationRulesTable)
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting escalation rule:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete escalation rule',
        { error }
      );
    }
  }
}

// Export singleton instance
export const supportService = new SupportService();

