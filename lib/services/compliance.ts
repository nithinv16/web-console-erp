// @ts-nocheck
/**
 * Compliance Service
 * 
 * Handles GDPR compliance, data privacy, and regulatory requirements
 * including data export, right to be forgotten, consent management,
 * and data retention policies.
 */

import { createClient } from '@/lib/supabase'

export interface DataExportRequest {
  id: string
  user_id: string
  request_date: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  export_url?: string
  completed_date?: string
  requested_by: string
}

export interface DataDeletionRequest {
  id: string
  user_id: string
  request_date: string
  status: 'pending' | 'approved' | 'processing' | 'completed' | 'rejected'
  reason?: string
  approved_by?: string
  approved_date?: string
  completed_date?: string
  requested_by: string
}

export interface ConsentRecord {
  id: string
  user_id: string
  consent_type: 'privacy_policy' | 'terms_of_service' | 'marketing' | 'data_processing' | 'cookies'
  consent_given: boolean
  consent_date: string
  ip_address?: string
  user_agent?: string
  version?: string
}

export interface DataRetentionPolicy {
  id: string
  company_id: string
  data_type: string
  retention_period_days: number
  deletion_method: 'soft_delete' | 'hard_delete' | 'anonymize'
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface PrivacyPolicyVersion {
  id: string
  version: string
  content: string
  effective_date: string
  is_current: boolean
  created_at: string
}

export class ComplianceService {
  private supabase: any

  constructor(supabaseClient?: any) {
    this.supabase = supabaseClient || createClient()
  }

  /**
   * GDPR Data Export
   */
  async requestDataExport(userId: string, requestedBy: string): Promise<{ success: boolean; requestId?: string; error?: string }> {
    try {
      // Create export request
      const { data: request, error: requestError } = await this.supabase
        .from('data_export_requests')
        .insert({
          user_id: userId,
          request_date: new Date().toISOString(),
          status: 'pending',
          requested_by: requestedBy
        })
        .select()
        .single()

      if (requestError) throw requestError

      // Trigger async export job
      await this.processDataExport(request.id)

      return { success: true, requestId: request.id }
    } catch (error: any) {
      console.error('Error requesting data export:', error)
      return { success: false, error: error.message }
    }
  }

  async processDataExport(requestId: string): Promise<void> {
    try {
      // Update status to processing
      await this.supabase
        .from('data_export_requests')
        .update({ status: 'processing' })
        .eq('id', requestId)

      const { data: request } = await this.supabase
        .from('data_export_requests')
        .select('*')
        .eq('id', requestId)
        .single()

      if (!request) throw new Error('Export request not found')

      // Collect all user data
      const userData = await this.collectUserData(request.user_id)

      // Generate export file (JSON format)
      const exportData = {
        export_date: new Date().toISOString(),
        user_id: request.user_id,
        data: userData
      }

      // In production, upload to secure storage
      const exportJson = JSON.stringify(exportData, null, 2)
      const blob = new Blob([exportJson], { type: 'application/json' })
      
      // For now, we'll store a reference (in production, upload to Supabase Storage)
      const fileName = `data-export-${request.user_id}-${Date.now()}.json`
      
      // Update request with completion
      await this.supabase
        .from('data_export_requests')
        .update({
          status: 'completed',
          export_url: fileName,
          completed_date: new Date().toISOString()
        })
        .eq('id', requestId)

    } catch (error) {
      console.error('Error processing data export:', error)
      await this.supabase
        .from('data_export_requests')
        .update({ status: 'failed' })
        .eq('id', requestId)
    }
  }

  async collectUserData(userId: string): Promise<any> {
    const data: any = {}

    try {
      // Profile data
      const { data: profile } = await this.supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()
      data.profile = profile

      // Orders
      const { data: orders } = await this.supabase
        .from('sales_orders')
        .select('*')
        .eq('created_by', userId)
      data.orders = orders

      // Audit logs
      const { data: auditLogs } = await this.supabase
        .from('erp_audit_logs')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1000)
      data.audit_logs = auditLogs

      // Consent records
      const { data: consents } = await this.supabase
        .from('user_consents')
        .select('*')
        .eq('user_id', userId)
      data.consents = consents

      // Add more data sources as needed
      return data
    } catch (error) {
      console.error('Error collecting user data:', error)
      return data
    }
  }

  async getDataExportRequests(userId?: string): Promise<DataExportRequest[]> {
    try {
      let query = this.supabase
        .from('data_export_requests')
        .select('*')
        .order('request_date', { ascending: false })

      if (userId) {
        query = query.eq('user_id', userId)
      }

      const { data, error } = await query

      if (error) throw error
      return data || []
    } catch (error) {
      console.error('Error fetching export requests:', error)
      return []
    }
  }

  async downloadDataExport(requestId: string): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      const { data: request, error } = await this.supabase
        .from('data_export_requests')
        .select('*')
        .eq('id', requestId)
        .single()

      if (error) throw error

      if (request.status !== 'completed') {
        return { success: false, error: 'Export not completed yet' }
      }

      // In production, download from Supabase Storage
      // For now, return the reference
      return { success: true, data: request }
    } catch (error: any) {
      console.error('Error downloading export:', error)
      return { success: false, error: error.message }
    }
  }

  /**
   * Right to be Forgotten (GDPR Article 17)
   */
  async requestDataDeletion(
    userId: string,
    reason: string,
    requestedBy: string
  ): Promise<{ success: boolean; requestId?: string; error?: string }> {
    try {
      const { data: request, error } = await this.supabase
        .from('data_deletion_requests')
        .insert({
          user_id: userId,
          request_date: new Date().toISOString(),
          status: 'pending',
          reason,
          requested_by: requestedBy
        })
        .select()
        .single()

      if (error) throw error

      return { success: true, requestId: request.id }
    } catch (error: any) {
      console.error('Error requesting data deletion:', error)
      return { success: false, error: error.message }
    }
  }

  async approveDeletionRequest(
    requestId: string,
    approvedBy: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabase
        .from('data_deletion_requests')
        .update({
          status: 'approved',
          approved_by: approvedBy,
          approved_date: new Date().toISOString()
        })
        .eq('id', requestId)

      if (error) throw error

      // Trigger deletion process
      await this.processDataDeletion(requestId)

      return { success: true }
    } catch (error: any) {
      console.error('Error approving deletion request:', error)
      return { success: false, error: error.message }
    }
  }

  async rejectDeletionRequest(
    requestId: string,
    reason: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabase
        .from('data_deletion_requests')
        .update({
          status: 'rejected',
          reason
        })
        .eq('id', requestId)

      if (error) throw error

      return { success: true }
    } catch (error: any) {
      console.error('Error rejecting deletion request:', error)
      return { success: false, error: error.message }
    }
  }

  async processDataDeletion(requestId: string): Promise<void> {
    try {
      // Update status to processing
      await this.supabase
        .from('data_deletion_requests')
        .update({ status: 'processing' })
        .eq('id', requestId)

      const { data: request } = await this.supabase
        .from('data_deletion_requests')
        .select('*')
        .eq('id', requestId)
        .single()

      if (!request) throw new Error('Deletion request not found')

      // Anonymize or delete user data based on retention policies
      await this.anonymizeUserData(request.user_id)

      // Mark as completed
      await this.supabase
        .from('data_deletion_requests')
        .update({
          status: 'completed',
          completed_date: new Date().toISOString()
        })
        .eq('id', requestId)

    } catch (error) {
      console.error('Error processing data deletion:', error)
      await this.supabase
        .from('data_deletion_requests')
        .update({ status: 'failed' })
        .eq('id', requestId)
    }
  }

  async anonymizeUserData(userId: string): Promise<void> {
    try {
      // Anonymize profile
      await this.supabase
        .from('profiles')
        .update({
          email: `deleted-${userId}@anonymized.local`,
          phone_number: null,
          first_name: 'Deleted',
          last_name: 'User',
          is_active: false
        })
        .eq('id', userId)

      // Keep audit logs but anonymize sensitive data
      await this.supabase
        .from('erp_audit_logs')
        .update({
          ip_address: 'anonymized',
          user_agent: 'anonymized'
        })
        .eq('user_id', userId)

      // Additional anonymization as needed
    } catch (error) {
      console.error('Error anonymizing user data:', error)
      throw error
    }
  }

  async getDeletionRequests(status?: string): Promise<DataDeletionRequest[]> {
    try {
      let query = this.supabase
        .from('data_deletion_requests')
        .select('*')
        .order('request_date', { ascending: false })

      if (status) {
        query = query.eq('status', status)
      }

      const { data, error } = await query

      if (error) throw error
      return data || []
    } catch (error) {
      console.error('Error fetching deletion requests:', error)
      return []
    }
  }

  /**
   * Consent Management
   */
  async recordConsent(
    userId: string,
    consentType: ConsentRecord['consent_type'],
    consentGiven: boolean,
    ipAddress?: string,
    userAgent?: string,
    version?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { data: sessionData } = await this.supabase.auth.getSession()
      if (!sessionData?.session?.user?.id) {
        return { success: true }
      }
      const { error } = await this.supabase
        .from('user_consents')
        .insert({
          user_id: userId,
          consent_type: consentType,
          consent_given: consentGiven,
          consent_date: new Date().toISOString(),
          ip_address: ipAddress,
          user_agent: userAgent,
          version
        })

      if (error) {
        if ((error as any).code === '42P01') {
          return { success: true }
        }
        throw error
      }

      return { success: true }
    } catch (error: any) {
      return { success: false, error: error?.message || 'Failed to record consent' }
    }
  }

  async getUserConsents(userId: string): Promise<ConsentRecord[]> {
    try {
      const { data, error } = await this.supabase
        .from('user_consents')
        .select('*')
        .eq('user_id', userId)
        .order('consent_date', { ascending: false })

      if (error) throw error
      return data || []
    } catch (error) {
      console.error('Error fetching user consents:', error)
      return []
    }
  }

  async getLatestConsent(
    userId: string,
    consentType: ConsentRecord['consent_type']
  ): Promise<ConsentRecord | null> {
    try {
      const { data, error } = await this.supabase
        .from('user_consents')
        .select('*')
        .eq('user_id', userId)
        .eq('consent_type', consentType)
        .order('consent_date', { ascending: false })
        .limit(1)
        .single()

      if (error && error.code !== 'PGRST116') throw error
      return data || null
    } catch (error) {
      console.error('Error fetching latest consent:', error)
      return null
    }
  }

  async hasValidConsent(
    userId: string,
    consentType: ConsentRecord['consent_type'],
    requiredVersion?: string
  ): Promise<boolean> {
    try {
      const consent = await this.getLatestConsent(userId, consentType)
      
      if (!consent || !consent.consent_given) {
        return false
      }

      if (requiredVersion && consent.version !== requiredVersion) {
        return false
      }

      return true
    } catch (error) {
      console.error('Error checking consent:', error)
      return false
    }
  }

  /**
   * Privacy Policy Management
   */
  async createPrivacyPolicyVersion(
    version: string,
    content: string,
    effectiveDate: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      // Mark all previous versions as not current
      await this.supabase
        .from('privacy_policy_versions')
        .update({ is_current: false })
        .eq('is_current', true)

      // Create new version
      const { error } = await this.supabase
        .from('privacy_policy_versions')
        .insert({
          version,
          content,
          effective_date: effectiveDate,
          is_current: true,
          created_at: new Date().toISOString()
        })

      if (error) throw error

      return { success: true }
    } catch (error: any) {
      console.error('Error creating privacy policy version:', error)
      return { success: false, error: error.message }
    }
  }

  async getCurrentPrivacyPolicy(): Promise<PrivacyPolicyVersion | null> {
    try {
      const { data, error } = await this.supabase
        .from('privacy_policy_versions')
        .select('*')
        .eq('is_current', true)
        .single()

      if (error && error.code !== 'PGRST116') throw error
      return data || null
    } catch (error) {
      console.error('Error fetching current privacy policy:', error)
      return null
    }
  }

  async getPrivacyPolicyVersions(): Promise<PrivacyPolicyVersion[]> {
    try {
      const { data, error } = await this.supabase
        .from('privacy_policy_versions')
        .select('*')
        .order('effective_date', { ascending: false })

      if (error) throw error
      return data || []
    } catch (error) {
      console.error('Error fetching privacy policy versions:', error)
      return []
    }
  }

  /**
   * Data Retention Policies
   */
  async createRetentionPolicy(
    companyId: string,
    dataType: string,
    retentionPeriodDays: number,
    deletionMethod: DataRetentionPolicy['deletion_method']
  ): Promise<{ success: boolean; policyId?: string; error?: string }> {
    try {
      const { data, error } = await this.supabase
        .from('data_retention_policies')
        .insert({
          company_id: companyId,
          data_type: dataType,
          retention_period_days: retentionPeriodDays,
          deletion_method: deletionMethod,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single()

      if (error) throw error

      return { success: true, policyId: data.id }
    } catch (error: any) {
      console.error('Error creating retention policy:', error)
      return { success: false, error: error.message }
    }
  }

  async updateRetentionPolicy(
    policyId: string,
    updates: Partial<DataRetentionPolicy>
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabase
        .from('data_retention_policies')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', policyId)

      if (error) throw error

      return { success: true }
    } catch (error: any) {
      console.error('Error updating retention policy:', error)
      return { success: false, error: error.message }
    }
  }

  async getRetentionPolicies(companyId: string): Promise<DataRetentionPolicy[]> {
    try {
      const { data, error } = await this.supabase
        .from('data_retention_policies')
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('data_type')

      if (error) throw error
      return data || []
    } catch (error) {
      console.error('Error fetching retention policies:', error)
      return []
    }
  }

  async applyRetentionPolicies(companyId: string): Promise<{ success: boolean; deletedCount: number; error?: string }> {
    try {
      const policies = await this.getRetentionPolicies(companyId)
      let totalDeleted = 0

      for (const policy of policies) {
        const cutoffDate = new Date()
        cutoffDate.setDate(cutoffDate.getDate() - policy.retention_period_days)

        // Apply deletion based on data type and method
        const deleted = await this.applyRetentionPolicy(policy, cutoffDate)
        totalDeleted += deleted
      }

      return { success: true, deletedCount: totalDeleted }
    } catch (error: any) {
      console.error('Error applying retention policies:', error)
      return { success: false, deletedCount: 0, error: error.message }
    }
  }

  private async applyRetentionPolicy(policy: DataRetentionPolicy, cutoffDate: Date): Promise<number> {
    try {
      let deletedCount = 0

      // Apply policy based on data type
      switch (policy.data_type) {
        case 'audit_logs':
          if (policy.deletion_method === 'hard_delete') {
            const { count } = await this.supabase
              .from('erp_audit_logs')
              .delete()
              .eq('company_id', policy.company_id)
              .lt('created_at', cutoffDate.toISOString())

            deletedCount = count || 0
          }
          break

        case 'session_logs':
          if (policy.deletion_method === 'hard_delete') {
            const { count } = await this.supabase
              .from('user_sessions')
              .delete()
              .eq('company_id', policy.company_id)
              .lt('created_at', cutoffDate.toISOString())

            deletedCount = count || 0
          }
          break

        // Add more data types as needed
      }

      return deletedCount
    } catch (error) {
      console.error(`Error applying retention policy for ${policy.data_type}:`, error)
      return 0
    }
  }

  /**
   * Compliance Reports
   */
  async generateComplianceReport(companyId: string): Promise<any> {
    try {
      const report = {
        generated_at: new Date().toISOString(),
        company_id: companyId,
        data_export_requests: await this.getDataExportRequests(),
        data_deletion_requests: await this.getDeletionRequests(),
        retention_policies: await this.getRetentionPolicies(companyId),
        consent_summary: await this.getConsentSummary(companyId)
      }

      return report
    } catch (error) {
      console.error('Error generating compliance report:', error)
      throw error
    }
  }

  private async getConsentSummary(companyId: string): Promise<any> {
    try {
      // Get consent statistics
      const { data, error } = await this.supabase
        .from('user_consents')
        .select('consent_type, consent_given')
        .eq('company_id', companyId)

      if (error) throw error

      // Aggregate by consent type
      const summary: any = {}
      data?.forEach((consent: any) => {
        if (!summary[consent.consent_type]) {
          summary[consent.consent_type] = { given: 0, denied: 0 }
        }
        if (consent.consent_given) {
          summary[consent.consent_type].given++
        } else {
          summary[consent.consent_type].denied++
        }
      })

      return summary
    } catch (error) {
      console.error('Error getting consent summary:', error)
      return {}
    }
  }
}

export default ComplianceService
