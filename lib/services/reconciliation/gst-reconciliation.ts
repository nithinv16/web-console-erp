/**
 * GST Reconciliation Service
 * 
 * Provides automated reconciliation between GSTR-2A/2B data from GST portal
 * and purchase invoices in the system. Uses fuzzy matching for vendor names
 * and amounts with configurable tolerances.
 * 
 * Task: 22.5 - Implement GST reconciliation
 * Requirements: 23.5
 * 
 * Features:
 * - Fetch GSTR-2A/2B from GST portal (via GSP API)
 * - Match with purchase invoices automatically
 * - Auto-match transactions with 85-90% target rate
 * - Categorize mismatches (missing invoice, rate difference, amount difference)
 * - Support for Indian GST compliance requirements
 * - ITC (Input Tax Credit) tracking and validation
 */

import { createClient as createSessionClient } from '@/lib/supabase';
import { ApiError, ErrorCode, NotConfiguredError } from '@/lib/utils/errors';
import { FuzzyMatcher, type MatchFactor } from './fuzzy-matcher';

const supabase = createSessionClient();

// =====================================================
// TYPE DEFINITIONS
// =====================================================

export type GSTRType = 'GSTR2A' | 'GSTR2B';
export type MismatchType = 'missing_invoice' | 'rate_difference' | 'amount_difference' | 
                           'date_difference' | 'gstin_mismatch' | 'hsn_mismatch';
export type MatchConfidence = 'exact' | 'high' | 'medium' | 'low' | 'no_match';

export interface GSTR2Entry {
  id: string;
  supplierGstin: string;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceValue: number;
  taxableValue: number;
  placeOfSupply: string;
  reverseCharge: boolean;
  itcAvailable: boolean;
  reasonForIneligibility?: string;
  items: GSTR2Item[];
  // Metadata from GST portal
  filingStatus?: 'filed' | 'pending';
  filingDate?: string;
  returnPeriod: string;
  /** Absent on legacy cached rows, which only held invoices. Credit notes carry negative values. */
  documentType?: 'invoice' | 'credit_note' | 'debit_note';
}

export interface GSTR2Item {
  hsnCode: string;
  description?: string;
  taxableValue: number;
  taxRate: number;
  igstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  cessAmount: number;
}

export interface PurchaseInvoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  supplierGstin: string;
  supplierName: string;
  totalAmount: number;
  taxableAmount: number;
  igstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  cessAmount: number;
  items: PurchaseInvoiceItem[];
  status: 'draft' | 'posted' | 'cancelled';
}

export interface PurchaseInvoiceItem {
  hsnCode: string;
  description: string;
  quantity: number;
  rate: number;
  taxableValue: number;
  taxRate: number;
  igstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  cessAmount: number;
}

export interface GSTReconciliationConfig {
  // Matching thresholds
  autoMatchThreshold: number;      // Default: 0.85
  reviewThreshold: number;         // Default: 0.60
  
  // Tolerance settings
  amountTolerance: number;         // Default: 1 (₹1 for rounding)
  amountTolerancePercent: number;  // Default: 0.01 (1% for larger amounts)
  dateTolerance: number;           // Default: 7 (days)
  
  // ITC settings
  itcThresholdForAlert: number;    // Default: 10000 (₹10,000)
  
  // Processing settings
  batchSize: number;               // Default: 100
  enableFuzzyMatching: boolean;    // Default: true
}

export interface GSTReconciliationResult {
  // Summary
  summary: GSTReconciliationSummary;
  
  // Detailed results
  matched: GSTMatchedEntry[];
  mismatches: GSTMismatchEntry[];
  unmatchedGSTR: GSTR2Entry[];
  unmatchedPurchases: PurchaseInvoice[];
  
  // ITC analysis
  itcAnalysis: ITCAnalysis;
  
  // Processing metadata
  processingTimeMs: number;
  gstrType: GSTRType;
  taxPeriod: string;
  companyId: string;
}

export interface GSTReconciliationSummary {
  totalGSTREntries: number;
  totalPurchaseInvoices: number;
  matchedCount: number;
  mismatchCount: number;
  unmatchedGSTRCount: number;
  unmatchedPurchasesCount: number;
  matchPercentage: number;
  autoMatchRate: number;
}

export interface GSTMatchedEntry {
  gstrEntry: GSTR2Entry;
  purchaseInvoice: PurchaseInvoice;
  confidence: number;
  matchType: MatchConfidence;
  matchFactors: MatchFactor[];
  autoMatched: boolean;
  matchedAt: string;
}

export interface GSTMismatchEntry {
  gstrEntry: GSTR2Entry;
  purchaseInvoice: PurchaseInvoice;
  mismatchType: MismatchType;
  mismatchDetails: MismatchDetail[];
  suggestedAction: string;
  priority: 'high' | 'medium' | 'low';
}

export interface MismatchDetail {
  field: string;
  gstrValue: any;
  purchaseValue: any;
  difference?: number;
  differencePercent?: number;
}

export interface ITCAnalysis {
  totalITCInGSTR: ITCBreakdown;
  totalITCInBooks: ITCBreakdown;
  itcDifference: ITCBreakdown;
  eligibleITC: ITCBreakdown;
  ineligibleITC: ITCBreakdown;
  blockedITC: ITCBreakdown;
  alerts: ITCAlert[];
}

export interface ITCBreakdown {
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
  total: number;
}

export interface ITCAlert {
  type: 'excess_claim' | 'unclaimed' | 'ineligible' | 'blocked' | 'mismatch';
  message: string;
  amount: number;
  supplierGstin?: string;
  invoiceNumber?: string;
  severity: 'critical' | 'warning' | 'info';
}

// GST Portal API Response types
export interface GSTPortalResponse {
  success: boolean;
  data?: GSTR2Entry[];
  error?: string;
  errorCode?: string;
}

const DEFAULT_CONFIG: GSTReconciliationConfig = {
  autoMatchThreshold: 0.85,
  reviewThreshold: 0.60,
  amountTolerance: 1,
  amountTolerancePercent: 0.01,
  dateTolerance: 7,
  itcThresholdForAlert: 10000,
  batchSize: 100,
  enableFuzzyMatching: true,
};


// =====================================================
// GST RECONCILIATION SERVICE
// =====================================================

export class GSTReconciliationService {
  private config: GSTReconciliationConfig;
  private fuzzyMatcher: FuzzyMatcher;

  constructor(config: Partial<GSTReconciliationConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.fuzzyMatcher = new FuzzyMatcher({
      amountTolerance: this.config.amountTolerance,
      amountTolerancePercent: this.config.amountTolerancePercent,
      dateTolerance: this.config.dateTolerance,
    });
  }

  /**
   * GSTR-2A/2B entries for the period.
   *
   * There is no GSP integration, so the source is what the seller uploaded from gst.gov.in
   * (POST /api/gst-reconciliation/gstr-upload → gstr_cache). `companyId` is the seller id
   * (= auth user id); `taxPeriod` is YYYY-MM-01.
   */
  async fetchGSTRData(
    companyId: string,
    taxPeriod: string,
    gstrType: GSTRType = 'GSTR2B'
  ): Promise<GSTR2Entry[]> {
    let cached: GSTR2Entry[] | null;
    try {
      cached = await this.getCachedGSTRData(companyId, taxPeriod, gstrType);
    } catch (error) {
      console.error('Error reading uploaded GSTR data:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, `Failed to read uploaded ${gstrType} data`, { error });
    }

    if (cached !== null) return cached;

    // Returning [] would read as "the portal has no invoices" and flag every purchase as
    // missing, so say what is needed instead.
    const label = gstrType === 'GSTR2A' ? 'GSTR-2A' : 'GSTR-2B';
    throw new NotConfiguredError(
      `No ${label} data for ${taxPeriod.slice(0, 7)}. Download the ${label} JSON for this period from gst.gov.in (Returns → ${label} → Download) and upload it here.`,
      { taxPeriod, gstrType, integration: 'gstr_upload' }
    );
  }

  /**
   * Uploaded GSTR data for the period, or null when nothing was uploaded. An uploaded file
   * with zero documents is a real answer ([]), not "missing".
   */
  async getCachedGSTRData(
    companyId: string,
    taxPeriod: string,
    gstrType: GSTRType
  ): Promise<GSTR2Entry[] | null> {
    const { data, error } = await supabase
      .from('gstr_cache')
      .select('entries')
      .eq('company_id', companyId)
      .eq('tax_period', taxPeriod)
      .eq('gstr_type', gstrType)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;
    return Array.isArray(data.entries) ? (data.entries as GSTR2Entry[]) : [];
  }


  /**
   * Get purchase invoices for reconciliation
   */
  async getPurchaseInvoices(
    companyId: string,
    taxPeriod: string
  ): Promise<PurchaseInvoice[]> {
    const startDate = taxPeriod;
    const endDate = this.getNextMonth(taxPeriod);

    // Purchase bills are invoices with invoice_type 'purchase' (erp_create_invoice), keyed on
    // seller_id. purchase_orders carries no GST split and no company_id.
    const { data: invoices, error } = await supabase
      .from('invoices')
      .select(`
        id,
        invoice_number,
        invoice_date,
        total_amount,
        taxable_amount,
        subtotal,
        cgst_amount,
        sgst_amount,
        igst_amount,
        cess_amount,
        status,
        buyer_gstin,
        suppliers:supplier_id(id, name, gst_number),
        invoice_items(
          id,
          description,
          hsn_code,
          quantity,
          unit_price,
          taxable_amount,
          tax_rate,
          cgst_amount,
          sgst_amount,
          igst_amount,
          cess_amount
        )
      `)
      .eq('seller_id', companyId)
      .eq('invoice_type', 'purchase')
      .is('reverses_invoice_id', null)
      .gte('invoice_date', startDate)
      .lt('invoice_date', endDate)
      .not('status', 'in', '(draft,cancelled)');

    if (error) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch purchase invoices', { error });
    }

    return (invoices || []).map(inv => this.mapToPurchaseInvoice(inv));
  }

  /**
   * Map database record to PurchaseInvoice type
   */
  private mapToPurchaseInvoice(record: any): PurchaseInvoice {
    return {
      id: record.id,
      invoiceNumber: record.invoice_number,
      invoiceDate: record.invoice_date,
      supplierGstin: String(record.suppliers?.gst_number || '').toUpperCase(),
      supplierName: record.suppliers?.name || '',
      totalAmount: Number(record.total_amount || 0),
      taxableAmount: Number(record.taxable_amount ?? record.subtotal ?? 0),
      igstAmount: Number(record.igst_amount || 0),
      cgstAmount: Number(record.cgst_amount || 0),
      sgstAmount: Number(record.sgst_amount || 0),
      cessAmount: Number(record.cess_amount || 0),
      items: (record.invoice_items || []).map((item: any) => ({
        hsnCode: item.hsn_code || '',
        description: item.description || '',
        quantity: Number(item.quantity || 0),
        rate: Number(item.unit_price || 0),
        taxableValue: Number(item.taxable_amount || 0),
        taxRate: Number(item.tax_rate || 0),
        igstAmount: Number(item.igst_amount || 0),
        cgstAmount: Number(item.cgst_amount || 0),
        sgstAmount: Number(item.sgst_amount || 0),
        cessAmount: Number(item.cess_amount || 0),
      })),
      status: 'posted',
    };
  }

  /**
   * Main reconciliation function
   * Requirement 23.5: Match with purchase invoices, auto-match transactions
   */
  async reconcile(
    companyId: string,
    taxPeriod: string,
    gstrType: GSTRType = 'GSTR2B'
  ): Promise<GSTReconciliationResult> {
    const startTime = Date.now();

    // Fetch GSTR data
    const gstrEntries = await this.fetchGSTRData(companyId, taxPeriod, gstrType);
    
    // Fetch purchase invoices
    const purchaseInvoices = await this.getPurchaseInvoices(companyId, taxPeriod);

    // Perform reconciliation
    const result = await this.performReconciliation(gstrEntries, purchaseInvoices);

    // Calculate ITC analysis
    const itcAnalysis = this.calculateITCAnalysis(result, gstrEntries, purchaseInvoices);

    return {
      summary: this.calculateSummary(result, gstrEntries.length, purchaseInvoices.length),
      matched: result.matched,
      mismatches: result.mismatches,
      unmatchedGSTR: result.unmatchedGSTR,
      unmatchedPurchases: result.unmatchedPurchases,
      itcAnalysis,
      processingTimeMs: Date.now() - startTime,
      gstrType,
      taxPeriod,
      companyId,
    };
  }


  /**
   * Perform the actual reconciliation matching
   */
  private async performReconciliation(
    gstrEntries: GSTR2Entry[],
    purchaseInvoices: PurchaseInvoice[]
  ): Promise<{
    matched: GSTMatchedEntry[];
    mismatches: GSTMismatchEntry[];
    unmatchedGSTR: GSTR2Entry[];
    unmatchedPurchases: PurchaseInvoice[];
  }> {
    const matched: GSTMatchedEntry[] = [];
    const mismatches: GSTMismatchEntry[] = [];
    const unmatchedGSTR: GSTR2Entry[] = [];
    
    // Create maps for efficient lookup
    const purchaseByGstinInvoice = new Map<string, PurchaseInvoice>();
    const purchaseByGstin = new Map<string, PurchaseInvoice[]>();
    
    purchaseInvoices.forEach(inv => {
      // Exact key: GSTIN + Invoice Number
      const exactKey = `${inv.supplierGstin}-${inv.invoiceNumber}`.toLowerCase();
      purchaseByGstinInvoice.set(exactKey, inv);
      
      // Group by GSTIN for fuzzy matching
      const gstinKey = inv.supplierGstin.toLowerCase();
      if (!purchaseByGstin.has(gstinKey)) {
        purchaseByGstin.set(gstinKey, []);
      }
      purchaseByGstin.get(gstinKey)!.push(inv);
    });

    const matchedPurchaseIds = new Set<string>();

    // Only invoices are matched against purchase bills. Credit/debit notes from suppliers
    // still count in the ITC totals (credit notes negatively) but have no bill to match.
    const matchable = gstrEntries.filter(e => !e.documentType || e.documentType === 'invoice');

    // Process each GSTR entry
    for (const gstrEntry of matchable) {
      const matchResult = this.findBestMatch(gstrEntry, purchaseByGstinInvoice, purchaseByGstin, matchedPurchaseIds);
      
      if (matchResult.match) {
        if (matchResult.hasMismatch) {
          mismatches.push(matchResult.mismatchEntry!);
        } else {
          matched.push(matchResult.matchedEntry!);
        }
        matchedPurchaseIds.add(matchResult.match.id);
      } else {
        unmatchedGSTR.push(gstrEntry);
      }
    }

    // Find unmatched purchase invoices
    const unmatchedPurchases = purchaseInvoices.filter(inv => !matchedPurchaseIds.has(inv.id));

    return { matched, mismatches, unmatchedGSTR, unmatchedPurchases };
  }

  /**
   * Find the best matching purchase invoice for a GSTR entry
   */
  private findBestMatch(
    gstrEntry: GSTR2Entry,
    purchaseByGstinInvoice: Map<string, PurchaseInvoice>,
    purchaseByGstin: Map<string, PurchaseInvoice[]>,
    matchedIds: Set<string>
  ): {
    match: PurchaseInvoice | null;
    matchedEntry?: GSTMatchedEntry;
    mismatchEntry?: GSTMismatchEntry;
    hasMismatch: boolean;
  } {
    // Try exact match first (GSTIN + Invoice Number)
    const exactKey = `${gstrEntry.supplierGstin}-${gstrEntry.invoiceNumber}`.toLowerCase();
    const exactMatch = purchaseByGstinInvoice.get(exactKey);
    
    if (exactMatch && !matchedIds.has(exactMatch.id)) {
      const mismatchDetails = this.checkForMismatches(gstrEntry, exactMatch);
      
      if (mismatchDetails.length === 0) {
        return {
          match: exactMatch,
          matchedEntry: this.createMatchedEntry(gstrEntry, exactMatch, 1.0, 'exact', true),
          hasMismatch: false,
        };
      } else {
        return {
          match: exactMatch,
          mismatchEntry: this.createMismatchEntry(gstrEntry, exactMatch, mismatchDetails),
          hasMismatch: true,
        };
      }
    }

    // Try fuzzy matching by GSTIN
    if (this.config.enableFuzzyMatching) {
      const gstinKey = gstrEntry.supplierGstin.toLowerCase();
      const candidateInvoices = purchaseByGstin.get(gstinKey) || [];
      const availableCandidates = candidateInvoices.filter(inv => !matchedIds.has(inv.id));
      
      if (availableCandidates.length > 0) {
        const fuzzyResult = this.findFuzzyMatch(gstrEntry, availableCandidates);
        
        if (fuzzyResult.match && fuzzyResult.confidence >= this.config.reviewThreshold) {
          const mismatchDetails = this.checkForMismatches(gstrEntry, fuzzyResult.match);
          
          if (mismatchDetails.length === 0 && fuzzyResult.confidence >= this.config.autoMatchThreshold) {
            return {
              match: fuzzyResult.match,
              matchedEntry: this.createMatchedEntry(
                gstrEntry, 
                fuzzyResult.match, 
                fuzzyResult.confidence, 
                this.getMatchConfidence(fuzzyResult.confidence),
                fuzzyResult.confidence >= this.config.autoMatchThreshold
              ),
              hasMismatch: false,
            };
          } else if (mismatchDetails.length > 0) {
            return {
              match: fuzzyResult.match,
              mismatchEntry: this.createMismatchEntry(gstrEntry, fuzzyResult.match, mismatchDetails),
              hasMismatch: true,
            };
          }
        }
      }
    }

    return { match: null, hasMismatch: false };
  }


  /**
   * Find fuzzy match among candidate invoices
   */
  private findFuzzyMatch(
    gstrEntry: GSTR2Entry,
    candidates: PurchaseInvoice[]
  ): { match: PurchaseInvoice | null; confidence: number; factors: MatchFactor[] } {
    let bestMatch: PurchaseInvoice | null = null;
    let bestConfidence = 0;
    let bestFactors: MatchFactor[] = [];

    for (const candidate of candidates) {
      const factors = this.calculateMatchFactors(gstrEntry, candidate);
      const confidence = this.calculateOverallConfidence(factors);

      if (confidence > bestConfidence) {
        bestConfidence = confidence;
        bestMatch = candidate;
        bestFactors = factors;
      }
    }

    return { match: bestMatch, confidence: bestConfidence, factors: bestFactors };
  }

  /**
   * Calculate match factors between GSTR entry and purchase invoice
   */
  private calculateMatchFactors(gstrEntry: GSTR2Entry, invoice: PurchaseInvoice): MatchFactor[] {
    const factors: MatchFactor[] = [];

    // Amount matching
    const amountDiff = Math.abs(gstrEntry.invoiceValue - invoice.totalAmount);
    const amountPercent = invoice.totalAmount > 0 ? amountDiff / invoice.totalAmount : 1;
    const amountScore = amountDiff <= this.config.amountTolerance ? 1.0 :
                        amountPercent <= this.config.amountTolerancePercent ? 0.9 :
                        amountPercent <= 0.05 ? 0.7 : 0.3;
    factors.push({
      factor: 'amount',
      score: amountScore,
      weight: 0.35,
      details: `GSTR: ₹${gstrEntry.invoiceValue}, Books: ₹${invoice.totalAmount}, Diff: ₹${amountDiff.toFixed(2)}`,
    });

    // Invoice number matching (fuzzy)
    const invoiceNumScore = this.calculateInvoiceNumberSimilarity(
      gstrEntry.invoiceNumber, 
      invoice.invoiceNumber
    );
    factors.push({
      factor: 'reference',
      score: invoiceNumScore,
      weight: 0.25,
      details: `GSTR: ${gstrEntry.invoiceNumber}, Books: ${invoice.invoiceNumber}`,
    });

    // Date matching
    const dateDiff = Math.abs(
      new Date(gstrEntry.invoiceDate).getTime() - new Date(invoice.invoiceDate).getTime()
    ) / (1000 * 60 * 60 * 24);
    const dateScore = dateDiff === 0 ? 1.0 :
                      dateDiff <= this.config.dateTolerance ? 0.8 :
                      dateDiff <= 30 ? 0.5 : 0.2;
    factors.push({
      factor: 'date',
      score: dateScore,
      weight: 0.20,
      details: `GSTR: ${gstrEntry.invoiceDate}, Books: ${invoice.invoiceDate}, Diff: ${dateDiff} days`,
    });

    // Tax amount matching
    const taxDiff = Math.abs(
      (gstrEntry.items.reduce((sum, i) => sum + i.igstAmount + i.cgstAmount + i.sgstAmount, 0)) -
      (invoice.igstAmount + invoice.cgstAmount + invoice.sgstAmount)
    );
    const taxScore = taxDiff <= 1 ? 1.0 : taxDiff <= 10 ? 0.8 : taxDiff <= 100 ? 0.5 : 0.2;
    factors.push({
      factor: 'vendorName', // Using vendorName slot for tax matching
      score: taxScore,
      weight: 0.20,
      details: `Tax difference: ₹${taxDiff.toFixed(2)}`,
    });

    return factors;
  }

  /**
   * Calculate invoice number similarity using Levenshtein distance
   */
  private calculateInvoiceNumberSimilarity(gstrNum: string, bookNum: string): number {
    const a = gstrNum.toLowerCase().replace(/[^a-z0-9]/g, '');
    const b = bookNum.toLowerCase().replace(/[^a-z0-9]/g, '');
    
    if (a === b) return 1.0;
    if (a.includes(b) || b.includes(a)) return 0.9;
    
    const distance = this.levenshteinDistance(a, b);
    const maxLen = Math.max(a.length, b.length);
    
    if (maxLen === 0) return 0;
    return Math.max(0, 1 - distance / maxLen);
  }

  /**
   * Levenshtein distance calculation
   */
  private levenshteinDistance(a: string, b: string): number {
    const matrix: number[][] = [];
    
    for (let i = 0; i <= b.length; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= a.length; j++) {
      matrix[0][j] = j;
    }
    
    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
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
    
    return matrix[b.length][a.length];
  }

  /**
   * Calculate overall confidence from factors
   */
  private calculateOverallConfidence(factors: MatchFactor[]): number {
    let totalWeight = 0;
    let weightedSum = 0;
    
    for (const factor of factors) {
      weightedSum += factor.score * factor.weight;
      totalWeight += factor.weight;
    }
    
    return totalWeight > 0 ? weightedSum / totalWeight : 0;
  }

  /**
   * Get match confidence level
   */
  private getMatchConfidence(confidence: number): MatchConfidence {
    if (confidence >= 0.95) return 'exact';
    if (confidence >= 0.85) return 'high';
    if (confidence >= 0.60) return 'medium';
    if (confidence >= 0.30) return 'low';
    return 'no_match';
  }


  /**
   * Check for mismatches between GSTR entry and purchase invoice
   */
  private checkForMismatches(gstrEntry: GSTR2Entry, invoice: PurchaseInvoice): MismatchDetail[] {
    const mismatches: MismatchDetail[] = [];

    // Amount mismatch
    const amountDiff = Math.abs(gstrEntry.invoiceValue - invoice.totalAmount);
    if (amountDiff > this.config.amountTolerance) {
      const percentDiff = invoice.totalAmount > 0 ? (amountDiff / invoice.totalAmount) * 100 : 100;
      if (percentDiff > this.config.amountTolerancePercent * 100) {
        mismatches.push({
          field: 'invoiceValue',
          gstrValue: gstrEntry.invoiceValue,
          purchaseValue: invoice.totalAmount,
          difference: amountDiff,
          differencePercent: percentDiff,
        });
      }
    }

    // Tax rate mismatch (check total tax)
    const gstrTax = gstrEntry.items.reduce((sum, i) => 
      sum + i.igstAmount + i.cgstAmount + i.sgstAmount, 0);
    const bookTax = invoice.igstAmount + invoice.cgstAmount + invoice.sgstAmount;
    const taxDiff = Math.abs(gstrTax - bookTax);
    
    if (taxDiff > this.config.amountTolerance) {
      mismatches.push({
        field: 'taxAmount',
        gstrValue: gstrTax,
        purchaseValue: bookTax,
        difference: taxDiff,
      });
    }

    // Date mismatch
    const gstrDate = new Date(gstrEntry.invoiceDate);
    const bookDate = new Date(invoice.invoiceDate);
    const dateDiff = Math.abs(gstrDate.getTime() - bookDate.getTime()) / (1000 * 60 * 60 * 24);
    
    if (dateDiff > this.config.dateTolerance) {
      mismatches.push({
        field: 'invoiceDate',
        gstrValue: gstrEntry.invoiceDate,
        purchaseValue: invoice.invoiceDate,
        difference: dateDiff,
      });
    }

    return mismatches;
  }

  /**
   * Create a matched entry record
   */
  private createMatchedEntry(
    gstrEntry: GSTR2Entry,
    invoice: PurchaseInvoice,
    confidence: number,
    matchType: MatchConfidence,
    autoMatched: boolean
  ): GSTMatchedEntry {
    return {
      gstrEntry,
      purchaseInvoice: invoice,
      confidence,
      matchType,
      matchFactors: this.calculateMatchFactors(gstrEntry, invoice),
      autoMatched,
      matchedAt: new Date().toISOString(),
    };
  }

  /**
   * Create a mismatch entry record
   */
  private createMismatchEntry(
    gstrEntry: GSTR2Entry,
    invoice: PurchaseInvoice,
    mismatchDetails: MismatchDetail[]
  ): GSTMismatchEntry {
    const primaryMismatch = mismatchDetails[0];
    let mismatchType: MismatchType = 'amount_difference';
    
    if (primaryMismatch.field === 'taxAmount') {
      mismatchType = 'rate_difference';
    } else if (primaryMismatch.field === 'invoiceDate') {
      mismatchType = 'date_difference';
    }

    return {
      gstrEntry,
      purchaseInvoice: invoice,
      mismatchType,
      mismatchDetails,
      suggestedAction: this.getSuggestedAction(mismatchType, mismatchDetails),
      priority: this.calculateMismatchPriority(mismatchDetails),
    };
  }

  /**
   * Get suggested action for mismatch
   */
  private getSuggestedAction(mismatchType: MismatchType, details: MismatchDetail[]): string {
    switch (mismatchType) {
      case 'amount_difference':
        const amountDiff = details.find(d => d.field === 'invoiceValue')?.difference || 0;
        if (amountDiff < 100) {
          return 'Minor amount difference - verify rounding. Consider accepting if within tolerance.';
        }
        return 'Significant amount difference - contact supplier for clarification or check for credit/debit notes.';
      
      case 'rate_difference':
        return 'Tax rate mismatch - verify HSN code and applicable tax rate. May need to request corrected invoice.';
      
      case 'date_difference':
        return 'Invoice date mismatch - verify correct invoice date. May be due to different date formats.';
      
      case 'missing_invoice':
        return 'Invoice not found in books - create purchase entry or verify if invoice was received.';
      
      default:
        return 'Review and reconcile manually.';
    }
  }

  /**
   * Calculate mismatch priority
   */
  private calculateMismatchPriority(details: MismatchDetail[]): 'high' | 'medium' | 'low' {
    const totalDiff = details.reduce((sum, d) => sum + (d.difference || 0), 0);
    
    if (totalDiff > 10000) return 'high';
    if (totalDiff > 1000) return 'medium';
    return 'low';
  }


  /**
   * Calculate reconciliation summary
   */
  private calculateSummary(
    result: {
      matched: GSTMatchedEntry[];
      mismatches: GSTMismatchEntry[];
      unmatchedGSTR: GSTR2Entry[];
      unmatchedPurchases: PurchaseInvoice[];
    },
    totalGSTR: number,
    totalPurchases: number
  ): GSTReconciliationSummary {
    const matchedCount = result.matched.length;
    const autoMatchedCount = result.matched.filter(m => m.autoMatched).length;
    
    return {
      totalGSTREntries: totalGSTR,
      totalPurchaseInvoices: totalPurchases,
      matchedCount,
      mismatchCount: result.mismatches.length,
      unmatchedGSTRCount: result.unmatchedGSTR.length,
      unmatchedPurchasesCount: result.unmatchedPurchases.length,
      matchPercentage: totalGSTR > 0 ? (matchedCount / totalGSTR) * 100 : 0,
      autoMatchRate: totalGSTR > 0 ? (autoMatchedCount / totalGSTR) * 100 : 0,
    };
  }

  /**
   * Calculate ITC analysis
   */
  private calculateITCAnalysis(
    result: {
      matched: GSTMatchedEntry[];
      mismatches: GSTMismatchEntry[];
      unmatchedGSTR: GSTR2Entry[];
      unmatchedPurchases: PurchaseInvoice[];
    },
    gstrEntries: GSTR2Entry[],
    purchaseInvoices: PurchaseInvoice[]
  ): ITCAnalysis {
    // Calculate ITC from GSTR
    const itcInGSTR = this.calculateITCFromGSTR(gstrEntries);
    
    // Calculate ITC from books
    const itcInBooks = this.calculateITCFromBooks(purchaseInvoices);
    
    // Calculate difference
    const itcDifference: ITCBreakdown = {
      igst: itcInGSTR.igst - itcInBooks.igst,
      cgst: itcInGSTR.cgst - itcInBooks.cgst,
      sgst: itcInGSTR.sgst - itcInBooks.sgst,
      cess: itcInGSTR.cess - itcInBooks.cess,
      total: itcInGSTR.total - itcInBooks.total,
    };

    // Calculate eligible ITC (from matched entries)
    const eligibleITC = this.calculateEligibleITC(result.matched);
    
    // Calculate ineligible ITC
    const ineligibleITC = this.calculateIneligibleITC(gstrEntries);
    
    // Generate alerts
    const alerts = this.generateITCAlerts(itcDifference, result, gstrEntries);

    return {
      totalITCInGSTR: itcInGSTR,
      totalITCInBooks: itcInBooks,
      itcDifference,
      eligibleITC,
      ineligibleITC,
      blockedITC: { igst: 0, cgst: 0, sgst: 0, cess: 0, total: 0 },
      alerts,
    };
  }

  /**
   * Calculate ITC from GSTR entries
   */
  private calculateITCFromGSTR(entries: GSTR2Entry[]): ITCBreakdown {
    let igst = 0, cgst = 0, sgst = 0, cess = 0;
    
    for (const entry of entries) {
      if (entry.itcAvailable) {
        for (const item of entry.items) {
          igst += item.igstAmount;
          cgst += item.cgstAmount;
          sgst += item.sgstAmount;
          cess += item.cessAmount;
        }
      }
    }
    
    return { igst, cgst, sgst, cess, total: igst + cgst + sgst + cess };
  }

  /**
   * Calculate ITC from purchase invoices
   */
  private calculateITCFromBooks(invoices: PurchaseInvoice[]): ITCBreakdown {
    let igst = 0, cgst = 0, sgst = 0, cess = 0;
    
    for (const invoice of invoices) {
      igst += invoice.igstAmount;
      cgst += invoice.cgstAmount;
      sgst += invoice.sgstAmount;
      cess += invoice.cessAmount;
    }
    
    return { igst, cgst, sgst, cess, total: igst + cgst + sgst + cess };
  }

  /**
   * Calculate eligible ITC from matched entries
   */
  private calculateEligibleITC(matched: GSTMatchedEntry[]): ITCBreakdown {
    let igst = 0, cgst = 0, sgst = 0, cess = 0;
    
    for (const match of matched) {
      if (match.gstrEntry.itcAvailable) {
        for (const item of match.gstrEntry.items) {
          igst += item.igstAmount;
          cgst += item.cgstAmount;
          sgst += item.sgstAmount;
          cess += item.cessAmount;
        }
      }
    }
    
    return { igst, cgst, sgst, cess, total: igst + cgst + sgst + cess };
  }

  /**
   * Calculate ineligible ITC
   */
  private calculateIneligibleITC(entries: GSTR2Entry[]): ITCBreakdown {
    let igst = 0, cgst = 0, sgst = 0, cess = 0;
    
    for (const entry of entries) {
      if (!entry.itcAvailable) {
        for (const item of entry.items) {
          igst += item.igstAmount;
          cgst += item.cgstAmount;
          sgst += item.sgstAmount;
          cess += item.cessAmount;
        }
      }
    }
    
    return { igst, cgst, sgst, cess, total: igst + cgst + sgst + cess };
  }


  /**
   * Generate ITC alerts
   */
  private generateITCAlerts(
    itcDifference: ITCBreakdown,
    result: {
      matched: GSTMatchedEntry[];
      mismatches: GSTMismatchEntry[];
      unmatchedGSTR: GSTR2Entry[];
      unmatchedPurchases: PurchaseInvoice[];
    },
    gstrEntries: GSTR2Entry[]
  ): ITCAlert[] {
    const alerts: ITCAlert[] = [];

    // Alert for excess ITC claimed
    if (itcDifference.total < -this.config.itcThresholdForAlert) {
      alerts.push({
        type: 'excess_claim',
        message: `Excess ITC claimed in books: ₹${Math.abs(itcDifference.total).toFixed(2)} more than available in GSTR-2B`,
        amount: Math.abs(itcDifference.total),
        severity: 'critical',
      });
    }

    // Alert for unclaimed ITC
    if (itcDifference.total > this.config.itcThresholdForAlert) {
      alerts.push({
        type: 'unclaimed',
        message: `Unclaimed ITC available: ₹${itcDifference.total.toFixed(2)} in GSTR-2B not claimed in books`,
        amount: itcDifference.total,
        severity: 'warning',
      });
    }

    // Alert for unmatched GSTR entries with significant ITC
    for (const entry of result.unmatchedGSTR) {
      const entryITC = entry.items.reduce((sum, i) => 
        sum + i.igstAmount + i.cgstAmount + i.sgstAmount, 0);
      
      if (entryITC > this.config.itcThresholdForAlert) {
        alerts.push({
          type: 'mismatch',
          message: `Unmatched GSTR entry from ${entry.supplierName} with ITC ₹${entryITC.toFixed(2)}`,
          amount: entryITC,
          supplierGstin: entry.supplierGstin,
          invoiceNumber: entry.invoiceNumber,
          severity: 'warning',
        });
      }
    }

    // Alert for ineligible ITC
    const ineligibleEntries = gstrEntries.filter(e => !e.itcAvailable);
    for (const entry of ineligibleEntries) {
      const entryITC = entry.items.reduce((sum, i) => 
        sum + i.igstAmount + i.cgstAmount + i.sgstAmount, 0);
      
      if (entryITC > this.config.itcThresholdForAlert) {
        alerts.push({
          type: 'ineligible',
          message: `Ineligible ITC from ${entry.supplierName}: ₹${entryITC.toFixed(2)}. Reason: ${entry.reasonForIneligibility || 'Not specified'}`,
          amount: entryITC,
          supplierGstin: entry.supplierGstin,
          invoiceNumber: entry.invoiceNumber,
          severity: 'info',
        });
      }
    }

    return alerts;
  }

  /**
   * Save reconciliation result to database
   */
  async saveReconciliationResult(result: GSTReconciliationResult): Promise<string> {
    const { data, error } = await supabase
      .from('gst_reconciliation_results')
      .insert({
        company_id: result.companyId,
        tax_period: result.taxPeriod,
        gstr_type: result.gstrType,
        summary: result.summary,
        matched_count: result.matched.length,
        mismatch_count: result.mismatches.length,
        unmatched_gstr_count: result.unmatchedGSTR.length,
        unmatched_purchases_count: result.unmatchedPurchases.length,
        itc_analysis: result.itcAnalysis,
        processing_time_ms: result.processingTimeMs,
        created_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (error) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to save reconciliation result', { error });
    }

    return data.id;
  }

  /**
   * Get next month date string
   */
  private getNextMonth(taxPeriod: string): string {
    // String arithmetic: Date parsing/formatting would shift by the server's timezone.
    const [y, m] = taxPeriod.slice(0, 7).split('-').map(Number);
    const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
    return `${next.y}-${String(next.m).padStart(2, '0')}-01`;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<GSTReconciliationConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): GSTReconciliationConfig {
    return { ...this.config };
  }
}

// =====================================================
// SINGLETON INSTANCE & HELPER FUNCTIONS
// =====================================================

export const gstReconciliationService = new GSTReconciliationService();

/**
 * Helper function to reconcile GST data
 */
export async function reconcileGST(
  companyId: string,
  taxPeriod: string,
  gstrType: GSTRType = 'GSTR2B',
  config?: Partial<GSTReconciliationConfig>
): Promise<GSTReconciliationResult> {
  const service = config 
    ? new GSTReconciliationService(config) 
    : gstReconciliationService;
  return service.reconcile(companyId, taxPeriod, gstrType);
}

/**
 * Helper function to fetch GSTR data
 */
export async function fetchGSTRData(
  companyId: string,
  taxPeriod: string,
  gstrType: GSTRType = 'GSTR2B'
): Promise<GSTR2Entry[]> {
  return gstReconciliationService.fetchGSTRData(companyId, taxPeriod, gstrType);
}
