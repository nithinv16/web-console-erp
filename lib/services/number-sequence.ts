// @ts-nocheck
/**
 * Number Sequence Service
 * 
 * Manages automatic number generation for various document types with:
 * - Prefix/suffix configuration with dynamic placeholders
 * - Padding and increment settings
 * - Reset frequency options (never, daily, monthly, yearly, fiscal_year)
 * - Number sequence preview
 * - History tracking
 * 
 * Requirements: 15.4
 */

import { createClient } from '@/lib/supabase'
import type { SupabaseClient } from '@supabase/supabase-js'

export type ResetFrequency = 'never' | 'daily' | 'monthly' | 'yearly' | 'fiscal_year'

export interface NumberSequence {
  id: string
  company_id: string
  sequence_name: string
  description?: string
  prefix?: string
  suffix?: string
  padding: number
  current_value: number
  increment_by: number
  reset_frequency: ResetFrequency
  last_reset_date?: string
  is_active: boolean
  created_at: string
  updated_at: string
  created_by?: string
}

export interface NumberSequenceCreate {
  company_id: string
  sequence_name: string
  description?: string
  prefix?: string
  suffix?: string
  padding?: number
  increment_by?: number
  reset_frequency?: ResetFrequency
  is_active?: boolean
}

export interface NumberSequenceUpdate {
  description?: string
  prefix?: string
  suffix?: string
  padding?: number
  increment_by?: number
  reset_frequency?: ResetFrequency
  is_active?: boolean
}

export interface NumberSequenceHistory {
  id: string
  sequence_id: string
  generated_number: string
  generated_at: string
  generated_by?: string
  reference_type?: string
  reference_id?: string
}

export interface NumberSequencePreview {
  format: string
  examples: string[]
}

// Common sequence names
export const SEQUENCE_NAMES = {
  PURCHASE_ORDER: 'purchase_order',
  SALES_ORDER: 'sales_order',
  INVOICE: 'invoice',
  QUOTATION: 'quotation',
  PRODUCTION_ORDER: 'production_order',
  GOODS_RECEIPT: 'goods_receipt',
  DELIVERY_NOTE: 'delivery_note',
  PAYMENT: 'payment',
  JOURNAL_ENTRY: 'journal_entry',
  EMPLOYEE: 'employee',
  CUSTOMER: 'customer',
  SUPPLIER: 'supplier',
  PRODUCT: 'product',
} as const

export class NumberSequenceService {
  private supabase: SupabaseClient

  constructor(supabaseClient?: SupabaseClient) {
    this.supabase = supabaseClient || createClient()
  }

  /**
   * Get all number sequences for a company
   */
  async getSequences(companyId: string): Promise<NumberSequence[]> {
    const { data, error } = await this.supabase
      .from('number_sequences')
      .select('*')
      .eq('company_id', companyId)
      .order('sequence_name')

    if (error) {
      throw new Error(`Failed to fetch number sequences: ${error.message}`)
    }

    return data as NumberSequence[]
  }

  /**
   * Get a specific number sequence
   */
  async getSequence(companyId: string, sequenceName: string): Promise<NumberSequence | null> {
    const { data, error } = await this.supabase
      .from('number_sequences')
      .select('*')
      .eq('company_id', companyId)
      .eq('sequence_name', sequenceName)
      .single()

    if (error) {
      if (error.code === 'PGRST116') {
        return null
      }
      throw new Error(`Failed to fetch number sequence: ${error.message}`)
    }

    return data as NumberSequence
  }

  /**
   * Get a sequence by ID
   */
  async getSequenceById(id: string): Promise<NumberSequence> {
    const { data, error } = await this.supabase
      .from('number_sequences')
      .select('*')
      .eq('id', id)
      .single()

    if (error) {
      throw new Error(`Failed to fetch number sequence: ${error.message}`)
    }

    return data as NumberSequence
  }

  /**
   * Create a new number sequence
   */
  async createSequence(sequence: NumberSequenceCreate): Promise<NumberSequence> {
    // Validate sequence
    this.validateSequence(sequence)

    // Check if sequence name already exists
    const existing = await this.getSequence(sequence.company_id, sequence.sequence_name)
    if (existing) {
      throw new Error(`Number sequence '${sequence.sequence_name}' already exists`)
    }

    const { data, error } = await this.supabase
      .from('number_sequences')
      .insert({
        ...sequence,
        padding: sequence.padding || 6,
        increment_by: sequence.increment_by || 1,
        reset_frequency: sequence.reset_frequency || 'never',
        is_active: sequence.is_active !== false,
        current_value: 0,
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to create number sequence: ${error.message}`)
    }

    return data as NumberSequence
  }

  /**
   * Update a number sequence
   */
  async updateSequence(id: string, updates: NumberSequenceUpdate): Promise<NumberSequence> {
    // Validate updates
    if (updates.padding !== undefined || updates.increment_by !== undefined) {
      this.validateSequence(updates as any)
    }

    const { data, error } = await this.supabase
      .from('number_sequences')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to update number sequence: ${error.message}`)
    }

    return data as NumberSequence
  }

  /**
   * Delete a number sequence
   */
  async deleteSequence(id: string): Promise<void> {
    const { error } = await this.supabase
      .from('number_sequences')
      .delete()
      .eq('id', id)

    if (error) {
      throw new Error(`Failed to delete number sequence: ${error.message}`)
    }
  }

  /**
   * Reset a number sequence to start from 0
   */
  async resetSequence(id: string): Promise<NumberSequence> {
    const { data, error } = await this.supabase
      .from('number_sequences')
      .update({
        current_value: 0,
        last_reset_date: new Date().toISOString().split('T')[0],
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to reset number sequence: ${error.message}`)
    }

    return data as NumberSequence
  }

  /**
   * Generate the next number in a sequence
   * This calls the database function to ensure atomicity
   */
  async getNextNumber(
    companyId: string,
    sequenceName: string,
    referenceType?: string,
    referenceId?: string
  ): Promise<string> {
    const { data, error } = await this.supabase.rpc('get_next_sequence_number', {
      p_company_id: companyId,
      p_sequence_name: sequenceName,
      p_reference_type: referenceType || null,
      p_reference_id: referenceId || null,
    })

    if (error) {
      throw new Error(`Failed to generate next number: ${error.message}`)
    }

    return data as string
  }

  /**
   * Preview how numbers will be formatted
   */
  async previewSequence(
    prefix?: string,
    suffix?: string,
    padding: number = 6,
    sampleValues: number[] = [1, 10, 100, 1000]
  ): Promise<NumberSequencePreview> {
    const examples: string[] = []

    for (const value of sampleValues) {
      const { data, error } = await this.supabase.rpc('preview_sequence_number', {
        p_prefix: prefix || null,
        p_suffix: suffix || null,
        p_padding: padding,
        p_sample_value: value,
      })

      if (error) {
        throw new Error(`Failed to preview sequence: ${error.message}`)
      }

      examples.push(data as string)
    }

    // Build format string
    let format = prefix || ''
    format += '#'.repeat(padding)
    if (suffix) {
      format += suffix
    }

    return { format, examples }
  }

  /**
   * Get history for a sequence
   */
  async getSequenceHistory(
    sequenceId: string,
    limit: number = 50
  ): Promise<NumberSequenceHistory[]> {
    const { data, error } = await this.supabase
      .from('number_sequence_history')
      .select('*')
      .eq('sequence_id', sequenceId)
      .order('generated_at', { ascending: false })
      .limit(limit)

    if (error) {
      throw new Error(`Failed to fetch sequence history: ${error.message}`)
    }

    return data as NumberSequenceHistory[]
  }

  /**
   * Get history by reference
   */
  async getHistoryByReference(
    referenceType: string,
    referenceId: string
  ): Promise<NumberSequenceHistory | null> {
    const { data, error } = await this.supabase
      .from('number_sequence_history')
      .select('*')
      .eq('reference_type', referenceType)
      .eq('reference_id', referenceId)
      .single()

    if (error) {
      if (error.code === 'PGRST116') {
        return null
      }
      throw new Error(`Failed to fetch sequence history: ${error.message}`)
    }

    return data as NumberSequenceHistory
  }

  /**
   * Validate sequence configuration
   */
  private validateSequence(sequence: Partial<NumberSequenceCreate>): void {
    const errors: string[] = []

    // Validate sequence name
    if (sequence.sequence_name) {
      if (!/^[a-z0-9_]+$/.test(sequence.sequence_name)) {
        errors.push('Sequence name must contain only lowercase letters, numbers, and underscores')
      }
    }

    // Validate padding
    if (sequence.padding !== undefined) {
      if (sequence.padding < 1 || sequence.padding > 15) {
        errors.push('Padding must be between 1 and 15')
      }
    }

    // Validate increment
    if (sequence.increment_by !== undefined) {
      if (sequence.increment_by < 1) {
        errors.push('Increment must be at least 1')
      }
    }

    // Validate prefix/suffix length
    if (sequence.prefix && sequence.prefix.length > 20) {
      errors.push('Prefix must be 20 characters or less')
    }

    if (sequence.suffix && sequence.suffix.length > 20) {
      errors.push('Suffix must be 20 characters or less')
    }

    if (errors.length > 0) {
      throw new Error(errors.join('; '))
    }
  }

  /**
   * Get available placeholders for prefix/suffix
   */
  getAvailablePlaceholders(): Array<{ placeholder: string; description: string; example: string }> {
    const now = new Date()
    const year = now.getFullYear()
    const month = String(now.getMonth() + 1).padStart(2, '0')
    const day = String(now.getDate()).padStart(2, '0')

    return [
      { placeholder: '{YYYY}', description: 'Four-digit year', example: String(year) },
      { placeholder: '{YY}', description: 'Two-digit year', example: String(year).slice(2) },
      { placeholder: '{MM}', description: 'Two-digit month', example: month },
      { placeholder: '{DD}', description: 'Two-digit day', example: day },
    ]
  }

  /**
   * Create default sequences for a new company
   */
  async createDefaultSequences(companyId: string): Promise<NumberSequence[]> {
    const defaultSequences: NumberSequenceCreate[] = [
      {
        company_id: companyId,
        sequence_name: SEQUENCE_NAMES.PURCHASE_ORDER,
        description: 'Purchase Order Number Sequence',
        prefix: 'PO{YYYY}',
        padding: 6,
        reset_frequency: 'yearly',
      },
      {
        company_id: companyId,
        sequence_name: SEQUENCE_NAMES.SALES_ORDER,
        description: 'Sales Order Number Sequence',
        prefix: 'SO{YYYY}',
        padding: 6,
        reset_frequency: 'yearly',
      },
      {
        company_id: companyId,
        sequence_name: SEQUENCE_NAMES.INVOICE,
        description: 'Invoice Number Sequence',
        prefix: 'INV{YYYY}',
        padding: 6,
        reset_frequency: 'yearly',
      },
      {
        company_id: companyId,
        sequence_name: SEQUENCE_NAMES.QUOTATION,
        description: 'Quotation Number Sequence',
        prefix: 'QT{YYYY}',
        padding: 6,
        reset_frequency: 'yearly',
      },
      {
        company_id: companyId,
        sequence_name: SEQUENCE_NAMES.PRODUCTION_ORDER,
        description: 'Production Order Number Sequence',
        prefix: 'MO{YYYY}',
        padding: 6,
        reset_frequency: 'yearly',
      },
    ]

    const created: NumberSequence[] = []

    for (const sequence of defaultSequences) {
      try {
        const existing = await this.getSequence(companyId, sequence.sequence_name)
        if (!existing) {
          const newSequence = await this.createSequence(sequence)
          created.push(newSequence)
        }
      } catch (error) {
        console.error(`Failed to create default sequence ${sequence.sequence_name}:`, error)
      }
    }

    return created
  }

  /**
   * Duplicate a sequence with a new name
   */
  async duplicateSequence(id: string, newName: string): Promise<NumberSequence> {
    const original = await this.getSequenceById(id)

    return this.createSequence({
      company_id: original.company_id,
      sequence_name: newName,
      description: original.description,
      prefix: original.prefix,
      suffix: original.suffix,
      padding: original.padding,
      increment_by: original.increment_by,
      reset_frequency: original.reset_frequency,
      is_active: original.is_active,
    })
  }
}

// Export singleton instance
export const numberSequenceService = new NumberSequenceService()
