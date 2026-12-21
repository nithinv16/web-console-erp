// @ts-nocheck
/**
 * GST Mismatch Categorizer Service
 * 
 * Provides detailed categorization of GST mismatches between GSTR-2A/2B data
 * and purchase invoices. Categorizes mismatches by type and provides
 * actionable insights for resolution.
 * 
 * Task: 22.6 - Categorize GST mismatches
 * Requirements: 23.6
 * 
 * Mismatch Categories:
 * - Missing Invoice: Invoice in GSTR but not in books
 * - Rate Difference: Tax rate mismatch between GSTR and books
 * - Amount Difference: Invoice value or taxable value mismatch
 * - Date Difference: Invoice date mismatch
 * - GSTIN Mismatch: Supplier GSTIN discrepancy
 * - HSN Mismatch: HSN code mismatch
 * - Duplicate Entry: Same invoice appearing multiple times
 * - Cancelled Invoice: Invoice cancelled but appearing in GSTR
 */

import { createClient as createSessionClient } from '@/lib/supabase';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { buildCsv } from '@/lib/utils/csv';
import type { 
  GSTR2Entry, 
  PurchaseInvoice, 
  GSTMismatchEntry,
  MismatchDetail,
  MismatchType 
} from './gst-reconciliation';

const supabase = createSessionClient();

// =====================================================
// TYPE DEFINITIONS
// =====================================================

export type MismatchCategory = 
  | 'missing_invoice'      // Invoice in GSTR but not in books
  | 'extra_invoice'        // Invoice in books but not in GSTR
  | 'rate_difference'      // Tax rate mismatch
  | 'amount_difference'    // Invoice value mismatch
  | 'taxable_value_diff'   // Taxable value mismatch
  | 'tax_amount_diff'      // Tax amount mismatch
  | 'date_difference'      // Invoice date mismatch
  | 'gstin_mismatch'       // Supplier GSTIN discrepancy
  | 'hsn_mismatch'         // HSN code mismatch
  | 'duplicate_entry'      // Duplicate invoice
  | 'cancelled_invoice'    // Cancelled invoice in GSTR
  | 'reverse_charge_diff'  // Reverse charge mismatch
  | 'place_of_supply_diff' // Place of supply mismatch
  | 'itc_eligibility_diff' // ITC eligibility mismatch
  | 'multiple_issues';     // Multiple issues combined

export type MismatchSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export type ResolutionStatus = 'pending' | 'in_progress' | 'resolved' | 'accepted' | 'rejected';

export interface CategorizedMismatch {
  id: string;
  category: MismatchCategory;
  subcategories: MismatchCategory[];
  severity: MismatchSeverity;
  
  // Source data
  gstrEntry?: GSTR2Entry;
  purchaseInvoice?: PurchaseInvoice;
  
  // Mismatch details
  details: MismatchFieldDetail[];
  totalDifference: number;
  itcImpact: number;
  
  // Resolution
  suggestedActions: SuggestedAction[];
  resolutionStatus: ResolutionStatus;
  resolutionNotes?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  
  // Metadata
  createdAt: string;
  taxPeriod: string;
  companyId: string;
}

export interface MismatchFieldDetail {
  field: string;
  fieldLabel: string;
  gstrValue: any;
  booksValue: any;
  difference?: number;
  differencePercent?: number;
  isSignificant: boolean;
  explanation: string;
}

export interface SuggestedAction {
  action: string;
  description: string;
  priority: 'immediate' | 'soon' | 'when_possible';
  automatable: boolean;
  estimatedEffort: 'low' | 'medium' | 'high';
}

export interface MismatchSummary {
  totalMismatches: number;
  byCategory: Record<MismatchCategory, number>;
  bySeverity: Record<MismatchSeverity, number>;
  byStatus: Record<ResolutionStatus, number>;
  totalITCImpact: number;
  totalAmountDifference: number;
  criticalCount: number;
  requiresImmediateAction: number;
}

export interface MismatchCategorizationConfig {
  // Thresholds for categorization
  amountToleranceAbsolute: number;     // Default: 1 (₹1)
  amountTolerancePercent: number;      // Default: 0.01 (1%)
  taxRateTolerance: number;            // Default: 0.5 (0.5%)
  dateToleranceDays: number;           // Default: 7
  
  // Severity thresholds
  criticalAmountThreshold: number;     // Default: 50000
  highAmountThreshold: number;         // Default: 10000
  mediumAmountThreshold: number;       // Default: 1000
  
  // ITC impact thresholds
  criticalITCThreshold: number;        // Default: 10000
  highITCThreshold: number;            // Default: 5000
}

const DEFAULT_CONFIG: MismatchCategorizationConfig = {
  amountToleranceAbsolute: 1,
  amountTolerancePercent: 0.01,
  taxRateTolerance: 0.5,
  dateToleranceDays: 7,
  criticalAmountThreshold: 50000,
  highAmountThreshold: 10000,
  mediumAmountThreshold: 1000,
  criticalITCThreshold: 10000,
  highITCThreshold: 5000,
};

// =====================================================
// GST MISMATCH CATEGORIZER SERVICE
// =====================================================

export class GSTMismatchCategorizer {
  private config: MismatchCategorizationConfig;

  constructor(config: Partial<MismatchCategorizationConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Categorize all mismatches from reconciliation result
   * Requirement 23.6: Categorize mismatches (missing invoice, rate difference, amount difference)
   */
  categorizeMismatches(
    gstrEntries: GSTR2Entry[],
    purchaseInvoices: PurchaseInvoice[],
    matchedPairs: Array<{ gstr: GSTR2Entry; purchase: PurchaseInvoice }>,
    companyId: string,
    taxPeriod: string
  ): CategorizedMismatch[] {
    const categorized: CategorizedMismatch[] = [];
    const matchedGstrIds = new Set(matchedPairs.map(p => p.gstr.id));
    const matchedPurchaseIds = new Set(matchedPairs.map(p => p.purchase.id));

    // 1. Categorize missing invoices (in GSTR but not in books)
    const missingInvoices = gstrEntries.filter(g => !matchedGstrIds.has(g.id));
    for (const gstr of missingInvoices) {
      categorized.push(this.categorizeMissingInvoice(gstr, companyId, taxPeriod));
    }

    // 2. Categorize extra invoices (in books but not in GSTR)
    const extraInvoices = purchaseInvoices.filter(p => !matchedPurchaseIds.has(p.id));
    for (const purchase of extraInvoices) {
      categorized.push(this.categorizeExtraInvoice(purchase, companyId, taxPeriod));
    }

    // 3. Categorize matched pairs with differences
    for (const pair of matchedPairs) {
      const mismatch = this.categorizeMatchedPairDifferences(
        pair.gstr, 
        pair.purchase, 
        companyId, 
        taxPeriod
      );
      if (mismatch) {
        categorized.push(mismatch);
      }
    }

    // 4. Detect duplicates
    const duplicates = this.detectDuplicates(gstrEntries, purchaseInvoices);
    categorized.push(...duplicates.map(d => 
      this.categorizeDuplicate(d, companyId, taxPeriod)
    ));

    return categorized.sort((a, b) => {
      const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
      return severityOrder[a.severity] - severityOrder[b.severity];
    });
  }


  /**
   * Categorize a missing invoice (in GSTR but not in books)
   */
  private categorizeMissingInvoice(
    gstr: GSTR2Entry,
    companyId: string,
    taxPeriod: string
  ): CategorizedMismatch {
    const totalTax = gstr.items.reduce((sum, i) => 
      sum + i.igstAmount + i.cgstAmount + i.sgstAmount + i.cessAmount, 0);
    
    const itcImpact = gstr.itcAvailable ? totalTax : 0;
    const severity = this.calculateSeverity(gstr.invoiceValue, itcImpact);

    return {
      id: `missing-${gstr.id}`,
      category: 'missing_invoice',
      subcategories: [],
      severity,
      gstrEntry: gstr,
      purchaseInvoice: undefined,
      details: [
        {
          field: 'invoice',
          fieldLabel: 'Invoice',
          gstrValue: `${gstr.invoiceNumber} dated ${gstr.invoiceDate}`,
          booksValue: 'Not found',
          isSignificant: true,
          explanation: 'Invoice appears in GSTR-2A/2B but not recorded in purchase books',
        },
        {
          field: 'supplierGstin',
          fieldLabel: 'Supplier GSTIN',
          gstrValue: gstr.supplierGstin,
          booksValue: null,
          isSignificant: true,
          explanation: `Supplier: ${gstr.supplierName}`,
        },
        {
          field: 'invoiceValue',
          fieldLabel: 'Invoice Value',
          gstrValue: gstr.invoiceValue,
          booksValue: 0,
          difference: gstr.invoiceValue,
          isSignificant: true,
          explanation: `Full invoice value of ₹${gstr.invoiceValue.toLocaleString('en-IN')} not recorded`,
        },
        {
          field: 'taxAmount',
          fieldLabel: 'Tax Amount',
          gstrValue: totalTax,
          booksValue: 0,
          difference: totalTax,
          isSignificant: true,
          explanation: `ITC of ₹${totalTax.toLocaleString('en-IN')} ${gstr.itcAvailable ? 'available but unclaimed' : 'not available'}`,
        },
      ],
      totalDifference: gstr.invoiceValue,
      itcImpact,
      suggestedActions: this.getSuggestedActionsForMissingInvoice(gstr),
      resolutionStatus: 'pending',
      createdAt: new Date().toISOString(),
      taxPeriod,
      companyId,
    };
  }

  /**
   * Categorize an extra invoice (in books but not in GSTR)
   */
  private categorizeExtraInvoice(
    purchase: PurchaseInvoice,
    companyId: string,
    taxPeriod: string
  ): CategorizedMismatch {
    const totalTax = purchase.igstAmount + purchase.cgstAmount + 
                     purchase.sgstAmount + purchase.cessAmount;
    
    const severity = this.calculateSeverity(purchase.totalAmount, totalTax);

    return {
      id: `extra-${purchase.id}`,
      category: 'extra_invoice',
      subcategories: [],
      severity,
      gstrEntry: undefined,
      purchaseInvoice: purchase,
      details: [
        {
          field: 'invoice',
          fieldLabel: 'Invoice',
          gstrValue: 'Not found',
          booksValue: `${purchase.invoiceNumber} dated ${purchase.invoiceDate}`,
          isSignificant: true,
          explanation: 'Invoice recorded in books but not appearing in GSTR-2A/2B',
        },
        {
          field: 'supplierGstin',
          fieldLabel: 'Supplier GSTIN',
          gstrValue: null,
          booksValue: purchase.supplierGstin,
          isSignificant: true,
          explanation: `Supplier: ${purchase.supplierName}`,
        },
        {
          field: 'invoiceValue',
          fieldLabel: 'Invoice Value',
          gstrValue: 0,
          booksValue: purchase.totalAmount,
          difference: purchase.totalAmount,
          isSignificant: true,
          explanation: `Invoice value of ₹${purchase.totalAmount.toLocaleString('en-IN')} not in GSTR`,
        },
        {
          field: 'taxAmount',
          fieldLabel: 'Tax Amount',
          gstrValue: 0,
          booksValue: totalTax,
          difference: totalTax,
          isSignificant: true,
          explanation: `ITC of ₹${totalTax.toLocaleString('en-IN')} claimed but not available in GSTR - may be disallowed`,
        },
      ],
      totalDifference: purchase.totalAmount,
      itcImpact: -totalTax, // Negative because ITC may be disallowed
      suggestedActions: this.getSuggestedActionsForExtraInvoice(purchase),
      resolutionStatus: 'pending',
      createdAt: new Date().toISOString(),
      taxPeriod,
      companyId,
    };
  }

  /**
   * Categorize differences in matched pairs
   */
  private categorizeMatchedPairDifferences(
    gstr: GSTR2Entry,
    purchase: PurchaseInvoice,
    companyId: string,
    taxPeriod: string
  ): CategorizedMismatch | null {
    const details: MismatchFieldDetail[] = [];
    const subcategories: MismatchCategory[] = [];
    let totalDifference = 0;
    let itcImpact = 0;

    // Check amount difference
    const amountDiff = Math.abs(gstr.invoiceValue - purchase.totalAmount);
    const amountPercent = purchase.totalAmount > 0 ? 
      (amountDiff / purchase.totalAmount) * 100 : 100;
    
    if (amountDiff > this.config.amountToleranceAbsolute && 
        amountPercent > this.config.amountTolerancePercent * 100) {
      subcategories.push('amount_difference');
      totalDifference += amountDiff;
      details.push({
        field: 'invoiceValue',
        fieldLabel: 'Invoice Value',
        gstrValue: gstr.invoiceValue,
        booksValue: purchase.totalAmount,
        difference: amountDiff,
        differencePercent: amountPercent,
        isSignificant: amountDiff > this.config.mediumAmountThreshold,
        explanation: `Invoice value differs by ₹${amountDiff.toLocaleString('en-IN')} (${amountPercent.toFixed(2)}%)`,
      });
    }

    // Check taxable value difference
    const taxableDiff = Math.abs(gstr.taxableValue - purchase.taxableAmount);
    if (taxableDiff > this.config.amountToleranceAbsolute) {
      subcategories.push('taxable_value_diff');
      details.push({
        field: 'taxableValue',
        fieldLabel: 'Taxable Value',
        gstrValue: gstr.taxableValue,
        booksValue: purchase.taxableAmount,
        difference: taxableDiff,
        isSignificant: taxableDiff > this.config.mediumAmountThreshold,
        explanation: `Taxable value differs by ₹${taxableDiff.toLocaleString('en-IN')}`,
      });
    }

    // Check tax amount difference
    const gstrTax = gstr.items.reduce((sum, i) => 
      sum + i.igstAmount + i.cgstAmount + i.sgstAmount, 0);
    const booksTax = purchase.igstAmount + purchase.cgstAmount + purchase.sgstAmount;
    const taxDiff = Math.abs(gstrTax - booksTax);
    
    if (taxDiff > this.config.amountToleranceAbsolute) {
      subcategories.push('tax_amount_diff');
      itcImpact = gstrTax - booksTax;
      details.push({
        field: 'taxAmount',
        fieldLabel: 'Tax Amount',
        gstrValue: gstrTax,
        booksValue: booksTax,
        difference: taxDiff,
        isSignificant: taxDiff > 100,
        explanation: `Tax amount differs by ₹${taxDiff.toLocaleString('en-IN')}. ${
          itcImpact > 0 ? 'Additional ITC available' : 'Excess ITC claimed'
        }`,
      });
    }

    // Check tax rate difference
    const rateDiff = this.checkTaxRateDifference(gstr, purchase);
    if (rateDiff) {
      subcategories.push('rate_difference');
      details.push(rateDiff);
    }

    // Check date difference
    const gstrDate = new Date(gstr.invoiceDate);
    const booksDate = new Date(purchase.invoiceDate);
    const dateDiffDays = Math.abs(gstrDate.getTime() - booksDate.getTime()) / (1000 * 60 * 60 * 24);
    
    if (dateDiffDays > this.config.dateToleranceDays) {
      subcategories.push('date_difference');
      details.push({
        field: 'invoiceDate',
        fieldLabel: 'Invoice Date',
        gstrValue: gstr.invoiceDate,
        booksValue: purchase.invoiceDate,
        difference: dateDiffDays,
        isSignificant: dateDiffDays > 30,
        explanation: `Invoice date differs by ${Math.round(dateDiffDays)} days`,
      });
    }

    // Check HSN mismatch
    const hsnMismatch = this.checkHSNMismatch(gstr, purchase);
    if (hsnMismatch) {
      subcategories.push('hsn_mismatch');
      details.push(hsnMismatch);
    }

    // Check reverse charge mismatch
    if (gstr.reverseCharge !== (purchase.status === 'reverse_charge')) {
      subcategories.push('reverse_charge_diff');
      details.push({
        field: 'reverseCharge',
        fieldLabel: 'Reverse Charge',
        gstrValue: gstr.reverseCharge ? 'Yes' : 'No',
        booksValue: purchase.status === 'reverse_charge' ? 'Yes' : 'No',
        isSignificant: true,
        explanation: 'Reverse charge applicability differs',
      });
    }

    // If no significant differences, return null
    if (details.length === 0) {
      return null;
    }

    // Determine primary category
    const primaryCategory = subcategories.length === 1 ? 
      subcategories[0] : 'multiple_issues';

    const severity = this.calculateSeverity(totalDifference, Math.abs(itcImpact));

    return {
      id: `diff-${gstr.id}-${purchase.id}`,
      category: primaryCategory,
      subcategories,
      severity,
      gstrEntry: gstr,
      purchaseInvoice: purchase,
      details,
      totalDifference,
      itcImpact,
      suggestedActions: this.getSuggestedActionsForDifferences(subcategories, details),
      resolutionStatus: 'pending',
      createdAt: new Date().toISOString(),
      taxPeriod,
      companyId,
    };
  }


  /**
   * Check for tax rate differences
   */
  private checkTaxRateDifference(
    gstr: GSTR2Entry,
    purchase: PurchaseInvoice
  ): MismatchFieldDetail | null {
    // Get weighted average tax rate from GSTR
    const gstrTotalTaxable = gstr.items.reduce((sum, i) => sum + i.taxableValue, 0);
    const gstrWeightedRate = gstrTotalTaxable > 0 ?
      gstr.items.reduce((sum, i) => sum + (i.taxRate * i.taxableValue), 0) / gstrTotalTaxable : 0;

    // Get weighted average tax rate from books
    const booksTotalTaxable = purchase.items.reduce((sum, i) => sum + i.taxableValue, 0);
    const booksWeightedRate = booksTotalTaxable > 0 ?
      purchase.items.reduce((sum, i) => sum + (i.taxRate * i.taxableValue), 0) / booksTotalTaxable : 0;

    const rateDiff = Math.abs(gstrWeightedRate - booksWeightedRate);

    if (rateDiff > this.config.taxRateTolerance) {
      return {
        field: 'taxRate',
        fieldLabel: 'Tax Rate',
        gstrValue: `${gstrWeightedRate.toFixed(2)}%`,
        booksValue: `${booksWeightedRate.toFixed(2)}%`,
        difference: rateDiff,
        isSignificant: rateDiff > 5,
        explanation: `Tax rate differs by ${rateDiff.toFixed(2)}%. This may indicate incorrect HSN classification or rate application.`,
      };
    }

    return null;
  }

  /**
   * Check for HSN code mismatches
   */
  private checkHSNMismatch(
    gstr: GSTR2Entry,
    purchase: PurchaseInvoice
  ): MismatchFieldDetail | null {
    const gstrHSNCodes = new Set(gstr.items.map(i => i.hsnCode).filter(Boolean));
    const booksHSNCodes = new Set(purchase.items.map(i => i.hsnCode).filter(Boolean));

    const missingInGSTR = [...booksHSNCodes].filter(h => !gstrHSNCodes.has(h));
    const missingInBooks = [...gstrHSNCodes].filter(h => !booksHSNCodes.has(h));

    if (missingInGSTR.length > 0 || missingInBooks.length > 0) {
      return {
        field: 'hsnCodes',
        fieldLabel: 'HSN Codes',
        gstrValue: [...gstrHSNCodes].join(', ') || 'None',
        booksValue: [...booksHSNCodes].join(', ') || 'None',
        isSignificant: true,
        explanation: `HSN codes don't match. ${
          missingInBooks.length > 0 ? `Missing in books: ${missingInBooks.join(', ')}. ` : ''
        }${
          missingInGSTR.length > 0 ? `Missing in GSTR: ${missingInGSTR.join(', ')}` : ''
        }`,
      };
    }

    return null;
  }

  /**
   * Detect duplicate entries
   */
  private detectDuplicates(
    gstrEntries: GSTR2Entry[],
    purchaseInvoices: PurchaseInvoice[]
  ): Array<{ type: 'gstr' | 'books'; entries: (GSTR2Entry | PurchaseInvoice)[] }> {
    const duplicates: Array<{ type: 'gstr' | 'books'; entries: (GSTR2Entry | PurchaseInvoice)[] }> = [];

    // Check GSTR duplicates
    const gstrByKey = new Map<string, GSTR2Entry[]>();
    for (const entry of gstrEntries) {
      const key = `${entry.supplierGstin}-${entry.invoiceNumber}`.toLowerCase();
      if (!gstrByKey.has(key)) {
        gstrByKey.set(key, []);
      }
      gstrByKey.get(key)!.push(entry);
    }
    
    for (const [, entries] of gstrByKey) {
      if (entries.length > 1) {
        duplicates.push({ type: 'gstr', entries });
      }
    }

    // Check books duplicates
    const booksByKey = new Map<string, PurchaseInvoice[]>();
    for (const invoice of purchaseInvoices) {
      const key = `${invoice.supplierGstin}-${invoice.invoiceNumber}`.toLowerCase();
      if (!booksByKey.has(key)) {
        booksByKey.set(key, []);
      }
      booksByKey.get(key)!.push(invoice);
    }
    
    for (const [, invoices] of booksByKey) {
      if (invoices.length > 1) {
        duplicates.push({ type: 'books', entries: invoices });
      }
    }

    return duplicates;
  }

  /**
   * Categorize a duplicate entry
   */
  private categorizeDuplicate(
    duplicate: { type: 'gstr' | 'books'; entries: (GSTR2Entry | PurchaseInvoice)[] },
    companyId: string,
    taxPeriod: string
  ): CategorizedMismatch {
    const firstEntry = duplicate.entries[0];
    const isGSTR = duplicate.type === 'gstr';
    const totalValue = duplicate.entries.reduce((sum, e) => {
      return sum + (isGSTR ? (e as GSTR2Entry).invoiceValue : (e as PurchaseInvoice).totalAmount);
    }, 0);

    return {
      id: `dup-${duplicate.type}-${isGSTR ? (firstEntry as GSTR2Entry).id : (firstEntry as PurchaseInvoice).id}`,
      category: 'duplicate_entry',
      subcategories: [],
      severity: 'high',
      gstrEntry: isGSTR ? firstEntry as GSTR2Entry : undefined,
      purchaseInvoice: !isGSTR ? firstEntry as PurchaseInvoice : undefined,
      details: [
        {
          field: 'duplicateCount',
          fieldLabel: 'Duplicate Count',
          gstrValue: isGSTR ? duplicate.entries.length : null,
          booksValue: !isGSTR ? duplicate.entries.length : null,
          isSignificant: true,
          explanation: `${duplicate.entries.length} duplicate entries found in ${isGSTR ? 'GSTR-2A/2B' : 'purchase books'}`,
        },
        {
          field: 'totalValue',
          fieldLabel: 'Total Duplicate Value',
          gstrValue: isGSTR ? totalValue : null,
          booksValue: !isGSTR ? totalValue : null,
          difference: totalValue,
          isSignificant: true,
          explanation: `Total value of duplicates: ₹${totalValue.toLocaleString('en-IN')}`,
        },
      ],
      totalDifference: totalValue,
      itcImpact: 0,
      suggestedActions: [
        {
          action: 'review_duplicates',
          description: `Review and remove duplicate entries in ${isGSTR ? 'GSTR data' : 'purchase books'}`,
          priority: 'immediate',
          automatable: false,
          estimatedEffort: 'low',
        },
        {
          action: 'verify_with_supplier',
          description: 'Verify with supplier if multiple invoices were actually issued',
          priority: 'soon',
          automatable: false,
          estimatedEffort: 'medium',
        },
      ],
      resolutionStatus: 'pending',
      createdAt: new Date().toISOString(),
      taxPeriod,
      companyId,
    };
  }

  /**
   * Calculate severity based on amount and ITC impact
   */
  private calculateSeverity(amount: number, itcImpact: number): MismatchSeverity {
    const maxImpact = Math.max(amount, Math.abs(itcImpact));
    
    if (maxImpact >= this.config.criticalAmountThreshold || 
        Math.abs(itcImpact) >= this.config.criticalITCThreshold) {
      return 'critical';
    }
    if (maxImpact >= this.config.highAmountThreshold || 
        Math.abs(itcImpact) >= this.config.highITCThreshold) {
      return 'high';
    }
    if (maxImpact >= this.config.mediumAmountThreshold) {
      return 'medium';
    }
    if (maxImpact > 0) {
      return 'low';
    }
    return 'info';
  }

  /**
   * Get suggested actions for missing invoice
   */
  private getSuggestedActionsForMissingInvoice(gstr: GSTR2Entry): SuggestedAction[] {
    const actions: SuggestedAction[] = [
      {
        action: 'create_purchase_entry',
        description: `Create purchase entry for invoice ${gstr.invoiceNumber} from ${gstr.supplierName}`,
        priority: gstr.itcAvailable ? 'immediate' : 'soon',
        automatable: true,
        estimatedEffort: 'low',
      },
      {
        action: 'verify_invoice_receipt',
        description: 'Verify if invoice was actually received from supplier',
        priority: 'soon',
        automatable: false,
        estimatedEffort: 'medium',
      },
    ];

    if (gstr.itcAvailable) {
      actions.push({
        action: 'claim_itc',
        description: `Claim ITC of ₹${gstr.items.reduce((sum, i) => 
          sum + i.igstAmount + i.cgstAmount + i.sgstAmount, 0).toLocaleString('en-IN')}`,
        priority: 'immediate',
        automatable: false,
        estimatedEffort: 'low',
      });
    }

    return actions;
  }

  /**
   * Get suggested actions for extra invoice
   */
  private getSuggestedActionsForExtraInvoice(purchase: PurchaseInvoice): SuggestedAction[] {
    return [
      {
        action: 'contact_supplier',
        description: `Contact ${purchase.supplierName} to verify invoice ${purchase.invoiceNumber} was filed in their GSTR-1`,
        priority: 'immediate',
        automatable: false,
        estimatedEffort: 'medium',
      },
      {
        action: 'verify_gstin',
        description: `Verify supplier GSTIN ${purchase.supplierGstin} is correct and active`,
        priority: 'immediate',
        automatable: true,
        estimatedEffort: 'low',
      },
      {
        action: 'check_filing_period',
        description: 'Check if invoice falls in a different tax period',
        priority: 'soon',
        automatable: true,
        estimatedEffort: 'low',
      },
      {
        action: 'reverse_itc',
        description: 'Consider reversing ITC if supplier doesn\'t file within due date',
        priority: 'when_possible',
        automatable: false,
        estimatedEffort: 'medium',
      },
    ];
  }

  /**
   * Get suggested actions for differences
   */
  private getSuggestedActionsForDifferences(
    subcategories: MismatchCategory[],
    details: MismatchFieldDetail[]
  ): SuggestedAction[] {
    const actions: SuggestedAction[] = [];

    if (subcategories.includes('amount_difference')) {
      actions.push({
        action: 'verify_invoice_amount',
        description: 'Verify invoice amount with original document',
        priority: 'immediate',
        automatable: false,
        estimatedEffort: 'low',
      });
    }

    if (subcategories.includes('rate_difference')) {
      actions.push({
        action: 'verify_hsn_classification',
        description: 'Verify HSN code classification and applicable tax rate',
        priority: 'immediate',
        automatable: false,
        estimatedEffort: 'medium',
      });
    }

    if (subcategories.includes('date_difference')) {
      actions.push({
        action: 'verify_invoice_date',
        description: 'Verify correct invoice date from original document',
        priority: 'soon',
        automatable: false,
        estimatedEffort: 'low',
      });
    }

    if (subcategories.includes('hsn_mismatch')) {
      actions.push({
        action: 'update_hsn_codes',
        description: 'Update HSN codes to match GSTR data or request correction from supplier',
        priority: 'soon',
        automatable: false,
        estimatedEffort: 'medium',
      });
    }

    // Always add a general review action
    actions.push({
      action: 'manual_review',
      description: 'Review all differences and update records accordingly',
      priority: 'soon',
      automatable: false,
      estimatedEffort: 'medium',
    });

    return actions;
  }


  /**
   * Generate mismatch summary
   */
  generateSummary(mismatches: CategorizedMismatch[]): MismatchSummary {
    const byCategory: Record<MismatchCategory, number> = {
      missing_invoice: 0,
      extra_invoice: 0,
      rate_difference: 0,
      amount_difference: 0,
      taxable_value_diff: 0,
      tax_amount_diff: 0,
      date_difference: 0,
      gstin_mismatch: 0,
      hsn_mismatch: 0,
      duplicate_entry: 0,
      cancelled_invoice: 0,
      reverse_charge_diff: 0,
      place_of_supply_diff: 0,
      itc_eligibility_diff: 0,
      multiple_issues: 0,
    };

    const bySeverity: Record<MismatchSeverity, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      info: 0,
    };

    const byStatus: Record<ResolutionStatus, number> = {
      pending: 0,
      in_progress: 0,
      resolved: 0,
      accepted: 0,
      rejected: 0,
    };

    let totalITCImpact = 0;
    let totalAmountDifference = 0;
    let requiresImmediateAction = 0;

    for (const mismatch of mismatches) {
      byCategory[mismatch.category]++;
      bySeverity[mismatch.severity]++;
      byStatus[mismatch.resolutionStatus]++;
      totalITCImpact += mismatch.itcImpact;
      totalAmountDifference += mismatch.totalDifference;

      if (mismatch.suggestedActions.some(a => a.priority === 'immediate')) {
        requiresImmediateAction++;
      }
    }

    return {
      totalMismatches: mismatches.length,
      byCategory,
      bySeverity,
      byStatus,
      totalITCImpact,
      totalAmountDifference,
      criticalCount: bySeverity.critical,
      requiresImmediateAction,
    };
  }

  /**
   * Filter mismatches by criteria
   */
  filterMismatches(
    mismatches: CategorizedMismatch[],
    filters: {
      categories?: MismatchCategory[];
      severities?: MismatchSeverity[];
      statuses?: ResolutionStatus[];
      minAmount?: number;
      maxAmount?: number;
      supplierGstin?: string;
    }
  ): CategorizedMismatch[] {
    return mismatches.filter(m => {
      if (filters.categories && !filters.categories.includes(m.category)) {
        return false;
      }
      if (filters.severities && !filters.severities.includes(m.severity)) {
        return false;
      }
      if (filters.statuses && !filters.statuses.includes(m.resolutionStatus)) {
        return false;
      }
      if (filters.minAmount !== undefined && m.totalDifference < filters.minAmount) {
        return false;
      }
      if (filters.maxAmount !== undefined && m.totalDifference > filters.maxAmount) {
        return false;
      }
      if (filters.supplierGstin) {
        const gstin = m.gstrEntry?.supplierGstin || m.purchaseInvoice?.supplierGstin;
        if (!gstin?.includes(filters.supplierGstin)) {
          return false;
        }
      }
      return true;
    });
  }

  /**
   * Update mismatch resolution status
   */
  async updateResolutionStatus(
    mismatchId: string,
    status: ResolutionStatus,
    notes?: string,
    userId?: string
  ): Promise<void> {
    const { error } = await supabase
      .from('gst_mismatch_resolutions')
      .upsert({
        mismatch_id: mismatchId,
        status,
        notes,
        resolved_by: userId,
        resolved_at: status === 'resolved' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      });

    if (error) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to update resolution status', { error });
    }
  }

  /**
   * Save categorized mismatches to database
   */
  async saveMismatches(
    mismatches: CategorizedMismatch[],
    reconciliationId: string
  ): Promise<void> {
    const records = mismatches.map(m => ({
      id: m.id,
      reconciliation_id: reconciliationId,
      category: m.category,
      subcategories: m.subcategories,
      severity: m.severity,
      gstr_entry_id: m.gstrEntry?.id,
      purchase_invoice_id: m.purchaseInvoice?.id,
      details: m.details,
      total_difference: m.totalDifference,
      itc_impact: m.itcImpact,
      suggested_actions: m.suggestedActions,
      resolution_status: m.resolutionStatus,
      tax_period: m.taxPeriod,
      company_id: m.companyId,
      created_at: m.createdAt,
    }));

    const { error } = await supabase
      .from('gst_categorized_mismatches')
      .upsert(records);

    if (error) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to save categorized mismatches', { error });
    }
  }

  /**
   * Get category display name
   */
  getCategoryDisplayName(category: MismatchCategory): string {
    const names: Record<MismatchCategory, string> = {
      missing_invoice: 'Missing Invoice',
      extra_invoice: 'Extra Invoice (Not in GSTR)',
      rate_difference: 'Tax Rate Difference',
      amount_difference: 'Invoice Amount Difference',
      taxable_value_diff: 'Taxable Value Difference',
      tax_amount_diff: 'Tax Amount Difference',
      date_difference: 'Invoice Date Difference',
      gstin_mismatch: 'GSTIN Mismatch',
      hsn_mismatch: 'HSN Code Mismatch',
      duplicate_entry: 'Duplicate Entry',
      cancelled_invoice: 'Cancelled Invoice',
      reverse_charge_diff: 'Reverse Charge Mismatch',
      place_of_supply_diff: 'Place of Supply Mismatch',
      itc_eligibility_diff: 'ITC Eligibility Mismatch',
      multiple_issues: 'Multiple Issues',
    };
    return names[category] || category;
  }

  /**
   * Get severity display info
   */
  getSeverityInfo(severity: MismatchSeverity): { label: string; color: string; icon: string } {
    const info: Record<MismatchSeverity, { label: string; color: string; icon: string }> = {
      critical: { label: 'Critical', color: '#dc2626', icon: '🔴' },
      high: { label: 'High', color: '#ea580c', icon: '🟠' },
      medium: { label: 'Medium', color: '#ca8a04', icon: '🟡' },
      low: { label: 'Low', color: '#16a34a', icon: '🟢' },
      info: { label: 'Info', color: '#2563eb', icon: '🔵' },
    };
    return info[severity];
  }

  /**
   * Export mismatches to CSV format
   */
  exportToCSV(mismatches: CategorizedMismatch[]): string {
    const headers = [
      'Category',
      'Severity',
      'Supplier GSTIN',
      'Supplier Name',
      'Invoice Number',
      'Invoice Date',
      'GSTR Value',
      'Books Value',
      'Difference',
      'ITC Impact',
      'Status',
      'Suggested Action',
    ];

    const rows = mismatches.map(m => {
      const gstr = m.gstrEntry;
      const purchase = m.purchaseInvoice;
      return [
        this.getCategoryDisplayName(m.category),
        m.severity,
        gstr?.supplierGstin || purchase?.supplierGstin || '',
        gstr?.supplierName || purchase?.supplierName || '',
        gstr?.invoiceNumber || purchase?.invoiceNumber || '',
        gstr?.invoiceDate || purchase?.invoiceDate || '',
        gstr?.invoiceValue?.toString() || '',
        purchase?.totalAmount?.toString() || '',
        m.totalDifference.toString(),
        m.itcImpact.toString(),
        m.resolutionStatus,
        m.suggestedActions[0]?.description || '',
      ];
    });

    // Supplier names and suggested actions are free text, so cells must be
    // neutralized against spreadsheet formula injection, not merely quoted.
    return buildCsv([headers, ...rows]);
  }
}

// =====================================================
// SINGLETON INSTANCE & HELPER FUNCTIONS
// =====================================================

export const gstMismatchCategorizer = new GSTMismatchCategorizer();

/**
 * Helper function to categorize mismatches
 */
export function categorizeMismatches(
  gstrEntries: GSTR2Entry[],
  purchaseInvoices: PurchaseInvoice[],
  matchedPairs: Array<{ gstr: GSTR2Entry; purchase: PurchaseInvoice }>,
  companyId: string,
  taxPeriod: string,
  config?: Partial<MismatchCategorizationConfig>
): CategorizedMismatch[] {
  const categorizer = config 
    ? new GSTMismatchCategorizer(config) 
    : gstMismatchCategorizer;
  return categorizer.categorizeMismatches(
    gstrEntries, 
    purchaseInvoices, 
    matchedPairs, 
    companyId, 
    taxPeriod
  );
}

/**
 * Helper function to generate mismatch summary
 */
export function generateMismatchSummary(mismatches: CategorizedMismatch[]): MismatchSummary {
  return gstMismatchCategorizer.generateSummary(mismatches);
}
