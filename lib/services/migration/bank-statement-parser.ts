// @ts-nocheck
/**
 * Bank Statement Parser
 * 
 * Templates for major Indian banks to parse CSV, PDF, and Excel formats.
 * Auto-matches transactions to payments.
 * 
 * Requirements: 13.1, 23.1
 */

// NOTE: `xlsx` (SheetJS on npm) was removed - it has unfixed prototype-pollution
// and ReDoS advisories and this module parses untrusted uploads. Excel reading is
// now done with exceljs, imported lazily inside readExcelRows() so the heavy
// workbook code is only loaded when an Excel file is actually parsed.
import { parse as parseCSV } from 'csv-parse/sync';

// PDF parsing types - we'll use pdf-parse for text extraction
interface PDFParseResult {
  text: string;
  numpages: number;
  info: Record<string, any>;
}

export interface BankTransaction {
  date: Date;
  description: string;
  narration: string;
  chequeNumber?: string;
  debit?: number;
  credit?: number;
  balance: number;
  valueDate?: Date;
  referenceNumber?: string;
  transactionType?: string;
  branch?: string;
}

export interface BankStatementParseResult {
  bankName: string;
  accountNumber: string;
  accountHolderName?: string;
  statementPeriod: {
    from: Date;
    to: Date;
  };
  openingBalance: number;
  closingBalance: number;
  transactions: BankTransaction[];
  errors: BankParseError[];
  warnings: string[];
}

export interface BankParseError {
  type: 'INVALID_FORMAT' | 'MISSING_FIELD' | 'INVALID_DATE' | 'INVALID_AMOUNT' | 'UNRECOGNIZED_BANK';
  message: string;
  lineNumber?: number;
  context?: any;
}

export interface BankTemplate {
  bankName: string;
  identifiers: string[]; // Keywords to identify this bank
  csvFormat?: CSVFormat;
  excelFormat?: ExcelFormat;
  dateFormats: string[];
}

export interface CSVFormat {
  hasHeader: boolean;
  delimiter: string;
  columns: {
    date: number | string;
    description: number | string;
    narration?: number | string;
    chequeNumber?: number | string;
    debit: number | string;
    credit: number | string;
    balance: number | string;
    valueDate?: number | string;
    referenceNumber?: number | string;
  };
  skipRows?: number;
  stopAtRow?: string; // Stop parsing when this text is found
}

export interface ExcelFormat {
  sheetName?: string;
  startRow: number;
  columns: {
    date: number | string;
    description: number | string;
    narration?: number | string;
    chequeNumber?: number | string;
    debit: number | string;
    credit: number | string;
    balance: number | string;
    valueDate?: number | string;
    referenceNumber?: number | string;
  };
  stopAtRow?: string;
}

export class BankStatementParser {
  private templates: BankTemplate[] = [];

  constructor() {
    this.initializeTemplates();
  }

  /**
   * Initialize bank templates for major Indian banks
   */
  private initializeTemplates(): void {
    // HDFC Bank
    this.templates.push({
      bankName: 'HDFC Bank',
      identifiers: ['HDFC', 'HDFC BANK'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Date',
          narration: 'Narration',
          chequeNumber: 'Chq./Ref.No.',
          debit: 'Withdrawal Amt.',
          credit: 'Deposit Amt.',
          balance: 'Closing Balance',
        },
        skipRows: 0,
      },
      excelFormat: {
        startRow: 20,
        columns: {
          date: 0,
          narration: 1,
          chequeNumber: 2,
          debit: 3,
          credit: 4,
          balance: 5,
        },
      },
      dateFormats: ['DD/MM/YY', 'DD/MM/YYYY', 'DD-MM-YYYY'],
    });

    // ICICI Bank
    this.templates.push({
      bankName: 'ICICI Bank',
      identifiers: ['ICICI', 'ICICI BANK'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Value Date',
          description: 'Transaction Remarks',
          chequeNumber: 'Cheque Number',
          debit: 'Withdrawal Amount (INR )',
          credit: 'Deposit Amount (INR )',
          balance: 'Balance (INR )',
        },
      },
      dateFormats: ['DD-MM-YYYY', 'DD/MM/YYYY'],
    });

    // State Bank of India (SBI)
    this.templates.push({
      bankName: 'State Bank of India',
      identifiers: ['SBI', 'STATE BANK OF INDIA', 'STATE BANK'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Txn Date',
          valueDate: 'Value Date',
          description: 'Description',
          referenceNumber: 'Ref No./Cheque No.',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD MMM YYYY', 'DD-MMM-YYYY', 'DD/MM/YYYY'],
    });

    // Axis Bank
    this.templates.push({
      bankName: 'Axis Bank',
      identifiers: ['AXIS', 'AXIS BANK'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Tran Date',
          chequeNumber: 'Chq / Ref number',
          description: 'Description',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD-MM-YYYY', 'DD/MM/YYYY'],
    });

    // Kotak Mahindra Bank
    this.templates.push({
      bankName: 'Kotak Mahindra Bank',
      identifiers: ['KOTAK', 'KOTAK MAHINDRA'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Date',
          description: 'Description',
          chequeNumber: 'Chq / Ref No.',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY'],
    });

    // Punjab National Bank (PNB)
    this.templates.push({
      bankName: 'Punjab National Bank',
      identifiers: ['PNB', 'PUNJAB NATIONAL BANK'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Date',
          description: 'Particulars',
          chequeNumber: 'Cheque No',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY'],
    });

    // Bank of Baroda
    this.templates.push({
      bankName: 'Bank of Baroda',
      identifiers: ['BOB', 'BANK OF BARODA', 'BARODA'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Txn Posted Date',
          description: 'Description',
          referenceNumber: 'Reference No',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY'],
    });

    // Yes Bank
    this.templates.push({
      bankName: 'Yes Bank',
      identifiers: ['YES BANK', 'YES'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Date',
          description: 'Description',
          chequeNumber: 'Chq/Ref No',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY'],
    });

    // IndusInd Bank
    this.templates.push({
      bankName: 'IndusInd Bank',
      identifiers: ['INDUSIND', 'INDUSIND BANK'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Transaction Date',
          valueDate: 'Value Date',
          description: 'Transaction Particulars',
          chequeNumber: 'Cheque No',
          debit: 'Debit Amount',
          credit: 'Credit Amount',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY', 'YYYY-MM-DD'],
    });

    // Federal Bank
    this.templates.push({
      bankName: 'Federal Bank',
      identifiers: ['FEDERAL', 'FEDERAL BANK'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Date',
          description: 'Description',
          chequeNumber: 'Cheque/Reference No',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY'],
    });

    // IDFC First Bank
    this.templates.push({
      bankName: 'IDFC First Bank',
      identifiers: ['IDFC', 'IDFC FIRST', 'IDFC FIRST BANK'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Transaction Date',
          description: 'Narration',
          referenceNumber: 'Reference Number',
          debit: 'Withdrawal',
          credit: 'Deposit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY', 'YYYY-MM-DD'],
    });

    // Union Bank of India
    this.templates.push({
      bankName: 'Union Bank of India',
      identifiers: ['UNION BANK', 'UNION BANK OF INDIA', 'UBI'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Txn Date',
          valueDate: 'Value Date',
          description: 'Description',
          chequeNumber: 'Chq No',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY'],
    });

    // Canara Bank
    this.templates.push({
      bankName: 'Canara Bank',
      identifiers: ['CANARA', 'CANARA BANK'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Transaction Date',
          description: 'Particulars',
          chequeNumber: 'Cheque No',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY'],
    });

    // Bank of India
    this.templates.push({
      bankName: 'Bank of India',
      identifiers: ['BANK OF INDIA', 'BOI'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Txn Date',
          description: 'Description',
          referenceNumber: 'Ref No',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY'],
    });

    // Indian Bank
    this.templates.push({
      bankName: 'Indian Bank',
      identifiers: ['INDIAN BANK'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Date',
          description: 'Narration',
          chequeNumber: 'Cheque No',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY'],
    });

    // Central Bank of India
    this.templates.push({
      bankName: 'Central Bank of India',
      identifiers: ['CENTRAL BANK', 'CENTRAL BANK OF INDIA', 'CBI'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Transaction Date',
          description: 'Particulars',
          chequeNumber: 'Cheque No',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY'],
    });

    // Indian Overseas Bank
    this.templates.push({
      bankName: 'Indian Overseas Bank',
      identifiers: ['IOB', 'INDIAN OVERSEAS BANK'],
      csvFormat: {
        hasHeader: true,
        delimiter: ',',
        columns: {
          date: 'Date',
          description: 'Description',
          chequeNumber: 'Cheque No',
          debit: 'Debit',
          credit: 'Credit',
          balance: 'Balance',
        },
      },
      dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY'],
    });
  }

  /**
   * Parse bank statement from CSV content
   */
  async parseCSV(csvContent: string, bankName?: string): Promise<BankStatementParseResult> {
    const result: BankStatementParseResult = {
      bankName: bankName || 'Unknown',
      accountNumber: '',
      statementPeriod: {
        from: new Date(),
        to: new Date(),
      },
      openingBalance: 0,
      closingBalance: 0,
      transactions: [],
      errors: [],
      warnings: [],
    };

    try {
      // Detect bank from content if not provided
      const template = bankName 
        ? this.templates.find(t => t.bankName === bankName)
        : this.detectBankFromContent(csvContent);

      if (!template || !template.csvFormat) {
        result.errors.push({
          type: 'UNRECOGNIZED_BANK',
          message: 'Could not identify bank format. Please specify the bank name.',
        });
        return result;
      }

      result.bankName = template.bankName;

      // Parse CSV
      const records = parseCSV(csvContent, {
        columns: template.csvFormat.hasHeader,
        skip_empty_lines: true,
        trim: true,
        delimiter: template.csvFormat.delimiter,
        from: template.csvFormat.skipRows ? template.csvFormat.skipRows + 1 : 1,
      });

      // Extract account info from header
      this.extractAccountInfo(csvContent, result);

      // Parse transactions
      for (let i = 0; i < records.length; i++) {
        const record = records[i];
        
        // Check for stop condition
        if (template.csvFormat.stopAtRow) {
          const recordStr = JSON.stringify(record).toLowerCase();
          if (recordStr.includes(template.csvFormat.stopAtRow.toLowerCase())) {
            break;
          }
        }

        try {
          const transaction = this.parseTransaction(record, template, i + 1);
          if (transaction) {
            result.transactions.push(transaction);
          }
        } catch (error) {
          result.errors.push({
            type: 'INVALID_FORMAT',
            message: `Failed to parse transaction at line ${i + 1}: ${error instanceof Error ? error.message : 'Unknown error'}`,
            lineNumber: i + 1,
            context: record,
          });
        }
      }

      // Calculate opening and closing balances
      if (result.transactions.length > 0) {
        result.closingBalance = result.transactions[result.transactions.length - 1].balance;
        
        const firstTransaction = result.transactions[0];
        if (firstTransaction.debit) {
          result.openingBalance = firstTransaction.balance + firstTransaction.debit;
        } else if (firstTransaction.credit) {
          result.openingBalance = firstTransaction.balance - firstTransaction.credit;
        }

        result.statementPeriod.from = result.transactions[0].date;
        result.statementPeriod.to = result.transactions[result.transactions.length - 1].date;
      }

      // Validate transactions
      this.validateTransactions(result);

    } catch (error) {
      result.errors.push({
        type: 'INVALID_FORMAT',
        message: `Failed to parse CSV: ${error instanceof Error ? error.message : 'Unknown error'}`,
        context: error,
      });
    }

    return result;
  }

  /**
   * Parse bank statement from Excel file
   */
  async parseExcel(fileBuffer: Buffer, bankName?: string): Promise<BankStatementParseResult> {
    const result: BankStatementParseResult = {
      bankName: bankName || 'Unknown',
      accountNumber: '',
      statementPeriod: {
        from: new Date(),
        to: new Date(),
      },
      openingBalance: 0,
      closingBalance: 0,
      transactions: [],
      errors: [],
      warnings: [],
    };

    try {
      // Uses exceljs rather than xlsx (SheetJS). The npm `xlsx` package carries
      // unpatched prototype-pollution and ReDoS advisories with no fix available,
      // and this parser accepts untrusted uploaded files. exceljs is already a
      // dependency of this project and is maintained.
      const data = await this.readExcelRows(fileBuffer);

      // Detect bank from content
      const contentStr = JSON.stringify(data).substring(0, 1000);
      const template = bankName
        ? this.templates.find(t => t.bankName === bankName)
        : this.detectBankFromContent(contentStr);

      if (!template || !template.excelFormat) {
        result.errors.push({
          type: 'UNRECOGNIZED_BANK',
          message: 'Could not identify bank format from Excel file.',
        });
        return result;
      }

      result.bankName = template.bankName;

      // Extract account info
      this.extractAccountInfo(contentStr, result);

      // Parse transactions
      for (let i = template.excelFormat.startRow; i < data.length; i++) {
        const row = data[i] as any[];
        
        // Check for stop condition
        if (template.excelFormat.stopAtRow) {
          const rowStr = row.join(' ').toLowerCase();
          if (rowStr.includes(template.excelFormat.stopAtRow.toLowerCase())) {
            break;
          }
        }

        try {
          const transaction = this.parseExcelRow(row, template, i + 1);
          if (transaction) {
            result.transactions.push(transaction);
          }
        } catch (error) {
          result.errors.push({
            type: 'INVALID_FORMAT',
            message: `Failed to parse row ${i + 1}: ${error instanceof Error ? error.message : 'Unknown error'}`,
            lineNumber: i + 1,
            context: row,
          });
        }
      }

      // Calculate balances
      if (result.transactions.length > 0) {
        result.closingBalance = result.transactions[result.transactions.length - 1].balance;
        
        const firstTransaction = result.transactions[0];
        if (firstTransaction.debit) {
          result.openingBalance = firstTransaction.balance + firstTransaction.debit;
        } else if (firstTransaction.credit) {
          result.openingBalance = firstTransaction.balance - firstTransaction.credit;
        }

        result.statementPeriod.from = result.transactions[0].date;
        result.statementPeriod.to = result.transactions[result.transactions.length - 1].date;
      }

      this.validateTransactions(result);

    } catch (error) {
      result.errors.push({
        type: 'INVALID_FORMAT',
        message: `Failed to parse Excel: ${error instanceof Error ? error.message : 'Unknown error'}`,
        context: error,
      });
    }

    return result;
  }

  /**
   * Detect bank from content
   */
  private detectBankFromContent(content: string): BankTemplate | undefined {
    const contentUpper = content.toUpperCase();
    
    for (const template of this.templates) {
      for (const identifier of template.identifiers) {
        if (contentUpper.includes(identifier.toUpperCase())) {
          return template;
        }
      }
    }

    return undefined;
  }

  /**
   * Extract account information from content
   */
  private extractAccountInfo(content: string, result: BankStatementParseResult): void {
    // Extract account number
    const accountPatterns = [
      /Account\s*(?:Number|No\.?)\s*:?\s*(\d+)/i,
      /A\/C\s*(?:Number|No\.?)\s*:?\s*(\d+)/i,
      /Account\s*:?\s*(\d{9,18})/i,
    ];

    for (const pattern of accountPatterns) {
      const match = content.match(pattern);
      if (match) {
        result.accountNumber = match[1];
        break;
      }
    }

    // Extract account holder name
    const namePatterns = [
      /Account\s*Holder\s*:?\s*([A-Z\s]+)/i,
      /Name\s*:?\s*([A-Z\s]+)/i,
    ];

    for (const pattern of namePatterns) {
      const match = content.match(pattern);
      if (match) {
        result.accountHolderName = match[1].trim();
        break;
      }
    }
  }

  /**
   * Parse transaction from CSV record
   */
  private parseTransaction(record: any, template: BankTemplate, lineNumber: number): BankTransaction | null {
    if (!template.csvFormat) return null;

    const cols = template.csvFormat.columns;

    // Get date
    const dateStr = this.getColumnValue(record, cols.date);
    if (!dateStr) return null;

    const date = this.parseDate(dateStr, template.dateFormats);
    if (!date) {
      throw new Error(`Invalid date format: ${dateStr}`);
    }

    // Get amounts
    const debitStr = this.getColumnValue(record, cols.debit);
    const creditStr = this.getColumnValue(record, cols.credit);
    const balanceStr = this.getColumnValue(record, cols.balance);

    const debit = debitStr ? this.parseAmount(debitStr) : undefined;
    const credit = creditStr ? this.parseAmount(creditStr) : undefined;
    const balance = this.parseAmount(balanceStr);

    if (balance === undefined) {
      throw new Error('Balance is required');
    }

    // Get description
    const description = this.getColumnValue(record, cols.description) || '';
    const narration = this.getColumnValue(record, cols.narration) || description;

    return {
      date,
      description,
      narration,
      chequeNumber: this.getColumnValue(record, cols.chequeNumber),
      debit,
      credit,
      balance,
      valueDate: cols.valueDate ? this.parseDate(this.getColumnValue(record, cols.valueDate), template.dateFormats) : undefined,
      referenceNumber: this.getColumnValue(record, cols.referenceNumber),
    };
  }

  /**
   * Parse transaction from Excel row
   */
  private parseExcelRow(row: any[], template: BankTemplate, lineNumber: number): BankTransaction | null {
    if (!template.excelFormat) return null;

    const cols = template.excelFormat.columns;

    // Get date
    const dateValue = this.getColumnValue(row, cols.date);
    if (!dateValue) return null;

    const date = this.parseExcelDate(dateValue, template.dateFormats);
    if (!date) {
      throw new Error(`Invalid date: ${dateValue}`);
    }

    // Get amounts
    const debit = this.parseAmount(this.getColumnValue(row, cols.debit));
    const credit = this.parseAmount(this.getColumnValue(row, cols.credit));
    const balance = this.parseAmount(this.getColumnValue(row, cols.balance));

    if (balance === undefined) {
      throw new Error('Balance is required');
    }

    const description = String(this.getColumnValue(row, cols.description) || '');
    const narration = cols.narration ? String(this.getColumnValue(row, cols.narration) || description) : description;

    return {
      date,
      description,
      narration,
      chequeNumber: this.getColumnValue(row, cols.chequeNumber)?.toString(),
      debit,
      credit,
      balance,
      valueDate: cols.valueDate ? this.parseExcelDate(this.getColumnValue(row, cols.valueDate), template.dateFormats) : undefined,
      referenceNumber: this.getColumnValue(row, cols.referenceNumber)?.toString(),
    };
  }

  /**
   * Get column value by index or name
   */
  private getColumnValue(record: any, column: number | string | undefined): any {
    if (column === undefined) return undefined;
    
    if (typeof column === 'number') {
      return Array.isArray(record) ? record[column] : undefined;
    }
    
    return record[column];
  }

  /**
   * Parse amount from string
   */
  private parseAmount(value: any): number | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    
    let strValue = String(value).trim();
    // Remove currency symbols, commas, and spaces
    strValue = strValue.replace(/[₹$,\s]/g, '');
    // Remove parentheses (negative amounts)
    const isNegative = strValue.includes('(') && strValue.includes(')');
    strValue = strValue.replace(/[()]/g, '');
    
    const num = parseFloat(strValue);
    if (isNaN(num)) return undefined;
    
    return isNegative ? -num : num;
  }

  /**
   * Parse date from string
   */
  private parseDate(dateStr: string, formats: string[]): Date | undefined {
    if (!dateStr) return undefined;

    // Try standard parsing first
    const standardDate = new Date(dateStr);
    if (!isNaN(standardDate.getTime())) {
      return standardDate;
    }

    // Try custom formats
    for (const format of formats) {
      const date = this.parseDateWithFormat(dateStr, format);
      if (date) return date;
    }

    return undefined;
  }

  /**
   * Parse date with specific format
   */
  private parseDateWithFormat(dateStr: string, format: string): Date | undefined {
    try {
      const parts = dateStr.split(/[-/\s]/);
      const formatParts = format.split(/[-/\s]/);

      let day = 0, month = 0, year = 0;

      for (let i = 0; i < formatParts.length; i++) {
        const formatPart = formatParts[i].toUpperCase();
        const value = parts[i];

        if (formatPart.includes('DD')) {
          day = parseInt(value);
        } else if (formatPart.includes('MM')) {
          if (isNaN(parseInt(value))) {
            // Month name
            const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
            month = monthNames.indexOf(value.toUpperCase().substring(0, 3));
          } else {
            month = parseInt(value) - 1;
          }
        } else if (formatPart.includes('YY')) {
          year = parseInt(value);
          if (year < 100) {
            year += year < 50 ? 2000 : 1900;
          }
        }
      }

      if (day && month >= 0 && year) {
        return new Date(year, month, day);
      }
    } catch (error) {
      // Ignore parsing errors
    }

    return undefined;
  }

  /**
   * Read an Excel workbook into a row/column matrix.
   *
   * Returns the first worksheet as `any[][]`, matching the shape the parser
   * previously received from XLSX.utils.sheet_to_json(header: 1).
   */
  private async readExcelRows(fileBuffer: Buffer): Promise<any[][]> {
    const ExcelJS = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(fileBuffer as any);

    const worksheet = workbook.worksheets[0];
    if (!worksheet) return [];

    const rows: any[][] = [];
    const columnCount = worksheet.columnCount;

    worksheet.eachRow({ includeEmpty: true }, (row) => {
      const values: any[] = [];
      for (let col = 1; col <= columnCount; col++) {
        const cell = row.getCell(col);
        const value = cell.value;

        if (value === null || value === undefined) {
          values.push('');
        } else if (value instanceof Date) {
          values.push(value);
        } else if (typeof value === 'object') {
          // Rich text, formula results and hyperlinks arrive as objects.
          const objectValue = value as any;
          if (typeof objectValue.result !== 'undefined') {
            values.push(objectValue.result);
          } else if (typeof objectValue.text !== 'undefined') {
            values.push(objectValue.text);
          } else if (Array.isArray(objectValue.richText)) {
            values.push(objectValue.richText.map((part: any) => part.text).join(''));
          } else {
            values.push(String(cell.text ?? ''));
          }
        } else {
          values.push(value);
        }
      }
      rows.push(values);
    });

    return rows;
  }

  /**
   * Parse Excel date (Date instance, serial number, or string)
   */
  private parseExcelDate(value: any, formats: string[]): Date | undefined {
    if (!value) return undefined;

    // exceljs already converts date-formatted cells into Date objects.
    if (value instanceof Date) {
      return value;
    }

    // Fall back to interpreting a raw Excel serial number. Excel's epoch is
    // 1899-12-30 (accounting for its 1900 leap-year bug).
    if (typeof value === 'number') {
      const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);
      const MS_PER_DAY = 24 * 60 * 60 * 1000;
      const parsed = new Date(EXCEL_EPOCH_UTC + Math.round(value * MS_PER_DAY));
      return Number.isNaN(parsed.getTime()) ? undefined : parsed;
    }

    // Otherwise parse as string
    return this.parseDate(String(value), formats);
  }

  /**
   * Validate transactions
   */
  private validateTransactions(result: BankStatementParseResult): void {
    // Check for duplicate transactions
    const seen = new Set<string>();
    for (const txn of result.transactions) {
      const key = `${txn.date.toISOString()}-${txn.debit || 0}-${txn.credit || 0}-${txn.description}`;
      if (seen.has(key)) {
        result.warnings.push(`Possible duplicate transaction on ${txn.date.toLocaleDateString()}: ${txn.description}`);
      }
      seen.add(key);
    }

    // Check for missing amounts
    for (const txn of result.transactions) {
      if (!txn.debit && !txn.credit) {
        result.warnings.push(`Transaction on ${txn.date.toLocaleDateString()} has no debit or credit amount`);
      }
    }

    // Validate balance progression
    for (let i = 1; i < result.transactions.length; i++) {
      const prev = result.transactions[i - 1];
      const curr = result.transactions[i];
      
      let expectedBalance = prev.balance;
      if (curr.debit) expectedBalance -= curr.debit;
      if (curr.credit) expectedBalance += curr.credit;
      
      const diff = Math.abs(expectedBalance - curr.balance);
      if (diff > 0.01) {
        result.warnings.push(
          `Balance mismatch on ${curr.date.toLocaleDateString()}: ` +
          `Expected ${expectedBalance.toFixed(2)}, Got ${curr.balance.toFixed(2)}`
        );
      }
    }
  }

  /**
   * Parse bank statement from PDF file
   * Uses text extraction and pattern matching for Indian bank formats
   */
  async parsePDF(pdfBuffer: Buffer, bankName?: string): Promise<BankStatementParseResult> {
    const result: BankStatementParseResult = {
      bankName: bankName || 'Unknown',
      accountNumber: '',
      statementPeriod: {
        from: new Date(),
        to: new Date(),
      },
      openingBalance: 0,
      closingBalance: 0,
      transactions: [],
      errors: [],
      warnings: [],
    };

    try {
      // Dynamic import for pdf-parse (optional dependency)
      let pdfParse: (buffer: Buffer) => Promise<PDFParseResult>;
      try {
        pdfParse = (await import('pdf-parse')).default;
      } catch {
        result.errors.push({
          type: 'INVALID_FORMAT',
          message: 'PDF parsing requires pdf-parse package. Install with: npm install pdf-parse',
        });
        return result;
      }

      const pdfData = await pdfParse(pdfBuffer);
      const text = pdfData.text;

      // Detect bank from content
      const template = bankName
        ? this.templates.find(t => t.bankName === bankName)
        : this.detectBankFromContent(text);

      if (!template) {
        result.errors.push({
          type: 'UNRECOGNIZED_BANK',
          message: 'Could not identify bank format from PDF. Please specify the bank name.',
        });
        return result;
      }

      result.bankName = template.bankName;

      // Extract account info
      this.extractAccountInfo(text, result);

      // Parse transactions based on bank-specific patterns
      const transactions = this.extractPDFTransactions(text, template);
      result.transactions = transactions;

      // Calculate balances
      if (result.transactions.length > 0) {
        result.closingBalance = result.transactions[result.transactions.length - 1].balance;
        
        const firstTransaction = result.transactions[0];
        if (firstTransaction.debit) {
          result.openingBalance = firstTransaction.balance + firstTransaction.debit;
        } else if (firstTransaction.credit) {
          result.openingBalance = firstTransaction.balance - firstTransaction.credit;
        }

        result.statementPeriod.from = result.transactions[0].date;
        result.statementPeriod.to = result.transactions[result.transactions.length - 1].date;
      }

      this.validateTransactions(result);

    } catch (error) {
      result.errors.push({
        type: 'INVALID_FORMAT',
        message: `Failed to parse PDF: ${error instanceof Error ? error.message : 'Unknown error'}`,
        context: error,
      });
    }

    return result;
  }

  /**
   * Extract transactions from PDF text using pattern matching
   */
  private extractPDFTransactions(text: string, template: BankTemplate): BankTransaction[] {
    const transactions: BankTransaction[] = [];
    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    // Common patterns for Indian bank statements
    const patterns = this.getPDFPatterns(template.bankName);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Try to match transaction line
      for (const pattern of patterns) {
        const match = line.match(pattern.regex);
        if (match) {
          try {
            const txn = this.parsePDFTransactionMatch(match, pattern, template.dateFormats);
            if (txn) {
              transactions.push(txn);
            }
          } catch {
            // Skip invalid lines
          }
          break;
        }
      }
    }

    return transactions;
  }

  /**
   * Get PDF parsing patterns for specific bank
   */
  private getPDFPatterns(bankName: string): PDFPattern[] {
    const commonPatterns: PDFPattern[] = [
      // Pattern: DD/MM/YYYY Description Amount Balance
      {
        regex: /(\d{2}[\/\-]\d{2}[\/\-]\d{2,4})\s+(.+?)\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)\s*(Dr|Cr)?/i,
        groups: { date: 1, description: 2, amount: 3, balance: 4, type: 5 },
      },
      // Pattern: DD-MMM-YYYY Description Debit Credit Balance
      {
        regex: /(\d{2}[\/\-][A-Za-z]{3}[\/\-]\d{2,4})\s+(.+?)\s+([\d,]+\.?\d*)?\s+([\d,]+\.?\d*)?\s+([\d,]+\.?\d*)/i,
        groups: { date: 1, description: 2, debit: 3, credit: 4, balance: 5 },
      },
    ];

    // Bank-specific patterns
    const bankPatterns: Record<string, PDFPattern[]> = {
      'HDFC Bank': [
        {
          regex: /(\d{2}\/\d{2}\/\d{2,4})\s+(.+?)\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)/,
          groups: { date: 1, description: 2, debit: 3, credit: 4, balance: 5 },
        },
      ],
      'ICICI Bank': [
        {
          regex: /(\d{2}[\/\-]\d{2}[\/\-]\d{4})\s+(.+?)\s+([\d,]+\.?\d*)?\s+([\d,]+\.?\d*)?\s+([\d,]+\.?\d*)/,
          groups: { date: 1, description: 2, debit: 3, credit: 4, balance: 5 },
        },
      ],
      'State Bank of India': [
        {
          regex: /(\d{2}\s+[A-Za-z]{3}\s+\d{4})\s+(.+?)\s+([\d,]+\.?\d*)?\s+([\d,]+\.?\d*)?\s+([\d,]+\.?\d*)/,
          groups: { date: 1, description: 2, debit: 3, credit: 4, balance: 5 },
        },
      ],
    };

    return bankPatterns[bankName] || commonPatterns;
  }

  /**
   * Parse transaction from PDF regex match
   */
  private parsePDFTransactionMatch(
    match: RegExpMatchArray,
    pattern: PDFPattern,
    dateFormats: string[]
  ): BankTransaction | null {
    const groups = pattern.groups;

    // Parse date
    const dateStr = match[groups.date];
    const date = this.parseDate(dateStr, dateFormats);
    if (!date) return null;

    // Parse amounts
    let debit: number | undefined;
    let credit: number | undefined;
    let balance: number;

    if (groups.debit && groups.credit) {
      debit = this.parseAmount(match[groups.debit]);
      credit = this.parseAmount(match[groups.credit]);
      balance = this.parseAmount(match[groups.balance]) || 0;
    } else if (groups.amount && groups.type) {
      const amount = this.parseAmount(match[groups.amount]);
      const type = match[groups.type]?.toLowerCase();
      if (type === 'dr') {
        debit = amount;
      } else {
        credit = amount;
      }
      balance = this.parseAmount(match[groups.balance]) || 0;
    } else {
      balance = this.parseAmount(match[groups.balance]) || 0;
    }

    const description = match[groups.description]?.trim() || '';

    return {
      date,
      description,
      narration: description,
      debit,
      credit,
      balance,
    };
  }

  /**
   * Auto-detect file format and parse accordingly
   */
  async parseAuto(
    fileBuffer: Buffer,
    fileName: string,
    bankName?: string
  ): Promise<BankStatementParseResult> {
    const extension = fileName.toLowerCase().split('.').pop();

    switch (extension) {
      case 'csv':
        return this.parseCSV(fileBuffer.toString('utf-8'), bankName);
      case 'xlsx':
      case 'xls':
        return this.parseExcel(fileBuffer, bankName);
      case 'pdf':
        return this.parsePDF(fileBuffer, bankName);
      default:
        return {
          bankName: bankName || 'Unknown',
          accountNumber: '',
          statementPeriod: { from: new Date(), to: new Date() },
          openingBalance: 0,
          closingBalance: 0,
          transactions: [],
          errors: [{
            type: 'INVALID_FORMAT',
            message: `Unsupported file format: ${extension}. Supported formats: CSV, XLSX, XLS, PDF`,
          }],
          warnings: [],
        };
    }
  }

  /**
   * Get list of supported banks
   */
  getSupportedBanks(): string[] {
    return this.templates.map(t => t.bankName);
  }

  /**
   * Get supported file formats
   */
  getSupportedFormats(): string[] {
    return ['CSV', 'XLSX', 'XLS', 'PDF'];
  }

  /**
   * Add custom bank template
   */
  addBankTemplate(template: BankTemplate): void {
    this.templates.push(template);
  }
}

/**
 * PDF pattern interface for transaction extraction
 */
interface PDFPattern {
  regex: RegExp;
  groups: {
    date: number;
    description: number;
    debit?: number;
    credit?: number;
    amount?: number;
    balance: number;
    type?: number;
  };
}

export const bankStatementParser = new BankStatementParser();
