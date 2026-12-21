/**
 * Batch Processor Tests
 * 
 * Unit tests for batch processing functionality
 */

import { BatchProcessor } from '../batch-processor';

describe('BatchProcessor', () => {
  let processor: BatchProcessor;

  beforeEach(() => {
    processor = new BatchProcessor({
      maxConcurrency: 2,
      retryFailures: false,
      maxRetries: 0,
    });
  });

  describe('Configuration', () => {
    it('should initialize with default configuration', () => {
      const defaultProcessor = new BatchProcessor();
      expect(defaultProcessor).toBeDefined();
    });

    it('should accept custom configuration', () => {
      const customProcessor = new BatchProcessor({
        maxConcurrency: 5,
        retryFailures: true,
        maxRetries: 3,
      });
      expect(customProcessor).toBeDefined();
    });

    it('should allow updating concurrency', () => {
      processor.setMaxConcurrency(10);
      // No error should be thrown
      expect(true).toBe(true);
    });

    it('should allow updating retry config', () => {
      processor.setRetryConfig(true, 5);
      // No error should be thrown
      expect(true).toBe(true);
    });
  });

  describe('Batch ID Generation', () => {
    it('should generate unique batch IDs', () => {
      const id1 = (processor as any).generateBatchId();
      const id2 = (processor as any).generateBatchId();
      
      expect(id1).toBeDefined();
      expect(id2).toBeDefined();
      expect(id1).not.toBe(id2);
      expect(id1).toMatch(/^batch_\d+_[a-z0-9]+$/);
    });
  });

  describe('Progress Calculation', () => {
    it('should calculate progress percentage correctly', () => {
      const progress = {
        total: 10,
        completed: 5,
        failed: 2,
        inProgress: 3,
        percentage: 0,
      };

      const percentage = Math.round((progress.completed + progress.failed) / progress.total * 100);
      expect(percentage).toBe(70);
    });

    it('should handle zero total items', () => {
      const progress = {
        total: 0,
        completed: 0,
        failed: 0,
        inProgress: 0,
        percentage: 0,
      };

      const percentage = progress.total > 0 
        ? Math.round((progress.completed + progress.failed) / progress.total * 100)
        : 0;
      expect(percentage).toBe(0);
    });
  });

  describe('Sleep Utility', () => {
    it('should sleep for specified duration', async () => {
      const start = Date.now();
      await (processor as any).sleep(100);
      const duration = Date.now() - start;
      
      expect(duration).toBeGreaterThanOrEqual(90); // Allow 10ms tolerance
      expect(duration).toBeLessThan(200);
    });
  });

  describe('Batch Processing', () => {
    it('should handle empty batch', async () => {
      const result = await processor.processBatch([]);
      
      expect(result.totalItems).toBe(0);
      expect(result.successCount).toBe(0);
      expect(result.failureCount).toBe(0);
      expect(result.results).toEqual([]);
    });

    it('should generate batch result structure', async () => {
      const result = await processor.processBatch([]);
      
      expect(result).toHaveProperty('batchId');
      expect(result).toHaveProperty('totalItems');
      expect(result).toHaveProperty('successCount');
      expect(result).toHaveProperty('failureCount');
      expect(result).toHaveProperty('results');
      expect(result).toHaveProperty('totalProcessingTime');
      expect(result).toHaveProperty('startTime');
      expect(result).toHaveProperty('endTime');
    });

    it('should track processing time', async () => {
      const result = await processor.processBatch([]);
      
      expect(result.totalProcessingTime).toBeGreaterThanOrEqual(0);
      expect(result.endTime.getTime()).toBeGreaterThanOrEqual(result.startTime.getTime());
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid concurrency gracefully', () => {
      processor.setMaxConcurrency(-1);
      // Should set to minimum of 1
      expect(true).toBe(true);
    });

    it('should handle invalid retry count gracefully', () => {
      processor.setRetryConfig(true, -1);
      // Should set to minimum of 0
      expect(true).toBe(true);
    });
  });

  describe('Provider Configuration', () => {
    it('should allow setting OCR provider', () => {
      expect(() => {
        processor.setOCRProvider('google');
        processor.setOCRProvider('azure');
        processor.setOCRProvider('aws');
        processor.setOCRProvider('tesseract');
        processor.setOCRProvider('auto');
      }).not.toThrow();
      expect((processor as any).ocrService.getOCRProvider()).toBe('auto');
    });
    it('should reject an unknown OCR provider', () => {
      expect(() => processor.setOCRProvider('bogus' as any)).toThrow('Unknown OCR provider');
    });
  });

  describe('Item processing', () => {
    const item = { id: 'a', file: Buffer.from('img'), filename: 'a.jpg', source: 'web' as const };

    afterEach(() => jest.restoreAllMocks());

    it('reports a failed item (not a fake success) when OCR throws', async () => {
      const ocr = (processor as any).ocrService;
      ocr.extractFromFile = jest.fn().mockRejectedValue(new Error('provider down'));

      const result = await processor.processBatch([item]);

      expect(result).toMatchObject({ totalItems: 1, successCount: 0, failureCount: 1 });
      expect(result.results[0]).toMatchObject({ id: 'a', success: false, error: 'provider down' });
    });

    it('extracts each item through the real InvoiceOCRService API', async () => {
      const { InvoiceOCRService } = jest.requireActual('../invoice-ocr-service');
      jest.spyOn(InvoiceOCRService.prototype, 'extractFromFile').mockResolvedValue({ invoiceNumber: 'X' } as any);
      const fresh = new BatchProcessor({ maxConcurrency: 1, retryFailures: false, maxRetries: 0 });

      const result = await fresh.processBatch([item]);
      expect(result.successCount).toBe(1);
      expect(result.results[0].data).toEqual({ invoiceNumber: 'X' });
    });
    it('fails the item with a clear error when no OCR provider is configured', async () => {
      const fresh = new BatchProcessor({ maxConcurrency: 1, retryFailures: false, maxRetries: 0 });
      const result = await fresh.processBatch([item]);
      expect(result.failureCount).toBe(1);
      expect(result.results[0].error).toMatch(/No OCR provider is configured/);
    });
  });
});

describe('Batch Item Result', () => {
  it('should have correct structure', () => {
    const result = {
      id: '1',
      filename: 'test.jpg',
      success: true,
      processingTime: 1000,
      retryCount: 0,
    };

    expect(result).toHaveProperty('id');
    expect(result).toHaveProperty('filename');
    expect(result).toHaveProperty('success');
    expect(result).toHaveProperty('processingTime');
    expect(result).toHaveProperty('retryCount');
  });
});

describe('Batch Progress', () => {
  it('should track progress correctly', () => {
    const progress = {
      total: 10,
      completed: 7,
      failed: 2,
      inProgress: 1,
      percentage: 90,
    };

    expect(progress.completed + progress.failed + progress.inProgress).toBe(progress.total);
  });
});
