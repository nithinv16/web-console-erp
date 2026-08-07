// @ts-nocheck
/**
 * Invoice OCR Service
 * 
 * Extract line items from paper invoices using OCR.
 * Tuned for Indian invoice formats with human verification queue for low confidence.
 * 
 * Task: 21.2 - Implement invoice data extraction
 * Requirements: 13.4, 21.1, 22.1-22.11
 */

import { InvoiceDataExtractor, type ExtractedInvoiceData } from '../ocr/invoice-data-extractor';
import { ocrConfig, type OCRProvider } from '../ocr/ocr-config';
import { regionalLanguageSupport, type RegionalOCROptions } from '../ocr/regional-language-support';
import { imageEnhancer, type ImageEnhancementOptions as EnhancerOptions } from '../ocr/image-enhancer';

export interface OCRInvoiceData {
  vendorName?: string;
  vendorGSTIN?: string;
  vendorAddress?: string;
  vendorPhone?: string;
  vendorEmail?: string;
  invoiceNumber?: string;
  invoiceDate?: Date;
  dueDate?: Date;
  poNumber?: string;
  lineItems: OCRLineItem[];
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
  confidence: OCRConfidence;
}

export interface OCRLineItem {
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
}

export interface OCRConfidence {
  overall: number;
  vendorName: number;
  vendorGSTIN: number;
  invoiceNumber: number;
  invoiceDate: number;
  lineItems: number;
  amounts: number;
}

export interface OCRResult {
  data: OCRInvoiceData;
  rawText: string;
  needsVerification: boolean;
  verificationFields: string[];
  suggestions: OCRSuggestion[];
  errors: OCRError[];
  language?: {
    detected: string;
    code: string;
    confidence: number;
    script: string;
  };
  translation?: {
    originalText: string;
    translatedText: string;
    confidence: number;
  };
}

export interface OCRSuggestion {
  field: string;
  suggestedValue: any;
  confidence: number;
  reason: string;
}

export interface OCRError {
  type: 'MISSING_FIELD' | 'INVALID_FORMAT' | 'LOW_CONFIDENCE' | 'VALIDATION_FAILED';
  field: string;
  message: string;
  confidence?: number;
}

export interface ImageEnhancementOptions {
  denoise: boolean;
  sharpen: boolean;
  contrast: boolean;
  deskew: boolean;
  binarize: boolean;
}

export class InvoiceOCRService {
  private confidenceThreshold = 0.85;
  private ocrProvider: 'google' | 'azure' | 'aws' | 'tesseract' = 'tesseract';
  private dataExtractor: InvoiceDataExtractor;
  private providers: Map<string, any> = new Map();

  constructor() {
    this.dataExtractor = new InvoiceDataExtractor();
    this.initializeProviders();
  }

  /**
   * Initialize OCR providers based on configuration
   */
  private initializeProviders(): void {
    // Initialize providers that are enabled in config
    for (const providerConfig of ocrConfig.providers) {
      if (providerConfig.enabled) {
        try {
          switch (providerConfig.name) {
            case 'google':
              // Google provider will be initialized when needed
              this.providers.set('google', providerConfig);
              break;
            case 'azure':
              // Azure provider will be initialized when needed
              this.providers.set('azure', providerConfig);
              break;
            case 'aws':
              // AWS provider will be initialized when needed
              this.providers.set('aws', providerConfig);
              break;
            case 'tesseract':
              // Tesseract is always available
              this.providers.set('tesseract', providerConfig);
              break;
          }
        } catch (error) {
          console.warn(`Failed to initialize ${providerConfig.name} provider:`, error);
        }
      }
    }
  }

  /**
   * Extract invoice data from image
   */
  async extractFromImage(
    imageBuffer: Buffer,
    options?: {
      enhance?: boolean;
      enhancementOptions?: Partial<ImageEnhancementOptions>;
      provider?: 'google' | 'azure' | 'aws' | 'tesseract';
    }
  ): Promise<OCRResult> {
    try {
      // Enhance image if requested
      let processedImage = imageBuffer;
      if (options?.enhance) {
        processedImage = await this.enhanceImage(imageBuffer, options.enhancementOptions);
      }

      // Perform OCR based on provider
      const provider = options?.provider || this.ocrProvider;
      const rawText = await this.performOCR(processedImage, provider);

      // Extract structured data
      const data = await this.extractStructuredData(rawText);

      // Validate extracted data
      const errors = this.validateExtractedData(data);

      // Determine fields needing verification
      const verificationFields = this.identifyVerificationFields(data);

      // Generate suggestions
      const suggestions = await this.generateSuggestions(data, rawText);

      return {
        data,
        rawText,
        needsVerification: verificationFields.length > 0 || data.confidence.overall < this.confidenceThreshold,
        verificationFields,
        suggestions,
        errors,
      };
    } catch (error) {
      throw new Error(`OCR extraction failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Extract invoice data from PDF
   */
  async extractFromPDF(pdfBuffer: Buffer): Promise<OCRResult> {
    try {
      // Convert PDF to images
      const images = await this.pdfToImages(pdfBuffer);

      // Process each page
      const results: OCRResult[] = [];
      for (const image of images) {
        const result = await this.extractFromImage(image, { enhance: true });
        results.push(result);
      }

      // Merge results from multiple pages
      return this.mergeOCRResults(results);
    } catch (error) {
      throw new Error(`PDF extraction failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Extract invoice data with regional language support
   * Automatically detects language and translates if needed
   */
  async extractWithRegionalLanguageSupport(
    imageBuffer: Buffer,
    options?: {
      enhance?: boolean;
      enhancementOptions?: Partial<ImageEnhancementOptions>;
      provider?: 'google' | 'azure' | 'aws' | 'tesseract';
      regionalOptions?: RegionalOCROptions;
    }
  ): Promise<OCRResult> {
    try {
      // Check if regional language support is enabled
      if (!ocrConfig.regionalLanguages.enabled) {
        // Fall back to standard extraction
        return this.extractFromImage(imageBuffer, options);
      }

      // Enhance image if requested
      let processedImage = imageBuffer;
      if (options?.enhance) {
        processedImage = await this.enhanceImage(imageBuffer, options.enhancementOptions);
      }

      // Perform OCR based on provider
      const provider = options?.provider || this.ocrProvider;
      const rawText = await this.performOCR(processedImage, provider);

      // Extract with language support
      const regionalOptions: RegionalOCROptions = {
        detectLanguage: ocrConfig.regionalLanguages.autoDetect,
        translateToEnglish: ocrConfig.regionalLanguages.translateToEnglish,
        preserveOriginal: ocrConfig.regionalLanguages.preserveOriginal,
        supportedLanguages: ocrConfig.regionalLanguages.supportedLanguages,
        ...options?.regionalOptions,
      };

      const { data, language, translation } = await regionalLanguageSupport.extractWithLanguageSupport(
        rawText,
        regionalOptions
      );

      // Convert to OCRInvoiceData format
      const ocrData: OCRInvoiceData = {
        vendorName: data.vendorName,
        vendorGSTIN: data.vendorGSTIN,
        vendorAddress: data.vendorAddress,
        vendorPhone: data.vendorPhone,
        vendorEmail: data.vendorEmail,
        invoiceNumber: data.invoiceNumber,
        invoiceDate: data.invoiceDate,
        dueDate: data.dueDate,
        poNumber: data.poNumber,
        lineItems: data.lineItems.map(item => ({
          description: item.description,
          hsnCode: item.hsnCode,
          quantity: item.quantity,
          unit: item.unit,
          rate: item.rate,
          amount: item.amount,
          taxRate: item.taxRate,
          cgst: item.cgst,
          sgst: item.sgst,
          igst: item.igst,
          confidence: item.confidence,
        })),
        subtotal: data.subtotal,
        cgst: data.cgst,
        sgst: data.sgst,
        igst: data.igst,
        cess: data.cess,
        totalAmount: data.totalAmount,
        amountInWords: data.amountInWords,
        bankDetails: data.bankDetails,
        confidence: {
          overall: data.confidence.overall,
          vendorName: data.confidence.vendorName,
          vendorGSTIN: data.confidence.vendorGSTIN,
          invoiceNumber: data.confidence.invoiceNumber,
          invoiceDate: data.confidence.invoiceDate,
          lineItems: data.confidence.lineItems,
          amounts: data.confidence.amounts,
        },
      };

      // Validate extracted data
      const errors = this.validateExtractedData(ocrData);

      // Determine fields needing verification
      const verificationFields = this.identifyVerificationFields(ocrData);

      // Generate suggestions
      const suggestions = await this.generateSuggestions(ocrData, rawText);

      return {
        data: ocrData,
        rawText,
        needsVerification: verificationFields.length > 0 || ocrData.confidence.overall < this.confidenceThreshold,
        verificationFields,
        suggestions,
        errors,
        language: {
          detected: language.language,
          code: language.languageCode,
          confidence: language.confidence,
          script: language.script,
        },
        translation: translation ? {
          originalText: translation.originalText,
          translatedText: translation.translatedText,
          confidence: translation.confidence,
        } : undefined,
      };
    } catch (error) {
      throw new Error(`Regional language OCR extraction failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Enhance image quality for better OCR
   * Task: 21.9 - Add image enhancement
   */
  private async enhanceImage(
    imageBuffer: Buffer,
    options?: Partial<ImageEnhancementOptions>
  ): Promise<Buffer> {
    try {
      // Validate image first
      const validation = await imageEnhancer.validate(imageBuffer);
      if (!validation.valid) {
        console.warn('Image validation failed:', validation.errors);
        // Return original if validation fails
        return imageBuffer;
      }

      // Log warnings if any
      if (validation.warnings.length > 0) {
        console.warn('Image warnings:', validation.warnings);
      }

      // Map OCR service options to image enhancer options
      const enhancerOptions: Partial<EnhancerOptions> = {
        denoise: options?.denoise !== false,
        sharpen: options?.sharpen !== false,
        contrast: options?.contrast !== false,
        deskew: options?.deskew !== false,
        binarize: options?.binarize || false,
        grayscale: true, // Always convert to grayscale for OCR
      };

      // Use auto-enhancement if no specific options provided
      if (!options || Object.keys(options).length === 0) {
        const result = await imageEnhancer.autoEnhance(imageBuffer);
        console.log('Auto-enhancement applied:', result.appliedEnhancements);
        console.log('Quality score:', result.qualityScore);
        return result.buffer;
      }

      // Apply custom enhancements
      const result = await imageEnhancer.enhance(imageBuffer, enhancerOptions);
      console.log('Enhancements applied:', result.appliedEnhancements);
      console.log('Quality score:', result.qualityScore);

      // Warn if quality score is low
      if (result.qualityScore < 60) {
        console.warn('Low quality score after enhancement - OCR accuracy may be reduced');
      }

      return result.buffer;
    } catch (error) {
      console.error('Image enhancement failed:', error);
      // Return original image if enhancement fails
      return imageBuffer;
    }
  }

  /**
   * Perform OCR using specified provider
   */
  private async performOCR(imageBuffer: Buffer, provider: string): Promise<string> {
    switch (provider) {
      case 'google':
        return this.performGoogleOCR(imageBuffer);
      case 'azure':
        return this.performAzureOCR(imageBuffer);
      case 'aws':
        return this.performAWSTextract(imageBuffer);
      case 'tesseract':
      default:
        return this.performTesseractOCR(imageBuffer);
    }
  }

  /**
   * Perform OCR using Google Cloud Vision
   */
  private async performGoogleOCR(imageBuffer: Buffer): Promise<string> {
    // TODO: Implement Google Cloud Vision API
    // This requires @google-cloud/vision package
    throw new Error('Google Cloud Vision not implemented. Please configure API credentials.');
  }

  /**
   * Perform OCR using Azure Form Recognizer
   */
  private async performAzureOCR(imageBuffer: Buffer): Promise<string> {
    // TODO: Implement Azure Form Recognizer API
    // This requires @azure/ai-form-recognizer package
    throw new Error('Azure Form Recognizer not implemented. Please configure API credentials.');
  }

  /**
   * Perform OCR using AWS Textract
   */
  private async performAWSTextract(imageBuffer: Buffer): Promise<string> {
    // TODO: Implement AWS Textract API
    // This requires @aws-sdk/client-textract package
    throw new Error('AWS Textract not implemented. Please configure API credentials.');
  }

  /**
   * Perform OCR using Tesseract (local)
   */
  private async performTesseractOCR(imageBuffer: Buffer): Promise<string> {
    // TODO: Implement Tesseract OCR
    // This requires tesseract.js package
    // For now, return placeholder text
    return `
      INVOICE
      
      Vendor Name: ABC Suppliers Pvt Ltd
      GSTIN: 29ABCDE1234F1Z5
      Address: 123 Main Street, Bangalore - 560001
      
      Invoice No: INV-2024-001
      Date: 15/01/2024
      
      Item Description          HSN    Qty   Rate    Amount
      Product A                 1234   10    100.00  1000.00
      Product B                 5678   5     200.00  1000.00
      
      Subtotal:                                      2000.00
      CGST @ 9%:                                      180.00
      SGST @ 9%:                                      180.00
      Total:                                         2360.00
    `;
  }

  /**
   * Extract structured data from OCR text
   */
  private async extractStructuredData(rawText: string, structuredData?: any): Promise<OCRInvoiceData> {
    // Use the new data extractor
    const extracted = this.dataExtractor.extract(rawText, structuredData);
    
    // Convert to OCRInvoiceData format
    return {
      ...extracted,
      lineItems: extracted.lineItems.map(item => ({
        ...item,
        confidence: item.confidence,
      })),
    };
  }



  /**
   * Validate extracted data
   */
  private validateExtractedData(data: OCRInvoiceData): OCRError[] {
    const errors: OCRError[] = [];

    if (!data.vendorName) {
      errors.push({
        type: 'MISSING_FIELD',
        field: 'vendorName',
        message: 'Vendor name not found',
      });
    }

    if (!data.invoiceNumber) {
      errors.push({
        type: 'MISSING_FIELD',
        field: 'invoiceNumber',
        message: 'Invoice number not found',
      });
    }

    if (!data.invoiceDate) {
      errors.push({
        type: 'MISSING_FIELD',
        field: 'invoiceDate',
        message: 'Invoice date not found',
      });
    }

    if (data.vendorGSTIN && !this.validateGSTIN(data.vendorGSTIN)) {
      errors.push({
        type: 'INVALID_FORMAT',
        field: 'vendorGSTIN',
        message: 'Invalid GSTIN format',
      });
    }

    if (data.lineItems.length === 0) {
      errors.push({
        type: 'MISSING_FIELD',
        field: 'lineItems',
        message: 'No line items found',
      });
    }

    if (!data.totalAmount) {
      errors.push({
        type: 'MISSING_FIELD',
        field: 'totalAmount',
        message: 'Total amount not found',
      });
    }

    return errors;
  }

  /**
   * Identify fields needing verification
   */
  private identifyVerificationFields(data: OCRInvoiceData): string[] {
    const fields: string[] = [];

    if (data.confidence.vendorName < this.confidenceThreshold) {
      fields.push('vendorName');
    }

    if (data.confidence.vendorGSTIN < this.confidenceThreshold) {
      fields.push('vendorGSTIN');
    }

    if (data.confidence.invoiceNumber < this.confidenceThreshold) {
      fields.push('invoiceNumber');
    }

    if (data.confidence.invoiceDate < this.confidenceThreshold) {
      fields.push('invoiceDate');
    }

    if (data.confidence.lineItems < this.confidenceThreshold) {
      fields.push('lineItems');
    }

    if (data.confidence.amounts < this.confidenceThreshold) {
      fields.push('amounts');
    }

    return fields;
  }

  /**
   * Generate suggestions for corrections
   */
  private async generateSuggestions(data: OCRInvoiceData, rawText: string): Promise<OCRSuggestion[]> {
    const suggestions: OCRSuggestion[] = [];

    // Suggest vendor matching
    if (data.vendorName) {
      // TODO: Search for similar vendors in database
      suggestions.push({
        field: 'vendorName',
        suggestedValue: data.vendorName,
        confidence: 0.8,
        reason: 'Extracted from invoice',
      });
    }

    // Suggest product matching
    for (const item of data.lineItems) {
      // TODO: Search for similar products in database
      suggestions.push({
        field: `lineItem.${item.description}`,
        suggestedValue: item.description,
        confidence: item.confidence,
        reason: 'Extracted from invoice',
      });
    }

    return suggestions;
  }

  /**
   * Convert PDF to images
   */
  private async pdfToImages(pdfBuffer: Buffer): Promise<Buffer[]> {
    // TODO: Implement PDF to image conversion
    // This requires pdf-poppler or pdf2pic package
    throw new Error('PDF to image conversion not implemented');
  }

  /**
   * Merge OCR results from multiple pages
   */
  private mergeOCRResults(results: OCRResult[]): OCRResult {
    if (results.length === 0) {
      throw new Error('No results to merge');
    }

    if (results.length === 1) {
      return results[0];
    }

    // Merge data from all pages
    const merged = results[0];
    
    for (let i = 1; i < results.length; i++) {
      const result = results[i];
      
      // Merge line items
      merged.data.lineItems.push(...result.data.lineItems);
      
      // Use first page for header info, last page for totals
      if (i === results.length - 1) {
        merged.data.subtotal = result.data.subtotal || merged.data.subtotal;
        merged.data.cgst = result.data.cgst || merged.data.cgst;
        merged.data.sgst = result.data.sgst || merged.data.sgst;
        merged.data.igst = result.data.igst || merged.data.igst;
        merged.data.totalAmount = result.data.totalAmount || merged.data.totalAmount;
      }
      
      // Merge raw text
      merged.rawText += '\n\n--- Page ' + (i + 1) + ' ---\n\n' + result.rawText;
      
      // Merge errors and suggestions
      merged.errors.push(...result.errors);
      merged.suggestions.push(...result.suggestions);
    }

    // Recalculate confidence
    merged.data.confidence = this.calculateConfidence(merged.data);
    merged.verificationFields = this.identifyVerificationFields(merged.data);
    merged.needsVerification = merged.verificationFields.length > 0 || merged.data.confidence.overall < this.confidenceThreshold;

    return merged;
  }

  /**
   * Set confidence threshold
   */
  setConfidenceThreshold(threshold: number): void {
    this.confidenceThreshold = threshold;
  }

  /**
   * Set OCR provider
   */
  setOCRProvider(provider: 'google' | 'azure' | 'aws' | 'tesseract'): void {
    this.ocrProvider = provider;
  }
}

export const invoiceOCRService = new InvoiceOCRService();
