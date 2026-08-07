/**
 * Image Enhancement Demo
 * 
 * Demonstrates how to use the image enhancement feature
 * for improving OCR accuracy on poor quality images.
 * 
 * Task: 21.9 - Add image enhancement
 * 
 * Usage:
 *   npx ts-node examples/image-enhancement-demo.ts <image-path>
 */

import { imageEnhancer } from '../lib/services/ocr/image-enhancer';
import { InvoiceOCRService } from '../lib/services/migration/invoice-ocr-service';
import * as fs from 'fs';
import * as path from 'path';

async function demo() {
  console.log('='.repeat(60));
  console.log('Image Enhancement Demo');
  console.log('='.repeat(60));
  console.log();

  // Get image path from command line or use default
  const imagePath = process.argv[2] || 'test-invoice.jpg';
  
  if (!fs.existsSync(imagePath)) {
    console.error(`Error: Image file not found: ${imagePath}`);
    console.log('\nUsage: npx ts-node examples/image-enhancement-demo.ts <image-path>');
    process.exit(1);
  }

  console.log(`Processing: ${imagePath}`);
  console.log();

  // Read image
  const imageBuffer = fs.readFileSync(imagePath);
  console.log(`✓ Image loaded: ${(imageBuffer.length / 1024).toFixed(2)} KB`);
  console.log();

  // Step 1: Validate image
  console.log('Step 1: Validating image...');
  console.log('-'.repeat(60));
  
  const validation = await imageEnhancer.validate(imageBuffer);
  
  if (!validation.valid) {
    console.error('✗ Validation failed:');
    validation.errors.forEach(error => console.error(`  - ${error}`));
    process.exit(1);
  }
  
  console.log('✓ Image is valid');
  
  if (validation.warnings.length > 0) {
    console.log('⚠ Warnings:');
    validation.warnings.forEach(warning => console.log(`  - ${warning}`));
  }
  console.log();

  // Step 2: Get original metadata
  console.log('Step 2: Analyzing original image...');
  console.log('-'.repeat(60));
  
  const originalMetadata = await imageEnhancer.getMetadata(imageBuffer);
  
  console.log(`Dimensions: ${originalMetadata.width} x ${originalMetadata.height} px`);
  console.log(`Format: ${originalMetadata.format.toUpperCase()}`);
  console.log(`Size: ${(originalMetadata.size / 1024).toFixed(2)} KB`);
  console.log(`DPI: ${originalMetadata.dpi || 'unknown'}`);
  console.log(`Has Alpha: ${originalMetadata.hasAlpha ? 'Yes' : 'No'}`);
  console.log();

  // Step 3: Get enhancement recommendations
  console.log('Step 3: Getting enhancement recommendations...');
  console.log('-'.repeat(60));
  
  const { recommended, reasons } = await imageEnhancer.getRecommendations(imageBuffer);
  
  console.log('Recommended enhancements:');
  Object.entries(recommended).forEach(([key, value]) => {
    if (value !== undefined) {
      console.log(`  - ${key}: ${JSON.stringify(value)}`);
    }
  });
  
  console.log('\nReasons:');
  reasons.forEach(reason => console.log(`  - ${reason}`));
  console.log();

  // Step 4: Apply auto-enhancement
  console.log('Step 4: Applying auto-enhancement...');
  console.log('-'.repeat(60));
  
  const startTime = Date.now();
  const enhanced = await imageEnhancer.autoEnhance(imageBuffer);
  const enhancementTime = Date.now() - startTime;
  
  console.log(`✓ Enhancement completed in ${enhancementTime}ms`);
  console.log();
  
  console.log('Applied enhancements:');
  enhanced.appliedEnhancements.forEach(enhancement => {
    console.log(`  ✓ ${enhancement}`);
  });
  console.log();
  
  console.log(`Quality Score: ${enhanced.qualityScore}/100`);
  
  if (enhanced.qualityScore >= 80) {
    console.log('  → Excellent quality - OCR should be very accurate');
  } else if (enhanced.qualityScore >= 60) {
    console.log('  → Good quality - OCR should be accurate');
  } else if (enhanced.qualityScore >= 40) {
    console.log('  → Fair quality - OCR may need verification');
  } else {
    console.log('  → Poor quality - manual review recommended');
  }
  console.log();

  // Step 5: Compare metadata
  console.log('Step 5: Comparing before and after...');
  console.log('-'.repeat(60));
  
  console.log('Original:');
  console.log(`  Size: ${(originalMetadata.size / 1024).toFixed(2)} KB`);
  console.log(`  Dimensions: ${originalMetadata.width} x ${originalMetadata.height} px`);
  
  console.log('\nEnhanced:');
  console.log(`  Size: ${(enhanced.metadata.size / 1024).toFixed(2)} KB`);
  console.log(`  Dimensions: ${enhanced.metadata.width} x ${enhanced.metadata.height} px`);
  
  const sizeChange = ((enhanced.metadata.size - originalMetadata.size) / originalMetadata.size * 100);
  console.log(`\nSize change: ${sizeChange > 0 ? '+' : ''}${sizeChange.toFixed(1)}%`);
  console.log();

  // Step 6: Save enhanced image
  console.log('Step 6: Saving enhanced image...');
  console.log('-'.repeat(60));
  
  const outputDir = path.dirname(imagePath);
  const outputName = path.basename(imagePath, path.extname(imagePath)) + '-enhanced.jpg';
  const outputPath = path.join(outputDir, outputName);
  
  fs.writeFileSync(outputPath, enhanced.buffer);
  console.log(`✓ Saved to: ${outputPath}`);
  console.log();

  // Step 7: Optional - Run OCR
  console.log('Step 7: Running OCR (optional)...');
  console.log('-'.repeat(60));
  
  try {
    const ocrService = new InvoiceOCRService();
    
    console.log('Extracting data from original image...');
    const originalResult = await ocrService.extractFromImage(imageBuffer, {
      enhance: false
    });
    
    console.log('Extracting data from enhanced image...');
    const enhancedResult = await ocrService.extractFromImage(enhanced.buffer, {
      enhance: false
    });
    
    console.log('\nOCR Results Comparison:');
    console.log('Original:');
    console.log(`  Confidence: ${(originalResult.data.confidence.overall * 100).toFixed(1)}%`);
    console.log(`  Vendor: ${originalResult.data.vendorName || 'Not detected'}`);
    console.log(`  Invoice #: ${originalResult.data.invoiceNumber || 'Not detected'}`);
    console.log(`  Total: ${originalResult.data.totalAmount || 'Not detected'}`);
    
    console.log('\nEnhanced:');
    console.log(`  Confidence: ${(enhancedResult.data.confidence.overall * 100).toFixed(1)}%`);
    console.log(`  Vendor: ${enhancedResult.data.vendorName || 'Not detected'}`);
    console.log(`  Invoice #: ${enhancedResult.data.invoiceNumber || 'Not detected'}`);
    console.log(`  Total: ${enhancedResult.data.totalAmount || 'Not detected'}`);
    
    const confidenceImprovement = (enhancedResult.data.confidence.overall - originalResult.data.confidence.overall) * 100;
    console.log(`\nConfidence improvement: ${confidenceImprovement > 0 ? '+' : ''}${confidenceImprovement.toFixed(1)}%`);
  } catch (error) {
    console.log('⚠ OCR not available or failed');
    console.log('  (This is normal if OCR providers are not configured)');
  }
  console.log();

  // Summary
  console.log('='.repeat(60));
  console.log('Summary');
  console.log('='.repeat(60));
  console.log(`✓ Image enhanced successfully`);
  console.log(`✓ Quality score: ${enhanced.qualityScore}/100`);
  console.log(`✓ Applied ${enhanced.appliedEnhancements.length} enhancements`);
  console.log(`✓ Output saved to: ${outputPath}`);
  console.log();
  console.log('Next steps:');
  console.log('  1. Compare original and enhanced images visually');
  console.log('  2. Test OCR accuracy on both versions');
  console.log('  3. Adjust enhancement options if needed');
  console.log();
}

// Run demo
demo().catch(error => {
  console.error('\n✗ Error:', error.message);
  process.exit(1);
});
