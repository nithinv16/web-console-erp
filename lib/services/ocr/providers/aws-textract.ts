// @ts-nocheck
/**
 * AWS Textract Provider
 * 
 * Implementation of OCR using AWS Textract.
 * Supports text detection, form extraction, and table extraction.
 * 
 * Requirements: 22.1
 */

import { AWSConfig } from '../ocr-config';

export interface TextractResponse {
  text: string;
  confidence: number;
  blocks: TextractBlock[];
  tables: TextractTable[];
  keyValuePairs: TextractKeyValuePair[];
}

export interface TextractBlock {
  blockType: string;
  text?: string;
  confidence?: number;
  geometry?: TextractGeometry;
  relationships?: TextractRelationship[];
  page?: number;
}

export interface TextractGeometry {
  boundingBox: {
    width: number;
    height: number;
    left: number;
    top: number;
  };
  polygon: Array<{ x: number; y: number }>;
}

export interface TextractRelationship {
  type: string;
  ids: string[];
}

export interface TextractTable {
  rows: TextractTableRow[];
  confidence: number;
  page: number;
}

export interface TextractTableRow {
  cells: TextractTableCell[];
}

export interface TextractTableCell {
  text: string;
  confidence: number;
  rowIndex: number;
  columnIndex: number;
  rowSpan?: number;
  columnSpan?: number;
}

export interface TextractKeyValuePair {
  key: string;
  value: string;
  keyConfidence: number;
  valueConfidence: number;
  page: number;
}

export class AWSTextractProvider {
  private config: AWSConfig;
  private client: any; // TextractClient

  constructor(config: AWSConfig) {
    this.config = config;
    this.initializeClient();
  }

  /**
   * Initialize AWS Textract client
   */
  private initializeClient(): void {
    try {
      // Dynamically import @aws-sdk/client-textract
      const { TextractClient } = require('@aws-sdk/client-textract');

      this.client = new TextractClient({
        region: this.config.region,
        credentials: {
          accessKeyId: this.config.accessKeyId,
          secretAccessKey: this.config.secretAccessKey,
        },
      });
    } catch (error) {
      throw new Error(
        'AWS Textract SDK not installed. Run: npm install @aws-sdk/client-textract'
      );
    }
  }

  /**
   * Analyze document with Textract
   */
  async analyzeDocument(imageBuffer: Buffer): Promise<TextractResponse> {
    try {
      const { AnalyzeDocumentCommand } = require('@aws-sdk/client-textract');

      const featureTypes = this.config.featureTypes || ['TABLES', 'FORMS'];

      const command = new AnalyzeDocumentCommand({
        Document: {
          Bytes: imageBuffer,
        },
        FeatureTypes: featureTypes,
      });

      const response = await this.client.send(command);

      if (!response.Blocks) {
        throw new Error('No blocks returned from Textract');
      }

      return this.parseTextractResponse(response);
    } catch (error) {
      throw new Error(
        `AWS Textract analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Detect text only (faster, cheaper)
   */
  async detectText(imageBuffer: Buffer): Promise<TextractResponse> {
    try {
      const { DetectDocumentTextCommand } = require('@aws-sdk/client-textract');

      const command = new DetectDocumentTextCommand({
        Document: {
          Bytes: imageBuffer,
        },
      });

      const response = await this.client.send(command);

      if (!response.Blocks) {
        throw new Error('No blocks returned from Textract');
      }

      return this.parseTextractResponse(response);
    } catch (error) {
      throw new Error(
        `AWS Textract text detection failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Parse Textract response
   */
  private parseTextractResponse(response: any): TextractResponse {
    const blocks: TextractBlock[] = [];
    const tables: TextractTable[] = [];
    const keyValuePairs: TextractKeyValuePair[] = [];
    let fullText = '';

    // Create block map for relationships
    const blockMap = new Map<string, any>();
    for (const block of response.Blocks) {
      blockMap.set(block.Id, block);
    }

    // Process blocks
    for (const block of response.Blocks) {
      blocks.push(this.parseBlock(block));

      // Extract text
      if (block.BlockType === 'LINE' && block.Text) {
        fullText += block.Text + '\n';
      }

      // Extract tables
      if (block.BlockType === 'TABLE') {
        const table = this.parseTable(block, blockMap);
        if (table) {
          tables.push(table);
        }
      }

      // Extract key-value pairs
      if (block.BlockType === 'KEY_VALUE_SET' && block.EntityTypes?.includes('KEY')) {
        const kvPair = this.parseKeyValuePair(block, blockMap);
        if (kvPair) {
          keyValuePairs.push(kvPair);
        }
      }
    }

    return {
      text: fullText.trim(),
      confidence: this.calculateOverallConfidence(blocks),
      blocks,
      tables,
      keyValuePairs,
    };
  }

  /**
   * Parse block
   */
  private parseBlock(block: any): TextractBlock {
    return {
      blockType: block.BlockType,
      text: block.Text,
      confidence: block.Confidence,
      geometry: block.Geometry ? this.parseGeometry(block.Geometry) : undefined,
      relationships: block.Relationships,
      page: block.Page,
    };
  }

  /**
   * Parse geometry
   */
  private parseGeometry(geometry: any): TextractGeometry {
    return {
      boundingBox: {
        width: geometry.BoundingBox?.Width || 0,
        height: geometry.BoundingBox?.Height || 0,
        left: geometry.BoundingBox?.Left || 0,
        top: geometry.BoundingBox?.Top || 0,
      },
      polygon: (geometry.Polygon || []).map((point: any) => ({
        x: point.X || 0,
        y: point.Y || 0,
      })),
    };
  }

  /**
   * Parse table
   */
  private parseTable(tableBlock: any, blockMap: Map<string, any>): TextractTable | null {
    const cells: Map<string, TextractTableCell> = new Map();

    // Get all cell blocks
    const cellRelationships = tableBlock.Relationships?.find((r: any) => r.Type === 'CHILD');
    if (!cellRelationships) return null;

    for (const cellId of cellRelationships.Ids) {
      const cellBlock = blockMap.get(cellId);
      if (!cellBlock || cellBlock.BlockType !== 'CELL') continue;

      const cell: TextractTableCell = {
        text: this.getCellText(cellBlock, blockMap),
        confidence: cellBlock.Confidence || 0,
        rowIndex: cellBlock.RowIndex - 1,
        columnIndex: cellBlock.ColumnIndex - 1,
        rowSpan: cellBlock.RowSpan,
        columnSpan: cellBlock.ColumnSpan,
      };

      const key = `${cell.rowIndex}-${cell.columnIndex}`;
      cells.set(key, cell);
    }

    // Organize cells into rows
    const rowMap = new Map<number, TextractTableCell[]>();
    for (const cell of cells.values()) {
      if (!rowMap.has(cell.rowIndex)) {
        rowMap.set(cell.rowIndex, []);
      }
      rowMap.get(cell.rowIndex)!.push(cell);
    }

    // Sort cells in each row by column index
    const rows: TextractTableRow[] = [];
    for (const [rowIndex, rowCells] of Array.from(rowMap.entries()).sort((a, b) => a[0] - b[0])) {
      rows.push({
        cells: rowCells.sort((a, b) => a.columnIndex - b.columnIndex),
      });
    }

    return {
      rows,
      confidence: tableBlock.Confidence || 0,
      page: tableBlock.Page || 1,
    };
  }

  /**
   * Get cell text
   */
  private getCellText(cellBlock: any, blockMap: Map<string, any>): string {
    const childRelationships = cellBlock.Relationships?.find((r: any) => r.Type === 'CHILD');
    if (!childRelationships) return '';

    const texts: string[] = [];
    for (const childId of childRelationships.Ids) {
      const childBlock = blockMap.get(childId);
      if (childBlock && childBlock.Text) {
        texts.push(childBlock.Text);
      }
    }

    return texts.join(' ');
  }

  /**
   * Parse key-value pair
   */
  private parseKeyValuePair(keyBlock: any, blockMap: Map<string, any>): TextractKeyValuePair | null {
    // Get key text
    const keyText = this.getKeyValueText(keyBlock, blockMap);
    if (!keyText) return null;

    // Find associated value block
    const valueRelationship = keyBlock.Relationships?.find((r: any) => r.Type === 'VALUE');
    if (!valueRelationship || valueRelationship.Ids.length === 0) return null;

    const valueBlock = blockMap.get(valueRelationship.Ids[0]);
    if (!valueBlock) return null;

    const valueText = this.getKeyValueText(valueBlock, blockMap);

    return {
      key: keyText,
      value: valueText || '',
      keyConfidence: keyBlock.Confidence || 0,
      valueConfidence: valueBlock.Confidence || 0,
      page: keyBlock.Page || 1,
    };
  }

  /**
   * Get key/value text
   */
  private getKeyValueText(block: any, blockMap: Map<string, any>): string {
    const childRelationships = block.Relationships?.find((r: any) => r.Type === 'CHILD');
    if (!childRelationships) return '';

    const texts: string[] = [];
    for (const childId of childRelationships.Ids) {
      const childBlock = blockMap.get(childId);
      if (childBlock && childBlock.Text) {
        texts.push(childBlock.Text);
      }
    }

    return texts.join(' ').trim();
  }

  /**
   * Calculate overall confidence
   */
  private calculateOverallConfidence(blocks: TextractBlock[]): number {
    const confidenceBlocks = blocks.filter(b => b.confidence !== undefined);
    if (confidenceBlocks.length === 0) return 0;

    const totalConfidence = confidenceBlocks.reduce((sum, b) => sum + (b.confidence || 0), 0);
    return totalConfidence / confidenceBlocks.length;
  }

  /**
   * Get key-value pair by key
   */
  getKeyValuePair(response: TextractResponse, key: string, minConfidence: number = 0.85): string | undefined {
    const pair = response.keyValuePairs.find(
      kv => kv.key.toLowerCase().includes(key.toLowerCase()) && kv.keyConfidence >= minConfidence
    );
    return pair?.value;
  }

  /**
   * Extract invoice fields from key-value pairs
   */
  extractInvoiceFields(response: TextractResponse): {
    [key: string]: string | undefined;
  } {
    const fields: { [key: string]: string | undefined } = {};

    const fieldMappings = {
      'invoice number': 'invoiceNumber',
      'invoice #': 'invoiceNumber',
      'invoice date': 'invoiceDate',
      'date': 'invoiceDate',
      'due date': 'dueDate',
      'vendor': 'vendorName',
      'from': 'vendorName',
      'bill to': 'customerName',
      'customer': 'customerName',
      'total': 'totalAmount',
      'amount due': 'amountDue',
      'subtotal': 'subtotal',
      'tax': 'tax',
      'gstin': 'gstin',
      'gst': 'gstin',
    };

    for (const [searchKey, fieldName] of Object.entries(fieldMappings)) {
      const value = this.getKeyValuePair(response, searchKey);
      if (value) {
        fields[fieldName] = value;
      }
    }

    return fields;
  }

  /**
   * Batch analyze documents
   */
  async batchAnalyzeDocuments(
    documents: Buffer[],
    concurrency: number = 3
  ): Promise<TextractResponse[]> {
    const results: TextractResponse[] = [];
    const batches: Buffer[][] = [];

    // Split into batches
    for (let i = 0; i < documents.length; i += concurrency) {
      batches.push(documents.slice(i, i + concurrency));
    }

    // Process batches
    for (const batch of batches) {
      const batchResults = await Promise.all(batch.map(doc => this.analyzeDocument(doc)));
      results.push(...batchResults);
    }

    return results;
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<boolean> {
    try {
      // Try a simple operation to verify credentials
      const { DetectDocumentTextCommand } = require('@aws-sdk/client-textract');
      
      // Create a minimal test image (1x1 white pixel)
      const testImage = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
        0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
        0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
        0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
        0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
        0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
        0x42, 0x60, 0x82,
      ]);

      const command = new DetectDocumentTextCommand({
        Document: { Bytes: testImage },
      });

      await this.client.send(command);
      return true;
    } catch (error) {
      console.error('AWS Textract health check failed:', error);
      return false;
    }
  }
}
