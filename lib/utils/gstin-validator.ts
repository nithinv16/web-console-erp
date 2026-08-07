/**
 * GSTIN Validator Utility
 * 
 * Comprehensive GSTIN validation including format check, checksum validation,
 * and fake pattern detection.
 * 
 * Requirement: 12.3 - GSTIN validation and fraud detection
 */

// ============================================================================
// GSTIN Structure
// ============================================================================
// Format: 22AAAAA0000A1Z5
// Position 1-2: State Code (01-37)
// Position 3-12: PAN of the business
// Position 13: Entity number (1-9, A-Z)
// Position 14: Letter 'Z' (reserved for future use)
// Position 15: Check digit

// ============================================================================
// Constants
// ============================================================================

const STATE_CODES = [
  '01', '02', '03', '04', '05', '06', '07', '08', '09', '10',
  '11', '12', '13', '14', '15', '16', '17', '18', '19', '20',
  '21', '22', '23', '24', '25', '26', '27', '28', '29', '30',
  '31', '32', '33', '34', '35', '36', '37'
];

const STATE_NAMES: Record<string, string> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman and Diu',
  '26': 'Dadra and Nagar Haveli',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh (New)'
};

// Known fake GSTIN patterns
const FAKE_PATTERNS = [
  /^00[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, // Invalid state code 00
  /^99[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, // Invalid state code 99
  /^[0-9]{2}AAAAA[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, // Repeated A's in PAN
  /^[0-9]{2}[A-Z]{5}0000[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, // All zeros in PAN digits
  /^[0-9]{2}[A-Z]{5}1111[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, // Repeated 1's
  /^[0-9]{2}[A-Z]{5}9999[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, // Repeated 9's
  /^[0-9]{2}XXXXX[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, // Repeated X's
  /^[0-9]{2}ZZZZZ[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, // Repeated Z's
];

// ============================================================================
// Types
// ============================================================================

export interface GSTINValidationResult {
  valid: boolean;
  gstin: string;
  stateCode?: string;
  stateName?: string;
  pan?: string;
  entityNumber?: string;
  checkDigit?: string;
  errors: string[];
  warnings: string[];
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

// ============================================================================
// Validation Functions
// ============================================================================

/**
 * Validate GSTIN format and structure
 */
export function validateGSTIN(gstin: string): GSTINValidationResult {
  const result: GSTINValidationResult = {
    valid: false,
    gstin: gstin.toUpperCase().trim(),
    errors: [],
    warnings: [],
    riskLevel: 'low'
  };

  // Check length
  if (result.gstin.length !== 15) {
    result.errors.push(`Invalid length: ${result.gstin.length} characters (expected 15)`);
    result.riskLevel = 'high';
    return result;
  }

  // Check format
  const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  if (!gstinRegex.test(result.gstin)) {
    result.errors.push('Invalid GSTIN format');
    result.riskLevel = 'high';
    return result;
  }

  // Extract components
  result.stateCode = result.gstin.substring(0, 2);
  result.pan = result.gstin.substring(2, 12);
  result.entityNumber = result.gstin.substring(12, 13);
  result.checkDigit = result.gstin.substring(14, 15);

  // Validate state code
  if (!STATE_CODES.includes(result.stateCode)) {
    result.errors.push(`Invalid state code: ${result.stateCode}`);
    result.riskLevel = 'high';
    return result;
  }
  result.stateName = STATE_NAMES[result.stateCode];

  // Check for fake patterns
  for (const pattern of FAKE_PATTERNS) {
    if (pattern.test(result.gstin)) {
      result.errors.push('GSTIN matches known fake pattern');
      result.riskLevel = 'critical';
      return result;
    }
  }

  // Validate PAN format within GSTIN
  const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
  if (!panRegex.test(result.pan)) {
    result.errors.push('Invalid PAN format within GSTIN');
    result.riskLevel = 'high';
    return result;
  }

  // Validate checksum
  if (!validateChecksum(result.gstin)) {
    result.errors.push('Invalid checksum');
    result.riskLevel = 'high';
    return result;
  }

  // Additional warnings for suspicious patterns
  if (result.pan.charAt(3) === result.pan.charAt(4) && 
      result.pan.charAt(4) === result.pan.charAt(5) && 
      result.pan.charAt(5) === result.pan.charAt(6)) {
    result.warnings.push('PAN contains repeated digits - verify authenticity');
    result.riskLevel = 'medium';
  }

  // If no errors, mark as valid
  if (result.errors.length === 0) {
    result.valid = true;
    if (result.warnings.length === 0) {
      result.riskLevel = 'low';
    }
  }

  return result;
}

/**
 * Validate GSTIN checksum using the official algorithm
 */
function validateChecksum(gstin: string): boolean {
  const GSTIN_CODEPOINT_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const mod = 36;

  let factor = 2;
  let sum = 0;

  for (let i = gstin.length - 2; i >= 0; i--) {
    let codePoint = GSTIN_CODEPOINT_CHARS.indexOf(gstin[i]);
    if (codePoint === -1) return false;

    let digit = factor * codePoint;
    factor = factor === 2 ? 1 : 2;
    digit = Math.floor(digit / mod) + (digit % mod);
    sum += digit;
  }

  const checkCodePoint = (mod - (sum % mod)) % mod;
  const checkChar = GSTIN_CODEPOINT_CHARS[checkCodePoint];

  return gstin[gstin.length - 1] === checkChar;
}

/**
 * Extract PAN from GSTIN
 */
export function extractPAN(gstin: string): string | null {
  if (gstin.length !== 15) return null;
  return gstin.substring(2, 12);
}

/**
 * Extract state code from GSTIN
 */
export function extractStateCode(gstin: string): string | null {
  if (gstin.length !== 15) return null;
  return gstin.substring(0, 2);
}

/**
 * Get state name from GSTIN
 */
export function getStateName(gstin: string): string | null {
  const stateCode = extractStateCode(gstin);
  if (!stateCode) return null;
  return STATE_NAMES[stateCode] || null;
}

/**
 * Check if GSTIN belongs to a specific state
 */
export function isFromState(gstin: string, stateCode: string): boolean {
  return extractStateCode(gstin) === stateCode.padStart(2, '0');
}

/**
 * Batch validate multiple GSTINs
 */
export function validateGSTINBatch(gstins: string[]): GSTINValidationResult[] {
  return gstins.map(gstin => validateGSTIN(gstin));
}

/**
 * Check if transaction requires interstate GST (IGST)
 */
export function requiresIGST(sellerGSTIN: string, buyerGSTIN: string): boolean {
  const sellerState = extractStateCode(sellerGSTIN);
  const buyerState = extractStateCode(buyerGSTIN);
  return sellerState !== buyerState;
}

/**
 * Format GSTIN for display
 */
export function formatGSTIN(gstin: string): string {
  if (gstin.length !== 15) return gstin;
  // Format: 22-AAAAA0000A-1Z5
  return `${gstin.substring(0, 2)}-${gstin.substring(2, 12)}-${gstin.substring(12)}`;
}

/**
 * Sanitize GSTIN input (remove spaces, hyphens, convert to uppercase)
 */
export function sanitizeGSTIN(input: string): string {
  return input.replace(/[\s-]/g, '').toUpperCase().trim();
}
