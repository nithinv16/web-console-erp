/**
 * Local Lighthouse Testing Script
 * 
 * Run Lighthouse audits locally for development testing
 * Usage: node scripts/run-lighthouse.js
 */

const lighthouse = require('lighthouse');
const chromeLauncher = require('chrome-launcher');
const fs = require('fs');
const path = require('path');

// URLs to test
const urls = [
  'http://localhost:3000',
  'http://localhost:3000/dashboard',
  'http://localhost:3000/inventory/products',
  'http://localhost:3000/sales/orders',
];

// Lighthouse configuration
const config = {
  extends: 'lighthouse:default',
  settings: {
    onlyCategories: ['accessibility', 'performance', 'best-practices'],
    formFactor: 'desktop',
    throttling: {
      rttMs: 40,
      throughputKbps: 10240,
      cpuSlowdownMultiplier: 1,
    },
    screenEmulation: {
      mobile: false,
      width: 1350,
      height: 940,
      deviceScaleFactor: 1,
      disabled: false,
    },
  },
};

// Score thresholds
const thresholds = {
  accessibility: 95,
  performance: 90,
  'best-practices': 95,
};

async function launchChromeAndRunLighthouse(url) {
  const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless'] });
  const options = {
    logLevel: 'info',
    output: 'json',
    port: chrome.port,
  };

  try {
    const runnerResult = await lighthouse(url, options, config);
    await chrome.kill();
    return runnerResult;
  } catch (error) {
    await chrome.kill();
    throw error;
  }
}

function checkThresholds(scores) {
  const failures = [];
  
  for (const [category, threshold] of Object.entries(thresholds)) {
    const score = scores[category] * 100;
    if (score < threshold) {
      failures.push({
        category,
        score: score.toFixed(1),
        threshold,
        diff: (threshold - score).toFixed(1),
      });
    }
  }
  
  return failures;
}

function generateReport(results) {
  let report = '\n=== Lighthouse Audit Results ===\n\n';
  
  let allPassed = true;
  
  for (const result of results) {
    report += `URL: ${result.url}\n`;
    report += '-------------------\n';
    
    const scores = result.lhr.categories;
    
    // Display scores
    report += `Accessibility: ${(scores.accessibility.score * 100).toFixed(1)}%\n`;
    report += `Performance: ${(scores.performance.score * 100).toFixed(1)}%\n`;
    report += `Best Practices: ${(scores['best-practices'].score * 100).toFixed(1)}%\n`;
    
    // Check thresholds
    const failures = checkThresholds({
      accessibility: scores.accessibility.score,
      performance: scores.performance.score,
      'best-practices': scores['best-practices'].score,
    });
    
    if (failures.length > 0) {
      allPassed = false;
      report += '\n⚠️  FAILED THRESHOLDS:\n';
      failures.forEach(failure => {
        report += `  - ${failure.category}: ${failure.score}% (threshold: ${failure.threshold}%, diff: -${failure.diff}%)\n`;
      });
    } else {
      report += '\n✅ All thresholds passed!\n';
    }
    
    // List critical accessibility issues
    const a11yAudits = result.lhr.audits;
    const criticalIssues = Object.entries(a11yAudits)
      .filter(([key, audit]) => 
        audit.score !== null && 
        audit.score < 1 && 
        key.includes('aria') || key.includes('label') || key.includes('button-name')
      )
      .map(([key, audit]) => ({ id: key, title: audit.title }));
    
    if (criticalIssues.length > 0) {
      report += '\n🔍 Critical Accessibility Issues:\n';
      criticalIssues.forEach(issue => {
        report += `  - ${issue.title}\n`;
      });
    }
    
    report += '\n';
  }
  
  report += '================================\n';
  
  if (allPassed) {
    report += '✅ All URLs passed all thresholds!\n';
  } else {
    report += '❌ Some URLs failed to meet thresholds.\n';
  }
  
  return { report, allPassed };
}

async function main() {
  console.log('Starting Lighthouse audits...');
  console.log('Make sure your development server is running on http://localhost:3000\n');
  
  const results = [];
  
  for (const url of urls) {
    console.log(`Auditing: ${url}`);
    try {
      const result = await launchChromeAndRunLighthouse(url);
      results.push({ url, lhr: result.lhr });
      console.log('✓ Complete\n');
    } catch (error) {
      console.error(`✗ Failed to audit ${url}:`, error.message);
    }
  }
  
  // Generate and display report
  const { report, allPassed } = generateReport(results);
  console.log(report);
  
  // Save detailed results
  const outputDir = path.join(__dirname, '../.lighthouse-results');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputPath = path.join(outputDir, `lighthouse-${timestamp}.json`);
  fs.writeFileSync(outputPath, JSON.stringify(results, null, 2));
  console.log(`\nDetailed results saved to: ${outputPath}`);
  
  // Exit with appropriate code
  process.exit(allPassed ? 0 : 1);
}

// Run if called directly
if (require.main === module) {
  main().catch(error => {
    console.error('Error running Lighthouse:', error);
    process.exit(1);
  });
}

module.exports = { launchChromeAndRunLighthouse, checkThresholds, generateReport };
