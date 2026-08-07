/**
 * OCR Accuracy Metrics - Usage Examples
 * 
 * Demonstrates how to use the accuracy metrics service
 * 
 * Task: 21.11 - Add accuracy metrics
 * Requirements: 22.10
 */

import { accuracyMetricsService } from '@/lib/services/ocr/accuracy-metrics';

/**
 * Example 1: Calculate vendor accuracy for the current month
 */
async function example1_calculateVendorAccuracy() {
  console.log('=== Example 1: Calculate Vendor Accuracy ===\n');

  const vendorId = 'your-vendor-uuid';
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const metrics = await accuracyMetricsService.calculateVendorAccuracy(
    vendorId,
    startOfMonth,
    new Date()
  );

  if (metrics) {
    console.log(`Vendor: ${metrics.vendorName}`);
    console.log(`GSTIN: ${metrics.vendorGSTIN || 'N/A'}`);
    console.log(`Total Documents: ${metrics.totalDocuments}`);
    console.log(`Documents with Corrections: ${metrics.documentsWithCorrections}`);
    console.log(`Accuracy Rate: ${(metrics.accuracyRate * 100).toFixed(2)}%`);
    console.log(`Average Confidence: ${(metrics.averageConfidence * 100).toFixed(2)}%`);
    console.log(`Needs Manual Review: ${metrics.needsManualReview ? 'Yes' : 'No'}`);
    console.log(`Trend: ${metrics.trend}`);
    
    console.log('\nField-Level Accuracy:');
    for (const [fieldName, fieldMetric] of Object.entries(metrics.fieldAccuracy)) {
      console.log(`  ${fieldName}: ${(fieldMetric.accuracyRate * 100).toFixed(2)}% ` +
                  `(${fieldMetric.correctExtractions}/${fieldMetric.totalExtractions})`);
    }
  } else {
    console.log('Vendor not found or no data available');
  }
}

/**
 * Example 2: Generate monthly accuracy report
 */
async function example2_generateMonthlyReport() {
  console.log('\n=== Example 2: Generate Monthly Report ===\n');

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const report = await accuracyMetricsService.generateAccuracyReport(
    startOfMonth,
    new Date()
  );

  console.log('Overall Metrics:');
  console.log(`  Total Documents: ${report.overallMetrics.totalDocuments}`);
  console.log(`  Average Accuracy: ${(report.overallMetrics.averageAccuracy * 100).toFixed(2)}%`);
  console.log(`  Average Confidence: ${(report.overallMetrics.averageConfidence * 100).toFixed(2)}%`);
  console.log(`  Documents Needing Review: ${report.overallMetrics.documentsNeedingReview}`);

  console.log(`\nVendors Analyzed: ${report.vendorMetrics.length}`);
  console.log(`Low-Performing Vendors: ${report.lowPerformingVendors.length}`);

  if (report.lowPerformingVendors.length > 0) {
    console.log('\nTop 5 Low-Performing Vendors:');
    report.lowPerformingVendors.slice(0, 5).forEach((vendor, index) => {
      console.log(`  ${index + 1}. ${vendor.vendorName}: ${(vendor.accuracyRate * 100).toFixed(2)}%`);
    });
  }

  console.log('\nRecommendations:');
  report.recommendations.forEach((rec, index) => {
    console.log(`  ${index + 1}. ${rec}`);
  });
}

/**
 * Example 3: Identify vendors needing manual review
 */
async function example3_vendorsNeedingReview() {
  console.log('\n=== Example 3: Vendors Needing Manual Review ===\n');

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const vendors = await accuracyMetricsService.getVendorsNeedingReview(
    thirtyDaysAgo,
    new Date()
  );

  console.log(`Found ${vendors.length} vendors needing manual review:\n`);

  vendors.forEach((vendor, index) => {
    console.log(`${index + 1}. ${vendor.vendorName}`);
    console.log(`   GSTIN: ${vendor.vendorGSTIN || 'N/A'}`);
    console.log(`   Documents: ${vendor.totalDocuments}`);
    console.log(`   Accuracy: ${(vendor.accuracyRate * 100).toFixed(2)}%`);
    console.log(`   Confidence: ${(vendor.averageConfidence * 100).toFixed(2)}%`);
    console.log(`   Trend: ${vendor.trend}`);
    console.log('');
  });
}

/**
 * Example 4: View accuracy trend over time
 */
async function example4_accuracyTrend() {
  console.log('\n=== Example 4: Accuracy Trend (Last 30 Days) ===\n');

  const trend = await accuracyMetricsService.getAccuracyTrend(30);

  console.log('Date       | Accuracy | Confidence | Documents');
  console.log('-----------|----------|------------|----------');
  
  trend.forEach(point => {
    const date = point.date.toLocaleDateString();
    const accuracy = (point.accuracy * 100).toFixed(1);
    const confidence = (point.confidence * 100).toFixed(1);
    const docs = point.documentsProcessed;
    
    console.log(`${date.padEnd(10)} | ${accuracy.padStart(6)}% | ${confidence.padStart(8)}% | ${docs.toString().padStart(9)}`);
  });
}

/**
 * Example 5: Export report to CSV
 */
async function example5_exportToCSV() {
  console.log('\n=== Example 5: Export Report to CSV ===\n');

  const startOfMonth = new Date();
  startOfMonth.setDate(1);

  const report = await accuracyMetricsService.generateAccuracyReport(
    startOfMonth,
    new Date()
  );

  const csv = await accuracyMetricsService.exportReportToCSV(report);

  console.log('CSV Report Generated:');
  console.log('---');
  console.log(csv.substring(0, 500) + '...');
  console.log('---');
  console.log(`\nTotal CSV length: ${csv.length} characters`);
  console.log('You can save this to a file or send via email');
}

/**
 * Example 6: Monitor specific vendor over time
 */
async function example6_monitorVendor() {
  console.log('\n=== Example 6: Monitor Vendor Over Time ===\n');

  const vendorId = 'your-vendor-uuid';
  const trend = await accuracyMetricsService.getAccuracyTrend(30, vendorId);

  console.log(`Vendor Accuracy Trend (Last 30 Days):\n`);
  console.log('Date       | Accuracy | Confidence | Documents');
  console.log('-----------|----------|------------|----------');
  
  trend.forEach(point => {
    const date = point.date.toLocaleDateString();
    const accuracy = (point.accuracy * 100).toFixed(1);
    const confidence = (point.confidence * 100).toFixed(1);
    const docs = point.documentsProcessed;
    
    console.log(`${date.padEnd(10)} | ${accuracy.padStart(6)}% | ${confidence.padStart(8)}% | ${docs.toString().padStart(9)}`);
  });

  // Calculate trend direction
  if (trend.length >= 2) {
    const recent = trend.slice(0, 7).reduce((sum, p) => sum + p.accuracy, 0) / 7;
    const older = trend.slice(7, 14).reduce((sum, p) => sum + p.accuracy, 0) / 7;
    const change = ((recent - older) / older) * 100;

    console.log(`\nTrend Analysis:`);
    console.log(`  Recent Average (7 days): ${(recent * 100).toFixed(2)}%`);
    console.log(`  Older Average (7 days): ${(older * 100).toFixed(2)}%`);
    console.log(`  Change: ${change > 0 ? '+' : ''}${change.toFixed(2)}%`);
    
    if (change > 5) {
      console.log(`  Status: ✅ Improving`);
    } else if (change < -5) {
      console.log(`  Status: ⚠️  Declining - Needs attention`);
    } else {
      console.log(`  Status: ➡️  Stable`);
    }
  }
}

/**
 * Example 7: Weekly monitoring workflow
 */
async function example7_weeklyMonitoring() {
  console.log('\n=== Example 7: Weekly Monitoring Workflow ===\n');

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  // 1. Generate weekly report
  console.log('1. Generating weekly report...');
  const report = await accuracyMetricsService.generateAccuracyReport(
    sevenDaysAgo,
    new Date()
  );

  // 2. Check overall health
  console.log('\n2. Overall Health Check:');
  const overallAccuracy = report.overallMetrics.averageAccuracy;
  if (overallAccuracy >= 0.90) {
    console.log(`   ✅ Excellent (${(overallAccuracy * 100).toFixed(2)}%)`);
  } else if (overallAccuracy >= 0.85) {
    console.log(`   ⚠️  Good (${(overallAccuracy * 100).toFixed(2)}%)`);
  } else {
    console.log(`   ❌ Needs Improvement (${(overallAccuracy * 100).toFixed(2)}%)`);
  }

  // 3. Check vendors needing review
  console.log('\n3. Vendors Needing Review:');
  if (report.lowPerformingVendors.length === 0) {
    console.log('   ✅ No vendors need review');
  } else {
    console.log(`   ⚠️  ${report.lowPerformingVendors.length} vendors need attention`);
    report.lowPerformingVendors.slice(0, 3).forEach(v => {
      console.log(`      - ${v.vendorName}: ${(v.accuracyRate * 100).toFixed(2)}%`);
    });
  }

  // 4. Review recommendations
  console.log('\n4. Action Items:');
  if (report.recommendations.length === 0) {
    console.log('   ✅ No action items');
  } else {
    report.recommendations.forEach((rec, index) => {
      console.log(`   ${index + 1}. ${rec}`);
    });
  }

  // 5. Export for stakeholders
  console.log('\n5. Exporting report for stakeholders...');
  const csv = await accuracyMetricsService.exportReportToCSV(report);
  console.log(`   ✅ CSV report ready (${csv.length} characters)`);
}

/**
 * Run all examples
 */
async function runAllExamples() {
  try {
    await example1_calculateVendorAccuracy();
    await example2_generateMonthlyReport();
    await example3_vendorsNeedingReview();
    await example4_accuracyTrend();
    await example5_exportToCSV();
    await example6_monitorVendor();
    await example7_weeklyMonitoring();
  } catch (error) {
    console.error('Error running examples:', error);
  }
}

// Export examples for use in other files
export {
  example1_calculateVendorAccuracy,
  example2_generateMonthlyReport,
  example3_vendorsNeedingReview,
  example4_accuracyTrend,
  example5_exportToCSV,
  example6_monitorVendor,
  example7_weeklyMonitoring,
  runAllExamples,
};

// Run examples if this file is executed directly
if (require.main === module) {
  runAllExamples();
}
