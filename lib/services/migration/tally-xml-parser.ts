// @ts-nocheck
/**
 * Tally XML Parser
 * 
 * Automates parsing of Tally DayBook/XML exports and maps them to invoice/ledger structures.
 * Handles TDL customizations and provides validation.
 * 
 * Requirements: 13.3
 */

import { XMLParser } from 'fast-xml-parser';

export interface TallyVoucher {
  voucherType: string;
  voucherNumber: string;
  date: Date;
  narration: string;
  ledgerEntries: TallyLedgerEntry[];
  inventoryEntries?: TallyInventoryEntry[];
  reference?: string;
  guid?: string;
}

export interface TallyLedgerEntry {
  ledgerName: string;
  amount: number;
  isDebit: boolean;
  billAllocations?: TallyBillAllocation[];
}

export interface TallyInventoryEntry {
  stockItemName: string;
  quantity: number;
  rate: number;
  amount: number;
  godownName?: string;
  batchAllocations?: TallyBatchAllocation[];
}

export interface TallyBillAllocation {
  billName: string;
  amount: number;
  billType: 'New Ref' | 'Agst Ref' | 'On Account';
}

export interface TallyBatchAllocation {
  batchName: string;
  quantity: number;
  godownName?: string;
  manufacturingDate?: Date;
  expiryDate?: Date;
}

export interface TallyLedger {
  name: string;
  parent: string;
  openingBalance: number;
  isDebit: boolean;
  address?: string;
  gstin?: string;
  pan?: string;
  email?: string;
  phone?: string;
}

export interface TallyStockItem {
  name: string;
  parent: string;
  baseUnits: string;
  openingBalance: number;
  openingRate: number;
  openingValue: number;
  gstApplicable?: string;
  hsnCode?: string;
  taxability?: string;
}

export interface TallyCompany {
  name: string;
  address: string;
  gstin?: string;
  pan?: string;
  financialYearFrom: Date;
  booksBeginningFrom: Date;
}

export interface TallyParseResult {
  company?: TallyCompany;
  ledgers: TallyLedger[];
  stockItems: TallyStockItem[];
  vouchers: TallyVoucher[];
  errors: TallyParseError[];
  warnings: string[];
}

export interface TallyParseError {
  type: 'INVALID_XML' | 'MISSING_FIELD' | 'INVALID_DATE' | 'INVALID_AMOUNT' | 'UNKNOWN_VOUCHER_TYPE';
  message: string;
  context?: any;
  lineNumber?: number;
}

export class TallyXMLParser {
  private xmlParser: XMLParser;

  constructor() {
    this.xmlParser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      parseAttributeValue: true,
      trimValues: true,
    });
  }

  /**
   * Parse Tally XML export file
   */
  async parseXML(xmlContent: string): Promise<TallyParseResult> {
    const result: TallyParseResult = {
      ledgers: [],
      stockItems: [],
      vouchers: [],
      errors: [],
      warnings: [],
    };

    try {
      const parsed = this.xmlParser.parse(xmlContent);

      // Handle different Tally XML formats
      const envelope = parsed.ENVELOPE || parsed.envelope;
      if (!envelope) {
        result.errors.push({
          type: 'INVALID_XML',
          message: 'Invalid Tally XML format: Missing ENVELOPE tag',
        });
        return result;
      }

      // Parse company information
      if (envelope.HEADER || envelope.header) {
        result.company = this.parseCompanyInfo(envelope.HEADER || envelope.header);
      }

      // Parse body content
      const body = envelope.BODY || envelope.body;
      if (body) {
        // Parse masters (ledgers, stock items)
        if (body.IMPORTDATA || body.importdata) {
          const importData = body.IMPORTDATA || body.importdata;
          this.parseMasters(importData, result);
        }

        // Parse vouchers (transactions)
        if (body.DATA || body.data) {
          const data = body.DATA || body.data;
          this.parseVouchers(data, result);
        }
      }

      // Validate parsed data
      this.validateParsedData(result);

    } catch (error) {
      result.errors.push({
        type: 'INVALID_XML',
        message: `Failed to parse XML: ${error instanceof Error ? error.message : 'Unknown error'}`,
        context: error,
      });
    }

    return result;
  }

  /**
   * Parse company information from header
   */
  private parseCompanyInfo(header: any): TallyCompany | undefined {
    try {
      const tallyRequest = header.TALLYREQUEST || header.tallyrequest;
      if (!tallyRequest) return undefined;

      return {
        name: this.extractText(tallyRequest.COMPANYNAME || tallyRequest.companyname) || 'Unknown Company',
        address: this.extractText(tallyRequest.ADDRESS || tallyRequest.address) || '',
        gstin: this.extractText(tallyRequest.GSTIN || tallyRequest.gstin),
        pan: this.extractText(tallyRequest.PAN || tallyRequest.pan),
        financialYearFrom: this.parseDate(tallyRequest.SVCURRENTCOMPANY?.['@_FYFROM']) || new Date(),
        booksBeginningFrom: this.parseDate(tallyRequest.SVCURRENTCOMPANY?.['@_BOOKSFROM']) || new Date(),
      };
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Parse master data (ledgers and stock items)
   */
  private parseMasters(importData: any, result: TallyParseResult): void {
    const requestData = importData.REQUESTDATA || importData.requestdata;
    if (!requestData) return;

    // Parse ledgers
    const tallymessages = requestData.TALLYMESSAGE || requestData.tallymessage;
    if (tallymessages) {
      const messages = Array.isArray(tallymessages) ? tallymessages : [tallymessages];
      
      for (const message of messages) {
        const ledger = message.LEDGER || message.ledger;
        if (ledger) {
          try {
            result.ledgers.push(this.parseLedger(ledger));
          } catch (error) {
            result.errors.push({
              type: 'MISSING_FIELD',
              message: `Failed to parse ledger: ${error instanceof Error ? error.message : 'Unknown error'}`,
              context: ledger,
            });
          }
        }

        const stockItem = message.STOCKITEM || message.stockitem;
        if (stockItem) {
          try {
            result.stockItems.push(this.parseStockItem(stockItem));
          } catch (error) {
            result.errors.push({
              type: 'MISSING_FIELD',
              message: `Failed to parse stock item: ${error instanceof Error ? error.message : 'Unknown error'}`,
              context: stockItem,
            });
          }
        }
      }
    }
  }

  /**
   * Parse ledger master
   */
  private parseLedger(ledger: any): TallyLedger {
    const name = this.extractText(ledger.NAME || ledger.name);
    if (!name) {
      throw new Error('Ledger name is required');
    }

    const openingBalance = this.parseAmount(ledger.OPENINGBALANCE || ledger.openingbalance) || 0;
    const isDebit = (ledger.ISDEEMEDPOSITIVE || ledger.isdeemedpositive) === 'Yes';

    return {
      name,
      parent: this.extractText(ledger.PARENT || ledger.parent) || 'Primary',
      openingBalance: Math.abs(openingBalance),
      isDebit: openingBalance >= 0 ? isDebit : !isDebit,
      address: this.extractText(ledger.ADDRESS || ledger.address),
      gstin: this.extractText(ledger.GSTIN || ledger.gstin || ledger.PARTYGSTIN || ledger.partygstin),
      pan: this.extractText(ledger.INCOMETAXNUMBER || ledger.incometaxnumber),
      email: this.extractText(ledger.EMAIL || ledger.email),
      phone: this.extractText(ledger.PHONE || ledger.phone || ledger.MOBILE || ledger.mobile),
    };
  }

  /**
   * Parse stock item master
   */
  private parseStockItem(stockItem: any): TallyStockItem {
    const name = this.extractText(stockItem.NAME || stockItem.name);
    if (!name) {
      throw new Error('Stock item name is required');
    }

    return {
      name,
      parent: this.extractText(stockItem.PARENT || stockItem.parent) || 'Primary',
      baseUnits: this.extractText(stockItem.BASEUNITS || stockItem.baseunits) || 'Nos',
      openingBalance: this.parseAmount(stockItem.OPENINGBALANCE || stockItem.openingbalance) || 0,
      openingRate: this.parseAmount(stockItem.OPENINGRATE || stockItem.openingrate) || 0,
      openingValue: this.parseAmount(stockItem.OPENINGVALUE || stockItem.openingvalue) || 0,
      gstApplicable: this.extractText(stockItem.GSTAPPLICABLE || stockItem.gstapplicable),
      hsnCode: this.extractText(stockItem.HSNCODE || stockItem.hsncode),
      taxability: this.extractText(stockItem.TAXABILITY || stockItem.taxability),
    };
  }

  /**
   * Parse vouchers (transactions)
   */
  private parseVouchers(data: any, result: TallyParseResult): void {
    const tallymessages = data.TALLYMESSAGE || data.tallymessage;
    if (!tallymessages) return;

    const messages = Array.isArray(tallymessages) ? tallymessages : [tallymessages];

    for (const message of messages) {
      const voucher = message.VOUCHER || message.voucher;
      if (voucher) {
        try {
          result.vouchers.push(this.parseVoucher(voucher));
        } catch (error) {
          result.errors.push({
            type: 'MISSING_FIELD',
            message: `Failed to parse voucher: ${error instanceof Error ? error.message : 'Unknown error'}`,
            context: voucher,
          });
        }
      }
    }
  }

  /**
   * Parse individual voucher
   */
  private parseVoucher(voucher: any): TallyVoucher {
    const voucherType = this.extractText(voucher.VOUCHERTYPENAME || voucher.vouchertypename);
    if (!voucherType) {
      throw new Error('Voucher type is required');
    }

    const date = this.parseDate(voucher.DATE || voucher.date);
    if (!date) {
      throw new Error('Voucher date is required');
    }

    const ledgerEntries: TallyLedgerEntry[] = [];
    const allLedgerEntries = voucher['ALLLEDGERENTRIES.LIST'] || voucher['allledgerentries.list'];
    
    if (allLedgerEntries) {
      const entries = Array.isArray(allLedgerEntries) ? allLedgerEntries : [allLedgerEntries];
      for (const entry of entries) {
        ledgerEntries.push(this.parseLedgerEntry(entry));
      }
    }

    const inventoryEntries: TallyInventoryEntry[] = [];
    const allInventoryEntries = voucher['ALLINVENTORYENTRIES.LIST'] || voucher['allinventoryentries.list'];
    
    if (allInventoryEntries) {
      const entries = Array.isArray(allInventoryEntries) ? allInventoryEntries : [allInventoryEntries];
      for (const entry of entries) {
        inventoryEntries.push(this.parseInventoryEntry(entry));
      }
    }

    return {
      voucherType,
      voucherNumber: this.extractText(voucher.VOUCHERNUMBER || voucher.vouchernumber) || '',
      date,
      narration: this.extractText(voucher.NARRATION || voucher.narration) || '',
      ledgerEntries,
      inventoryEntries: inventoryEntries.length > 0 ? inventoryEntries : undefined,
      reference: this.extractText(voucher.REFERENCE || voucher.reference),
      guid: this.extractText(voucher.GUID || voucher.guid),
    };
  }

  /**
   * Parse ledger entry
   */
  private parseLedgerEntry(entry: any): TallyLedgerEntry {
    const ledgerName = this.extractText(entry.LEDGERNAME || entry.ledgername);
    if (!ledgerName) {
      throw new Error('Ledger name is required in entry');
    }

    const amount = this.parseAmount(entry.AMOUNT || entry.amount) || 0;
    const isDebit = amount < 0;

    const billAllocations: TallyBillAllocation[] = [];
    const billAllocList = entry['BILLALLOCATIONS.LIST'] || entry['billallocations.list'];
    
    if (billAllocList) {
      const allocations = Array.isArray(billAllocList) ? billAllocList : [billAllocList];
      for (const alloc of allocations) {
        const billName = this.extractText(alloc.NAME || alloc.name);
        const billAmount = this.parseAmount(alloc.AMOUNT || alloc.amount);
        const billType = this.extractText(alloc.BILLTYPE || alloc.billtype) as any;
        
        if (billName && billAmount) {
          billAllocations.push({
            billName,
            amount: Math.abs(billAmount),
            billType: billType || 'New Ref',
          });
        }
      }
    }

    return {
      ledgerName,
      amount: Math.abs(amount),
      isDebit,
      billAllocations: billAllocations.length > 0 ? billAllocations : undefined,
    };
  }

  /**
   * Parse inventory entry
   */
  private parseInventoryEntry(entry: any): TallyInventoryEntry {
    const stockItemName = this.extractText(entry.STOCKITEMNAME || entry.stockitemname);
    if (!stockItemName) {
      throw new Error('Stock item name is required in inventory entry');
    }

    const quantity = this.parseAmount(entry.ACTUALQTY || entry.actualqty || entry.BILLEDQTY || entry.billedqty) || 0;
    const rate = this.parseAmount(entry.RATE || entry.rate) || 0;
    const amount = this.parseAmount(entry.AMOUNT || entry.amount) || 0;

    const batchAllocations: TallyBatchAllocation[] = [];
    const batchAllocList = entry['BATCHALLOCATIONS.LIST'] || entry['batchallocations.list'];
    
    if (batchAllocList) {
      const allocations = Array.isArray(batchAllocList) ? batchAllocList : [batchAllocList];
      for (const alloc of allocations) {
        const batchName = this.extractText(alloc.BATCHNAME || alloc.batchname);
        const batchQty = this.parseAmount(alloc.AMOUNT || alloc.amount);
        
        if (batchName && batchQty) {
          batchAllocations.push({
            batchName,
            quantity: Math.abs(batchQty),
            godownName: this.extractText(alloc.GODOWNNAME || alloc.godownname),
            manufacturingDate: this.parseDate(alloc.MFDON || alloc.mfdon),
            expiryDate: this.parseDate(alloc.EXPIRYPERIOD || alloc.expiryperiod),
          });
        }
      }
    }

    return {
      stockItemName,
      quantity: Math.abs(quantity),
      rate: Math.abs(rate),
      amount: Math.abs(amount),
      godownName: this.extractText(entry.GODOWNNAME || entry.godownname),
      batchAllocations: batchAllocations.length > 0 ? batchAllocations : undefined,
    };
  }

  /**
   * Extract text from Tally XML node
   */
  private extractText(node: any): string | undefined {
    if (!node) return undefined;
    if (typeof node === 'string') return node.trim();
    if (node['#text']) return String(node['#text']).trim();
    return undefined;
  }

  /**
   * Parse amount from Tally format
   */
  private parseAmount(value: any): number | undefined {
    if (value === undefined || value === null) return undefined;
    
    let strValue = String(value).trim();
    // Remove currency symbols and commas
    strValue = strValue.replace(/[₹$,]/g, '');
    
    const num = parseFloat(strValue);
    return isNaN(num) ? undefined : num;
  }

  /**
   * Parse date from Tally format (YYYYMMDD)
   */
  private parseDate(value: any): Date | undefined {
    if (!value) return undefined;
    
    const strValue = String(value).trim();
    
    // Handle YYYYMMDD format
    if (/^\d{8}$/.test(strValue)) {
      const year = parseInt(strValue.substring(0, 4));
      const month = parseInt(strValue.substring(4, 6)) - 1;
      const day = parseInt(strValue.substring(6, 8));
      return new Date(year, month, day);
    }
    
    // Try standard date parsing
    const date = new Date(strValue);
    return isNaN(date.getTime()) ? undefined : date;
  }

  /**
   * Validate parsed data
   */
  private validateParsedData(result: TallyParseResult): void {
    // Validate vouchers have balanced entries
    for (const voucher of result.vouchers) {
      const debitTotal = voucher.ledgerEntries
        .filter(e => e.isDebit)
        .reduce((sum, e) => sum + e.amount, 0);
      
      const creditTotal = voucher.ledgerEntries
        .filter(e => !e.isDebit)
        .reduce((sum, e) => sum + e.amount, 0);
      
      const diff = Math.abs(debitTotal - creditTotal);
      if (diff > 0.01) {
        result.warnings.push(
          `Voucher ${voucher.voucherNumber} (${voucher.voucherType}) is not balanced: ` +
          `Debit=${debitTotal.toFixed(2)}, Credit=${creditTotal.toFixed(2)}`
        );
      }
    }

    // Check for duplicate voucher numbers
    const voucherNumbers = new Set<string>();
    for (const voucher of result.vouchers) {
      if (voucher.voucherNumber && voucherNumbers.has(voucher.voucherNumber)) {
        result.warnings.push(`Duplicate voucher number found: ${voucher.voucherNumber}`);
      }
      voucherNumbers.add(voucher.voucherNumber);
    }
  }

  /**
   * Map Tally voucher type to system transaction type
   */
  mapVoucherType(tallyVoucherType: string): string {
    const mapping: Record<string, string> = {
      'Sales': 'INVOICE',
      'Purchase': 'BILL',
      'Payment': 'PAYMENT',
      'Receipt': 'RECEIPT',
      'Journal': 'JOURNAL',
      'Contra': 'CONTRA',
      'Debit Note': 'DEBIT_NOTE',
      'Credit Note': 'CREDIT_NOTE',
      'Stock Journal': 'STOCK_ADJUSTMENT',
      'Delivery Note': 'DELIVERY_NOTE',
      'Receipt Note': 'GOODS_RECEIPT',
    };

    return mapping[tallyVoucherType] || 'JOURNAL';
  }
}

export const tallyXMLParser = new TallyXMLParser();
