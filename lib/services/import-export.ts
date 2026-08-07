// @ts-nocheck
/**
 * Data Import/Export Service
 * 
 * Provides comprehensive data import functionality including:
 * - CSV import with validation
 * - Excel import functionality
 * - Data mapping interface
 * - Error reporting
 * - Import history tracking
 * 
 * Requirements: 14.8
 */

import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { formatDate } from '@/lib/utils/formatting';

// ============================================================================
// Types and Interfaces
// ============================================================================

export type ImportFormat = 'csv' | 'excel';

export type ImportEntityType = 
  | 'products'
  | 'customers'
  | 'suppliers'
  | 'employees'
  | 'inventory'
  | 'sales_orders'
  | 'purchase_orders'
  | 'invoices'
  | 'journal_entries'
  | 'custom';

export interface ImportOptions {
  format: ImportFormat;
  entity_type: ImportEntityType;
  has_header: boolean;
  delimiter?: string; // For CSV
  sheet_name?: string; // For Excel
  skip_rows?: number;
  max_rows?: number;
  validate_only?: boolean; // Dry run
  update_existing?: boolean; // Update if exists
  match_field?: string; // Field to match for updates
  company_id: string;
  user_id: string;
}

export interface ColumnMapping {
  source_column: string; // Column name/index in import file
  target_field: string; // Field name in database
  data_type: 'string' | 'number' | 'boolean' | 'date' | 'email' | 'phone';
  required: boolean;
  default_value?: any;
  transform?: (value: any) => any;
  validate?: (value: any) => boolean | string;
}

export interface ImportMapping {
  entity_type: ImportEntityType;
  columns: ColumnMapping[];
  unique_fields?: string[]; // Fields that must be unique
  reference_fields?: Record<string, ReferenceField>; // Foreign key lookups
}

export interface ReferenceField {
  entity: string; // Referenced entity type
  lookup_field: string; // Field to lookup in referenced entity
  target_field: string; // Field to store the ID
}

export interface ImportValidationError {
  row: number;
  column?: string;
  field?: string;
  value?: any;
  error: string;
  severity: 'error' | 'warning';
}

export interface ImportResult {
  success: boolean;
  total_rows: number;
  processed_rows: number;
  inserted_rows: number;
  updated_rows: number;
  skipped_rows: number;
  failed_rows: number;
  errors: ImportValidationError[];
  warnings: ImportValidationError[];
  duration_ms: number;
  import_id?: string;
}

export interface ImportHistory {
  id: string;
  company_id: string;
  user_id: string;
  entity_type: ImportEntityType;
  filename: string;
  format: ImportFormat;
  total_rows: number;
  inserted_rows: number;
  updated_rows: number;
  failed_rows: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  error_summary?: string;
  started_at: string;
  completed_at?: string;
  created_at: string;
}

export interface ParsedData {
  headers: string[];
  rows: Array<Record<string, any>>;
  metadata: {
    total_rows: number;
    format: ImportFormat;
    sheet_name?: string;
  };
}

// ============================================================================
// Default Import Mappings
// ============================================================================

const DEFAULT_MAPPINGS: Record<ImportEntityType, Partial<ImportMapping>> = {
  products: {
    entity_type: 'products',
    unique_fields: ['sku'],
    columns: [
      { source_column: 'SKU', target_field: 'sku', data_type: 'string', required: true },
      { source_column: 'Name', target_field: 'name', data_type: 'string', required: true },
      { source_column: 'Description', target_field: 'description', data_type: 'string', required: false },
      { source_column: 'Category', target_field: 'category_id', data_type: 'string', required: false },
      { source_column: 'Brand', target_field: 'brand', data_type: 'string', required: false },
      { source_column: 'Unit', target_field: 'unit_of_measure', data_type: 'string', required: true },
      { source_column: 'Cost Price', target_field: 'cost_price', data_type: 'number', required: true },
      { source_column: 'Selling Price', target_field: 'selling_price', data_type: 'number', required: true },
      { source_column: 'MRP', target_field: 'mrp', data_type: 'number', required: false },
      { source_column: 'Tax Rate', target_field: 'tax_rate', data_type: 'number', required: false, default_value: 0 },
      { source_column: 'HSN Code', target_field: 'hsn_code', data_type: 'string', required: false },
      { source_column: 'Barcode', target_field: 'barcode', data_type: 'string', required: false },
      { source_column: 'Min Stock', target_field: 'min_stock_level', data_type: 'number', required: false },
      { source_column: 'Reorder Point', target_field: 'reorder_point', data_type: 'number', required: false },
      { source_column: 'Status', target_field: 'status', data_type: 'string', required: false, default_value: 'active' },
    ],
  },
  customers: {
    entity_type: 'customers',
    unique_fields: ['customer_code', 'email'],
    columns: [
      { source_column: 'Customer Code', target_field: 'customer_code', data_type: 'string', required: true },
      { source_column: 'Name', target_field: 'name', data_type: 'string', required: true },
      { source_column: 'Email', target_field: 'email', data_type: 'email', required: false },
      { source_column: 'Phone', target_field: 'phone', data_type: 'phone', required: false },
      { source_column: 'GST Number', target_field: 'gst_number', data_type: 'string', required: false },
      { source_column: 'Customer Type', target_field: 'customer_type', data_type: 'string', required: false, default_value: 'business' },
      { source_column: 'Credit Limit', target_field: 'credit_limit', data_type: 'number', required: false },
      { source_column: 'Payment Terms', target_field: 'payment_terms', data_type: 'string', required: false },
      { source_column: 'Status', target_field: 'status', data_type: 'string', required: false, default_value: 'active' },
    ],
  },
  suppliers: {
    entity_type: 'suppliers',
    unique_fields: ['supplier_code', 'email'],
    columns: [
      { source_column: 'Supplier Code', target_field: 'supplier_code', data_type: 'string', required: true },
      { source_column: 'Name', target_field: 'name', data_type: 'string', required: true },
      { source_column: 'Email', target_field: 'email', data_type: 'email', required: false },
      { source_column: 'Phone', target_field: 'phone', data_type: 'phone', required: false },
      { source_column: 'GST Number', target_field: 'gst_number', data_type: 'string', required: false },
      { source_column: 'Payment Terms', target_field: 'payment_terms', data_type: 'string', required: false },
      { source_column: 'Credit Limit', target_field: 'credit_limit', data_type: 'number', required: false },
      { source_column: 'Status', target_field: 'status', data_type: 'string', required: false, default_value: 'active' },
    ],
  },
  employees: {
    entity_type: 'employees',
    unique_fields: ['employee_code', 'email'],
    columns: [
      { source_column: 'Employee Code', target_field: 'employee_code', data_type: 'string', required: true },
      { source_column: 'First Name', target_field: 'first_name', data_type: 'string', required: true },
      { source_column: 'Last Name', target_field: 'last_name', data_type: 'string', required: true },
      { source_column: 'Email', target_field: 'email', data_type: 'email', required: false },
      { source_column: 'Phone', target_field: 'phone', data_type: 'phone', required: false },
      { source_column: 'Position', target_field: 'position', data_type: 'string', required: false },
      { source_column: 'Salary', target_field: 'salary', data_type: 'number', required: false },
      { source_column: 'Hire Date', target_field: 'hire_date', data_type: 'date', required: false },
      { source_column: 'Status', target_field: 'status', data_type: 'string', required: false, default_value: 'active' },
    ],
  },
  inventory: {
    entity_type: 'inventory',
    columns: [
      { source_column: 'Product SKU', target_field: 'product_sku', data_type: 'string', required: true },
      { source_column: 'Warehouse', target_field: 'warehouse_code', data_type: 'string', required: true },
      { source_column: 'Quantity', target_field: 'quantity', data_type: 'number', required: true },
      { source_column: 'Batch Number', target_field: 'batch_number', data_type: 'string', required: false },
      { source_column: 'Serial Number', target_field: 'serial_number', data_type: 'string', required: false },
      { source_column: 'Expiry Date', target_field: 'expiry_date', data_type: 'date', required: false },
      { source_column: 'Unit Cost', target_field: 'unit_cost', data_type: 'number', required: false },
    ],
  },
  sales_orders: {
    entity_type: 'sales_orders',
    columns: [],
  },
  purchase_orders: {
    entity_type: 'purchase_orders',
    columns: [],
  },
  invoices: {
    entity_type: 'invoices',
    columns: [],
  },
  journal_entries: {
    entity_type: 'journal_entries',
    columns: [],
  },
  custom: {
    entity_type: 'custom',
    columns: [],
  },
};

// ============================================================================
// Data Import Service Class
// ============================================================================

export class DataImportService {
  private mappings: Map<ImportEntityType, ImportMapping>;
  private importHistory: ImportHistory[] = [];

  constructor() {
    this.mappings = new Map();
    // Initialize with default mappings
    Object.entries(DEFAULT_MAPPINGS).forEach(([type, mapping]) => {
      if (mapping.columns && mapping.columns.length > 0) {
        this.mappings.set(type as ImportEntityType, mapping as ImportMapping);
      }
    });
  }

  /**
   * Import data from file
   * Requirement 14.8: WHEN data is imported THEN the system SHALL validate and provide detailed error reports
   */
  async importData(
    file: File,
    options: ImportOptions
  ): Promise<ImportResult> {
    const startTime = Date.now();
    const errors: ImportValidationError[] = [];
    const warnings: ImportValidationError[] = [];

    try {
      // Create import history record
      const importId = this.createImportHistory(file.name, options);

      // Parse file based on format
      const parsedData = await this.parseFile(file, options);

      // Get or create mapping
      const mapping = this.getMapping(options.entity_type);

      // Validate headers
      const headerErrors = this.validateHeaders(parsedData.headers, mapping);
      if (headerErrors.length > 0) {
        errors.push(...headerErrors);
        return this.createErrorResult(errors, warnings, startTime);
      }

      // Map and validate data
      const { mappedData, validationErrors, validationWarnings } = 
        await this.mapAndValidateData(parsedData, mapping, options);

      errors.push(...validationErrors);
      warnings.push(...validationWarnings);

      // If validation only, return results without importing
      if (options.validate_only) {
        return {
          success: errors.length === 0,
          total_rows: parsedData.rows.length,
          processed_rows: mappedData.length,
          inserted_rows: 0,
          updated_rows: 0,
          skipped_rows: parsedData.rows.length - mappedData.length,
          failed_rows: errors.length,
          errors,
          warnings,
          duration_ms: Date.now() - startTime,
          import_id: importId,
        };
      }

      // Import data if no critical errors
      if (errors.length === 0) {
        const importStats = await this.importRecords(
          mappedData,
          options,
          mapping
        );

        this.updateImportHistory(importId, 'completed', importStats);

        return {
          success: true,
          total_rows: parsedData.rows.length,
          processed_rows: mappedData.length,
          inserted_rows: importStats.inserted,
          updated_rows: importStats.updated,
          skipped_rows: importStats.skipped,
          failed_rows: importStats.failed,
          errors,
          warnings,
          duration_ms: Date.now() - startTime,
          import_id: importId,
        };
      }

      this.updateImportHistory(importId, 'failed', { failed: errors.length });

      return this.createErrorResult(errors, warnings, startTime, importId);
    } catch (error) {
      console.error('Error importing data:', error);
      errors.push({
        row: 0,
        error: error instanceof Error ? error.message : 'Import failed',
        severity: 'error',
      });
      return this.createErrorResult(errors, warnings, startTime);
    }
  }

  /**
   * Parse file based on format
   * Requirement 14.8: Implement CSV import with validation
   * Requirement 14.8: Add Excel import functionality
   */
  private async parseFile(
    file: File,
    options: ImportOptions
  ): Promise<ParsedData> {
    const text = await file.text();

    if (options.format === 'csv') {
      return this.parseCSV(text, options);
    } else if (options.format === 'excel') {
      return this.parseExcel(file, options);
    }

    throw new ApiError(
      ErrorCode.VALIDATION_ERROR,
      `Unsupported import format: ${options.format}`
    );
  }

  /**
   * Parse CSV file
   */
  private parseCSV(text: string, options: ImportOptions): ParsedData {
    const delimiter = options.delimiter || ',';
    const lines = text.split(/\r?\n/).filter(line => line.trim());

    if (lines.length === 0) {
      throw new ApiError(ErrorCode.VALIDATION_ERROR, 'File is empty');
    }

    // Skip rows if specified
    const startIndex = options.skip_rows || 0;
    const dataLines = lines.slice(startIndex);

    // Parse headers
    const headers = options.has_header
      ? this.parseCSVLine(dataLines[0], delimiter)
      : dataLines[0].split(delimiter).map((_, i) => `Column${i + 1}`);

    // Parse rows
    const rowStartIndex = options.has_header ? 1 : 0;
    const maxRows = options.max_rows || dataLines.length;
    const rows: Array<Record<string, any>> = [];

    for (let i = rowStartIndex; i < Math.min(dataLines.length, rowStartIndex + maxRows); i++) {
      const values = this.parseCSVLine(dataLines[i], delimiter);
      const row: Record<string, any> = {};

      headers.forEach((header, index) => {
        row[header] = values[index] || null;
      });

      rows.push(row);
    }

    return {
      headers,
      rows,
      metadata: {
        total_rows: rows.length,
        format: 'csv',
      },
    };
  }

  /**
   * Parse CSV line handling quoted values
   */
  private parseCSVLine(line: string, delimiter: string): string[] {
    const values: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      const nextChar = line[i + 1];

      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          // Escaped quote
          current += '"';
          i++; // Skip next quote
        } else {
          // Toggle quote state
          inQuotes = !inQuotes;
        }
      } else if (char === delimiter && !inQuotes) {
        // End of value
        values.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }

    // Add last value
    values.push(current.trim());

    return values;
  }

  /**
   * Parse Excel file
   */
  private async parseExcel(file: File, options: ImportOptions): Promise<ParsedData> {
    try {
      // Dynamic import of xlsx library
      // @ts-ignore - xlsx is an optional dependency
      const XLSX = await import('xlsx');
      
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });

      // Get sheet
      const sheetName = options.sheet_name || workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];

      if (!worksheet) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          `Sheet not found: ${sheetName}`
        );
      }

      // Convert to JSON
      const jsonData = XLSX.utils.sheet_to_json(worksheet, {
        header: options.has_header ? undefined : 1,
        defval: null,
        blankrows: false,
      });

      if (jsonData.length === 0) {
        throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Sheet is empty');
      }

      // Extract headers
      const headers = options.has_header
        ? Object.keys(jsonData[0] as Record<string, any>)
        : Object.keys(jsonData[0] as Record<string, any>).map((_, i) => `Column${i + 1}`);

      // Apply max rows limit
      const maxRows = options.max_rows || jsonData.length;
      const rows = jsonData.slice(0, maxRows) as Array<Record<string, any>>;

      return {
        headers,
        rows,
        metadata: {
          total_rows: rows.length,
          format: 'excel',
          sheet_name: sheetName,
        },
      };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Failed to parse Excel file. Make sure xlsx library is installed.'
      );
    }
  }

  /**
   * Validate headers against mapping
   */
  private validateHeaders(
    headers: string[],
    mapping: ImportMapping
  ): ImportValidationError[] {
    const errors: ImportValidationError[] = [];
    const requiredColumns = mapping.columns
      .filter(col => col.required)
      .map(col => col.source_column);

    // Check for missing required columns
    requiredColumns.forEach(required => {
      if (!headers.includes(required)) {
        errors.push({
          row: 0,
          column: required,
          error: `Required column '${required}' not found in file`,
          severity: 'error',
        });
      }
    });

    return errors;
  }

  /**
   * Map and validate data
   * Requirement 14.8: Create data mapping interface
   * Requirement 14.8: Implement error reporting
   */
  private async mapAndValidateData(
    parsedData: ParsedData,
    mapping: ImportMapping,
    options: ImportOptions
  ): Promise<{
    mappedData: Array<Record<string, any>>;
    validationErrors: ImportValidationError[];
    validationWarnings: ImportValidationError[];
  }> {
    const mappedData: Array<Record<string, any>> = [];
    const validationErrors: ImportValidationError[] = [];
    const validationWarnings: ImportValidationError[] = [];

    for (let i = 0; i < parsedData.rows.length; i++) {
      const row = parsedData.rows[i];
      const rowNumber = i + 1 + (options.has_header ? 1 : 0);
      const mappedRow: Record<string, any> = {
        company_id: options.company_id,
      };
      let hasErrors = false;

      // Map each column
      for (const columnMapping of mapping.columns) {
        const sourceValue = row[columnMapping.source_column];
        const fieldName = columnMapping.target_field;

        // Check required fields
        if (columnMapping.required && (sourceValue === null || sourceValue === undefined || sourceValue === '')) {
          validationErrors.push({
            row: rowNumber,
            column: columnMapping.source_column,
            field: fieldName,
            value: sourceValue,
            error: `Required field '${columnMapping.source_column}' is empty`,
            severity: 'error',
          });
          hasErrors = true;
          continue;
        }

        // Use default value if empty
        if ((sourceValue === null || sourceValue === undefined || sourceValue === '') && columnMapping.default_value !== undefined) {
          mappedRow[fieldName] = columnMapping.default_value;
          continue;
        }

        // Skip if empty and not required
        if (sourceValue === null || sourceValue === undefined || sourceValue === '') {
          continue;
        }

        // Transform value
        let transformedValue = sourceValue;
        if (columnMapping.transform) {
          try {
            transformedValue = columnMapping.transform(sourceValue);
          } catch (error) {
            validationErrors.push({
              row: rowNumber,
              column: columnMapping.source_column,
              field: fieldName,
              value: sourceValue,
              error: `Transform failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
              severity: 'error',
            });
            hasErrors = true;
            continue;
          }
        }

        // Validate data type
        const typeValidation = this.validateDataType(
          transformedValue,
          columnMapping.data_type
        );

        if (!typeValidation.valid) {
          validationErrors.push({
            row: rowNumber,
            column: columnMapping.source_column,
            field: fieldName,
            value: sourceValue,
            error: typeValidation.error || `Invalid ${columnMapping.data_type}`,
            severity: 'error',
          });
          hasErrors = true;
          continue;
        }

        // Custom validation
        if (columnMapping.validate) {
          const validationResult = columnMapping.validate(transformedValue);
          if (validationResult !== true) {
            const errorMessage = typeof validationResult === 'string'
              ? validationResult
              : `Validation failed for '${columnMapping.source_column}'`;

            validationErrors.push({
              row: rowNumber,
              column: columnMapping.source_column,
              field: fieldName,
              value: sourceValue,
              error: errorMessage,
              severity: 'error',
            });
            hasErrors = true;
            continue;
          }
        }

        mappedRow[fieldName] = typeValidation.value;
      }

      // Add row if no errors
      if (!hasErrors) {
        mappedData.push(mappedRow);
      }
    }

    return { mappedData, validationErrors, validationWarnings };
  }

  /**
   * Validate data type and convert
   */
  private validateDataType(
    value: any,
    dataType: string
  ): { valid: boolean; value?: any; error?: string } {
    if (value === null || value === undefined || value === '') {
      return { valid: true, value: null };
    }

    switch (dataType) {
      case 'string':
        return { valid: true, value: String(value) };

      case 'number':
        const num = Number(value);
        if (isNaN(num)) {
          return { valid: false, error: 'Invalid number format' };
        }
        return { valid: true, value: num };

      case 'boolean':
        const boolValue = String(value).toLowerCase();
        if (['true', '1', 'yes', 'y'].includes(boolValue)) {
          return { valid: true, value: true };
        } else if (['false', '0', 'no', 'n'].includes(boolValue)) {
          return { valid: true, value: false };
        }
        return { valid: false, error: 'Invalid boolean format' };

      case 'date':
        const date = new Date(value);
        if (isNaN(date.getTime())) {
          return { valid: false, error: 'Invalid date format' };
        }
        return { valid: true, value: date.toISOString() };

      case 'email':
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(String(value))) {
          return { valid: false, error: 'Invalid email format' };
        }
        return { valid: true, value: String(value) };

      case 'phone':
        const phoneRegex = /^[\d\s\-\+\(\)]+$/;
        if (!phoneRegex.test(String(value))) {
          return { valid: false, error: 'Invalid phone format' };
        }
        return { valid: true, value: String(value) };

      default:
        return { valid: true, value };
    }
  }

  /**
   * Import records to database
   * This is a placeholder - actual implementation would use Supabase client
   */
  private async importRecords(
    data: Array<Record<string, any>>,
    options: ImportOptions,
    mapping: ImportMapping
  ): Promise<{ inserted: number; updated: number; skipped: number; failed: number }> {
    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;

    // This is a placeholder implementation
    // In production, this would:
    // 1. Connect to Supabase
    // 2. Check for existing records if update_existing is true
    // 3. Insert or update records
    // 4. Handle errors and track statistics

    for (const record of data) {
      try {
        // Placeholder logic
        if (options.update_existing && options.match_field) {
          // Check if record exists
          // If exists, update
          // If not, insert
          inserted++;
        } else {
          // Insert new record
          inserted++;
        }
      } catch (error) {
        console.error('Error importing record:', error);
        failed++;
      }
    }

    return { inserted, updated, skipped, failed };
  }

  /**
   * Get mapping for entity type
   */
  private getMapping(entityType: ImportEntityType): ImportMapping {
    const mapping = this.mappings.get(entityType);

    if (!mapping) {
      throw new ApiError(
        ErrorCode.NOT_FOUND,
        `No mapping found for entity type: ${entityType}`
      );
    }

    return mapping;
  }

  /**
   * Register custom mapping
   * Requirement 14.8: Create data mapping interface
   */
  registerMapping(mapping: ImportMapping): void {
    this.mappings.set(mapping.entity_type, mapping);
  }

  /**
   * Get available mappings
   */
  getMappings(): ImportMapping[] {
    return Array.from(this.mappings.values());
  }

  /**
   * Get mapping for specific entity type
   */
  getMappingForEntity(entityType: ImportEntityType): ImportMapping | undefined {
    return this.mappings.get(entityType);
  }

  /**
   * Create import history record
   * Requirement 14.8: Add import history tracking
   */
  private createImportHistory(
    filename: string,
    options: ImportOptions
  ): string {
    const importId = `import_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const history: ImportHistory = {
      id: importId,
      company_id: options.company_id,
      user_id: options.user_id,
      entity_type: options.entity_type,
      filename,
      format: options.format,
      total_rows: 0,
      inserted_rows: 0,
      updated_rows: 0,
      failed_rows: 0,
      status: 'processing',
      started_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };

    this.importHistory.push(history);

    return importId;
  }

  /**
   * Update import history
   */
  private updateImportHistory(
    importId: string,
    status: 'completed' | 'failed',
    stats: { inserted?: number; updated?: number; skipped?: number; failed?: number }
  ): void {
    const history = this.importHistory.find(h => h.id === importId);

    if (history) {
      history.status = status;
      history.inserted_rows = stats.inserted || 0;
      history.updated_rows = stats.updated || 0;
      history.failed_rows = stats.failed || 0;
      history.completed_at = new Date().toISOString();
    }
  }

  /**
   * Get import history
   * Requirement 14.8: Add import history tracking
   */
  getImportHistory(companyId?: string, limit: number = 50): ImportHistory[] {
    let history = this.importHistory;

    if (companyId) {
      history = history.filter(h => h.company_id === companyId);
    }

    return history
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, limit);
  }

  /**
   * Get import history by ID
   */
  getImportById(importId: string): ImportHistory | undefined {
    return this.importHistory.find(h => h.id === importId);
  }

  /**
   * Clear import history
   */
  clearImportHistory(companyId?: string): void {
    if (companyId) {
      this.importHistory = this.importHistory.filter(h => h.company_id !== companyId);
    } else {
      this.importHistory = [];
    }
  }

  /**
   * Create error result
   */
  private createErrorResult(
    errors: ImportValidationError[],
    warnings: ImportValidationError[],
    startTime: number,
    importId?: string
  ): ImportResult {
    return {
      success: false,
      total_rows: 0,
      processed_rows: 0,
      inserted_rows: 0,
      updated_rows: 0,
      skipped_rows: 0,
      failed_rows: errors.length,
      errors,
      warnings,
      duration_ms: Date.now() - startTime,
      import_id: importId,
    };
  }

  /**
   * Generate import template
   * Creates a CSV template with headers for the specified entity type
   */
  generateTemplate(entityType: ImportEntityType): Blob {
    const mapping = this.getMapping(entityType);
    const headers = mapping.columns.map(col => col.source_column);
    const csv = headers.join(',') + '\n';

    return new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  }

  /**
   * Download template
   */
  downloadTemplate(entityType: ImportEntityType, filename?: string): void {
    const blob = this.generateTemplate(entityType);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || `${entityType}_import_template.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  /**
   * Export validation errors to CSV
   * Requirement 14.8: Implement error reporting
   */
  exportErrors(errors: ImportValidationError[]): Blob {
    let csv = 'Row,Column,Field,Value,Error,Severity\n';

    errors.forEach(error => {
      const row = [
        error.row,
        error.column || '',
        error.field || '',
        error.value !== undefined ? String(error.value) : '',
        error.error,
        error.severity,
      ];

      csv += row.map(val => {
        const str = String(val);
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      }).join(',') + '\n';
    });

    return new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  }

  /**
   * Download error report
   */
  downloadErrorReport(errors: ImportValidationError[], filename?: string): void {
    const blob = this.exportErrors(errors);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || `import_errors_${formatDate(new Date().toISOString(), 'short')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}

// Export singleton instance
export const dataImportService = new DataImportService();
