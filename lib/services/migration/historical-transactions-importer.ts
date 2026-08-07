// @ts-nocheck
/**
 * Historical Transactions Importer Service
 * 
 * Handles Phase 3 of staged migration: importing historical transactions including
 * invoices, receipts, payments, and preserving transaction dates and sequences.
 * 
 * Requirements: 13.4
 */

import { createClient } from '@/lib/supabase';

export interface HistoricalTransactionsImportConfig {
  projectId: string;
  companyId: string;
  userId: string;
  startDate: string;
  endDate: string;
  includeInvoices?: boolean;
  includeReceipts?: boolean;
  includePayments?: boolean;
  preserveSequence?: boolean;
}

export interface InvoiceImportData {
  invoice_number: string;
  invoice_date: string;
  customer_name?: string;
  customer_gstin?: string;
  invoice_type: 'B2B' | 'B2C';
  line_items: Array<{
    product_sku: string;
    description?: string;
    quantity: number;
    unit_price: number;
    hsn_code?: string;
    tax_rate?: number;
    discount?: number;
  }>;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  payment_status?: 'PAID' | 'UNPAID' | 'PARTIAL';
  payment_terms?: number;
  due_date?: string;
  notes?: string;
}

export interface ReceiptImportData {
  receipt_number: string;
  receipt_date: string;
  customer_name?: string;
  amount: number;
  payment_method: 'CASH' | 'CARD' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE';
  reference_number?: string;
  invoice_numbers?: string[]; // Invoices this receipt applies to
  notes?: string;
}

export interface PaymentImportData {
  payment_number: string;
  payment_date: string;
  supplier_name?: string;
  amount: number;
  payment_method: 'CASH' | 'CARD' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE';
  reference_number?: string;
  bill_numbers?: string[]; // Bills this payment applies to
  notes?: string;
}

export interface HistoricalTransactionsImportResult {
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
    invoices?: number;
    totalInvoiceAmount?: number;
    receipts?: number;
    totalReceiptAmount?: number;
    payments?: number;
    totalPaymentAmount?: number;
  };
}

export class HistoricalTransactionsImporter {
  private supabase = createClient();

  /**
   * Import historical invoices with auto GST classification
   */
  async importInvoices(
    config: HistoricalTransactionsImportConfig,
    invoices: InvoiceImportData[]
  ): Promise<HistoricalTransactionsImportResult> {
    const errors: HistoricalTransactionsImportResult['errors'] = [];
    const warnings: HistoricalTransactionsImportResult['warnings'] = [];
    let successCount = 0;
    let totalInvoiceAmount = 0;

    try {
      for (let i = 0; i < invoices.length; i++) {
        const invoice = invoices[i];
        
        // Required field validation
        if (!invoice.invoice_number) {
          errors.push({
            row: i + 1,
            field: 'invoice_number',
            message: 'Invoice number is required',
            data: invoice
          });
          continue;
        }

        if (!invoice.invoice_date) {
          errors.push({
            row: i + 1,
            field: 'invoice_date',
            message: 'Invoice date is required',
            data: invoice
          });
          continue;
        }

        // Validate date is within range
        if (invoice.invoice_date < config.startDate || invoice.invoice_date > config.endDate) {
          warnings.push({
            row: i + 1,
            message: `Invoice date ${invoice.invoice_date} is outside import range`
          });
        }

        // Validate line items
        if (!invoice.line_items || invoice.line_items.length === 0) {
          errors.push({
            row: i + 1,
            field: 'line_items',
            message: 'At least one line item is required',
            data: invoice
          });
          continue;
        }

        // Get or create customer
        let customerId: string | null = null;
        if (invoice.customer_name) {
          const { data: customer } = await this.supabase
            .from('customers')
            .select('id')
            .eq('company_id', config.companyId)
            .eq('name', invoice.customer_name)
            .single();

          if (customer) {
            customerId = customer.id;
          } else {
            // Create customer if not found
            const { data: newCustomer, error: customerError } = await this.supabase
              .from('customers')
              .insert({
                company_id: config.companyId,
                name: invoice.customer_name,
                gstin: invoice.customer_gstin,
                customer_type: invoice.invoice_type,
                created_by: config.userId
              })
              .select()
              .single();

            if (customerError) {
              warnings.push({
                row: i + 1,
                message: `Could not create customer: ${customerError.message}`
              });
            } else {
              customerId = newCustomer.id;
            }
          }
        }

        // Auto-classify GST based on invoice type and GSTIN
        const gstClassification = this.classifyGSTInvoice(invoice);

        // Insert invoice
        const { data: insertedInvoice, error: invoiceError } = await this.supabase
          .from('invoices')
          .insert({
            company_id: config.companyId,
            invoice_number: invoice.invoice_number,
            invoice_date: invoice.invoice_date,
            customer_id: customerId,
            invoice_type: invoice.invoice_type,
            subtotal: invoice.subtotal,
            tax_amount: invoice.tax_amount,
            total_amount: invoice.total_amount,
            payment_status: invoice.payment_status || 'UNPAID',
            payment_terms: invoice.payment_terms || 0,
            due_date: invoice.due_date,
            notes: invoice.notes,
            gst_classification: gstClassification,
            created_by: config.userId,
            created_at: invoice.invoice_date // Preserve original date
          })
          .select()
          .single();

        if (invoiceError) {
          errors.push({
            row: i + 1,
            message: invoiceError.message,
            data: invoice
          });
          continue;
        }

        // Insert line items
        for (const lineItem of invoice.line_items) {
          // Get product ID
          const { data: product } = await this.supabase
            .from('products')
            .select('id')
            .eq('company_id', config.companyId)
            .eq('sku', lineItem.product_sku)
            .single();

          if (!product) {
            warnings.push({
              row: i + 1,
              message: `Product with SKU ${lineItem.product_sku} not found`
            });
            continue;
          }

          const lineTotal = lineItem.quantity * lineItem.unit_price - (lineItem.discount || 0);
          const taxAmount = lineTotal * (lineItem.tax_rate || 0) / 100;

          await this.supabase
            .from('invoice_line_items')
            .insert({
              invoice_id: insertedInvoice.id,
              product_id: product.id,
              description: lineItem.description,
              quantity: lineItem.quantity,
              unit_price: lineItem.unit_price,
              hsn_code: lineItem.hsn_code,
              tax_rate: lineItem.tax_rate || 0,
              tax_amount: taxAmount,
              discount: lineItem.discount || 0,
              line_total: lineTotal + taxAmount
            });
        }

        successCount++;
        totalInvoiceAmount += invoice.total_amount;
        
        // Log to staging
        await this.logToStaging(config.projectId, 'historical_invoice', invoice, 'imported');
      }

      return {
        success: errors.length === 0,
        totalRecords: invoices.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: {
          invoices: successCount,
          totalInvoiceAmount
        }
      };
    } catch (error: any) {
      throw new Error(`Invoice import failed: ${error.message}`);
    }
  }

  /**
   * Import historical receipts with invoice matching
   */
  async importReceipts(
    config: HistoricalTransactionsImportConfig,
    receipts: ReceiptImportData[]
  ): Promise<HistoricalTransactionsImportResult> {
    const errors: HistoricalTransactionsImportResult['errors'] = [];
    const warnings: HistoricalTransactionsImportResult['warnings'] = [];
    let successCount = 0;
    let totalReceiptAmount = 0;

    try {
      for (let i = 0; i < receipts.length; i++) {
        const receipt = receipts[i];
        
        // Required field validation
        if (!receipt.receipt_number) {
          errors.push({
            row: i + 1,
            field: 'receipt_number',
            message: 'Receipt number is required',
            data: receipt
          });
          continue;
        }

        if (!receipt.receipt_date) {
          errors.push({
            row: i + 1,
            field: 'receipt_date',
            message: 'Receipt date is required',
            data: receipt
          });
          continue;
        }

        if (receipt.amount <= 0) {
          errors.push({
            row: i + 1,
            field: 'amount',
            message: 'Amount must be greater than 0',
            data: receipt
          });
          continue;
        }

        // Get customer ID
        let customerId: string | null = null;
        if (receipt.customer_name) {
          const { data: customer } = await this.supabase
            .from('customers')
            .select('id')
            .eq('company_id', config.companyId)
            .eq('name', receipt.customer_name)
            .single();

          if (customer) {
            customerId = customer.id;
          } else {
            warnings.push({
              row: i + 1,
              message: `Customer ${receipt.customer_name} not found`
            });
          }
        }

        // Insert receipt
        const { data: insertedReceipt, error: receiptError } = await this.supabase
          .from('receipts')
          .insert({
            company_id: config.companyId,
            receipt_number: receipt.receipt_number,
            receipt_date: receipt.receipt_date,
            customer_id: customerId,
            amount: receipt.amount,
            payment_method: receipt.payment_method,
            reference_number: receipt.reference_number,
            notes: receipt.notes,
            created_by: config.userId,
            created_at: receipt.receipt_date // Preserve original date
          })
          .select()
          .single();

        if (receiptError) {
          errors.push({
            row: i + 1,
            message: receiptError.message,
            data: receipt
          });
          continue;
        }

        // Match receipts to invoices if provided
        if (receipt.invoice_numbers && receipt.invoice_numbers.length > 0) {
          for (const invoiceNumber of receipt.invoice_numbers) {
            const { data: invoice } = await this.supabase
              .from('invoices')
              .select('id')
              .eq('company_id', config.companyId)
              .eq('invoice_number', invoiceNumber)
              .single();

            if (invoice) {
              await this.supabase
                .from('receipt_allocations')
                .insert({
                  receipt_id: insertedReceipt.id,
                  invoice_id: invoice.id,
                  amount: receipt.amount / receipt.invoice_numbers.length // Split evenly
                });
            } else {
              warnings.push({
                row: i + 1,
                message: `Invoice ${invoiceNumber} not found for receipt matching`
              });
            }
          }
        }

        successCount++;
        totalReceiptAmount += receipt.amount;
        
        // Log to staging
        await this.logToStaging(config.projectId, 'historical_receipt', receipt, 'imported');
      }

      return {
        success: errors.length === 0,
        totalRecords: receipts.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: {
          receipts: successCount,
          totalReceiptAmount
        }
      };
    } catch (error: any) {
      throw new Error(`Receipt import failed: ${error.message}`);
    }
  }

  /**
   * Import historical payments
   */
  async importPayments(
    config: HistoricalTransactionsImportConfig,
    payments: PaymentImportData[]
  ): Promise<HistoricalTransactionsImportResult> {
    const errors: HistoricalTransactionsImportResult['errors'] = [];
    const warnings: HistoricalTransactionsImportResult['warnings'] = [];
    let successCount = 0;
    let totalPaymentAmount = 0;

    try {
      for (let i = 0; i < payments.length; i++) {
        const payment = payments[i];
        
        // Required field validation
        if (!payment.payment_number) {
          errors.push({
            row: i + 1,
            field: 'payment_number',
            message: 'Payment number is required',
            data: payment
          });
          continue;
        }

        if (!payment.payment_date) {
          errors.push({
            row: i + 1,
            field: 'payment_date',
            message: 'Payment date is required',
            data: payment
          });
          continue;
        }

        if (payment.amount <= 0) {
          errors.push({
            row: i + 1,
            field: 'amount',
            message: 'Amount must be greater than 0',
            data: payment
          });
          continue;
        }

        // Get supplier ID
        let supplierId: string | null = null;
        if (payment.supplier_name) {
          const { data: supplier } = await this.supabase
            .from('suppliers')
            .select('id')
            .eq('company_id', config.companyId)
            .eq('name', payment.supplier_name)
            .single();

          if (supplier) {
            supplierId = supplier.id;
          } else {
            warnings.push({
              row: i + 1,
              message: `Supplier ${payment.supplier_name} not found`
            });
          }
        }

        // Insert payment
        const { error: paymentError } = await this.supabase
          .from('payments')
          .insert({
            company_id: config.companyId,
            payment_number: payment.payment_number,
            payment_date: payment.payment_date,
            supplier_id: supplierId,
            amount: payment.amount,
            payment_method: payment.payment_method,
            reference_number: payment.reference_number,
            notes: payment.notes,
            created_by: config.userId,
            created_at: payment.payment_date // Preserve original date
          });

        if (paymentError) {
          errors.push({
            row: i + 1,
            message: paymentError.message,
            data: payment
          });
          continue;
        }

        successCount++;
        totalPaymentAmount += payment.amount;
        
        // Log to staging
        await this.logToStaging(config.projectId, 'historical_payment', payment, 'imported');
      }

      return {
        success: errors.length === 0,
        totalRecords: payments.length,
        successfulRecords: successCount,
        failedRecords: errors.length,
        errors,
        warnings,
        summary: {
          payments: successCount,
          totalPaymentAmount
        }
      };
    } catch (error: any) {
      throw new Error(`Payment import failed: ${error.message}`);
    }
  }

  /**
   * Import all historical transactions
   */
  async importAllHistoricalTransactions(
    config: HistoricalTransactionsImportConfig,
    data: {
      invoices?: InvoiceImportData[];
      receipts?: ReceiptImportData[];
      payments?: PaymentImportData[];
    }
  ): Promise<HistoricalTransactionsImportResult> {
    const allErrors: HistoricalTransactionsImportResult['errors'] = [];
    const allWarnings: HistoricalTransactionsImportResult['warnings'] = [];
    const summary: HistoricalTransactionsImportResult['summary'] = {};
    let totalRecords = 0;
    let successfulRecords = 0;

    try {
      // Update project status
      await this.updateProjectStatus(config.projectId, 'importing_transactions');

      // Import invoices first (so receipts can match to them)
      if (config.includeInvoices && data.invoices) {
        const result = await this.importInvoices(config, data.invoices);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.invoices = result.summary.invoices;
        summary.totalInvoiceAmount = result.summary.totalInvoiceAmount;
      }

      // Import receipts
      if (config.includeReceipts && data.receipts) {
        const result = await this.importReceipts(config, data.receipts);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.receipts = result.summary.receipts;
        summary.totalReceiptAmount = result.summary.totalReceiptAmount;
      }

      // Import payments
      if (config.includePayments && data.payments) {
        const result = await this.importPayments(config, data.payments);
        allErrors.push(...result.errors);
        allWarnings.push(...result.warnings);
        totalRecords += result.totalRecords;
        successfulRecords += result.successfulRecords;
        summary.payments = result.summary.payments;
        summary.totalPaymentAmount = result.summary.totalPaymentAmount;
      }

      // Update project status
      const finalStatus = allErrors.length === 0 ? 'transactions_imported' : 'transactions_import_failed';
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
      await this.updateProjectStatus(config.projectId, 'transactions_import_failed');
      throw new Error(`Historical transactions import failed: ${error.message}`);
    }
  }

  /**
   * Helper: Classify GST invoice type
   */
  private classifyGSTInvoice(invoice: InvoiceImportData): string {
    if (invoice.invoice_type === 'B2B') {
      if (invoice.customer_gstin) {
        return 'B2B_REGULAR';
      } else {
        return 'B2B_UNREGISTERED';
      }
    } else {
      if (invoice.total_amount > 250000) {
        return 'B2C_LARGE';
      } else {
        return 'B2C_SMALL';
      }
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
}

export const historicalTransactionsImporter = new HistoricalTransactionsImporter();
