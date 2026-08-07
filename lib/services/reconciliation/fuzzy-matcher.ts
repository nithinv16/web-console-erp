// @ts-nocheck
/**
 * Fuzzy Matching Engine for Bank Reconciliation
 * 
 * Provides intelligent matching between bank transactions and book entries
 * using fuzzy matching algorithms for vendor names, amounts, and dates.
 * 
 * Task: 22.2 - Build fuzzy matching engine
 * Requirements: 23.2
 * 
 * Features:
 * - Vendor name matching using Levenshtein distance
 * - Amount matching with configurable tolerance (default ±₹1)
 * - Date matching with configurable tolerance (default ±7 days)
 * - Confidence scoring with weighted factors
 * - Support for Indian bank narration formats
 * - Batch matching for high-volume reconciliation
 */

export interface BankTransaction {
  id: string;
  transactionDate: string;
  description: string;
  referenceNumber?: string;
  debitAmount: number;
  creditAmount: number;
  balance: number;
  chequeNumber?: string;
}

export interface BookEntry {
  id: string;
  entryDate: string;
  description: string;
  reference?: string;
  debitAmount: number;
  creditAmount: number;
  partyName?: string;
  invoiceNumber?: string;
}

export interface MatchResult {
  bankTransaction: BankTransaction;
  bookEntry: BookEntry | null;
  confidence: number;
  matchFactors: MatchFactor[];
  matchType: 'exact' | 'high_confidence' | 'medium_confidence' | 'low_confidence' | 'no_match';
  suggestedAction: 'auto_match' | 'review' | 'manual' | 'create_entry';
}

export interface MatchFactor {
  factor: string;
  score: number;
  weight: number;
  details: string;
}

export interface FuzzyMatcherConfig {
  amountTolerance: number;           // Default: 1 (₹1 tolerance)
  amountTolerancePercent: number;    // Default: 0.01 (1% for large amounts)
  dateTolerance: number;             // Default: 7 (days)
  minConfidenceForAutoMatch: number; // Default: 0.85
  minConfidenceForReview: number;    // Default: 0.60
  weights: {
    amount: number;      // Default: 0.40
    date: number;        // Default: 0.20
    vendorName: number;  // Default: 0.25
    reference: number;   // Default: 0.15
  };
}

const DEFAULT_CONFIG: FuzzyMatcherConfig = {
  amountTolerance: 1,
  amountTolerancePercent: 0.01,
  dateTolerance: 7,
  minConfidenceForAutoMatch: 0.85,
  minConfidenceForReview: 0.60,
  weights: {
    amount: 0.40,
    date: 0.20,
    vendorName: 0.25,
    reference: 0.15,
  },
};


/**
 * Common Indian bank narration patterns for vendor extraction
 */
const INDIAN_BANK_PATTERNS = {
  // UPI patterns
  upi: /(?:UPI|IMPS)[-\/]?(?:\d+[-\/])?([A-Za-z\s]+?)(?:@|[-\/]|\d|$)/i,
  // NEFT/RTGS patterns
  neft: /(?:NEFT|RTGS)[-\/]?(?:\d+[-\/])?([A-Za-z\s]+?)(?:[-\/]|\d|$)/i,
  // Cheque patterns
  cheque: /(?:CHQ|CHEQUE|CLG)[-\/]?(\d+)/i,
  // Card patterns
  card: /(?:POS|CARD|ATM)[-\/]?([A-Za-z\s]+?)(?:[-\/]|\d|$)/i,
  // Transfer patterns
  transfer: /(?:TRF|TRANSFER)[-\/]?([A-Za-z\s]+?)(?:[-\/]|\d|$)/i,
  // Reference number patterns
  reference: /(?:REF|TXN|UTR)[-\/:]?\s*([A-Za-z0-9]+)/i,
};

/**
 * Common vendor name abbreviations in Indian banking
 */
const VENDOR_ABBREVIATIONS: Record<string, string[]> = {
  'pvt': ['private', 'pvt.', 'pvt ltd', 'private limited'],
  'ltd': ['limited', 'ltd.'],
  'llp': ['llp', 'l.l.p.'],
  'co': ['company', 'co.'],
  'corp': ['corporation', 'corp.'],
  'inc': ['incorporated', 'inc.'],
  'ent': ['enterprises', 'ent.'],
  'ind': ['industries', 'ind.'],
  'mfg': ['manufacturing', 'mfg.'],
  'dist': ['distributors', 'dist.'],
  'trd': ['traders', 'trading', 'trd.'],
};

export class FuzzyMatcher {
  private config: FuzzyMatcherConfig;
  private vendorCache: Map<string, string> = new Map();

  constructor(config: Partial<FuzzyMatcherConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    if (config.weights) {
      this.config.weights = { ...DEFAULT_CONFIG.weights, ...config.weights };
    }
  }

  /**
   * Match a single bank transaction against book entries
   */
  matchTransaction(
    bankTransaction: BankTransaction,
    bookEntries: BookEntry[]
  ): MatchResult {
    if (bookEntries.length === 0) {
      return this.createNoMatchResult(bankTransaction);
    }

    const matches: Array<{
      entry: BookEntry;
      confidence: number;
      factors: MatchFactor[];
    }> = [];

    for (const entry of bookEntries) {
      const { confidence, factors } = this.calculateMatchScore(bankTransaction, entry);
      
      if (confidence > 0) {
        matches.push({ entry, confidence, factors });
      }
    }

    // Sort by confidence descending
    matches.sort((a, b) => b.confidence - a.confidence);

    if (matches.length === 0) {
      return this.createNoMatchResult(bankTransaction);
    }

    const bestMatch = matches[0];
    return this.createMatchResult(bankTransaction, bestMatch.entry, bestMatch.confidence, bestMatch.factors);
  }

  /**
   * Match multiple bank transactions in batch
   */
  matchTransactionsBatch(
    bankTransactions: BankTransaction[],
    bookEntries: BookEntry[]
  ): MatchResult[] {
    const results: MatchResult[] = [];
    const usedBookEntries = new Set<string>();

    // Sort bank transactions by amount (larger first for better matching)
    const sortedTransactions = [...bankTransactions].sort((a, b) => {
      const amountA = Math.abs(a.creditAmount - a.debitAmount);
      const amountB = Math.abs(b.creditAmount - b.debitAmount);
      return amountB - amountA;
    });

    for (const bankTxn of sortedTransactions) {
      // Filter out already matched book entries
      const availableEntries = bookEntries.filter(e => !usedBookEntries.has(e.id));
      
      const result = this.matchTransaction(bankTxn, availableEntries);
      
      // Mark book entry as used if high confidence match
      if (result.bookEntry && result.confidence >= this.config.minConfidenceForAutoMatch) {
        usedBookEntries.add(result.bookEntry.id);
      }
      
      results.push(result);
    }

    return results;
  }

  /**
   * Calculate match score between bank transaction and book entry
   */
  private calculateMatchScore(
    bankTxn: BankTransaction,
    bookEntry: BookEntry
  ): { confidence: number; factors: MatchFactor[] } {
    const factors: MatchFactor[] = [];
    let totalScore = 0;

    // 1. Amount matching (highest weight)
    const amountFactor = this.matchAmount(bankTxn, bookEntry);
    factors.push(amountFactor);
    totalScore += amountFactor.score * amountFactor.weight;

    // 2. Date matching
    const dateFactor = this.matchDate(bankTxn.transactionDate, bookEntry.entryDate);
    factors.push(dateFactor);
    totalScore += dateFactor.score * dateFactor.weight;

    // 3. Vendor/Party name matching
    const vendorFactor = this.matchVendorName(bankTxn.description, bookEntry);
    factors.push(vendorFactor);
    totalScore += vendorFactor.score * vendorFactor.weight;

    // 4. Reference number matching
    const refFactor = this.matchReference(bankTxn, bookEntry);
    factors.push(refFactor);
    totalScore += refFactor.score * refFactor.weight;

    // Normalize confidence to 0-1 range
    const confidence = Math.min(totalScore, 1);

    return { confidence, factors };
  }

  /**
   * Match amounts with tolerance
   */
  private matchAmount(bankTxn: BankTransaction, bookEntry: BookEntry): MatchFactor {
    const bankAmount = bankTxn.creditAmount - bankTxn.debitAmount;
    const bookAmount = bookEntry.creditAmount - bookEntry.debitAmount;
    
    const difference = Math.abs(bankAmount - bookAmount);
    const maxAmount = Math.max(Math.abs(bankAmount), Math.abs(bookAmount));
    
    // Calculate tolerance based on amount size
    const absoluteTolerance = this.config.amountTolerance;
    const percentTolerance = maxAmount * this.config.amountTolerancePercent;
    const effectiveTolerance = Math.max(absoluteTolerance, percentTolerance);

    let score = 0;
    let details = '';

    if (difference === 0) {
      score = 1.0;
      details = 'Exact amount match';
    } else if (difference <= absoluteTolerance) {
      score = 0.95;
      details = `Amount within ₹${absoluteTolerance} tolerance (diff: ₹${difference.toFixed(2)})`;
    } else if (difference <= effectiveTolerance) {
      score = 0.85;
      details = `Amount within ${(this.config.amountTolerancePercent * 100).toFixed(1)}% tolerance (diff: ₹${difference.toFixed(2)})`;
    } else if (difference <= effectiveTolerance * 2) {
      score = 0.5;
      details = `Amount close but outside tolerance (diff: ₹${difference.toFixed(2)})`;
    } else {
      score = 0;
      details = `Amount mismatch (diff: ₹${difference.toFixed(2)})`;
    }

    return {
      factor: 'amount',
      score,
      weight: this.config.weights.amount,
      details,
    };
  }

  /**
   * Match dates with tolerance
   */
  private matchDate(bankDate: string, bookDate: string): MatchFactor {
    const bank = new Date(bankDate);
    const book = new Date(bookDate);
    const diffDays = Math.abs(Math.floor((bank.getTime() - book.getTime()) / (1000 * 60 * 60 * 24)));

    let score = 0;
    let details = '';

    if (diffDays === 0) {
      score = 1.0;
      details = 'Same date';
    } else if (diffDays <= 1) {
      score = 0.95;
      details = '1 day difference';
    } else if (diffDays <= 3) {
      score = 0.85;
      details = `${diffDays} days difference`;
    } else if (diffDays <= this.config.dateTolerance) {
      score = 0.7 - (diffDays - 3) * 0.05;
      details = `${diffDays} days difference (within tolerance)`;
    } else if (diffDays <= this.config.dateTolerance * 2) {
      score = 0.3;
      details = `${diffDays} days difference (outside tolerance)`;
    } else {
      score = 0;
      details = `${diffDays} days difference (too far)`;
    }

    return {
      factor: 'date',
      score: Math.max(score, 0),
      weight: this.config.weights.date,
      details,
    };
  }


  /**
   * Match vendor/party names using fuzzy matching
   */
  private matchVendorName(bankDescription: string, bookEntry: BookEntry): MatchFactor {
    // Extract vendor name from bank narration
    const extractedVendor = this.extractVendorFromNarration(bankDescription);
    
    // Get party name from book entry
    const bookParty = bookEntry.partyName || bookEntry.description;
    
    if (!extractedVendor || !bookParty) {
      return {
        factor: 'vendorName',
        score: 0.5, // Neutral score when no vendor info
        weight: this.config.weights.vendorName,
        details: 'Unable to extract vendor name',
      };
    }

    // Calculate similarity
    const similarity = this.calculateStringSimilarity(extractedVendor, bookParty);
    
    let details = '';
    if (similarity >= 0.9) {
      details = `Strong vendor match: "${extractedVendor}" ≈ "${bookParty}"`;
    } else if (similarity >= 0.7) {
      details = `Good vendor match: "${extractedVendor}" ~ "${bookParty}"`;
    } else if (similarity >= 0.5) {
      details = `Partial vendor match: "${extractedVendor}" ? "${bookParty}"`;
    } else {
      details = `Weak vendor match: "${extractedVendor}" ≠ "${bookParty}"`;
    }

    return {
      factor: 'vendorName',
      score: similarity,
      weight: this.config.weights.vendorName,
      details,
    };
  }

  /**
   * Match reference numbers
   */
  private matchReference(bankTxn: BankTransaction, bookEntry: BookEntry): MatchFactor {
    const bankRef = this.extractReference(bankTxn);
    const bookRef = bookEntry.reference || bookEntry.invoiceNumber;

    if (!bankRef && !bookRef) {
      return {
        factor: 'reference',
        score: 0.5, // Neutral score when no reference
        weight: this.config.weights.reference,
        details: 'No reference numbers to compare',
      };
    }

    if (!bankRef || !bookRef) {
      return {
        factor: 'reference',
        score: 0.3,
        weight: this.config.weights.reference,
        details: 'Reference available only on one side',
      };
    }

    // Normalize references
    const normalizedBankRef = this.normalizeReference(bankRef);
    const normalizedBookRef = this.normalizeReference(bookRef);

    // Check for exact match
    if (normalizedBankRef === normalizedBookRef) {
      return {
        factor: 'reference',
        score: 1.0,
        weight: this.config.weights.reference,
        details: `Exact reference match: ${bankRef}`,
      };
    }

    // Check if one contains the other
    if (normalizedBankRef.includes(normalizedBookRef) || normalizedBookRef.includes(normalizedBankRef)) {
      return {
        factor: 'reference',
        score: 0.85,
        weight: this.config.weights.reference,
        details: `Partial reference match: ${bankRef} ~ ${bookRef}`,
      };
    }

    // Check cheque number match
    if (bankTxn.chequeNumber && bookEntry.reference) {
      const normalizedCheque = this.normalizeReference(bankTxn.chequeNumber);
      if (normalizedCheque === normalizedBookRef || normalizedBookRef.includes(normalizedCheque)) {
        return {
          factor: 'reference',
          score: 0.9,
          weight: this.config.weights.reference,
          details: `Cheque number match: ${bankTxn.chequeNumber}`,
        };
      }
    }

    // Calculate similarity for partial matches
    const similarity = this.calculateStringSimilarity(normalizedBankRef, normalizedBookRef);
    
    return {
      factor: 'reference',
      score: similarity * 0.7, // Reduce score for fuzzy reference matches
      weight: this.config.weights.reference,
      details: `Reference similarity: ${(similarity * 100).toFixed(0)}%`,
    };
  }

  /**
   * Extract vendor name from bank narration
   */
  private extractVendorFromNarration(narration: string): string {
    // Check cache first
    if (this.vendorCache.has(narration)) {
      return this.vendorCache.get(narration)!;
    }

    let vendor = '';

    // Try UPI pattern
    const upiMatch = narration.match(INDIAN_BANK_PATTERNS.upi);
    if (upiMatch) {
      vendor = upiMatch[1].trim();
    }

    // Try NEFT/RTGS pattern
    if (!vendor) {
      const neftMatch = narration.match(INDIAN_BANK_PATTERNS.neft);
      if (neftMatch) {
        vendor = neftMatch[1].trim();
      }
    }

    // Try card pattern
    if (!vendor) {
      const cardMatch = narration.match(INDIAN_BANK_PATTERNS.card);
      if (cardMatch) {
        vendor = cardMatch[1].trim();
      }
    }

    // Try transfer pattern
    if (!vendor) {
      const transferMatch = narration.match(INDIAN_BANK_PATTERNS.transfer);
      if (transferMatch) {
        vendor = transferMatch[1].trim();
      }
    }

    // Fallback: extract meaningful words from narration
    if (!vendor) {
      vendor = this.extractMeaningfulWords(narration);
    }

    // Clean up vendor name
    vendor = this.cleanVendorName(vendor);

    // Cache the result
    this.vendorCache.set(narration, vendor);

    return vendor;
  }

  /**
   * Extract meaningful words from narration (fallback method)
   */
  private extractMeaningfulWords(narration: string): string {
    // Remove common bank transaction prefixes
    const cleaned = narration
      .replace(/^(UPI|NEFT|RTGS|IMPS|CHQ|POS|ATM|TRF|TRANSFER|CARD|DEBIT|CREDIT)[-\/\s]*/gi, '')
      .replace(/[-\/]\d+[-\/]/g, ' ')
      .replace(/\d{10,}/g, '') // Remove long numbers (account numbers, UTR)
      .replace(/[^\w\s]/g, ' ')
      .trim();

    // Extract words that look like names (capitalized or all caps)
    const words = cleaned.split(/\s+/).filter(word => {
      return word.length > 2 && 
             !word.match(/^\d+$/) && 
             !['THE', 'AND', 'FOR', 'FROM', 'TO', 'BY', 'OF', 'IN', 'ON', 'AT'].includes(word.toUpperCase());
    });

    return words.slice(0, 4).join(' ');
  }

  /**
   * Clean vendor name
   */
  private cleanVendorName(name: string): string {
    return name
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/[^\w\s]/g, '')
      .trim();
  }

  /**
   * Extract reference number from bank transaction
   */
  private extractReference(bankTxn: BankTransaction): string {
    // Check explicit reference number
    if (bankTxn.referenceNumber) {
      return bankTxn.referenceNumber;
    }

    // Check cheque number
    if (bankTxn.chequeNumber) {
      return bankTxn.chequeNumber;
    }

    // Try to extract from description
    const refMatch = bankTxn.description.match(INDIAN_BANK_PATTERNS.reference);
    if (refMatch) {
      return refMatch[1];
    }

    // Try cheque pattern
    const chequeMatch = bankTxn.description.match(INDIAN_BANK_PATTERNS.cheque);
    if (chequeMatch) {
      return chequeMatch[1];
    }

    return '';
  }

  /**
   * Normalize reference number for comparison
   */
  private normalizeReference(ref: string): string {
    return ref
      .toLowerCase()
      .replace(/[^\w]/g, '')
      .trim();
  }

  /**
   * Calculate string similarity using Levenshtein distance
   */
  private calculateStringSimilarity(str1: string, str2: string): number {
    const s1 = this.normalizeForComparison(str1);
    const s2 = this.normalizeForComparison(str2);

    if (s1 === s2) return 1.0;
    if (s1.length === 0 || s2.length === 0) return 0.0;

    // Calculate Levenshtein distance
    const distance = this.levenshteinDistance(s1, s2);
    const maxLength = Math.max(s1.length, s2.length);
    let similarity = 1 - distance / maxLength;

    // Boost for substring matches
    if (s1.includes(s2) || s2.includes(s1)) {
      similarity = Math.max(similarity, 0.8);
    }

    // Boost for common word matches
    const words1 = s1.split(/\s+/);
    const words2 = s2.split(/\s+/);
    const commonWords = words1.filter(w => words2.some(w2 => 
      w.length > 2 && (w === w2 || this.levenshteinDistance(w, w2) <= 1)
    ));
    
    if (commonWords.length > 0) {
      const wordMatchBoost = (commonWords.length / Math.max(words1.length, words2.length)) * 0.2;
      similarity = Math.min(similarity + wordMatchBoost, 1.0);
    }

    // Check for abbreviation matches
    const abbrevSimilarity = this.checkAbbreviationMatch(s1, s2);
    similarity = Math.max(similarity, abbrevSimilarity);

    return similarity;
  }

  /**
   * Check for abbreviation matches
   */
  private checkAbbreviationMatch(str1: string, str2: string): number {
    for (const [abbrev, expansions] of Object.entries(VENDOR_ABBREVIATIONS)) {
      const hasAbbrev1 = str1.includes(abbrev);
      const hasExpansion1 = expansions.some(exp => str1.includes(exp));
      const hasAbbrev2 = str2.includes(abbrev);
      const hasExpansion2 = expansions.some(exp => str2.includes(exp));

      // If one has abbreviation and other has expansion, boost similarity
      if ((hasAbbrev1 && hasExpansion2) || (hasExpansion1 && hasAbbrev2)) {
        // Replace abbreviation with expansion and recalculate
        let normalized1 = str1;
        let normalized2 = str2;
        
        for (const exp of expansions) {
          normalized1 = normalized1.replace(new RegExp(abbrev, 'gi'), exp);
          normalized2 = normalized2.replace(new RegExp(abbrev, 'gi'), exp);
        }

        const distance = this.levenshteinDistance(normalized1, normalized2);
        const maxLength = Math.max(normalized1.length, normalized2.length);
        return 1 - distance / maxLength;
      }
    }

    return 0;
  }

  /**
   * Normalize string for comparison
   */
  private normalizeForComparison(str: string): string {
    return str
      .toLowerCase()
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }


  /**
   * Calculate Levenshtein distance between two strings
   */
  private levenshteinDistance(str1: string, str2: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1, // substitution
            matrix[i][j - 1] + 1,     // insertion
            matrix[i - 1][j] + 1      // deletion
          );
        }
      }
    }

    return matrix[str2.length][str1.length];
  }

  /**
   * Create match result for successful match
   */
  private createMatchResult(
    bankTransaction: BankTransaction,
    bookEntry: BookEntry,
    confidence: number,
    factors: MatchFactor[]
  ): MatchResult {
    let matchType: MatchResult['matchType'];
    let suggestedAction: MatchResult['suggestedAction'];

    if (confidence >= this.config.minConfidenceForAutoMatch) {
      matchType = confidence >= 0.95 ? 'exact' : 'high_confidence';
      suggestedAction = 'auto_match';
    } else if (confidence >= this.config.minConfidenceForReview) {
      matchType = 'medium_confidence';
      suggestedAction = 'review';
    } else {
      matchType = 'low_confidence';
      suggestedAction = 'manual';
    }

    return {
      bankTransaction,
      bookEntry,
      confidence,
      matchFactors: factors,
      matchType,
      suggestedAction,
    };
  }

  /**
   * Create result for no match found
   */
  private createNoMatchResult(bankTransaction: BankTransaction): MatchResult {
    return {
      bankTransaction,
      bookEntry: null,
      confidence: 0,
      matchFactors: [],
      matchType: 'no_match',
      suggestedAction: 'create_entry',
    };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<FuzzyMatcherConfig>): void {
    this.config = { ...this.config, ...config };
    if (config.weights) {
      this.config.weights = { ...this.config.weights, ...config.weights };
    }
  }

  /**
   * Get current configuration
   */
  getConfig(): FuzzyMatcherConfig {
    return { ...this.config };
  }

  /**
   * Clear vendor cache
   */
  clearCache(): void {
    this.vendorCache.clear();
  }

  /**
   * Get matching statistics
   */
  getMatchingStats(results: MatchResult[]): {
    total: number;
    autoMatched: number;
    needsReview: number;
    manual: number;
    noMatch: number;
    autoMatchRate: number;
    averageConfidence: number;
  } {
    const stats = {
      total: results.length,
      autoMatched: 0,
      needsReview: 0,
      manual: 0,
      noMatch: 0,
      autoMatchRate: 0,
      averageConfidence: 0,
    };

    let totalConfidence = 0;

    for (const result of results) {
      switch (result.suggestedAction) {
        case 'auto_match':
          stats.autoMatched++;
          break;
        case 'review':
          stats.needsReview++;
          break;
        case 'manual':
          stats.manual++;
          break;
        case 'create_entry':
          stats.noMatch++;
          break;
      }
      totalConfidence += result.confidence;
    }

    stats.autoMatchRate = stats.total > 0 ? stats.autoMatched / stats.total : 0;
    stats.averageConfidence = stats.total > 0 ? totalConfidence / stats.total : 0;

    return stats;
  }
}

/**
 * Singleton instance for convenience
 */
export const fuzzyMatcher = new FuzzyMatcher();

/**
 * Helper function to match bank transactions with book entries
 */
export function matchBankTransactions(
  bankTransactions: BankTransaction[],
  bookEntries: BookEntry[],
  config?: Partial<FuzzyMatcherConfig>
): MatchResult[] {
  const matcher = config ? new FuzzyMatcher(config) : fuzzyMatcher;
  return matcher.matchTransactionsBatch(bankTransactions, bookEntries);
}

/**
 * Helper function to get match statistics
 */
export function getMatchStatistics(results: MatchResult[]): ReturnType<FuzzyMatcher['getMatchingStats']> {
  return fuzzyMatcher.getMatchingStats(results);
}
