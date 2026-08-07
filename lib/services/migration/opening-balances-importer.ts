// @ts-nocheck
/**
 * Opening Balances Importer Service
 * 
 * Handles Phase 2 of staged migration: importing opening balances including
 * stock on hand, stock valuation, and ledger opening balances.
 * 
 * Requirements: 13.7
 */

import { createClient } from '@/lib/supabase';

export interface OpeningBalancesImportConfig {
  projectId: string;
  companyId: string;
  userId: string;
  openingDate: string; // Date from which to start
  includeStock?: boolean;
  includeLedgers?: boolean;
}

export interface StockOpeningBalanceData {
  sku: string;
  warehouse_code: string;
  batch_number?: string;
  serial_number?: string;
  quantity: number;
  unit_cost: number;
  total_value: number;
  expiry_date?: string;
  manufacturing_date?: string;
}

export interface LedgerOpeningBalanceData {
  account_code: string;
  opening_balance: number;
  balance_type: 'DEBIT' | 'CREDIT';
}

export interface OpeningBalancesImportResult {
  success: boolean;
  totalRecords: number;
  successfulRecords: number;
  failedRecords: number;
  errors: Array<{
    row: number;
    field?: string;
    message: string;
    data?: any;
  }>;
  warnings: Array<{
    row: number;
    field?: string;
    message: string;
  }>;
  summary: {
    stockItems?: number;
    totalStockValue?: number;
    ledgerAccounts?: number;
    totalDebits?: number;
    totalCredits?: number;
    balanceMatches?: boolean;
  };
}

export class OpeningBalancesImporter {
  private supabase = createClient();

  /**
   * Import stock opening balances with batch/lot tracking
   */
  async importStockOpeningBalances(
    config: OpeningBalancesImportConfig,
    stockBalances: StockOpeningBalanceData[]
  ): Promise<OpeningBalancesImportResult> {
    const errors: OpeningBalancesImportResult['errors'] = [];
    const warnings: OpeningBalancesImportResult['warnings'] = [];
    let successCount = 0;
    let totalStockValue = 0;

    try {
      for (let i = 0; i < stockBalances.length; i++) {
        const stock = stockBalances[i];
        
        // Required field validation
        if (!stock.sku) {
          errors.push({
            row: i + 1,
            field: 'sku',
            message: 'SKU is required',
            data: stock
          });
          continue;
        }
        
        if (!stock.warehouse_code) {
          errors.push({
            row: i + 1,
            field: 'warehouse_code',
            message: 'Warehouse code is required',
            data: stock
          });
          continue;
        }

        if (stock.quantity <= 0) {
          errors.push({
            row: i + 1,
            field: 'quantity',
            message: 'Quantity must be greater than 0',
            data: stock
          });
          continue;
        }

        if (stock.unit_cost < 0) {
          errors.push({
            row: i + 1,
            field: 'unit_cost',
            message: 'Unit cost cannot be negative',
            data: stock
          });
          continue;
        }

        // Validate total value matches quantity * unit_cost
        const calculatedValue = stock.quantity * stock.unit_cost;
        if (Math.abs(calculatedValue - stock.total_value) > 0.01) {
          warnings.push({
            row: i + 1,
            message: `Total value mismatch: expected ${calculatedValue.toFixed(2)}, got ${stock.total_value.toFixed(2)}`
          });
        }

        // Get product ID
        const { data: product, error: productError } = await this.supabase
          .from('products')
          .select('id')
          .eq('company_id', config.companyId)
          .eq('sku', stock.sku)
          .single();

        if (productError || !product) {
          errors.push({
            row: i + 1,
            message: `Product with SKU ${stock.sku} not found`,
            data: stock
          });
          continue;
        }

        // Get warehouse ID
        const { data: warehouse, error: warehouseError } = await this.supabase
          .from('warehouses')
          .select('id')
          .eq('company_id', config.companyId)
          .eq('code', stock.warehouse_code)
          .single();

        if (warehouseError || !warehouse) {
          errors.push({
            row: i + 1,
            message: `Warehouse with code ${stock.warehouse_code} not found`,
            data: stock
          });
          continue;
        }

        // Create stock transaction for opening balance
        const { error: transactionError } = await this.supabase
          .from('inventory_transactions')
          .insert({
            company_id: config.companyId,
            product_id: product.id,
            warehouse_id: warehouse.id,
            transaction_type: 'OPENING_BALANCE',
            transaction_date: config.openingDate,
            quantity: stock.quantity,
            unit_cost: stock.unit_cost,
            total_value: stock.total_value,
            batch_number: stock.batch_number,
            serial_number: stock.serial_number,
            expiry_date: stock.expiry_date,
            manufacturing_date: stock.manufacturing_date,
            reference_type: 'MIGRATION',
            reference_id: config.projectId,
            created_by: config.userId
          });

        if (transactionError) {
          errors.push({
            row: i + 1,
            message: transactionError.message,
            data: stock
          });
        } else {
          successCount++;
          totalStockValue += stock.total_value;
          
          // Log to staging
          await this.logToStaging(config.projectId, 'stock_opening_balance', stock, 'imported');
        }
      }

      return {
        success: errors.length === 0,
        totalRecords: stockBalances.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: {
          stockItems: successCount,
          totalStockValue
        }
      };
    } catch (error: any) {
      throw new Error(`Stock opening balance import failed: ${error.message}`);
    }
  }

  /**
   * Import ledger opening balances with debit/credit validation
   */
  async importLedgerOpeningBalances(
    config: OpeningBalancesImportConfig,
    ledgerBalances: LedgerOpeningBalanceData[]
  ): Promise<OpeningBalancesImportResult> {
    const errors: OpeningBalancesImportResult['errors'] = [];
    const warnings: OpeningBalancesImportResult['warnings'] = [];
    let successCount = 0;
    let totalDebits = 0;
    let totalCredits = 0;

    try {
      for (let i = 0; i < ledgerBalances.length; i++) {
        const ledger = ledgerBalances[i];
        
        // Required field validation
        if (!ledger.account_code) {
          errors.push({
            row: i + 1,
            field: 'account_code',
            message: 'Account code is required',
            data: ledger
          });
          continue;
        }

        if (!ledger.balance_type || !['DEBIT', 'CREDIT'].includes(ledger.balance_type)) {
          errors.push({
            row: i + 1,
            field: 'balance_type',
            message: 'Balance type must be DEBIT or CREDIT',
            data: ledger
          });
          continue;
        }

        if (ledger.opening_balance < 0) {
          errors.push({
            row: i + 1,
            field: 'opening_balance',
            message: 'Opening balance cannot be negative',
            data: ledger
          });
          continue;
        }

        // Get account ID
        const { data: account, error: accountError } = await this.supabase
          .from('accounts')
          .select('id, account_type, is_group')
          .eq('company_id', config.companyId)
          .eq('account_code', ledger.account_code)
          .single();

        if (accountError || !account) {
          errors.push({
            row: i + 1,
            message: `Account with code ${ledger.account_code} not found`,
            data: ledger
          });
          continue;
        }

        // Validate balance type matches account type
        const expectedBalanceType = this.getExpectedBalanceType(account.account_type);
        if (ledger.opening_balance > 0 && expectedBalanceType && ledger.balance_type !== expectedBalanceType) {
          warnings.push({
            row: i + 1,
            message: `${account.account_type} accounts typically have ${expectedBalanceType} balance`
          });
        }

        // Don't allow opening balance for group accounts
        if (account.is_group && ledger.opening_balance > 0) {
          warnings.push({
            row: i + 1,
            message: 'Group accounts should not have opening balances'
          });
        }

        // Update account with opening balance
        const { error: updateError } = await this.supabase
          .from('accounts')
          .update({
            opening_balance: ledger.opening_balance,
            opening_balance_type: ledger.balance_type,
            updated_at: new Date().toISOString()
          })
          .eq('id', account.id);

        if (updateError) {
          errors.push({
            row: i + 1,
            message: updateError.message,
            data: ledger
          });
        } else {
          successCount++;
          
          // Track totals for validation
          if (ledger.balance_type === 'DEBIT') {
            totalDebits += ledger.opening_balance;
          } else {
            totalCredits += ledger.opening_balance;
          }
          
          // Log to staging
          await this.logToStaging(config.projectId, 'ledger_opening_balance', ledger, 'imported');
        }
      }

      // Validate debits equal credits
      const balanceMatches = Math.abs(totalDebits - totalCredits) < 0.01;
      
      if (!balanceMatches) {
        warnings.push({
          row: 0,
          message: `Opening balances don't match: Debits ${totalDebits.toFixed(2)} vs Credits ${totalCredits.toFixed(2)}`
        });
      }

      return {
        success: errors.length === 0 && balanceMatches,
        totalRecords: ledgerBalances.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: {
          ledgerAccounts: successCount,
          totalDebits,
          totalCredits,
          balanceMatches
        }
      };
    } catch (error: any) {
      throw new Error(`Ledger opening balance import failed: ${error.message}`);
    }
  }

  /**
   * Import all opening balances (stock + ledgers) with validation
   */
  async importAllOpeningBalances(
    config: OpeningBalancesImportConfig,
    data: {
      stockBalances?: StockOpeningBalanceData[];
      ledgerBalances?: LedgerOpeningBalanceData[];
    }
  ): Promise<OpeningBalancesImportResult> {
    const allErrors: OpeningBalancesImportResult['errors'] = [];
    const allWarnings: OpeningBalancesImportResult['warnings'] = [];
    const summary: OpeningBalancesImportResult['summary'] = {};
    let totalRecords = 0;
    let successfulRecords = 0;

    try {
      // Update project status
      await this.updateProjectStatus(config.projectId, 'importing_opening_balances');

      // Import stock opening balances
      if (config.includeStock && data.stockBalances) {
        const result = await this.importStockOpeningBalances(config, data.stockBalances);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.stockItems = result.summary.stockItems;
        summary.totalStockValue = result.summary.totalStockValue;
      }

      // Import ledger opening balances
      if (config.includeLedgers && data.ledgerBalances) {
        const result = await this.importLedgerOpeningBalances(config, data.ledgerBalances);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.ledgerAccounts = result.summary.ledgerAccounts;
        summary.totalDebits = result.summary.totalDebits;
        summary.totalCredits = result.summary.totalCredits;
        summary.balanceMatches = result.summary.balanceMatches;
      }

      // Validate that debits equal credits
      if (summary.balanceMatches === false) {
        allErrors.push({
          row: 0,
          message: 'Opening balances validation failed: Debits do not equal Credits',
          data: {
            totalDebits: summary.totalDebits,
            totalCredits: summary.totalCredits,
            difference: (summary.totalDebits || 0) - (summary.totalCredits || 0)
          }
        });
      }

      // Update project status
      const finalStatus = allErrors.length === 0 && summary.balanceMatches !== false
        ? 'opening_balances_imported'
        : 'opening_balances_import_failed';
      await this.updateProjectStatus(config.projectId, finalStatus);

      return {
        success: allErrors.length === 0 && summary.balanceMatches !== false,
        totalRecords,
        successfulRecords,
        failedRecords: allErrors.length,
        errors: allErrors,
        warnings: allWarnings,
        summary
      };
    } catch (error: any) {
      await this.updateProjectStatus(config.projectId, 'opening_balances_import_failed');
      throw new Error(`Opening balances import failed: ${error.message}`);
    }
  }

  /**
   * Helper: Get expected balance type for account type
   */
  private getExpectedBalanceType(accountType: string): 'DEBIT' | 'CREDIT' | null {
    switch (accountType) {
      case 'ASSET':
      case 'EXPENSE':
        return 'DEBIT';
      case 'LIABILITY':
      case 'EQUITY':
      case 'INCOME':
        return 'CREDIT';
      default:
        return null;
    }
  }

  /**
   * Helper: Log import to staging table
   */
  private async logToStaging(
    projectId: string,
    entityType: string,
    data: any,
    status: string
  ): Promise<void> {
    await this.supabase
      .from('migration_staging_data')
      .insert({
        project_id: projectId,
        entity_type: entityType,
        source_data: data,
        status
      });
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
   * Validate opening balances before import
   */
  async validateOpeningBalances(
    config: OpeningBalancesImportConfig,
    data: {
      stockBalances?: StockOpeningBalanceData[];
      ledgerBalances?: LedgerOpeningBalanceData[];
    }
  ): Promise<{
    valid: boolean;
    errors: string[];
    warnings: string[];
    summary: {
      totalStockValue?: number;
      totalDebits?: number;
      totalCredits?: number;
      balanceMatches?: boolean;
    };
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];
    const summary: any = {};

    // Validate stock balances
    if (data.stockBalances) {
      let totalStockValue = 0;
      data.stockBalances.forEach((stock, index) => {
        if (!stock.sku) errors.push(`Row ${index + 1}: SKU is required`);
        if (!stock.warehouse_code) errors.push(`Row ${index + 1}: Warehouse code is required`);
        if (stock.quantity <= 0) errors.push(`Row ${index + 1}: Quantity must be positive`);
        if (stock.unit_cost < 0) errors.push(`Row ${index + 1}: Unit cost cannot be negative`);
        
        const calculatedValue = stock.quantity * stock.unit_cost;
        if (Math.abs(calculatedValue - stock.total_value) > 0.01) {
          warnings.push(`Row ${index + 1}: Total value mismatch`);
        }
        
        totalStockValue += stock.total_value;
      });
      summary.totalStockValue = totalStockValue;
    }

    // Validate ledger balances
    if (data.ledgerBalances) {
      let totalDebits = 0;
      let totalCredits = 0;
      
      data.ledgerBalances.forEach((ledger, index) => {
        if (!ledger.account_code) errors.push(`Row ${index + 1}: Account code is required`);
        if (!['DEBIT', 'CREDIT'].includes(ledger.balance_type)) {
          errors.push(`Row ${index + 1}: Invalid balance type`);
        }
        if (ledger.opening_balance < 0) {
          errors.push(`Row ${index + 1}: Opening balance cannot be negative`);
        }
        
        if (ledger.balance_type === 'DEBIT') {
          totalDebits += ledger.opening_balance;
        } else {
          totalCredits += ledger.opening_balance;
        }
      });
      
      summary.totalDebits = totalDebits;
      summary.totalCredits = totalCredits;
      summary.balanceMatches = Math.abs(totalDebits - totalCredits) < 0.01;
      
      if (!summary.balanceMatches) {
        errors.push(`Debits (${totalDebits.toFixed(2)}) do not equal Credits (${totalCredits.toFixed(2)})`);
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      summary
    };
  }
}

export const openingBalancesImporter = new OpeningBalancesImporter();
