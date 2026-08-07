// @ts-nocheck
/**
 * Validation Engine Service
 * 
 * Provides automated validation for migration data including:
 * - Trial balance validation (debits = credits)
 * - Stock valuation validation (opening + purchases - sales = closing)
 * - Transaction count validation (source vs imported)
 * - GST validation (GSTIN format, tax calculations)
 * 
 * Requirements: 13.2, 13.5, 13.10
 */

import { createClient } from '@/lib/supabase';

export interface ValidationConfig {
  projectId: string;
  companyId: string;
  userId: string;
  validationTypes?: ValidationType[];
  tolerance?: number; // Tolerance for amount comparisons (default: 0.01)
}

export type ValidationType = 
  | 'trial_balance'
  | 'stock_valuation'
  | 'transaction_count'
  | 'gst_validation'
  | 'data_integrity'
  | 'all';

export interface ValidationResult {
  success: boolean;
  validationType: ValidationType;
  totalChecks: number;
  passedChecks: number;
  failedChecks: number;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  summary: ValidationSummary;
  timestamp: string;
}

export interface ValidationError {
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  category: string;
  message: string;
  details: any;
  affectedRecords?: string[];
  suggestedFix?: string;
}

export interface ValidationWarning {
  category: string;
  message: string;
  details: any;
  affectedRecords?: string[];
}

export interface ValidationSummary {
  trialBalance?: {
    totalDebits: number;
    totalCredits: number;
    difference: number;
    isBalanced: boolean;
  };
  stockValuation?: {
    openingStock: number;
    purchases: number;
    sales: number;
    closingStock: number;
    calculatedClosing: number;
    difference: number;
    isValid: boolean;
  };
  transactionCount?: {
    sourceCount: number;
    importedCount: number;
    difference: number;
    matchPercentage: number;
  };
  gstValidation?: {
    totalInvoices: number;
    validGSTINs: number;
    invalidGSTINs: number;
    taxCalculationErrors: number;
  };
}

export class ValidationEngine {
  private supabase = createClient();
  private tolerance: number;

  constructor(tolerance: number = 0.01) {
    this.tolerance = tolerance;
  }

  /**
   * Run all validations for a migration project
   */
  async validateMigrationProject(config: ValidationConfig): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];
    const validationTypes = config.validationTypes || ['all'];

    try {
      // Update project status
      await this.updateProjectStatus(config.projectId, 'validating');

      if (validationTypes.includes('all') || validationTypes.includes('trial_balance')) {
        const result = await this.validateTrialBalance(config);
        results.push(result);
      }

      if (validationTypes.includes('all') || validationTypes.includes('stock_valuation')) {
        const result = await this.validateStockValuation(config);
        results.push(result);
      }

      if (validationTypes.includes('all') || validationTypes.includes('transaction_count')) {
        const result = await this.validateTransactionCount(config);
        results.push(result);
      }

      if (validationTypes.includes('all') || validationTypes.includes('gst_validation')) {
        const result = await this.validateGST(config);
        results.push(result);
      }

      if (validationTypes.includes('all') || validationTypes.includes('data_integrity')) {
        const result = await this.validateDataIntegrity(config);
        results.push(result);
      }

      // Determine overall status
      const hasErrors = results.some(r => !r.success);
      const finalStatus = hasErrors ? 'validation_failed' : 'validation_passed';
      await this.updateProjectStatus(config.projectId, finalStatus);

      // Log validation results
      await this.logValidationResults(config.projectId, results);

      return results;
    } catch (error: any) {
      await this.updateProjectStatus(config.projectId, 'validation_error');
      throw new Error(`Validation failed: ${error.message}`);
    }
  }

  /**
   * Validate trial balance: debits = credits
   */
  async validateTrialBalance(config: ValidationConfig): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    let totalChecks = 0;
    let passedChecks = 0;

    try {
      // Get all accounts with opening balances
      const { data: accounts, error: accountsError } = await this.supabase
        .from('accounts')
        .select('id, account_code, account_name, opening_balance, opening_balance_type')
        .eq('company_id', config.companyId);

      if (accountsError) throw accountsError;

      // Calculate total debits and credits
      let totalDebits = 0;
      let totalCredits = 0;

      accounts?.forEach(account => {
        if (account.opening_balance_type === 'DEBIT') {
          totalDebits += account.opening_balance || 0;
        } else {
          totalCredits += account.opening_balance || 0;
        }
      });

      totalChecks++;

      // Check if balanced within tolerance
      const difference = Math.abs(totalDebits - totalCredits);
      const isBalanced = difference <= this.tolerance;

      if (!isBalanced) {
        errors.push({
          severity: 'CRITICAL',
          category: 'TRIAL_BALANCE',
          message: `Trial balance is not balanced. Difference: ₹${difference.toFixed(2)}`,
          details: {
            totalDebits,
            totalCredits,
            difference
          },
          suggestedFix: 'Review opening balances for all accounts and ensure debits equal credits'
        });
      } else {
        passedChecks++;
      }

      // Check for accounts with zero balance
      const zeroBalanceAccounts = accounts?.filter(a => 
        !a.opening_balance || a.opening_balance === 0
      );

      if (zeroBalanceAccounts && zeroBalanceAccounts.length > 0) {
        warnings.push({
          category: 'TRIAL_BALANCE',
          message: `${zeroBalanceAccounts.length} accounts have zero opening balance`,
          details: {
            accounts: zeroBalanceAccounts.map(a => ({
              code: a.account_code,
              name: a.account_name
            }))
          }
        });
      }

      return {
        success: isBalanced,
        validationType: 'trial_balance',
        totalChecks,
        passedChecks,
        failedChecks: totalChecks - passedChecks,
        errors,
        warnings,
        summary: {
          trialBalance: {
            totalDebits,
            totalCredits,
            difference,
            isBalanced
          }
        },
        timestamp: new Date().toISOString()
      };
    } catch (error: any) {
      throw new Error(`Trial balance validation failed: ${error.message}`);
    }
  }

  /**
   * Validate stock valuation: opening + purchases - sales = closing
   */
  async validateStockValuation(config: ValidationConfig): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    let totalChecks = 0;
    let passedChecks = 0;

    try {
      // Get opening stock value
      const { data: openingStock } = await this.supabase
        .from('stock_transactions')
        .select('quantity, rate')
        .eq('company_id', config.companyId)
        .eq('transaction_type', 'OPENING_STOCK');

      const openingStockValue = openingStock?.reduce((sum, item) => 
        sum + (item.quantity * item.rate), 0
      ) || 0;

      // Get purchases value
      const { data: purchases } = await this.supabase
        .from('purchase_invoices')
        .select('total_amount')
        .eq('company_id', config.companyId);

      const purchasesValue = purchases?.reduce((sum, inv) => 
        sum + inv.total_amount, 0
      ) || 0;

      // Get sales value (at cost)
      const { data: sales } = await this.supabase
        .from('sales_invoices')
        .select('line_items')
        .eq('company_id', config.companyId);

      let salesValue = 0;
      sales?.forEach(invoice => {
        const lineItems = invoice.line_items as any[];
        lineItems?.forEach(item => {
          // Use purchase price for cost calculation
          salesValue += (item.quantity * (item.purchase_price || item.rate));
        });
      });

      // Get closing stock value
      const { data: closingStock } = await this.supabase
        .from('stock_transactions')
        .select('quantity, rate')
        .eq('company_id', config.companyId)
        .eq('transaction_type', 'CLOSING_STOCK');

      const closingStockValue = closingStock?.reduce((sum, item) => 
        sum + (item.quantity * item.rate), 0
      ) || 0;

      // Calculate expected closing stock
      const calculatedClosing = openingStockValue + purchasesValue - salesValue;
      const difference = Math.abs(closingStockValue - calculatedClosing);
      const isValid = difference <= this.tolerance;

      totalChecks++;

      if (!isValid) {
        errors.push({
          severity: 'HIGH',
          category: 'STOCK_VALUATION',
          message: `Stock valuation mismatch. Difference: ₹${difference.toFixed(2)}`,
          details: {
            openingStock: openingStockValue,
            purchases: purchasesValue,
            sales: salesValue,
            closingStock: closingStockValue,
            calculatedClosing,
            difference
          },
          suggestedFix: 'Review stock transactions, purchase invoices, and sales invoices for accuracy'
        });
      } else {
        passedChecks++;
      }

      // Check for negative stock
      const { data: negativeStock } = await this.supabase
        .from('stock_balances')
        .select('product_id, warehouse_id, quantity')
        .eq('company_id', config.companyId)
        .lt('quantity', 0);

      if (negativeStock && negativeStock.length > 0) {
        warnings.push({
          category: 'STOCK_VALUATION',
          message: `${negativeStock.length} products have negative stock`,
          details: {
            products: negativeStock
          },
          affectedRecords: negativeStock.map(s => s.product_id)
        });
      }

      return {
        success: isValid,
        validationType: 'stock_valuation',
        totalChecks,
        passedChecks,
        failedChecks: totalChecks - passedChecks,
        errors,
        warnings,
        summary: {
          stockValuation: {
            openingStock: openingStockValue,
            purchases: purchasesValue,
            sales: salesValue,
            closingStock: closingStockValue,
            calculatedClosing,
            difference,
            isValid
          }
        },
        timestamp: new Date().toISOString()
      };
    } catch (error: any) {
      throw new Error(`Stock valuation validation failed: ${error.message}`);
    }
  }

  /**
   * Validate transaction count: source vs imported
   */
  async validateTransactionCount(config: ValidationConfig): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    let totalChecks = 0;
    let passedChecks = 0;

    try {
      // Get source transaction count from staging
      const { data: stagingData } = await this.supabase
        .from('migration_staging_data')
        .select('entity_type, source_data')
        .eq('project_id', config.projectId);

      const sourceCount: Record<string, number> = {};
      stagingData?.forEach(record => {
        sourceCount[record.entity_type] = (sourceCount[record.entity_type] || 0) + 1;
      });

      // Get imported transaction count
      const entityTypes = [
        { type: 'product', table: 'products' },
        { type: 'customer', table: 'customers' },
        { type: 'supplier', table: 'suppliers' },
        { type: 'invoice', table: 'sales_invoices' },
        { type: 'purchase', table: 'purchase_invoices' }
      ];

      for (const entity of entityTypes) {
        const { count: importedCount } = await this.supabase
          .from(entity.table)
          .select('*', { count: 'exact', head: true })
          .eq('company_id', config.companyId);

        const source = sourceCount[entity.type] || 0;
        const imported = importedCount || 0;
        const difference = Math.abs(source - imported);
        const matchPercentage = source > 0 ? (imported / source) * 100 : 100;

        totalChecks++;

        if (matchPercentage < 95) {
          errors.push({
            severity: 'HIGH',
            category: 'TRANSACTION_COUNT',
            message: `${entity.type} count mismatch: ${matchPercentage.toFixed(1)}% imported`,
            details: {
              entityType: entity.type,
              sourceCount: source,
              importedCount: imported,
              difference,
              matchPercentage
            },
            suggestedFix: `Review ${entity.type} import logs for errors`
          });
        } else if (matchPercentage < 100) {
          warnings.push({
            category: 'TRANSACTION_COUNT',
            message: `${entity.type}: ${difference} records not imported`,
            details: {
              entityType: entity.type,
              sourceCount: source,
              importedCount: imported,
              difference
            }
          });
          passedChecks++;
        } else {
          passedChecks++;
        }
      }

      const overallMatchPercentage = totalChecks > 0 
        ? (passedChecks / totalChecks) * 100 
        : 100;

      return {
        success: overallMatchPercentage >= 95,
        validationType: 'transaction_count',
        totalChecks,
        passedChecks,
        failedChecks: totalChecks - passedChecks,
        errors,
        warnings,
        summary: {
          transactionCount: {
            sourceCount: Object.values(sourceCount).reduce((a, b) => a + b, 0),
            importedCount: passedChecks,
            difference: totalChecks - passedChecks,
            matchPercentage: overallMatchPercentage
          }
        },
        timestamp: new Date().toISOString()
      };
    } catch (error: any) {
      throw new Error(`Transaction count validation failed: ${error.message}`);
    }
  }

  /**
   * Validate GST: GSTIN format and tax calculations
   */
  async validateGST(config: ValidationConfig): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    let totalChecks = 0;
    let passedChecks = 0;

    try {
      // Validate customer GSTINs
      const { data: customers } = await this.supabase
        .from('customers')
        .select('id, name, gstin, customer_type')
        .eq('company_id', config.companyId)
        .not('gstin', 'is', null);

      const gstinRegex = /^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}$/;
      let validGSTINs = 0;
      let invalidGSTINs = 0;

      customers?.forEach(customer => {
        totalChecks++;
        if (gstinRegex.test(customer.gstin)) {
          validGSTINs++;
          passedChecks++;
        } else {
          invalidGSTINs++;
          errors.push({
            severity: 'MEDIUM',
            category: 'GST_VALIDATION',
            message: `Invalid GSTIN format for customer: ${customer.name}`,
            details: {
              customerId: customer.id,
              customerName: customer.name,
              gstin: customer.gstin
            },
            affectedRecords: [customer.id],
            suggestedFix: 'Correct the GSTIN format or remove invalid GSTIN'
          });
        }

        // Check if B2B customer has GSTIN
        if (customer.customer_type === 'B2B' && !customer.gstin) {
          warnings.push({
            category: 'GST_VALIDATION',
            message: `B2B customer without GSTIN: ${customer.name}`,
            details: {
              customerId: customer.id,
              customerName: customer.name
            }
          });
        }
      });

      // Validate tax calculations in invoices
      const { data: invoices } = await this.supabase
        .from('sales_invoices')
        .select('id, invoice_number, line_items, tax_breakup, total_amount')
        .eq('company_id', config.companyId);

      let taxCalculationErrors = 0;

      invoices?.forEach(invoice => {
        totalChecks++;
        
        const lineItems = invoice.line_items as any[];
        const taxBreakup = invoice.tax_breakup as any;

        // Calculate expected tax
        let expectedCGST = 0;
        let expectedSGST = 0;
        let expectedIGST = 0;

        lineItems?.forEach(item => {
          const taxableAmount = item.quantity * item.rate;
          if (item.tax_type === 'INTRASTATE') {
            expectedCGST += taxableAmount * (item.cgst_rate / 100);
            expectedSGST += taxableAmount * (item.sgst_rate / 100);
          } else {
            expectedIGST += taxableAmount * (item.igst_rate / 100);
          }
        });

        // Compare with actual tax
        const cgstDiff = Math.abs((taxBreakup?.cgst || 0) - expectedCGST);
        const sgstDiff = Math.abs((taxBreakup?.sgst || 0) - expectedSGST);
        const igstDiff = Math.abs((taxBreakup?.igst || 0) - expectedIGST);

        if (cgstDiff > this.tolerance || sgstDiff > this.tolerance || igstDiff > this.tolerance) {
          taxCalculationErrors++;
          errors.push({
            severity: 'HIGH',
            category: 'GST_VALIDATION',
            message: `Tax calculation mismatch in invoice: ${invoice.invoice_number}`,
            details: {
              invoiceId: invoice.id,
              invoiceNumber: invoice.invoice_number,
              expected: { cgst: expectedCGST, sgst: expectedSGST, igst: expectedIGST },
              actual: taxBreakup,
              difference: { cgst: cgstDiff, sgst: sgstDiff, igst: igstDiff }
            },
            affectedRecords: [invoice.id],
            suggestedFix: 'Recalculate tax amounts based on line items'
          });
        } else {
          passedChecks++;
        }
      });

      return {
        success: invalidGSTINs === 0 && taxCalculationErrors === 0,
        validationType: 'gst_validation',
        totalChecks,
        passedChecks,
        failedChecks: totalChecks - passedChecks,
        errors,
        warnings,
        summary: {
          gstValidation: {
            totalInvoices: invoices?.length || 0,
            validGSTINs,
            invalidGSTINs,
            taxCalculationErrors
          }
        },
        timestamp: new Date().toISOString()
      };
    } catch (error: any) {
      throw new Error(`GST validation failed: ${error.message}`);
    }
  }

  /**
   * Validate data integrity: referential integrity, duplicates, etc.
   */
  async validateDataIntegrity(config: ValidationConfig): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    let totalChecks = 0;
    let passedChecks = 0;

    try {
      // Check for duplicate SKUs
      const { data: duplicateSKUs } = await this.supabase
        .rpc('find_duplicate_skus', { p_company_id: config.companyId });

      if (duplicateSKUs && duplicateSKUs.length > 0) {
        totalChecks++;
        errors.push({
          severity: 'HIGH',
          category: 'DATA_INTEGRITY',
          message: `Found ${duplicateSKUs.length} duplicate SKUs`,
          details: { duplicates: duplicateSKUs },
          suggestedFix: 'Merge or rename duplicate products'
        });
      } else {
        totalChecks++;
        passedChecks++;
      }

      // Check for orphaned records (products without category, etc.)
      const { data: orphanedProducts } = await this.supabase
        .from('products')
        .select('id, sku, name')
        .eq('company_id', config.companyId)
        .is('category', null);

      if (orphanedProducts && orphanedProducts.length > 0) {
        warnings.push({
          category: 'DATA_INTEGRITY',
          message: `${orphanedProducts.length} products without category`,
          details: { products: orphanedProducts }
        });
      }

      // Check for invoices without line items
      const { data: emptyInvoices } = await this.supabase
        .from('sales_invoices')
        .select('id, invoice_number')
        .eq('company_id', config.companyId)
        .or('line_items.is.null,line_items.eq.[]');

      if (emptyInvoices && emptyInvoices.length > 0) {
        totalChecks++;
        errors.push({
          severity: 'CRITICAL',
          category: 'DATA_INTEGRITY',
          message: `Found ${emptyInvoices.length} invoices without line items`,
          details: { invoices: emptyInvoices },
          affectedRecords: emptyInvoices.map(i => i.id),
          suggestedFix: 'Add line items or delete invalid invoices'
        });
      } else {
        totalChecks++;
        passedChecks++;
      }

      return {
        success: errors.length === 0,
        validationType: 'data_integrity',
        totalChecks,
        passedChecks,
        failedChecks: totalChecks - passedChecks,
        errors,
        warnings,
        summary: {},
        timestamp: new Date().toISOString()
      };
    } catch (error: any) {
      throw new Error(`Data integrity validation failed: ${error.message}`);
    }
  }

  /**
   * Helper: Update project status
   */
  private async updateProjectStatus(projectId: string, status: string): Promise<void> {
    await this.supabase
      .from('migration_projects')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', projectId);
  }

  /**
   * Helper: Log validation results
   */
  private async logValidationResults(
    projectId: string,
    results: ValidationResult[]
  ): Promise<void> {
    await this.supabase
      .from('migration_validation_logs')
      .insert({
        project_id: projectId,
        validation_results: results,
        created_at: new Date().toISOString()
      });
  }
}

export const validationEngine = new ValidationEngine();
