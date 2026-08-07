/**
 * PIN Code Validation Hook
 * 
 * React hook for validating PIN codes in forms
 * 
 * Requirements: 3.10
 * 
 * Usage:
 * ```tsx
 * const { validatePINCode, isValidating, validationResult } = usePINCodeValidation();
 * 
 * const handlePINCodeChange = async (pincode: string, stateCode: string) => {
 *   const result = await validatePINCode(pincode, stateCode);
 *   if (!result.is_valid) {
 *     // Show error
 *   }
 * };
 * ```
 */

import { useState, useCallback } from 'react';

export interface PINCodeValidationResult {
  is_valid: boolean;
  actual_state_code: string | null;
  actual_state_name: string | null;
  message: string;
  severity: 'success' | 'warning' | 'error';
}

export interface PINCodeDetails {
  pincode: string;
  state_code: string;
  state_name: string;
  district: string | null;
  city: string | null;
  area: string | null;
}

export interface PINCodeSearchResult {
  pincode: string;
  state_code: string;
  state_name: string;
  district: string | null;
  city: string | null;
  area: string | null;
  display_text: string;
}

export interface AddressValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  suggestions: string[];
  pincode_details?: PINCodeDetails;
}

export function usePINCodeValidation() {
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<PINCodeValidationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  /**
   * Validate PIN code against state
   */
  const validatePINCode = useCallback(async (
    pincode: string,
    stateCode: string
  ): Promise<PINCodeValidationResult | null> => {
    setIsValidating(true);
    setError(null);

    try {
      const response = await fetch('/api/pincode/validate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          pincode: pincode.trim(),
          state_code: stateCode.trim().toUpperCase()
        }),
      });

      const data = await response.json();

      if (!data.success) {
        setError(data.error?.message || 'Validation failed');
        return null;
      }

      setValidationResult(data.data);
      return data.data;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to validate PIN code';
      setError(errorMessage);
      return null;
    } finally {
      setIsValidating(false);
    }
  }, []);

  /**
   * Get PIN code details
   */
  const getPINCodeDetails = useCallback(async (
    pincode: string
  ): Promise<PINCodeDetails | null> => {
    setIsValidating(true);
    setError(null);

    try {
      const response = await fetch(`/api/pincode/${pincode.trim()}`);
      const data = await response.json();

      if (!data.success) {
        if (response.status === 404) {
          setError('PIN code not found');
        } else {
          setError(data.error?.message || 'Failed to get PIN code details');
        }
        return null;
      }

      return data.data;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to get PIN code details';
      setError(errorMessage);
      return null;
    } finally {
      setIsValidating(false);
    }
  }, []);

  /**
   * Search PIN codes
   */
  const searchPINCode = useCallback(async (
    searchTerm: string,
    limit: number = 10
  ): Promise<PINCodeSearchResult[]> => {
    setIsValidating(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/pincode/search?q=${encodeURIComponent(searchTerm)}&limit=${limit}`
      );
      const data = await response.json();

      if (!data.success) {
        setError(data.error?.message || 'Search failed');
        return [];
      }

      return data.data;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to search PIN codes';
      setError(errorMessage);
      return [];
    } finally {
      setIsValidating(false);
    }
  }, []);

  /**
   * Validate complete address
   */
  const validateAddress = useCallback(async (address: {
    pincode?: string;
    state?: string;
    state_code?: string;
    city?: string;
    district?: string;
  }): Promise<AddressValidationResult | null> => {
    setIsValidating(true);
    setError(null);

    try {
      const response = await fetch('/api/pincode/validate-address', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(address),
      });

      const data = await response.json();

      if (!data.success) {
        setError(data.error?.message || 'Address validation failed');
        return null;
      }

      return data.data;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to validate address';
      setError(errorMessage);
      return null;
    } finally {
      setIsValidating(false);
    }
  }, []);

  /**
   * Clear validation state
   */
  const clearValidation = useCallback(() => {
    setValidationResult(null);
    setError(null);
  }, []);

  return {
    validatePINCode,
    getPINCodeDetails,
    searchPINCode,
    validateAddress,
    isValidating,
    validationResult,
    error,
    clearValidation
  };
}
