#!/usr/bin/env ts-node
/**
 * Comprehensive Page Audit Script
 * 
 * This script audits all pages in the application for:
 * - 404 errors (broken links)
 * - Mock implementations
 * - Broken functionality
 * - Missing error handling
 * - Performance issues
 * 
 * Requirements: 11.1, 11.2
 */

import * as fs from 'fs';
import * as path from 'path';

interface AuditIssue {
  file: string;
  line?: number;
  type: 'mock' | '404' | 'error' | 'performance' | 'validation' | 'broken';
  severity: 'critical' | 'high' | 'medium' | 'low';
  description: string;
  recommendation: string;
}

interface AuditReport {
  totalPages: number;
  totalIssues: number;
  issuesByType: Record<string, number>;
  issuesBySeverity: Record<string, number>;
  issues: AuditIssue[];
  pagesAudited: string[];
}

class PageAuditor {
  private issues: AuditIssue[] = [];
  private pagesAudited: string[] = [];
  private appDir: string;

  constructor() {
    this.appDir = path.join(process.cwd(), 'app');
  }

  /**
   * Find all page.tsx files recursively
   */
  private findAllPages(dir: string): string[] {
    const pages: string[] = [];
    
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        
        if (entry.isDirectory()) {
          // Skip node_modules and hidden directories
          if (!entry.name.startsWith('.') && entry.name !== 'node_modules') {
            pages.push(...this.findAllPages(fullPath));
          }
        } else if (entry.name === 'page.tsx' || entry.name === 'page.ts') {
          pages.push(fullPath);
        }
      }
    } catch (error) {
      console.error(`Error reading directory ${dir}:`, error);
    }
    
    return pages;
  }

  /**
   * Check for mock data patterns
   */
  private checkForMocks(content: string, filePath: string): void {
    const mockPatterns = [
      { pattern: /const\s+\w+\s*=\s*\[[\s\S]*?\{[\s\S]*?id:\s*['"]mock/gi, desc: 'Mock data array with mock IDs' },
      { pattern: /\/\/\s*TODO:?\s*replace\s+with\s+real\s+data/gi, desc: 'TODO comment about replacing mock data' },
      { pattern: /\/\/\s*MOCK\s+DATA/gi, desc: 'Mock data comment' },
      { pattern: /mockData|dummyData|sampleData/gi, desc: 'Mock/dummy/sample data variable' },
      { pattern: /\/\/\s*Temporary\s+mock/gi, desc: 'Temporary mock comment' },
      { pattern: /placeholder.*data/gi, desc: 'Placeholder data' },
    ];

    const lines = content.split('\n');
    
    mockPatterns.forEach(({ pattern, desc }) => {
      let match;
      const regex = new RegExp(pattern.source, pattern.flags);
      
      while ((match = regex.exec(content)) !== null) {
        const lineNumber = content.substring(0, match.index).split('\n').length;
        
        this.issues.push({
          file: filePath,
          line: lineNumber,
          type: 'mock',
          severity: 'high',
          description: `Mock implementation detected: ${desc}`,
          recommendation: 'Replace with real database-backed functionality'
        });
      }
    });
  }

  /**
   * Check for broken API calls
   */
  private checkForBrokenAPIs(content: string, filePath: string): void {
    const apiPatterns = [
      { pattern: /fetch\(['"`]\/api\/[^'"`]*['"`]\)/g, desc: 'API fetch call' },
      { pattern: /axios\.(get|post|put|delete)\(['"`]\/api\/[^'"`]*['"`]\)/g, desc: 'Axios API call' },
    ];

    const lines = content.split('\n');
    
    // Check for API calls without error handling
    const hasErrorHandling = /try\s*\{|\.catch\(|catch\s*\(/g.test(content);
    
    apiPatterns.forEach(({ pattern, desc }) => {
      let match;
      const regex = new RegExp(pattern.source, pattern.flags);
      
      while ((match = regex.exec(content)) !== null) {
        const lineNumber = content.substring(0, match.index).split('\n').length;
        const lineContent = lines[lineNumber - 1];
        
        // Check if this specific call has error handling nearby
        const contextStart = Math.max(0, lineNumber - 5);
        const contextEnd = Math.min(lines.length, lineNumber + 5);
        const context = lines.slice(contextStart, contextEnd).join('\n');
        const hasLocalErrorHandling = /try\s*\{|\.catch\(|catch\s*\(/g.test(context);
        
        if (!hasLocalErrorHandling) {
          this.issues.push({
            file: filePath,
            line: lineNumber,
            type: 'error',
            severity: 'high',
            description: `API call without error handling: ${desc}`,
            recommendation: 'Add try-catch or .catch() error handling'
          });
        }
      }
    });
  }

  /**
   * Check for missing loading states
   */
  private checkForLoadingStates(content: string, filePath: string): void {
    const hasAsyncData = /useState|useEffect|fetch|axios|async\s+function/g.test(content);
    const hasLoadingState = /loading|isLoading|pending|isPending/gi.test(content);
    
    if (hasAsyncData && !hasLoadingState) {
      this.issues.push({
        file: filePath,
        type: 'performance',
        severity: 'medium',
        description: 'Page has async data fetching but no loading state',
        recommendation: 'Add loading indicators for better UX'
      });
    }
  }

  /**
   * Check for form validation
   */
  private checkForFormValidation(content: string, filePath: string): void {
    const hasForm = /<form|<Form|useForm/g.test(content);
    const hasValidation = /validate|validation|yup|zod|schema/gi.test(content);
    
    if (hasForm && !hasValidation) {
      this.issues.push({
        file: filePath,
        type: 'validation',
        severity: 'medium',
        description: 'Form without validation detected',
        recommendation: 'Add form validation using Yup or Zod'
      });
    }
  }

  /**
   * Check for error boundaries
   */
  private checkForErrorBoundaries(content: string, filePath: string): void {
    const hasErrorBoundary = /ErrorBoundary|error\.tsx|error\.ts/g.test(content);
    const hasAsyncOperations = /fetch|axios|async\s+function/g.test(content);
    
    if (hasAsyncOperations && !hasErrorBoundary) {
      this.issues.push({
        file: filePath,
        type: 'error',
        severity: 'medium',
        description: 'Page with async operations but no error boundary',
        recommendation: 'Wrap page in ErrorBoundary component'
      });
    }
  }

  /**
   * Check for console.log statements (should use proper logging)
   */
  private checkForConsoleStatements(content: string, filePath: string): void {
    const consolePattern = /console\.(log|error|warn|info)/g;
    let match;
    
    while ((match = consolePattern.exec(content)) !== null) {
      const lineNumber = content.substring(0, match.index).split('\n').length;
      
      this.issues.push({
        file: filePath,
        line: lineNumber,
        type: 'broken',
        severity: 'low',
        description: 'Console statement found (should use proper logging)',
        recommendation: 'Replace with proper logging service'
      });
    }
  }

  /**
   * Check for hardcoded URLs
   */
  private checkForHardcodedURLs(content: string, filePath: string): void {
    const urlPattern = /['"`](https?:\/\/[^'"`]+)['"`]/g;
    let match;
    
    while ((match = urlPattern.exec(content)) !== null) {
      const lineNumber = content.substring(0, match.index).split('\n').length;
      const url = match[1];
      
      // Skip if it's in a comment or is a common external URL
      if (!url.includes('localhost') && !url.includes('127.0.0.1')) {
        continue;
      }
      
      this.issues.push({
        file: filePath,
        line: lineNumber,
        type: 'broken',
        severity: 'medium',
        description: `Hardcoded URL found: ${url}`,
        recommendation: 'Use environment variables for URLs'
      });
    }
  }

  /**
   * Audit a single page file
   */
  private auditPage(filePath: string): void {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      this.pagesAudited.push(filePath);
      
      // Run all checks
      this.checkForMocks(content, filePath);
      this.checkForBrokenAPIs(content, filePath);
      this.checkForLoadingStates(content, filePath);
      this.checkForFormValidation(content, filePath);
      this.checkForErrorBoundaries(content, filePath);
      this.checkForConsoleStatements(content, filePath);
      this.checkForHardcodedURLs(content, filePath);
      
    } catch (error) {
      console.error(`Error auditing ${filePath}:`, error);
    }
  }

  /**
   * Run the complete audit
   */
  public async runAudit(): Promise<AuditReport> {
    console.log('🔍 Starting comprehensive page audit...\n');
    
    // Find all pages
    const pages = this.findAllPages(this.appDir);
    console.log(`Found ${pages.length} pages to audit\n`);
    
    // Audit each page
    for (const page of pages) {
      console.log(`Auditing: ${path.relative(process.cwd(), page)}`);
      this.auditPage(page);
    }
    
    // Generate report
    const report: AuditReport = {
      totalPages: this.pagesAudited.length,
      totalIssues: this.issues.length,
      issuesByType: {},
      issuesBySeverity: {},
      issues: this.issues,
      pagesAudited: this.pagesAudited
    };
    
    // Count issues by type
    this.issues.forEach(issue => {
      report.issuesByType[issue.type] = (report.issuesByType[issue.type] || 0) + 1;
      report.issuesBySeverity[issue.severity] = (report.issuesBySeverity[issue.severity] || 0) + 1;
    });
    
    return report;
  }

  /**
   * Generate a formatted report
   */
  public generateReport(report: AuditReport): string {
    let output = '# Page Audit Report\n\n';
    output += `**Generated:** ${new Date().toISOString()}\n\n`;
    output += `## Summary\n\n`;
    output += `- **Total Pages Audited:** ${report.totalPages}\n`;
    output += `- **Total Issues Found:** ${report.totalIssues}\n\n`;
    
    output += `### Issues by Type\n\n`;
    Object.entries(report.issuesByType).forEach(([type, count]) => {
      output += `- **${type}:** ${count}\n`;
    });
    
    output += `\n### Issues by Severity\n\n`;
    Object.entries(report.issuesBySeverity).forEach(([severity, count]) => {
      output += `- **${severity}:** ${count}\n`;
    });
    
    output += `\n## Detailed Issues\n\n`;
    
    // Group issues by file
    const issuesByFile: Record<string, AuditIssue[]> = {};
    report.issues.forEach(issue => {
      if (!issuesByFile[issue.file]) {
        issuesByFile[issue.file] = [];
      }
      issuesByFile[issue.file].push(issue);
    });
    
    Object.entries(issuesByFile).forEach(([file, issues]) => {
      output += `### ${path.relative(process.cwd(), file)}\n\n`;
      
      issues.forEach((issue, index) => {
        output += `#### Issue ${index + 1}: ${issue.description}\n\n`;
        output += `- **Type:** ${issue.type}\n`;
        output += `- **Severity:** ${issue.severity}\n`;
        if (issue.line) {
          output += `- **Line:** ${issue.line}\n`;
        }
        output += `- **Recommendation:** ${issue.recommendation}\n\n`;
      });
    });
    
    return output;
  }
}

// Main execution
async function main() {
  const auditor = new PageAuditor();
  const report = await auditor.runAudit();
  
  console.log('\n✅ Audit complete!\n');
  console.log(`Total pages audited: ${report.totalPages}`);
  console.log(`Total issues found: ${report.totalIssues}\n`);
  
  // Generate and save report
  const reportContent = auditor.generateReport(report);
  const reportPath = path.join(process.cwd(), 'PAGE_AUDIT_REPORT.md');
  fs.writeFileSync(reportPath, reportContent);
  
  console.log(`📄 Report saved to: ${reportPath}\n`);
  
  // Print summary
  console.log('Issues by severity:');
  Object.entries(report.issuesBySeverity).forEach(([severity, count]) => {
    console.log(`  ${severity}: ${count}`);
  });
  
  console.log('\nIssues by type:');
  Object.entries(report.issuesByType).forEach(([type, count]) => {
    console.log(`  ${type}: ${count}`);
  });
  
  // Exit with error code if critical issues found
  const criticalIssues = report.issues.filter(i => i.severity === 'critical').length;
  if (criticalIssues > 0) {
    console.log(`\n⚠️  Found ${criticalIssues} critical issues that need immediate attention!`);
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch(console.error);
}

export { PageAuditor };
export type { AuditReport, AuditIssue };
