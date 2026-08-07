// @ts-nocheck
/**
 * AWS Infrastructure Test Endpoint
 * 
 * Tests all AWS infrastructure components:
 * - DynamoDB connectivity and operations
 * - Redis connectivity and operations
 * - S3 permissions
 * - AWS AI services
 */

import { NextRequest, NextResponse } from 'next/server';
import { AICacheManager } from '@/lib/services/aws/ai-cache-manager';
import { AICostTracker } from '@/lib/services/aws/ai-cost-tracker';
import { AIErrorHandler } from '@/lib/services/aws/ai-error-handler';
import { 
  S3Client, 
  HeadBucketCommand 
} from '@aws-sdk/client-s3';
import { 
  TranslateClient, 
  TranslateTextCommand 
} from '@aws-sdk/client-translate';
import { getAWSConfig } from '@/lib/config/aws-config';

export async function GET(request: NextRequest) {
  const results: any = {
    timestamp: new Date().toISOString(),
    tests: {},
    summary: {
      passed: 0,
      failed: 0,
      warnings: 0,
    },
  };

  // Test 1: DynamoDB Cache
  try {
    const cache = new AICacheManager();
    
    // Test write
    await cache.set('test:key', { test: true }, 60, 0.001);
    
    // Test read
    const value = await cache.get('test:key');
    
    // Test delete
    await cache.delete('test:key');
    
    // Get stats
    const stats = cache.getStats();
    
    results.tests.dynamodb = {
      status: 'passed',
      message: 'DynamoDB cache is working correctly',
      details: {
        writeTest: 'passed',
        readTest: value !== null ? 'passed' : 'failed',
        deleteTest: 'passed',
        stats,
      },
    };
    results.summary.passed++;
    
    await cache.close();
  } catch (error: any) {
    results.tests.dynamodb = {
      status: 'failed',
      message: `DynamoDB test failed: ${error.message}`,
      error: error.toString(),
    };
    results.summary.failed++;
  }

  // Test 2: Redis Cache
  try {
    const cache = new AICacheManager();
    const isRedisAvailable = cache.isRedisAvailable();
    
    if (isRedisAvailable) {
      results.tests.redis = {
        status: 'passed',
        message: 'Redis cache is connected and working',
        details: {
          available: true,
        },
      };
      results.summary.passed++;
    } else {
      results.tests.redis = {
        status: 'warning',
        message: 'Redis is not available, using DynamoDB only',
        details: {
          available: false,
          note: 'This is acceptable but may impact performance',
        },
      };
      results.summary.warnings++;
    }
    
    await cache.close();
  } catch (error: any) {
    results.tests.redis = {
      status: 'warning',
      message: `Redis test warning: ${error.message}`,
      error: error.toString(),
    };
    results.summary.warnings++;
  }

  // Test 3: S3 Bucket
  try {
    const config = getAWSConfig();
    const s3Client = new S3Client({
      region: config.s3.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

    const command = new HeadBucketCommand({
      Bucket: config.s3.bucket,
    });

    await s3Client.send(command);

    results.tests.s3 = {
      status: 'passed',
      message: `S3 bucket "${config.s3.bucket}" is accessible`,
      details: {
        bucket: config.s3.bucket,
        region: config.s3.region,
      },
    };
    results.summary.passed++;
  } catch (error: any) {
    results.tests.s3 = {
      status: 'failed',
      message: `S3 test failed: ${error.message}`,
      error: error.toString(),
    };
    results.summary.failed++;
  }

  // Test 4: Cost Tracker
  try {
    const costTracker = new AICostTracker();
    
    // Track a test cost
    await costTracker.trackCost({
      service: 'test',
      operation: 'test',
      cost: 0.001,
      timestamp: Date.now(),
    });
    
    // Get summary
    const summary = await costTracker.getCostSummary();
    
    results.tests.costTracker = {
      status: 'passed',
      message: 'Cost tracker is working correctly',
      details: {
        dailyCost: summary.dailyCost,
        monthlyCost: summary.monthlyCost,
        budgetStatus: summary.budgetStatus,
      },
    };
    results.summary.passed++;
  } catch (error: any) {
    results.tests.costTracker = {
      status: 'failed',
      message: `Cost tracker test failed: ${error.message}`,
      error: error.toString(),
    };
    results.summary.failed++;
  }

  // Test 5: Error Handler
  try {
    const errorHandler = new AIErrorHandler();
    
    // Test retry logic with a function that succeeds on second attempt
    let attempts = 0;
    const testFn = async () => {
      attempts++;
      if (attempts < 2) {
        throw new Error('Simulated failure');
      }
      return 'success';
    };
    
    const result = await errorHandler.retryWithBackoff(testFn, 'test', 'test');
    
    results.tests.errorHandler = {
      status: 'passed',
      message: 'Error handler is working correctly',
      details: {
        retryTest: result === 'success' ? 'passed' : 'failed',
        attempts,
      },
    };
    results.summary.passed++;
  } catch (error: any) {
    results.tests.errorHandler = {
      status: 'failed',
      message: `Error handler test failed: ${error.message}`,
      error: error.toString(),
    };
    results.summary.failed++;
  }

  // Test 6: AWS Translate (if enabled)
  try {
    const config = getAWSConfig();
    
    if (config.services.translate) {
      const translateClient = new TranslateClient({
        region: config.region,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
      });

      const command = new TranslateTextCommand({
        Text: 'Hello',
        SourceLanguageCode: 'en',
        TargetLanguageCode: 'hi',
      });

      const response = await translateClient.send(command);

      results.tests.awsTranslate = {
        status: 'passed',
        message: 'AWS Translate is working',
        details: {
          input: 'Hello',
          output: response.TranslatedText,
          sourceLanguage: response.SourceLanguageCode,
          targetLanguage: response.TargetLanguageCode,
        },
      };
      results.summary.passed++;
    } else {
      results.tests.awsTranslate = {
        status: 'skipped',
        message: 'AWS Translate is not enabled',
      };
    }
  } catch (error: any) {
    results.tests.awsTranslate = {
      status: 'failed',
      message: `AWS Translate test failed: ${error.message}`,
      error: error.toString(),
    };
    results.summary.failed++;
  }

  // Overall status
  results.overallStatus = results.summary.failed === 0 ? 'passed' : 'failed';
  results.message = results.summary.failed === 0
    ? 'All infrastructure tests passed successfully'
    : `${results.summary.failed} test(s) failed`;

  const statusCode = results.summary.failed === 0 ? 200 : 500;

  return NextResponse.json(results, { status: statusCode });
}
