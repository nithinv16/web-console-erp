// @ts-nocheck
/**
 * GSTIN Portal Validator
 * 
 * Real-time GSTIN validation against GST portal.
 * Provides business details and validation status.
 * 
 * Task: 21.7 - Add GSTIN validation
 * Requirements: 22.6
 */

import { validateGSTIN, GSTINValidationResult } from '@/lib/utils/gstin-validator';

// ============================================================================
// Types
// ============================================================================

export interface GSTINPortalValidationResult extends GSTINValidationResult {
  portalStatus?: 'active' | 'cancelled' | 'suspended' | 'not_found' | 'error';
  businessName?: string;
  businessType?: string;
  registrationDate?: Date;
  lastUpdated?: Date;
  principalPlaceOfBusiness?: string;
  additionalPlacesOfBusiness?: string[];
  natureOfBusiness?: string[];
  portalValidated: boolean;
  portalValidationTimestamp?: Date;
  cacheHit: boolean;
}

export interface GSTINValidationCache {
  gstin: string;
  result: GSTINPortalValidationResult;
  timestamp: Date;
  expiresAt: Date;
}

// ============================================================================
// GSTIN Portal Validator Service
// ============================================================================

export class GSTINPortalValidator {
  private cache: Map<string, GSTINValidationCache> = new Map();
  private cacheExpiryHours = 24; // Cache for 24 hours
  private apiEndpoint = process.env.GST_PORTAL_API_ENDPOINT || '';
  private apiKey = process.env.GST_PORTAL_API_KEY || '';
  private enablePortalValidation = process.env.ENABLE_GST_PORTAL_VALIDATION === 'true';

  /**
   * Validate GSTIN with portal check
   */
  async validateWithPortal(gstin: string): Promise<GSTINPortalValidationResult> {
    // First, perform local validation
    const localValidation = validateGSTIN(gstin);
    
    const result: GSTINPortalValidationResult = {
      ...localValidation,
      portalValidated: false,
      cacheHit: false,
    };

    // If local validation fails, don't bother with portal check
    if (!localValidation.valid) {
      return result;
    }

    // Check cache first
    const cached = this.getFromCache(gstin);
    if (cached) {
      return {
        ...cached,
        cacheHit: true,
      };
    }

    // Perform portal validation if enabled
    if (this.enablePortalValidation && this.apiEndpoint && this.apiKey) {
      try {
        const portalData = await this.fetchFromPortal(gstin);
        Object.assign(result, portalData);
        result.portalValidated = true;
        result.portalValidationTimestamp = new Date();

        // Update risk level based on portal status
        if (portalData.portalStatus === 'cancelled' || portalData.portalStatus === 'suspended') {
          result.valid = false;
          result.errors.push(`GSTIN is ${portalData.portalStatus} on GST portal`);
          result.riskLevel = 'critical';
        } else if (portalData.portalStatus === 'not_found') {
          result.valid = false;
          result.errors.push('GSTIN not found on GST portal');
          result.riskLevel = 'critical';
        } else if (portalData.portalStatus === 'active') {
          result.riskLevel = 'low';
        }

        // Cache the result
        this.addToCache(gstin, result);
      } catch (error) {
        console.error('GST portal validation error:', error);
        result.warnings.push('Unable to validate against GST portal - using local validation only');
        result.portalStatus = 'error';
      }
    } else {
      result.warnings.push('GST portal validation is disabled - using local validation only');
    }

    return result;
  }

  /**
   * Fetch GSTIN details from GST portal
   */
  private async fetchFromPortal(gstin: string): Promise<Partial<GSTINPortalValidationResult>> {
    // Note: This is a placeholder implementation
    // In production, you would integrate with actual GST portal API
    // Options include:
    // 1. GST Suvidha Provider (GSP) APIs
    // 2. Third-party GST verification services (e.g., Karza, Signzy)
    // 3. Direct GST portal API (requires authentication)

    const response = await fetch(`${this.apiEndpoint}/verify-gstin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({ gstin }),
    });

    if (!response.ok) {
      throw new Error(`GST portal API error: ${response.statusText}`);
    }

    const data = await response.json();

    return {
      portalStatus: this.mapPortalStatus(data.status),
      businessName: data.legalName || data.tradeName,
      businessType: data.constitutionOfBusiness,
      registrationDate: data.registrationDate ? new Date(data.registrationDate) : undefined,
      lastUpdated: data.lastUpdatedDate ? new Date(data.lastUpdatedDate) : undefined,
      principalPlaceOfBusiness: data.principalPlaceOfBusiness,
      additionalPlacesOfBusiness: data.additionalPlacesOfBusiness || [],
      natureOfBusiness: data.natureOfBusinessActivities || [],
    };
  }

  /**
   * Map portal status to our enum
   */
  private mapPortalStatus(status: string): GSTINPortalValidationResult['portalStatus'] {
    const statusLower = status?.toLowerCase() || '';
    
    if (statusLower.includes('active')) return 'active';
    if (statusLower.includes('cancel')) return 'cancelled';
    if (statusLower.includes('suspend')) return 'suspended';
    if (statusLower.includes('not found') || statusLower.includes('invalid')) return 'not_found';
    
    return 'error';
  }

  /**
   * Get validation result from cache
   */
  private getFromCache(gstin: string): GSTINPortalValidationResult | null {
    const cached = this.cache.get(gstin);
    
    if (!cached) return null;
    
    // Check if cache has expired
    if (new Date() > cached.expiresAt) {
      this.cache.delete(gstin);
      return null;
    }
    
    return cached.result;
  }

  /**
   * Add validation result to cache
   */
  private addToCache(gstin: string, result: GSTINPortalValidationResult): void {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.cacheExpiryHours * 60 * 60 * 1000);
    
    this.cache.set(gstin, {
      gstin,
      result,
      timestamp: now,
      expiresAt,
    });
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Clear expired cache entries
   */
  clearExpiredCache(): void {
    const now = new Date();
    for (const [gstin, cached] of this.cache.entries()) {
      if (now > cached.expiresAt) {
        this.cache.delete(gstin);
      }
    }
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; entries: string[] } {
    return {
      size: this.cache.size,
      entries: Array.from(this.cache.keys()),
    };
  }

  /**
   * Batch validate multiple GSTINs
   */
  async validateBatch(gstins: string[]): Promise<GSTINPortalValidationResult[]> {
    const results = await Promise.all(
      gstins.map(gstin => this.validateWithPortal(gstin))
    );
    return results;
  }

  /**
   * Set cache expiry hours
   */
  setCacheExpiryHours(hours: number): void {
    this.cacheExpiryHours = hours;
  }
}

// Export singleton instance
export const gstinPortalValidator = new GSTINPortalValidator();

