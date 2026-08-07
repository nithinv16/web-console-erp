/**
 * AWS Connection Test Script
 * 
 * This script tests AWS connectivity by performing a simple S3 list operation.
 * Run this to verify that AWS credentials are configured correctly.
 */

import { S3Client, ListBucketsCommand } from '@aws-sdk/client-s3';
import { getAWSConfig, getAWSCredentials, getAWSRegion } from './aws-config';

/**
 * Test AWS S3 connectivity
 */
export async function testS3Connection(): Promise<{
  success: boolean;
  message: string;
  buckets?: string[];
  error?: string;
}> {
  try {
    console.log('Testing AWS S3 connection...');
    
    // Load AWS configuration
    const config = getAWSConfig();
    console.log(`Using AWS Region: ${config.region}`);
    console.log(`S3 Bucket: ${config.s3.bucket}`);

    // Create S3 client
    const s3Client = new S3Client({
      region: getAWSRegion(),
      credentials: getAWSCredentials(),
    });

    // List buckets to test connectivity
    const command = new ListBucketsCommand({});
    const response = await s3Client.send(command);

    const buckets = response.Buckets?.map(b => b.Name || 'unnamed') || [];
    
    console.log('✓ AWS S3 connection successful!');
    console.log(`Found ${buckets.length} bucket(s):`);
    buckets.forEach(bucket => console.log(`  - ${bucket}`));

    // Check if our configured bucket exists
    const targetBucket = config.s3.bucket;
    const bucketExists = buckets.includes(targetBucket);
    
    if (bucketExists) {
      console.log(`✓ Target bucket "${targetBucket}" found!`);
    } else {
      console.warn(`⚠ Target bucket "${targetBucket}" not found in account`);
    }

    return {
      success: true,
      message: `Successfully connected to AWS S3. Found ${buckets.length} bucket(s).`,
      buckets,
    };
  } catch (error) {
    console.error('✗ AWS S3 connection failed:', error);
    
    let errorMessage = 'Unknown error';
    if (error instanceof Error) {
      errorMessage = error.message;
    }

    return {
      success: false,
      message: 'Failed to connect to AWS S3',
      error: errorMessage,
    };
  }
}

/**
 * Test all AWS service configurations
 */
export async function testAWSConfiguration(): Promise<{
  success: boolean;
  results: {
    config: boolean;
    s3: boolean;
  };
  messages: string[];
}> {
  const messages: string[] = [];
  const results = {
    config: false,
    s3: false,
  };

  try {
    // Test 1: Load configuration
    console.log('\n=== Testing AWS Configuration ===');
    const config = getAWSConfig();
    messages.push('✓ AWS configuration loaded successfully');
    messages.push(`  Region: ${config.region}`);
    messages.push(`  S3 Bucket: ${config.s3.bucket}`);
    messages.push(`  DynamoDB Table: ${config.dynamodb.tableName}`);
    messages.push(`  Bedrock Model: ${config.bedrock.modelId}`);
    results.config = true;

    // Test 2: S3 connectivity
    console.log('\n=== Testing S3 Connectivity ===');
    const s3Result = await testS3Connection();
    results.s3 = s3Result.success;
    messages.push(s3Result.message);
    if (s3Result.error) {
      messages.push(`  Error: ${s3Result.error}`);
    }

    // Test 3: Feature flags
    console.log('\n=== Testing Feature Flags ===');
    messages.push('Feature flag status:');
    Object.entries(config.services).forEach(([service, enabled]) => {
      messages.push(`  ${service}: ${enabled ? '✓ enabled' : '✗ disabled'}`);
    });
    messages.push(`Rollout percentage: ${config.rollout.percentage}%`);

    // Test 4: Cost control
    console.log('\n=== Testing Cost Control Settings ===');
    messages.push('Cost control settings:');
    messages.push(`  Monthly budget: $${config.costControl.monthlyBudget}`);
    messages.push(`  Daily budget: $${config.costControl.dailyBudget}`);
    messages.push(`  Warning threshold: ${config.costControl.warningThreshold}%`);
    messages.push(`  Critical threshold: ${config.costControl.criticalThreshold}%`);

    const allSuccess = results.config && results.s3;
    
    console.log('\n=== Test Summary ===');
    if (allSuccess) {
      console.log('✓ All tests passed!');
      messages.push('\n✓ All AWS configuration tests passed!');
    } else {
      console.log('✗ Some tests failed');
      messages.push('\n✗ Some AWS configuration tests failed');
    }

    return {
      success: allSuccess,
      results,
      messages,
    };
  } catch (error) {
    console.error('Configuration test failed:', error);
    messages.push(`✗ Configuration test failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    
    return {
      success: false,
      results,
      messages,
    };
  }
}

// If running directly (not imported)
if (require.main === module) {
  testAWSConfiguration()
    .then(result => {
      console.log('\n' + result.messages.join('\n'));
      process.exit(result.success ? 0 : 1);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}
