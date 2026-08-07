// @ts-nocheck
/**
 * Master Data Importer Service
 * 
 * Handles Phase 1 of staged migration: importing master data including
 * products, customers, suppliers, tax masters, warehouses, price lists,
 * and chart of accounts.
 * 
 * Requirements: 13.1
 */

import { createClient } from '@/lib/supabase';

export interface MasterDataImportConfig {
  projectId: string;
  companyId: string;
  userId: string;
  includeProducts?: boolean;
  includeCustomers?: boolean;
  includeSuppliers?: boolean;
  includeTaxMasters?: boolean;
  includeWarehouses?: boolean;
  includePriceLists?: boolean;
  includeChartOfAccounts?: boolean;
}

export interface ProductImportData {
  sku: string;
  name: string;
  description?: string;
  category?: string;
  uom: string;
  hsn_code?: string;
  purchase_price?: number;
  selling_price?: number;
  mrp?: number;
  reorder_level?: number;
  is_active?: boolean;
  // Conversion factors for UoM
  conversion_factor?: number;
  base_uom?: string;
}

export interface CustomerImportData {
  name: string;
  email?: string;
  phone?: string;
  gstin?: string;
  pan?: string;
  customer_type: 'B2B' | 'B2C';
  billing_address?: string;
  shipping_address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  credit_limit?: number;
  payment_terms?: number;
  is_active?: boolean;
}

export interface SupplierImportData {
  name: string;
  email?: string;
  phone?: string;
  gstin?: string;
  pan?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  payment_terms?: number;
  is_active?: boolean;
}

export interface TaxMasterImportData {
  hsn_code: string;
  description: string;
  cgst_rate: number;
  sgst_rate: number;
  igst_rate: number;
  cess_rate?: number;
  effective_from: string;
}

export interface WarehouseImportData {
  name: string;
  code: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  is_default?: boolean;
  is_active?: boolean;
}

export interface PriceListImportData {
  name: string;
  effective_from?: string;
  effective_to?: string;
  is_default?: boolean;
  products?: {
    sku: string;
    price: number;
    min_quantity?: number;
  }[];
}

export interface ChartOfAccountsImportData {
  account_code: string;
  account_name: string;
  account_type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
  parent_account_code?: string;
  is_group?: boolean;
  opening_balance?: number;
  opening_balance_type?: 'DEBIT' | 'CREDIT';
}

export interface MasterDataImportResult {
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
    products?: number;
    customers?: number;
    suppliers?: number;
    taxMasters?: number;
    warehouses?: number;
    priceLists?: number;
    accounts?: number;
  };
}

export class MasterDataImporter {
  private supabase = createClient();

  /**
   * Import products with UoM and conversion factors
   */
  async importProducts(
    config: MasterDataImportConfig,
    products: ProductImportData[]
  ): Promise<MasterDataImportResult> {
    const errors: MasterDataImportResult['errors'] = [];
    const warnings: MasterDataImportResult['warnings'] = [];
    let successCount = 0;

    try {
      // Validate products
      for (let i = 0; i < products.length; i++) {
        const product = products[i];
        
        // Required field validation
        if (!product.sku) {
          errors.push({
            row: i + 1,
            field: 'sku',
            message: 'SKU is required',
            data: product
          });
          continue;
        }
        
        if (!product.name) {
          errors.push({
            row: i + 1,
            field: 'name',
            message: 'Product name is required',
            data: product
          });
          continue;
        }
        
        if (!product.uom) {
          errors.push({
            row: i + 1,
            field: 'uom',
            message: 'Unit of measure is required',
            data: product
          });
          continue;
        }

        // HSN code validation
        if (product.hsn_code && !/^\d{4,8}$/.test(product.hsn_code)) {
          warnings.push({
            row: i + 1,
            field: 'hsn_code',
            message: 'HSN code should be 4-8 digits'
          });
        }

        // Insert product
        const { error: insertError } = await this.supabase
          .from('products')
          .insert({
            company_id: config.companyId,
            sku: product.sku,
            name: product.name,
            description: product.description,
            category: product.category,
            uom: product.uom,
            hsn_code: product.hsn_code,
            purchase_price: product.purchase_price,
            selling_price: product.selling_price,
            mrp: product.mrp,
            reorder_level: product.reorder_level || 0,
            is_active: product.is_active !== false,
            created_by: config.userId
          });

        if (insertError) {
          errors.push({
            row: i + 1,
            message: insertError.message,
            data: product
          });
        } else {
          successCount++;
          
          // Log to staging
          await this.logToStaging(config.projectId, 'product', product, 'imported');
        }
      }

      return {
        success: errors.length === 0,
        totalRecords: products.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: { products: successCount }
      };
    } catch (error: any) {
      throw new Error(`Product import failed: ${error.message}`);
    }
  }

  /**
   * Import customers with GSTIN validation
   */
  async importCustomers(
    config: MasterDataImportConfig,
    customers: CustomerImportData[]
  ): Promise<MasterDataImportResult> {
    const errors: MasterDataImportResult['errors'] = [];
    const warnings: MasterDataImportResult['warnings'] = [];
    let successCount = 0;

    try {
      for (let i = 0; i < customers.length; i++) {
        const customer = customers[i];
        
        // Required field validation
        if (!customer.name) {
          errors.push({
            row: i + 1,
            field: 'name',
            message: 'Customer name is required',
            data: customer
          });
          continue;
        }

        // GSTIN validation for B2B customers
        if (customer.customer_type === 'B2B' && !customer.gstin) {
          warnings.push({
            row: i + 1,
            field: 'gstin',
            message: 'GSTIN is recommended for B2B customers'
          });
        }

        if (customer.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}$/.test(customer.gstin)) {
          errors.push({
            row: i + 1,
            field: 'gstin',
            message: 'Invalid GSTIN format',
            data: customer
          });
          continue;
        }

        // Insert customer
        const { error: insertError } = await this.supabase
          .from('customers')
          .insert({
            company_id: config.companyId,
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
            gstin: customer.gstin,
            pan: customer.pan,
            customer_type: customer.customer_type,
            billing_address: customer.billing_address,
            shipping_address: customer.shipping_address,
            city: customer.city,
            state: customer.state,
            pincode: customer.pincode,
            credit_limit: customer.credit_limit || 0,
            payment_terms: customer.payment_terms || 0,
            is_active: customer.is_active !== false,
            created_by: config.userId
          });

        if (insertError) {
          errors.push({
            row: i + 1,
            message: insertError.message,
            data: customer
          });
        } else {
          successCount++;
          await this.logToStaging(config.projectId, 'customer', customer, 'imported');
        }
      }

      return {
        success: errors.length === 0,
        totalRecords: customers.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: { customers: successCount }
      };
    } catch (error: any) {
      throw new Error(`Customer import failed: ${error.message}`);
    }
  }

  /**
   * Import suppliers
   */
  async importSuppliers(
    config: MasterDataImportConfig,
    suppliers: SupplierImportData[]
  ): Promise<MasterDataImportResult> {
    const errors: MasterDataImportResult['errors'] = [];
    const warnings: MasterDataImportResult['warnings'] = [];
    let successCount = 0;

    try {
      for (let i = 0; i < suppliers.length; i++) {
        const supplier = suppliers[i];
        
        if (!supplier.name) {
          errors.push({
            row: i + 1,
            field: 'name',
            message: 'Supplier name is required',
            data: supplier
          });
          continue;
        }

        // GSTIN validation
        if (supplier.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}$/.test(supplier.gstin)) {
          errors.push({
            row: i + 1,
            field: 'gstin',
            message: 'Invalid GSTIN format',
            data: supplier
          });
          continue;
        }

        const { error: insertError } = await this.supabase
          .from('suppliers')
          .insert({
            company_id: config.companyId,
            name: supplier.name,
            email: supplier.email,
            phone: supplier.phone,
            gstin: supplier.gstin,
            pan: supplier.pan,
            address: supplier.address,
            city: supplier.city,
            state: supplier.state,
            pincode: supplier.pincode,
            payment_terms: supplier.payment_terms || 0,
            is_active: supplier.is_active !== false,
            created_by: config.userId
          });

        if (insertError) {
          errors.push({
            row: i + 1,
            message: insertError.message,
            data: supplier
          });
        } else {
          successCount++;
          await this.logToStaging(config.projectId, 'supplier', supplier, 'imported');
        }
      }

      return {
        success: errors.length === 0,
        totalRecords: suppliers.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: { suppliers: successCount }
      };
    } catch (error: any) {
      throw new Error(`Supplier import failed: ${error.message}`);
    }
  }

  /**
   * Import tax masters (HSN codes with rates)
   */
  async importTaxMasters(
    config: MasterDataImportConfig,
    taxMasters: TaxMasterImportData[]
  ): Promise<MasterDataImportResult> {
    const errors: MasterDataImportResult['errors'] = [];
    const warnings: MasterDataImportResult['warnings'] = [];
    let successCount = 0;

    try {
      for (let i = 0; i < taxMasters.length; i++) {
        const tax = taxMasters[i];
        
        if (!tax.hsn_code) {
          errors.push({
            row: i + 1,
            field: 'hsn_code',
            message: 'HSN code is required',
            data: tax
          });
          continue;
        }

        // Validate tax rates
        if (tax.cgst_rate + tax.sgst_rate !== tax.igst_rate) {
          warnings.push({
            row: i + 1,
            message: 'CGST + SGST should equal IGST'
          });
        }

        const { error: insertError } = await this.supabase
          .from('hsn_tax_rates')
          .insert({
            hsn_code: tax.hsn_code,
            description: tax.description,
            cgst_rate: tax.cgst_rate,
            sgst_rate: tax.sgst_rate,
            igst_rate: tax.igst_rate,
            cess_rate: tax.cess_rate || 0,
            effective_from: tax.effective_from,
            created_by: config.userId
          });

        if (insertError) {
          errors.push({
            row: i + 1,
            message: insertError.message,
            data: tax
          });
        } else {
          successCount++;
          await this.logToStaging(config.projectId, 'tax_master', tax, 'imported');
        }
      }

      return {
        success: errors.length === 0,
        totalRecords: taxMasters.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: { taxMasters: successCount }
      };
    } catch (error: any) {
      throw new Error(`Tax master import failed: ${error.message}`);
    }
  }

  /**
   * Import warehouses
   */
  async importWarehouses(
    config: MasterDataImportConfig,
    warehouses: WarehouseImportData[]
  ): Promise<MasterDataImportResult> {
    const errors: MasterDataImportResult['errors'] = [];
    const warnings: MasterDataImportResult['warnings'] = [];
    let successCount = 0;

    try {
      for (let i = 0; i < warehouses.length; i++) {
        const warehouse = warehouses[i];
        
        if (!warehouse.name || !warehouse.code) {
          errors.push({
            row: i + 1,
            message: 'Warehouse name and code are required',
            data: warehouse
          });
          continue;
        }

        const { error: insertError } = await this.supabase
          .from('warehouses')
          .insert({
            company_id: config.companyId,
            name: warehouse.name,
            code: warehouse.code,
            address: warehouse.address,
            city: warehouse.city,
            state: warehouse.state,
            pincode: warehouse.pincode,
            is_default: warehouse.is_default || false,
            is_active: warehouse.is_active !== false,
            created_by: config.userId
          });

        if (insertError) {
          errors.push({
            row: i + 1,
            message: insertError.message,
            data: warehouse
          });
        } else {
          successCount++;
          await this.logToStaging(config.projectId, 'warehouse', warehouse, 'imported');
        }
      }

      return {
        success: errors.length === 0,
        totalRecords: warehouses.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: { warehouses: successCount }
      };
    } catch (error: any) {
      throw new Error(`Warehouse import failed: ${error.message}`);
    }
  }

  /**
   * Import price lists with product prices
   */
  async importPriceLists(
    config: MasterDataImportConfig,
    priceLists: PriceListImportData[]
  ): Promise<MasterDataImportResult> {
    const errors: MasterDataImportResult['errors'] = [];
    const warnings: MasterDataImportResult['warnings'] = [];
    let successCount = 0;

    try {
      for (let i = 0; i < priceLists.length; i++) {
        const priceList = priceLists[i];
        
        if (!priceList.name) {
          errors.push({
            row: i + 1,
            field: 'name',
            message: 'Price list name is required',
            data: priceList
          });
          continue;
        }

        // Insert price list
        const { data: insertedPriceList, error: insertError } = await this.supabase
          .from('price_lists')
          .insert({
            company_id: config.companyId,
            name: priceList.name,
            effective_from: priceList.effective_from,
            effective_to: priceList.effective_to,
            is_default: priceList.is_default || false,
            created_by: config.userId
          })
          .select()
          .single();

        if (insertError) {
          errors.push({
            row: i + 1,
            message: insertError.message,
            data: priceList
          });
          continue;
        }

        // Import product prices if provided
        if (priceList.products && priceList.products.length > 0) {
          for (const productPrice of priceList.products) {
            // Get product ID from SKU
            const { data: product } = await this.supabase
              .from('products')
              .select('id')
              .eq('company_id', config.companyId)
              .eq('sku', productPrice.sku)
              .single();

            if (!product) {
              warnings.push({
                row: i + 1,
                message: `Product with SKU ${productPrice.sku} not found`
              });
              continue;
            }

            await this.supabase
              .from('product_prices')
              .insert({
                price_list_id: insertedPriceList.id,
                product_id: product.id,
                price: productPrice.price,
                min_quantity: productPrice.min_quantity || 1
              });
          }
        }

        successCount++;
        await this.logToStaging(config.projectId, 'price_list', priceList, 'imported');
      }

      return {
        success: errors.length === 0,
        totalRecords: priceLists.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: { priceLists: successCount }
      };
    } catch (error: any) {
      throw new Error(`Price list import failed: ${error.message}`);
    }
  }

  /**
   * Import chart of accounts
   */
  async importChartOfAccounts(
    config: MasterDataImportConfig,
    accounts: ChartOfAccountsImportData[]
  ): Promise<MasterDataImportResult> {
    const errors: MasterDataImportResult['errors'] = [];
    const warnings: MasterDataImportResult['warnings'] = [];
    let successCount = 0;

    try {
      // Sort accounts to ensure parent accounts are created first
      const sortedAccounts = this.sortAccountsByHierarchy(accounts);

      for (let i = 0; i < sortedAccounts.length; i++) {
        const account = sortedAccounts[i];
        
        if (!account.account_code || !account.account_name) {
          errors.push({
            row: i + 1,
            message: 'Account code and name are required',
            data: account
          });
          continue;
        }

        // Get parent account ID if specified
        let parentAccountId = null;
        if (account.parent_account_code) {
          const { data: parentAccount } = await this.supabase
            .from('accounts')
            .select('id')
            .eq('company_id', config.companyId)
            .eq('account_code', account.parent_account_code)
            .single();

          if (!parentAccount) {
            warnings.push({
              row: i + 1,
              message: `Parent account ${account.parent_account_code} not found`
            });
          } else {
            parentAccountId = parentAccount.id;
          }
        }

        const { error: insertError } = await this.supabase
          .from('accounts')
          .insert({
            company_id: config.companyId,
            account_code: account.account_code,
            account_name: account.account_name,
            account_type: account.account_type,
            parent_account_id: parentAccountId,
            is_group: account.is_group || false,
            opening_balance: account.opening_balance || 0,
            opening_balance_type: account.opening_balance_type || 'DEBIT',
            created_by: config.userId
          });

        if (insertError) {
          errors.push({
            row: i + 1,
            message: insertError.message,
            data: account
          });
        } else {
          successCount++;
          await this.logToStaging(config.projectId, 'account', account, 'imported');
        }
      }

      return {
        success: errors.length === 0,
        totalRecords: accounts.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: { accounts: successCount }
      };
    } catch (error: any) {
      throw new Error(`Chart of accounts import failed: ${error.message}`);
    }
  }

  /**
   * Import all master data in sequence
   */
  async importAllMasterData(
    config: MasterDataImportConfig,
    data: {
      products?: ProductImportData[];
      customers?: CustomerImportData[];
      suppliers?: SupplierImportData[];
      taxMasters?: TaxMasterImportData[];
      warehouses?: WarehouseImportData[];
      priceLists?: PriceListImportData[];
      accounts?: ChartOfAccountsImportData[];
    }
  ): Promise<MasterDataImportResult> {
    const allErrors: MasterDataImportResult['errors'] = [];
    const allWarnings: MasterDataImportResult['warnings'] = [];
    const summary: MasterDataImportResult['summary'] = {};
    let totalRecords = 0;
    let successfulRecords = 0;

    try {
      // Update project status
      await this.updateProjectStatus(config.projectId, 'importing_masters');

      // Import in sequence to handle dependencies
      if (config.includeTaxMasters && data.taxMasters) {
        const result = await this.importTaxMasters(config, data.taxMasters);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.taxMasters = result.successfulRecords;
      }

      if (config.includeWarehouses && data.warehouses) {
        const result = await this.importWarehouses(config, data.warehouses);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.warehouses = result.successfulRecords;
      }

      if (config.includeProducts && data.products) {
        const result = await this.importProducts(config, data.products);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.products = result.successfulRecords;
      }

      if (config.includeCustomers && data.customers) {
        const result = await this.importCustomers(config, data.customers);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.customers = result.successfulRecords;
      }

      if (config.includeSuppliers && data.suppliers) {
        const result = await this.importSuppliers(config, data.suppliers);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.suppliers = result.successfulRecords;
      }

      if (config.includePriceLists && data.priceLists) {
        const result = await this.importPriceLists(config, data.priceLists);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.priceLists = result.successfulRecords;
      }

      if (config.includeChartOfAccounts && data.accounts) {
        const result = await this.importChartOfAccounts(config, data.accounts);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.accounts = result.successfulRecords;
      }

      // Update project status
      const finalStatus = allErrors.length === 0 ? 'masters_imported' : 'masters_import_failed';
      await this.updateProjectStatus(config.projectId, finalStatus);

      return {
        success: allErrors.length === 0,
        totalRecords,
        successfulRecords,
        failedRecords: allErrors.length,
        errors: allErrors,
        warnings: allWarnings,
        summary
      };
    } catch (error: any) {
      await this.updateProjectStatus(config.projectId, 'masters_import_failed');
      throw new Error(`Master data import failed: ${error.message}`);
    }
  }

  /**
   * Helper: Sort accounts by hierarchy (parents before children)
   */
  private sortAccountsByHierarchy(accounts: ChartOfAccountsImportData[]): ChartOfAccountsImportData[] {
    const sorted: ChartOfAccountsImportData[] = [];
    const remaining = [...accounts];
    const processed = new Set<string>();

    while (remaining.length > 0) {
      const batch = remaining.filter(acc => 
        !acc.parent_account_code || processed.has(acc.parent_account_code)
      );

      if (batch.length === 0) {
        // Circular dependency or missing parent
        sorted.push(...remaining);
        break;
      }

      batch.forEach(acc => {
        sorted.push(acc);
        processed.add(acc.account_code);
      });

      remaining.splice(0, remaining.length, ...remaining.filter(acc => !batch.includes(acc)));
    }

    return sorted;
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
}

export const masterDataImporter = new MasterDataImporter();
