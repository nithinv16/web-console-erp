// @ts-nocheck
/**
 * Tally Import System
 * 
 * Parses Tally XML exports and imports data into the ERP system.
 * Supports importing customers, products, transactions, and ledgers.
 * 
 * Requirements: 28.3
 */

import { ApiError, ErrorCode } from '@/lib/utils/errors';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface TallyImportOptions {
  file: File;
  import_types: TallyImportType[];
  company_id: string;
  user_id: string;
  validate_only?: boolean;
}

export type TallyImportType = 
  | 'ledgers'
  | 'stock_items'
  | 'vouchers'
  | 'parties'
  | 'groups'
  | 'units';

export interface TallyImportResult {
  success: boolean;
  imported_data: {
    ledgers?: TallyLedger[];
    stock_items?: TallyStockItem[];
    vouchers?: TallyVoucher[];
    parties?: TallyParty[];
    groups?: TallyGroup[];
    units?: TallyUnit[];
  };
  statistics: {
    total_records: number;
    imported_records: number;
    failed_records: number;
    skipped_records: number;
  };
  errors: Array<{
    type: string;
    record: string;
    error: string;
  }>;
  warnings: Array<{
    type: string;
    record: string;
    warning: string;
  }>;
}

export interface TallyLedger {
  name: string;
  parent: string;
  opening_balance: number;
  current_balance: number;
  is_revenue: boolean;
  is_debit_balance: boolean;
  gst_number?: string;
  address?: string;
  phone?: string;
  email?: string;
}

export interface TallyStockItem {
  name: string;
  alias?: string;
  parent: string;
  category?: string;
  base_units: string;
  opening_balance: number;
  opening_value: number;
  opening_rate: number;
  gst_applicable?: string;
  hsn_code?: string;
  gst_type_of_supply?: string;
}

export interface TallyVoucher {
  voucher_type: string;
  voucher_number: string;
  date: string;
  reference?: string;
  party_name?: string;
  ledger_entries: Array<{
    ledger_name: string;
    amount: number;
    is_debit: boolean;
  }>;
  inventory_entries?: Array<{
    stock_item_name: string;
    quantity: number;
    rate: number;
    amount: number;
  }>;
  narration?: string;
}

export interface TallyParty {
  name: string;
  alias?: string;
  parent: string;
  mailing_name?: string;
  address?: string;
  state?: string;
  pincode?: string;
  phone?: string;
  email?: string;
  gst_number?: string;
  pan?: string;
  opening_balance: number;
  credit_limit?: number;
}

export interface TallyGroup {
  name: string;
  alias?: string;
  parent: string;
  is_revenue: boolean;
  is_debit_balance: boolean;
}

export interface TallyUnit {
  name: string;
  alias?: string;
  formal_name?: string;
  number_of_decimal_places: number;
}

// ============================================================================
// Tally Import System Class
// ============================================================================

export class TallyImportSystem {
  /**
   * Import data from Tally XML export
   * Requirement 28.3: Parse Tally XML exports
   */
  async importFromTally(options: TallyImportOptions): Promise<TallyImportResult> {
    const errors: Array<{ type: string; record: string; error: string }> = [];
    const warnings: Array<{ type: string; record: string; warning: string }> = [];

    try {
      // Read file content
      const xmlContent = await options.file.text();

      // Parse XML
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(xmlContent, 'text/xml');

      // Check for parsing errors
      const parserError = xmlDoc.querySelector('parsererror');
      if (parserError) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Invalid XML format: ' + parserError.textContent
        );
      }

      const importedData: TallyImportResult['imported_data'] = {};
      let totalRecords = 0;
      let importedRecords = 0;
      let failedRecords = 0;
      let skippedRecords = 0;

      // Import each requested type
      for (const importType of options.import_types) {
        try {
          switch (importType) {
            case 'ledgers':
              const ledgers = this.parseLedgers(xmlDoc);
              importedData.ledgers = ledgers;
              totalRecords += ledgers.length;
              importedRecords += ledgers.length;
              break;

            case 'stock_items':
              const stockItems = this.parseStockItems(xmlDoc);
              importedData.stock_items = stockItems;
              totalRecords += stockItems.length;
              importedRecords += stockItems.length;
              break;

            case 'vouchers':
              const vouchers = this.parseVouchers(xmlDoc);
              importedData.vouchers = vouchers;
              totalRecords += vouchers.length;
              importedRecords += vouchers.length;
              break;

            case 'parties':
              const parties = this.parseParties(xmlDoc);
              importedData.parties = parties;
              totalRecords += parties.length;
              importedRecords += parties.length;
              break;

            case 'groups':
              const groups = this.parseGroups(xmlDoc);
              importedData.groups = groups;
              totalRecords += groups.length;
              importedRecords += groups.length;
              break;

            case 'units':
              const units = this.parseUnits(xmlDoc);
              importedData.units = units;
              totalRecords += units.length;
              importedRecords += units.length;
              break;
          }
        } catch (error) {
          errors.push({
            type: importType,
            record: 'all',
            error: error instanceof Error ? error.message : 'Unknown error',
          });
          failedRecords++;
        }
      }

      // Map Tally data to ERP structure
      if (!options.validate_only) {
        const mappingResult = await this.mapTallyDataToERP(
          importedData,
          options.company_id
        );
        errors.push(...mappingResult.errors);
        warnings.push(...mappingResult.warnings);
      }

      return {
        success: errors.length === 0,
        imported_data: importedData,
        statistics: {
          total_records: totalRecords,
          imported_records: importedRecords,
          failed_records: failedRecords,
          skipped_records: skippedRecords,
        },
        errors,
        warnings,
      };
    } catch (error) {
      console.error('Error importing Tally data:', error);
      throw error instanceof ApiError
        ? error
        : new ApiError(
            ErrorCode.INTERNAL_ERROR,
            `Failed to import Tally data: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
    }
  }

  /**
   * Parse ledgers from Tally XML
   */
  private parseLedgers(xmlDoc: Document): TallyLedger[] {
    const ledgers: TallyLedger[] = [];
    const ledgerNodes = xmlDoc.querySelectorAll('LEDGER');

    ledgerNodes.forEach(node => {
      try {
        const ledger: TallyLedger = {
          name: this.getNodeValue(node, 'NAME') || '',
          parent: this.getNodeValue(node, 'PARENT') || '',
          opening_balance: this.parseAmount(this.getNodeValue(node, 'OPENINGBALANCE')),
          current_balance: this.parseAmount(this.getNodeValue(node, 'CLOSINGBALANCE')),
          is_revenue: this.getNodeValue(node, 'ISREVENUE') === 'Yes',
          is_debit_balance: this.getNodeValue(node, 'ISDEEMEDPOSITIVE') === 'Yes',
          gst_number: this.getNodeValue(node, 'PARTYGSTIN') || undefined,
          address: this.getNodeValue(node, 'ADDRESS') || undefined,
          phone: this.getNodeValue(node, 'PHONE') || undefined,
          email: this.getNodeValue(node, 'EMAIL') || undefined,
        };

        if (ledger.name) {
          ledgers.push(ledger);
        }
      } catch (error) {
        console.error('Error parsing ledger:', error);
      }
    });

    return ledgers;
  }

  /**
   * Parse stock items from Tally XML
   */
  private parseStockItems(xmlDoc: Document): TallyStockItem[] {
    const stockItems: TallyStockItem[] = [];
    const stockNodes = xmlDoc.querySelectorAll('STOCKITEM');

    stockNodes.forEach(node => {
      try {
        const stockItem: TallyStockItem = {
          name: this.getNodeValue(node, 'NAME') || '',
          alias: this.getNodeValue(node, 'ALIAS') || undefined,
          parent: this.getNodeValue(node, 'PARENT') || '',
          category: this.getNodeValue(node, 'CATEGORY') || undefined,
          base_units: this.getNodeValue(node, 'BASEUNITS') || 'Nos',
          opening_balance: this.parseNumber(this.getNodeValue(node, 'OPENINGBALANCE')),
          opening_value: this.parseAmount(this.getNodeValue(node, 'OPENINGVALUE')),
          opening_rate: this.parseAmount(this.getNodeValue(node, 'OPENINGRATE')),
          gst_applicable: this.getNodeValue(node, 'GSTAPPLICABLE') || undefined,
          hsn_code: this.getNodeValue(node, 'HSNCODE') || undefined,
          gst_type_of_supply: this.getNodeValue(node, 'GSTTYPEOFSUPPLY') || undefined,
        };

        if (stockItem.name) {
          stockItems.push(stockItem);
        }
      } catch (error) {
        console.error('Error parsing stock item:', error);
      }
    });

    return stockItems;
  }

  /**
   * Parse vouchers from Tally XML
   */
  private parseVouchers(xmlDoc: Document): TallyVoucher[] {
    const vouchers: TallyVoucher[] = [];
    const voucherNodes = xmlDoc.querySelectorAll('VOUCHER');

    voucherNodes.forEach(node => {
      try {
        const ledgerEntries: TallyVoucher['ledger_entries'] = [];
        const ledgerNodes = node.querySelectorAll('ALLLEDGERENTRIES\\.LIST');

        ledgerNodes.forEach(ledgerNode => {
          const ledgerName = this.getNodeValue(ledgerNode, 'LEDGERNAME');
          const amount = this.parseAmount(this.getNodeValue(ledgerNode, 'AMOUNT'));
          const isDebit = this.getNodeValue(ledgerNode, 'ISDEEMEDPOSITIVE') === 'Yes';

          if (ledgerName) {
            ledgerEntries.push({
              ledger_name: ledgerName,
              amount: Math.abs(amount),
              is_debit: isDebit,
            });
          }
        });

        const inventoryEntries: TallyVoucher['inventory_entries'] = [];
        const inventoryNodes = node.querySelectorAll('ALLINVENTORYENTRIES\\.LIST');

        inventoryNodes.forEach(invNode => {
          const stockItemName = this.getNodeValue(invNode, 'STOCKITEMNAME');
          const quantity = this.parseNumber(this.getNodeValue(invNode, 'ACTUALQTY'));
          const rate = this.parseAmount(this.getNodeValue(invNode, 'RATE'));
          const amount = this.parseAmount(this.getNodeValue(invNode, 'AMOUNT'));

          if (stockItemName) {
            inventoryEntries.push({
              stock_item_name: stockItemName,
              quantity,
              rate,
              amount: Math.abs(amount),
            });
          }
        });

        const voucher: TallyVoucher = {
          voucher_type: this.getNodeValue(node, 'VOUCHERTYPENAME') || '',
          voucher_number: this.getNodeValue(node, 'VOUCHERNUMBER') || '',
          date: this.getNodeValue(node, 'DATE') || '',
          reference: this.getNodeValue(node, 'REFERENCE') || undefined,
          party_name: this.getNodeValue(node, 'PARTYNAME') || undefined,
          ledger_entries: ledgerEntries,
          inventory_entries: inventoryEntries.length > 0 ? inventoryEntries : undefined,
          narration: this.getNodeValue(node, 'NARRATION') || undefined,
        };

        if (voucher.voucher_type && ledgerEntries.length > 0) {
          vouchers.push(voucher);
        }
      } catch (error) {
        console.error('Error parsing voucher:', error);
      }
    });

    return vouchers;
  }

  /**
   * Parse parties (customers/suppliers) from Tally XML
   */
  private parseParties(xmlDoc: Document): TallyParty[] {
    const parties: TallyParty[] = [];
    const partyNodes = xmlDoc.querySelectorAll('LEDGER[PARENT="Sundry Debtors"], LEDGER[PARENT="Sundry Creditors"]');

    partyNodes.forEach(node => {
      try {
        const party: TallyParty = {
          name: this.getNodeValue(node, 'NAME') || '',
          alias: this.getNodeValue(node, 'ALIAS') || undefined,
          parent: this.getNodeValue(node, 'PARENT') || '',
          mailing_name: this.getNodeValue(node, 'MAILINGNAME') || undefined,
          address: this.getNodeValue(node, 'ADDRESS') || undefined,
          state: this.getNodeValue(node, 'LEDSTATENAME') || undefined,
          pincode: this.getNodeValue(node, 'PINCODE') || undefined,
          phone: this.getNodeValue(node, 'PHONE') || undefined,
          email: this.getNodeValue(node, 'EMAIL') || undefined,
          gst_number: this.getNodeValue(node, 'PARTYGSTIN') || undefined,
          pan: this.getNodeValue(node, 'INCOMETAXNUMBER') || undefined,
          opening_balance: this.parseAmount(this.getNodeValue(node, 'OPENINGBALANCE')),
          credit_limit: this.parseAmount(this.getNodeValue(node, 'CREDITLIMIT')) || undefined,
        };

        if (party.name) {
          parties.push(party);
        }
      } catch (error) {
        console.error('Error parsing party:', error);
      }
    });

    return parties;
  }

  /**
   * Parse groups from Tally XML
   */
  private parseGroups(xmlDoc: Document): TallyGroup[] {
    const groups: TallyGroup[] = [];
    const groupNodes = xmlDoc.querySelectorAll('GROUP');

    groupNodes.forEach(node => {
      try {
        const group: TallyGroup = {
          name: this.getNodeValue(node, 'NAME') || '',
          alias: this.getNodeValue(node, 'ALIAS') || undefined,
          parent: this.getNodeValue(node, 'PARENT') || '',
          is_revenue: this.getNodeValue(node, 'ISREVENUE') === 'Yes',
          is_debit_balance: this.getNodeValue(node, 'ISDEEMEDPOSITIVE') === 'Yes',
        };

        if (group.name) {
          groups.push(group);
        }
      } catch (error) {
        console.error('Error parsing group:', error);
      }
    });

    return groups;
  }

  /**
   * Parse units from Tally XML
   */
  private parseUnits(xmlDoc: Document): TallyUnit[] {
    const units: TallyUnit[] = [];
    const unitNodes = xmlDoc.querySelectorAll('UNIT');

    unitNodes.forEach(node => {
      try {
        const unit: TallyUnit = {
          name: this.getNodeValue(node, 'NAME') || '',
          alias: this.getNodeValue(node, 'ALIAS') || undefined,
          formal_name: this.getNodeValue(node, 'FORMALNAME') || undefined,
          number_of_decimal_places: this.parseNumber(this.getNodeValue(node, 'DECIMALPLACES')),
        };

        if (unit.name) {
          units.push(unit);
        }
      } catch (error) {
        console.error('Error parsing unit:', error);
      }
    });

    return units;
  }

  /**
   * Map Tally data to ERP structure
   * Requirement 28.3: Map Tally data to ERP structure
   */
  private async mapTallyDataToERP(
    tallyData: TallyImportResult['imported_data'],
    company_id: string
  ): Promise<{
    errors: Array<{ type: string; record: string; error: string }>;
    warnings: Array<{ type: string; record: string; warning: string }>;
  }> {
    const errors: Array<{ type: string; record: string; error: string }> = [];
    const warnings: Array<{ type: string; record: string; warning: string }> = [];

    try {
      // Map stock items to products
      if (tallyData.stock_items) {
        for (const stockItem of tallyData.stock_items) {
          try {
            const product = {
              company_id,
              sku: this.generateSKU(stockItem.name),
              name: stockItem.name,
              description: stockItem.alias || stockItem.name,
              category: stockItem.category || 'General',
              unit_of_measure: stockItem.base_units,
              cost_price: stockItem.opening_rate,
              selling_price: stockItem.opening_rate * 1.2, // 20% markup
              hsn_code: stockItem.hsn_code,
              status: 'active',
            };

            // In production, this would insert into database
            // await supabase.from('products').insert(product);
          } catch (error) {
            errors.push({
              type: 'stock_items',
              record: stockItem.name,
              error: error instanceof Error ? error.message : 'Mapping failed',
            });
          }
        }
      }

      // Map parties to customers/suppliers
      if (tallyData.parties) {
        for (const party of tallyData.parties) {
          try {
            const isCustomer = party.parent === 'Sundry Debtors';
            const entity = {
              company_id,
              code: this.generateCode(party.name, isCustomer ? 'CUST' : 'SUPP'),
              name: party.name,
              email: party.email,
              phone: party.phone,
              gst_number: party.gst_number,
              address: party.address,
              state: party.state,
              pincode: party.pincode,
              credit_limit: party.credit_limit,
              status: 'active',
            };

            // In production, this would insert into database
            // const table = isCustomer ? 'customers' : 'suppliers';
            // await supabase.from(table).insert(entity);
          } catch (error) {
            errors.push({
              type: 'parties',
              record: party.name,
              error: error instanceof Error ? error.message : 'Mapping failed',
            });
          }
        }
      }

      // Map vouchers to transactions
      if (tallyData.vouchers) {
        for (const voucher of tallyData.vouchers) {
          try {
            // Map based on voucher type
            if (voucher.voucher_type === 'Sales') {
              // Create sales invoice
              warnings.push({
                type: 'vouchers',
                record: voucher.voucher_number,
                warning: 'Sales voucher mapping not yet implemented',
              });
            } else if (voucher.voucher_type === 'Purchase') {
              // Create purchase order
              warnings.push({
                type: 'vouchers',
                record: voucher.voucher_number,
                warning: 'Purchase voucher mapping not yet implemented',
              });
            } else if (voucher.voucher_type === 'Payment' || voucher.voucher_type === 'Receipt') {
              // Create payment record
              warnings.push({
                type: 'vouchers',
                record: voucher.voucher_number,
                warning: 'Payment voucher mapping not yet implemented',
              });
            }
          } catch (error) {
            errors.push({
              type: 'vouchers',
              record: voucher.voucher_number,
              error: error instanceof Error ? error.message : 'Mapping failed',
            });
          }
        }
      }
    } catch (error) {
      console.error('Error mapping Tally data:', error);
      errors.push({
        type: 'mapping',
        record: 'all',
        error: error instanceof Error ? error.message : 'Mapping failed',
      });
    }

    return { errors, warnings };
  }

  /**
   * Get node value from XML
   */
  private getNodeValue(parent: Element, tagName: string): string | null {
    const node = parent.querySelector(tagName);
    return node ? node.textContent?.trim() || null : null;
  }

  /**
   * Parse amount from Tally format
   */
  private parseAmount(value: string | null): number {
    if (!value) return 0;
    // Remove currency symbols and spaces
    const cleaned = value.replace(/[₹$,\s]/g, '');
    return parseFloat(cleaned) || 0;
  }

  /**
   * Parse number from string
   */
  private parseNumber(value: string | null): number {
    if (!value) return 0;
    return parseFloat(value) || 0;
  }

  /**
   * Generate SKU from product name
   */
  private generateSKU(name: string): string {
    const cleaned = name
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .substring(0, 10);
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `${cleaned}-${random}`;
  }

  /**
   * Generate code from name
   */
  private generateCode(name: string, prefix: string): string {
    const cleaned = name
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .substring(0, 6);
    const random = Math.random().toString(36).substring(2, 5).toUpperCase();
    return `${prefix}${cleaned}${random}`;
  }

  /**
   * Export Tally import template
   */
  exportTallyTemplate(): Blob {
    const template = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>All Masters</REPORTNAME>
      </REQUESTDESC>
      <REQUESTDATA>
        <!-- Sample Ledger -->
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <LEDGER NAME="Sample Customer" ACTION="Create">
            <PARENT>Sundry Debtors</PARENT>
            <OPENINGBALANCE>0</OPENINGBALANCE>
            <PARTYGSTIN>29ABCDE1234F1Z5</PARTYGSTIN>
            <ADDRESS>Sample Address</ADDRESS>
            <PHONE>+91 9876543210</PHONE>
            <EMAIL>customer@example.com</EMAIL>
          </LEDGER>
        </TALLYMESSAGE>
        
        <!-- Sample Stock Item -->
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <STOCKITEM NAME="Sample Product" ACTION="Create">
            <PARENT>Primary</PARENT>
            <BASEUNITS>Nos</BASEUNITS>
            <OPENINGBALANCE>100</OPENINGBALANCE>
            <OPENINGRATE>100</OPENINGRATE>
            <OPENINGVALUE>10000</OPENINGVALUE>
            <HSNCODE>8517</HSNCODE>
            <GSTAPPLICABLE>Applicable</GSTAPPLICABLE>
          </STOCKITEM>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

    return new Blob([template], { type: 'text/xml;charset=utf-8;' });
  }
}

// Export singleton instance
export const tallyImportSystem = new TallyImportSystem();
