// @ts-nocheck
/**
 * Google Cloud Document AI Provider
 * 
 * Implementation of OCR using Google Cloud Document AI.
 * Optimized for Indian invoice formats with high accuracy.
 * 
 * Requirements: 22.1
 */

import { GoogleCloudConfig } from '../ocr-config';

export interface DocumentAIResponse {
  text: string;
  confidence: number;
  entities: DocumentEntity[];
  tables: DocumentTable[];
  pages: DocumentPage[];
}

export interface DocumentEntity {
  type: string;
  mentionText: string;
  confidence: number;
  normalizedValue?: any;
  pageAnchor?: {
    pageRefs: Array<{
      page: number;
      boundingPoly?: BoundingPoly;
    }>;
  };
}

export interface DocumentTable {
  headerRows: TableRow[];
  bodyRows: TableRow[];
  confidence: number;
}

export interface TableRow {
  cells: TableCell[];
}

export interface TableCell {
  text: string;
  confidence: number;
  rowSpan?: number;
  colSpan?: number;
}

export interface DocumentPage {
  pageNumber: number;
  width: number;
  height: number;
  blocks: TextBlock[];
}

export interface TextBlock {
  text: string;
  confidence: number;
  boundingBox: BoundingPoly;
}

export interface BoundingPoly {
  vertices: Array<{ x: number; y: number }>;
}

export class GoogleDocumentAIProvider {
  private config: GoogleCloudConfig;
  private client: any; // DocumentProcessorServiceClient

  constructor(config: GoogleCloudConfig) {
    this.config = config;
    this.initializeClient();
  }

  /**
   * Initialize Google Cloud Document AI client
   */
  private initializeClient(): void {
    try {
      // Dynamically import @google-cloud/documentai
      const { DocumentProcessorServiceClient } = require('@google-cloud/documentai');

      const clientOptions: any = {
        apiEndpoint: `${this.config.location}-documentai.googleapis.com`,
      };

      // Use credentials if provided
      if (this.config.credentials) {
        clientOptions.credentials = this.config.credentials;
      }

      this.client = new DocumentProcessorServiceClient(clientOptions);
    } catch (error) {
      throw new Error(
        'Google Cloud Document AI SDK not installed. Run: npm install @google-cloud/documentai'
      );
    }
  }

  /**
   * Process document with Document AI
   */
  async processDocument(imageBuffer: Buffer, mimeType: string = 'image/jpeg'): Promise<DocumentAIResponse> {
    try {
      const name = `projects/${this.config.projectId}/locations/${this.config.location}/processors/${this.config.processorId}`;

      const request = {
        name,
        rawDocument: {
          content: imageBuffer.toString('base64'),
          mimeType,
        },
      };

      const [result] = await this.client.processDocument(request);
      const { document } = result;

      if (!document) {
        throw new Error('No document returned from Document AI');
      }

      return this.parseDocumentAIResponse(document);
    } catch (error) {
      throw new Error(
        `Google Document AI processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Parse Document AI response
   */
  private parseDocumentAIResponse(document: any): DocumentAIResponse {
    const response: DocumentAIResponse = {
      text: document.text || '',
      confidence: this.calculateOverallConfidence(document),
      entities: [],
      tables: [],
      pages: [],
    };

    // Extract entities
    if (document.entities) {
      response.entities = document.entities.map((entity: any) => ({
        type: entity.type || '',
        mentionText: entity.mentionText || '',
        confidence: entity.confidence || 0,
        normalizedValue: entity.normalizedValue,
        pageAnchor: entity.pageAnchor,
      }));
    }

    // Extract tables
    if (document.pages) {
      for (const page of document.pages) {
        if (page.tables) {
          for (const table of page.tables) {
            response.tables.push(this.parseTable(table, document.text));
          }
        }

        // Extract page information
        response.pages.push(this.parsePage(page, document.text));
      }
    }

    return response;
  }

  /**
   * Parse table from Document AI
   */
  private parseTable(table: any, fullText: string): DocumentTable {
    const headerRows: TableRow[] = [];
    const bodyRows: TableRow[] = [];

    if (table.headerRows) {
      for (const row of table.headerRows) {
        headerRows.push(this.parseTableRow(row, fullText));
      }
    }

    if (table.bodyRows) {
      for (const row of table.bodyRows) {
        bodyRows.push(this.parseTableRow(row, fullText));
      }
    }

    return {
      headerRows,
      bodyRows,
      confidence: table.confidence || 0,
    };
  }

  /**
   * Parse table row
   */
  private parseTableRow(row: any, fullText: string): TableRow {
    const cells: TableCell[] = [];

    if (row.cells) {
      for (const cell of row.cells) {
        cells.push({
          text: this.extractTextFromLayout(cell.layout, fullText),
          confidence: cell.layout?.confidence || 0,
          rowSpan: cell.rowSpan,
          colSpan: cell.colSpan,
        });
      }
    }

    return { cells };
  }

  /**
   * Parse page information
   */
  private parsePage(page: any, fullText: string): DocumentPage {
    const blocks: TextBlock[] = [];

    if (page.blocks) {
      for (const block of page.blocks) {
        blocks.push({
          text: this.extractTextFromLayout(block.layout, fullText),
          confidence: block.layout?.confidence || 0,
          boundingBox: this.extractBoundingPoly(block.layout),
        });
      }
    }

    return {
      pageNumber: page.pageNumber || 1,
      width: page.dimension?.width || 0,
      height: page.dimension?.height || 0,
      blocks,
    };
  }

  /**
   * Extract text from layout
   */
  private extractTextFromLayout(layout: any, fullText: string): string {
    if (!layout || !layout.textAnchor) return '';

    const { textSegments } = layout.textAnchor;
    if (!textSegments || textSegments.length === 0) return '';

    let text = '';
    for (const segment of textSegments) {
      const startIndex = parseInt(segment.startIndex || '0');
      const endIndex = parseInt(segment.endIndex || '0');
      text += fullText.substring(startIndex, endIndex);
    }

    return text.trim();
  }

  /**
   * Extract bounding polygon
   */
  private extractBoundingPoly(layout: any): BoundingPoly {
    if (!layout || !layout.boundingPoly) {
      return { vertices: [] };
    }

    const vertices = layout.boundingPoly.normalizedVertices || layout.boundingPoly.vertices || [];
    return {
      vertices: vertices.map((v: any) => ({
        x: v.x || 0,
        y: v.y || 0,
      })),
    };
  }

  /**
   * Calculate overall confidence
   */
  private calculateOverallConfidence(document: any): number {
    if (!document.pages || document.pages.length === 0) return 0;

    let totalConfidence = 0;
    let count = 0;

    for (const page of document.pages) {
      if (page.blocks) {
        for (const block of page.blocks) {
          if (block.layout && block.layout.confidence) {
            totalConfidence += block.layout.confidence;
            count++;
          }
        }
      }
    }

    return count > 0 ? totalConfidence / count : 0;
  }

  /**
   * Extract specific entity type
   */
  extractEntity(response: DocumentAIResponse, entityType: string): DocumentEntity | undefined {
    return response.entities.find(e => e.type === entityType);
  }

  /**
   * Extract all entities of a type
   */
  extractEntities(response: DocumentAIResponse, entityType: string): DocumentEntity[] {
    return response.entities.filter(e => e.type === entityType);
  }

  /**
   * Get entity value with confidence check
   */
  getEntityValue(
    response: DocumentAIResponse,
    entityType: string,
    minConfidence: number = 0.85
  ): string | undefined {
    const entity = this.extractEntity(response, entityType);
    if (!entity || entity.confidence < minConfidence) {
      return undefined;
    }
    return entity.normalizedValue?.text || entity.mentionText;
  }

  /**
   * Batch process multiple documents
   */
  async batchProcessDocuments(
    documents: Array<{ buffer: Buffer; mimeType?: string }>,
    concurrency: number = 3
  ): Promise<DocumentAIResponse[]> {
    const results: DocumentAIResponse[] = [];
    const batches: Array<typeof documents> = [];

    // Split into batches
    for (let i = 0; i < documents.length; i += concurrency) {
      batches.push(documents.slice(i, i + concurrency));
    }

    // Process batches
    for (const batch of batches) {
      const batchResults = await Promise.all(
        batch.map(doc => this.processDocument(doc.buffer, doc.mimeType))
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
      // Try to list processors to verify credentials
      const parent = `projects/${this.config.projectId}/locations/${this.config.location}`;
      await this.client.listProcessors({ parent });
      return true;
    } catch (error) {
      console.error('Google Document AI health check failed:', error);
      return false;
    }
  }
}
