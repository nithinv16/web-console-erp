// @ts-nocheck
/**
 * Auto-Matching Service for Bank Reconciliation
 * 
 * Provides automated matching between bank transactions and book entries
 * with 85-90% auto-match rate target. Unmatched transactions are presented
 * for manual review with confidence tracking.
 * 
 * Task: 22.3 - Implement auto-matching
 * Requirements: 23.3
 * 
 * Features:
 * - Automatic matching with configurable confidence thresholds
 * - Batch processing for high-volume reconciliation
 * - Unmatched transaction queue for manual review
 * - Confidence tracking and analytics
 * - Learning from manual corrections
 * - Support for Indian banking patterns
 */

import { 
  FuzzyMatcher, 
  BankTransaction, 
  BookEntry, 
  MatchResult,
  MatchFactor,
  FuzzyMatcherConfig 
} from './fuzzy-matcher';

// Re-export types from fuzzy-matcher for convenience
export type { BankTransaction, BookEntry, MatchFactor };

export interface AutoMatchConfig {
  // Confidence thresholds
  autoMatchThreshold: number;      // Default: 0.85 - Auto-match if confidence >= this
  reviewThreshold: number;         // Default: 0.60 - Send to review if confidence >= this
  rejectThreshold: number;         // Default: 0.30 - Reject if confidence < this
  
  // Batch processing
  batchSize: number;               // Default: 100 - Process in batches
  maxConcurrent: number;           // Default: 5 - Max concurrent batches
  
  // Learning settings
  enableLearning: boolean;         // Default: true - Learn from corrections
  learningWeight: number;          // Default: 0.1 - Weight for learned patterns
  
  // Fuzzy matcher config
  fuzzyConfig?: Partial<FuzzyMatcherConfig>;
}

export interface AutoMatchResult {
  // Summary statistics
  totalBankTransactions: number;
  totalBookEntries: number;
  autoMatched: number;
  sentToReview: number;
  noMatch: number;
  autoMatchRate: number;           // Target: 85-90%
  
  // Detailed results
  matches: MatchedPair[];
  reviewQueue: ReviewItem[];
  unmatched: UnmatchedItem[];
  
  // Processing metadata
  processingTimeMs: number;
  batchesProcessed: number;
  confidenceDistribution: ConfidenceDistribution;
}

export interface MatchedPair {
  bankTransactionId: string;
  bookEntryId: string;
  confidence: number;
  matchType: 'exact' | 'high_confidence' | 'medium_confidence';
  matchFactors: MatchFactor[];
  autoMatched: boolean;
  matchedAt: string;
}

// MatchFactor is imported from fuzzy-matcher

export interface ReviewItem {
  bankTransaction: BankTransaction;
  suggestedMatches: SuggestedMatch[];
  reason: string;
  priority: 'high' | 'medium' | 'low';
  createdAt: string;
}

export interface SuggestedMatch {
  bookEntry: BookEntry;
  confidence: number;
  matchFactors: MatchFactor[];
}

export interface UnmatchedItem {
  bankTransaction: BankTransaction;
  reason: string;
  suggestedAction: 'create_entry' | 'investigate' | 'ignore';
  createdAt: string;
}

export interface ConfidenceDistribution {
  excellent: number;    // >= 0.95
  high: number;         // >= 0.85
  medium: number;       // >= 0.60
  low: number;          // >= 0.30
  veryLow: number;      // < 0.30
}

export interface LearnedPattern {
  bankPattern: string;
  bookPattern: string;
  successCount: number;
  lastUsed: string;
  confidenceBoost: number;
}

const DEFAULT_CONFIG: AutoMatchConfig = {
  autoMatchThreshold: 0.85,
  reviewThreshold: 0.60,
  rejectThreshold: 0.30,
  batchSize: 100,
  maxConcurrent: 5,
  enableLearning: true,
  learningWeight: 0.1,
};

export class AutoMatcher {
  private config: AutoMatchConfig;
  private fuzzyMatcher: FuzzyMatcher;
  private learnedPatterns: Map<string, LearnedPattern> = new Map();
  private matchHistory: Map<string, string[]> = new Map(); // bankTxnId -> bookEntryIds

  constructor(config: Partial<AutoMatchConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.fuzzyMatcher = new FuzzyMatcher(this.config.fuzzyConfig);
  }

  /**
   * Auto-match bank transactions with book entries
   * Target: 85-90% auto-match rate
   */
  async autoMatch(
    bankTransactions: BankTransaction[],
    bookEntries: BookEntry[]
  ): Promise<AutoMatchResult> {
    const startTime = Date.now();
    
    const result: AutoMatchResult = {
      totalBankTransactions: bankTransactions.length,
      totalBookEntries: bookEntries.length,
      autoMatched: 0,
      sentToReview: 0,
      noMatch: 0,
      autoMatchRate: 0,
      matches: [],
      reviewQueue: [],
      unmatched: [],
      processingTimeMs: 0,
      batchesProcessed: 0,
      confidenceDistribution: {
        excellent: 0,
        high: 0,
        medium: 0,
        low: 0,
        veryLow: 0,
      },
    };

    if (bankTransactions.length === 0) {
      result.processingTimeMs = Date.now() - startTime;
      return result;
    }

    // Process in batches for better performance
    const batches = this.createBatches(bankTransactions, this.config.batchSize);
    const usedBookEntries = new Set<string>();

    for (const batch of batches) {
      const availableEntries = bookEntries.filter(e => !usedBookEntries.has(e.id));
      
      for (const bankTxn of batch) {
        const matchResult = this.processTransaction(bankTxn, availableEntries);
        
        // Update confidence distribution
        this.updateConfidenceDistribution(result.confidenceDistribution, matchResult.confidence);
        
        if (matchResult.confidence >= this.config.autoMatchThreshold && matchResult.bookEntry) {
          // Auto-match
          result.matches.push({
            bankTransactionId: bankTxn.id,
            bookEntryId: matchResult.bookEntry.id,
            confidence: matchResult.confidence,
            matchType: matchResult.confidence >= 0.95 ? 'exact' : 'high_confidence',
            matchFactors: matchResult.matchFactors,
            autoMatched: true,
            matchedAt: new Date().toISOString(),
          });
          usedBookEntries.add(matchResult.bookEntry.id);
          result.autoMatched++;
          
        } else if (matchResult.confidence >= this.config.reviewThreshold) {
          // Send to review queue
          const suggestedMatches = this.getSuggestedMatches(bankTxn, availableEntries);
          result.reviewQueue.push({
            bankTransaction: bankTxn,
            suggestedMatches,
            reason: this.getReviewReason(matchResult),
            priority: this.calculateReviewPriority(bankTxn, matchResult),
            createdAt: new Date().toISOString(),
          });
          result.sentToReview++;
          
        } else {
          // No match found
          result.unmatched.push({
            bankTransaction: bankTxn,
            reason: this.getUnmatchedReason(matchResult),
            suggestedAction: this.getSuggestedAction(bankTxn, matchResult),
            createdAt: new Date().toISOString(),
          });
          result.noMatch++;
        }
      }
      
      result.batchesProcessed++;
    }

    // Calculate auto-match rate
    result.autoMatchRate = bankTransactions.length > 0 
      ? result.autoMatched / bankTransactions.length 
      : 0;

    result.processingTimeMs = Date.now() - startTime;

    return result;
  }

  /**
   * Process a single transaction and find best match
   */
  private processTransaction(
    bankTxn: BankTransaction,
    bookEntries: BookEntry[]
  ): MatchResult {
    // Get base match from fuzzy matcher
    const baseResult = this.fuzzyMatcher.matchTransaction(bankTxn, bookEntries);
    
    // Apply learned patterns if enabled
    if (this.config.enableLearning && baseResult.bookEntry) {
      const boostedConfidence = this.applyLearnedPatterns(
        bankTxn, 
        baseResult.bookEntry, 
        baseResult.confidence
      );
      
      return {
        ...baseResult,
        confidence: boostedConfidence,
      };
    }
    
    return baseResult;
  }

  /**
   * Get multiple suggested matches for review
   */
  private getSuggestedMatches(
    bankTxn: BankTransaction,
    bookEntries: BookEntry[],
    maxSuggestions: number = 5
  ): SuggestedMatch[] {
    const suggestions: SuggestedMatch[] = [];
    
    for (const entry of bookEntries) {
      const result = this.fuzzyMatcher.matchTransaction(bankTxn, [entry]);
      
      if (result.confidence >= this.config.rejectThreshold && result.bookEntry) {
        suggestions.push({
          bookEntry: result.bookEntry,
          confidence: result.confidence,
          matchFactors: result.matchFactors,
        });
      }
    }
    
    // Sort by confidence and return top suggestions
    return suggestions
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, maxSuggestions);
  }

  /**
   * Apply learned patterns to boost confidence
   */
  private applyLearnedPatterns(
    bankTxn: BankTransaction,
    bookEntry: BookEntry,
    baseConfidence: number
  ): number {
    const patternKey = this.createPatternKey(bankTxn, bookEntry);
    const pattern = this.learnedPatterns.get(patternKey);
    
    if (pattern && pattern.successCount > 0) {
      // Boost confidence based on learned pattern
      const boost = Math.min(
        pattern.confidenceBoost * this.config.learningWeight,
        0.1 // Max 10% boost
      );
      return Math.min(baseConfidence + boost, 1.0);
    }
    
    return baseConfidence;
  }

  /**
   * Learn from a manual match correction
   */
  learnFromCorrection(
    bankTxn: BankTransaction,
    bookEntry: BookEntry,
    wasCorrect: boolean
  ): void {
    if (!this.config.enableLearning) return;
    
    const patternKey = this.createPatternKey(bankTxn, bookEntry);
    const existing = this.learnedPatterns.get(patternKey);
    
    if (existing) {
      existing.successCount += wasCorrect ? 1 : -1;
      existing.lastUsed = new Date().toISOString();
      existing.confidenceBoost = Math.max(0, existing.successCount * 0.02);
    } else if (wasCorrect) {
      this.learnedPatterns.set(patternKey, {
        bankPattern: this.extractPattern(bankTxn.description),
        bookPattern: this.extractPattern(bookEntry.description),
        successCount: 1,
        lastUsed: new Date().toISOString(),
        confidenceBoost: 0.02,
      });
    }
  }

  /**
   * Create a pattern key for learning
   */
  private createPatternKey(bankTxn: BankTransaction, bookEntry: BookEntry): string {
    const bankPattern = this.extractPattern(bankTxn.description);
    const bookPattern = this.extractPattern(bookEntry.description);
    return `${bankPattern}::${bookPattern}`;
  }

  /**
   * Extract pattern from description for learning
   */
  private extractPattern(description: string): string {
    return description
      .toLowerCase()
      .replace(/\d+/g, '#')  // Replace numbers with placeholder
      .replace(/[^\w\s#]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 50);
  }

  /**
   * Create batches for processing
   */
  private createBatches<T>(items: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }
    return batches;
  }

  /**
   * Update confidence distribution
   */
  private updateConfidenceDistribution(
    dist: ConfidenceDistribution,
    confidence: number
  ): void {
    if (confidence >= 0.95) {
      dist.excellent++;
    } else if (confidence >= 0.85) {
      dist.high++;
    } else if (confidence >= 0.60) {
      dist.medium++;
    } else if (confidence >= 0.30) {
      dist.low++;
    } else {
      dist.veryLow++;
    }
  }

  /**
   * Get reason for sending to review
   */
  private getReviewReason(result: MatchResult): string {
    const factors = result.matchFactors;
    const weakFactors = factors.filter(f => f.score < 0.7);
    
    if (weakFactors.length === 0) {
      return 'Confidence below auto-match threshold';
    }
    
    const reasons = weakFactors.map(f => {
      switch (f.factor) {
        case 'amount': return 'Amount mismatch';
        case 'date': return 'Date difference';
        case 'vendorName': return 'Vendor name unclear';
        case 'reference': return 'Reference not matched';
        default: return f.factor;
      }
    });
    
    return reasons.join(', ');
  }

  /**
   * Get reason for no match
   */
  private getUnmatchedReason(result: MatchResult): string {
    if (result.confidence === 0) {
      return 'No matching book entry found';
    }
    
    if (result.confidence < this.config.rejectThreshold) {
      return 'All potential matches below minimum threshold';
    }
    
    return 'Insufficient match confidence';
  }

  /**
   * Calculate review priority
   */
  private calculateReviewPriority(
    bankTxn: BankTransaction,
    result: MatchResult
  ): 'high' | 'medium' | 'low' {
    const amount = Math.abs(bankTxn.creditAmount - bankTxn.debitAmount);
    
    // High priority for large amounts or very close to threshold
    if (amount > 100000 || result.confidence >= 0.80) {
      return 'high';
    }
    
    // Medium priority for moderate amounts
    if (amount > 10000 || result.confidence >= 0.70) {
      return 'medium';
    }
    
    return 'low';
  }

  /**
   * Get suggested action for unmatched transaction
   */
  private getSuggestedAction(
    bankTxn: BankTransaction,
    _result: MatchResult
  ): 'create_entry' | 'investigate' | 'ignore' {
    const amount = Math.abs(bankTxn.creditAmount - bankTxn.debitAmount);
    
    // Small amounts might be bank charges
    if (amount < 100) {
      return 'investigate';
    }
    
    // Check for common bank charge patterns
    const description = bankTxn.description.toLowerCase();
    if (
      description.includes('charge') ||
      description.includes('fee') ||
      description.includes('interest') ||
      description.includes('tax')
    ) {
      return 'create_entry';
    }
    
    return 'investigate';
  }

  /**
   * Get matching statistics
   */
  getStatistics(result: AutoMatchResult): {
    autoMatchRate: number;
    targetMet: boolean;
    confidenceBreakdown: ConfidenceDistribution;
    recommendations: string[];
  } {
    const targetMin = 0.85;
    const targetMax = 0.90;
    const targetMet = result.autoMatchRate >= targetMin;
    
    const recommendations: string[] = [];
    
    if (result.autoMatchRate < targetMin) {
      recommendations.push('Auto-match rate below target (85%). Consider:');
      
      if (result.confidenceDistribution.medium > result.autoMatched) {
        recommendations.push('- Lower auto-match threshold to capture more medium-confidence matches');
      }
      
      if (result.confidenceDistribution.veryLow > result.totalBankTransactions * 0.2) {
        recommendations.push('- Review bank statement format - many transactions have very low confidence');
      }
      
      recommendations.push('- Ensure book entries are up-to-date before reconciliation');
    } else if (result.autoMatchRate > targetMax) {
      recommendations.push('Auto-match rate above target (90%). Consider:');
      recommendations.push('- Raising threshold to reduce false positives');
      recommendations.push('- Spot-checking auto-matched transactions for accuracy');
    }
    
    return {
      autoMatchRate: result.autoMatchRate,
      targetMet,
      confidenceBreakdown: result.confidenceDistribution,
      recommendations,
    };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<AutoMatchConfig>): void {
    this.config = { ...this.config, ...config };
    if (config.fuzzyConfig) {
      this.fuzzyMatcher.updateConfig(config.fuzzyConfig);
    }
  }

  /**
   * Get current configuration
   */
  getConfig(): AutoMatchConfig {
    return { ...this.config };
  }

  /**
   * Clear learned patterns
   */
  clearLearnedPatterns(): void {
    this.learnedPatterns.clear();
  }

  /**
   * Export learned patterns for persistence
   */
  exportLearnedPatterns(): LearnedPattern[] {
    return Array.from(this.learnedPatterns.values());
  }

  /**
   * Import learned patterns
   */
  importLearnedPatterns(patterns: LearnedPattern[]): void {
    for (const pattern of patterns) {
      const key = `${pattern.bankPattern}::${pattern.bookPattern}`;
      this.learnedPatterns.set(key, pattern);
    }
  }
}

/**
 * Singleton instance for convenience
 */
export const autoMatcher = new AutoMatcher();

/**
 * Helper function to auto-match transactions
 */
export async function autoMatchTransactions(
  bankTransactions: BankTransaction[],
  bookEntries: BookEntry[],
  config?: Partial<AutoMatchConfig>
): Promise<AutoMatchResult> {
  const matcher = config ? new AutoMatcher(config) : autoMatcher;
  return matcher.autoMatch(bankTransactions, bookEntries);
}
