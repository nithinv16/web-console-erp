// @ts-nocheck
/**
 * Reconciliation Services
 * 
 * Exports all reconciliation-related services including:
 * - Fuzzy matching engine for bank reconciliation
 * - Auto-matching service with 85-90% target match rate
 * - Split payment handler for multi-invoice payments
 * - GST reconciliation for GSTR-2A/2B matching
 */

// Export fuzzy matcher
export * from './fuzzy-matcher';

// Export auto-matcher (excluding re-exported types to avoid conflicts)
export { 
  AutoMatcher,
  autoMatcher,
  autoMatchTransactions,
  type AutoMatchConfig,
  type AutoMatchResult,
  type MatchedPair,
  type ReviewItem,
  type SuggestedMatch,
  type UnmatchedItem,
  type ConfidenceDistribution,
  type LearnedPattern,
} from './auto-matcher';

// Export split payment handler
export {
  SplitPaymentHandler,
  splitPaymentHandler,
  suggestSplitAllocation,
  type Invoice,
  type SplitAllocation,
  type SplitPaymentSuggestion,
  type SplitPaymentResult,
  type SplitPaymentConfig,
} from './split-payment-handler';

// Export GST reconciliation service
export {
  GSTReconciliationService,
  gstReconciliationService,
  reconcileGST,
  fetchGSTRData,
  type GSTRType,
  type MismatchType,
  type MatchConfidence,
  type GSTR2Entry,
  type GSTR2Item,
  type PurchaseInvoice,
  type PurchaseInvoiceItem,
  type GSTReconciliationConfig,
  type GSTReconciliationResult,
  type GSTReconciliationSummary,
  type GSTMatchedEntry,
  type GSTMismatchEntry,
  type MismatchDetail,
  type ITCAnalysis,
  type ITCBreakdown,
  type ITCAlert,
} from './gst-reconciliation';

// Export GST mismatch categorizer (Task 22.6)
export {
  GSTMismatchCategorizer,
  gstMismatchCategorizer,
  categorizeMismatches,
  generateMismatchSummary,
  type MismatchCategory,
  type MismatchSeverity,
  type ResolutionStatus,
  type CategorizedMismatch,
  type MismatchFieldDetail,
  type SuggestedAction,
  type MismatchSummary,
  type MismatchCategorizationConfig,
} from './gst-mismatch-categorizer';

// Export reconciliation coverage tracker (Task 22.8)
export {
  ReconciliationCoverageTracker,
  coverageTracker,
  calculateReconciliationCoverage,
  getCoverageTrend,
  generateCoverageReport,
  type ReconciliationType,
  type CoverageStatus,
  type TrendDirection,
  type CoverageConfig,
  type CoverageMetrics,
  type CoverageBreakdown,
  type CoverageTrend,
  type PeriodCoverage,
  type CoverageAlert,
  type VendorCoverage,
  type CoverageReport,
} from './reconciliation-coverage-tracker';

// Export duplicate detector (Task 22.9)
export {
  DuplicateDetector,
  duplicateDetector,
  detectDuplicateTransactions,
  type Transaction,
  type DuplicateGroup,
  type DuplicateType,
  type DuplicateMatchFactor,
  type ResolutionSuggestion,
  type FraudRiskAssessment,
  type FraudIndicator,
  type DuplicateDetectorConfig,
  type DuplicateDetectionResult,
  type DuplicateSummary,
} from './duplicate-detector';
