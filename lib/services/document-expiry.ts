// @ts-nocheck
/**
 * Document Expiry Service
 * 
 * Handles document expiry tracking including:
 * - Expiry date management
 * - Expiring documents alerts
 * - Expired documents tracking
 * - Expiry reminder notifications
 * 
 * Requirements: 12.4
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { BaseService } from './base';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { DocumentAttachment } from '@/types/erp';

export interface ExpiringDocument {
  id: string;
  file_name: string;
  title?: string;
  category?: string;
  expiry_date: string;
  days_until_expiry: number;
  reference_type?: string;
  reference_id?: string;
}

export interface ExpiredDocument {
  id: string;
  file_name: string;
  title?: string;
  category?: string;
  expiry_date: string;
  days_expired: number;
  reference_type?: string;
  reference_id?: string;
}

export class DocumentExpiryService extends BaseService<DocumentAttachment> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'document_attachments');
  }

  /**
   * Set expiry date for a document
   */
  async setExpiryDate(
    documentId: string,
    expiryDate: string
  ): Promise<DocumentAttachment> {
    try {
      return await this.update(documentId, {
        expiry_date: expiryDate,
        expiry_reminder_sent: false,
      } as Partial<DocumentAttachment>);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to set expiry date',
        { originalError: error }
      );
    }
  }

  /**
   * Remove expiry date from a document
   */
  async removeExpiryDate(documentId: string): Promise<DocumentAttachment> {
    try {
      return await this.update(documentId, {
        expiry_date: undefined,
        expiry_reminder_sent: false,
      } as Partial<DocumentAttachment>);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to remove expiry date',
        { originalError: error }
      );
    }
  }

  /**
   * Get documents expiring within specified days
   */
  async getExpiringDocuments(
    companyId: string,
    daysAhead: number = 30
  ): Promise<ExpiringDocument[]> {
    try {
      const { data, error } = await this.supabase.rpc('get_expiring_documents', {
        p_company_id: companyId,
        p_days_ahead: daysAhead,
      });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get expiring documents',
          { originalError: error }
        );
      }

      return data as ExpiringDocument[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get expiring documents',
        { originalError: error }
      );
    }
  }

  /**
   * Get expired documents
   */
  async getExpiredDocuments(companyId: string): Promise<ExpiredDocument[]> {
    try {
      const { data, error } = await this.supabase.rpc('get_expired_documents', {
        p_company_id: companyId,
      });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get expired documents',
          { originalError: error }
        );
      }

      return data as ExpiredDocument[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get expired documents',
        { originalError: error }
      );
    }
  }

  /**
   * Get documents expiring soon (within 7 days)
   */
  async getDocumentsExpiringSoon(companyId: string): Promise<ExpiringDocument[]> {
    return this.getExpiringDocuments(companyId, 7);
  }

  /**
   * Get documents expiring this month
   */
  async getDocumentsExpiringThisMonth(companyId: string): Promise<ExpiringDocument[]> {
    return this.getExpiringDocuments(companyId, 30);
  }

  /**
   * Mark expiry reminder as sent
   */
  async markReminderSent(documentId: string): Promise<DocumentAttachment> {
    try {
      return await this.update(documentId, {
        expiry_reminder_sent: true,
      } as Partial<DocumentAttachment>);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to mark reminder as sent',
        { originalError: error }
      );
    }
  }

  /**
   * Get documents needing expiry reminders
   * (expiring within 30 days and reminder not sent)
   */
  async getDocumentsNeedingReminders(
    companyId: string
  ): Promise<DocumentAttachment[]> {
    try {
      const today = new Date();
      const thirtyDaysFromNow = new Date();
      thirtyDaysFromNow.setDate(today.getDate() + 30);

      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .eq('status', 'active')
        .not('expiry_date', 'is', null)
        .gte('expiry_date', today.toISOString().split('T')[0])
        .lte('expiry_date', thirtyDaysFromNow.toISOString().split('T')[0])
        .eq('expiry_reminder_sent', false);

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get documents needing reminders',
          { originalError: error }
        );
      }

      return data as DocumentAttachment[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get documents needing reminders',
        { originalError: error }
      );
    }
  }

  /**
   * Get expiry statistics for a company
   */
  async getExpiryStatistics(companyId: string): Promise<{
    total_with_expiry: number;
    expiring_soon: number; // Within 7 days
    expiring_this_month: number; // Within 30 days
    expired: number;
  }> {
    try {
      const today = new Date();
      const sevenDaysFromNow = new Date();
      sevenDaysFromNow.setDate(today.getDate() + 7);
      const thirtyDaysFromNow = new Date();
      thirtyDaysFromNow.setDate(today.getDate() + 30);

      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('expiry_date')
        .eq('company_id', companyId)
        .eq('status', 'active')
        .not('expiry_date', 'is', null);

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get expiry statistics',
          { originalError: error }
        );
      }

      const documents = data as { expiry_date: string }[];
      const todayStr = today.toISOString().split('T')[0];
      const sevenDaysStr = sevenDaysFromNow.toISOString().split('T')[0];
      const thirtyDaysStr = thirtyDaysFromNow.toISOString().split('T')[0];

      return {
        total_with_expiry: documents.length,
        expiring_soon: documents.filter(
          (doc) => doc.expiry_date >= todayStr && doc.expiry_date <= sevenDaysStr
        ).length,
        expiring_this_month: documents.filter(
          (doc) => doc.expiry_date >= todayStr && doc.expiry_date <= thirtyDaysStr
        ).length,
        expired: documents.filter((doc) => doc.expiry_date < todayStr).length,
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get expiry statistics',
        { originalError: error }
      );
    }
  }

  /**
   * Get documents by expiry date range
   */
  async getDocumentsByExpiryRange(
    companyId: string,
    startDate: string,
    endDate: string
  ): Promise<DocumentAttachment[]> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .eq('status', 'active')
        .not('expiry_date', 'is', null)
        .gte('expiry_date', startDate)
        .lte('expiry_date', endDate)
        .order('expiry_date');

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get documents by expiry range',
          { originalError: error }
        );
      }

      return data as DocumentAttachment[];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get documents by expiry range',
        { originalError: error }
      );
    }
  }

  /**
   * Extend expiry date for a document
   */
  async extendExpiryDate(
    documentId: string,
    daysToExtend: number
  ): Promise<DocumentAttachment> {
    try {
      const document = await this.getById(documentId);
      if (!document || !document.expiry_date) {
        throw new ApiError(
          ErrorCode.NOT_FOUND,
          'Document not found or has no expiry date'
        );
      }

      const currentExpiry = new Date(document.expiry_date);
      const newExpiry = new Date(currentExpiry);
      newExpiry.setDate(currentExpiry.getDate() + daysToExtend);

      return await this.update(documentId, {
        expiry_date: newExpiry.toISOString().split('T')[0],
        expiry_reminder_sent: false,
      } as Partial<DocumentAttachment>);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to extend expiry date',
        { originalError: error }
      );
    }
  }

  /**
   * Get documents grouped by expiry status
   */
  async getDocumentsGroupedByExpiryStatus(companyId: string): Promise<{
    expired: DocumentAttachment[];
    expiring_soon: DocumentAttachment[]; // Within 7 days
    expiring_this_month: DocumentAttachment[]; // Within 30 days
    valid: DocumentAttachment[]; // More than 30 days
  }> {
    try {
      const today = new Date();
      const sevenDaysFromNow = new Date();
      sevenDaysFromNow.setDate(today.getDate() + 7);
      const thirtyDaysFromNow = new Date();
      thirtyDaysFromNow.setDate(today.getDate() + 30);

      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .eq('status', 'active')
        .not('expiry_date', 'is', null)
        .order('expiry_date');

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get documents grouped by expiry status',
          { originalError: error }
        );
      }

      const documents = data as DocumentAttachment[];
      const todayStr = today.toISOString().split('T')[0];
      const sevenDaysStr = sevenDaysFromNow.toISOString().split('T')[0];
      const thirtyDaysStr = thirtyDaysFromNow.toISOString().split('T')[0];

      return {
        expired: documents.filter((doc) => doc.expiry_date! < todayStr),
        expiring_soon: documents.filter(
          (doc) => doc.expiry_date! >= todayStr && doc.expiry_date! <= sevenDaysStr
        ),
        expiring_this_month: documents.filter(
          (doc) => doc.expiry_date! > sevenDaysStr && doc.expiry_date! <= thirtyDaysStr
        ),
        valid: documents.filter((doc) => doc.expiry_date! > thirtyDaysStr),
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get documents grouped by expiry status',
        { originalError: error }
      );
    }
  }
}
