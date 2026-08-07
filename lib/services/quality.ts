// @ts-nocheck
/**
 * Quality Control Service
 * 
 * Handles quality checks, inspection checklists, defect recording,
 * quarantine functionality, and quality metrics.
 * 
 * Requirements: 9.7
 */

import { createClient } from '@/lib/supabase';

export interface QualityCheckTemplate {
  id: string;
  company_id: string;
  template_name: string;
  description?: string;
  check_type: 'incoming' | 'in_process' | 'final' | 'random';
  applicable_to: 'product' | 'material' | 'process';
  is_active: boolean;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface QualityCheckItem {
  id: string;
  template_id: string;
  item_sequence: number;
  check_point: string;
  description?: string;
  measurement_type: 'pass_fail' | 'numeric' | 'visual' | 'measurement';
  specification?: string;
  tolerance_min?: number;
  tolerance_max?: number;
  unit_of_measure?: string;
  is_critical: boolean;
  is_required: boolean;
  created_at: string;
  updated_at: string;
}

export interface QualityCheck {
  id: string;
  company_id: string;
  check_number: string;
  template_id?: string;
  check_type: string;
  reference_type?: string;
  reference_id?: string;
  product_id?: string;
  batch_number?: string;
  serial_number?: string;
  quantity_inspected: number;
  quantity_passed: number;
  quantity_failed: number;
  inspector_id?: string;
  inspector_name?: string;
  inspection_date: string;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  overall_result?: 'passed' | 'failed' | 'conditional';
  notes?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface QualityCheckResult {
  id: string;
  quality_check_id: string;
  check_item_id?: string;
  check_point: string;
  measurement_type: string;
  result_value?: string;
  numeric_value?: number;
  result_status: 'passed' | 'failed' | 'na';
  is_within_spec?: boolean;
  deviation?: number;
  notes?: string;
  checked_at: string;
  checked_by?: string;
}

export interface Defect {
  id: string;
  company_id: string;
  defect_number: string;
  quality_check_id?: string;
  reference_type?: string;
  reference_id?: string;
  product_id?: string;
  batch_number?: string;
  serial_number?: string;
  defect_type: string;
  defect_category?: string;
  defect_description: string;
  quantity_affected: number;
  root_cause?: string;
  corrective_action?: string;
  preventive_action?: string;
  detected_by?: string;
  detected_at: string;
  status: 'open' | 'investigating' | 'resolved' | 'closed';
  resolution_date?: string;
  resolved_by?: string;
  cost_impact: number;
  created_at: string;
  updated_at: string;
}

export interface QuarantineRecord {
  id: string;
  company_id: string;
  quarantine_number: string;
  product_id: string;
  warehouse_id?: string;
  batch_number?: string;
  serial_number?: string;
  quantity_quarantined: number;
  quantity_released: number;
  quantity_scrapped: number;
  reason: string;
  quality_check_id?: string;
  defect_id?: string;
  quarantined_by?: string;
  quarantined_at: string;
  status: 'quarantined' | 'released' | 'scrapped' | 'reworked';
  disposition?: string;
  disposition_notes?: string;
  released_by?: string;
  released_at?: string;
  location?: string;
  created_at: string;
  updated_at: string;
}

export interface QualityMetrics {
  id: string;
  company_id: string;
  metric_date: string;
  product_id?: string;
  total_inspected: number;
  total_passed: number;
  total_failed: number;
  pass_rate: number;
  defect_count: number;
  critical_defects: number;
  major_defects: number;
  minor_defects: number;
  quarantine_count: number;
  quarantine_quantity: number;
  scrap_quantity: number;
  rework_quantity: number;
  cost_of_quality: number;
  created_at: string;
  updated_at: string;
}

export class QualityService {
  private supabase;

  constructor() {
    this.supabase = createClient();
  }

  // =====================================================
  // Quality Check Templates
  // =====================================================

  async getQualityCheckTemplates(
    companyId: string,
    filters?: {
      check_type?: string;
      applicable_to?: string;
      is_active?: boolean;
    }
  ): Promise<{ data: QualityCheckTemplate[] | null; error: any }> {
    try {
      let query = this.supabase
        .from('quality_check_templates')
        .select('*')
        .eq('company_id', companyId)
        .order('template_name');

      if (filters?.check_type) {
        query = query.eq('check_type', filters.check_type);
      }

      if (filters?.applicable_to) {
        query = query.eq('applicable_to', filters.applicable_to);
      }

      if (filters?.is_active !== undefined) {
        query = query.eq('is_active', filters.is_active);
      }

      const { data, error } = await query;

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching quality check templates:', error);
      return { data: null, error };
    }
  }

  async createQualityCheckTemplate(
    input: Omit<QualityCheckTemplate, 'id' | 'created_at' | 'updated_at'>
  ): Promise<{ data: QualityCheckTemplate | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('quality_check_templates')
        .insert(input)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error creating quality check template:', error);
      return { data: null, error };
    }
  }

  async updateQualityCheckTemplate(
    templateId: string,
    updates: Partial<QualityCheckTemplate>
  ): Promise<{ data: QualityCheckTemplate | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('quality_check_templates')
        .update(updates)
        .eq('id', templateId)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error updating quality check template:', error);
      return { data: null, error };
    }
  }

  async deleteQualityCheckTemplate(
    templateId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { error } = await this.supabase
        .from('quality_check_templates')
        .delete()
        .eq('id', templateId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error deleting quality check template:', error);
      return { success: false, error };
    }
  }

  // =====================================================
  // Quality Check Items
  // =====================================================

  async getQualityCheckItems(
    templateId: string
  ): Promise<{ data: QualityCheckItem[] | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('quality_check_items')
        .select('*')
        .eq('template_id', templateId)
        .order('item_sequence');

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching quality check items:', error);
      return { data: null, error };
    }
  }

  async createQualityCheckItem(
    input: Omit<QualityCheckItem, 'id' | 'created_at' | 'updated_at'>
  ): Promise<{ data: QualityCheckItem | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('quality_check_items')
        .insert(input)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error creating quality check item:', error);
      return { data: null, error };
    }
  }

  async updateQualityCheckItem(
    itemId: string,
    updates: Partial<QualityCheckItem>
  ): Promise<{ data: QualityCheckItem | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('quality_check_items')
        .update(updates)
        .eq('id', itemId)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error updating quality check item:', error);
      return { data: null, error };
    }
  }

  async deleteQualityCheckItem(
    itemId: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { error } = await this.supabase
        .from('quality_check_items')
        .delete()
        .eq('id', itemId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error deleting quality check item:', error);
      return { success: false, error };
    }
  }

  // =====================================================
  // Quality Checks
  // =====================================================

  async getQualityChecks(
    companyId: string,
    filters?: {
      status?: string | string[];
      check_type?: string;
      product_id?: string;
      date_from?: string;
      date_to?: string;
      overall_result?: string;
    }
  ): Promise<{ data: QualityCheck[] | null; error: any }> {
    try {
      let query = this.supabase
        .from('quality_checks')
        .select('*')
        .eq('company_id', companyId)
        .order('inspection_date', { ascending: false });

      if (filters?.status) {
        if (Array.isArray(filters.status)) {
          query = query.in('status', filters.status);
        } else {
          query = query.eq('status', filters.status);
        }
      }

      if (filters?.check_type) {
        query = query.eq('check_type', filters.check_type);
      }

      if (filters?.product_id) {
        query = query.eq('product_id', filters.product_id);
      }

      if (filters?.date_from) {
        query = query.gte('inspection_date', filters.date_from);
      }

      if (filters?.date_to) {
        query = query.lte('inspection_date', filters.date_to);
      }

      if (filters?.overall_result) {
        query = query.eq('overall_result', filters.overall_result);
      }

      const { data, error } = await query;

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching quality checks:', error);
      return { data: null, error };
    }
  }

  async getQualityCheckById(
    checkId: string
  ): Promise<{ data: QualityCheck | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('quality_checks')
        .select('*')
        .eq('id', checkId)
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching quality check:', error);
      return { data: null, error };
    }
  }

  async createQualityCheck(
    input: Omit<QualityCheck, 'id' | 'created_at' | 'updated_at'>
  ): Promise<{ data: QualityCheck | null; error: any }> {
    try {
      // Generate check number if not provided
      if (!input.check_number) {
        const { data: numberData } = await this.generateQualityCheckNumber(input.company_id);
        if (numberData) {
          input.check_number = numberData;
        }
      }

      const { data, error } = await this.supabase
        .from('quality_checks')
        .insert(input)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error creating quality check:', error);
      return { data: null, error };
    }
  }

  async updateQualityCheck(
    checkId: string,
    updates: Partial<QualityCheck>
  ): Promise<{ data: QualityCheck | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('quality_checks')
        .update(updates)
        .eq('id', checkId)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error updating quality check:', error);
      return { data: null, error };
    }
  }

  async completeQualityCheck(
    checkId: string,
    overallResult: 'passed' | 'failed' | 'conditional'
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { error } = await this.supabase
        .from('quality_checks')
        .update({
          status: 'completed',
          overall_result: overallResult,
        })
        .eq('id', checkId);

      if (error) throw error;

      // If failed, automatically create quarantine record
      if (overallResult === 'failed') {
        const { data: check } = await this.getQualityCheckById(checkId);
        if (check && check.quantity_failed > 0) {
          await this.createQuarantineRecord({
            company_id: check.company_id,
            quarantine_number: '',
            product_id: check.product_id!,
            warehouse_id: undefined,
            batch_number: check.batch_number,
            serial_number: check.serial_number,
            quantity_quarantined: check.quantity_failed,
            quantity_released: 0,
            quantity_scrapped: 0,
            reason: 'Failed quality inspection',
            quality_check_id: checkId,
            quarantined_at: new Date().toISOString(),
            status: 'quarantined',
          });
        }
      }

      return { success: true, error: null };
    } catch (error) {
      console.error('Error completing quality check:', error);
      return { success: false, error };
    }
  }

  // =====================================================
  // Quality Check Results
  // =====================================================

  async getQualityCheckResults(
    checkId: string
  ): Promise<{ data: QualityCheckResult[] | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('quality_check_results')
        .select('*')
        .eq('quality_check_id', checkId)
        .order('checked_at');

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching quality check results:', error);
      return { data: null, error };
    }
  }

  async createQualityCheckResult(
    input: Omit<QualityCheckResult, 'id'>
  ): Promise<{ data: QualityCheckResult | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('quality_check_results')
        .insert(input)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error creating quality check result:', error);
      return { data: null, error };
    }
  }

  async updateQualityCheckResult(
    resultId: string,
    updates: Partial<QualityCheckResult>
  ): Promise<{ data: QualityCheckResult | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('quality_check_results')
        .update(updates)
        .eq('id', resultId)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error updating quality check result:', error);
      return { data: null, error };
    }
  }

  // =====================================================
  // Defects
  // =====================================================

  async getDefects(
    companyId: string,
    filters?: {
      status?: string | string[];
      defect_type?: string;
      defect_category?: string;
      product_id?: string;
      date_from?: string;
      date_to?: string;
    }
  ): Promise<{ data: Defect[] | null; error: any }> {
    try {
      let query = this.supabase
        .from('defects')
        .select('*')
        .eq('company_id', companyId)
        .order('detected_at', { ascending: false });

      if (filters?.status) {
        if (Array.isArray(filters.status)) {
          query = query.in('status', filters.status);
        } else {
          query = query.eq('status', filters.status);
        }
      }

      if (filters?.defect_type) {
        query = query.eq('defect_type', filters.defect_type);
      }

      if (filters?.defect_category) {
        query = query.eq('defect_category', filters.defect_category);
      }

      if (filters?.product_id) {
        query = query.eq('product_id', filters.product_id);
      }

      if (filters?.date_from) {
        query = query.gte('detected_at', filters.date_from);
      }

      if (filters?.date_to) {
        query = query.lte('detected_at', filters.date_to);
      }

      const { data, error } = await query;

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching defects:', error);
      return { data: null, error };
    }
  }

  async getDefectById(
    defectId: string
  ): Promise<{ data: Defect | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('defects')
        .select('*')
        .eq('id', defectId)
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching defect:', error);
      return { data: null, error };
    }
  }

  async createDefect(
    input: Omit<Defect, 'id' | 'created_at' | 'updated_at'>
  ): Promise<{ data: Defect | null; error: any }> {
    try {
      // Generate defect number if not provided
      if (!input.defect_number) {
        const { data: numberData } = await this.generateDefectNumber(input.company_id);
        if (numberData) {
          input.defect_number = numberData;
        }
      }

      const { data, error } = await this.supabase
        .from('defects')
        .insert(input)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error creating defect:', error);
      return { data: null, error };
    }
  }

  async updateDefect(
    defectId: string,
    updates: Partial<Defect>
  ): Promise<{ data: Defect | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('defects')
        .update(updates)
        .eq('id', defectId)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error updating defect:', error);
      return { data: null, error };
    }
  }

  async resolveDefect(
    defectId: string,
    resolvedBy: string,
    resolutionNotes?: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { error } = await this.supabase
        .from('defects')
        .update({
          status: 'resolved',
          resolution_date: new Date().toISOString(),
          resolved_by: resolvedBy,
          corrective_action: resolutionNotes,
        })
        .eq('id', defectId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error resolving defect:', error);
      return { success: false, error };
    }
  }

  // =====================================================
  // Quarantine Records
  // =====================================================

  async getQuarantineRecords(
    companyId: string,
    filters?: {
      status?: string | string[];
      product_id?: string;
      warehouse_id?: string;
      date_from?: string;
      date_to?: string;
    }
  ): Promise<{ data: QuarantineRecord[] | null; error: any }> {
    try {
      let query = this.supabase
        .from('quarantine_records')
        .select('*')
        .eq('company_id', companyId)
        .order('quarantined_at', { ascending: false });

      if (filters?.status) {
        if (Array.isArray(filters.status)) {
          query = query.in('status', filters.status);
        } else {
          query = query.eq('status', filters.status);
        }
      }

      if (filters?.product_id) {
        query = query.eq('product_id', filters.product_id);
      }

      if (filters?.warehouse_id) {
        query = query.eq('warehouse_id', filters.warehouse_id);
      }

      if (filters?.date_from) {
        query = query.gte('quarantined_at', filters.date_from);
      }

      if (filters?.date_to) {
        query = query.lte('quarantined_at', filters.date_to);
      }

      const { data, error } = await query;

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching quarantine records:', error);
      return { data: null, error };
    }
  }

  async getQuarantineRecordById(
    recordId: string
  ): Promise<{ data: QuarantineRecord | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('quarantine_records')
        .select('*')
        .eq('id', recordId)
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching quarantine record:', error);
      return { data: null, error };
    }
  }

  async createQuarantineRecord(
    input: Omit<QuarantineRecord, 'id' | 'created_at' | 'updated_at'>
  ): Promise<{ data: QuarantineRecord | null; error: any }> {
    try {
      // Generate quarantine number if not provided
      if (!input.quarantine_number) {
        const { data: numberData } = await this.generateQuarantineNumber(input.company_id);
        if (numberData) {
          input.quarantine_number = numberData;
        }
      }

      const { data, error } = await this.supabase
        .from('quarantine_records')
        .insert(input)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error creating quarantine record:', error);
      return { data: null, error };
    }
  }

  async updateQuarantineRecord(
    recordId: string,
    updates: Partial<QuarantineRecord>
  ): Promise<{ data: QuarantineRecord | null; error: any }> {
    try {
      const { data, error } = await this.supabase
        .from('quarantine_records')
        .update(updates)
        .eq('id', recordId)
        .select()
        .single();

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error updating quarantine record:', error);
      return { data: null, error };
    }
  }

  async releaseQuarantine(
    recordId: string,
    quantityToRelease: number,
    releasedBy: string,
    notes?: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { data: record } = await this.getQuarantineRecordById(recordId);
      if (!record) {
        return { success: false, error: { message: 'Quarantine record not found' } };
      }

      const newQuantityReleased = record.quantity_released + quantityToRelease;
      const remainingQuantity = record.quantity_quarantined - newQuantityReleased - record.quantity_scrapped;

      const { error } = await this.supabase
        .from('quarantine_records')
        .update({
          quantity_released: newQuantityReleased,
          status: remainingQuantity <= 0 ? 'released' : 'quarantined',
          disposition: 'release',
          disposition_notes: notes,
          released_by: releasedBy,
          released_at: new Date().toISOString(),
        })
        .eq('id', recordId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error releasing quarantine:', error);
      return { success: false, error };
    }
  }

  async scrapQuarantine(
    recordId: string,
    quantityToScrap: number,
    releasedBy: string,
    notes?: string
  ): Promise<{ success: boolean; error: any }> {
    try {
      const { data: record } = await this.getQuarantineRecordById(recordId);
      if (!record) {
        return { success: false, error: { message: 'Quarantine record not found' } };
      }

      const newQuantityScrapped = record.quantity_scrapped + quantityToScrap;
      const remainingQuantity = record.quantity_quarantined - record.quantity_released - newQuantityScrapped;

      const { error } = await this.supabase
        .from('quarantine_records')
        .update({
          quantity_scrapped: newQuantityScrapped,
          status: remainingQuantity <= 0 ? 'scrapped' : 'quarantined',
          disposition: 'scrap',
          disposition_notes: notes,
          released_by: releasedBy,
          released_at: new Date().toISOString(),
        })
        .eq('id', recordId);

      if (error) throw error;

      return { success: true, error: null };
    } catch (error) {
      console.error('Error scrapping quarantine:', error);
      return { success: false, error };
    }
  }

  // =====================================================
  // Quality Metrics
  // =====================================================

  async getQualityMetrics(
    companyId: string,
    filters?: {
      product_id?: string;
      date_from?: string;
      date_to?: string;
    }
  ): Promise<{ data: QualityMetrics[] | null; error: any }> {
    try {
      let query = this.supabase
        .from('quality_metrics')
        .select('*')
        .eq('company_id', companyId)
        .order('metric_date', { ascending: false });

      if (filters?.product_id) {
        query = query.eq('product_id', filters.product_id);
      }

      if (filters?.date_from) {
        query = query.gte('metric_date', filters.date_from);
      }

      if (filters?.date_to) {
        query = query.lte('metric_date', filters.date_to);
      }

      const { data, error } = await query;

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error fetching quality metrics:', error);
      return { data: null, error };
    }
  }

  // =====================================================
  // Helper Functions
  // =====================================================

  async generateQualityCheckNumber(
    companyId: string
  ): Promise<{ data: string | null; error: any }> {
    try {
      const { data, error } = await this.supabase.rpc('generate_quality_check_number', {
        p_company_id: companyId,
      });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error generating quality check number:', error);
      const timestamp = Date.now();
      return { data: `QC-${timestamp}`, error: null };
    }
  }

  async generateDefectNumber(
    companyId: string
  ): Promise<{ data: string | null; error: any }> {
    try {
      const { data, error } = await this.supabase.rpc('generate_defect_number', {
        p_company_id: companyId,
      });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error generating defect number:', error);
      const timestamp = Date.now();
      return { data: `DEF-${timestamp}`, error: null };
    }
  }

  async generateQuarantineNumber(
    companyId: string
  ): Promise<{ data: string | null; error: any }> {
    try {
      const { data, error } = await this.supabase.rpc('generate_quarantine_number', {
        p_company_id: companyId,
      });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Error generating quarantine number:', error);
      const timestamp = Date.now();
      return { data: `QTN-${timestamp}`, error: null };
    }
  }
}

export const qualityService = new QualityService();
