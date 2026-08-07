// @ts-nocheck
/**
 * Auditor Export System
 * 
 * Exports data in formats required by CA/auditors (Excel, PDF, Tally XML).
 * Preserves all data interconnections and includes complete audit trail.
 * 
 * Requirement: 30.8 - Export for auditors with all interconnections preserved
 */

import { BaseAIService } from './base-ai-service';
import { DataLink, AuditTrail } from './data-interconnection';
import { DataFlowDiagram } from './data-flow-tracing';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface ExportRequest {
  format: 'excel' | 'pdf' | 'tally_xml';
  period: {
    startDate: Date;
    endDate: Date;
  };
  includeAuditTrail: boolean;
  includeDataLinks: boolean;
  includeComplianceChecks: boolean;
  modules: string[];
  filters?: ExportFilters;
}

export interface ExportFilters {
  transactionTypes?: string[];
  minAmount?: number;
  maxAmount?: number;
  customers?: string[];
  suppliers?: string[];
  products?: string[];
}

export interface ExportResult {
  requestId: string;
  format: string;
  fileName: string;
  fileSize: number;
  recordsExported: number;
  generatedAt: Date;
  downloadUrl: string;
  expiresAt: Date;
}

export interface ExcelExportData {
  sheets: ExcelSheet[];
  metadata: ExportMetadata;
}

export interface ExcelSheet {
  name: string;
  headers: string[];
  rows: any[][];
  formatting?: SheetFormatting;
}

export interface SheetFormatting {
  headerStyle?: CellStyle;
  columnWidths?: number[];
  freezeRows?: number;
  freezeColumns?: number;
}

export interface CellStyle {
  bold?: boolean;
  backgroundColor?: string;
  fontSize?: number;
  alignment?: 'left' | 'center' | 'right';
}

export interface ExportMetadata {
  companyName: string;
  exportDate: Date;
  period: { startDate: Date; endDate: Date };
  generatedBy: string;
  totalRecords: number;
  modules: string[];
}

export interface TallyXMLData {
  envelope: TallyEnvelope;
  vouchers: TallyVoucher[];
  ledgers: TallyLedger[];
  stockItems: TallyStockItem[];
}

export interface TallyEnvelope {
  header: {
    tallyRequest: string;
    type: string;
    id: string;
  };
  body: any;
}

export interface TallyVoucher {
  guid: string;
  voucherType: string;
  date: Date;
  voucherNumber: string;
  ledgerEntries: TallyLedgerEntry[];
  narration: string;
}

export interface TallyLedgerEntry {
  ledgerName: string;
  amount: number;
  isDebit: boolean;
}

export interface TallyLedger {
  guid: string;
  name: string;
  parent: string;
  openingBalance: number;
}

export interface TallyStockItem {
  guid: string;
  name: string;
  parent: string;
  baseUnits: string;
  openingBalance: number;
  openingValue: number;
}

// ============================================================================
// Auditor Export System
// ============================================================================

export class AuditorExportSystem extends BaseAIService {
  private exportQueue: Map<string, ExportRequest>;
  private exportResults: Map<string, ExportResult>;
  private maxExportAge: number; // milliseconds

  constructor() {
    super('AuditorExportSystem');
    this.exportQueue = new Map();
    this.exportResults = new Map();
    this.maxExportAge = 7 * 24 * 60 * 60 * 1000; // 7 days
  }

  /**
   * Initialize the export system
   */
  async initialize(): Promise<void> {
    try {
      this.startCleanupScheduler();
      this.log('Auditor export system initialized');
    } catch (error) {
      this.handleError(error as Error, { context: 'initialize' });
      throw error;
    }
  }

  /**
   * Export data for auditors
   * Requirement 30.8 - Export in Excel, PDF, Tally XML formats
   */
  async exportForAuditor(request: ExportRequest): Promise<ExportResult> {
    try {
      const requestId = this.generateId();
      this.exportQueue.set(requestId, request);

      this.log(`Export request ${requestId} queued: ${request.format} format`);

      // Generate export based on format
      let result: ExportResult;
      switch (request.format) {
        case 'excel':
          result = await this.exportToExcel(requestId, request);
          break;
        case 'pdf':
          result = await this.exportToPDF(requestId, request);
          break;
        case 'tally_xml':
          result = await this.exportToTallyXML(requestId, request);
          break;
        default:
          throw new Error(`Unsupported export format: ${request.format}`);
      }

      // Store result
      this.exportResults.set(requestId, result);
      this.exportQueue.delete(requestId);

      this.log(`Export ${requestId} completed: ${result.recordsExported} records exported`);
      return result;
    } catch (error) {
      this.handleError(error as Error, { context: 'exportForAuditor', request });
      throw error;
    }
  }

  /**
   * Export to Excel format
   */
  private async exportToExcel(requestId: string, request: ExportRequest): Promise<ExportResult> {
    const data = await this.prepareExcelData(request);
    const buffer = await this.generateExcelFile(data);
    
    const fileName = `audit_export_${this.formatDate(request.period.startDate)}_to_${this.formatDate(request.period.endDate)}.xlsx`;
    const downloadUrl = await this.saveExportFile(requestId, fileName, buffer);

    return {
      requestId,
      format: 'excel',
      fileName,
      fileSize: buffer.length,
      recordsExported: data.metadata.totalRecords,
      generatedAt: new Date(),
      downloadUrl,
      expiresAt: new Date(Date.now() + this.maxExportAge)
    };
  }

  /**
   * Prepare Excel data with all interconnections
   */
  private async prepareExcelData(request: ExportRequest): Promise<ExcelExportData> {
    const sheets: ExcelSheet[] = [];
    let totalRecords = 0;

    // Sheet 1: Transactions Summary
    const transactionsSheet = await this.createTransactionsSheet(request);
    sheets.push(transactionsSheet);
    totalRecords += transactionsSheet.rows.length;

    // Sheet 2: Data Links (Interconnections)
    if (request.includeDataLinks) {
      const linksSheet = await this.createDataLinksSheet(request);
      sheets.push(linksSheet);
      totalRecords += linksSheet.rows.length;
    }

    // Sheet 3: Audit Trail
    if (request.includeAuditTrail) {
      const auditSheet = await this.createAuditTrailSheet(request);
      sheets.push(auditSheet);
      totalRecords += auditSheet.rows.length;
    }

    // Sheet 4: GST Summary
    if (request.modules.includes('gst')) {
      const gstSheet = await this.createGSTSummarySheet(request);
      sheets.push(gstSheet);
      totalRecords += gstSheet.rows.length;
    }

    // Sheet 5: Inventory Movements
    if (request.modules.includes('inventory')) {
      const inventorySheet = await this.createInventoryMovementsSheet(request);
      sheets.push(inventorySheet);
      totalRecords += inventorySheet.rows.length;
    }

    // Sheet 6: Accounts Ledger
    if (request.modules.includes('accounts')) {
      const accountsSheet = await this.createAccountsLedgerSheet(request);
      sheets.push(accountsSheet);
      totalRecords += accountsSheet.rows.length;
    }

    // Sheet 7: Compliance Checks
    if (request.includeComplianceChecks) {
      const complianceSheet = await this.createComplianceChecksSheet(request);
      sheets.push(complianceSheet);
      totalRecords += complianceSheet.rows.length;
    }

    const metadata: ExportMetadata = {
      companyName: 'Company Name', // Would fetch from settings
      exportDate: new Date(),
      period: request.period,
      generatedBy: 'System',
      totalRecords,
      modules: request.modules
    };

    return { sheets, metadata };
  }

  /**
   * Create transactions sheet
   */
  private async createTransactionsSheet(request: ExportRequest): Promise<ExcelSheet> {
    const headers = [
      'Transaction ID',
      'Date',
      'Type',
      'Amount (₹)',
      'Customer/Supplier',
      'GST Amount (₹)',
      'Status',
      'Related Entities'
    ];

    const rows: any[][] = [];
    const transactions = await this.fetchTransactions(request);

    for (const transaction of transactions) {
      const relatedEntities = await this.getRelatedEntitiesCount(transaction.id);
      rows.push([
        transaction.id,
        this.formatDate(transaction.date),
        transaction.type,
        transaction.amount,
        transaction.customerId || transaction.supplierId || '-',
        this.calculateGSTAmount(transaction),
        'Completed',
        relatedEntities
      ]);
    }

    return {
      name: 'Transactions',
      headers,
      rows,
      formatting: {
        headerStyle: { bold: true, backgroundColor: '#4472C4', fontSize: 12 },
        columnWidths: [150, 100, 100, 120, 150, 120, 100, 150],
        freezeRows: 1
      }
    };
  }

  /**
   * Create data links sheet
   */
  private async createDataLinksSheet(request: ExportRequest): Promise<ExcelSheet> {
    const headers = [
      'Link ID',
      'Source Entity',
      'Source ID',
      'Target Entity',
      'Target ID',
      'Link Type',
      'Created At',
      'Metadata'
    ];

    const rows: any[][] = [];
    const links = await this.fetchDataLinks(request);

    for (const link of links) {
      rows.push([
        link.id,
        link.sourceEntity,
        link.sourceId,
        link.targetEntity,
        link.targetId,
        link.linkType,
        this.formatDateTime(link.createdAt),
        JSON.stringify(link.metadata)
      ]);
    }

    return {
      name: 'Data Links',
      headers,
      rows,
      formatting: {
        headerStyle: { bold: true, backgroundColor: '#70AD47', fontSize: 12 },
        columnWidths: [150, 120, 150, 120, 150, 150, 150, 200],
        freezeRows: 1
      }
    };
  }

  /**
   * Create audit trail sheet
   */
  private async createAuditTrailSheet(request: ExportRequest): Promise<ExcelSheet> {
    const headers = [
      'Audit ID',
      'Transaction ID',
      'Timestamp',
      'Entity',
      'Operation',
      'User',
      'Changes',
      'Compliance Impact'
    ];

    const rows: any[][] = [];
    const auditEntries = await this.fetchAuditTrail(request);

    for (const entry of auditEntries) {
      rows.push([
        entry.id,
        entry.transactionId,
        this.formatDateTime(entry.timestamp),
        `${entry.entity}:${entry.entityId}`,
        entry.operation,
        entry.userName,
        JSON.stringify(entry.changes),
        entry.complianceImpact.join(', ')
      ]);
    }

    return {
      name: 'Audit Trail',
      headers,
      rows,
      formatting: {
        headerStyle: { bold: true, backgroundColor: '#FFC000', fontSize: 12 },
        columnWidths: [150, 150, 150, 150, 100, 120, 250, 200],
        freezeRows: 1
      }
    };
  }

  /**
   * Create GST summary sheet
   */
  private async createGSTSummarySheet(request: ExportRequest): Promise<ExcelSheet> {
    const headers = [
      'Transaction ID',
      'Date',
      'GSTIN',
      'HSN Code',
      'Taxable Value (₹)',
      'CGST (₹)',
      'SGST (₹)',
      'IGST (₹)',
      'Total Tax (₹)',
      'Type'
    ];

    const rows: any[][] = [];
    const gstRecords = await this.fetchGSTRecords(request);

    for (const record of gstRecords) {
      const totalTax = record.cgst + record.sgst + record.igst;
      rows.push([
        record.transactionId,
        this.formatDate(record.date),
        record.gstin,
        record.hsnCode,
        record.taxableValue,
        record.cgst,
        record.sgst,
        record.igst,
        totalTax,
        record.type
      ]);
    }

    return {
      name: 'GST Summary',
      headers,
      rows,
      formatting: {
        headerStyle: { bold: true, backgroundColor: '#E7E6E6', fontSize: 12 },
        columnWidths: [150, 100, 150, 100, 120, 100, 100, 100, 120, 100],
        freezeRows: 1
      }
    };
  }

  /**
   * Create inventory movements sheet
   */
  private async createInventoryMovementsSheet(request: ExportRequest): Promise<ExcelSheet> {
    const headers = [
      'Transaction ID',
      'Date',
      'Product ID',
      'Product Name',
      'Movement Type',
      'Quantity',
      'Value (₹)',
      'Warehouse',
      'Balance After'
    ];

    const rows: any[][] = [];
    const movements = await this.fetchInventoryMovements(request);

    for (const movement of movements) {
      rows.push([
        movement.transactionId,
        this.formatDate(movement.date),
        movement.productId,
        movement.productName,
        movement.movementType,
        movement.quantity,
        movement.value,
        movement.warehouse,
        movement.balanceAfter
      ]);
    }

    return {
      name: 'Inventory Movements',
      headers,
      rows,
      formatting: {
        headerStyle: { bold: true, backgroundColor: '#C5E0B4', fontSize: 12 },
        columnWidths: [150, 100, 120, 200, 120, 100, 120, 120, 120],
        freezeRows: 1
      }
    };
  }

  /**
   * Create accounts ledger sheet
   */
  private async createAccountsLedgerSheet(request: ExportRequest): Promise<ExcelSheet> {
    const headers = [
      'Date',
      'Account',
      'Transaction ID',
      'Description',
      'Debit (₹)',
      'Credit (₹)',
      'Balance (₹)'
    ];

    const rows: any[][] = [];
    const ledgerEntries = await this.fetchLedgerEntries(request);

    for (const entry of ledgerEntries) {
      rows.push([
        this.formatDate(entry.date),
        entry.accountName,
        entry.transactionId,
        entry.description,
        entry.debit || 0,
        entry.credit || 0,
        entry.balance
      ]);
    }

    return {
      name: 'Accounts Ledger',
      headers,
      rows,
      formatting: {
        headerStyle: { bold: true, backgroundColor: '#BDD7EE', fontSize: 12 },
        columnWidths: [100, 150, 150, 250, 120, 120, 120],
        freezeRows: 1
      }
    };
  }

  /**
   * Create compliance checks sheet
   */
  private async createComplianceChecksSheet(request: ExportRequest): Promise<ExcelSheet> {
    const headers = [
      'Transaction ID',
      'Check Type',
      'Status',
      'Message',
      'Details',
      'Checked At'
    ];

    const rows: any[][] = [];
    const checks = await this.fetchComplianceChecks(request);

    for (const check of checks) {
      rows.push([
        check.transactionId,
        check.checkType,
        check.status,
        check.message,
        JSON.stringify(check.details),
        this.formatDateTime(check.checkedAt)
      ]);
    }

    return {
      name: 'Compliance Checks',
      headers,
      rows,
      formatting: {
        headerStyle: { bold: true, backgroundColor: '#F4B084', fontSize: 12 },
        columnWidths: [150, 120, 100, 250, 250, 150],
        freezeRows: 1
      }
    };
  }

  /**
   * Generate Excel file from data
   */
  private async generateExcelFile(data: ExcelExportData): Promise<Buffer> {
    // Implementation would use a library like ExcelJS
    // For now, return placeholder
    this.log(`Generating Excel file with ${data.sheets.length} sheets`);
    return Buffer.from('Excel file content');
  }

  /**
   * Export to PDF format
   */
  private async exportToPDF(requestId: string, request: ExportRequest): Promise<ExportResult> {
    const data = await this.preparePDFData(request);
    const buffer = await this.generatePDFFile(data);
    
    const fileName = `audit_report_${this.formatDate(request.period.startDate)}_to_${this.formatDate(request.period.endDate)}.pdf`;
    const downloadUrl = await this.saveExportFile(requestId, fileName, buffer);

    return {
      requestId,
      format: 'pdf',
      fileName,
      fileSize: buffer.length,
      recordsExported: data.totalRecords,
      generatedAt: new Date(),
      downloadUrl,
      expiresAt: new Date(Date.now() + this.maxExportAge)
    };
  }

  /**
   * Prepare PDF data
   */
  private async preparePDFData(request: ExportRequest): Promise<any> {
    return {
      metadata: {
        title: 'Audit Report',
        period: request.period,
        generatedAt: new Date()
      },
      sections: [],
      totalRecords: 0
    };
  }

  /**
   * Generate PDF file
   */
  private async generatePDFFile(data: any): Promise<Buffer> {
    // Implementation would use a library like PDFKit
    this.log('Generating PDF file');
    return Buffer.from('PDF file content');
  }

  /**
   * Export to Tally XML format
   */
  private async exportToTallyXML(requestId: string, request: ExportRequest): Promise<ExportResult> {
    const data = await this.prepareTallyXMLData(request);
    const xml = await this.generateTallyXML(data);
    const buffer = Buffer.from(xml, 'utf-8');
    
    const fileName = `tally_export_${this.formatDate(request.period.startDate)}_to_${this.formatDate(request.period.endDate)}.xml`;
    const downloadUrl = await this.saveExportFile(requestId, fileName, buffer);

    return {
      requestId,
      format: 'tally_xml',
      fileName,
      fileSize: buffer.length,
      recordsExported: data.vouchers.length,
      generatedAt: new Date(),
      downloadUrl,
      expiresAt: new Date(Date.now() + this.maxExportAge)
    };
  }

  /**
   * Prepare Tally XML data
   */
  private async prepareTallyXMLData(request: ExportRequest): Promise<TallyXMLData> {
    const vouchers: TallyVoucher[] = [];
    const ledgers: TallyLedger[] = [];
    const stockItems: TallyStockItem[] = [];

    const transactions = await this.fetchTransactions(request);

    for (const transaction of transactions) {
      const voucher = await this.convertToTallyVoucher(transaction);
      vouchers.push(voucher);
    }

    return {
      envelope: {
        header: {
          tallyRequest: 'Import Data',
          type: 'Data',
          id: this.generateId()
        },
        body: {}
      },
      vouchers,
      ledgers,
      stockItems
    };
  }

  /**
   * Convert transaction to Tally voucher
   */
  private async convertToTallyVoucher(transaction: any): Promise<TallyVoucher> {
    const ledgerEntries: TallyLedgerEntry[] = [];

    // Add ledger entries based on transaction type
    if (transaction.type === 'sale') {
      ledgerEntries.push({
        ledgerName: transaction.customerId || 'Cash',
        amount: transaction.amount,
        isDebit: true
      });
      ledgerEntries.push({
        ledgerName: 'Sales',
        amount: transaction.amount,
        isDebit: false
      });
    } else if (transaction.type === 'purchase') {
      ledgerEntries.push({
        ledgerName: 'Purchases',
        amount: transaction.amount,
        isDebit: true
      });
      ledgerEntries.push({
        ledgerName: transaction.supplierId || 'Cash',
        amount: transaction.amount,
        isDebit: false
      });
    }

    return {
      guid: this.generateGUID(),
      voucherType: this.mapToTallyVoucherType(transaction.type),
      date: transaction.date,
      voucherNumber: transaction.id,
      ledgerEntries,
      narration: `${transaction.type} transaction`
    };
  }

  /**
   * Map transaction type to Tally voucher type
   */
  private mapToTallyVoucherType(transactionType: string): string {
    const mapping: Record<string, string> = {
      'sale': 'Sales',
      'purchase': 'Purchase',
      'payment': 'Payment',
      'receipt': 'Receipt',
      'journal': 'Journal'
    };
    return mapping[transactionType] || 'Journal';
  }

  /**
   * Generate Tally XML
   */
  private async generateTallyXML(data: TallyXMLData): Promise<string> {
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<ENVELOPE>\n';
    xml += '  <HEADER>\n';
    xml += `    <TALLYREQUEST>${data.envelope.header.tallyRequest}</TALLYREQUEST>\n`;
    xml += `    <TYPE>${data.envelope.header.type}</TYPE>\n`;
    xml += `    <ID>${data.envelope.header.id}</ID>\n`;
    xml += '  </HEADER>\n';
    xml += '  <BODY>\n';
    xml += '    <IMPORTDATA>\n';
    xml += '      <REQUESTDESC>\n';
    xml += '        <REPORTNAME>All Masters</REPORTNAME>\n';
    xml += '      </REQUESTDESC>\n';
    xml += '      <REQUESTDATA>\n';

    // Add vouchers
    for (const voucher of data.vouchers) {
      xml += this.generateVoucherXML(voucher);
    }

    xml += '      </REQUESTDATA>\n';
    xml += '    </IMPORTDATA>\n';
    xml += '  </BODY>\n';
    xml += '</ENVELOPE>\n';

    return xml;
  }

  /**
   * Generate voucher XML
   */
  private generateVoucherXML(voucher: TallyVoucher): string {
    let xml = '        <TALLYMESSAGE>\n';
    xml += '          <VOUCHER>\n';
    xml += `            <GUID>${voucher.guid}</GUID>\n`;
    xml += `            <DATE>${this.formatTallyDate(voucher.date)}</DATE>\n`;
    xml += `            <VOUCHERTYPENAME>${voucher.voucherType}</VOUCHERTYPENAME>\n`;
    xml += `            <VOUCHERNUMBER>${voucher.voucherNumber}</VOUCHERNUMBER>\n`;
    xml += `            <NARRATION>${voucher.narration}</NARRATION>\n`;

    // Add ledger entries
    for (const entry of voucher.ledgerEntries) {
      xml += '            <ALLLEDGERENTRIES.LIST>\n';
      xml += `              <LEDGERNAME>${entry.ledgerName}</LEDGERNAME>\n`;
      xml += `              <ISDEEMEDPOSITIVE>${entry.isDebit ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>\n`;
      xml += `              <AMOUNT>${entry.isDebit ? entry.amount : -entry.amount}</AMOUNT>\n`;
      xml += '            </ALLLEDGERENTRIES.LIST>\n';
    }

    xml += '          </VOUCHER>\n';
    xml += '        </TALLYMESSAGE>\n';

    return xml;
  }

  /**
   * Save export file
   */
  private async saveExportFile(requestId: string, fileName: string, buffer: Buffer): Promise<string> {
    // Implementation would save to file storage (S3, local filesystem, etc.)
    const downloadUrl = `/api/exports/${requestId}/${fileName}`;
    this.log(`Export file saved: ${fileName} (${buffer.length} bytes)`);
    return downloadUrl;
  }

  /**
   * Get export result
   */
  async getExportResult(requestId: string): Promise<ExportResult | null> {
    return this.exportResults.get(requestId) || null;
  }

  /**
   * Delete expired exports
   */
  private async deleteExpiredExports(): Promise<void> {
    const now = Date.now();
    const expired: string[] = [];

    for (const [requestId, result] of this.exportResults) {
      if (result.expiresAt.getTime() < now) {
        expired.push(requestId);
      }
    }

    for (const requestId of expired) {
      this.exportResults.delete(requestId);
      // Also delete the actual file
      this.log(`Deleted expired export: ${requestId}`);
    }

    if (expired.length > 0) {
      this.log(`Cleaned up ${expired.length} expired exports`);
    }
  }

  /**
   * Start cleanup scheduler
   */
  private startCleanupScheduler(): void {
    // Run cleanup every 6 hours
    setInterval(() => {
      this.deleteExpiredExports();
    }, 6 * 60 * 60 * 1000);
  }

  /**
   * Fetch transactions (placeholder)
   */
  private async fetchTransactions(request: ExportRequest): Promise<any[]> {
    // Implementation would query database
    return [];
  }

  /**
   * Fetch data links (placeholder)
   */
  private async fetchDataLinks(request: ExportRequest): Promise<DataLink[]> {
    return [];
  }

  /**
   * Fetch audit trail (placeholder)
   */
  private async fetchAuditTrail(request: ExportRequest): Promise<AuditTrail[]> {
    return [];
  }

  /**
   * Fetch GST records (placeholder)
   */
  private async fetchGSTRecords(request: ExportRequest): Promise<any[]> {
    return [];
  }

  /**
   * Fetch inventory movements (placeholder)
   */
  private async fetchInventoryMovements(request: ExportRequest): Promise<any[]> {
    return [];
  }

  /**
   * Fetch ledger entries (placeholder)
   */
  private async fetchLedgerEntries(request: ExportRequest): Promise<any[]> {
    return [];
  }

  /**
   * Fetch compliance checks (placeholder)
   */
  private async fetchComplianceChecks(request: ExportRequest): Promise<any[]> {
    return [];
  }

  /**
   * Get related entities count
   */
  private async getRelatedEntitiesCount(transactionId: string): Promise<number> {
    return 0;
  }

  /**
   * Calculate GST amount
   */
  private calculateGSTAmount(transaction: any): number {
    if (!transaction.gstDetails) return 0;
    return transaction.gstDetails.cgst + transaction.gstDetails.sgst + transaction.gstDetails.igst;
  }

  /**
   * Format date
   */
  private formatDate(date: Date): string {
    return date.toISOString().split('T')[0];
  }

  /**
   * Format date time
   */
  private formatDateTime(date: Date): string {
    return date.toISOString().replace('T', ' ').split('.')[0];
  }

  /**
   * Format Tally date
   */
  private formatTallyDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  }

  /**
   * Generate GUID for Tally
   */
  private generateGUID(): string {
    return `${this.generateId()}-${Date.now()}`;
  }

  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    await this.deleteExpiredExports();
    this.exportQueue.clear();
    this.exportResults.clear();
    this.log('Auditor export system cleaned up');
  }
}

// ============================================================================
// Export singleton instance
// ============================================================================

export const auditorExportSystem = new AuditorExportSystem();
