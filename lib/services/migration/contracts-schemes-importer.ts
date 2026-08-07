// @ts-nocheck
/**
 * Contracts and Schemes Importer Service
 * 
 * Handles Phase 4 of staged migration: importing pricing rules, contracts,
 * and promotional schemes from legacy systems.
 * 
 * Requirements: 13.1
 */

import { createClient } from '@/lib/supabase';

export interface ContractsSchemesImportConfig {
  projectId: string;
  companyId: string;
  userId: string;
  includeContracts?: boolean;
  includeSchemes?: boolean;
}

export interface ContractImportData {
  contract_number: string;
  customer_name: string;
  start_date: string;
  end_date: string;
  payment_terms?: number;
  credit_limit?: number;
  pricing_rules: Array<{
    product_sku: string;
    price: number;
    min_quantity?: number;
    discount_percentage?: number;
  }>;
  notes?: string;
}

export interface SchemeImportData {
  scheme_name: string;
  scheme_type: 'flat_discount' | 'percentage' | 'buy_x_get_y' | 'volume_slab';
  start_date: string;
  end_date: string;
  is_active?: boolean;
  rules: {
    // For flat_discount
    discount_amount?: number;
    
    // For percentage
    discount_percentage?: number;
    
    // For buy_x_get_y
    buy_quantity?: number;
    get_quantity?: number;
    
    // For volume_slab
    slabs?: Array<{
      min_quantity: number;
      max_quantity?: number;
      discount_percentage: number;
    }>;
    
    // Common
    applicable_products?: string[]; // SKUs
    applicable_customers?: string[]; // Customer names
    min_purchase_amount?: number;
  };
  priority?: number;
  can_stack?: boolean;
  notes?: string;
}

export interface ContractsSchemesImportResult {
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
    contracts?: number;
    schemes?: number;
    pricingRules?: number;
  };
}

export class ContractsSchemesImporter {
  private supabase = createClient();

  /**
   * Import customer contracts with pricing rules
   */
  async importContracts(
    config: ContractsSchemesImportConfig,
    contracts: ContractImportData[]
  ): Promise<ContractsSchemesImportResult> {
    const errors: ContractsSchemesImportResult['errors'] = [];
    const warnings: ContractsSchemesImportResult['warnings'] = [];
    let successCount = 0;
    let pricingRulesCount = 0;

    try {
      for (let i = 0; i < contracts.length; i++) {
        const contract = contracts[i];
        
        // Required field validation
        if (!contract.contract_number) {
          errors.push({
            row: i + 1,
            field: 'contract_number',
            message: 'Contract number is required',
            data: contract
          });
          continue;
        }

        if (!contract.customer_name) {
          errors.push({
            row: i + 1,
            field: 'customer_name',
            message: 'Customer name is required',
            data: contract
          });
          continue;
        }

        if (!contract.start_date || !contract.end_date) {
          errors.push({
            row: i + 1,
            message: 'Start date and end date are required',
            data: contract
          });
          continue;
        }

        // Validate date range
        if (contract.start_date >= contract.end_date) {
          errors.push({
            row: i + 1,
            message: 'End date must be after start date',
            data: contract
          });
          continue;
        }

        // Get customer ID
        const { data: customer, error: customerError } = await this.supabase
          .from('customers')
          .select('id')
          .eq('company_id', config.companyId)
          .eq('name', contract.customer_name)
          .single();

        if (customerError || !customer) {
          errors.push({
            row: i + 1,
            message: `Customer ${contract.customer_name} not found`,
            data: contract
          });
          continue;
        }

        // Create or get price list for this contract
        const priceListName = `Contract ${contract.contract_number} - ${contract.customer_name}`;
        const { data: priceList, error: priceListError } = await this.supabase
          .from('price_lists')
          .insert({
            company_id: config.companyId,
            name: priceListName,
            effective_from: contract.start_date,
            effective_to: contract.end_date,
            is_default: false,
            created_by: config.userId
          })
          .select()
          .single();

        if (priceListError) {
          errors.push({
            row: i + 1,
            message: `Failed to create price list: ${priceListError.message}`,
            data: contract
          });
          continue;
        }

        // Assign price list to customer
        await this.supabase
          .from('customer_price_lists')
          .insert({
            customer_id: customer.id,
            price_list_id: priceList.id,
            priority: 1
          });

        // Import pricing rules
        for (const rule of contract.pricing_rules) {
          // Get product ID
          const { data: product } = await this.supabase
            .from('products')
            .select('id')
            .eq('company_id', config.companyId)
            .eq('sku', rule.product_sku)
            .single();

          if (!product) {
            warnings.push({
              row: i + 1,
              message: `Product with SKU ${rule.product_sku} not found`
            });
            continue;
          }

          // Insert product price
          await this.supabase
            .from('product_prices')
            .insert({
              price_list_id: priceList.id,
              product_id: product.id,
              price: rule.price,
              min_quantity: rule.min_quantity || 1
            });

          pricingRulesCount++;
        }

        // Update customer with contract terms
        if (contract.payment_terms || contract.credit_limit) {
          await this.supabase
            .from('customers')
            .update({
              payment_terms: contract.payment_terms,
              credit_limit: contract.credit_limit
            })
            .eq('id', customer.id);
        }

        successCount++;
        
        // Log to staging
        await this.logToStaging(config.projectId, 'contract', contract, 'imported');
      }

      return {
        success: errors.length === 0,
        totalRecords: contracts.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: {
          contracts: successCount,
          pricingRules: pricingRulesCount
        }
      };
    } catch (error: any) {
      throw new Error(`Contract import failed: ${error.message}`);
    }
  }

  /**
   * Import promotional schemes
   */
  async importSchemes(
    config: ContractsSchemesImportConfig,
    schemes: SchemeImportData[]
  ): Promise<ContractsSchemesImportResult> {
    const errors: ContractsSchemesImportResult['errors'] = [];
    const warnings: ContractsSchemesImportResult['warnings'] = [];
    let successCount = 0;

    try {
      for (let i = 0; i < schemes.length; i++) {
        const scheme = schemes[i];
        
        // Required field validation
        if (!scheme.scheme_name) {
          errors.push({
            row: i + 1,
            field: 'scheme_name',
            message: 'Scheme name is required',
            data: scheme
          });
          continue;
        }

        if (!scheme.scheme_type) {
          errors.push({
            row: i + 1,
            field: 'scheme_type',
            message: 'Scheme type is required',
            data: scheme
          });
          continue;
        }

        if (!scheme.start_date || !scheme.end_date) {
          errors.push({
            row: i + 1,
            message: 'Start date and end date are required',
            data: scheme
          });
          continue;
        }

        // Validate scheme rules based on type
        const validationError = this.validateSchemeRules(scheme);
        if (validationError) {
          errors.push({
            row: i + 1,
            message: validationError,
            data: scheme
          });
          continue;
        }

        // Convert product SKUs to IDs
        let applicableProductIds: string[] = [];
        if (scheme.rules.applicable_products) {
          for (const sku of scheme.rules.applicable_products) {
            const { data: product } = await this.supabase
              .from('products')
              .select('id')
              .eq('company_id', config.companyId)
              .eq('sku', sku)
              .single();

            if (product) {
              applicableProductIds.push(product.id);
            } else {
              warnings.push({
                row: i + 1,
                message: `Product with SKU ${sku} not found`
              });
            }
          }
        }

        // Convert customer names to IDs
        let applicableCustomerIds: string[] = [];
        if (scheme.rules.applicable_customers) {
          for (const customerName of scheme.rules.applicable_customers) {
            const { data: customer } = await this.supabase
              .from('customers')
              .select('id')
              .eq('company_id', config.companyId)
              .eq('name', customerName)
              .single();

            if (customer) {
              applicableCustomerIds.push(customer.id);
            } else {
              warnings.push({
                row: i + 1,
                message: `Customer ${customerName} not found`
              });
            }
          }
        }

        // Prepare rules JSON
        const rulesJson = {
          ...scheme.rules,
          applicable_products: applicableProductIds.length > 0 ? applicableProductIds : undefined,
          applicable_customers: applicableCustomerIds.length > 0 ? applicableCustomerIds : undefined
        };

        // Insert scheme
        const { error: schemeError } = await this.supabase
          .from('schemes')
          .insert({
            company_id: config.companyId,
            name: scheme.scheme_name,
            type: scheme.scheme_type,
            start_date: scheme.start_date,
            end_date: scheme.end_date,
            rules: rulesJson,
            is_active: scheme.is_active !== false,
            priority: scheme.priority || 1,
            can_stack: scheme.can_stack || false,
            notes: scheme.notes,
            created_by: config.userId
          });

        if (schemeError) {
          errors.push({
            row: i + 1,
            message: schemeError.message,
            data: scheme
          });
        } else {
          successCount++;
          
          // Log to staging
          await this.logToStaging(config.projectId, 'scheme', scheme, 'imported');
        }
      }

      return {
        success: errors.length === 0,
        totalRecords: schemes.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: {
          schemes: successCount
        }
      };
    } catch (error: any) {
      throw new Error(`Scheme import failed: ${error.message}`);
    }
  }

  /**
   * Import all contracts and schemes
   */
  async importAllContractsAndSchemes(
    config: ContractsSchemesImportConfig,
    data: {
      contracts?: ContractImportData[];
      schemes?: SchemeImportData[];
    }
  ): Promise<ContractsSchemesImportResult> {
    const allErrors: ContractsSchemesImportResult['errors'] = [];
    const allWarnings: ContractsSchemesImportResult['warnings'] = [];
    const summary: ContractsSchemesImportResult['summary'] = {};
    let totalRecords = 0;
    let successfulRecords = 0;

    try {
      // Update project status
      await this.updateProjectStatus(config.projectId, 'importing_contracts_schemes');

      // Import contracts
      if (config.includeContracts && data.contracts) {
        const result = await this.importContracts(config, data.contracts);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.contracts = result.summary.contracts;
        summary.pricingRules = result.summary.pricingRules;
      }

      // Import schemes
      if (config.includeSchemes && data.schemes) {
        const result = await this.importSchemes(config, data.schemes);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.schemes = result.summary.schemes;
      }

      // Update project status
      const finalStatus = allErrors.length === 0 
        ? 'contracts_schemes_imported' 
        : 'contracts_schemes_import_failed';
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
      await this.updateProjectStatus(config.projectId, 'contracts_schemes_import_failed');
      throw new Error(`Contracts and schemes import failed: ${error.message}`);
    }
  }

  /**
   * Helper: Validate scheme rules based on type
   */
  private validateSchemeRules(scheme: SchemeImportData): string | null {
    switch (scheme.scheme_type) {
      case 'flat_discount':
        if (!scheme.rules.discount_amount || scheme.rules.discount_amount <= 0) {
          return 'Flat discount schemes require a positive discount_amount';
        }
        break;
      
      case 'percentage':
        if (!scheme.rules.discount_percentage || scheme.rules.discount_percentage <= 0 || scheme.rules.discount_percentage > 100) {
          return 'Percentage schemes require discount_percentage between 0 and 100';
        }
        break;
      
      case 'buy_x_get_y':
        if (!scheme.rules.buy_quantity || !scheme.rules.get_quantity) {
          return 'Buy X Get Y schemes require buy_quantity and get_quantity';
        }
        if (scheme.rules.buy_quantity <= 0 || scheme.rules.get_quantity <= 0) {
          return 'Buy and get quantities must be positive';
        }
        break;
      
      case 'volume_slab':
        if (!scheme.rules.slabs || scheme.rules.slabs.length === 0) {
          return 'Volume slab schemes require at least one slab';
        }
        // Validate slabs
        for (const slab of scheme.rules.slabs) {
          if (slab.min_quantity < 0) {
            return 'Slab min_quantity cannot be negative';
          }
          if (slab.max_quantity && slab.max_quantity <= slab.min_quantity) {
            return 'Slab max_quantity must be greater than min_quantity';
          }
          if (slab.discount_percentage <= 0 || slab.discount_percentage > 100) {
            return 'Slab discount_percentage must be between 0 and 100';
          }
        }
        break;
      
      default:
        return `Unknown scheme type: ${scheme.scheme_type}`;
    }

    return null;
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

export const contractsSchemesImporter = new ContractsSchemesImporter();
