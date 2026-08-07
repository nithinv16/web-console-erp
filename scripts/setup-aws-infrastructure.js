#!/usr/bin/env node
/**
 * AWS Infrastructure Setup Script
 * 
 * This script sets up all required AWS infrastructure for the AI integration:
 * - DynamoDB table for AI response caching
 * - Verifies S3 bucket permissions
 * - Tests Redis connectivity
 * - Tests AWS AI services
 */

const { 
  DynamoDBClient, 
  CreateTableCommand, 
  DescribeTableCommand 
} = require('@aws-sdk/client-dynamodb');
const { 
  S3Client, 
  HeadBucketCommand, 
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand 
} = require('@aws-sdk/client-s3');
const { 
  TranslateClient, 
  TranslateTextCommand 
} = require('@aws-sdk/client-translate');
const { 
  PollyClient, 
  DescribeVoicesCommand 
} = require('@aws-sdk/client-polly');
const { 
  ComprehendClient, 
  DetectSentimentCommand 
} = require('@aws-sdk/client-comprehend');
const Redis = require('ioredis');

// Load environment variables
require('dotenv').config({ path: '.env.local' });

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function success(message) {
  log(`✓ ${message}`, colors.green);
}

function error(message) {
  log(`✗ ${message}`, colors.red);
}

function info(message) {
  log(`ℹ ${message}`, colors.blue);
}

function warning(message) {
  log(`⚠ ${message}`, colors.yellow);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Step 1: Create DynamoDB table for AI cache
 */
async function setupDynamoDB() {
  log('\n=== Step 1: Setting up DynamoDB ===\n', colors.cyan);
  
  const client = new DynamoDBClient({
    region: process.env.AWS_DYNAMODB_REGION || process.env.AWS_REGION,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });

  const tableName = process.env.AWS_DYNAMODB_TABLE_NAME || 'erp-ai-cache';

  try {
    // Check if table already exists
    try {
      const describeCommand = new DescribeTableCommand({ TableName: tableName });
      const existingTable = await client.send(describeCommand);
      
      if (existingTable.Table?.TableStatus === 'ACTIVE') {
        success(`DynamoDB table "${tableName}" already exists and is active`);
        return true;
      }
    } catch (err) {
      if (err.name !== 'ResourceNotFoundException') {
        throw err;
      }
    }

    info(`Creating DynamoDB table: ${tableName}`);
    
    const createCommand = new CreateTableCommand({
      TableName: tableName,
      KeySchema: [
        { AttributeName: 'cacheKey', KeyType: 'HASH' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'cacheKey', AttributeType: 'S' },
      ],
      BillingMode: 'PAY_PER_REQUEST',
      Tags: [
        { Key: 'Project', Value: 'ERP-AI-Integration' },
        { Key: 'Purpose', Value: 'AI-Response-Cache' },
      ],
    });

    await client.send(createCommand);
    success(`DynamoDB table "${tableName}" created successfully`);
    info('Waiting for table to become active...');
    
    // Wait for table to be active
    for (let i = 0; i < 30; i++) {
      const describeCommand = new DescribeTableCommand({ TableName: tableName });
      const table = await client.send(describeCommand);
      
      if (table.Table?.TableStatus === 'ACTIVE') {
        success('Table is now active and ready to use');
        return true;
      }
      
      await sleep(2000);
    }
    
    warning('Table creation is taking longer than expected');
    return true;
  } catch (err) {
    error(`Failed to set up DynamoDB: ${err.message}`);
    return false;
  }
}

/**
 * Step 2: Test Redis connectivity
 */
async function testRedis() {
  log('\n=== Step 2: Testing Redis Connectivity ===\n', colors.cyan);
  
  let redis = null;
  
  try {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    info(`Connecting to Redis at: ${redisUrl}`);
    
    redis = new Redis(redisUrl, {
      password: process.env.REDIS_TOKEN,
      retryStrategy: (times) => {
        if (times > 2) return null;
        return Math.min(times * 100, 1000);
      },
      connectTimeout: 3000,
      lazyConnect: true,
    });

    // Suppress error events during connection test
    redis.on('error', () => {});

    await redis.connect();
    const pong = await redis.ping();
    
    if (pong === 'PONG') {
      success('Redis connection successful');
      
      // Test set/get operations
      const testKey = 'test:ai-cache:connection';
      const testValue = JSON.stringify({ test: true, timestamp: Date.now() });
      
      await redis.set(testKey, testValue, 'EX', 60);
      const retrieved = await redis.get(testKey);
      
      if (retrieved === testValue) {
        success('Redis read/write operations working correctly');
      }
      
      await redis.del(testKey);
      success('Redis is ready for AI caching');
      
      await redis.quit();
      return true;
    }
  } catch (err) {
    error(`Redis connection failed: ${err.message}`);
    warning('Redis is optional but recommended for optimal performance');
    warning('The system will use DynamoDB-only caching');
    
    // Clean up redis connection
    if (redis) {
      try {
        redis.disconnect();
      } catch (e) {
        // Ignore cleanup errors
      }
    }
    return false;
  }
}

/**
 * Step 3: Verify S3 bucket permissions
 */
async function verifyS3Permissions() {
  log('\n=== Step 3: Verifying S3 Bucket Permissions ===\n', colors.cyan);
  
  const client = new S3Client({
    region: process.env.AWS_S3_REGION || process.env.AWS_REGION,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });

  const bucket = process.env.AWS_S3_BUCKET || 'dukaaon-erp-ai-data';

  try {
    info(`Checking bucket: ${bucket}`);
    
    const headCommand = new HeadBucketCommand({ Bucket: bucket });
    await client.send(headCommand);
    success(`Bucket "${bucket}" exists and is accessible`);

    // Test write permission
    const testKey = 'test/ai-integration-test.txt';
    const testContent = `AI Integration Test - ${new Date().toISOString()}`;
    
    info('Testing write permissions...');
    const putCommand = new PutObjectCommand({
      Bucket: bucket,
      Key: testKey,
      Body: testContent,
      ContentType: 'text/plain',
    });
    await client.send(putCommand);
    success('Write permission verified');

    // Test read permission
    info('Testing read permissions...');
    const getCommand = new GetObjectCommand({
      Bucket: bucket,
      Key: testKey,
    });
    const getResponse = await client.send(getCommand);
    const retrievedContent = await getResponse.Body.transformToString();
    
    if (retrievedContent === testContent) {
      success('Read permission verified');
    }

    // Test delete permission
    info('Testing delete permissions...');
    const deleteCommand = new DeleteObjectCommand({
      Bucket: bucket,
      Key: testKey,
    });
    await client.send(deleteCommand);
    success('Delete permission verified');

    success(`S3 bucket "${bucket}" has all required permissions`);
    return true;
  } catch (err) {
    error(`S3 permission verification failed: ${err.message}`);
    return false;
  }
}

/**
 * Step 4: Test AWS AI service connections
 */
async function testAWSAIServices() {
  log('\n=== Step 4: Testing AWS AI Services ===\n', colors.cyan);
  
  let allSuccess = true;
  const region = process.env.AWS_REGION;
  const credentials = {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  };

  // Test AWS Translate
  try {
    info('Testing AWS Translate...');
    const translateClient = new TranslateClient({ region, credentials });
    const translateCommand = new TranslateTextCommand({
      Text: 'Hello',
      SourceLanguageCode: 'en',
      TargetLanguageCode: 'hi',
    });

    const translateResult = await translateClient.send(translateCommand);
    if (translateResult.TranslatedText) {
      success(`AWS Translate is working (Hello → ${translateResult.TranslatedText})`);
    }
  } catch (err) {
    error(`AWS Translate test failed: ${err.message}`);
    allSuccess = false;
  }

  // Test AWS Polly
  try {
    info('Testing AWS Polly...');
    const pollyClient = new PollyClient({ region, credentials });
    const voicesCommand = new DescribeVoicesCommand({ LanguageCode: 'hi-IN' });
    const voicesResult = await pollyClient.send(voicesCommand);
    
    if (voicesResult.Voices && voicesResult.Voices.length > 0) {
      success(`AWS Polly is working (Found ${voicesResult.Voices.length} Hindi voices)`);
      info(`  Available voices: ${voicesResult.Voices.map(v => v.Name).join(', ')}`);
    }
  } catch (err) {
    error(`AWS Polly test failed: ${err.message}`);
    allSuccess = false;
  }

  // Test AWS Comprehend
  try {
    info('Testing AWS Comprehend...');
    const comprehendClient = new ComprehendClient({ region, credentials });
    const sentimentCommand = new DetectSentimentCommand({
      Text: 'This is a great product!',
      LanguageCode: 'en',
    });

    const sentimentResult = await comprehendClient.send(sentimentCommand);
    if (sentimentResult.Sentiment) {
      success(`AWS Comprehend is working (Detected sentiment: ${sentimentResult.Sentiment})`);
    }
  } catch (err) {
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
  
  log('\n2. AWS Transcribe:', colors.yellow);
  log('   - Go to: https://console.aws.amazon.com/transcribe/');
  log('   - Verify service is available in ap-south-1');
  
  log('\n3. Enable TTL on DynamoDB:', colors.yellow);
  log('   - Go to: https://console.aws.amazon.com/dynamodb/');
  log('   - Select table: erp-ai-cache');
  log('   - Go to "Additional settings" > "Time to Live"');
  log('   - Enable TTL with attribute name: "expiresAt"');
}

/**
 * Main setup function
 */
async function main() {
  log('\n╔════════════════════════════════════════════════════════════╗', colors.cyan);
  log('║     AWS Infrastructure Setup for AI Integration           ║', colors.cyan);
  log('╚════════════════════════════════════════════════════════════╝\n', colors.cyan);

  info(`Region: ${process.env.AWS_REGION}`);
  info(`DynamoDB Table: ${process.env.AWS_DYNAMODB_TABLE_NAME || 'erp-ai-cache'}`);
  info(`S3 Bucket: ${process.env.AWS_S3_BUCKET || 'dukaaon-erp-ai-data'}`);
  info(`Redis URL: ${process.env.REDIS_URL || 'redis://localhost:6379'}\n`);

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
