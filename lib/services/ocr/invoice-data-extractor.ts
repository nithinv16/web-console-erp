// @ts-nocheck
/**
 * Invoice Data Extractor
 * 
 * Core extraction logic for invoice data from OCR text.
 * Implements intelligent parsing with confidence scoring.
 * 
 * Task: 21.2 - Implement invoice data extraction
 * Task: 21.7 - Add GSTIN validation
 * Requirements: 21.1, 22.1, 22.6
 */

import { gstinPortalValidator, GSTINPortalValidationResult } from './gstin-portal-validator';
import { productMatcher, ProductMatchResult } from './product-matcher';

export interface ExtractedInvoiceData {
  vendorName?: string;
  vendorGSTIN?: string;
  vendorGSTINValidation?: GSTINPortalValidationResult;
  vendorAddress?: string;
  vendorPhone?: string;
  vendorEmail?: string;
  invoiceNumber?: string;
  invoiceDate?: Date;
  dueDate?: Date;
  poNumber?: string;
  lineItems: ExtractedLineItem[];
  subtotal?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  cess?: number;
  totalAmount?: number;
  amountInWords?: string;
  bankDetails?: {
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
  };
  confidence: ConfidenceScores;
  validationFlags: ValidationFlags;
}

export interface ValidationFlags {
  invalidGSTIN: boolean;
  gstinNotFound: boolean;
  gstinCancelled: boolean;
  gstinSuspended: boolean;
  lowConfidence: boolean;
  missingCriticalFields: string[];
}

export interface ExtractedLineItem {
  description: string;
  hsnCode?: string;
  quantity?: number;
  unit?: string;
  rate?: number;
  amount: number;
  taxRate?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  confidence: number;
  productMatch?: ProductMatchResult;
}

export interface ConfidenceScores {
  overall: number;
  vendorName: number;
  vendorGSTIN: number;
  invoiceNumber: number;
  invoiceDate: number;
  lineItems: number;
  amounts: number;
}

export class InvoiceDataExtractor {
  private confidenceThreshold = 0.85;
  private enableGSTINValidation = true;
  private enableProductMatching = true;

  /**
   * Extract structured invoice data from OCR text
   */
  async extract(rawText: string, structuredData?: any): Promise<ExtractedInvoiceData> {
    const data: ExtractedInvoiceData = {
      lineItems: [],
      confidence: {
        overall: 0,
        vendorName: 0,
        vendorGSTIN: 0,
        invoiceNumber: 0,
        invoiceDate: 0,
        lineItems: 0,
        amounts: 0,
      },
      validationFlags: {
        invalidGSTIN: false,
        gstinNotFound: false,
        gstinCancelled: false,
        gstinSuspended: false,
        lowConfidence: false,
        missingCriticalFields: [],
      },
    };

    // If structured data is provided (from advanced OCR), use it
    if (structuredData) {
      return await this.extractFromStructuredData(structuredData, rawText);
    }

    // Otherwise, extract from raw text
    return await this.extractFromRawText(rawText);
  }

  /**
   * Extract from structured OCR data (Google Document AI, Azure Form Recognizer)
   */
  private async extractFromStructuredData(structuredData: any, rawText: string): Promise<ExtractedInvoiceData> {
    const data: ExtractedInvoiceData = {
      lineItems: [],
      confidence: {
        overall: 0,
        vendorName: 0,
        vendorGSTIN: 0,
        invoiceNumber: 0,
        invoiceDate: 0,
        lineItems: 0,
        amounts: 0,
      },
      validationFlags: {
        invalidGSTIN: false,
        gstinNotFound: false,
        gstinCancelled: false,
        gstinSuspended: false,
        lowConfidence: false,
        missingCriticalFields: [],
      },
    };

    // Extract from structured entities
    if (structuredData.entities) {
      for (const entity of structuredData.entities) {
        this.mapEntityToData(entity, data);
      }
    }

    // Fallback to raw text for missing fields
    if (!data.vendorName) {
      data.vendorName = this.extractVendorName(rawText);
    }
    if (!data.vendorGSTIN) {
      data.vendorGSTIN = this.extractGSTIN(rawText);
    }
    if (!data.invoiceNumber) {
      data.invoiceNumber = this.extractInvoiceNumber(rawText);
    }
    if (!data.invoiceDate) {
      data.invoiceDate = this.extractInvoiceDate(rawText);
    }
    if (data.lineItems.length === 0) {
      data.lineItems = this.extractLineItems(rawText);
    }
    if (!data.totalAmount) {
      data.totalAmount = this.extractAmount(rawText, ['total', 'grand total', 'net amount', 'amount payable']);
    }

    // Validate GSTIN if present
    if (data.vendorGSTIN && this.enableGSTINValidation) {
      await this.validateAndEnrichGSTIN(data);
    }

    // Match products to catalog
    if (this.enableProductMatching && data.lineItems.length > 0) {
      await this.matchProductsToCatalog(data);
    }

    // Calculate confidence
    data.confidence = this.calculateConfidence(data);

    // Set validation flags
    this.setValidationFlags(data);

    return data;
  }

  /**
   * Map OCR entity to invoice data
   */
  private mapEntityToData(entity: any, data: ExtractedInvoiceData): void {
    const type = entity.type?.toLowerCase() || '';
    const value = entity.mentionText || entity.normalizedValue?.text || '';
    const confidence = entity.confidence || 0;

    switch (type) {
      case 'supplier_name':
      case 'vendor_name':
        data.vendorName = value;
        data.confidence.vendorName = confidence;
        break;
      
      case 'supplier_tax_id':
      case 'vendor_tax_id':
      case 'gstin':
        data.vendorGSTIN = value;
        data.confidence.vendorGSTIN = confidence;
        break;
      
      case 'supplier_address':
      case 'vendor_address':
        data.vendorAddress = value;
        break;
      
      case 'invoice_id':
      case 'invoice_number':
        data.invoiceNumber = value;
        data.confidence.invoiceNumber = confidence;
        break;
      
      case 'invoice_date':
        data.invoiceDate = this.parseDate(value);
        data.confidence.invoiceDate = confidence;
        break;
      
      case 'due_date':
      case 'payment_due_date':
        data.dueDate = this.parseDate(value);
        break;
      
      case 'purchase_order':
      case 'po_number':
        data.poNumber = value;
        break;
      
      case 'total_amount':
      case 'invoice_total':
        data.totalAmount = this.parseAmount(value);
        data.confidence.amounts = confidence;
        break;
      
      case 'subtotal':
      case 'net_amount':
        data.subtotal = this.parseAmount(value);
        break;
      
      case 'total_tax_amount':
        // Try to split into CGST/SGST/IGST
        const taxAmount = this.parseAmount(value);
        if (taxAmount) {
          // Assume equal split for CGST/SGST if not specified
          data.cgst = taxAmount / 2;
          data.sgst = taxAmount / 2;
        }
        break;
      
      case 'line_item':
        const lineItem = this.parseLineItemEntity(entity);
        if (lineItem) {
          data.lineItems.push(lineItem);
        }
        break;
    }
  }

  /**
   * Parse line item entity
   */
  private parseLineItemEntity(entity: any): ExtractedLineItem | null {
    const properties = entity.properties || [];
    const lineItem: ExtractedLineItem = {
      description: '',
      amount: 0,
      confidence: entity.confidence || 0.7,
    };

    for (const prop of properties) {
      const type = prop.type?.toLowerCase() || '';
      const value = prop.mentionText || prop.normalizedValue?.text || '';

      switch (type) {
        case 'line_item/description':
        case 'description':
          lineItem.description = value;
          break;
        
        case 'line_item/product_code':
        case 'hsn_code':
          lineItem.hsnCode = value;
          break;
        
        case 'line_item/quantity':
        case 'quantity':
          lineItem.quantity = parseFloat(value);
          break;
        
        case 'line_item/unit':
        case 'unit':
          lineItem.unit = value;
          break;
        
        case 'line_item/unit_price':
        case 'rate':
          lineItem.rate = this.parseAmount(value);
          break;
        
        case 'line_item/amount':
        case 'amount':
          lineItem.amount = this.parseAmount(value) || 0;
          break;
        
        case 'line_item/tax_rate':
        case 'tax_rate':
          lineItem.taxRate = parseFloat(value);
          break;
      }
    }

    return lineItem.description && lineItem.amount > 0 ? lineItem : null;
  }

  /**
   * Extract from raw OCR text
   */
  private async extractFromRawText(rawText: string): Promise<ExtractedInvoiceData> {
    const data: ExtractedInvoiceData = {
      lineItems: [],
      confidence: {
        overall: 0,
        vendorName: 0,
        vendorGSTIN: 0,
        invoiceNumber: 0,
        invoiceDate: 0,
        lineItems: 0,
        amounts: 0,
      },
      validationFlags: {
        invalidGSTIN: false,
        gstinNotFound: false,
        gstinCancelled: false,
        gstinSuspended: false,
        lowConfidence: false,
        missingCriticalFields: [],
      },
    };

    // Extract vendor information
    data.vendorName = this.extractVendorName(rawText);
    data.vendorGSTIN = this.extractGSTIN(rawText);
    data.vendorAddress = this.extractAddress(rawText);
    data.vendorPhone = this.extractPhone(rawText);
    data.vendorEmail = this.extractEmail(rawText);

    // Extract invoice details
    data.invoiceNumber = this.extractInvoiceNumber(rawText);
    data.invoiceDate = this.extractInvoiceDate(rawText);
    data.dueDate = this.extractDueDate(rawText);
    data.poNumber = this.extractPONumber(rawText);

    // Extract line items
    data.lineItems = this.extractLineItems(rawText);

    // Extract amounts
    data.subtotal = this.extractAmount(rawText, ['subtotal', 'sub total', 'sub-total', 'taxable amount']);
    data.cgst = this.extractAmount(rawText, ['cgst', 'c.g.s.t', 'central gst']);
    data.sgst = this.extractAmount(rawText, ['sgst', 's.g.s.t', 'state gst']);
    data.igst = this.extractAmount(rawText, ['igst', 'i.g.s.t', 'integrated gst']);
    data.cess = this.extractAmount(rawText, ['cess']);
    data.totalAmount = this.extractAmount(rawText, ['total', 'grand total', 'net amount', 'amount payable', 'total amount']);
    data.amountInWords = this.extractAmountInWords(rawText);

    // Extract bank details
    data.bankDetails = this.extractBankDetails(rawText);

    // Validate GSTIN if present
    if (data.vendorGSTIN && this.enableGSTINValidation) {
      await this.validateAndEnrichGSTIN(data);
    }

    // Match products to catalog
    if (this.enableProductMatching && data.lineItems.length > 0) {
      await this.matchProductsToCatalog(data);
    }

    // Calculate confidence scores
    data.confidence = this.calculateConfidence(data);

    // Set validation flags
    this.setValidationFlags(data);

    return data;
  }

  /**
   * Extract vendor name
   */
  private extractVendorName(text: string): string | undefined {
    const patterns = [
      // Look for company name with Pvt Ltd, Ltd, etc.
      /(?:vendor|supplier|from|bill from|sold by|billed by)[:\s]+([A-Z][A-Za-z\s&.()]+(?:Pvt\.?\s*Ltd\.?|Ltd\.?|Private Limited|Limited|LLP|Partnership))/i,
      // Look for company name at the start
      /^([A-Z][A-Za-z\s&.()]+(?:Pvt\.?\s*Ltd\.?|Ltd\.?|Private Limited|Limited|LLP|Partnership))/m,
      // Look for company name before GSTIN
      /([A-Z][A-Za-z\s&.()]+(?:Pvt\.?\s*Ltd\.?|Ltd\.?|Private Limited|Limited|LLP|Partnership))\s*GSTIN?/i,
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        return match[1].trim();
      }
    }

    return undefined;
  }

  /**
   * Extract GSTIN
   */
  private extractGSTIN(text: string): string | undefined {
    const pattern = /GSTIN?[:\s]*([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})/i;
    const match = text.match(pattern);
    return match ? match[1].toUpperCase() : undefined;
  }

  /**
   * Extract address
   */
  private extractAddress(text: string): string | undefined {
    const pattern = /(?:address|addr)[:\s]+([^\n]+(?:\n[^\n]+){0,3})/i;
    const match = text.match(pattern);
    return match ? match[1].trim().replace(/\n/g, ', ') : undefined;
  }

  /**
   * Extract phone number
   */
  private extractPhone(text: string): string | undefined {
    const pattern = /(?:phone|tel|mobile|contact|call)[:\s]*([+]?[0-9\s-]{10,15})/i;
    const match = text.match(pattern);
    return match ? match[1].trim().replace(/\s/g, '') : undefined;
  }

  /**
   * Extract email
   */
  private extractEmail(text: string): string | undefined {
    const pattern = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/;
    const match = text.match(pattern);
    return match ? match[1].toLowerCase() : undefined;
  }

  /**
   * Extract invoice number
   */
  private extractInvoiceNumber(text: string): string | undefined {
    const patterns = [
      /(?:invoice|bill|inv)[#\s]*(?:no|number|num)?[:\s]*([A-Z0-9/-]+)/i,
      /(?:no|number)[:\s]*([A-Z0-9/-]+)/i,
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        return match[1].trim();
      }
    }

    return undefined;
  }

  /**
   * Extract invoice date
   */
  private extractInvoiceDate(text: string): Date | undefined {
    const patterns = [
      /(?:invoice|bill)?\s*date[:\s]*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i,
      /date[:\s]*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i,
      /dated[:\s]*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i,
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        return this.parseDate(match[1]);
      }
    }

    return undefined;
  }

  /**
   * Extract due date
   */
  private extractDueDate(text: string): Date | undefined {
    const pattern = /due\s*date[:\s]*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i;
    const match = text.match(pattern);
    return match ? this.parseDate(match[1]) : undefined;
  }

  /**
   * Extract PO number
   */
  private extractPONumber(text: string): string | undefined {
    const pattern = /(?:po|purchase order)[#\s]*(?:no|number)?[:\s]*([A-Z0-9/-]+)/i;
    const match = text.match(pattern);
    return match ? match[1].trim() : undefined;
  }

  /**
   * Extract line items from table
   */
  private extractLineItems(text: string): ExtractedLineItem[] {
    const items: ExtractedLineItem[] = [];
    const lines = text.split('\n');
    let inTable = false;

    for (const line of lines) {
      // Detect table start
      if (/(?:description|item|product|particulars|s\.?no)/i.test(line)) {
        inTable = true;
        continue;
      }

      // Detect table end
      if (/(?:subtotal|sub total|total|cgst|sgst|igst|taxable|tax amount)/i.test(line)) {
        inTable = false;
        continue;
      }

      if (inTable) {
        const item = this.parseLineItem(line);
        if (item) {
          items.push(item);
        }
      }
    }

    return items;
  }

  /**
   * Parse single line item
   */
  private parseLineItem(line: string): ExtractedLineItem | null {
    // Split by multiple spaces or tabs
    const parts = line.trim().split(/\s{2,}|\t/);
    
    if (parts.length < 2) return null;

    const item: ExtractedLineItem = {
      description: parts[0],
      amount: 0,
      confidence: 0.7,
    };

    // Try to find numeric values
    for (let i = 1; i < parts.length; i++) {
      const part = parts[i].replace(/,/g, '');
      
      // HSN code (4-8 digits)
      if (/^\d{4,8}$/.test(part) && !item.hsnCode) {
        item.hsnCode = part;
      }
      // Quantity
      else if (/^\d+(\.\d+)?$/.test(part) && !item.quantity) {
        item.quantity = parseFloat(part);
      }
      // Amount (last numeric value is usually the amount)
      else if (/^\d+(\.\d+)?$/.test(part)) {
        const value = parseFloat(part);
        if (!item.rate) {
          item.rate = value;
        } else {
          item.amount = value;
        }
      }
    }

    return item.amount > 0 ? item : null;
  }

  /**
   * Extract amount by keywords
   */
  private extractAmount(text: string, keywords: string[]): number | undefined {
    for (const keyword of keywords) {
      const pattern = new RegExp(`${keyword}[:\\s]*(?:Rs\\.?|₹)?\\s*([0-9,]+\\.?[0-9]*)`, 'i');
      const match = text.match(pattern);
      if (match) {
        return this.parseAmount(match[1]);
      }
    }
    return undefined;
  }

  /**
   * Extract amount in words
   */
  private extractAmountInWords(text: string): string | undefined {
    const pattern = /(?:amount in words|rupees in words)[:\s]*([^\n]+)/i;
    const match = text.match(pattern);
    return match ? match[1].trim() : undefined;
  }

  /**
   * Extract bank details
   */
  private extractBankDetails(text: string): ExtractedInvoiceData['bankDetails'] {
    const bankName = text.match(/bank[:\s]*([A-Za-z\s]+(?:Bank|bank))/i)?.[1]?.trim();
    const accountNumber = text.match(/(?:account|a\/c)[#\s]*(?:no|number)?[:\s]*([0-9]+)/i)?.[1];
    const ifscCode = text.match(/ifsc[:\s]*([A-Z]{4}0[A-Z0-9]{6})/i)?.[1];

    if (bankName || accountNumber || ifscCode) {
      return { bankName, accountNumber, ifscCode };
    }

    return undefined;
  }

  /**
   * Parse date string
   */
  private parseDate(dateStr: string): Date | undefined {
    const parts = dateStr.split(/[/-]/);
    if (parts.length !== 3) return undefined;

    const day = parseInt(parts[0]);
    const month = parseInt(parts[1]) - 1;
    let year = parseInt(parts[2]);

    if (year < 100) {
      year += year < 50 ? 2000 : 1900;
    }

    const date = new Date(year, month, day);
    return isNaN(date.getTime()) ? undefined : date;
  }

  /**
   * Parse amount string
   */
  private parseAmount(amountStr: string): number | undefined {
    const cleaned = amountStr.replace(/[,₹Rs.]/g, '').trim();
    const amount = parseFloat(cleaned);
    return isNaN(amount) ? undefined : amount;
  }

  /**
   * Calculate confidence scores
   */
  private calculateConfidence(data: ExtractedInvoiceData): ConfidenceScores {
    const confidence: ConfidenceScores = {
      overall: 0,
      vendorName: data.vendorName ? 0.9 : 0,
      vendorGSTIN: data.vendorGSTIN ? (this.validateGSTIN(data.vendorGSTIN) ? 0.95 : 0.5) : 0,
      invoiceNumber: data.invoiceNumber ? 0.9 : 0,
      invoiceDate: data.invoiceDate ? 0.9 : 0,
      lineItems: data.lineItems.length > 0 ? 0.8 : 0,
      amounts: data.totalAmount ? 0.9 : 0,
    };

    // Calculate overall confidence
    const scores = [
      confidence.vendorName,
      confidence.vendorGSTIN,
      confidence.invoiceNumber,
      confidence.invoiceDate,
      confidence.lineItems,
      confidence.amounts,
    ].filter(s => s > 0);

    confidence.overall = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;

    return confidence;
  }

  /**
   * Validate GSTIN format
   */
  private validateGSTIN(gstin: string): boolean {
    const pattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    return pattern.test(gstin);
  }

  /**
   * Validate and enrich GSTIN data
   */
  private async validateAndEnrichGSTIN(data: ExtractedInvoiceData): Promise<void> {
    if (!data.vendorGSTIN) return;

    try {
      const validation = await gstinPortalValidator.validateWithPortal(data.vendorGSTIN);
      data.vendorGSTINValidation = validation;

      // Enrich vendor name if not present or if portal provides better data
      if (validation.businessName && (!data.vendorName || data.confidence.vendorName < 0.7)) {
        data.vendorName = validation.businessName;
        data.confidence.vendorName = 0.95; // High confidence from portal
      }

      // Update GSTIN confidence based on validation
      if (validation.valid && validation.portalValidated) {
        data.confidence.vendorGSTIN = 0.98; // Very high confidence
      } else if (validation.valid && !validation.portalValidated) {
        data.confidence.vendorGSTIN = 0.85; // Good confidence (local validation only)
      } else {
        data.confidence.vendorGSTIN = 0.3; // Low confidence (invalid)
      }
    } catch (error) {
      console.error('GSTIN validation error:', error);
      // Don't fail the extraction, just log the error
      data.confidence.vendorGSTIN = 0.5; // Medium confidence (validation failed)
    }
  }

  /**
   * Set validation flags based on extracted data
   */
  private setValidationFlags(data: ExtractedInvoiceData): void {
    const flags = data.validationFlags;

    // Check GSTIN validation
    if (data.vendorGSTINValidation) {
      const validation = data.vendorGSTINValidation;
      
      flags.invalidGSTIN = !validation.valid;
      flags.gstinNotFound = validation.portalStatus === 'not_found';
      flags.gstinCancelled = validation.portalStatus === 'cancelled';
      flags.gstinSuspended = validation.portalStatus === 'suspended';
    } else if (data.vendorGSTIN) {
      // If GSTIN present but not validated, mark as potentially invalid
      flags.invalidGSTIN = !this.validateGSTIN(data.vendorGSTIN);
    }

    // Check overall confidence
    flags.lowConfidence = data.confidence.overall < this.confidenceThreshold;

    // Check for missing critical fields
    const criticalFields: Array<{ field: keyof ExtractedInvoiceData; name: string }> = [
      { field: 'vendorName', name: 'Vendor Name' },
      { field: 'vendorGSTIN', name: 'Vendor GSTIN' },
      { field: 'invoiceNumber', name: 'Invoice Number' },
      { field: 'invoiceDate', name: 'Invoice Date' },
      { field: 'totalAmount', name: 'Total Amount' },
    ];

    for (const { field, name } of criticalFields) {
      if (!data[field]) {
        flags.missingCriticalFields.push(name);
      }
    }
  }

  /**
   * Get validation summary
   */
  getValidationSummary(data: ExtractedInvoiceData): {
    needsReview: boolean;
    issues: string[];
    warnings: string[];
  } {
    const issues: string[] = [];
    const warnings: string[] = [];
    const flags = data.validationFlags;

    // Critical issues
    if (flags.invalidGSTIN) {
      issues.push('Invalid GSTIN format or checksum');
    }
    if (flags.gstinNotFound) {
      issues.push('GSTIN not found on GST portal');
    }
    if (flags.gstinCancelled) {
      issues.push('GSTIN is cancelled on GST portal');
    }
    if (flags.gstinSuspended) {
      issues.push('GSTIN is suspended on GST portal');
    }
    if (flags.missingCriticalFields.length > 0) {
      issues.push(`Missing critical fields: ${flags.missingCriticalFields.join(', ')}`);
    }

    // Warnings
    if (flags.lowConfidence) {
      warnings.push(`Low extraction confidence: ${(data.confidence.overall * 100).toFixed(1)}%`);
    }
    if (data.vendorGSTINValidation?.warnings) {
      warnings.push(...data.vendorGSTINValidation.warnings);
    }
    if (data.confidence.vendorGSTIN < 0.7 && data.vendorGSTIN) {
      warnings.push('Low confidence in GSTIN extraction - verify manually');
    }
    if (data.confidence.amounts < 0.7) {
      warnings.push('Low confidence in amount extraction - verify manually');
    }

    return {
      needsReview: issues.length > 0 || flags.lowConfidence,
      issues,
      warnings,
    };
  }

  /**
   * Match extracted line items to product catalog
   */
  private async matchProductsToCatalog(data: ExtractedInvoiceData): Promise<void> {
    try {
      for (const lineItem of data.lineItems) {
        const matchResult = await productMatcher.matchProduct(
          lineItem.description,
          lineItem.hsnCode,
          {
            vendorName: data.vendorName,
            quantity: lineItem.quantity,
            rate: lineItem.rate,
            unit: lineItem.unit,
          }
        );

        lineItem.productMatch = matchResult;
      }
    } catch (error) {
      console.error('Product matching error:', error);
      // Don't fail the extraction, just log the error
    }
  }

  /**
   * Enable/disable GSTIN validation
   */
  setGSTINValidationEnabled(enabled: boolean): void {
    this.enableGSTINValidation = enabled;
  }

  /**
   * Enable/disable product matching
   */
  setProductMatchingEnabled(enabled: boolean): void {
    this.enableProductMatching = enabled;
  }

  /**
   * Set confidence threshold
   */
  setConfidenceThreshold(threshold: number): void {
    this.confidenceThreshold = threshold;
  }
}

export const invoiceDataExtractor = new InvoiceDataExtractor();
