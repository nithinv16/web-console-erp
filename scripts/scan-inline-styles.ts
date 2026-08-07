#!/usr/bin/env node

/**
 * Inline Style Scanner Script
 * 
 * Scans the codebase for inline style usage and generates a report.
 * Usage: npm run scan:inline-styles
 */

import { InlineStyleDetector } from '../lib/utils/styles/inline-style-detector';
import * as path from 'path';

async function main() {
  const detector = new InlineStyleDetector();
  
  // Directories to scan
  const dirsToScan = [
    './app',
    './components',
    './lib',
  ];

  console.log('🔍 Scanning for inline styles...\n');
  console.log('Directories to scan:');
  dirsToScan.forEach(dir => console.log(`  - ${dir}`));
  console.log('');

  let totalReport = {
    totalFiles: 0,
    filesWithInlineStyles: 0,
    totalOccurrences: 0,
    occurrences: [] as any[],
    summary: {
      byDirectory: {} as Record<string, number>,
      bySeverity: { high: 0, medium: 0, low: 0 },
    },
  };

  // Scan each directory
  for (const dir of dirsToScan) {
    try {
      const report = await detector.scanDirectory(dir);
      
      // Merge reports
      totalReport.totalFiles += report.totalFiles;
      totalReport.filesWithInlineStyles += report.filesWithInlineStyles;
      totalReport.totalOccurrences += report.totalOccurrences;
      totalReport.occurrences.push(...report.occurrences);
      
      // Merge directory counts
      Object.entries(report.summary.byDirectory).forEach(([dir, count]) => {
        totalReport.summary.byDirectory[dir] = 
          (totalReport.summary.byDirectory[dir] || 0) + count;
      });
      
      // Merge severity counts
      totalReport.summary.bySeverity.high += report.summary.bySeverity.high;
      totalReport.summary.bySeverity.medium += report.summary.bySeverity.medium;
      totalReport.summary.bySeverity.low += report.summary.bySeverity.low;
    } catch (error) {
      console.error(`Error scanning ${dir}:`, error);
    }
  }

  // Display summary
  console.log('📊 Scan Results\n');
  console.log('═'.repeat(50));
  console.log(`Total files scanned:        ${totalReport.totalFiles}`);
  console.log(`Files with inline styles:   ${totalReport.filesWithInlineStyles}`);
  console.log(`Total occurrences:          ${totalReport.totalOccurrences}`);
  console.log('═'.repeat(50));
  console.log('');

  console.log('📈 By Severity:');
  console.log(`  🔴 High (static styles):   ${totalReport.summary.bySeverity.high}`);
  console.log(`  🟡 Medium:                 ${totalReport.summary.bySeverity.medium}`);
  console.log(`  🟢 Low (dynamic styles):   ${totalReport.summary.bySeverity.low}`);
  console.log('');

  console.log('📁 Top Directories with Inline Styles:');
  const sortedDirs = Object.entries(totalReport.summary.byDirectory)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  
  sortedDirs.forEach(([dir, count]) => {
    console.log(`  ${count.toString().padStart(3)} - ${dir}`);
  });
  console.log('');

  // Export reports
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
  const jsonPath = `inline-styles-report-${timestamp}.json`;
  const mdPath = `inline-styles-report-${timestamp}.md`;

  detector.exportReportJSON(totalReport, jsonPath);
  detector.exportReportMarkdown(totalReport, mdPath);

  console.log('📄 Reports exported:');
  console.log(`  - ${jsonPath}`);
  console.log(`  - ${mdPath}`);
  console.log('');

  // Provide recommendations
  if (totalReport.totalOccurrences > 0) {
    console.log('💡 Recommendations:');
    console.log('  1. Review high-severity occurrences first (static styles)');
    console.log('  2. Convert static styles to CSS modules or styled-components');
    console.log('  3. Use CSS custom properties for dynamic values');
    console.log('  4. Consider keeping low-severity dynamic styles if necessary');
    console.log('');
  } else {
    console.log('✅ No inline styles found! Great job!');
    console.log('');
  }

  // Exit with error code if high-severity issues found
  if (totalReport.summary.bySeverity.high > 0) {
    console.log('⚠️  High-severity inline styles detected.');
    console.log('   Consider refactoring before proceeding.');
    process.exit(1);
  }
}

main().catch(error => {
  console.error('Error running inline style scanner:', error);
  process.exit(1);
});
