/**
 * Accessibility Scanner CLI
 * Scans all components for accessibility violations and generates a report
 */

import * as fs from 'fs';
import * as path from 'path';

interface ScanResult {
  file: string;
  violations: number;
  critical: number;
  serious: number;
}

/**
 * Scan a React component file for potential ARIA issues
 */
function scanComponentFile(filePath: string): ScanResult {
  const content = fs.readFileSync(filePath, 'utf-8');
  
  let violations = 0;
  let critical = 0;
  let serious = 0;

  // Check for aria-hidden with focusable elements
  const ariaHiddenPattern = /aria-hidden=["']true["']/g;
  const ariaHiddenMatches = content.match(ariaHiddenPattern) || [];
  
  if (ariaHiddenMatches.length > 0) {
    // Check if there are focusable elements nearby
    const focusablePatterns = [
      /<button/gi,
      /<input/gi,
      /<a\s+href/gi,
      /<select/gi,
      /<textarea/gi,
      /tabIndex=/gi,
    ];

    focusablePatterns.forEach(pattern => {
      const matches = content.match(pattern) || [];
      if (matches.length > 0 && ariaHiddenMatches.length > 0) {
        violations++;
        critical++;
      }
    });
  }

  // Check for missing labels on inputs
  const inputPattern = /<input[^>]*>/gi;
  const inputs = content.match(inputPattern) || [];
  
  inputs.forEach(input => {
    const hasLabel = /aria-label=|aria-labelledby=|id=/.test(input);
    const isHidden = /type=["']hidden["']/.test(input);
    
    if (!hasLabel && !isHidden) {
      violations++;
      serious++;
    }
  });

  // Check for buttons without accessible names
  const buttonPattern = /<button[^>]*>[\s\S]*?<\/button>/gi;
  const buttons = content.match(buttonPattern) || [];
  
  buttons.forEach(button => {
    const hasAccessibleName = /aria-label=|aria-labelledby=/.test(button) || 
                              /<button[^>]*>[^<]+<\/button>/.test(button);
    
    if (!hasAccessibleName) {
      violations++;
      serious++;
    }
  });

  return {
    file: filePath,
    violations,
    critical,
    serious,
  };
}

/**
 * Recursively find all component files
 */
function findComponentFiles(dir: string, fileList: string[] = []): string[] {
  const files = fs.readdirSync(dir);

  files.forEach(file => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);

    if (stat.isDirectory()) {
      // Skip node_modules and .next
      if (file !== 'node_modules' && file !== '.next' && file !== '.git') {
        findComponentFiles(filePath, fileList);
      }
    } else if (file.match(/\.(tsx|jsx)$/)) {
      fileList.push(filePath);
    }
  });

  return fileList;
}

/**
 * Generate a report from scan results
 */
function generateReport(results: ScanResult[]): string {
  const lines: string[] = [];
  
  lines.push('='.repeat(80));
  lines.push('ACCESSIBILITY SCAN REPORT');
  lines.push('='.repeat(80));
  lines.push('');
  lines.push(`Scan Date: ${new Date().toISOString()}`);
  lines.push(`Files Scanned: ${results.length}`);
  lines.push('');

  const totalViolations = results.reduce((sum, r) => sum + r.violations, 0);
  const totalCritical = results.reduce((sum, r) => sum + r.critical, 0);
  const totalSerious = results.reduce((sum, r) => sum + r.serious, 0);
  const filesWithViolations = results.filter(r => r.violations > 0).length;

  lines.push('Summary:');
  lines.push(`  Total Violations: ${totalViolations}`);
  lines.push(`  Critical: ${totalCritical}`);
  lines.push(`  Serious: ${totalSerious}`);
  lines.push(`  Files with Violations: ${filesWithViolations}`);
  lines.push('');
  lines.push('='.repeat(80));
  lines.push('');

  // Sort by violations (highest first)
  const sortedResults = results
    .filter(r => r.violations > 0)
    .sort((a, b) => b.violations - a.violations);

  if (sortedResults.length === 0) {
    lines.push('✓ No violations found!');
  } else {
    lines.push('Files with Violations:');
    lines.push('');

    sortedResults.forEach((result, index) => {
      lines.push(`${index + 1}. ${result.file}`);
      lines.push(`   Violations: ${result.violations} (Critical: ${result.critical}, Serious: ${result.serious})`);
      lines.push('');
    });
  }

  lines.push('='.repeat(80));
  lines.push('');
  lines.push('Recommendations:');
  lines.push('1. Fix critical violations first (aria-hidden with focusable elements)');
  lines.push('2. Add proper labels to all form inputs');
  lines.push('3. Ensure all buttons have accessible names');
  lines.push('4. Run axe-core for detailed analysis');
  lines.push('');
  lines.push('='.repeat(80));

  return lines.join('\n');
}

/**
 * Main execution
 */
async function main() {
  console.log('Starting accessibility scan...\n');

  const componentsDir = path.join(process.cwd(), 'components');
  const appDir = path.join(process.cwd(), 'app');
  
  const componentFiles = findComponentFiles(componentsDir);
  const appFiles = findComponentFiles(appDir);
  const allFiles = [...componentFiles, ...appFiles];

  console.log(`Found ${allFiles.length} component files\n`);

  const results: ScanResult[] = [];

  allFiles.forEach((file, index) => {
    if ((index + 1) % 50 === 0) {
      console.log(`Scanned ${index + 1}/${allFiles.length} files...`);
    }
    
    try {
      const result = scanComponentFile(file);
      results.push(result);
    } catch (error) {
      console.error(`Error scanning ${file}:`, error);
    }
  });

  console.log(`\nScan complete! Scanned ${results.length} files\n`);

  const report = generateReport(results);
  console.log(report);

  // Save report to file
  const reportPath = path.join(process.cwd(), 'accessibility-scan-report.txt');
  fs.writeFileSync(reportPath, report);
  console.log(`\nReport saved to: ${reportPath}`);

  // Save detailed results as JSON
  const jsonPath = path.join(process.cwd(), 'accessibility-scan-results.json');
  fs.writeFileSync(jsonPath, JSON.stringify(results, null, 2));
  console.log(`Detailed results saved to: ${jsonPath}`);

  // Exit with error code if violations found
  const totalViolations = results.reduce((sum, r) => sum + r.violations, 0);
  if (totalViolations > 0) {
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main().catch(error => {
    console.error('Scan failed:', error);
    process.exit(1);
  });
}

export { scanComponentFile, findComponentFiles, generateReport };
