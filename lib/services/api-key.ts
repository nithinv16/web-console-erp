// @ts-nocheck
/**
 * API Key Management Service
 * 
 * Handles generation, validation, and management of API keys for external integrations
 */

import { createServerClient } from '@/lib/api/client'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import crypto from 'crypto'

export interface ApiKey {
  id: string
  company_id: string
  name: string
  key_prefix: string
  key_hash: string
  permissions: string[]
  rate_limit: number
  ip_whitelist?: string[]
  is_active: boolean
  last_used_at?: string
  expires_at?: string
  created_by: string
  created_at: string
  updated_at: string
}

export interface CreateApiKeyInput {
  name: string
  permissions: string[]
  rate_limit?: number
  ip_whitelist?: string[]
  expires_at?: string
}

export interface ApiKeyValidationResult {
  valid: boolean
  api_key?: ApiKey
  error?: string
}

export class ApiKeyService {
  private supabase: ReturnType<typeof createServerClient>

  constructor(supabase: ReturnType<typeof createServerClient>) {
    this.supabase = supabase
  }

  /**
   * Generate a new API key
   */
  async generateApiKey(
    companyId: string,
    userId: string,
    input: CreateApiKeyInput
  ): Promise<{ apiKey: ApiKey; plainKey: string }> {
    try {
      // Generate a secure random API key
      const plainKey = this.generateSecureKey()
      const keyPrefix = plainKey.substring(0, 8)
      const keyHash = this.hashKey(plainKey)

      // Insert into database
      const { data, error } = await this.supabase
        .from('api_keys')
        .insert({
          company_id: companyId,
          name: input.name,
          key_prefix: keyPrefix,
          key_hash: keyHash,
          permissions: input.permissions,
          rate_limit: input.rate_limit || 1000,
          ip_whitelist: input.ip_whitelist,
          expires_at: input.expires_at,
          is_active: true,
          created_by: userId,
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create API key',
          { error }
        )
      }

      return {
        apiKey: data,
        plainKey, // Return plain key only once
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to generate API key',
        { error }
      )
    }
  }

  /**
   * Validate an API key
   */
  async validateApiKey(
    plainKey: string,
    ipAddress?: string
  ): Promise<ApiKeyValidationResult> {
    try {
      const keyPrefix = plainKey.substring(0, 8)
      const keyHash = this.hashKey(plainKey)

      // Find API key by prefix and hash
      const { data, error } = await this.supabase
        .from('api_keys')
        .select('*')
        .eq('key_prefix', keyPrefix)
        .eq('key_hash', keyHash)
        .eq('is_active', true)
        .maybeSingle()

      if (error) {
        return {
          valid: false,
          error: 'Database error during validation',
        }
      }

      if (!data) {
        return {
          valid: false,
          error: 'Invalid API key',
        }
      }

      // Check expiration
      if (data.expires_at && new Date(data.expires_at) < new Date()) {
        return {
          valid: false,
          error: 'API key has expired',
        }
      }

      // Check IP whitelist
      if (ipAddress && data.ip_whitelist && data.ip_whitelist.length > 0) {
        if (!data.ip_whitelist.includes(ipAddress)) {
          return {
            valid: false,
            error: 'IP address not whitelisted',
          }
        }
      }

      // Update last used timestamp
      await this.updateLastUsed(data.id)

      return {
        valid: true,
        api_key: data,
      }
    } catch (error) {
      return {
        valid: false,
        error: 'Validation error',
      }
    }
  }

  /**
   * List API keys for a company
   */
  async listApiKeys(companyId: string): Promise<ApiKey[]> {
    try {
      const { data, error } = await this.supabase
        .from('api_keys')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to list API keys',
          { error }
        )
      }

      return data || []
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to list API keys',
        { error }
      )
    }
  }

  /**
   * Revoke an API key
   */
  async revokeApiKey(apiKeyId: string, companyId: string): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('api_keys')
        .update({ is_active: false })
        .eq('id', apiKeyId)
        .eq('company_id', companyId)

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to revoke API key',
          { error }
        )
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to revoke API key',
        { error }
      )
    }
  }

  /**
   * Update API key permissions
   */
  async updateApiKey(
    apiKeyId: string,
    companyId: string,
    updates: Partial<Pick<ApiKey, 'name' | 'permissions' | 'rate_limit' | 'ip_whitelist'>>
  ): Promise<ApiKey> {
    try {
      const { data, error } = await this.supabase
        .from('api_keys')
        .update(updates)
        .eq('id', apiKeyId)
        .eq('company_id', companyId)
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to update API key',
          { error }
        )
      }

      return data
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to update API key',
        { error }
      )
    }
  }

  /**
   * Generate a secure random key
   */
  private generateSecureKey(): string {
    const prefix = 'sk_live_'
    const randomBytes = crypto.randomBytes(32)
    const key = randomBytes.toString('base64url')
    return `${prefix}${key}`
  }

  /**
   * Hash an API key for storage
   */
  private hashKey(key: string): string {
    return crypto.createHash('sha256').update(key).digest('hex')
  }

  /**
   * Update last used timestamp
   */
  private async updateLastUsed(apiKeyId: string): Promise<void> {
    await this.supabase
      .from('api_keys')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', apiKeyId)
  }
}
