// @ts-nocheck
/**
 * Invoice OCR Service
 * 
 * Service for extracting invoice data using OCR
 * Integrates with OCR providers to extract structured invoice data
 */

import { ExtractedInvoiceData } from './invoice-data-extractor';
import { InvoiceDataExtractor } from './invoice-data-extractor';

export class InvoiceOCRService {
  private extractor: InvoiceDataExtractor;

  constructor() {
    this.extractor = new InvoiceDataExtractor();
  }

  /**
   * Extract invoice data from an image
   */
  async extractInvoice(imageUrl: string, options?: any): Promise<ExtractedInvoiceData> {
    return await this.extractor.extractFromImage(imageUrl, options);
  }

  /**
   * Extract invoice data from a file
   */
  async extractFromFile(file: File | Buffer, options?: any): Promise<ExtractedInvoiceData> {
    return await this.extractor.extractFromFile(file, options);
  }
}

