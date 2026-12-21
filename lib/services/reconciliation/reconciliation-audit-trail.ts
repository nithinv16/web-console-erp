/**
 * Reconciliation Audit Trail Service
 * 
 * Maintains comprehensive audit trail for all reconciliation operations
 * including auto-matches, manual matches, confidence scores, and CA reviews.
 * 
 * Task: 22.10 - Maintain audit trail
 * Requirements: 23.10
 * 
 * Features:
 * - Log all auto-match operations with confidence scores
 * - Record manual match corrections and overrides
 * - Track CA review and approval workflow
 * - Maintain complete history for compliance
 * - Support audit queries and reporting
 * - Enable rollback and correction tracking
 */

import { createClient as createSessionClient } from '@/lib/supabase';
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { buildCsv } from '@/lib/utils/csv';

const supabase = createSessionClient();

// =====================================================
// TYPE DEFINITIONS
// =====================================================

export type ReconciliationType = 'bank' | 'gst' | 'payment' | 'inventory';
export type AuditAction = 
  | 'auto_match' 
  | 'manual_match' 
  | 'unmatch' 
  | 'review_requested'
  | 'review_approved'
  | 'review_rejected'
  | 'correction_applied'
  | 'rollback';

export type ReviewStatus = 'pending' | 'approved' | 'rejected' | 'needs_correction';

export interface AuditLogEntry {
  id: string;
  reconciliationType: ReconciliationType;
  action: AuditAction;
  
  // Match details
  sourceTransactionId: string;
  sourceTransactionType: string;
  targetTransactionId?: string;
  targetTransactionType?: string;
  
  // Confidence and matching
  confidence?: number;
  matchFactors?: MatchFactor[];
  matchAlgorithm?: string;
  
  // User and timestamp
  performedBy: string;
  performedAt: string;
  
  // Additional context
  previousState?: any;
  newState?: any;
  reason?: string;
  notes?: string;
  
  // Review tracking
  reviewStatus?: ReviewStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  
  // Metadata
  companyId: string;
  taxPeriod?: string;
  metadata?: Record<string, any>;
}

export interface MatchFactor {
  factor: string;
  score: number;
  weight: number;
  details: string;
}

export interface AuditQuery {
  companyId: string;
  reconciliationType?: ReconciliationType;
  action?: AuditAction;
  startDate?: string;
  endDate?: string;
  performedBy?: string;
  reviewStatus?: ReviewStatus;
  minConfidence?: number;
  maxConfidence?: number;
  limit?: number;
  offset?: number;
}

export interface AuditSummary {
  totalEntries: number;
  byAction: Record<AuditAction, number>;
  byReconciliationType: Record<ReconciliationType, number>;
  autoMatchRate: number;
  averageConfidence: number;
  reviewPending: number;
  reviewApproved: number;
  reviewRejected: number;
  correctionsMade: number;
}

export interface CAReviewItem {
  id: string;
  reconciliationType: ReconciliationType;
  sourceTransaction: any;
  targetTransaction: any;
  matchDetails: {
    confidence: number;
    matchFactors: MatchFactor[];
    autoMatched: boolean;
  };
  auditLogId: string;
  status: ReviewStatus;
  priority: 'high' | 'medium' | 'low';
  createdAt: string;
  assignedTo?: string;
}

// =====================================================
// AUDIT TRAIL SERVICE
// =====================================================

export class ReconciliationAuditTrailService {
  /**
   * Log an auto-match operation
   * Requirement 23.10: Log all auto-matches with confidence scores
   */
  async logAutoMatch(params: {
    reconciliationType: ReconciliationType;
    sourceTransactionId: string;
    sourceTransactionType: string;
    targetTransactionId: string;
    targetTransactionType: string;
    confidence: number;
    matchFactors: MatchFactor[];
    matchAlgorithm: string;
    companyId: string;
    performedBy: string;
    taxPeriod?: string;
    metadata?: Record<string, any>;
  }): Promise<AuditLogEntry> {
    try {
      const entry: Partial<AuditLogEntry> = {
        reconciliationType: params.reconciliationType,
        action: 'auto_match',
        sourceTransactionId: params.sourceTransactionId,
        sourceTransactionType: params.sourceTransactionType,
        targetTransactionId: params.targetTransactionId,
        targetTransactionType: params.targetTransactionType,
        confidence: params.confidence,
        matchFactors: params.matchFactors,
        matchAlgorithm: params.matchAlgorithm,
        performedBy: params.performedBy,
        performedAt: new Date().toISOString(),
        companyId: params.companyId,
        taxPeriod: params.taxPeriod,
        metadata: params.metadata,
      };

      const { data, error } = await supabase
        .from('reconciliation_audit_log')
        .insert(entry)
        .select()
        .single();

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to log auto-match', { error });
      }

      return data as AuditLogEntry;
    } catch (error) {
      console.error('Error logging auto-match:', error);
      throw error;
    }
  }

  /**
   * Log a manual match operation
   */
  async logManualMatch(params: {
    reconciliationType: ReconciliationType;
    sourceTransactionId: string;
    sourceTransactionType: string;
    targetTransactionId: string;
    targetTransactionType: string;
    companyId: string;
    performedBy: string;
    reason?: string;
    notes?: string;
    taxPeriod?: string;
  }): Promise<AuditLogEntry> {
    try {
      const entry: Partial<AuditLogEntry> = {
        reconciliationType: params.reconciliationType,
        action: 'manual_match',
        sourceTransactionId: params.sourceTransactionId,
        sourceTransactionType: params.sourceTransactionType,
        targetTransactionId: params.targetTransactionId,
        targetTransactionType: params.targetTransactionType,
        performedBy: params.performedBy,
        performedAt: new Date().toISOString(),
        companyId: params.companyId,
        reason: params.reason,
        notes: params.notes,
        taxPeriod: params.taxPeriod,
        confidence: 1.0, // Manual matches are considered 100% confident
      };

      const { data, error } = await supabase
        .from('reconciliation_audit_log')
        .insert(entry)
        .select()
        .single();

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to log manual match', { error });
      }

      return data as AuditLogEntry;
    } catch (error) {
      console.error('Error logging manual match:', error);
      throw error;
    }
  }

  /**
   * Log an unmatch operation
   */
  async logUnmatch(params: {
    reconciliationType: ReconciliationType;
    sourceTransactionId: string;
    sourceTransactionType: string;
    targetTransactionId: string;
    targetTransactionType: string;
    companyId: string;
    performedBy: string;
    reason: string;
    previousState: any;
  }): Promise<AuditLogEntry> {
    try {
      const entry: Partial<AuditLogEntry> = {
        reconciliationType: params.reconciliationType,
        action: 'unmatch',
        sourceTransactionId: params.sourceTransactionId,
        sourceTransactionType: params.sourceTransactionType,
        targetTransactionId: params.targetTransactionId,
        targetTransactionType: params.targetTransactionType,
        performedBy: params.performedBy,
        performedAt: new Date().toISOString(),
        companyId: params.companyId,
        reason: params.reason,
        previousState: params.previousState,
      };

      const { data, error } = await supabase
        .from('reconciliation_audit_log')
        .insert(entry)
        .select()
        .single();

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to log unmatch', { error });
      }

      return data as AuditLogEntry;
    } catch (error) {
      console.error('Error logging unmatch:', error);
      throw error;
    }
  }

  /**
   * Request CA review for a match
   * Requirement 23.10: Enable CA review
   */
  async requestCAReview(params: {
    reconciliationType: ReconciliationType;
    sourceTransactionId: string;
    sourceTransactionType: string;
    targetTransactionId: string;
    targetTransactionType: string;
    confidence: number;
    matchFactors: MatchFactor[];
    companyId: string;
    performedBy: string;
    reason: string;
    priority?: 'high' | 'medium' | 'low';
    assignedTo?: string;
  }): Promise<{ auditEntry: AuditLogEntry; reviewItem: CAReviewItem }> {
    try {
      // Log the review request
      const auditEntry = await this.logAction({
        reconciliationType: params.reconciliationType,
        action: 'review_requested',
        sourceTransactionId: params.sourceTransactionId,
        sourceTransactionType: params.sourceTransactionType,
        targetTransactionId: params.targetTransactionId,
        targetTransactionType: params.targetTransactionType,
        confidence: params.confidence,
        matchFactors: params.matchFactors,
        companyId: params.companyId,
        performedBy: params.performedBy,
        reason: params.reason,
        reviewStatus: 'pending',
      });

      // Create CA review item
      const reviewItem: Partial<CAReviewItem> = {
        reconciliationType: params.reconciliationType,
        auditLogId: auditEntry.id,
        status: 'pending',
        priority: params.priority || 'medium',
        assignedTo: params.assignedTo,
        createdAt: new Date().toISOString(),
      };

      const { data: reviewData, error: reviewError } = await supabase
        .from('ca_review_queue')
        .insert(reviewItem)
        .select()
        .single();

      if (reviewError) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create review item', { error: reviewError });
      }

      return {
        auditEntry,
        reviewItem: reviewData as CAReviewItem,
      };
    } catch (error) {
      console.error('Error requesting CA review:', error);
      throw error;
    }
  }

  /**
   * Record CA review decision
   */
  async recordCAReview(params: {
    auditLogId: string;
    reviewItemId: string;
    decision: 'approved' | 'rejected' | 'needs_correction';
    reviewedBy: string;
    reviewNotes: string;
  }): Promise<AuditLogEntry> {
    try {
      // Update audit log
      const { data: auditData, error: auditError } = await supabase
        .from('reconciliation_audit_log')
        .update({
          reviewStatus: params.decision === 'approved' ? 'approved' : 
                       params.decision === 'rejected' ? 'rejected' : 'needs_correction',
          reviewedBy: params.reviewedBy,
          reviewedAt: new Date().toISOString(),
          reviewNotes: params.reviewNotes,
        })
        .eq('id', params.auditLogId)
        .select()
        .single();

      if (auditError) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to update audit log', { error: auditError });
      }

      // Update review item
      await supabase
        .from('ca_review_queue')
        .update({
          status: params.decision,
        })
        .eq('id', params.reviewItemId);

      // Log the review action
      await this.logAction({
        reconciliationType: auditData.reconciliation_type,
        action: params.decision === 'approved' ? 'review_approved' : 'review_rejected',
        sourceTransactionId: auditData.source_transaction_id,
        sourceTransactionType: auditData.source_transaction_type,
        targetTransactionId: auditData.target_transaction_id,
        targetTransactionType: auditData.target_transaction_type,
        companyId: auditData.company_id,
        performedBy: params.reviewedBy,
        notes: params.reviewNotes,
      });

      return auditData as AuditLogEntry;
    } catch (error) {
      console.error('Error recording CA review:', error);
      throw error;
    }
  }

  /**
   * Log a correction applied to a match
   */
  async logCorrection(params: {
    reconciliationType: ReconciliationType;
    sourceTransactionId: string;
    sourceTransactionType: string;
    targetTransactionId?: string;
    targetTransactionType?: string;
    companyId: string;
    performedBy: string;
    previousState: any;
    newState: any;
    reason: string;
  }): Promise<AuditLogEntry> {
    try {
      const entry: Partial<AuditLogEntry> = {
        reconciliationType: params.reconciliationType,
        action: 'correction_applied',
        sourceTransactionId: params.sourceTransactionId,
        sourceTransactionType: params.sourceTransactionType,
        targetTransactionId: params.targetTransactionId,
        targetTransactionType: params.targetTransactionType,
        performedBy: params.performedBy,
        performedAt: new Date().toISOString(),
        companyId: params.companyId,
        previousState: params.previousState,
        newState: params.newState,
        reason: params.reason,
      };

      const { data, error } = await supabase
        .from('reconciliation_audit_log')
        .insert(entry)
        .select()
        .single();

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to log correction', { error });
      }

      return data as AuditLogEntry;
    } catch (error) {
      console.error('Error logging correction:', error);
      throw error;
    }
  }

  /**
   * Generic action logging
   */
  private async logAction(params: {
    reconciliationType: ReconciliationType;
    action: AuditAction;
    sourceTransactionId: string;
    sourceTransactionType: string;
    targetTransactionId?: string;
    targetTransactionType?: string;
    confidence?: number;
    matchFactors?: MatchFactor[];
    companyId: string;
    performedBy: string;
    reason?: string;
    notes?: string;
    reviewStatus?: ReviewStatus;
    previousState?: any;
    newState?: any;
  }): Promise<AuditLogEntry> {
    const entry: Partial<AuditLogEntry> = {
      ...params,
      performedAt: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('reconciliation_audit_log')
      .insert(entry)
      .select()
      .single();

    if (error) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to log action', { error });
    }

    return data as AuditLogEntry;
  }

  /**
   * Query audit log
   */
  async queryAuditLog(query: AuditQuery): Promise<AuditLogEntry[]> {
    try {
      let queryBuilder = supabase
        .from('reconciliation_audit_log')
        .select('*')
        .eq('company_id', query.companyId)
        .order('performed_at', { ascending: false });

      if (query.reconciliationType) {
        queryBuilder = queryBuilder.eq('reconciliation_type', query.reconciliationType);
      }

      if (query.action) {
        queryBuilder = queryBuilder.eq('action', query.action);
      }

      if (query.startDate) {
        queryBuilder = queryBuilder.gte('performed_at', query.startDate);
      }

      if (query.endDate) {
        queryBuilder = queryBuilder.lte('performed_at', query.endDate);
      }

      if (query.performedBy) {
        queryBuilder = queryBuilder.eq('performed_by', query.performedBy);
      }

      if (query.reviewStatus) {
        queryBuilder = queryBuilder.eq('review_status', query.reviewStatus);
      }

      if (query.minConfidence !== undefined) {
        queryBuilder = queryBuilder.gte('confidence', query.minConfidence);
      }

      if (query.maxConfidence !== undefined) {
        queryBuilder = queryBuilder.lte('confidence', query.maxConfidence);
      }

      if (query.limit) {
        queryBuilder = queryBuilder.limit(query.limit);
      }

      if (query.offset) {
        queryBuilder = queryBuilder.range(query.offset, query.offset + (query.limit || 100) - 1);
      }

      const { data, error } = await queryBuilder;

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to query audit log', { error });
      }

      return (data || []) as AuditLogEntry[];
    } catch (error) {
      console.error('Error querying audit log:', error);
      throw error;
    }
  }

  /**
   * Get audit summary
   */
  async getAuditSummary(companyId: string, startDate?: string, endDate?: string): Promise<AuditSummary> {
    try {
      let queryBuilder = supabase
        .from('reconciliation_audit_log')
        .select('*')
        .eq('company_id', companyId);

      if (startDate) {
        queryBuilder = queryBuilder.gte('performed_at', startDate);
      }

      if (endDate) {
        queryBuilder = queryBuilder.lte('performed_at', endDate);
      }

      const { data, error } = await queryBuilder;

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get audit summary', { error });
      }

      const entries = (data || []) as AuditLogEntry[];

      // Calculate summary statistics
      const byAction: Record<string, number> = {};
      const byReconciliationType: Record<string, number> = {};
      let totalConfidence = 0;
      let confidenceCount = 0;
      let autoMatchCount = 0;

      for (const entry of entries) {
        // Count by action
        byAction[entry.action] = (byAction[entry.action] || 0) + 1;

        // Count by reconciliation type
        byReconciliationType[entry.reconciliationType] = 
          (byReconciliationType[entry.reconciliationType] || 0) + 1;

        // Calculate average confidence
        if (entry.confidence !== undefined && entry.confidence !== null) {
          totalConfidence += entry.confidence;
          confidenceCount++;
        }

        // Count auto-matches
        if (entry.action === 'auto_match') {
          autoMatchCount++;
        }
      }

      const averageConfidence = confidenceCount > 0 ? totalConfidence / confidenceCount : 0;
      const autoMatchRate = entries.length > 0 ? autoMatchCount / entries.length : 0;

      return {
        totalEntries: entries.length,
        byAction: byAction as Record<AuditAction, number>,
        byReconciliationType: byReconciliationType as Record<ReconciliationType, number>,
        autoMatchRate,
        averageConfidence,
        reviewPending: byAction['review_requested'] || 0,
        reviewApproved: byAction['review_approved'] || 0,
        reviewRejected: byAction['review_rejected'] || 0,
        correctionsMade: byAction['correction_applied'] || 0,
      };
    } catch (error) {
      console.error('Error getting audit summary:', error);
      throw error;
    }
  }

  /**
   * Get CA review queue
   */
  async getCAReviewQueue(params: {
    companyId: string;
    status?: ReviewStatus;
    assignedTo?: string;
    priority?: 'high' | 'medium' | 'low';
    limit?: number;
  }): Promise<CAReviewItem[]> {
    try {
      let queryBuilder = supabase
        .from('ca_review_queue')
        .select(`
          *,
          reconciliation_audit_log!inner(
            company_id
          )
        `)
        .eq('reconciliation_audit_log.company_id', params.companyId)
        .order('created_at', { ascending: false });

      if (params.status) {
        queryBuilder = queryBuilder.eq('status', params.status);
      }

      if (params.assignedTo) {
        queryBuilder = queryBuilder.eq('assigned_to', params.assignedTo);
      }

      if (params.priority) {
        queryBuilder = queryBuilder.eq('priority', params.priority);
      }

      if (params.limit) {
        queryBuilder = queryBuilder.limit(params.limit);
      }

      const { data, error } = await queryBuilder;

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get CA review queue', { error });
      }

      return (data || []) as CAReviewItem[];
    } catch (error) {
      console.error('Error getting CA review queue:', error);
      throw error;
    }
  }

  /**
   * Get audit trail for a specific transaction
   */
  async getTransactionAuditTrail(params: {
    transactionId: string;
    transactionType: string;
    companyId: string;
  }): Promise<AuditLogEntry[]> {
    try {
      const safeTransactionId = sanitizePostgRestFilterValue(params.transactionId);
      const { data, error } = await supabase
        .from('reconciliation_audit_log')
        .select('*')
        .eq('company_id', params.companyId)
        .or(`source_transaction_id.eq.${safeTransactionId},target_transaction_id.eq.${safeTransactionId}`)
        .order('performed_at', { ascending: true });

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get transaction audit trail', { error });
      }

      return (data || []) as AuditLogEntry[];
    } catch (error) {
      console.error('Error getting transaction audit trail:', error);
      throw error;
    }
  }

  /**
   * Export audit log for compliance
   */
  async exportAuditLog(params: {
    companyId: string;
    startDate: string;
    endDate: string;
    format?: 'json' | 'csv';
  }): Promise<string> {
    try {
      const entries = await this.queryAuditLog({
        companyId: params.companyId,
        startDate: params.startDate,
        endDate: params.endDate,
      });

      if (params.format === 'csv') {
        return this.convertToCSV(entries);
      }

      return JSON.stringify(entries, null, 2);
    } catch (error) {
      console.error('Error exporting audit log:', error);
      throw error;
    }
  }

  /**
   * Convert audit entries to CSV format
   */
  private convertToCSV(entries: AuditLogEntry[]): string {
    if (entries.length === 0) {
      return '';
    }

    const headers = [
      'ID',
      'Reconciliation Type',
      'Action',
      'Source Transaction ID',
      'Target Transaction ID',
      'Confidence',
      'Performed By',
      'Performed At',
      'Review Status',
      'Reviewed By',
      'Reviewed At',
      'Reason',
      'Notes',
    ];

    const rows = entries.map(entry => [
      entry.id,
      entry.reconciliationType,
      entry.action,
      entry.sourceTransactionId,
      entry.targetTransactionId || '',
      entry.confidence?.toFixed(4) || '',
      entry.performedBy,
      entry.performedAt,
      entry.reviewStatus || '',
      entry.reviewedBy || '',
      entry.reviewedAt || '',
      entry.reason || '',
      entry.notes || '',
    ]);

    // Quoting alone does not stop a spreadsheet evaluating a leading = + - @ as a
    // formula, and these rows include free-text reason/notes fields.
    return buildCsv([headers, ...rows]);
  }
}

/**
 * Singleton instance for convenience
 */
export const reconciliationAuditTrail = new ReconciliationAuditTrailService();

/**
 * Helper function to log auto-match
 */
export async function logAutoMatch(params: Parameters<ReconciliationAuditTrailService['logAutoMatch']>[0]) {
  return reconciliationAuditTrail.logAutoMatch(params);
}

/**
 * Helper function to request CA review
 */
export async function requestCAReview(params: Parameters<ReconciliationAuditTrailService['requestCAReview']>[0]) {
  return reconciliationAuditTrail.requestCAReview(params);
}
