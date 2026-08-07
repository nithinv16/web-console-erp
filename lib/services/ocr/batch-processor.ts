// @ts-nocheck
/**
 * OCR Batch Processor
 * 
 * Handles batch processing of multiple invoices with:
 * - Concurrent processing with configurable limits
 * - Progress tracking and reporting
 * - Error handling and retry logic
 * - Support for multiple upload sources (web, mobile, email)
 * 
 * Task: 21.5 - Add batch processing
 * Requirements: 22.4
 */

import { InvoiceOCRService } from './invoice-ocr-service';
import { ExtractedInvoiceData } from './invoice-data-extractor';

export interface BatchProcessingOptions {
  maxConcurrency?: number;
  retryFailures?: boolean;
  maxRetries?: number;
  onProgress?: (progress: BatchProgress) => void;
  onItemComplete?: (result: BatchItemResult) => void;
  onItemError?: (error: BatchItemError) => void;
}

export interface BatchItem {
  id: string;
  file: Buffer;
  filename: string;
  source: 'web' | 'mobile' | 'email';
  metadata?: Record<string, any>;
}

export interface BatchProgress {
  total: number;
  completed: number;
  failed: number;
  inProgress: number;
  percentage: number;
}

export interface BatchItemResult {
  id: string;
  filename: string;
  success: boolean;
  data?: ExtractedInvoiceData;
  error?: string;
  processingTime: number;
  retryCount: number;
}

export interface BatchItemError {
  id: string;
  filename: string;
  error: string;
  retryCount: number;
}

export interface BatchResult {
  batchId: string;
  totalItems: number;
  successCount: number;
  failureCount: number;
  results: BatchItemResult[];
  totalProcessingTime: number;
  startTime: Date;
  endTime: Date;
}

export class BatchProcessor {
  private ocrService: InvoiceOCRService;
  private maxConcurrency: number;
  private retryFailures: boolean;
  private maxRetries: number;

  constructor(options: BatchProcessingOptions = {}) {
    this.ocrService = new InvoiceOCRService();
    this.maxConcurrency = options.maxConcurrency || 3;
    this.retryFailures = options.retryFailures ?? true;
    this.maxRetries = options.maxRetries || 2;
  }

  /**
   * Process a batch of invoices
   */
  async processBatch(
    items: BatchItem[],
    options: BatchProcessingOptions = {}
  ): Promise<BatchResult> {
    const batchId = this.generateBatchId();
    const startTime = new Date();
    
    const progress: BatchProgress = {
      total: items.length,
      completed: 0,
      failed: 0,
      inProgress: 0,
      percentage: 0,
    };

    const results: BatchItemResult[] = [];
    const failedItems: Array<{ item: BatchItem; retryCount: number }> = [];

    // Process items in batches with concurrency limit
    for (let i = 0; i < items.length; i += this.maxConcurrency) {
      const batch = items.slice(i, i + this.maxConcurrency);
      progress.inProgress = batch.length;
      
      const batchResults = await Promise.allSettled(
        batch.map(item => this.processItem(item, 0))
      );

      for (let j = 0; j < batchResults.length; j++) {
        const result = batchResults[j];
        const item = batch[j];

        if (result.status === 'fulfilled') {
          results.push(result.value);
          
          if (result.value.success) {
            progress.completed++;
          } else {
            progress.failed++;
            if (this.retryFailures && result.value.retryCount < this.maxRetries) {
              failedItems.push({ item, retryCount: result.value.retryCount });
            }
          }
        } else {
          // Promise rejected
          const errorResult: BatchItemResult = {
            id: item.id,
            filename: item.filename,
            success: false,
            error: result.reason?.message || 'Unknown error',
            processingTime: 0,
            retryCount: 0,
          };
          results.push(errorResult);
          progress.failed++;
          
          if (this.retryFailures) {
            failedItems.push({ item, retryCount: 0 });
          }

          if (options.onItemError) {
            options.onItemError({
              id: item.id,
              filename: item.filename,
              error: errorResult.error!,
              retryCount: 0,
            });
          }
        }

        if (options.onItemComplete) {
          options.onItemComplete(results[results.length - 1]);
        }
      }

      progress.inProgress = 0;
      progress.percentage = Math.round((progress.completed + progress.failed) / progress.total * 100);
      
      if (options.onProgress) {
        options.onProgress({ ...progress });
      }
    }

    // Retry failed items
    if (failedItems.length > 0 && this.retryFailures) {
      const retryResults = await this.retryFailedItems(failedItems, options);
      
      for (const retryResult of retryResults) {
        // Update the original result
        const originalIndex = results.findIndex(r => r.id === retryResult.id);
        if (originalIndex !== -1) {
          results[originalIndex] = retryResult;
          
          if (retryResult.success) {
            progress.completed++;
            progress.failed--;
          }
        }
      }

      progress.percentage = Math.round((progress.completed + progress.failed) / progress.total * 100);
      
      if (options.onProgress) {
        options.onProgress({ ...progress });
      }
    }

    const endTime = new Date();
    const totalProcessingTime = endTime.getTime() - startTime.getTime();

    return {
      batchId,
      totalItems: items.length,
      successCount: progress.completed,
      failureCount: progress.failed,
      results,
      totalProcessingTime,
      startTime,
      endTime,
    };
  }

  /**
   * Process a single item
   */
  private async processItem(
    item: BatchItem,
    retryCount: number
  ): Promise<BatchItemResult> {
    const startTime = Date.now();

    try {
      const result = await this.ocrService.extractFromImage(item.file, {
        enhance: true,
        provider: 'auto', // Use automatic provider selection
      });

      const processingTime = Date.now() - startTime;

      return {
        id: item.id,
        filename: item.filename,
        success: true,
        data: result.data,
        processingTime,
        retryCount,
      };
    } catch (error: any) {
      const processingTime = Date.now() - startTime;

      return {
        id: item.id,
        filename: item.filename,
        success: false,
        error: error.message || 'OCR processing failed',
        processingTime,
        retryCount,
      };
    }
  }

  /**
   * Retry failed items
   */
  private async retryFailedItems(
    failedItems: Array<{ item: BatchItem; retryCount: number }>,
    options: BatchProcessingOptions
  ): Promise<BatchItemResult[]> {
    const results: BatchItemResult[] = [];

    for (const { item, retryCount } of failedItems) {
      if (retryCount >= this.maxRetries) {
        continue;
      }

      // Exponential backoff
      const delay = Math.pow(2, retryCount) * 1000;
      await this.sleep(delay);

      const result = await this.processItem(item, retryCount + 1);
      results.push(result);

      if (options.onItemComplete) {
        options.onItemComplete(result);
      }

      if (!result.success && options.onItemError) {
        options.onItemError({
          id: item.id,
          filename: item.filename,
          error: result.error!,
          retryCount: retryCount + 1,
        });
      }
    }

    return results;
  }

  /**
   * Process invoices from mobile app upload
   */
  async processMobileUpload(
    files: Array<{ id: string; buffer: Buffer; filename: string }>,
    options: BatchProcessingOptions = {}
  ): Promise<BatchResult> {
    const items: BatchItem[] = files.map(file => ({
      id: file.id,
      file: file.buffer,
      filename: file.filename,
      source: 'mobile',
      metadata: {
        uploadedAt: new Date(),
        platform: 'mobile',
      },
    }));

    return this.processBatch(items, options);
  }

  /**
   * Process invoices from email attachments
   */
  async processEmailAttachments(
    attachments: Array<{
      id: string;
      buffer: Buffer;
      filename: string;
      emailFrom: string;
      emailSubject: string;
    }>,
    options: BatchProcessingOptions = {}
  ): Promise<BatchResult> {
    const items: BatchItem[] = attachments.map(attachment => ({
      id: attachment.id,
      file: attachment.buffer,
      filename: attachment.filename,
      source: 'email',
      metadata: {
        emailFrom: attachment.emailFrom,
        emailSubject: attachment.emailSubject,
        receivedAt: new Date(),
      },
    }));

    return this.processBatch(items, options);
  }

  /**
   * Process invoices from web upload
   */
  async processWebUpload(
    files: Array<{ id: string; buffer: Buffer; filename: string }>,
    userId: string,
    options: BatchProcessingOptions = {}
  ): Promise<BatchResult> {
    const items: BatchItem[] = files.map(file => ({
      id: file.id,
      file: file.buffer,
      filename: file.filename,
      source: 'web',
      metadata: {
        userId,
        uploadedAt: new Date(),
        platform: 'web',
      },
    }));

    return this.processBatch(items, options);
  }

  /**
   * Get batch processing status
   */
  async getBatchStatus(batchId: string): Promise<BatchProgress | null> {
    // This would typically query a database or cache
    // For now, return null as we don't have persistence
    return null;
  }

  /**
   * Cancel batch processing
   */
  async cancelBatch(batchId: string): Promise<boolean> {
    // This would typically update a database or cache
    // For now, return false as we don't have persistence
    return false;
  }

  /**
   * Generate unique batch ID
   */
  private generateBatchId(): string {
    return `batch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Set OCR provider for batch processing
   */
  setOCRProvider(provider: 'google' | 'azure' | 'aws' | 'tesseract' | 'auto'): void {
    this.ocrService.setOCRProvider(provider);
  }

  /**
   * Set maximum concurrency
   */
  setMaxConcurrency(concurrency: number): void {
    this.maxConcurrency = Math.max(1, concurrency);
  }

  /**
   * Set retry configuration
   */
  setRetryConfig(retryFailures: boolean, maxRetries: number = 2): void {
    this.retryFailures = retryFailures;
    this.maxRetries = Math.max(0, maxRetries);
  }
}

export const batchProcessor = new BatchProcessor();
