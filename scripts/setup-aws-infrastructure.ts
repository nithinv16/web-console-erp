#!/usr/bin/env ts-node
/**
 * AWS Infrastructure Setup Script
 * 
 * This script sets up all required AWS infrastructure for the AI integration:
 * - DynamoDB table for AI response caching
 * - Verifies S3 bucket permissions
 * - Tests Redis connectivity
 * - Enables AWS AI services in the console (provides instructions)
 * - Tests all service connections
 */

import { 
  DynamoDBClient, 
  CreateTableCommand, 
  DescribeTableCommand,
  ListTablesCommand 
} from '@aws-sdk/client-dynamodb';
import { 
  S3Client, 
  HeadBucketCommand, 
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand 
} from '@aws-sdk/client-s3';
import { 
  TranslateClient, 
  TranslateTextCommand 
} from '@aws-sdk/client-translate';
import { 
  PollyClient, 
  DescribeVoicesCommand 
} from '@aws-sdk/client-polly';
import { 
  ComprehendClient, 
  DetectSentimentCommand 
} from '@aws-sdk/client-comprehend';
import Redis from 'ioredis';
import { getAWSConfig } from '../lib/config/aws-config';

const config = getAWSConfig();

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(message: string, color: string = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function success(message: string) {
  log(`✓ ${message}`, colors.green);
}

function error(message: string) {
  log(`✗ ${message}`, colors.red);
}

function info(message: string) {
  log(`ℹ ${message}`, colors.blue);
}

function warning(message: string) {
  log(`⚠ ${message}`, colors.yellow);
}

/**
 * Step 1: Create DynamoDB table for AI cache
 */
async function setupDynamoDB(): Promise<boolean> {
  log('\n=== Step 1: Setting up DynamoDB ===\n', colors.cyan);
  
  const client = new DynamoDBClient({
    region: config.dynamodb.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });

  try {
    // Check if table already exists
    try {
      const describeCommand = new DescribeTableCommand({
        TableName: config.dynamodb.tableName,
      });
      const existingTable = await client.send(describeCommand);
      
      if (existingTable.Table?.TableStatus === 'ACTIVE') {
        success(`DynamoDB table "${config.dynamodb.tableName}" already exists and is active`);
        return true;
      }
    } catch (err: any) {
      if (err.name !== 'ResourceNotFoundException') {
        throw err;
      }
      // Table doesn't exist, create it
    }

    info(`Creating DynamoDB table: ${config.dynamodb.tableName}`);
    
    const createCommand = new CreateTableCommand({
      TableName: config.dynamodb.tableName,
      KeySchema: [
        { AttributeName: 'cacheKey', KeyType: 'HASH' }, // Partition key
      ],
      AttributeDefinitions: [
        { AttributeName: 'cacheKey', AttributeType: 'S' },
      ],
      BillingMode: 'PAY_PER_REQUEST', // On-demand pricing
      Tags: [
        { Key: 'Project', Value: 'ERP-AI-Integration' },
        { Key: 'Purpose', Value: 'AI-Response-Cache' },
      ],
    });

    await client.send(createCommand);
    success(`DynamoDB table "${config.dynamodb.tableName}" created successfully`);
    info('Waiting for table to become active (this may take a minute)...');
    
    // Wait for table to be active
    let attempts = 0;
    while (attempts < 30) {
      const describeCommand = new DescribeTableCommand({
        TableName: config.dynamodb.tableName,
      });
      const table = await client.send(describeCommand);
      
      if (table.Table?.TableStatus === 'ACTIVE') {
        success('Table is now active and ready to use');
        return true;
      }
      
      await new Promise(resolve => setTimeout(resolve, 2000));
      attempts++;
    }
    
    warning('Table creation is taking longer than expected, but it should complete soon');
    return true;
  } catch (err: any) {
    error(`Failed to set up DynamoDB: ${err.message}`);
    return false;
  }
}

/**
 * Step 2: Test Redis connectivity
 */
async function testRedis(): Promise<boolean> {
  log('\n=== Step 2: Testing Redis Connectivity ===\n', colors.cyan);
  
  let redis: Redis | null = null;
  
  try {
    info(`Connecting to Redis at: ${config.redis.url}`);
    
    redis = new Redis(config.redis.url, {
      password: config.redis.token,
      retryStrategy: (times) => {
        if (times > 3) {
          return null; // Stop retrying
        }
        return Math.min(times * 100, 3000);
      },
    });

    // Test connection with ping
    const pong = await redis.ping();
    if (pong === 'PONG') {
      success('Redis connection successful');
    }

    // Test set/get operations
    const testKey = 'test:ai-cache:connection';
    const testValue = JSON.stringify({ test: true, timestamp: Date.now() });
    
    await redis.set(testKey, testValue, 'EX', 60); // Expire in 60 seconds
    const retrieved = await redis.get(testKey);
    
    if (retrieved === testValue) {
      success('Redis read/write operations working correctly');
    }
    
    await redis.del(testKey);
    success('Redis is ready for AI caching');
    
    return true;
  } catch (err: any) {
    error(`Redis connection failed: ${err.message}`);
    warning('Redis is optional but recommended for optimal performance');
    warning('You can use DynamoDB-only caching if Redis is not available');
    return false;
  } finally {
    if (redis) {
      await redis.quit();
    }
  }
}

/**
 * Step 3: Verify S3 bucket permissions
 */
async function verifyS3Permissions(): Promise<boolean> {
  log('\n=== Step 3: Verifying S3 Bucket Permissions ===\n', colors.cyan);
  
  const client = new S3Client({
    region: config.s3.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });

  try {
    // Check if bucket exists and is accessible
    info(`Checking bucket: ${config.s3.bucket}`);
    
    const headCommand = new HeadBucketCommand({
      Bucket: config.s3.bucket,
    });
    await client.send(headCommand);
    success(`Bucket "${config.s3.bucket}" exists and is accessible`);

    // Test write permission
    const testKey = 'test/ai-integration-test.txt';
    const testContent = `AI Integration Test - ${new Date().toISOString()}`;
    
    info('Testing write permissions...');
    const putCommand = new PutObjectCommand({
      Bucket: config.s3.bucket,
      Key: testKey,
      Body: testContent,
      ContentType: 'text/plain',
    });
    await client.send(putCommand);
    success('Write permission verified');

    // Test read permission
    info('Testing read permissions...');
    const getCommand = new GetObjectCommand({
      Bucket: config.s3.bucket,
      Key: testKey,
    });
    const getResponse = await client.send(getCommand);
    const retrievedContent = await getResponse.Body?.transformToString();
    
    if (retrievedContent === testContent) {
      success('Read permission verified');
    }

    // Test delete permission
    info('Testing delete permissions...');
    const deleteCommand = new DeleteObjectCommand({
      Bucket: config.s3.bucket,
      Key: testKey,
    });
    await client.send(deleteCommand);
    success('Delete permission verified');

    success(`S3 bucket "${config.s3.bucket}" has all required permissions`);
    return true;
  } catch (err: any) {
    error(`S3 permission verification failed: ${err.message}`);
    return false;
  }
}

/**
 * Step 4: Test AWS AI service connections
 */
async function testAWSAIServices(): Promise<boolean> {
  log('\n=== Step 4: Testing AWS AI Services ===\n', colors.cyan);
  
  let allSuccess = true;

  // Test AWS Translate
  try {
    info('Testing AWS Translate...');
    const translateClient = new TranslateClient({
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

    const translateCommand = new TranslateTextCommand({
      Text: 'Hello',
      SourceLanguageCode: 'en',
      TargetLanguageCode: 'hi',
    });

    const translateResult = await translateClient.send(translateCommand);
    if (translateResult.TranslatedText) {
      success(`AWS Translate is working (Hello → ${translateResult.TranslatedText})`);
    }
  } catch (err: any) {
    error(`AWS Translate test failed: ${err.message}`);
    allSuccess = false;
  }

  // Test AWS Polly
  try {
    info('Testing AWS Polly...');
    const pollyClient = new PollyClient({
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

    const voicesCommand = new DescribeVoicesCommand({
      LanguageCode: 'hi-IN',
    });

    const voicesResult = await pollyClient.send(voicesCommand);
    if (voicesResult.Voices && voicesResult.Voices.length > 0) {
      success(`AWS Polly is working (Found ${voicesResult.Voices.length} Hindi voices)`);
      info(`  Available voices: ${voicesResult.Voices.map(v => v.Name).join(', ')}`);
    }
  } catch (err: any) {
    error(`AWS Polly test failed: ${err.message}`);
    allSuccess = false;
  }

  // Test AWS Comprehend
  try {
    info('Testing AWS Comprehend...');
    const comprehendClient = new ComprehendClient({
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

    const sentimentCommand = new DetectSentimentCommand({
      Text: 'This is a great product!',
      LanguageCode: 'en',
    });

    const sentimentResult = await comprehendClient.send(sentimentCommand);
    if (sentimentResult.Sentiment) {
      success(`AWS Comprehend is working (Detected sentiment: ${sentimentResult.Sentiment})`);
    }
  } catch (err: any) {
    error(`AWS Comprehend test failed: ${err.message}`);
    allSuccess = false;
  }

  return allSuccess;
}

/**
 * Step 5: Display manual setup instructions
 */
function displayManualInstructions() {
  log('\n=== Step 5: Manual Setup Instructions ===\n', colors.cyan);
  
  info('Some AWS services require manual setup in the AWS Console:');
  
  log('\n1. AWS Bedrock:', colors.yellow);
  log('   - Go to: https://console.aws.amazon.com/bedrock/');
  log('   - Select region: ap-south-1 (Mumbai)');
  log('   - Navigate to "Model access"');
  log('   - Request access to: Anthropic Claude models');
  log('   - Wait for approval (usually instant for Claude)');
  
  log('\n2. AWS Transcribe:', colors.yellow);
  log('   - Go to: https://console.aws.amazon.com/transcribe/');
  log('   - Verify service is available in ap-south-1');
  log('   - No additional setup required');
  
  log('\n3. AWS Forecast (Optional):', colors.yellow);
  log('   - Go to: https://console.aws.amazon.com/forecast/');
  log('   - This service requires dataset creation');
  log('   - Will be set up in later tasks');
  
  log('\n4. AWS SageMaker (Optional):', colors.yellow);
  log('   - Go to: https://console.aws.amazon.com/sagemaker/');
  log('   - This service requires model training');
  log('   - Will be set up in later tasks');
}

/**
 * Main setup function
 */
async function main() {
  log('\n╔════════════════════════════════════════════════════════════╗', colors.cyan);
  log('║     AWS Infrastructure Setup for AI Integration           ║', colors.cyan);
  log('╚════════════════════════════════════════════════════════════╝\n', colors.cyan);

  info(`Region: ${config.region}`);
  info(`DynamoDB Table: ${config.dynamodb.tableName}`);
  info(`S3 Bucket: ${config.s3.bucket}`);
  info(`Redis URL: ${config.redis.url}\n`);

  const results = {
    dynamodb: false,
    redis: false,
    s3: false,
    aiServices: false,
  };

  // Run all setup steps
  results.dynamodb = await setupDynamoDB();
  results.redis = await testRedis();
  results.s3 = await verifyS3Permissions();
  results.aiServices = await testAWSAIServices();

  // Display manual instructions
  displayManualInstructions();

  // Summary
  log('\n╔════════════════════════════════════════════════════════════╗', colors.cyan);
  log('║                    Setup Summary                           ║', colors.cyan);
  log('╚════════════════════════════════════════════════════════════╝\n', colors.cyan);

  log(`DynamoDB:     ${results.dynamodb ? '✓ Ready' : '✗ Failed'}`, results.dynamodb ? colors.green : colors.red);
  log(`Redis:        ${results.redis ? '✓ Ready' : '⚠ Optional'}`, results.redis ? colors.green : colors.yellow);
  log(`S3:           ${results.s3 ? '✓ Ready' : '✗ Failed'}`, results.s3 ? colors.green : colors.red);
  log(`AI Services:  ${results.aiServices ? '✓ Ready' : '⚠ Partial'}`, results.aiServices ? colors.green : colors.yellow);

  const criticalSuccess = results.dynamodb && results.s3;
  
  if (criticalSuccess) {
    log('\n✓ Infrastructure setup completed successfully!', colors.green);
    log('You can now proceed with implementing AI services.\n', colors.green);
    process.exit(0);
  } else {
    log('\n✗ Infrastructure setup encountered errors', colors.red);
    log('Please fix the errors above before proceeding.\n', colors.red);
    process.exit(1);
  }
}

// Run the setup
main().catch((err) => {
  error(`\nUnexpected error: ${err.message}`);
  console.error(err);
  process.exit(1);
});
