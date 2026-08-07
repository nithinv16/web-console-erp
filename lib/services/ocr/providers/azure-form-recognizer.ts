// @ts-nocheck
/**
 * Azure Form Recognizer Provider
 * 
 * Implementation of OCR using Azure Form Recognizer.
 * Supports prebuilt invoice model and custom models.
 * 
 * Requirements: 22.1
 */

import { AzureConfig } from '../ocr-config';

export interface AzureOCRResponse {
  text: string;
  confidence: number;
  fields: AzureField[];
  tables: AzureTable[];
  pages: AzurePage[];
}

export interface AzureField {
  name: string;
  value: any;
  confidence: number;
  valueType: string;
  content?: string;
  boundingRegions?: BoundingRegion[];
}

export interface AzureTable {
  rowCount: number;
  columnCount: number;
  cells: AzureTableCell[];
  confidence: number;
}

export interface AzureTableCell {
  rowIndex: number;
  columnIndex: number;
  content: string;
  confidence: number;
  rowSpan?: number;
  columnSpan?: number;
  kind?: string;
}

export interface AzurePage {
  pageNumber: number;
  width: number;
  height: number;
  angle: number;
  unit: string;
  lines: AzureLine[];
}

export interface AzureLine {
  content: string;
  confidence: number;
  polygon: number[];
}

export interface BoundingRegion {
  pageNumber: number;
  polygon: number[];
}

export class AzureFormRecognizerProvider {
  private config: AzureConfig;
  private client: any; // DocumentAnalysisClient

  constructor(config: AzureConfig) {
    this.config = config;
    this.initializeClient();
  }

  /**
   * Initialize Azure Form Recognizer client
   */
  private initializeClient(): void {
    try {
      // Dynamically import @azure/ai-form-recognizer
      const { DocumentAnalysisClient, AzureKeyCredential } = require('@azure/ai-form-recognizer');

      this.client = new DocumentAnalysisClient(
        this.config.endpoint,
        new AzureKeyCredential(this.config.apiKey)
      );
    } catch (error) {
      throw new Error(
        'Azure Form Recognizer SDK not installed. Run: npm install @azure/ai-form-recognizer'
      );
    }
  }

  /**
   * Analyze document with Form Recognizer
   */
  async analyzeDocument(imageBuffer: Buffer, modelId?: string): Promise<AzureOCRResponse> {
    try {
      const model = modelId || this.config.modelId || 'prebuilt-invoice';

      const poller = await this.client.beginAnalyzeDocument(model, imageBuffer);
      const result = await poller.pollUntilDone();

      if (!result) {
        throw new Error('No result returned from Form Recognizer');
      }

      return this.parseAzureResponse(result);
    } catch (error) {
      throw new Error(
        `Azure Form Recognizer analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Parse Azure Form Recognizer response
   */
  private parseAzureResponse(result: any): AzureOCRResponse {
    const response: AzureOCRResponse = {
      text: result.content || '',
      confidence: this.calculateOverallConfidence(result),
      fields: [],
      tables: [],
      pages: [],
    };

    // Extract fields from documents
    if (result.documents && result.documents.length > 0) {
      for (const document of result.documents) {
        if (document.fields) {
          for (const [name, field] of Object.entries(document.fields)) {
            response.fields.push(this.parseField(name, field as any));
          }
        }
      }
    }

    // Extract tables
    if (result.tables) {
      for (const table of result.tables) {
        response.tables.push(this.parseTable(table));
      }
    }

    // Extract pages
    if (result.pages) {
      for (const page of result.pages) {
        response.pages.push(this.parsePage(page));
      }
    }

    return response;
  }

  /**
   * Parse field
   */
  private parseField(name: string, field: any): AzureField {
    return {
      name,
      value: field.value,
      confidence: field.confidence || 0,
      valueType: field.kind || 'string',
      content: field.content,
      boundingRegions: field.boundingRegions,
    };
  }

  /**
   * Parse table
   */
  private parseTable(table: any): AzureTable {
    const cells: AzureTableCell[] = [];

    if (table.cells) {
      for (const cell of table.cells) {
        cells.push({
          rowIndex: cell.rowIndex,
          columnIndex: cell.columnIndex,
          content: cell.content || '',
          confidence: cell.confidence || 0,
          rowSpan: cell.rowSpan,
          columnSpan: cell.columnSpan,
          kind: cell.kind,
        });
      }
    }

    return {
      rowCount: table.rowCount || 0,
      columnCount: table.columnCount || 0,
      cells,
      confidence: this.calculateTableConfidence(cells),
    };
  }

  /**
   * Parse page
   */
  private parsePage(page: any): AzurePage {
    const lines: AzureLine[] = [];

    if (page.lines) {
      for (const line of page.lines) {
        lines.push({
          content: line.content || '',
          confidence: line.confidence || 0,
          polygon: line.polygon || [],
        });
      }
    }

    return {
      pageNumber: page.pageNumber || 1,
      width: page.width || 0,
      height: page.height || 0,
      angle: page.angle || 0,
      unit: page.unit || 'pixel',
      lines,
    };
  }

  /**
   * Calculate overall confidence
   */
  private calculateOverallConfidence(result: any): number {
    if (!result.pages || result.pages.length === 0) return 0;

    let totalConfidence = 0;
    let count = 0;

    for (const page of result.pages) {
      if (page.lines) {
        for (const line of page.lines) {
          if (line.confidence !== undefined) {
            totalConfidence += line.confidence;
            count++;
          }
        }
      }
    }

    return count > 0 ? totalConfidence / count : 0;
  }

  /**
   * Calculate table confidence
   */
  private calculateTableConfidence(cells: AzureTableCell[]): number {
    if (cells.length === 0) return 0;

    const totalConfidence = cells.reduce((sum, cell) => sum + cell.confidence, 0);
    return totalConfidence / cells.length;
  }

  /**
   * Get field value
   */
  getFieldValue(response: AzureOCRResponse, fieldName: string, minConfidence: number = 0.85): any {
    const field = response.fields.find(f => f.name === fieldName);
    if (!field || field.confidence < minConfidence) {
      return undefined;
    }
    return field.value;
  }

  /**
   * Get all fields matching pattern
   */
  getFieldsByPattern(response: AzureOCRResponse, pattern: RegExp): AzureField[] {
    return response.fields.filter(f => pattern.test(f.name));
  }

  /**
   * Extract invoice-specific fields
   */
  extractInvoiceFields(response: AzureOCRResponse): {
    vendorName?: string;
    vendorAddress?: string;
    vendorTaxId?: string;
    invoiceId?: string;
    invoiceDate?: Date;
    dueDate?: Date;
    customerName?: string;
    customerAddress?: string;
    subtotal?: number;
    totalTax?: number;
    invoiceTotal?: number;
    amountDue?: number;
  } {
    return {
      vendorName: this.getFieldValue(response, 'VendorName'),
      vendorAddress: this.getFieldValue(response, 'VendorAddress'),
      vendorTaxId: this.getFieldValue(response, 'VendorTaxId'),
      invoiceId: this.getFieldValue(response, 'InvoiceId'),
      invoiceDate: this.parseDate(this.getFieldValue(response, 'InvoiceDate')),
      dueDate: this.parseDate(this.getFieldValue(response, 'DueDate')),
      customerName: this.getFieldValue(response, 'CustomerName'),
      customerAddress: this.getFieldValue(response, 'CustomerAddress'),
      subtotal: this.parseAmount(this.getFieldValue(response, 'SubTotal')),
      totalTax: this.parseAmount(this.getFieldValue(response, 'TotalTax')),
      invoiceTotal: this.parseAmount(this.getFieldValue(response, 'InvoiceTotal')),
      amountDue: this.parseAmount(this.getFieldValue(response, 'AmountDue')),
    };
  }

  /**
   * Parse date from various formats
   */
  private parseDate(value: any): Date | undefined {
    if (!value) return undefined;
    if (value instanceof Date) return value;
    if (typeof value === 'string') {
      const date = new Date(value);
      return isNaN(date.getTime()) ? undefined : date;
    }
    return undefined;
  }

  /**
   * Parse amount
   */
  private parseAmount(value: any): number | undefined {
    if (value === undefined || value === null) return undefined;
    if (typeof value === 'number') return value;
    if (typeof value === 'string') {
      const amount = parseFloat(value.replace(/[^0-9.-]/g, ''));
      return isNaN(amount) ? undefined : amount;
    }
    if (value.amount !== undefined) return value.amount;
    return undefined;
  }

  /**
   * Batch analyze documents
   */
  async batchAnalyzeDocuments(
    documents: Array<{ buffer: Buffer; modelId?: string }>,
    concurrency: number = 3
  ): Promise<AzureOCRResponse[]> {
    const results: AzureOCRResponse[] = [];
    const batches: Array<typeof documents> = [];

    // Split into batches
    for (let i = 0; i < documents.length; i += concurrency) {
      batches.push(documents.slice(i, i + concurrency));
    }

    // Process batches
    for (const batch of batches) {
      const batchResults = await Promise.all(
        batch.map(doc => this.analyzeDocument(doc.buffer, doc.modelId))
      );
      results.push(...batchResults);
    }

    return results;
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<boolean> {
    try {
      // Try to get account info to verify credentials
      const info = await this.client.getInfo();
      return !!info;
    } catch (error) {
      console.error('Azure Form Recognizer health check failed:', error);
      return false;
    }
  }

  /**
   * List available models
   */
  async listModels(): Promise<string[]> {
    try {
      const models: string[] = [];
      const modelIterator = this.client.listDocumentModels();

      for await (const model of modelIterator) {
        models.push(model.modelId);
      }

      return models;
    } catch (error) {
      console.error('Failed to list models:', error);
      return [];
    }
  }
}
