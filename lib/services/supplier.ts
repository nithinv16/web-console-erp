// @ts-nocheck
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
/**
 * Supplier Service
 * 
 * Handles all supplier-related operations including CRUD, performance tracking,
 * document management, and contact management.
 * 
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.8
 */

import { supabase } from '@/lib/supabase';
import { BaseService } from './base';
import { Supplier, SupplierMetrics } from '@/types/erp';
import { CreateSupplierRequest, UpdateSupplierRequest } from '@/types/api';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { nextDocumentNumber } from '@/lib/services/document-number';

export interface SupplierContact {
  id: string;
  supplier_id: string;
  name: string;
  designation?: string;
  email?: string;
  phone?: string;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupplierDocument {
  id: string;
  supplier_id: string;
  document_name: string;
  document_type: string;
  file_path: string;
  file_size: number;
  uploaded_by: string;
  uploaded_at: string;
}

export interface SupplierContract {
  id: string;
  supplier_id: string;
  contract_number: string;
  start_date: string;
  end_date: string;
  value?: number;
  terms?: string;
  status: 'active' | 'expired' | 'terminated';
  created_at: string;
  updated_at: string;
}

export interface SupplierPerformanceData {
  supplier_id: string;
  period_start: string;
  period_end: string;
  total_orders: number;
  total_value: number;
  on_time_deliveries: number;
  late_deliveries: number;
  on_time_delivery_rate: number;
  quality_issues: number;
  quality_rating: number;
  average_lead_time: number;
  price_competitiveness: number;
}

export class SupplierService extends BaseService {
  protected tableName = 'suppliers';

  /**
   * Get all suppliers for a company
   * Requirement 6.1: Store and retrieve supplier details
   */
  async getSuppliers(companyId: string, filters?: {
    status?: 'active' | 'inactive' | 'blacklisted';
    search?: string;
  }): Promise<Supplier[]> {
    try {
      let query = supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .order('name', { ascending: true });

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.search) {
        query = query.or(`name.ilike.%${sanitizePostgRestFilterValue(filters.search)}%,supplier_code.ilike.%${sanitizePostgRestFilterValue(filters.search)}%,email.ilike.%${sanitizePostgRestFilterValue(filters.search)}%`);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as Supplier[];
    } catch (error) {
      console.error('Error fetching suppliers:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch suppliers',
        { error }
      );
    }
  }

  /**
   * Get a single supplier by ID
   * Requirement 6.1: Retrieve supplier details
   */
  async getSupplierById(id: string): Promise<Supplier | null> {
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

      return data as Supplier;
    } catch (error) {
      console.error('Error fetching supplier:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch supplier',
        { error }
      );
    }
  }

  /**
   * Create a new supplier
   * Requirement 6.1: Store contact details, payment terms, credit limit, and rating
   */
  async createSupplier(request: CreateSupplierRequest): Promise<Supplier> {
    try {
      // Generate supplier code if not provided
      const supplierCode = request.supplier_code || await this.generateSupplierCode(request.company_id);

      const supplierData = {
        company_id: request.company_id,
        supplier_code: supplierCode,
        name: request.name,
        contact_person: request.contact_person,
        email: request.email,
        phone: request.phone,
        address: request.address,
        gst_number: request.gst_number,
        pan_number: request.pan_number,
        payment_terms: request.payment_terms,
        credit_limit: request.credit_limit,
        rating: request.rating || 3,
        status: 'active',
        bank_details: request.bank_details,
      };

      const { data, error } = await supabase
        .from(this.tableName)
        .insert(supplierData)
        .select()
        .single();

      if (error) throw error;

      return data as Supplier;
    } catch (error) {
      console.error('Error creating supplier:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create supplier',
        { error }
      );
    }
  }

  /**
   * Update an existing supplier
   * Requirement 6.1: Update supplier details
   */
  async updateSupplier(id: string, request: UpdateSupplierRequest): Promise<Supplier> {
    try {
      const updateData: any = {
        ...request,
        updated_at: new Date().toISOString(),
      };

      // Remove id from update data
      delete updateData.id;

      const { data, error } = await supabase
        .from(this.tableName)
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data as Supplier;
    } catch (error) {
      console.error('Error updating supplier:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update supplier',
        { error }
      );
    }
  }

  /**
   * Delete a supplier (soft delete by setting status to inactive)
   */
  async deleteSupplier(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from(this.tableName)
        .update({ status: 'inactive', updated_at: new Date().toISOString() })
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting supplier:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete supplier',
        { error }
      );
    }
  }

  /**
   * Blacklist a supplier
   * Requirement 6.5: Prevent new purchase orders to blacklisted suppliers
   */
  async blacklistSupplier(id: string, reason?: string): Promise<void> {
    try {
      const { error } = await supabase
        .from(this.tableName)
        .update({ 
          status: 'blacklisted', 
          updated_at: new Date().toISOString() 
        })
        .eq('id', id);

      if (error) throw error;

      // Log the blacklisting action
      if (reason) {
        await this.logSupplierAction(id, 'blacklisted', reason);
      }
    } catch (error) {
      console.error('Error blacklisting supplier:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to blacklist supplier',
        { error }
      );
    }
  }

  /**
   * Get supplier performance metrics
   * Requirement 6.2, 6.3, 6.4: Track on-time delivery, quality rating, and price competitiveness
   */
  async getSupplierPerformance(
    supplierId: string,
    periodMonths: number = 12
  ): Promise<SupplierPerformanceData> {
    try {
      const periodStart = new Date();
      periodStart.setMonth(periodStart.getMonth() - periodMonths);

      // Get purchase orders for the supplier in the period
      const { data: orders, error: ordersError } = await supabase
        .from('purchase_orders')
        .select('*, purchase_order_items(*)')
        .eq('supplier_id', supplierId)
        .gte('order_date', periodStart.toISOString())
        .in('status', ['received', 'partial']);

      if (ordersError) throw ordersError;

      // Calculate metrics
      const totalOrders = orders?.length || 0;
      const totalValue = orders?.reduce((sum, order) => sum + (order.total_amount || 0), 0) || 0;

      // Calculate on-time delivery rate
      const onTimeDeliveries = orders?.filter(order => {
        if (!order.expected_delivery_date || !order.updated_at) return false;
        return new Date(order.updated_at) <= new Date(order.expected_delivery_date);
      }).length || 0;

      const lateDeliveries = totalOrders - onTimeDeliveries;
      const onTimeDeliveryRate = totalOrders > 0 ? (onTimeDeliveries / totalOrders) * 100 : 0;

      // Get quality issues (this would come from quality checks table in full implementation)
      const qualityIssues = 0; // Placeholder
      const qualityRating = 5 - Math.min(qualityIssues / 10, 4); // Simple calculation

      // Calculate average lead time
      const leadTimes = orders?.map(order => {
        if (!order.order_date || !order.updated_at) return 0;
        const orderDate = new Date(order.order_date);
        const deliveryDate = new Date(order.updated_at);
        return Math.floor((deliveryDate.getTime() - orderDate.getTime()) / (1000 * 60 * 60 * 24));
      }).filter(time => time > 0) || [];

      const averageLeadTime = leadTimes.length > 0
        ? leadTimes.reduce((sum, time) => sum + time, 0) / leadTimes.length
        : 0;

      // Price competitiveness (placeholder - would need market data)
      const priceCompetitiveness = 3.5;

      return {
        supplier_id: supplierId,
        period_start: periodStart.toISOString(),
        period_end: new Date().toISOString(),
        total_orders: totalOrders,
        total_value: totalValue,
        on_time_deliveries: onTimeDeliveries,
        late_deliveries: lateDeliveries,
        on_time_delivery_rate: onTimeDeliveryRate,
        quality_issues: qualityIssues,
        quality_rating: qualityRating,
        average_lead_time: averageLeadTime,
        price_competitiveness: priceCompetitiveness,
      };
    } catch (error) {
      console.error('Error fetching supplier performance:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch supplier performance',
        { error }
      );
    }
  }

  /**
   * Compare multiple suppliers
   * Requirement 6.8: Provide side-by-side comparison of pricing and terms
   */
  async compareSuppliers(supplierIds: string[]): Promise<{
    suppliers: Supplier[];
    performance: Record<string, SupplierPerformanceData>;
  }> {
    try {
      // Get supplier details
      const { data: suppliers, error: suppliersError } = await supabase
        .from(this.tableName)
        .select('*')
        .in('id', supplierIds);

      if (suppliersError) throw suppliersError;

      // Get performance data for each supplier
      const performance: Record<string, SupplierPerformanceData> = {};
      for (const supplierId of supplierIds) {
        performance[supplierId] = await this.getSupplierPerformance(supplierId);
      }

      return {
        suppliers: suppliers as Supplier[],
        performance,
      };
    } catch (error) {
      console.error('Error comparing suppliers:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to compare suppliers',
        { error }
      );
    }
  }

  /**
   * Upload document for supplier
   * Requirement 6.1: Document attachment
   */
  async uploadDocument(
    supplierId: string,
    file: File,
    documentType: string,
    uploadedBy: string
  ): Promise<SupplierDocument> {
    try {
      const fileName = `${supplierId}/${Date.now()}_${file.name}`;
      const filePath = `supplier-documents/${fileName}`;

      // Upload to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from('documents')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      // Create document record
      const documentData = {
        supplier_id: supplierId,
        document_name: file.name,
        document_type: documentType,
        file_path: filePath,
        file_size: file.size,
        uploaded_by: uploadedBy,
      };

      const { data, error } = await supabase
        .from('supplier_documents')
        .insert(documentData)
        .select()
        .single();

      if (error) throw error;

      return data as SupplierDocument;
    } catch (error) {
      console.error('Error uploading supplier document:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to upload document',
        { error }
      );
    }
  }

  /**
   * Get documents for a supplier
   */
  async getSupplierDocuments(supplierId: string): Promise<SupplierDocument[]> {
    try {
      const { data, error } = await supabase
        .from('supplier_documents')
        .select('*')
        .eq('supplier_id', supplierId)
        .order('uploaded_at', { ascending: false });

      if (error) throw error;

      return data as SupplierDocument[];
    } catch (error) {
      console.error('Error fetching supplier documents:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch documents',
        { error }
      );
    }
  }

  /**
   * Add contact for supplier
   * Requirement 6.1: Contact management
   */
  async addContact(contact: Omit<SupplierContact, 'id' | 'created_at' | 'updated_at'>): Promise<SupplierContact> {
    try {
      const { data, error } = await supabase
        .from('supplier_contacts')
        .insert(contact)
        .select()
        .single();

      if (error) throw error;

      return data as SupplierContact;
    } catch (error) {
      console.error('Error adding supplier contact:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to add contact',
        { error }
      );
    }
  }

  /**
   * Get contacts for a supplier
   */
  async getSupplierContacts(supplierId: string): Promise<SupplierContact[]> {
    try {
      const { data, error } = await supabase
        .from('supplier_contacts')
        .select('*')
        .eq('supplier_id', supplierId)
        .order('is_primary', { ascending: false });

      if (error) throw error;

      return data as SupplierContact[];
    } catch (error) {
      console.error('Error fetching supplier contacts:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch contacts',
        { error }
      );
    }
  }

  /**
   * Update contact
   */
  async updateContact(id: string, updates: Partial<SupplierContact>): Promise<SupplierContact> {
    try {
      const { data, error } = await supabase
        .from('supplier_contacts')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data as SupplierContact;
    } catch (error) {
      console.error('Error updating supplier contact:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update contact',
        { error }
      );
    }
  }

  /**
   * Delete contact
   */
  async deleteContact(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('supplier_contacts')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting supplier contact:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete contact',
        { error }
      );
    }
  }

  /**
   * Add or update contract
   * Requirement 6.6: Store contract terms and expiry dates
   */
  async saveContract(contract: Omit<SupplierContract, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<SupplierContract> {
    try {
      if (contract.id) {
        // Update existing contract
        const { data, error } = await supabase
          .from('supplier_contracts')
          .update({ ...contract, updated_at: new Date().toISOString() })
          .eq('id', contract.id)
          .select()
          .single();

        if (error) throw error;
        return data as SupplierContract;
      } else {
        // Create new contract
        const { data, error } = await supabase
          .from('supplier_contracts')
          .insert(contract)
          .select()
          .single();

        if (error) throw error;
        return data as SupplierContract;
      }
    } catch (error) {
      console.error('Error saving supplier contract:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to save contract',
        { error }
      );
    }
  }

  /**
   * Get contracts for a supplier
   */
  async getSupplierContracts(supplierId: string): Promise<SupplierContract[]> {
    try {
      const { data, error } = await supabase
        .from('supplier_contracts')
        .select('*')
        .eq('supplier_id', supplierId)
        .order('end_date', { ascending: false });

      if (error) throw error;

      return data as SupplierContract[];
    } catch (error) {
      console.error('Error fetching supplier contracts:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch contracts',
        { error }
      );
    }
  }

  /**
   * Get expiring contracts
   * Requirement 6.7: Alert procurement team 30 days in advance
   */
  async getExpiringContracts(companyId: string, daysAhead: number = 30): Promise<Array<SupplierContract & { supplier: Supplier }>> {
    try {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + daysAhead);

      const { data, error } = await supabase
        .from('supplier_contracts')
        .select('*, supplier:suppliers(*)')
        .eq('suppliers.company_id', companyId)
        .eq('status', 'active')
        .lte('end_date', futureDate.toISOString())
        .gte('end_date', new Date().toISOString())
        .order('end_date', { ascending: true });

      if (error) throw error;

      return data as Array<SupplierContract & { supplier: Supplier }>;
    } catch (error) {
      console.error('Error fetching expiring contracts:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch expiring contracts',
        { error }
      );
    }
  }

  /**
   * Generate unique supplier code
   */
  private async generateSupplierCode(companyId: string): Promise<string> {
    // Atomic per-seller, per-financial-year sequence (erp_next_document_number).
    // company_id resolves to the seller (auth user) id in this deployment.
    return nextDocumentNumber(supabase, companyId, 'supplier_code', 'SUP');
  }

  /**
   * Log supplier action for audit trail
   */
  private async logSupplierAction(supplierId: string, action: string, details?: string): Promise<void> {
    try {
      await supabase.from('erp_audit_logs').insert({
        table_name: 'suppliers',
        record_id: supplierId,
        action,
        details,
      });
    } catch (error) {
      console.error('Error logging supplier action:', error);
      // Don't throw error for logging failures
    }
  }

  /**
   * Add contact for supplier (wrapper for compatibility)
   */
  async addSupplierContact(contact: Omit<SupplierContact, 'id' | 'created_at' | 'updated_at'>): Promise<SupplierContact> {
    return this.addContact(contact);
  }

  /**
   * Delete contact for supplier (wrapper for compatibility)
   */
  async deleteSupplierContact(id: string): Promise<void> {
    return this.deleteContact(id);
  }

  /**
   * Add contract for supplier (wrapper for compatibility)
   */
  async addSupplierContract(contract: Omit<SupplierContract, 'id' | 'created_at' | 'updated_at'>): Promise<SupplierContract> {
    return this.saveContract(contract);
  }

  /**
   * Delete contract for supplier
   */
  async deleteSupplierContract(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('supplier_contracts')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting supplier contract:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete contract',
        { error }
      );
    }
  }

  /**
   * Delete document for supplier
   */
  async deleteDocument(id: string): Promise<void> {
    try {
      // Get document details first to delete from storage if needed
      const { data: doc, error: fetchError } = await supabase
        .from('supplier_documents')
        .select('file_path')
        .eq('id', id)
        .single();

      if (!fetchError && doc?.file_path) {
        // Delete from storage
        await supabase.storage.from('documents').remove([doc.file_path]);
      }

      const { error } = await supabase
        .from('supplier_documents')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting supplier document:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete document',
        { error }
      );
    }
  }
}

// Export singleton instance
export const supplierService = new SupplierService();
