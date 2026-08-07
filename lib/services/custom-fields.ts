// @ts-nocheck
/**
 * Custom Fields Service
 * 
 * Manages custom fields for extending standard forms.
 * Supports various field types including text, number, date, dropdown, etc.
 * 
 * Requirements: 15.3
 */

import { createClient } from '@/lib/api/client'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

const supabase = createClient()

// =====================================================
// TYPES & INTERFACES
// =====================================================

export type FieldType = 
  | 'text' 
  | 'number' 
  | 'date' 
  | 'datetime'
  | 'dropdown' 
  | 'checkbox' 
  | 'textarea' 
  | 'email' 
  | 'phone' 
  | 'url'

export type EntityType = 
  | 'product' 
  | 'customer' 
  | 'supplier' 
  | 'sales_order' 
  | 'purchase_order'
  | 'quotation'
  | 'invoice'
  | 'employee'
  | 'warehouse'
  | 'lead'
  | 'opportunity'

export interface FieldConfig {
  // For dropdown fields
  options?: string[]
  
  // For number fields
  min?: number
  max?: number
  step?: number
  unit?: string
  
  // For text fields
  minLength?: number
  maxLength?: number
  pattern?: string
  
  // For date fields
  minDate?: string
  maxDate?: string
  
  // For all fields
  placeholder?: string
  prefix?: string
  suffix?: string
}

export interface ValidationRules {
  required?: boolean
  min?: number
  max?: number
  minLength?: number
  maxLength?: number
  pattern?: string
  email?: boolean
  url?: boolean
  phone?: boolean
  custom?: string // Custom validation function name
}

export interface CustomFieldDefinition {
  id: string
  company_id: string
  entity_type: EntityType
  field_name: string
  field_label: string
  field_type: FieldType
  field_config: FieldConfig
  default_value?: string
  is_required: boolean
  is_active: boolean
  display_order: number
  help_text?: string
  validation_rules: ValidationRules
  created_by?: string
  created_at: string
  updated_at: string
}

export interface CustomFieldValue {
  id: string
  company_id: string
  field_definition_id: string
  entity_type: EntityType
  entity_id: string
  field_value: string
  created_at: string
  updated_at: string
}

export interface CustomFieldWithValue extends CustomFieldDefinition {
  value?: string
}

export interface CreateCustomFieldInput {
  company_id: string
  entity_type: EntityType
  field_name: string
  field_label: string
  field_type: FieldType
  field_config?: FieldConfig
  default_value?: string
  is_required?: boolean
  display_order?: number
  help_text?: string
  validation_rules?: ValidationRules
  created_by?: string
}

export interface UpdateCustomFieldInput {
  field_label?: string
  field_config?: FieldConfig
  default_value?: string
  is_required?: boolean
  is_active?: boolean
  display_order?: number
  help_text?: string
  validation_rules?: ValidationRules
}

export interface SaveFieldValuesInput {
  company_id: string
  entity_type: EntityType
  entity_id: string
  field_values: Record<string, string> // field_definition_id -> value
}

// =====================================================
// CUSTOM FIELDS SERVICE
// =====================================================

export class CustomFieldsService extends BaseService {
  constructor() {
    super(supabase, 'custom_field_definitions')
  }

  // =====================================================
  // FIELD DEFINITION MANAGEMENT
  // =====================================================

  /**
   * Create a new custom field definition
   * Requirement 15.3: Allow creation of custom fields
   */
  async createFieldDefinition(
    input: CreateCustomFieldInput
  ): Promise<CustomFieldDefinition> {
    try {
      // Validate field name (alphanumeric and underscores only)
      if (!/^[a-z0-9_]+$/.test(input.field_name)) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Field name must contain only lowercase letters, numbers, and underscores'
        )
      }

      // Validate field type
      const validFieldTypes: FieldType[] = [
        'text', 'number', 'date', 'datetime', 'dropdown', 
        'checkbox', 'textarea', 'email', 'phone', 'url'
      ]
      if (!validFieldTypes.includes(input.field_type)) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          `Invalid field type. Must be one of: ${validFieldTypes.join(', ')}`
        )
      }

      // Validate dropdown options
      if (input.field_type === 'dropdown') {
        if (!input.field_config?.options || input.field_config.options.length === 0) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            'Dropdown fields must have at least one option'
          )
        }
      }

      const { data, error } = await supabase
        .from('custom_field_definitions')
        .insert({
          company_id: input.company_id,
          entity_type: input.entity_type,
          field_name: input.field_name,
          field_label: input.field_label,
          field_type: input.field_type,
          field_config: input.field_config || {},
          default_value: input.default_value,
          is_required: input.is_required || false,
          is_active: true,
          display_order: input.display_order || 0,
          help_text: input.help_text,
          validation_rules: input.validation_rules || {},
          created_by: input.created_by,
        })
        .select()
        .single()

      if (error) {
        if (error.code === '23505') { // Unique constraint violation
          throw new ApiError(
            ErrorCode.CONFLICT,
            'A field with this name already exists for this entity type'
          )
        }
        throw error
      }

      return data as CustomFieldDefinition
    } catch (error) {
      console.error('Error creating custom field definition:', error)
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create custom field definition',
        { error }
      )
    }
  }

  /**
   * Get all custom field definitions for an entity type
   */
  async getFieldDefinitions(
    companyId: string,
    entityType: EntityType,
    activeOnly: boolean = true
  ): Promise<CustomFieldDefinition[]> {
    try {
      let query = supabase
        .from('custom_field_definitions')
        .select('*')
        .eq('company_id', companyId)
        .eq('entity_type', entityType)
        .order('display_order', { ascending: true })
        .order('field_label', { ascending: true })

      if (activeOnly) {
        query = query.eq('is_active', true)
      }

      const { data, error } = await query

      if (error) throw error

      return data as CustomFieldDefinition[]
    } catch (error) {
      console.error('Error fetching custom field definitions:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch custom field definitions',
        { error }
      )
    }
  }

  /**
   * Get a single custom field definition
   */
  async getFieldDefinition(id: string): Promise<CustomFieldDefinition | null> {
    try {
      const { data, error } = await supabase
        .from('custom_field_definitions')
        .select('*')
        .eq('id', id)
        .single()

      if (error) {
        if (error.code === 'PGRST116') return null
        throw error
      }

      return data as CustomFieldDefinition
    } catch (error) {
      console.error('Error fetching custom field definition:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch custom field definition',
        { error }
      )
    }
  }

  /**
   * Update a custom field definition
   */
  async updateFieldDefinition(
    id: string,
    updates: UpdateCustomFieldInput
  ): Promise<CustomFieldDefinition> {
    try {
      const { data, error } = await supabase
        .from('custom_field_definitions')
        .update(updates)
        .eq('id', id)
        .select()
        .single()

      if (error) throw error

      return data as CustomFieldDefinition
    } catch (error) {
      console.error('Error updating custom field definition:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update custom field definition',
        { error }
      )
    }
  }

  /**
   * Delete a custom field definition
   */
  async deleteFieldDefinition(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('custom_field_definitions')
        .delete()
        .eq('id', id)

      if (error) throw error
    } catch (error) {
      console.error('Error deleting custom field definition:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete custom field definition',
        { error }
      )
    }
  }

  /**
   * Reorder custom fields
   */
  async reorderFields(
    fieldIds: string[],
    startOrder: number = 0
  ): Promise<void> {
    try {
      const updates = fieldIds.map((id, index) => ({
        id,
        display_order: startOrder + index,
      }))

      for (const update of updates) {
        await supabase
          .from('custom_field_definitions')
          .update({ display_order: update.display_order })
          .eq('id', update.id)
      }
    } catch (error) {
      console.error('Error reordering custom fields:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to reorder custom fields',
        { error }
      )
    }
  }

  // =====================================================
  // FIELD VALUE MANAGEMENT
  // =====================================================

  /**
   * Get custom fields with values for an entity
   * Requirement 15.3: Retrieve custom field values
   */
  async getFieldsWithValues(
    companyId: string,
    entityType: EntityType,
    entityId: string
  ): Promise<CustomFieldWithValue[]> {
    try {
      const { data, error } = await supabase
        .rpc('get_custom_fields_for_entity', {
          p_company_id: companyId,
          p_entity_type: entityType,
          p_entity_id: entityId,
        })

      if (error) throw error

      return data.map((row: any) => ({
        id: row.field_id,
        company_id: companyId,
        entity_type: entityType,
        field_name: row.field_name,
        field_label: row.field_label,
        field_type: row.field_type,
        field_config: row.field_config,
        is_required: row.is_required,
        help_text: row.help_text,
        value: row.field_value,
        is_active: true,
        display_order: 0,
        validation_rules: {},
        created_at: '',
        updated_at: '',
      })) as CustomFieldWithValue[]
    } catch (error) {
      console.error('Error fetching custom fields with values:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch custom fields with values',
        { error }
      )
    }
  }

  /**
   * Save custom field values for an entity
   * Requirement 15.3: Save custom field values
   */
  async saveFieldValues(input: SaveFieldValuesInput): Promise<void> {
    try {
      // Validate field values against definitions
      const definitions = await this.getFieldDefinitions(
        input.company_id,
        input.entity_type
      )

      for (const definition of definitions) {
        const value = input.field_values[definition.id]

        // Check required fields
        if (definition.is_required && !value) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `${definition.field_label} is required`
          )
        }

        // Validate field value
        if (value) {
          this.validateFieldValue(definition, value)
        }
      }

      // Save values using database function
      const { error } = await supabase.rpc('save_custom_field_values', {
        p_company_id: input.company_id,
        p_entity_type: input.entity_type,
        p_entity_id: input.entity_id,
        p_field_values: input.field_values,
      })

      if (error) throw error
    } catch (error) {
      console.error('Error saving custom field values:', error)
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to save custom field values',
        { error }
      )
    }
  }

  /**
   * Get field values for an entity
   */
  async getFieldValues(
    companyId: string,
    entityType: EntityType,
    entityId: string
  ): Promise<Record<string, string>> {
    try {
      const { data, error } = await supabase
        .from('custom_field_values')
        .select('field_definition_id, field_value')
        .eq('company_id', companyId)
        .eq('entity_type', entityType)
        .eq('entity_id', entityId)

      if (error) throw error

      const values: Record<string, string> = {}
      data.forEach((row: any) => {
        values[row.field_definition_id] = row.field_value
      })

      return values
    } catch (error) {
      console.error('Error fetching custom field values:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch custom field values',
        { error }
      )
    }
  }

  /**
   * Delete field values for an entity
   */
  async deleteFieldValues(
    entityType: EntityType,
    entityId: string
  ): Promise<void> {
    try {
      const { error } = await supabase
        .from('custom_field_values')
        .delete()
        .eq('entity_type', entityType)
        .eq('entity_id', entityId)

      if (error) throw error
    } catch (error) {
      console.error('Error deleting custom field values:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete custom field values',
        { error }
      )
    }
  }

  // =====================================================
  // VALIDATION
  // =====================================================

  /**
   * Validate a field value against its definition
   * Requirement 15.3: Add custom field validation
   */
  validateFieldValue(
    definition: CustomFieldDefinition,
    value: string
  ): void {
    const { field_type, field_config, validation_rules } = definition

    // Type-specific validation
    switch (field_type) {
      case 'number':
        const numValue = parseFloat(value)
        if (isNaN(numValue)) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `${definition.field_label} must be a valid number`
          )
        }
        if (field_config.min !== undefined && numValue < field_config.min) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `${definition.field_label} must be at least ${field_config.min}`
          )
        }
        if (field_config.max !== undefined && numValue > field_config.max) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `${definition.field_label} must be at most ${field_config.max}`
          )
        }
        break

      case 'email':
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        if (!emailRegex.test(value)) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `${definition.field_label} must be a valid email address`
          )
        }
        break

      case 'phone':
        const phoneRegex = /^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,9}$/
        if (!phoneRegex.test(value)) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `${definition.field_label} must be a valid phone number`
          )
        }
        break

      case 'url':
        try {
          new URL(value)
        } catch {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `${definition.field_label} must be a valid URL`
          )
        }
        break

      case 'date':
      case 'datetime':
        const dateValue = new Date(value)
        if (isNaN(dateValue.getTime())) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `${definition.field_label} must be a valid date`
          )
        }
        if (field_config.minDate) {
          const minDate = new Date(field_config.minDate)
          if (dateValue < minDate) {
            throw new ApiError(
              ErrorCode.VALIDATION_ERROR,
              `${definition.field_label} must be on or after ${field_config.minDate}`
            )
          }
        }
        if (field_config.maxDate) {
          const maxDate = new Date(field_config.maxDate)
          if (dateValue > maxDate) {
            throw new ApiError(
              ErrorCode.VALIDATION_ERROR,
              `${definition.field_label} must be on or before ${field_config.maxDate}`
            )
          }
        }
        break

      case 'dropdown':
        if (field_config.options && !field_config.options.includes(value)) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `${definition.field_label} must be one of: ${field_config.options.join(', ')}`
          )
        }
        break

      case 'text':
      case 'textarea':
        if (field_config.minLength && value.length < field_config.minLength) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `${definition.field_label} must be at least ${field_config.minLength} characters`
          )
        }
        if (field_config.maxLength && value.length > field_config.maxLength) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `${definition.field_label} must be at most ${field_config.maxLength} characters`
          )
        }
        if (field_config.pattern) {
          const regex = new RegExp(field_config.pattern)
          if (!regex.test(value)) {
            throw new ApiError(
              ErrorCode.VALIDATION_ERROR,
              `${definition.field_label} format is invalid`
            )
          }
        }
        break
    }

    // Additional validation rules
    if (validation_rules.minLength && value.length < validation_rules.minLength) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        `${definition.field_label} must be at least ${validation_rules.minLength} characters`
      )
    }

    if (validation_rules.maxLength && value.length > validation_rules.maxLength) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        `${definition.field_label} must be at most ${validation_rules.maxLength} characters`
      )
    }

    if (validation_rules.pattern) {
      const regex = new RegExp(validation_rules.pattern)
      if (!regex.test(value)) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          `${definition.field_label} format is invalid`
        )
      }
    }
  }

  // =====================================================
  // UTILITY METHODS
  // =====================================================

  /**
   * Get all entity types that support custom fields
   */
  getSupportedEntityTypes(): EntityType[] {
    return [
      'product',
      'customer',
      'supplier',
      'sales_order',
      'purchase_order',
      'quotation',
      'invoice',
      'employee',
      'warehouse',
      'lead',
      'opportunity',
    ]
  }

  /**
   * Get all supported field types
   */
  getSupportedFieldTypes(): FieldType[] {
    return [
      'text',
      'number',
      'date',
      'datetime',
      'dropdown',
      'checkbox',
      'textarea',
      'email',
      'phone',
      'url',
    ]
  }

  /**
   * Get field type display name
   */
  getFieldTypeLabel(fieldType: FieldType): string {
    const labels: Record<FieldType, string> = {
      text: 'Text',
      number: 'Number',
      date: 'Date',
      datetime: 'Date & Time',
      dropdown: 'Dropdown',
      checkbox: 'Checkbox',
      textarea: 'Text Area',
      email: 'Email',
      phone: 'Phone',
      url: 'URL',
    }
    return labels[fieldType] || fieldType
  }

  /**
   * Get entity type display name
   */
  getEntityTypeLabel(entityType: EntityType): string {
    const labels: Record<EntityType, string> = {
      product: 'Product',
      customer: 'Customer',
      supplier: 'Supplier',
      sales_order: 'Sales Order',
      purchase_order: 'Purchase Order',
      quotation: 'Quotation',
      invoice: 'Invoice',
      employee: 'Employee',
      warehouse: 'Warehouse',
      lead: 'Lead',
      opportunity: 'Opportunity',
    }
    return labels[entityType] || entityType
  }
}

// Export singleton instance
export const customFieldsService = new CustomFieldsService()

