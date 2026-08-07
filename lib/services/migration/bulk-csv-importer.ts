// @ts-nocheck
/**
 * Bulk CSV Importer
 * 
 * Handle very large files (millions of records) with batch processing and progress tracking.
 * Supports streaming for memory efficiency.
 * 
 * Requirements: 13.1
 */

import { parse } from 'csv-parse';
import { createReadStream } from 'fs';
import { Readable } from 'stream';

export interface CSVImportOptions {
  batchSize?: number;
  skipRows?: number;
  hasHeader?: boolean;
  delimiter?: string;
  encoding?: BufferEncoding;
  validateRow?: (row: any, rowNumber: number) => ValidationResult;
  transformRow?: (row: any, rowNumber: number) => any;
  onProgress?: (progress: ImportProgress) => void;
  onBatchComplete?: (batch: any[], batchNumber: number) => Promise<void>;
  stopOnError?: boolean;
  maxErrors?: number;
}

export interface ValidationResult {
  valid: boolean;
  errors?: string[];
  warnings?: string[];
}

export interface ImportProgress {
  totalRows: number;
  processedRows: number;
  successfulRows: number;
  failedRows: number;
  currentBatch: number;
  totalBatches?: number;
  percentage: number;
  estimatedTimeRemaining?: number;
  rowsPerSecond: number;
}

export interface ImportResult {
  success: boolean;
  totalRows: number;
  successfulRows: number;
  failedRows: number;
  skippedRows: number;
  errors: ImportError[];
  warnings: string[];
  duration: number;
  summary: ImportSummary;
}

export interface ImportError {
  rowNumber: number;
  row: any;
  errors: string[];
  type: 'VALIDATION' | 'TRANSFORMATION' | 'PROCESSING';
}

export interface ImportSummary {
  startTime: Date;
  endTime: Date;
  duration: number;
  averageRowsPerSecond: number;
  peakRowsPerSecond: number;
  memoryUsage: {
    heapUsed: number;
    heapTotal: number;
    external: number;
  };
}

export class BulkCSVImporter {
  private defaultBatchSize = 1000;
  private defaultMaxErrors = 100;

  /**
   * Import CSV from file path with streaming
   */
  async importFromFile(
    filePath: string,
    options: CSVImportOptions = {}
  ): Promise<ImportResult> {
    const stream = createReadStream(filePath, {
      encoding: options.encoding || 'utf8',
    });

    return this.importFromStream(stream, options);
  }

  /**
   * Import CSV from buffer
   */
  async importFromBuffer(
    buffer: Buffer,
    options: CSVImportOptions = {}
  ): Promise<ImportResult> {
    const stream = Readable.from(buffer.toString(options.encoding || 'utf8'));
    return this.importFromStream(stream, options);
  }

  /**
   * Import CSV from string
   */
  async importFromString(
    csvContent: string,
    options: CSVImportOptions = {}
  ): Promise<ImportResult> {
    const stream = Readable.from(csvContent);
    return this.importFromStream(stream, options);
  }

  /**
   * Import CSV from stream (main implementation)
   */
  async importFromStream(
    stream: Readable,
    options: CSVImportOptions = {}
  ): Promise<ImportResult> {
    const startTime = Date.now();
    const batchSize = options.batchSize || this.defaultBatchSize;
    const maxErrors = options.maxErrors || this.defaultMaxErrors;

    const result: ImportResult = {
      success: true,
      totalRows: 0,
      successfulRows: 0,
      failedRows: 0,
      skippedRows: options.skipRows || 0,
      errors: [],
      warnings: [],
      duration: 0,
      summary: {
        startTime: new Date(),
        endTime: new Date(),
        duration: 0,
        averageRowsPerSecond: 0,
        peakRowsPerSecond: 0,
        memoryUsage: {
          heapUsed: 0,
          heapTotal: 0,
          external: 0,
        },
      },
    };

    let currentBatch: any[] = [];
    let batchNumber = 0;
    let rowNumber = 0;
    let peakRowsPerSecond = 0;
    let lastProgressUpdate = Date.now();
    let rowsSinceLastUpdate = 0;

    try {
      const parser = stream.pipe(
        parse({
          columns: options.hasHeader !== false,
          skip_empty_lines: true,
          trim: true,
          delimiter: options.delimiter || ',',
          from: options.skipRows ? options.skipRows + 1 : 1,
          relax_quotes: true,
          relax_column_count: true,
        })
      );

      for await (const row of parser) {
        rowNumber++;
        result.totalRows++;
        rowsSinceLastUpdate++;

        try {
          // Validate row
          if (options.validateRow) {
            const validation = options.validateRow(row, rowNumber);
            if (!validation.valid) {
              result.failedRows++;
              result.errors.push({
                rowNumber,
                row,
                errors: validation.errors || ['Validation failed'],
                type: 'VALIDATION',
              });

              if (validation.warnings) {
                result.warnings.push(...validation.warnings.map(w => `Row ${rowNumber}: ${w}`));
              }

              if (options.stopOnError || result.errors.length >= maxErrors) {
                result.success = false;
                break;
              }
              continue;
            }

            if (validation.warnings) {
              result.warnings.push(...validation.warnings.map(w => `Row ${rowNumber}: ${w}`));
            }
          }

          // Transform row
          let transformedRow = row;
          if (options.transformRow) {
            try {
              transformedRow = options.transformRow(row, rowNumber);
            } catch (error) {
              result.failedRows++;
              result.errors.push({
                rowNumber,
                row,
                errors: [`Transformation failed: ${error instanceof Error ? error.message : 'Unknown error'}`],
                type: 'TRANSFORMATION',
              });

              if (options.stopOnError || result.errors.length >= maxErrors) {
                result.success = false;
                break;
              }
              continue;
            }
          }

          // Add to batch
          currentBatch.push(transformedRow);
          result.successfulRows++;

          // Process batch when full
          if (currentBatch.length >= batchSize) {
            batchNumber++;
            
            if (options.onBatchComplete) {
              try {
                await options.onBatchComplete(currentBatch, batchNumber);
              } catch (error) {
                result.failedRows += currentBatch.length;
                result.successfulRows -= currentBatch.length;
                result.errors.push({
                  rowNumber,
                  row: currentBatch,
                  errors: [`Batch processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`],
                  type: 'PROCESSING',
                });

                if (options.stopOnError) {
                  result.success = false;
                  break;
                }
              }
            }

            currentBatch = [];

            // Update progress
            if (options.onProgress) {
              const now = Date.now();
              const timeSinceLastUpdate = (now - lastProgressUpdate) / 1000;
              const rowsPerSecond = rowsSinceLastUpdate / timeSinceLastUpdate;
              
              if (rowsPerSecond > peakRowsPerSecond) {
                peakRowsPerSecond = rowsPerSecond;
              }

              const progress: ImportProgress = {
                totalRows: result.totalRows,
                processedRows: result.successfulRows + result.failedRows,
                successfulRows: result.successfulRows,
                failedRows: result.failedRows,
                currentBatch: batchNumber,
                percentage: 0, // Unknown for streaming
                rowsPerSecond,
              };

              options.onProgress(progress);
              
              lastProgressUpdate = now;
              rowsSinceLastUpdate = 0;
            }
          }
        } catch (error) {
          result.failedRows++;
          result.errors.push({
            rowNumber,
            row,
            errors: [`Unexpected error: ${error instanceof Error ? error.message : 'Unknown error'}`],
            type: 'PROCESSING',
          });

          if (options.stopOnError || result.errors.length >= maxErrors) {
            result.success = false;
            break;
          }
        }
      }

      // Process remaining batch
      if (currentBatch.length > 0 && options.onBatchComplete) {
        batchNumber++;
        try {
          await options.onBatchComplete(currentBatch, batchNumber);
        } catch (error) {
          result.failedRows += currentBatch.length;
          result.successfulRows -= currentBatch.length;
          result.errors.push({
            rowNumber,
            row: currentBatch,
            errors: [`Final batch processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`],
            type: 'PROCESSING',
          });
        }
      }

      // Final progress update
      if (options.onProgress) {
        const now = Date.now();
        const timeSinceLastUpdate = (now - lastProgressUpdate) / 1000;
        const rowsPerSecond = rowsSinceLastUpdate / timeSinceLastUpdate;

        options.onProgress({
          totalRows: result.totalRows,
          processedRows: result.successfulRows + result.failedRows,
          successfulRows: result.successfulRows,
          failedRows: result.failedRows,
          currentBatch: batchNumber,
          percentage: 100,
          rowsPerSecond,
        });
      }

    } catch (error) {
      result.success = false;
      result.errors.push({
        rowNumber: 0,
        row: null,
        errors: [`Import failed: ${error instanceof Error ? error.message : 'Unknown error'}`],
        type: 'PROCESSING',
      });
    }

    // Calculate summary
    const endTime = Date.now();
    const duration = (endTime - startTime) / 1000;
    const memUsage = process.memoryUsage();

    result.duration = duration;
    result.summary = {
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      duration,
      averageRowsPerSecond: result.totalRows / duration,
      peakRowsPerSecond,
      memoryUsage: {
        heapUsed: memUsage.heapUsed,
        heapTotal: memUsage.heapTotal,
        external: memUsage.external,
      },
    };

    return result;
  }

  /**
   * Validate CSV structure before import
   */
  async validateCSV(
    filePath: string,
    options: {
      expectedColumns?: string[];
      requiredColumns?: string[];
      maxSampleRows?: number;
    } = {}
  ): Promise<{
    valid: boolean;
    columns: string[];
    sampleRows: any[];
    errors: string[];
    warnings: string[];
  }> {
    const result = {
      valid: true,
      columns: [] as string[],
      sampleRows: [] as any[],
      errors: [] as string[],
      warnings: [] as string[],
    };

    const maxSampleRows = options.maxSampleRows || 10;
    let rowCount = 0;

    try {
      const stream = createReadStream(filePath, { encoding: 'utf8' });
      const parser = stream.pipe(
        parse({
          columns: true,
          skip_empty_lines: true,
          trim: true,
          relax_quotes: true,
        })
      );

      for await (const row of parser) {
        if (rowCount === 0) {
          result.columns = Object.keys(row);

          // Check expected columns
          if (options.expectedColumns) {
            const missing = options.expectedColumns.filter(col => !result.columns.includes(col));
            if (missing.length > 0) {
              result.warnings.push(`Missing expected columns: ${missing.join(', ')}`);
            }

            const extra = result.columns.filter(col => !options.expectedColumns!.includes(col));
            if (extra.length > 0) {
              result.warnings.push(`Extra columns found: ${extra.join(', ')}`);
            }
          }

          // Check required columns
          if (options.requiredColumns) {
            const missing = options.requiredColumns.filter(col => !result.columns.includes(col));
            if (missing.length > 0) {
              result.valid = false;
              result.errors.push(`Missing required columns: ${missing.join(', ')}`);
            }
          }
        }

        if (rowCount < maxSampleRows) {
          result.sampleRows.push(row);
        }

        rowCount++;

        if (rowCount >= maxSampleRows && result.columns.length > 0) {
          break;
        }
      }

      if (rowCount === 0) {
        result.valid = false;
        result.errors.push('CSV file is empty');
      }

    } catch (error) {
      result.valid = false;
      result.errors.push(`Validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }

    return result;
  }

  /**
   * Estimate import time
   */
  async estimateImportTime(
    filePath: string,
    options: {
      sampleSize?: number;
      processingTimePerRow?: number;
    } = {}
  ): Promise<{
    estimatedRows: number;
    estimatedDuration: number;
    estimatedMemory: number;
  }> {
    const sampleSize = options.sampleSize || 1000;
    const processingTimePerRow = options.processingTimePerRow || 0.001; // 1ms per row

    let rowCount = 0;
    const startTime = Date.now();

    try {
      const stream = createReadStream(filePath, { encoding: 'utf8' });
      const parser = stream.pipe(
        parse({
          columns: true,
          skip_empty_lines: true,
          trim: true,
        })
      );

      for await (const row of parser) {
        rowCount++;
        if (rowCount >= sampleSize) {
          break;
        }
      }

      const sampleDuration = (Date.now() - startTime) / 1000;
      const rowsPerSecond = rowCount / sampleDuration;

      // Estimate total rows (rough estimate based on file size)
      const fs = await import('fs/promises');
      const stats = await fs.stat(filePath);
      const avgBytesPerRow = stats.size / rowCount;
      const estimatedRows = Math.ceil(stats.size / avgBytesPerRow);

      // Estimate duration
      const estimatedDuration = (estimatedRows / rowsPerSecond) + (estimatedRows * processingTimePerRow);

      // Estimate memory (rough estimate)
      const memUsage = process.memoryUsage();
      const memoryPerRow = memUsage.heapUsed / rowCount;
      const estimatedMemory = memoryPerRow * estimatedRows;

      return {
        estimatedRows,
        estimatedDuration,
        estimatedMemory,
      };

    } catch (error) {
      throw new Error(`Estimation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Create progress tracker
   */
  createProgressTracker(totalRows?: number): (progress: ImportProgress) => void {
    let lastUpdate = Date.now();
    const startTime = Date.now();

    return (progress: ImportProgress) => {
      const now = Date.now();
      const elapsed = (now - startTime) / 1000;
      const timeSinceLastUpdate = (now - lastUpdate) / 1000;

      if (timeSinceLastUpdate < 1) {
        return; // Update at most once per second
      }

      const percentage = totalRows 
        ? (progress.processedRows / totalRows) * 100
        : 0;

      const estimatedTimeRemaining = totalRows && progress.rowsPerSecond > 0
        ? (totalRows - progress.processedRows) / progress.rowsPerSecond
        : undefined;

      console.log(
        `Progress: ${progress.processedRows.toLocaleString()}/${totalRows?.toLocaleString() || '?'} rows ` +
        `(${percentage.toFixed(1)}%) | ` +
        `${progress.rowsPerSecond.toFixed(0)} rows/sec | ` +
        `Success: ${progress.successfulRows.toLocaleString()} | ` +
        `Failed: ${progress.failedRows.toLocaleString()} | ` +
        `Batch: ${progress.currentBatch} | ` +
        `ETA: ${estimatedTimeRemaining ? this.formatDuration(estimatedTimeRemaining) : 'Unknown'}`
      );

      lastUpdate = now;
    };
  }

  /**
   * Format duration in human-readable format
   */
  private formatDuration(seconds: number): string {
    if (seconds < 60) {
      return `${Math.ceil(seconds)}s`;
    } else if (seconds < 3600) {
      const minutes = Math.floor(seconds / 60);
      const secs = Math.ceil(seconds % 60);
      return `${minutes}m ${secs}s`;
    } else {
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      return `${hours}h ${minutes}m`;
    }
  }

  /**
   * Format memory size in human-readable format
   */
  formatMemorySize(bytes: number): string {
    const units = ['B', 'KB', 'MB', 'GB'];
    let size = bytes;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }

    return `${size.toFixed(2)} ${units[unitIndex]}`;
  }
}

export const bulkCSVImporter = new BulkCSVImporter();
