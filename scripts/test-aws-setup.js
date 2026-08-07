/**
 * Simple AWS Connection Test Script
 * 
 * Run this script to verify AWS credentials and connectivity:
 * node scripts/test-aws-setup.js
 */

const { S3Client, ListBucketsCommand } = require('@aws-sdk/client-s3');
require('dotenv').config({ path: '.env.local' });

async function testAWSConnection() {
  console.log('\n=== AWS Connection Test ===\n');

  // Check environment variables
  console.log('1. Checking environment variables...');
  const requiredVars = ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION'];
  const missing = requiredVars.filter(v => !process.env[v]);
  
  if (missing.length > 0) {
    console.error('✗ Missing required environment variables:', missing.join(', '));
    console.error('\nPlease ensure .env.local file exists with all required AWS credentials.');
    process.exit(1);
  }
  
  console.log('✓ All required environment variables found');
  console.log(`  Region: ${process.env.AWS_REGION}`);
  console.log(`  Access Key: ${process.env.AWS_ACCESS_KEY_ID?.substring(0, 8)}...`);

  // Test S3 connectivity
  console.log('\n2. Testing AWS S3 connectivity...');
  try {
    const s3Client = new S3Client({
      region: process.env.AWS_REGION,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      },
    });

    const command = new ListBucketsCommand({});
    const response = await s3Client.send(command);

    const buckets = response.Buckets?.map(b => b.Name) || [];
    console.log(`✓ Successfully connected to AWS S3`);
    console.log(`  Found ${buckets.length} bucket(s):`);
    buckets.forEach(bucket => console.log(`    - ${bucket}`));

    // Check if configured bucket exists
    const targetBucket = process.env.AWS_S3_BUCKET;
    if (targetBucket) {
      if (buckets.includes(targetBucket)) {
        console.log(`\n✓ Target bucket "${targetBucket}" exists!`);
      } else {
        console.warn(`\n⚠ Warning: Target bucket "${targetBucket}" not found`);
        console.warn('  You may need to create this bucket in AWS S3 console');
      }
    }

    console.log('\n=== Test Summary ===');
    console.log('✓ AWS configuration is valid');
    console.log('✓ AWS credentials are working');
    console.log('✓ S3 connectivity verified');
    console.log('\nYou can now proceed with AWS AI integration tasks!');
    
    process.exit(0);
  } catch (error) {
    console.error('✗ AWS S3 connection failed:', error.message);
    
    if (error.name === 'InvalidAccessKeyId') {
      console.error('\n  Issue: Invalid AWS Access Key ID');
      console.error('  Solution: Check your AWS_ACCESS_KEY_ID in .env.local');
    } else if (error.name === 'SignatureDoesNotMatch') {
      console.error('\n  Issue: Invalid AWS Secret Access Key');
      console.error('  Solution: Check your AWS_SECRET_ACCESS_KEY in .env.local');
    } else if (error.name === 'InvalidClientTokenId') {
      console.error('\n  Issue: AWS credentials are invalid or expired');
      console.error('  Solution: Generate new credentials in AWS IAM console');
    } else {
      console.error('\n  Error details:', error);
    }
    
    process.exit(1);
  }
}

// Run the test
testAWSConnection();
