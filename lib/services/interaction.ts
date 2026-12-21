import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
/**
 * Interaction Service
 * 
 * Handles customer interaction management including calls, emails, meetings,
 * and notes. Provides timeline view and integration capabilities.
 * 
 * Requirements: 7.2, 7.6
 */

import { createClient as createSessionClient } from '@/lib/supabase';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createSessionClient();

export interface CustomerInteraction {
  id: string;
  customer_id: string;
  interaction_type: 'call' | 'email' | 'meeting' | 'note';
  subject: string;
  description?: string;
  interaction_date: string;
  duration_minutes?: number;
  outcome?: string;
  follow_up_required?: boolean;
  follow_up_date?: string;
  attendees?: string[];
  email_from?: string;
  email_to?: string[];
  email_cc?: string[];
  call_direction?: 'inbound' | 'outbound';
  call_status?: 'completed' | 'missed' | 'voicemail';
  meeting_location?: string;
  meeting_link?: string;
  created_by: string;
  created_by_name?: string;
  created_at: string;
  updated_at?: string;
}

export interface InteractionStats {
  total_interactions: number;
  calls: number;
  emails: number;
  meetings: number;
  notes: number;
  last_interaction_date?: string;
  next_follow_up_date?: string;
}

export interface InteractionFilters {
  customer_id?: string;
  interaction_type?: 'call' | 'email' | 'meeting' | 'note';
  date_from?: string;
  date_to?: string;
  created_by?: string;
  follow_up_required?: boolean;
  search?: string;
}

export class InteractionService {
  protected tableName = 'customer_interactions';

  /**
   * Get all interactions with filters
   * Requirement 7.2: Log sales activities in customer timeline
   */
  async getInteractions(
    companyId: string,
    filters?: InteractionFilters,
    limit: number = 100
  ): Promise<CustomerInteraction[]> {
    try {
      let query = supabase
        .from(this.tableName)
        .select(`
          *,
          customers!inner(company_id)
        `)
        .eq('customers.company_id', companyId)
        .order('interaction_date', { ascending: false })
        .limit(limit);

      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id);
      }

      if (filters?.interaction_type) {
        query = query.eq('interaction_type', filters.interaction_type);
      }

      if (filters?.date_from) {
        query = query.gte('interaction_date', filters.date_from);
      }

      if (filters?.date_to) {
        query = query.lte('interaction_date', filters.date_to);
      }

      if (filters?.created_by) {
        query = query.eq('created_by', filters.created_by);
      }

      if (filters?.follow_up_required !== undefined) {
        query = query.eq('follow_up_required', filters.follow_up_required);
      }

      if (filters?.search) {
        query = query.or(`subject.ilike.%${sanitizePostgRestFilterValue(filters.search)}%,description.ilike.%${sanitizePostgRestFilterValue(filters.search)}%`);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as CustomerInteraction[];
    } catch (error) {
      console.error('Error fetching interactions:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch interactions',
        { error }
      );
    }
  }

  /**
   * Get customer timeline
   * Requirement 7.2: Display customer timeline
   */
  async getCustomerTimeline(customerId: string, limit: number = 50): Promise<CustomerInteraction[]> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select('*')
        .eq('customer_id', customerId)
        .order('interaction_date', { ascending: false })
        .limit(limit);

      if (error) throw error;

      return data as CustomerInteraction[];
    } catch (error) {
      console.error('Error fetching customer timeline:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch customer timeline',
        { error }
      );
    }
  }

  /**
   * Get interaction by ID
   */
  async getInteractionById(id: string): Promise<CustomerInteraction | null> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as CustomerInteraction;
    } catch (error) {
      console.error('Error fetching interaction:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch interaction',
        { error }
      );
    }
  }

  /**
   * Log a call interaction
   * Requirement 7.6: Implement call logging
   */
  async logCall(request: {
    customer_id: string;
    subject: string;
    description?: string;
    interaction_date: string;
    duration_minutes?: number;
    call_direction: 'inbound' | 'outbound';
    call_status: 'completed' | 'missed' | 'voicemail';
    outcome?: string;
    follow_up_required?: boolean;
    follow_up_date?: string;
    created_by: string;
  }): Promise<CustomerInteraction> {
    try {
      const interactionData = {
        ...request,
        interaction_type: 'call' as const,
      };

      const { data, error } = await supabase
        .from(this.tableName)
        .insert(interactionData)
        .select()
        .single();

      if (error) throw error;

      return data as CustomerInteraction;
    } catch (error) {
      console.error('Error logging call:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to log call',
        { error }
      );
    }
  }

  /**
   * Log an email interaction
   * Requirement 7.6: Add email integration for logging
   */
  async logEmail(request: {
    customer_id: string;
    subject: string;
    description?: string;
    interaction_date: string;
    email_from: string;
    email_to: string[];
    email_cc?: string[];
    outcome?: string;
    follow_up_required?: boolean;
    follow_up_date?: string;
    created_by: string;
  }): Promise<CustomerInteraction> {
    try {
      const interactionData = {
        ...request,
        interaction_type: 'email' as const,
      };

      const { data, error } = await supabase
        .from(this.tableName)
        .insert(interactionData)
        .select()
        .single();

      if (error) throw error;

      return data as CustomerInteraction;
    } catch (error) {
      console.error('Error logging email:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to log email',
        { error }
      );
    }
  }

  /**
   * Schedule a meeting
   * Requirement 7.6: Create meeting scheduler
   */
  async scheduleMeeting(request: {
    customer_id: string;
    subject: string;
    description?: string;
    interaction_date: string;
    duration_minutes: number;
    meeting_location?: string;
    meeting_link?: string;
    attendees?: string[];
    outcome?: string;
    follow_up_required?: boolean;
    follow_up_date?: string;
    created_by: string;
  }): Promise<CustomerInteraction> {
    try {
      const interactionData = {
        ...request,
        interaction_type: 'meeting' as const,
      };

      const { data, error } = await supabase
        .from(this.tableName)
        .insert(interactionData)
        .select()
        .single();

      if (error) throw error;

      return data as CustomerInteraction;
    } catch (error) {
      console.error('Error scheduling meeting:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to schedule meeting',
        { error }
      );
    }
  }

  /**
   * Add a note
   * Requirement 7.2: Log customer interactions
   */
  async addNote(request: {
    customer_id: string;
    subject: string;
    description?: string;
    interaction_date: string;
    follow_up_required?: boolean;
    follow_up_date?: string;
    created_by: string;
  }): Promise<CustomerInteraction> {
    try {
      const interactionData = {
        ...request,
        interaction_type: 'note' as const,
      };

      const { data, error } = await supabase
        .from(this.tableName)
        .insert(interactionData)
        .select()
        .single();

      if (error) throw error;

      return data as CustomerInteraction;
    } catch (error) {
      console.error('Error adding note:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to add note',
        { error }
      );
    }
  }

  /**
   * Update an interaction
   */
  async updateInteraction(
    id: string,
    request: Partial<CustomerInteraction>
  ): Promise<CustomerInteraction> {
    try {
      const updateData: any = {
        ...request,
        updated_at: new Date().toISOString(),
      };

      // Remove fields that shouldn't be updated
      delete updateData.id;
      delete updateData.customer_id;
      delete updateData.created_at;
      delete updateData.created_by;

      const { data, error } = await supabase
        .from(this.tableName)
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data as CustomerInteraction;
    } catch (error) {
      console.error('Error updating interaction:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update interaction',
        { error }
      );
    }
  }

  /**
   * Delete an interaction
   */
  async deleteInteraction(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from(this.tableName)
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting interaction:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete interaction',
        { error }
      );
    }
  }

  /**
   * Get interaction statistics for a customer
   * Requirement 7.2: Customer timeline analytics
   */
  async getInteractionStats(customerId: string): Promise<InteractionStats> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select('interaction_type, interaction_date, follow_up_date, follow_up_required')
        .eq('customer_id', customerId);

      if (error) throw error;

      const stats: InteractionStats = {
        total_interactions: data?.length || 0,
        calls: 0,
        emails: 0,
        meetings: 0,
        notes: 0,
      };

      let lastInteractionDate: string | undefined = undefined;
      let nextFollowUpDate: string | undefined = undefined;

      data?.forEach((interaction: any) => {
        // Count by type
        if (interaction.interaction_type === 'call') stats.calls++;
        else if (interaction.interaction_type === 'email') stats.emails++;
        else if (interaction.interaction_type === 'meeting') stats.meetings++;
        else if (interaction.interaction_type === 'note') stats.notes++;

        // Track last interaction
        const interactionDate = new Date(interaction.interaction_date);
        const interactionDateStr = interactionDate.toISOString();
        if (!lastInteractionDate || interactionDateStr > lastInteractionDate) {
          lastInteractionDate = interactionDateStr;
        }

        // Track next follow-up
        if (interaction.follow_up_required && interaction.follow_up_date) {
          const followUpDate = new Date(interaction.follow_up_date);
          const followUpDateStr = followUpDate.toISOString();
          if (followUpDate > new Date() && (!nextFollowUpDate || followUpDateStr < nextFollowUpDate)) {
            nextFollowUpDate = followUpDateStr;
          }
        }
      });

      if (lastInteractionDate) {
        stats.last_interaction_date = lastInteractionDate;
      }

      if (nextFollowUpDate) {
        stats.next_follow_up_date = nextFollowUpDate;
      }

      return stats;
    } catch (error) {
      console.error('Error fetching interaction stats:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch interaction stats',
        { error }
      );
    }
  }

  /**
   * Get upcoming follow-ups
   */
  async getUpcomingFollowUps(
    companyId: string,
    daysAhead: number = 7
  ): Promise<CustomerInteraction[]> {
    try {
      const today = new Date();
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + daysAhead);

      const { data, error } = await supabase
        .from(this.tableName)
        .select(`
          *,
          customers!inner(company_id, name)
        `)
        .eq('customers.company_id', companyId)
        .eq('follow_up_required', true)
        .gte('follow_up_date', today.toISOString())
        .lte('follow_up_date', futureDate.toISOString())
        .order('follow_up_date', { ascending: true });

      if (error) throw error;

      return data as CustomerInteraction[];
    } catch (error) {
      console.error('Error fetching upcoming follow-ups:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch upcoming follow-ups',
        { error }
      );
    }
  }

  /**
   * Get overdue follow-ups
   */
  async getOverdueFollowUps(companyId: string): Promise<CustomerInteraction[]> {
    try {
      const today = new Date().toISOString();

      const { data, error } = await supabase
        .from(this.tableName)
        .select(`
          *,
          customers!inner(company_id, name)
        `)
        .eq('customers.company_id', companyId)
        .eq('follow_up_required', true)
        .lt('follow_up_date', today)
        .order('follow_up_date', { ascending: true });

      if (error) throw error;

      return data as CustomerInteraction[];
    } catch (error) {
      console.error('Error fetching overdue follow-ups:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch overdue follow-ups',
        { error }
      );
    }
  }
}

// Export singleton instance
export const interactionService = new InteractionService();
