/**
 * Excel Import System
 * 
 * Enhanced Excel import with automatic column mapping, validation,
 * and support for multiple sheets and complex data structures.
 * 
 * Requirements: 28.3
 */

import { ApiError, ErrorCode } from '@/lib/utils/errors';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface ExcelImportOptions {
  file: File;
  entity_type: string;
  sheet_name?: string;
  has_header: boolean;
  start_row?: number;
  end_row?: number;
  auto_map_columns?: boolean;
  company_id: string;
  user_id: string;
}

export interface ExcelSheet {
  name: string;
  row_count: number;
  column_count: number;
  headers?: string[];
  sample_data?: Array<Record<string, any>>;
}

export interface ColumnMappingSuggestion {
  source_column: string;
  suggested_field: string;
  confidence: number;
  reason: string;
}

export interface ExcelImportResult {
  success: boolean;
  sheets: ExcelSheet[];
  total_rows: number;
  imported_rows: number;
  failed_rows: number;
  errors: Array<{
    row: number;
    column?: string;
    error: string;
  }>;
  warnings: Array<{
    row: number;
    column?: string;
    warning: string;
  }>;
  column_mappings?: ColumnMappingSuggestion[];
}

// ============================================================================
// Excel Import System Class
// ============================================================================

export class ExcelImportSystem {
  private XLSX: any = null;

  /**
   * Initialize the XLSX library.
   *
   * NOTE: the `xlsx` (SheetJS on npm) dependency was intentionally removed from
   * this project: it carries unfixed prototype-pollution and ReDoS advisories and
   * no patched npm release is available. This module has no route or UI consumer,
   * so it was left in place rather than rewritten, and it fails loudly here.
   *
   * To re-enable it, port these call sites to `exceljs` (already a dependency, and
   * used by lib/services/migration/bank-statement-parser.ts) rather than
   * re-adding `xlsx`.
   */
  private async initXLSX(): Promise<void> {
    if (!this.XLSX) {
      try {
        // @ts-ignore - resolved dynamically; intentionally not a declared dependency
        this.XLSX = await import('xlsx');
      } catch (error) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Excel import is unavailable: the xlsx package was removed for security. ' +
          'Port this feature to exceljs to re-enable it.'
        );
      }
    }
  }

  /**
   * Analyze Excel file structure
   * Requirement 28.3: Support Excel file upload
   */
  async analyzeExcelFile(file: File): Promise<ExcelSheet[]> {
    await this.initXLSX();

    const arrayBuffer = await file.arrayBuffer();
    const workbook = this.XLSX.read(arrayBuffer, { type: 'array' });

    const sheets: ExcelSheet[] = [];

    for (const sheetName of workbook.SheetNames) {
      const worksheet = workbook.Sheets[sheetName];
      const range = this.XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
      
      const rowCount = range.e.r - range.s.r + 1;
      const columnCount = range.e.c - range.s.c + 1;

      // Get headers (first row)
      const headers: string[] = [];
      for (let col = range.s.c; col <= range.e.c; col++) {
        const cellAddress = this.XLSX.utils.encode_cell({ r: range.s.r, c: col });
        const cell = worksheet[cellAddress];
        headers.push(cell ? String(cell.v) : `Column${col + 1}`);
      }

      // Get sample data (first 5 rows)
      const jsonData = this.XLSX.utils.sheet_to_json(worksheet, {
        header: headers,
        range: 0,
        defval: null,
        blankrows: false,
      });

      const sampleData = jsonData.slice(0, 5) as Array<Record<string, any>>;

      sheets.push({
        name: sheetName,
        row_count: rowCount,
        column_count: columnCount,
        headers,
        sample_data: sampleData,
      });
    }

    return sheets;
  }

  /**
   * Auto-map columns based on header names
   * Requirement 28.3: Map columns automatically
   */
  autoMapColumns(
    headers: string[],
    entity_type: string
  ): ColumnMappingSuggestion[] {
    const mappings: ColumnMappingSuggestion[] = [];
    const fieldMappings = this.getFieldMappings(entity_type);

    for (const header of headers) {
      const normalizedHeader = this.normalizeColumnName(header);
      
      // Try exact match first
      let bestMatch = fieldMappings.find(
        fm => this.normalizeColumnName(fm.aliases[0]) === normalizedHeader
      );

      if (bestMatch) {
        mappings.push({
          source_column: header,
          suggested_field: bestMatch.field,
          confidence: 1.0,
          reason: 'Exact match',
        });
        continue;
      }

      // Try fuzzy matching with aliases
      for (const fieldMapping of fieldMappings) {
        for (const alias of fieldMapping.aliases) {
          const normalizedAlias = this.normalizeColumnName(alias);
          const similarity = this.calculateSimilarity(normalizedHeader, normalizedAlias);

          if (similarity > 0.7) {
            mappings.push({
              source_column: header,
              suggested_field: fieldMapping.field,
              confidence: similarity,
              reason: `Similar to '${alias}'`,
            });
            break;
          }
        }
      }
    }

    return mappings;
  }

  /**
   * Import data from Excel file
   * Requirement 28.3: Validate data before import
   */
  async importFromExcel(options: ExcelImportOptions): Promise<ExcelImportResult> {
    await this.initXLSX();

    const errors: Array<{ row: number; column?: string; error: string }> = [];
    const warnings: Array<{ row: number; column?: string; warning: string }> = [];

    try {
      const arrayBuffer = await options.file.arrayBuffer();
      const workbook = this.XLSX.read(arrayBuffer, { type: 'array' });

      // Get sheet
      const sheetName = options.sheet_name || workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];

      if (!worksheet) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          `Sheet '${sheetName}' not found`
        );
      }

      // Convert to JSON
      const jsonData = this.XLSX.utils.sheet_to_json(worksheet, {
        header: options.has_header ? undefined : 1,
        defval: null,
        blankrows: false,
        range: options.start_row,
      });

      if (jsonData.length === 0) {
        throw new ApiError(ErrorCode.VALIDATION_ERROR, 'No data found in sheet');
      }

      // Apply row limit if specified
      const dataToImport = options.end_row
        ? jsonData.slice(0, options.end_row - (options.start_row || 0))
        : jsonData;

      // Auto-map columns if requested
      let columnMappings: ColumnMappingSuggestion[] | undefined;
      if (options.auto_map_columns) {
        const headers = Object.keys(dataToImport[0] as Record<string, any>);
        columnMappings = this.autoMapColumns(headers, options.entity_type);
      }

      // Validate data
      const validationResult = this.validateData(
        dataToImport as Array<Record<string, any>>,
        options.entity_type
      );

      errors.push(...validationResult.errors);
      warnings.push(...validationResult.warnings);

      // Get sheets info
      const sheets = await this.analyzeExcelFile(options.file);

      return {
        success: errors.length === 0,
        sheets,
        total_rows: dataToImport.length,
        imported_rows: dataToImport.length - errors.length,
        failed_rows: errors.length,
        errors,
        warnings,
        column_mappings: columnMappings,
      };
    } catch (error) {
      console.error('Error importing Excel file:', error);
      throw error instanceof ApiError
        ? error
        : new ApiError(
            ErrorCode.INTERNAL_ERROR,
            `Failed to import Excel file: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
    }
  }

  /**
   * Validate imported data
   */
  private validateData(
    data: Array<Record<string, any>>,
    entity_type: string
  ): {
    errors: Array<{ row: number; column?: string; error: string }>;
    warnings: Array<{ row: number; column?: string; warning: string }>;
  } {
    const errors: Array<{ row: number; column?: string; error: string }> = [];
    const warnings: Array<{ row: number; column?: string; warning: string }> = [];

    const requiredFields = this.getRequiredFields(entity_type);

    data.forEach((row, index) => {
      const rowNumber = index + 2; // +2 for header row and 0-based index

      // Check required fields
      for (const field of requiredFields) {
        if (!row[field] || row[field] === '') {
          errors.push({
            row: rowNumber,
            column: field,
            error: `Required field '${field}' is missing or empty`,
          });
        }
      }

      // Entity-specific validation
      if (entity_type === 'products') {
        // Validate product-specific fields
        if (row['cost_price'] && row['selling_price']) {
          if (Number(row['cost_price']) > Number(row['selling_price'])) {
            warnings.push({
              row: rowNumber,
              warning: 'Cost price is higher than selling price',
            });
          }
        }

        if (row['hsn_code'] && !/^\d{4,8}$/.test(String(row['hsn_code']))) {
          errors.push({
            row: rowNumber,
            column: 'hsn_code',
            error: 'Invalid HSN code format (should be 4-8 digits)',
          });
        }
      } else if (entity_type === 'customers' || entity_type === 'suppliers') {
        // Validate GST number format
        if (row['gst_number']) {
          const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
          if (!gstRegex.test(String(row['gst_number']))) {
            errors.push({
              row: rowNumber,
              column: 'gst_number',
              error: 'Invalid GST number format',
            });
          }
        }

        // Validate email
        if (row['email']) {
          const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailRegex.test(String(row['email']))) {
            errors.push({
              row: rowNumber,
              column: 'email',
              error: 'Invalid email format',
            });
          }
        }
      }
    });

    return { errors, warnings };
  }

  /**
   * Get required fields for entity type
   */
  private getRequiredFields(entity_type: string): string[] {
    const requiredFieldsMap: Record<string, string[]> = {
      products: ['sku', 'name', 'unit_of_measure', 'cost_price', 'selling_price'],
      customers: ['customer_code', 'name'],
      suppliers: ['supplier_code', 'name'],
      employees: ['employee_code', 'first_name', 'last_name'],
      inventory: ['product_sku', 'warehouse_code', 'quantity'],
    };

    return requiredFieldsMap[entity_type] || [];
  }

  /**
   * Get field mappings for auto-mapping
   */
  private getFieldMappings(entity_type: string): Array<{ field: string; aliases: string[] }> {
    const mappings: Record<string, Array<{ field: string; aliases: string[] }>> = {
      products: [
        { field: 'sku', aliases: ['SKU', 'Product Code', 'Item Code', 'Code'] },
        { field: 'name', aliases: ['Name', 'Product Name', 'Item Name', 'Description'] },
        { field: 'category', aliases: ['Category', 'Product Category', 'Type'] },
        { field: 'brand', aliases: ['Brand', 'Manufacturer', 'Make'] },
        { field: 'unit_of_measure', aliases: ['Unit', 'UOM', 'Measure', 'Unit of Measure'] },
        { field: 'cost_price', aliases: ['Cost Price', 'Cost', 'Purchase Price', 'CP'] },
        { field: 'selling_price', aliases: ['Selling Price', 'Price', 'Sale Price', 'SP', 'MRP'] },
        { field: 'tax_rate', aliases: ['Tax Rate', 'GST Rate', 'Tax %', 'GST %'] },
        { field: 'hsn_code', aliases: ['HSN Code', 'HSN', 'SAC Code', 'SAC'] },
        { field: 'barcode', aliases: ['Barcode', 'Bar Code', 'EAN', 'UPC'] },
      ],
      customers: [
        { field: 'customer_code', aliases: ['Customer Code', 'Code', 'Customer ID', 'ID'] },
        { field: 'name', aliases: ['Name', 'Customer Name', 'Company Name'] },
        { field: 'email', aliases: ['Email', 'Email Address', 'E-mail'] },
        { field: 'phone', aliases: ['Phone', 'Mobile', 'Contact', 'Phone Number'] },
        { field: 'gst_number', aliases: ['GST Number', 'GSTIN', 'GST No', 'Tax ID'] },
        { field: 'customer_type', aliases: ['Type', 'Customer Type', 'Category'] },
        { field: 'credit_limit', aliases: ['Credit Limit', 'Credit', 'Limit'] },
        { field: 'payment_terms', aliases: ['Payment Terms', 'Terms', 'Credit Days'] },
      ],
      suppliers: [
        { field: 'supplier_code', aliases: ['Supplier Code', 'Code', 'Vendor Code', 'ID'] },
        { field: 'name', aliases: ['Name', 'Supplier Name', 'Vendor Name', 'Company Name'] },
        { field: 'email', aliases: ['Email', 'Email Address', 'E-mail'] },
        { field: 'phone', aliases: ['Phone', 'Mobile', 'Contact', 'Phone Number'] },
        { field: 'gst_number', aliases: ['GST Number', 'GSTIN', 'GST No', 'Tax ID'] },
        { field: 'payment_terms', aliases: ['Payment Terms', 'Terms', 'Credit Days'] },
      ],
    };

    return mappings[entity_type] || [];
  }

  /**
   * Normalize column name for matching
   */
  private normalizeColumnName(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .trim();
  }

  /**
   * Calculate similarity between two strings (Levenshtein distance)
   */
  private calculateSimilarity(str1: string, str2: string): number {
    const len1 = str1.length;
    const len2 = str2.length;

    if (len1 === 0) return len2 === 0 ? 1 : 0;
    if (len2 === 0) return 0;

    const matrix: number[][] = [];

    // Initialize matrix
    for (let i = 0; i <= len1; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= len2; j++) {
      matrix[0][j] = j;
    }

    // Fill matrix
    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j - 1] + cost
        );
      }
    }

    const distance = matrix[len1][len2];
    const maxLen = Math.max(len1, len2);
    return 1 - distance / maxLen;
  }

  /**
   * Export template for entity type
   */
  async exportTemplate(entity_type: string): Promise<Blob> {
    await this.initXLSX();

    const headers = this.getTemplateHeaders(entity_type);
    const sampleData = this.getSampleData(entity_type);

    // Create workbook
    const worksheet = this.XLSX.utils.json_to_sheet([headers, ...sampleData], {
      skipHeader: true,
    });

    const workbook = this.XLSX.utils.book_new();
    this.XLSX.utils.book_append_sheet(workbook, worksheet, entity_type);

    // Generate Excel file
    const excelBuffer = this.XLSX.write(workbook, {
      bookType: 'xlsx',
      type: 'array',
    });

    return new Blob([excelBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  /**
   * Get template headers for entity type
   */
  private getTemplateHeaders(entity_type: string): Record<string, string> {
    const headers: Record<string, Record<string, string>> = {
      products: {
        'SKU': '',
        'Name': '',
        'Description': '',
        'Category': '',
        'Brand': '',
        'Unit': '',
        'Cost Price': '',
        'Selling Price': '',
        'MRP': '',
        'Tax Rate': '',
        'HSN Code': '',
        'Barcode': '',
        'Min Stock': '',
        'Reorder Point': '',
        'Status': '',
      },
      customers: {
        'Customer Code': '',
        'Name': '',
        'Email': '',
        'Phone': '',
        'GST Number': '',
        'Customer Type': '',
        'Credit Limit': '',
        'Payment Terms': '',
        'Status': '',
      },
      suppliers: {
        'Supplier Code': '',
        'Name': '',
        'Email': '',
        'Phone': '',
        'GST Number': '',
        'Payment Terms': '',
        'Credit Limit': '',
        'Status': '',
      },
    };

    return headers[entity_type] || {};
  }

  /**
   * Get sample data for template
   */
  private getSampleData(entity_type: string): Array<Record<string, string>> {
    const samples: Record<string, Array<Record<string, string>>> = {
      products: [
        {
          'SKU': 'PROD001',
          'Name': 'Sample Product 1',
          'Description': 'Product description',
          'Category': 'Electronics',
          'Brand': 'Sample Brand',
          'Unit': 'PCS',
          'Cost Price': '100',
          'Selling Price': '150',
          'MRP': '180',
          'Tax Rate': '18',
          'HSN Code': '8517',
          'Barcode': '1234567890123',
          'Min Stock': '10',
          'Reorder Point': '20',
          'Status': 'active',
        },
      ],
      customers: [
        {
          'Customer Code': 'CUST001',
          'Name': 'Sample Customer',
          'Email': 'customer@example.com',
          'Phone': '+91 9876543210',
          'GST Number': '29ABCDE1234F1Z5',
          'Customer Type': 'business',
          'Credit Limit': '50000',
          'Payment Terms': '30',
          'Status': 'active',
        },
      ],
      suppliers: [
        {
          'Supplier Code': 'SUPP001',
          'Name': 'Sample Supplier',
          'Email': 'supplier@example.com',
          'Phone': '+91 9876543210',
          'GST Number': '29ABCDE1234F1Z5',
          'Payment Terms': '30',
          'Credit Limit': '100000',
          'Status': 'active',
        },
      ],
    };

    return samples[entity_type] || [];
  }
}

// Export singleton instance
export const excelImportSystem = new ExcelImportSystem();
