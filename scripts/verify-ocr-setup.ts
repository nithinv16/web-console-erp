#!/usr/bin/env ts-node
/**
 * OCR Setup Verification Script
 * 
 * Verifies that OCR infrastructure is properly configured.
 * Run this after setting up your OCR providers.
 * 
 * Usage: npx ts-node scripts/verify-ocr-setup.ts
 */

import { ocrConfig, validateOCRConfig, getActiveProvider } from '../lib/services/ocr/ocr-config';

interface VerificationResult {
  step: string;
  status: 'pass' | 'fail' | 'warning';
  message: string;
  details?: string;
}

const results: VerificationResult[] = [];

function addResult(step: string, status: 'pass' | 'fail' | 'warning', message: string, details?: string) {
  results.push({ step, status, message, details });
}

function printResults() {
  console.log('\n' + '='.repeat(70));
  console.log('OCR SETUP VERIFICATION RESULTS');
  console.log('='.repeat(70) + '\n');

  let passCount = 0;
  let failCount = 0;
  let warningCount = 0;

  for (const result of results) {
    const icon = result.status === 'pass' ? '✅' : result.status === 'fail' ? '❌' : '⚠️';
    console.log(`${icon} ${result.step}`);
    console.log(`   ${result.message}`);
    if (result.details) {
      console.log(`   ${result.details}`);
    }
    console.log('');

    if (result.status === 'pass') passCount++;
    else if (result.status === 'fail') failCount++;
    else warningCount++;
  }

  console.log('='.repeat(70));
  console.log(`Summary: ${passCount} passed, ${failCount} failed, ${warningCount} warnings`);
  console.log('='.repeat(70) + '\n');

  if (failCount > 0) {
    console.log('❌ OCR setup has errors. Please fix the issues above.');
    process.exit(1);
  } else if (warningCount > 0) {
    console.log('⚠️  OCR setup has warnings. Review the issues above.');
    process.exit(0);
  } else {
    console.log('✅ OCR setup is complete and ready to use!');
    process.exit(0);
  }
}

async function verifyConfiguration() {
  console.log('Verifying OCR configuration...\n');

  // Step 1: Validate configuration
  const validation = validateOCRConfig(ocrConfig);
  if (validation.valid) {
    addResult('Configuration Validation', 'pass', 'OCR configuration is valid');
  } else {
    addResult(
      'Configuration Validation',
      'fail',
      'OCR configuration has errors',
      validation.errors.join(', ')
    );
  }

  // Step 2: Check enabled providers
  const enabledProviders = ocrConfig.providers.filter(p => p.enabled);
  if (enabledProviders.length === 0) {
    addResult('Enabled Providers', 'fail', 'No OCR providers are enabled');
  } else {
    addResult(
      'Enabled Providers',
      'pass',
      `${enabledProviders.length} provider(s) enabled`,
      enabledProviders.map(p => `${p.provider} (priority: ${p.priority})`).join(', ')
    );
  }

  // Step 3: Check active provider
  const activeProvider = getActiveProvider(ocrConfig);
  if (activeProvider) {
    addResult(
      'Active Provider',
      'pass',
      `Active provider: ${activeProvider.provider}`,
      `Priority: ${activeProvider.priority}, Confidence threshold: ${activeProvider.confidenceThreshold}`
    );
  } else {
    addResult('Active Provider', 'fail', 'No active provider found');
  }

  // Step 4: Check provider-specific configuration
  for (const provider of enabledProviders) {
    switch (provider.provider) {
      case 'google':
        if (!provider.projectId) {
          addResult(`Google Cloud Setup`, 'fail', 'Project ID is missing');
        } else if (!provider.processorId) {
          addResult(`Google Cloud Setup`, 'fail', 'Processor ID is missing');
        } else {
          addResult(
            `Google Cloud Setup`,
            'pass',
            'Google Cloud Document AI configured',
            `Project: ${provider.projectId}, Processor: ${provider.processorId}`
          );
        }
        break;

      case 'azure':
        if (!provider.endpoint) {
          addResult(`Azure Setup`, 'fail', 'Endpoint is missing');
        } else if (!provider.apiKey) {
          addResult(`Azure Setup`, 'fail', 'API key is missing');
        } else {
          addResult(
            `Azure Setup`,
            'pass',
            'Azure Form Recognizer configured',
            `Endpoint: ${provider.endpoint}`
          );
        }
        break;

      case 'aws':
        if (!provider.accessKeyId) {
          addResult(`AWS Setup`, 'fail', 'Access key ID is missing');
        } else if (!provider.secretAccessKey) {
          addResult(`AWS Setup`, 'fail', 'Secret access key is missing');
        } else {
          addResult(
            `AWS Setup`,
            'pass',
            'AWS Textract configured',
            `Region: ${provider.region}`
          );
        }
        break;

      case 'tesseract':
        if (!provider.languages || provider.languages.length === 0) {
          addResult(`Tesseract Setup`, 'warning', 'No languages configured');
        } else {
          addResult(
            `Tesseract Setup`,
            'pass',
            'Tesseract OCR configured',
            `Languages: ${provider.languages.join(', ')}`
          );
        }
        break;
    }
  }

  // Step 5: Check fallback configuration
  if (ocrConfig.fallbackEnabled) {
    const fallbackProviders = enabledProviders.length - 1;
    if (fallbackProviders > 0) {
      addResult(
        'Fallback Configuration',
        'pass',
        `Fallback enabled with ${fallbackProviders} backup provider(s)`
      );
    } else {
      addResult(
        'Fallback Configuration',
        'warning',
        'Fallback enabled but no backup providers available'
      );
    }
  } else {
    addResult('Fallback Configuration', 'warning', 'Fallback is disabled');
  }

  // Step 6: Check image enhancement
  if (ocrConfig.enhanceImages) {
    addResult('Image Enhancement', 'pass', 'Image enhancement is enabled');
  } else {
    addResult('Image Enhancement', 'warning', 'Image enhancement is disabled');
  }

  // Step 7: Check caching
  if (ocrConfig.cacheResults) {
    addResult(
      'Result Caching',
      'pass',
      'Result caching is enabled',
      `TTL: ${ocrConfig.cacheTTL} seconds`
    );
  } else {
    addResult('Result Caching', 'warning', 'Result caching is disabled');
  }

  // Step 8: Check batch processing
  if (ocrConfig.batchProcessing.enabled) {
    addResult(
      'Batch Processing',
      'pass',
      'Batch processing is enabled',
      `Max batch size: ${ocrConfig.batchProcessing.maxBatchSize}, Concurrency: ${ocrConfig.batchProcessing.concurrency}`
    );
  } else {
    addResult('Batch Processing', 'warning', 'Batch processing is disabled');
  }

  // Step 9: Check GSTIN validation
  if (ocrConfig.validation.validateGSTIN) {
    addResult('GSTIN Validation', 'pass', 'GSTIN validation is enabled');
  } else {
    addResult('GSTIN Validation', 'warning', 'GSTIN validation is disabled');
  }

  // Step 10: Check SDK installations
  const sdkChecks = [
    { name: 'Google Cloud Document AI', package: '@google-cloud/documentai', provider: 'google' },
    { name: 'Azure Form Recognizer', package: '@azure/ai-form-recognizer', provider: 'azure' },
    { name: 'AWS Textract', package: '@aws-sdk/client-textract', provider: 'aws' },
    { name: 'Tesseract.js', package: 'tesseract.js', provider: 'tesseract' },
  ];

  for (const sdk of sdkChecks) {
    const providerEnabled = enabledProviders.some(p => p.provider === sdk.provider);
    if (!providerEnabled) continue;

    try {
      require.resolve(sdk.package);
      addResult(`SDK: ${sdk.name}`, 'pass', `${sdk.package} is installed`);
    } catch (error) {
      addResult(
        `SDK: ${sdk.name}`,
        'fail',
        `${sdk.package} is not installed`,
        `Run: npm install ${sdk.package}`
      );
    }
  }
}

async function testProviderConnectivity() {
  console.log('\nTesting provider connectivity...\n');

  const enabledProviders = ocrConfig.providers.filter(p => p.enabled);

  for (const providerConfig of enabledProviders) {
    if (providerConfig.provider === 'tesseract') {
      // Skip connectivity test for local Tesseract
      addResult(
        `Connectivity: ${providerConfig.provider}`,
        'pass',
        'Tesseract is local, no connectivity test needed'
      );
      continue;
    }

    try {
      let provider: any;
      let isHealthy = false;

      switch (providerConfig.provider) {
        case 'google':
          const { GoogleDocumentAIProvider } = await import('../lib/services/ocr/providers/google-document-ai');
          provider = new GoogleDocumentAIProvider(providerConfig as any);
          isHealthy = await provider.healthCheck();
          break;

        case 'azure':
          const { AzureFormRecognizerProvider } = await import('../lib/services/ocr/providers/azure-form-recognizer');
          provider = new AzureFormRecognizerProvider(providerConfig as any);
          isHealthy = await provider.healthCheck();
          break;

        case 'aws':
          const { AWSTextractProvider } = await import('../lib/services/ocr/providers/aws-textract');
          provider = new AWSTextractProvider(providerConfig as any);
          isHealthy = await provider.healthCheck();
          break;
      }

      if (isHealthy) {
        addResult(
          `Connectivity: ${providerConfig.provider}`,
          'pass',
          `Successfully connected to ${providerConfig.provider}`
        );
      } else {
        addResult(
          `Connectivity: ${providerConfig.provider}`,
          'fail',
          `Failed to connect to ${providerConfig.provider}`,
          'Check credentials and API access'
        );
      }
    } catch (error) {
      addResult(
        `Connectivity: ${providerConfig.provider}`,
        'fail',
        `Error testing ${providerConfig.provider}`,
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  }
}

async function main() {
  console.log('🔍 OCR Setup Verification Tool\n');
  console.log('This tool will verify your OCR infrastructure setup.\n');

  try {
    await verifyConfiguration();
    
    // Only test connectivity if configuration is valid
    const validation = validateOCRConfig(ocrConfig);
    if (validation.valid) {
      await testProviderConnectivity();
    }
  } catch (error) {
    console.error('Verification failed:', error);
    addResult('Verification', 'fail', 'Unexpected error during verification');
  }

  printResults();
}

main();
