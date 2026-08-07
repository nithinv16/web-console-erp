// @ts-nocheck
/**
 * PIN Code Validation Service
 * 
 * Validates Indian PIN codes against state boundaries and provides
 * PIN code lookup functionality.
 * 
 * Requirements: 3.10
 * 
 * Features:
 * - Validate PIN code against state boundaries
 * - Get PIN code details (state, district, city, area)
 * - Search PIN codes by location
 * - Alert on mismatches
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// ============================================================================
// Type Definitions
// ============================================================================

export interface PINCodeDetails {
  pincode: string;
  state_code: string;
  state_name: string;
  district: string | null;
  city: string | null;
  area: string | null;
}

export interface PINCodeValidationResult {
  is_valid: boolean;
  actual_state_code: string | null;
  actual_state_name: string | null;
  message: string;
  severity: 'success' | 'warning' | 'error';
}

export interface PINCodeSearchResult {
  pincode: string;
  state_code: string;
  state_name: string;
  district: string | null;
  city: string | null;
  area: string | null;
  display_text: string; // Formatted for display
}

// ============================================================================
// PIN Code Validator Class
// ============================================================================

export class PINCodeValidator {
  private cache: Map<string, PINCodeDetails> = new Map();
  private cacheExpiry: number = 0;
  private readonly CACHE_TTL = 3600000; // 1 hour in milliseconds

  /**
   * Validate PIN code format
   * Requirement 3.10: Validate PIN codes
   */
  validateFormat(pincode: string): { valid: boolean; error?: string } {
    // Remove any whitespace
    const cleanPincode = pincode.trim();

    // Check length
    if (cleanPincode.length !== 6) {
      return {
        valid: false,
        error: 'PIN code must be exactly 6 digits'
      };
    }

    // Check if numeric
    if (!/^\d{6}$/.test(cleanPincode)) {
      return {
        valid: false,
        error: 'PIN code must contain only digits'
      };
    }

    // Check if starts with valid digit (1-9, not 0)
    if (cleanPincode[0] === '0') {
      return {
        valid: false,
        error: 'PIN code cannot start with 0'
      };
    }

    return { valid: true };
  }

  /**
   * Validate PIN code against state
   * Requirement 3.10: Alert if mismatch detected
   */
  async validatePINCodeState(
    pincode: string,
    stateCode: string
  ): Promise<PINCodeValidationResult> {
    try {
      // Validate format first
      const formatValidation = this.validateFormat(pincode);
      if (!formatValidation.valid) {
        return {
          is_valid: false,
          actual_state_code: null,
          actual_state_name: null,
          message: formatValidation.error || 'Invalid PIN code format',
          severity: 'error'
        };
      }

      // Call database function to validate
      const { data, error } = await supabase
        .rpc('validate_pincode_state', {
          p_pincode: pincode.trim(),
          p_state_code: stateCode.toUpperCase()
        });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to validate PIN code',
          { error: error.message }
        );
      }

      if (!data || data.length === 0) {
        return {
          is_valid: false,
          actual_state_code: null,
          actual_state_name: null,
          message: 'PIN code not found in database',
          severity: 'warning'
        };
      }

      const result = data[0];

      return {
        is_valid: result.is_valid,
        actual_state_code: result.actual_state_code,
        actual_state_name: result.actual_state_name,
        message: result.message,
        severity: result.is_valid ? 'success' : 'error'
      };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to validate PIN code',
        { error: error instanceof Error ? error.message : 'Unknown error' }
      );
    }
  }

  /**
   * Get PIN code details
   * Requirement 3.10: Provide PIN code information
   */
  async getPINCodeDetails(pincode: string): Promise<PINCodeDetails | null> {
    try {
      // Validate format first
      const formatValidation = this.validateFormat(pincode);
      if (!formatValidation.valid) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          formatValidation.error || 'Invalid PIN code format'
        );
      }

      const cleanPincode = pincode.trim();

      // Check cache first
      if (this.cache.has(cleanPincode) && Date.now() < this.cacheExpiry) {
        return this.cache.get(cleanPincode)!;
      }

      // Call database function
      const { data, error } = await supabase
        .rpc('get_pincode_details', {
          p_pincode: cleanPincode
        });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to get PIN code details',
          { error: error.message }
        );
      }

      if (!data || data.length === 0) {
        return null;
      }

      const details: PINCodeDetails = data[0];

      // Update cache
      this.cache.set(cleanPincode, details);
      if (Date.now() >= this.cacheExpiry) {
        this.cacheExpiry = Date.now() + this.CACHE_TTL;
      }

      return details;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get PIN code details',
        { error: error instanceof Error ? error.message : 'Unknown error' }
      );
    }
  }

  /**
   * Search PIN codes by location
   * Requirement 3.10: Help users find correct PIN codes
   */
  async searchPINCode(
    searchTerm: string,
    limit: number = 10
  ): Promise<PINCodeSearchResult[]> {
    try {
      if (!searchTerm || searchTerm.trim().length < 2) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Search term must be at least 2 characters'
        );
      }

      const { data, error } = await supabase
        .rpc('search_pincodes', {
          p_search_term: searchTerm.trim(),
          p_limit: limit
        });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to search PIN codes',
          { error: error.message }
        );
      }

      if (!data || data.length === 0) {
        return [];
      }

      // Format results for display
      return data.map((item: any) => ({
        pincode: item.pincode,
        state_code: item.state_code,
        state_name: item.state_name,
        district: item.district,
        city: item.city,
        area: item.area,
        display_text: this.formatDisplayText(item)
      }));
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to search PIN codes',
        { error: error instanceof Error ? error.message : 'Unknown error' }
      );
    }
  }

  /**
   * Format PIN code details for display
   */
  private formatDisplayText(details: any): string {
    const parts: string[] = [details.pincode];

    if (details.area) parts.push(details.area);
    if (details.city) parts.push(details.city);
    if (details.district && details.district !== details.city) {
      parts.push(details.district);
    }
    parts.push(details.state_name);

    return parts.join(', ');
  }

  /**
   * Validate address with PIN code
   * Comprehensive validation for customer/company addresses
   */
  async validateAddress(address: {
    pincode?: string;
    state?: string;
    state_code?: string;
    city?: string;
    district?: string;
  }): Promise<{
    valid: boolean;
    errors: string[];
    warnings: string[];
    suggestions: string[];
    pincode_details?: PINCodeDetails;
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];
    const suggestions: string[] = [];
    let pincodeDetails: PINCodeDetails | null = null;

    try {
      // Check if PIN code is provided
      if (!address.pincode) {
        warnings.push('PIN code is not provided');
        return {
          valid: true,
          errors,
          warnings,
          suggestions
        };
      }

      // Validate PIN code format
      const formatValidation = this.validateFormat(address.pincode);
      if (!formatValidation.valid) {
        errors.push(formatValidation.error || 'Invalid PIN code format');
        return {
          valid: false,
          errors,
          warnings,
          suggestions
        };
      }

      // Get PIN code details
      pincodeDetails = await this.getPINCodeDetails(address.pincode);

      if (!pincodeDetails) {
        warnings.push('PIN code not found in database - unable to validate');
        suggestions.push('Please verify the PIN code is correct');
        return {
          valid: true,
          errors,
          warnings,
          suggestions
        };
      }

      // Validate state if provided
      if (address.state_code) {
        if (pincodeDetails.state_code !== address.state_code.toUpperCase()) {
          errors.push(
            `PIN code ${address.pincode} belongs to ${pincodeDetails.state_name} (${pincodeDetails.state_code}), ` +
            `but ${address.state_code} was provided`
          );
          suggestions.push(`Change state to ${pincodeDetails.state_name}`);
        }
      } else if (address.state) {
        // Check state name match (case-insensitive)
        if (pincodeDetails.state_name.toLowerCase() !== address.state.toLowerCase()) {
          warnings.push(
            `State name mismatch: PIN code belongs to ${pincodeDetails.state_name}, ` +
            `but "${address.state}" was provided`
          );
          suggestions.push(`Change state to ${pincodeDetails.state_name}`);
        }
      }

      // Validate city if provided
      if (address.city && pincodeDetails.city) {
        if (pincodeDetails.city.toLowerCase() !== address.city.toLowerCase()) {
          warnings.push(
            `City mismatch: PIN code belongs to ${pincodeDetails.city}, ` +
            `but "${address.city}" was provided`
          );
          suggestions.push(`Change city to ${pincodeDetails.city}`);
        }
      }

      // Validate district if provided
      if (address.district && pincodeDetails.district) {
        if (pincodeDetails.district.toLowerCase() !== address.district.toLowerCase()) {
          warnings.push(
            `District mismatch: PIN code belongs to ${pincodeDetails.district}, ` +
            `but "${address.district}" was provided`
          );
        }
      }

      return {
        valid: errors.length === 0,
        errors,
        warnings,
        suggestions,
        pincode_details: pincodeDetails
      };
    } catch (error) {
      errors.push('Failed to validate address: ' + (error instanceof Error ? error.message : 'Unknown error'));
      return {
        valid: false,
        errors,
        warnings,
        suggestions,
        pincode_details: pincodeDetails || undefined
      };
    }
  }

  /**
   * Get state code from PIN code
   * Helper method for quick state lookup
   */
  async getStateFromPINCode(pincode: string): Promise<string | null> {
    const details = await this.getPINCodeDetails(pincode);
    return details?.state_code || null;
  }

  /**
   * Bulk validate PIN codes
   * Useful for data import/migration
   */
  async bulkValidatePINCode(
    pincodes: string[]
  ): Promise<Map<string, PINCodeValidationResult>> {
    const results = new Map<string, PINCodeValidationResult>();

    for (const pincode of pincodes) {
      try {
        const details = await this.getPINCodeDetails(pincode);
        if (details) {
          results.set(pincode, {
            is_valid: true,
            actual_state_code: details.state_code,
            actual_state_name: details.state_name,
            message: 'Valid PIN code',
            severity: 'success'
          });
        } else {
          results.set(pincode, {
            is_valid: false,
            actual_state_code: null,
            actual_state_name: null,
            message: 'PIN code not found',
            severity: 'warning'
          });
        }
      } catch (error) {
        results.set(pincode, {
          is_valid: false,
          actual_state_code: null,
          actual_state_name: null,
          message: error instanceof Error ? error.message : 'Validation failed',
          severity: 'error'
        });
      }
    }

    return results;
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.clear();
    this.cacheExpiry = 0;
  }
}

// ============================================================================
// Export singleton instance
// ============================================================================

export const pincodeValidator = new PINCodeValidator();
