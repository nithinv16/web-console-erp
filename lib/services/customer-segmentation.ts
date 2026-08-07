// @ts-nocheck
/**
 * Customer Segmentation Service
 * 
 * Handles customer segmentation including RFM analysis, custom segments,
 * and targeted marketing campaigns.
 * 
 * Requirements: 7.7 - Customer segmentation by revenue, region, and product preferences
 * Task 52: Customer Segmentation
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// =====================================================================================
// INTERFACES
// =====================================================================================

export interface CustomerSegment {
  id: string;
  company_id: string;
  segment_name: string;
  segment_type: 'rfm' | 'custom' | 'revenue' | 'region' | 'product';
  description?: string;
  criteria: Record<string, any>;
  
  // RFM score ranges
  rfm_recency_min?: number;
  rfm_recency_max?: number;
  rfm_frequency_min?: number;
  rfm_frequency_max?: number;
  rfm_monetary_min?: number;
  rfm_monetary_max?: number;
  
  // Segment metrics
  customer_count: number;
  total_revenue: number;
  average_order_value: number;
  last_calculated_at?: string;
  
  is_active: boolean;
  is_system_segment: boolean;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface CustomerSegmentMember {
  id: string;
  segment_id: string;
  customer_id: string;
  
  // RFM scores
  rfm_recency_score?: number;
  rfm_frequency_score?: number;
  rfm_monetary_score?: number;
  rfm_score?: string;
  
  // Customer metrics
  last_order_date?: string;
  days_since_last_order?: number;
  total_orders: number;
  total_revenue: number;
  average_order_value: number;
  
  added_at: string;
  calculated_at: string;
}

export interface RFMAnalysis {
  customer_id: string;
  customer_name: string;
  recency_score: number;
  frequency_score: number;
  monetary_score: number;
  rfm_score: string;
  segment_label: string;
  last_order_date?: string;
  days_since_last_order: number;
  total_orders: number;
  total_revenue: number;
  average_order_value: number;
}

export interface MarketingCampaign {
  id: string;
  company_id: string;
  campaign_name: string;
  campaign_type: 'email' | 'sms' | 'notification' | 'discount';
  description?: string;
  
  // Targeting
  target_segment_ids: string[];
  
  // Content
  subject?: string;
  message?: string;
  
  // Offer details
  discount_type?: 'percentage' | 'fixed' | 'free_shipping';
  discount_value?: number;
  offer_code?: string;
  
  // Schedule
  start_date?: string;
  end_date?: string;
  
  // Status and metrics
  status: 'draft' | 'scheduled' | 'active' | 'completed' | 'cancelled';
  target_customer_count: number;
  sent_count: number;
  opened_count: number;
  clicked_count: number;
  converted_count: number;
  revenue_generated: number;
  
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface CampaignRecipient {
  id: string;
  campaign_id: string;
  customer_id: string;
  
  sent_at?: string;
  delivered_at?: string;
  opened_at?: string;
  clicked_at?: string;
  
  converted: boolean;
  conversion_date?: string;
  conversion_value?: number;
  order_id?: string;
  
  delivery_status: 'pending' | 'sent' | 'delivered' | 'failed' | 'bounced';
  delivery_error?: string;
  
  created_at: string;
}

export interface SegmentCriteria {
  // Revenue criteria
  min_revenue?: number;
  max_revenue?: number;
  
  // Order criteria
  min_orders?: number;
  max_orders?: number;
  
  // Recency criteria
  max_days_since_order?: number;
  
  // Geographic criteria
  territories?: string[];
  states?: string[];
  cities?: string[];
  
  // Customer type criteria
  customer_types?: string[];
  
  // Tags
  tags?: string[];
  
  // Custom fields
  [key: string]: any;
}

// =====================================================================================
// SERVICE CLASS
// =====================================================================================

export class CustomerSegmentationService {
  /**
   * Calculate RFM scores for all customers in a company
   * Requirement 7.7: RFM (Recency, Frequency, Monetary) analysis
   */
  async calculateRFMScores(companyId: string): Promise<RFMAnalysis[]> {
    try {
      // Call the database function to calculate RFM scores
      const { data, error } = await supabase
        .rpc('calculate_rfm_scores', { p_company_id: companyId });

      if (error) throw error;

      // Get customer names
      const customerIds = data.map((d: any) => d.customer_id);
      const { data: customers, error: customersError } = await supabase
        .from('customers')
        .select('id, name')
        .in('id', customerIds);

      if (customersError) throw customersError;

      const customerMap = new Map(customers?.map(c => [c.id, c.name]) || []);

      // Map to RFMAnalysis with segment labels
      return data.map((row: any) => ({
        customer_id: row.customer_id,
        customer_name: customerMap.get(row.customer_id) || 'Unknown',
        recency_score: row.recency_score,
        frequency_score: row.frequency_score,
        monetary_score: row.monetary_score,
        rfm_score: row.rfm_score,
        segment_label: this.getRFMSegmentLabel(row.rfm_score),
        last_order_date: row.last_order_date,
        days_since_last_order: row.days_since_last_order,
        total_orders: row.total_orders,
        total_revenue: parseFloat(row.total_revenue),
        average_order_value: row.total_orders > 0 
          ? parseFloat(row.total_revenue) / row.total_orders 
          : 0,
      }));
    } catch (error) {
      console.error('Error calculating RFM scores:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to calculate RFM scores',
        { error }
      );
    }
  }

  /**
   * Get segment label based on RFM score
   */
  private getRFMSegmentLabel(rfmScore: string): string {
    const [r, f, m] = rfmScore.split('').map(Number);
    
    // Champions: High value, frequent buyers, recent purchases
    if (r >= 4 && f >= 4 && m >= 4) return 'Champions';
    
    // Loyal Customers: Frequent buyers, good value
    if (f >= 4 && m >= 4) return 'Loyal Customers';
    
    // Potential Loyalists: Recent customers with good frequency
    if (r >= 4 && f >= 3) return 'Potential Loyalists';
    
    // Recent Customers: Bought recently but not frequently
    if (r >= 4 && f <= 2) return 'Recent Customers';
    
    // Promising: Recent buyers with potential
    if (r >= 3 && f <= 2 && m <= 2) return 'Promising';
    
    // Need Attention: Above average recency, frequency, and monetary
    if (r >= 3 && f >= 3 && m >= 3) return 'Need Attention';
    
    // About to Sleep: Below average recency, good frequency and monetary
    if (r <= 2 && f >= 3 && m >= 3) return 'About to Sleep';
    
    // At Risk: Spent big money, purchased often but long time ago
    if (r <= 2 && f >= 4 && m >= 4) return 'At Risk';
    
    // Cannot Lose Them: Made big purchases and often, but long time ago
    if (r <= 1 && f >= 4 && m >= 4) return 'Cannot Lose Them';
    
    // Hibernating: Last purchase long ago, low frequency and monetary
    if (r <= 2 && f <= 2 && m <= 2) return 'Hibernating';
    
    // Lost: Lowest recency, frequency, and monetary scores
    if (r <= 1 && f <= 1) return 'Lost';
    
    return 'Others';
  }

  /**
   * Create or update RFM segments based on calculated scores
   */
  async syncRFMSegments(companyId: string, userId: string): Promise<void> {
    try {
      // Calculate RFM scores
      const rfmAnalysis = await this.calculateRFMScores(companyId);

      // Group customers by segment label
      const segmentGroups = new Map<string, RFMAnalysis[]>();
      rfmAnalysis.forEach(analysis => {
        const label = analysis.segment_label;
        if (!segmentGroups.has(label)) {
          segmentGroups.set(label, []);
        }
        segmentGroups.get(label)!.push(analysis);
      });

      // Create or update segments
      const segmentEntries = Array.from(segmentGroups.entries());
      for (const [label, customers] of segmentEntries) {
        // Check if segment exists
        const { data: existingSegment } = await supabase
          .from('customer_segments')
          .select('id')
          .eq('company_id', companyId)
          .eq('segment_name', label)
          .eq('segment_type', 'rfm')
          .single();

        let segmentId: string;

        if (existingSegment) {
          segmentId = existingSegment.id;
          
          // Delete existing members
          await supabase
            .from('customer_segment_members')
            .delete()
            .eq('segment_id', segmentId);
        } else {
          // Create new segment
          const { data: newSegment, error: createError } = await supabase
            .from('customer_segments')
            .insert({
              company_id: companyId,
              segment_name: label,
              segment_type: 'rfm',
              description: this.getRFMSegmentDescription(label),
              criteria: {},
              is_system_segment: true,
              created_by: userId,
            })
            .select()
            .single();

          if (createError) throw createError;
          segmentId = newSegment.id;
        }

        // Insert segment members
        const members = customers.map(customer => ({
          segment_id: segmentId,
          customer_id: customer.customer_id,
          rfm_recency_score: customer.recency_score,
          rfm_frequency_score: customer.frequency_score,
          rfm_monetary_score: customer.monetary_score,
          rfm_score: customer.rfm_score,
          last_order_date: customer.last_order_date,
          days_since_last_order: customer.days_since_last_order,
          total_orders: customer.total_orders,
          total_revenue: customer.total_revenue,
          average_order_value: customer.average_order_value,
        }));

        if (members.length > 0) {
          const { error: insertError } = await supabase
            .from('customer_segment_members')
            .insert(members);

          if (insertError) throw insertError;
        }
      }
    } catch (error) {
      console.error('Error syncing RFM segments:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to sync RFM segments',
        { error }
      );
    }
  }

  /**
   * Get description for RFM segment
   */
  private getRFMSegmentDescription(label: string): string {
    const descriptions: Record<string, string> = {
      'Champions': 'Your best customers who bought recently, buy often and spend the most',
      'Loyal Customers': 'Customers who buy regularly and spend good amounts',
      'Potential Loyalists': 'Recent customers with potential to become loyal',
      'Recent Customers': 'Bought recently but not frequently yet',
      'Promising': 'Recent shoppers with average frequency and spending',
      'Need Attention': 'Above average customers who haven\'t purchased recently',
      'About to Sleep': 'Below average recency but good frequency and monetary',
      'At Risk': 'Spent big and purchased often but long time ago',
      'Cannot Lose Them': 'Made big purchases and often but long time ago',
      'Hibernating': 'Last purchase was long ago with low frequency and spending',
      'Lost': 'Lowest recency, frequency and monetary scores',
      'Others': 'Customers that don\'t fit other segments',
    };
    return descriptions[label] || '';
  }

  /**
   * Get all segments for a company
   */
  async getSegments(companyId: string, filters?: {
    segment_type?: string;
    is_active?: boolean;
  }): Promise<CustomerSegment[]> {
    try {
      let query = supabase
        .from('customer_segments')
        .select('*')
        .eq('company_id', companyId)
        .order('segment_name', { ascending: true });

      if (filters?.segment_type) {
        query = query.eq('segment_type', filters.segment_type);
      }

      if (filters?.is_active !== undefined) {
        query = query.eq('is_active', filters.is_active);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as CustomerSegment[];
    } catch (error) {
      console.error('Error fetching segments:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch segments',
        { error }
      );
    }
  }

  /**
   * Get segment by ID
   */
  async getSegmentById(id: string): Promise<CustomerSegment | null> {
    try {
      const { data, error } = await supabase
        .from('customer_segments')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as CustomerSegment;
    } catch (error) {
      console.error('Error fetching segment:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch segment',
        { error }
      );
    }
  }

  /**
   * Create a custom segment
   */
  async createCustomSegment(
    companyId: string,
    userId: string,
    segmentData: {
      segment_name: string;
      description?: string;
      criteria: SegmentCriteria;
    }
  ): Promise<CustomerSegment> {
    try {
      const { data, error } = await supabase
        .from('customer_segments')
        .insert({
          company_id: companyId,
          segment_name: segmentData.segment_name,
          segment_type: 'custom',
          description: segmentData.description,
          criteria: segmentData.criteria,
          is_system_segment: false,
          created_by: userId,
        })
        .select()
        .single();

      if (error) throw error;

      // Calculate and add members based on criteria
      await this.recalculateSegmentMembers(data.id, companyId, segmentData.criteria);

      return data as CustomerSegment;
    } catch (error) {
      console.error('Error creating custom segment:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create custom segment',
        { error }
      );
    }
  }

  /**
   * Update a custom segment
   */
  async updateSegment(
    id: string,
    updates: Partial<CustomerSegment>
  ): Promise<CustomerSegment> {
    try {
      const updateData: any = {
        ...updates,
        updated_at: new Date().toISOString(),
      };

      // Remove fields that shouldn't be updated
      delete updateData.id;
      delete updateData.company_id;
      delete updateData.created_at;
      delete updateData.is_system_segment;

      const { data, error } = await supabase
        .from('customer_segments')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      // If criteria changed, recalculate members
      if (updates.criteria) {
        const segment = await this.getSegmentById(id);
        if (segment) {
          await this.recalculateSegmentMembers(id, segment.company_id, updates.criteria);
        }
      }

      return data as CustomerSegment;
    } catch (error) {
      console.error('Error updating segment:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update segment',
        { error }
      );
    }
  }

  /**
   * Delete a segment
   */
  async deleteSegment(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('customer_segments')
        .delete()
        .eq('id', id)
        .eq('is_system_segment', false); // Only allow deleting custom segments

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting segment:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete segment',
        { error }
      );
    }
  }

  /**
   * Recalculate segment members based on criteria
   */
  private async recalculateSegmentMembers(
    segmentId: string,
    companyId: string,
    criteria: SegmentCriteria
  ): Promise<void> {
    try {
      // Delete existing members
      await supabase
        .from('customer_segment_members')
        .delete()
        .eq('segment_id', segmentId);

      // Build query based on criteria
      let query = supabase
        .from('customers')
        .select(`
          id,
          sales_orders (
            total_amount,
            order_date,
            status
          )
        `)
        .eq('company_id', companyId)
        .eq('status', 'active');

      // Apply geographic filters
      if (criteria.territories && criteria.territories.length > 0) {
        query = query.in('territory', criteria.territories);
      }

      if (criteria.customer_types && criteria.customer_types.length > 0) {
        query = query.in('customer_type', criteria.customer_types);
      }

      const { data: customers, error } = await query;

      if (error) throw error;

      // Filter customers based on revenue and order criteria
      const matchingCustomers = customers?.filter((customer) => {
        const orders = (customer as any).sales_orders?.filter((o: any) => o.status !== 'cancelled') || [];
        const totalRevenue = orders.reduce((sum: number, o: any) => sum + (o.total_amount || 0), 0);
        const totalOrders = orders.length;
        
        // Check revenue criteria
        if (criteria.min_revenue && totalRevenue < criteria.min_revenue) return false;
        if (criteria.max_revenue && totalRevenue > criteria.max_revenue) return false;
        
        // Check order count criteria
        if (criteria.min_orders && totalOrders < criteria.min_orders) return false;
        if (criteria.max_orders && totalOrders > criteria.max_orders) return false;
        
        // Check recency criteria
        if (criteria.max_days_since_order && orders.length > 0) {
          const lastOrderDate = new Date(Math.max(...orders.map((o: any) => new Date(o.order_date).getTime())));
          const daysSince = Math.floor((Date.now() - lastOrderDate.getTime()) / (1000 * 60 * 60 * 24));
          if (daysSince > criteria.max_days_since_order) return false;
        }
        
        return true;
      }) || [];

      // Insert segment members
      if (matchingCustomers.length > 0) {
        const members = matchingCustomers.map((customer: any) => {
          const orders = customer.sales_orders?.filter((o: any) => o.status !== 'cancelled') || [];
          const totalRevenue = orders.reduce((sum: number, o: any) => sum + (o.total_amount || 0), 0);
          const totalOrders = orders.length;
          const lastOrderDate = orders.length > 0 
            ? new Date(Math.max(...orders.map((o: any) => new Date(o.order_date).getTime())))
            : null;
          const daysSince = lastOrderDate 
            ? Math.floor((Date.now() - lastOrderDate.getTime()) / (1000 * 60 * 60 * 24))
            : null;

          return {
            segment_id: segmentId,
            customer_id: customer.id,
            last_order_date: lastOrderDate?.toISOString(),
            days_since_last_order: daysSince,
            total_orders: totalOrders,
            total_revenue: totalRevenue,
            average_order_value: totalOrders > 0 ? totalRevenue / totalOrders : 0,
          };
        });

        const { error: insertError } = await supabase
          .from('customer_segment_members')
          .insert(members);

        if (insertError) throw insertError;
      }
    } catch (error) {
      console.error('Error recalculating segment members:', error);
      throw error;
    }
  }

  /**
   * Get customers in a segment
   */
  async getSegmentCustomers(segmentId: string): Promise<CustomerSegmentMember[]> {
    try {
      const { data, error } = await supabase
        .from('customer_segment_members')
        .select('*')
        .eq('segment_id', segmentId)
        .order('total_revenue', { ascending: false });

      if (error) throw error;

      return data as CustomerSegmentMember[];
    } catch (error) {
      console.error('Error fetching segment customers:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch segment customers',
        { error }
      );
    }
  }

  /**
   * Create a marketing campaign
   */
  async createCampaign(
    companyId: string,
    userId: string,
    campaignData: Omit<MarketingCampaign, 'id' | 'created_at' | 'updated_at' | 'target_customer_count' | 'sent_count' | 'opened_count' | 'clicked_count' | 'converted_count' | 'revenue_generated'>
  ): Promise<MarketingCampaign> {
    try {
      // Calculate target customer count
      let targetCount = 0;
      for (const segmentId of campaignData.target_segment_ids) {
        const { count, error } = await supabase
          .from('customer_segment_members')
          .select('*', { count: 'exact', head: true })
          .eq('segment_id', segmentId);

        if (error) throw error;
        targetCount += count || 0;
      }

      const { data, error } = await supabase
        .from('marketing_campaigns')
        .insert({
          ...campaignData,
          company_id: companyId,
          target_customer_count: targetCount,
          created_by: userId,
        })
        .select()
        .single();

      if (error) throw error;

      return data as MarketingCampaign;
    } catch (error) {
      console.error('Error creating campaign:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create campaign',
        { error }
      );
    }
  }

  /**
   * Get all campaigns for a company
   */
  async getCampaigns(companyId: string, filters?: {
    status?: string;
  }): Promise<MarketingCampaign[]> {
    try {
      let query = supabase
        .from('marketing_campaigns')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as MarketingCampaign[];
    } catch (error) {
      console.error('Error fetching campaigns:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch campaigns',
        { error }
      );
    }
  }

  /**
   * Get campaign by ID
   */
  async getCampaignById(id: string): Promise<MarketingCampaign | null> {
    try {
      const { data, error } = await supabase
        .from('marketing_campaigns')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as MarketingCampaign;
    } catch (error) {
      console.error('Error fetching campaign:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch campaign',
        { error }
      );
    }
  }

  /**
   * Update campaign
   */
  async updateCampaign(
    id: string,
    updates: Partial<MarketingCampaign>
  ): Promise<MarketingCampaign> {
    try {
      const updateData: any = {
        ...updates,
        updated_at: new Date().toISOString(),
      };

      // Remove fields that shouldn't be updated
      delete updateData.id;
      delete updateData.company_id;
      delete updateData.created_at;

      const { data, error } = await supabase
        .from('marketing_campaigns')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data as MarketingCampaign;
    } catch (error) {
      console.error('Error updating campaign:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update campaign',
        { error }
      );
    }
  }

  /**
   * Delete campaign
   */
  async deleteCampaign(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('marketing_campaigns')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting campaign:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete campaign',
        { error }
      );
    }
  }

  /**
   * Launch campaign (create recipients)
   */
  async launchCampaign(campaignId: string): Promise<void> {
    try {
      const campaign = await this.getCampaignById(campaignId);
      if (!campaign) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Campaign not found');
      }

      // Get all customers from target segments
      const customerIds = new Set<string>();
      for (const segmentId of campaign.target_segment_ids) {
        const members = await this.getSegmentCustomers(segmentId);
        members.forEach(member => customerIds.add(member.customer_id));
      }

      // Create campaign recipients
      const recipients = Array.from(customerIds).map(customerId => ({
        campaign_id: campaignId,
        customer_id: customerId,
        delivery_status: 'pending' as const,
      }));

      if (recipients.length > 0) {
        const { error } = await supabase
          .from('campaign_recipients')
          .insert(recipients);

        if (error) throw error;
      }

      // Update campaign status
      await this.updateCampaign(campaignId, {
        status: 'active',
        target_customer_count: recipients.length,
      });
    } catch (error) {
      console.error('Error launching campaign:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to launch campaign',
        { error }
      );
    }
  }

  /**
   * Get campaign recipients
   */
  async getCampaignRecipients(campaignId: string): Promise<CampaignRecipient[]> {
    try {
      const { data, error } = await supabase
        .from('campaign_recipients')
        .select('*')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return data as CampaignRecipient[];
    } catch (error) {
      console.error('Error fetching campaign recipients:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch campaign recipients',
        { error }
      );
    }
  }
}

// Export singleton instance
export const customerSegmentationService = new CustomerSegmentationService();

