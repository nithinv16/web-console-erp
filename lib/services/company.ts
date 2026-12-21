import { createClient } from '@/lib/supabase'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import type { Database } from '@/types/database'

type Company = Database['public']['Tables']['companies']['Row']
type CompanyInsert = Database['public']['Tables']['companies']['Insert']
type CompanyUpdate = Database['public']['Tables']['companies']['Update']

interface CompanySettings {
  fiscal_year_start?: string
  fiscal_year_end?: string
  currency?: string
  date_format?: string
  number_format?: string
  timezone?: string
  tax_settings?: {
    gst_enabled?: boolean
    default_tax_rate?: number
  }
  [key: string]: any
}

interface CompanyWithSettings extends Company {
  settings: CompanySettings
}

export class CompanyService extends BaseService<Company> {
  constructor() {
    const supabase = createClient()
    super(supabase, 'companies')
  }

  /**
   * Handle errors consistently
   */
  protected handleError(error: any, operation: string): never {
    if (error instanceof ApiError) {
      throw error
    }
    throw new ApiError(
      ErrorCode.INTERNAL_ERROR,
      `Error ${operation}: ${error.message || 'Unknown error'}`,
      { originalError: error }
    )
  }

  /**
   * Get company by ID with settings
   */
  async getCompanyById(companyId: string): Promise<CompanyWithSettings> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('id', companyId)
        .maybeSingle()

      if (error) throw error
      if (!data) {
        throw new ApiError(
          ErrorCode.NOT_FOUND,
          `Company with ID ${companyId} not found`
        )
      }

      return data as CompanyWithSettings
    } catch (error) {
      throw this.handleError(error, 'fetching company')
    }
  }

  /**
   * Get all companies for current user
   */
  async getUserCompanies(userId: string): Promise<Company[]> {
    try {
      // Get user's profile to find their companies
      const { data: profile, error: profileError } = await this.supabase
        .from('profiles')
        .select('company_id')
        .eq('id', userId)
        .single()

      if (profileError) throw profileError

      // For now, return the user's company
      // In future, this can be extended to support multiple companies per user
      if (!profile?.company_id) {
        return []
      }

      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('id', profile.company_id)

      if (error) throw error
      return data || []
    } catch (error) {
      throw this.handleError(error, 'fetching user companies')
    }
  }

  /**
   * Create a new company
   */
  async createCompany(companyData: CompanyInsert): Promise<Company> {
    try {
      this.assertValid(companyData, true)

      const { data, error } = await this.supabase
        .from(this.tableName)
        .insert(companyData)
        .select()
        .single()

      if (error) throw error
      if (!data) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create company')
      }

      return data
    } catch (error) {
      throw this.handleError(error, 'creating company')
    }
  }

  /**
   * Update company details
   */
  async updateCompany(
    companyId: string,
    updates: CompanyUpdate
  ): Promise<Company> {
    try {
      this.assertValid(updates, false)

      const { data, error } = await this.supabase
        .from(this.tableName)
        .update(updates)
        .eq('id', companyId)
        .select()
        .maybeSingle()

      if (error) throw error
      if (!data) {
        throw new ApiError(
          ErrorCode.NOT_FOUND,
          `Company with ID ${companyId} not found`
        )
      }

      return data
    } catch (error) {
      throw this.handleError(error, 'updating company')
    }
  }

  /**
   * Update company settings
   */
  async updateCompanySettings(
    companyId: string,
    settings: CompanySettings
  ): Promise<Company> {
    try {
      // Get current company data
      const company = await this.getCompanyById(companyId)

      // Merge settings
      const updatedSettings = {
        ...((company.settings as CompanySettings) || {}),
        ...settings,
      }

      return await this.updateCompany(companyId, {
        settings: updatedSettings as any,
      })
    } catch (error) {
      throw this.handleError(error, 'updating company settings')
    }
  }

  /**
   * Upload company logo
   */
  async uploadCompanyLogo(
    companyId: string,
    file: File
  ): Promise<{ url: string; path: string }> {
    try {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp']
      if (!allowedTypes.includes(file.type)) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Invalid file type. Only JPEG, PNG, and WebP images are allowed.'
        )
      }

      // Validate file size (max 5MB)
      const maxSize = 5 * 1024 * 1024
      if (file.size > maxSize) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'File size exceeds 5MB limit.'
        )
      }

      // Generate unique file name
      const fileExt = file.name.split('.').pop()
      const fileName = `${companyId}-${Date.now()}.${fileExt}`
      const filePath = `company-logos/${fileName}`

      // Upload to Supabase Storage
      const { data: uploadData, error: uploadError } = await this.supabase.storage
        .from('company-assets')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: true,
        })

      if (uploadError) throw uploadError

      // Get public URL
      const { data: urlData } = this.supabase.storage
        .from('company-assets')
        .getPublicUrl(filePath)

      // Update company with logo URL
      await this.updateCompany(companyId, {
        logo_url: urlData.publicUrl,
      })

      return {
        url: urlData.publicUrl,
        path: filePath,
      }
    } catch (error) {
      throw this.handleError(error, 'uploading company logo')
    }
  }

  /**
   * Delete company logo
   */
  async deleteCompanyLogo(companyId: string): Promise<void> {
    try {
      const company = await this.getCompanyById(companyId)

      if (company.logo_url) {
        // Extract file path from URL
        const urlParts = company.logo_url.split('company-assets/')
        if (urlParts.length > 1) {
          const filePath = urlParts[1]

          // Delete from storage
          const { error: deleteError } = await this.supabase.storage
            .from('company-assets')
            .remove([`company-logos/${filePath}`])

          if (deleteError) {
            console.error('Error deleting logo from storage:', deleteError)
          }
        }

        // Update company to remove logo URL
        await this.updateCompany(companyId, {
          logo_url: undefined,
        })
      }
    } catch (error) {
      throw this.handleError(error, 'deleting company logo')
    }
  }

  /**
   * Get company subscription status
   */
  async getSubscriptionStatus(companyId: string): Promise<{
    plan: string
    status: string
    expiresAt?: string
  }> {
    try {
      const company = await this.getCompanyById(companyId)

      return {
        plan: company.subscription_plan || 'free',
        status: company.subscription_status || 'active',
        expiresAt: company.subscription_expires_at || undefined,
      }
    } catch (error) {
      throw this.handleError(error, 'fetching subscription status')
    }
  }

  /**
   * Throw VALIDATION_ERROR (before any write) when the data is invalid.
   */
  private assertValid(data: Partial<CompanyInsert>, requireName: boolean): void {
    const { errors } = this.validateCompanyData(data)
    if (requireName && (!data.name || !String(data.name).trim())) {
      errors.unshift('Company name is required')
    }
    if (errors.length > 0) {
      throw new ApiError(ErrorCode.VALIDATION_ERROR, errors.join('; '), { errors })
    }
  }

  /**
   * Validate company data
   */
  validateCompanyData(data: Partial<CompanyInsert>): {
    isValid: boolean
    errors: string[]
  } {
    const errors: string[] = []

    if (data.name && data.name.trim().length < 2) {
      errors.push('Company name must be at least 2 characters long')
    }

    if (data.gst_number && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(data.gst_number)) {
      errors.push('Invalid GST number format')
    }

    if (data.pan_number && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(data.pan_number)) {
      errors.push('Invalid PAN number format')
    }

    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      errors.push('Invalid email format')
    }

    if (data.phone && !/^[0-9]{10}$/.test(data.phone.replace(/[^0-9]/g, ''))) {
      errors.push('Invalid phone number format')
    }

    return {
      isValid: errors.length === 0,
      errors,
    }
  }
}

// Export singleton instance
export const companyService = new CompanyService()
