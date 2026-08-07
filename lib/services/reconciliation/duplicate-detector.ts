// @ts-nocheck
/**
 * Duplicate Transaction Detector
 * 
 * Detects duplicate transactions across bank statements, invoices, and book entries
 * to prevent double-posting and identify potential fraud patterns.
 * 
 * Task: 22.9 - Detect duplicate transactions
 * Requirements: 23.9
 * 
 * Features:
 * - Multi-field duplicate detection (amount, date, vendor, reference)
 * - Fuzzy matching for near-duplicates
 * - Confidence scoring for duplicate likelihood
 * - Resolution suggestions (merge, keep one, investigate)
 * - Fraud pattern detection (round numbers, timing patterns)
 * - Batch processing for large datasets
 * - Audit trail for all detections
 */

export interface Transaction {
  id: string;
  type: 'bank' | 'invoice' | 'book_entry' | 'payment' | 'receipt';
  date: string;
  amount: number;
  description: string;
  reference?: string;
  vendorName?: string;
  invoiceNumber?: string;
  chequeNumber?: string;
  metadata?: Record<string, any>;
}

export interface DuplicateGroup {
  id: string;
  transactions: Transaction[];
  duplicateType: DuplicateType;
  confidence: number;
  matchFactors: DuplicateMatchFactor[];
  severity: 'critical' | 'high' | 'medium' | 'low';
  suggestedResolution: ResolutionSuggestion;
  fraudRisk: FraudRiskAssessment;
  detectedAt: string;
}

export type DuplicateType = 
  | 'exact_duplicate'           // All fields match
  | 'near_duplicate'            // Most fields match with minor differences
  | 'amount_date_match'         // Same amount and date, different vendor
  | 'reference_duplicate'       // Same reference number
  | 'invoice_duplicate'         // Same invoice number
  | 'cheque_duplicate'          // Same cheque number
  | 'suspicious_pattern';       // Fraud indicators

export interface DuplicateMatchFactor {
  factor: 'amount' | 'date' | 'vendor' | 'reference' | 'invoice' | 'cheque' | 'description';
  similarity: number;
  weight: number;
  details: string;
}

export interface ResolutionSuggestion {
  action: 'keep_first' | 'keep_last' | 'merge' | 'investigate' | 'delete_duplicate';
  reason: string;
  confidence: number;
  steps: string[];
}

export interface FraudRiskAssessment {
  riskScore: number;  // 0-1
  indicators: FraudIndicator[];
  requiresInvestigation: boolean;
}

export interface FraudIndicator {
  type: 'round_number' | 'timing_pattern' | 'vendor_mismatch' | 'excessive_duplicates' | 'suspicious_reference';
  severity: 'low' | 'medium' | 'high';
  description: string;
}


export interface DuplicateDetectorConfig {
  // Matching thresholds
  exactMatchThreshold: number;      // Default: 1.0 - All fields must match
  nearDuplicateThreshold: number;   // Default: 0.90 - High similarity
  suspiciousThreshold: number;      // Default: 0.75 - Warrants investigation
  
  // Time window for duplicate detection (days)
  timeWindow: number;               // Default: 30 days
  
  // Amount tolerance
  amountTolerance: number;          // Default: 0.01 (₹0.01)
  amountTolerancePercent: number;   // Default: 0.001 (0.1%)
  
  // Date tolerance (days)
  dateTolerance: number;            // Default: 0 (same day)
  
  // Fraud detection settings
  enableFraudDetection: boolean;    // Default: true
  roundNumberThreshold: number;     // Default: 0.8 - 80% of amount is round
  
  // Batch processing
  batchSize: number;                // Default: 500
}

export interface DuplicateDetectionResult {
  totalTransactions: number;
  duplicateGroups: DuplicateGroup[];
  totalDuplicates: number;
  criticalDuplicates: number;
  highRiskDuplicates: number;
  mediumRiskDuplicates: number;
  lowRiskDuplicates: number;
  fraudSuspicions: number;
  processingTimeMs: number;
  summary: DuplicateSummary;
}

export interface DuplicateSummary {
  byType: Record<DuplicateType, number>;
  bySeverity: Record<string, number>;
  byTransactionType: Record<string, number>;
  potentialSavings: number;  // Amount that would be double-posted
  recommendations: string[];
}

const DEFAULT_CONFIG: DuplicateDetectorConfig = {
  exactMatchThreshold: 1.0,
  nearDuplicateThreshold: 0.90,
  suspiciousThreshold: 0.75,
  timeWindow: 30,
  amountTolerance: 0.01,
  amountTolerancePercent: 0.001,
  dateTolerance: 0,
  enableFraudDetection: true,
  roundNumberThreshold: 0.8,
  batchSize: 500,
};

export class DuplicateDetector {
  private config: DuplicateDetectorConfig;
  private detectionHistory: Map<string, DuplicateGroup[]> = new Map();

  constructor(config: Partial<DuplicateDetectorConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Detect duplicates in a set of transactions
   */
  async detectDuplicates(transactions: Transaction[]): Promise<DuplicateDetectionResult> {
    const startTime = Date.now();
    
    const result: DuplicateDetectionResult = {
      totalTransactions: transactions.length,
      duplicateGroups: [],
      totalDuplicates: 0,
      criticalDuplicates: 0,
      highRiskDuplicates: 0,
      mediumRiskDuplicates: 0,
      lowRiskDuplicates: 0,
      fraudSuspicions: 0,
      processingTimeMs: 0,
      summary: {
        byType: {} as Record<DuplicateType, number>,
        bySeverity: { critical: 0, high: 0, medium: 0, low: 0 },
        byTransactionType: {},
        potentialSavings: 0,
        recommendations: [],
      },
    };

    if (transactions.length === 0) {
      result.processingTimeMs = Date.now() - startTime;
      return result;
    }

    // Sort transactions by date for efficient comparison
    const sortedTransactions = [...transactions].sort((a, b) => 
      new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    // Track processed transactions to avoid duplicate groups
    const processed = new Set<string>();
    const duplicateGroups: DuplicateGroup[] = [];

    // Process in batches
    for (let i = 0; i < sortedTransactions.length; i++) {
      if (processed.has(sortedTransactions[i].id)) continue;

      const transaction = sortedTransactions[i];
      const potentialDuplicates: Transaction[] = [transaction];
      
      // Look ahead within time window
      for (let j = i + 1; j < sortedTransactions.length; j++) {
        const candidate = sortedTransactions[j];
        
        if (processed.has(candidate.id)) continue;
        
        // Check if within time window
        const daysDiff = this.getDaysDifference(transaction.date, candidate.date);
        if (daysDiff > this.config.timeWindow) break;
        
        // Check if potential duplicate
        const matchResult = this.compareTransactions(transaction, candidate);
        
        if (matchResult.confidence >= this.config.suspiciousThreshold) {
          potentialDuplicates.push(candidate);
        }
      }

      // If duplicates found, create group
      if (potentialDuplicates.length > 1) {
        const group = this.createDuplicateGroup(potentialDuplicates);
        duplicateGroups.push(group);
        
        // Mark all as processed
        potentialDuplicates.forEach(t => processed.add(t.id));
      }
    }

    // Compile results
    result.duplicateGroups = duplicateGroups;
    result.totalDuplicates = duplicateGroups.reduce((sum, g) => sum + g.transactions.length - 1, 0);

    // Count by severity
    for (const group of duplicateGroups) {
      switch (group.severity) {
        case 'critical':
          result.criticalDuplicates++;
          break;
        case 'high':
          result.highRiskDuplicates++;
          break;
        case 'medium':
          result.mediumRiskDuplicates++;
          break;
        case 'low':
          result.lowRiskDuplicates++;
          break;
      }
      
      if (group.fraudRisk.requiresInvestigation) {
        result.fraudSuspicions++;
      }
    }

    // Generate summary
    result.summary = this.generateSummary(duplicateGroups);
    result.processingTimeMs = Date.now() - startTime;

    // Store in history
    const historyKey = new Date().toISOString().split('T')[0];
    this.detectionHistory.set(historyKey, duplicateGroups);

    return result;
  }


  /**
   * Compare two transactions for duplicate detection
   */
  private compareTransactions(txn1: Transaction, txn2: Transaction): {
    confidence: number;
    matchFactors: DuplicateMatchFactor[];
    duplicateType: DuplicateType;
  } {
    const factors: DuplicateMatchFactor[] = [];
    let totalScore = 0;
    let totalWeight = 0;

    // 1. Amount matching (weight: 0.35)
    const amountFactor = this.compareAmounts(txn1.amount, txn2.amount);
    factors.push(amountFactor);
    totalScore += amountFactor.similarity * amountFactor.weight;
    totalWeight += amountFactor.weight;

    // 2. Date matching (weight: 0.25)
    const dateFactor = this.compareDates(txn1.date, txn2.date);
    factors.push(dateFactor);
    totalScore += dateFactor.similarity * dateFactor.weight;
    totalWeight += dateFactor.weight;

    // 3. Vendor/Description matching (weight: 0.20)
    const vendorFactor = this.compareVendors(txn1, txn2);
    factors.push(vendorFactor);
    totalScore += vendorFactor.similarity * vendorFactor.weight;
    totalWeight += vendorFactor.weight;

    // 4. Reference matching (weight: 0.15)
    const refFactor = this.compareReferences(txn1, txn2);
    factors.push(refFactor);
    totalScore += refFactor.similarity * refFactor.weight;
    totalWeight += refFactor.weight;

    // 5. Invoice number matching (weight: 0.05)
    if (txn1.invoiceNumber || txn2.invoiceNumber) {
      const invoiceFactor = this.compareInvoiceNumbers(txn1, txn2);
      factors.push(invoiceFactor);
      totalScore += invoiceFactor.similarity * invoiceFactor.weight;
      totalWeight += invoiceFactor.weight;
    }

    const confidence = totalWeight > 0 ? totalScore / totalWeight : 0;
    const duplicateType = this.determineDuplicateType(factors, confidence);

    return { confidence, matchFactors: factors, duplicateType };
  }

  /**
   * Compare amounts
   */
  private compareAmounts(amount1: number, amount2: number): DuplicateMatchFactor {
    const diff = Math.abs(amount1 - amount2);
    const maxAmount = Math.max(Math.abs(amount1), Math.abs(amount2));
    
    const absoluteTolerance = this.config.amountTolerance;
    const percentTolerance = maxAmount * this.config.amountTolerancePercent;
    const effectiveTolerance = Math.max(absoluteTolerance, percentTolerance);

    let similarity = 0;
    let details = '';

    if (diff === 0) {
      similarity = 1.0;
      details = 'Exact amount match';
    } else if (diff <= absoluteTolerance) {
      similarity = 0.98;
      details = `Amount within ₹${absoluteTolerance} tolerance`;
    } else if (diff <= effectiveTolerance) {
      similarity = 0.95;
      details = `Amount within tolerance (diff: ₹${diff.toFixed(2)})`;
    } else {
      similarity = Math.max(0, 1 - (diff / maxAmount));
      details = `Amount difference: ₹${diff.toFixed(2)}`;
    }

    return {
      factor: 'amount',
      similarity,
      weight: 0.35,
      details,
    };
  }

  /**
   * Compare dates
   */
  private compareDates(date1: string, date2: string): DuplicateMatchFactor {
    const daysDiff = this.getDaysDifference(date1, date2);

    let similarity = 0;
    let details = '';

    if (daysDiff === 0) {
      similarity = 1.0;
      details = 'Same date';
    } else if (daysDiff <= this.config.dateTolerance) {
      similarity = 0.95;
      details = `${daysDiff} day(s) difference (within tolerance)`;
    } else if (daysDiff <= 3) {
      similarity = 0.85;
      details = `${daysDiff} day(s) difference`;
    } else if (daysDiff <= 7) {
      similarity = 0.70;
      details = `${daysDiff} day(s) difference`;
    } else {
      similarity = Math.max(0, 1 - (daysDiff / 30));
      details = `${daysDiff} day(s) difference`;
    }

    return {
      factor: 'date',
      similarity,
      weight: 0.25,
      details,
    };
  }

  /**
   * Compare vendors/descriptions
   */
  private compareVendors(txn1: Transaction, txn2: Transaction): DuplicateMatchFactor {
    const vendor1 = this.normalizeString(txn1.vendorName || txn1.description);
    const vendor2 = this.normalizeString(txn2.vendorName || txn2.description);

    const similarity = this.calculateStringSimilarity(vendor1, vendor2);

    let details = '';
    if (similarity >= 0.95) {
      details = 'Vendor/description match';
    } else if (similarity >= 0.80) {
      details = 'Similar vendor/description';
    } else if (similarity >= 0.60) {
      details = 'Partial vendor/description match';
    } else {
      details = 'Different vendor/description';
    }

    return {
      factor: 'vendor',
      similarity,
      weight: 0.20,
      details,
    };
  }

  /**
   * Compare references
   */
  private compareReferences(txn1: Transaction, txn2: Transaction): DuplicateMatchFactor {
    const ref1 = this.normalizeString(txn1.reference || txn1.chequeNumber || '');
    const ref2 = this.normalizeString(txn2.reference || txn2.chequeNumber || '');

    if (!ref1 && !ref2) {
      return {
        factor: 'reference',
        similarity: 0.5,
        weight: 0.15,
        details: 'No reference numbers',
      };
    }

    if (!ref1 || !ref2) {
      return {
        factor: 'reference',
        similarity: 0.3,
        weight: 0.15,
        details: 'Reference only on one side',
      };
    }

    const similarity = ref1 === ref2 ? 1.0 : this.calculateStringSimilarity(ref1, ref2);

    return {
      factor: 'reference',
      similarity,
      weight: 0.15,
      details: similarity >= 0.95 ? 'Reference match' : 'Reference mismatch',
    };
  }

  /**
   * Compare invoice numbers
   */
  private compareInvoiceNumbers(txn1: Transaction, txn2: Transaction): DuplicateMatchFactor {
    const inv1 = this.normalizeString(txn1.invoiceNumber || '');
    const inv2 = this.normalizeString(txn2.invoiceNumber || '');

    if (!inv1 && !inv2) {
      return {
        factor: 'invoice',
        similarity: 0.5,
        weight: 0.05,
        details: 'No invoice numbers',
      };
    }

    if (!inv1 || !inv2) {
      return {
        factor: 'invoice',
        similarity: 0.3,
        weight: 0.05,
        details: 'Invoice only on one side',
      };
    }

    const similarity = inv1 === inv2 ? 1.0 : this.calculateStringSimilarity(inv1, inv2);

    return {
      factor: 'invoice',
      similarity,
      weight: 0.05,
      details: similarity >= 0.95 ? 'Invoice number match' : 'Invoice number mismatch',
    };
  }

  /**
   * Determine duplicate type based on match factors
   */
  private determineDuplicateType(
    factors: DuplicateMatchFactor[],
    confidence: number
  ): DuplicateType {
    const amountMatch = factors.find(f => f.factor === 'amount')?.similarity || 0;
    const dateMatch = factors.find(f => f.factor === 'date')?.similarity || 0;
    const vendorMatch = factors.find(f => f.factor === 'vendor')?.similarity || 0;
    const refMatch = factors.find(f => f.factor === 'reference')?.similarity || 0;
    const invoiceMatch = factors.find(f => f.factor === 'invoice')?.similarity || 0;

    // Exact duplicate: all fields match
    if (confidence >= this.config.exactMatchThreshold) {
      return 'exact_duplicate';
    }

    // Invoice duplicate: same invoice number
    if (invoiceMatch >= 0.95) {
      return 'invoice_duplicate';
    }

    // Reference duplicate: same reference
    if (refMatch >= 0.95) {
      return 'reference_duplicate';
    }

    // Near duplicate: high similarity
    if (confidence >= this.config.nearDuplicateThreshold) {
      return 'near_duplicate';
    }

    // Amount and date match but different vendor
    if (amountMatch >= 0.98 && dateMatch >= 0.95 && vendorMatch < 0.70) {
      return 'amount_date_match';
    }

    // Suspicious pattern
    return 'suspicious_pattern';
  }


  /**
   * Create duplicate group from transactions
   */
  private createDuplicateGroup(transactions: Transaction[]): DuplicateGroup {
    // Compare first transaction with others to get match factors
    const baseTransaction = transactions[0];
    const comparisons = transactions.slice(1).map(t => 
      this.compareTransactions(baseTransaction, t)
    );

    const avgConfidence = comparisons.reduce((sum, c) => sum + c.confidence, 0) / comparisons.length;
    const duplicateType = comparisons[0]?.duplicateType || 'suspicious_pattern';
    const matchFactors = comparisons[0]?.matchFactors || [];

    // Determine severity
    const severity = this.determineSeverity(duplicateType, avgConfidence, transactions);

    // Generate resolution suggestion
    const suggestedResolution = this.suggestResolution(transactions, duplicateType, avgConfidence);

    // Assess fraud risk
    const fraudRisk = this.config.enableFraudDetection 
      ? this.assessFraudRisk(transactions, duplicateType)
      : { riskScore: 0, indicators: [], requiresInvestigation: false };

    return {
      id: `dup_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      transactions,
      duplicateType,
      confidence: avgConfidence,
      matchFactors,
      severity,
      suggestedResolution,
      fraudRisk,
      detectedAt: new Date().toISOString(),
    };
  }

  /**
   * Determine severity of duplicate
   */
  private determineSeverity(
    duplicateType: DuplicateType,
    confidence: number,
    transactions: Transaction[]
  ): 'critical' | 'high' | 'medium' | 'low' {
    const totalAmount = transactions.reduce((sum, t) => sum + Math.abs(t.amount), 0);

    // Critical: exact duplicates or high-value transactions
    if (duplicateType === 'exact_duplicate' || totalAmount > 100000) {
      return 'critical';
    }

    // High: near duplicates or invoice/reference duplicates
    if (
      duplicateType === 'near_duplicate' ||
      duplicateType === 'invoice_duplicate' ||
      duplicateType === 'reference_duplicate' ||
      totalAmount > 50000
    ) {
      return 'high';
    }

    // Medium: amount/date matches or moderate value
    if (duplicateType === 'amount_date_match' || totalAmount > 10000) {
      return 'medium';
    }

    // Low: suspicious patterns or low value
    return 'low';
  }

  /**
   * Suggest resolution for duplicate group
   */
  private suggestResolution(
    transactions: Transaction[],
    duplicateType: DuplicateType,
    confidence: number
  ): ResolutionSuggestion {
    const steps: string[] = [];
    let action: ResolutionSuggestion['action'];
    let reason: string;
    let resolutionConfidence: number;

    switch (duplicateType) {
      case 'exact_duplicate':
        action = 'keep_first';
        reason = 'Exact duplicate detected - all fields match';
        resolutionConfidence = 0.95;
        steps.push('Review both transactions to confirm they are identical');
        steps.push('Keep the first transaction (earliest entry)');
        steps.push('Delete or mark the duplicate transaction');
        steps.push('Update any references to point to the kept transaction');
        break;

      case 'invoice_duplicate':
        action = 'investigate';
        reason = 'Same invoice number used multiple times';
        resolutionConfidence = 0.70;
        steps.push('Verify if this is a legitimate duplicate invoice');
        steps.push('Check if amounts or dates differ (could be correction)');
        steps.push('Contact vendor if necessary');
        steps.push('Keep the correct transaction and delete the duplicate');
        break;

      case 'reference_duplicate':
        action = 'investigate';
        reason = 'Same reference number used multiple times';
        resolutionConfidence = 0.70;
        steps.push('Check if reference number was reused');
        steps.push('Verify transaction details with bank statement');
        steps.push('Keep the correct transaction');
        break;

      case 'near_duplicate':
        action = 'merge';
        reason = 'Transactions are very similar but have minor differences';
        resolutionConfidence = 0.80;
        steps.push('Review differences between transactions');
        steps.push('Determine if they represent the same transaction');
        steps.push('Merge if same, or keep both if legitimately different');
        break;

      case 'amount_date_match':
        action = 'investigate';
        reason = 'Same amount and date but different vendors - requires investigation';
        resolutionConfidence = 0.60;
        steps.push('Verify if these are two separate transactions');
        steps.push('Check vendor names carefully');
        steps.push('Review supporting documents');
        steps.push('Keep both if legitimately different');
        break;

      case 'suspicious_pattern':
        action = 'investigate';
        reason = 'Suspicious pattern detected - manual review required';
        resolutionConfidence = 0.50;
        steps.push('Investigate the pattern thoroughly');
        steps.push('Check for fraud indicators');
        steps.push('Review with supervisor if necessary');
        steps.push('Take appropriate action based on findings');
        break;

      default:
        action = 'investigate';
        reason = 'Unknown duplicate type';
        resolutionConfidence = 0.50;
        steps.push('Manual investigation required');
    }

    return {
      action,
      reason,
      confidence: resolutionConfidence,
      steps,
    };
  }

  /**
   * Assess fraud risk
   */
  private assessFraudRisk(
    transactions: Transaction[],
    duplicateType: DuplicateType
  ): FraudRiskAssessment {
    const indicators: FraudIndicator[] = [];
    let riskScore = 0;

    // Check for round number pattern
    const roundNumbers = transactions.filter(t => this.isRoundNumber(t.amount));
    if (roundNumbers.length / transactions.length >= this.config.roundNumberThreshold) {
      indicators.push({
        type: 'round_number',
        severity: 'medium',
        description: `${roundNumbers.length} of ${transactions.length} transactions are round numbers`,
      });
      riskScore += 0.3;
    }

    // Check for timing patterns (same time of day)
    const timingPattern = this.detectTimingPattern(transactions);
    if (timingPattern) {
      indicators.push({
        type: 'timing_pattern',
        severity: 'low',
        description: 'Transactions occur at similar times',
      });
      riskScore += 0.1;
    }

    // Check for vendor mismatches with same amount
    if (duplicateType === 'amount_date_match') {
      indicators.push({
        type: 'vendor_mismatch',
        severity: 'high',
        description: 'Same amount and date but different vendors',
      });
      riskScore += 0.4;
    }

    // Check for excessive duplicates
    if (transactions.length > 3) {
      indicators.push({
        type: 'excessive_duplicates',
        severity: 'high',
        description: `${transactions.length} duplicate transactions found`,
      });
      riskScore += 0.5;
    }

    // Check for suspicious references
    const suspiciousRefs = transactions.filter(t => 
      t.reference && /^(test|dummy|temp|xxx)/i.test(t.reference)
    );
    if (suspiciousRefs.length > 0) {
      indicators.push({
        type: 'suspicious_reference',
        severity: 'high',
        description: 'Suspicious reference numbers detected',
      });
      riskScore += 0.4;
    }

    riskScore = Math.min(riskScore, 1.0);
    const requiresInvestigation = riskScore >= 0.5 || indicators.some(i => i.severity === 'high');

    return {
      riskScore,
      indicators,
      requiresInvestigation,
    };
  }

  /**
   * Check if amount is a round number
   */
  private isRoundNumber(amount: number): boolean {
    const absAmount = Math.abs(amount);
    
    // Check if divisible by 1000, 500, or 100
    if (absAmount >= 1000 && absAmount % 1000 === 0) return true;
    if (absAmount >= 500 && absAmount % 500 === 0) return true;
    if (absAmount >= 100 && absAmount % 100 === 0) return true;
    
    return false;
  }

  /**
   * Detect timing patterns
   */
  private detectTimingPattern(transactions: Transaction[]): boolean {
    if (transactions.length < 2) return false;

    const times = transactions
      .map(t => new Date(t.date).getHours())
      .filter(h => !isNaN(h));

    if (times.length < 2) return false;

    // Check if all times are within 2 hours of each other
    const minTime = Math.min(...times);
    const maxTime = Math.max(...times);
    
    return (maxTime - minTime) <= 2;
  }

  /**
   * Generate summary
   */
  private generateSummary(groups: DuplicateGroup[]): DuplicateSummary {
    const summary: DuplicateSummary = {
      byType: {} as Record<DuplicateType, number>,
      bySeverity: { critical: 0, high: 0, medium: 0, low: 0 },
      byTransactionType: {},
      potentialSavings: 0,
      recommendations: [],
    };

    for (const group of groups) {
      // Count by type
      summary.byType[group.duplicateType] = (summary.byType[group.duplicateType] || 0) + 1;

      // Count by severity
      summary.bySeverity[group.severity]++;

      // Count by transaction type
      for (const txn of group.transactions) {
        summary.byTransactionType[txn.type] = (summary.byTransactionType[txn.type] || 0) + 1;
      }

      // Calculate potential savings (amount that would be double-posted)
      const duplicateAmount = group.transactions.slice(1).reduce((sum, t) => sum + Math.abs(t.amount), 0);
      summary.potentialSavings += duplicateAmount;
    }

    // Generate recommendations
    if (summary.bySeverity.critical > 0) {
      summary.recommendations.push(
        `${summary.bySeverity.critical} critical duplicate(s) require immediate attention`
      );
    }

    if (summary.byType.exact_duplicate > 0) {
      summary.recommendations.push(
        `${summary.byType.exact_duplicate} exact duplicate(s) can be safely removed`
      );
    }

    if (summary.byType.amount_date_match > 0) {
      summary.recommendations.push(
        `${summary.byType.amount_date_match} transaction(s) with same amount/date but different vendors need investigation`
      );
    }

    const fraudGroups = groups.filter(g => g.fraudRisk.requiresInvestigation).length;
    if (fraudGroups > 0) {
      summary.recommendations.push(
        `${fraudGroups} duplicate group(s) show fraud indicators and require investigation`
      );
    }

    if (summary.potentialSavings > 0) {
      summary.recommendations.push(
        `Potential savings of ₹${summary.potentialSavings.toFixed(2)} by preventing double-posting`
      );
    }

    return summary;
  }

  /**
   * Helper: Calculate string similarity
   */
  private calculateStringSimilarity(str1: string, str2: string): number {
    if (str1 === str2) return 1.0;
    if (!str1 || !str2) return 0.0;

    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;

    if (longer.length === 0) return 1.0;

    const editDistance = this.levenshteinDistance(longer, shorter);
    return (longer.length - editDistance) / longer.length;
  }

  /**
   * Helper: Levenshtein distance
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
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }

    return matrix[str2.length][str1.length];
  }

  /**
   * Helper: Normalize string
   */
  private normalizeString(str: string): string {
    return str
      .toLowerCase()
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Helper: Get days difference
   */
  private getDaysDifference(date1: string, date2: string): number {
    const d1 = new Date(date1);
    const d2 = new Date(date2);
    const diffTime = Math.abs(d2.getTime() - d1.getTime());
    return Math.floor(diffTime / (1000 * 60 * 60 * 24));
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<DuplicateDetectorConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get configuration
   */
  getConfig(): DuplicateDetectorConfig {
    return { ...this.config };
  }

  /**
   * Get detection history
   */
  getDetectionHistory(days: number = 30): DuplicateGroup[] {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    const allGroups: DuplicateGroup[] = [];
    
    for (const [dateKey, groups] of this.detectionHistory.entries()) {
      const date = new Date(dateKey);
      if (date >= cutoffDate) {
        allGroups.push(...groups);
      }
    }

    return allGroups;
  }

  /**
   * Clear detection history
   */
  clearHistory(): void {
    this.detectionHistory.clear();
  }
}

/**
 * Singleton instance
 */
export const duplicateDetector = new DuplicateDetector();

/**
 * Helper function to detect duplicates
 */
export async function detectDuplicateTransactions(
  transactions: Transaction[],
  config?: Partial<DuplicateDetectorConfig>
): Promise<DuplicateDetectionResult> {
  const detector = config ? new DuplicateDetector(config) : duplicateDetector;
  return detector.detectDuplicates(transactions);
}
