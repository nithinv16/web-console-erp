/**
 * Inline Style Detector
 * 
 * Utility to scan React components and HTML files for inline style usage.
 * Helps identify components that need refactoring to use CSS modules or classes.
 */

import * as fs from 'fs';
import * as path from 'path';

export interface InlineStyleOccurrence {
  file: string;
  line: number;
  column: number;
  code: string;
  styleContent: string;
  severity: 'high' | 'medium' | 'low';
}

export interface InlineStyleReport {
  totalFiles: number;
  filesWithInlineStyles: number;
  totalOccurrences: number;
  occurrences: InlineStyleOccurrence[];
  summary: {
    byDirectory: Record<string, number>;
    bySeverity: Record<string, number>;
  };
}

export class InlineStyleDetector {
  private excludePatterns: RegExp[] = [
    /node_modules/,
    /\.next/,
    /\.git/,
    /dist/,
    /build/,
  ];

  private allowedDynamicStyles = [
    'transform',
    'width',
    'height',
    'top',
    'left',
    'right',
    'bottom',
  ];

  /**
   * Scan a directory for inline styles
   */
  async scanDirectory(dirPath: string): Promise<InlineStyleReport> {
    const occurrences: InlineStyleOccurrence[] = [];
    const scannedFiles = new Set<string>();

    await this.scanDirectoryRecursive(dirPath, occurrences, scannedFiles);

    return this.generateReport(occurrences, scannedFiles);
  }

  /**
   * Scan a single file for inline styles
   */
  async scanFile(filePath: string): Promise<InlineStyleOccurrence[]> {
    const content = await fs.promises.readFile(filePath, 'utf-8');
    return this.detectInlineStyles(content, filePath);
  }

  /**
   * Recursively scan directory
   */
  private async scanDirectoryRecursive(
    dirPath: string,
    occurrences: InlineStyleOccurrence[],
    scannedFiles: Set<string>
  ): Promise<void> {
    try {
      const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);

        // Skip excluded patterns
        if (this.shouldExclude(fullPath)) {
          continue;
        }

        if (entry.isDirectory()) {
          await this.scanDirectoryRecursive(fullPath, occurrences, scannedFiles);
        } else if (this.isRelevantFile(entry.name)) {
          scannedFiles.add(fullPath);
          const fileOccurrences = await this.scanFile(fullPath);
          occurrences.push(...fileOccurrences);
        }
      }
    } catch (error) {
      console.error(`Error scanning directory ${dirPath}:`, error);
    }
  }

  /**
   * Detect inline styles in file content
   */
  private detectInlineStyles(content: string, filePath: string): InlineStyleOccurrence[] {
    const occurrences: InlineStyleOccurrence[] = [];
    const lines = content.split('\n');

    // Pattern 1: style={{ ... }}
    const jsxStylePattern = /style=\{\{([^}]+)\}\}/g;
    
    // Pattern 2: style={...}
    const jsxStyleVarPattern = /style=\{([^}]+)\}/g;
    
    // Pattern 3: HTML style="..."
    const htmlStylePattern = /style="([^"]+)"/g;

    lines.forEach((line, index) => {
      const lineNumber = index + 1;

      // Check for JSX inline styles
      let match;
      
      // Pattern 1: style={{ ... }}
      while ((match = jsxStylePattern.exec(line)) !== null) {
        const styleContent = match[1].trim();
        const severity = this.determineSeverity(styleContent);
        
        occurrences.push({
          file: filePath,
          line: lineNumber,
          column: match.index,
          code: line.trim(),
          styleContent,
          severity,
        });
      }

      // Pattern 2: style={variable}
      jsxStyleVarPattern.lastIndex = 0;
      while ((match = jsxStyleVarPattern.exec(line)) !== null) {
        // Skip if it's the double brace pattern (already caught)
        if (match[1].startsWith('{')) {
          continue;
        }

        const styleContent = match[1].trim();
        const severity = this.determineSeverity(styleContent);
        
        occurrences.push({
          file: filePath,
          line: lineNumber,
          column: match.index,
          code: line.trim(),
          styleContent,
          severity,
        });
      }

      // Pattern 3: HTML style="..."
      htmlStylePattern.lastIndex = 0;
      while ((match = htmlStylePattern.exec(line)) !== null) {
        const styleContent = match[1].trim();
        const severity = this.determineSeverity(styleContent);
        
        occurrences.push({
          file: filePath,
          line: lineNumber,
          column: match.index,
          code: line.trim(),
          styleContent,
          severity,
        });
      }
    });

    return occurrences;
  }

  /**
   * Determine severity of inline style usage
   */
  private determineSeverity(styleContent: string): 'high' | 'medium' | 'low' {
    // High severity: Static styles that should definitely be in CSS
    const staticStylePatterns = [
      /color:/,
      /background:/,
      /padding:/,
      /margin:/,
      /font-/,
      /border:/,
      /display:/,
      /flex/,
      /grid/,
    ];

    // Low severity: Dynamic styles that might be acceptable
    const dynamicStylePatterns = [
      /transform:/,
      /width:.*%/,
      /height:.*%/,
      /top:.*px/,
      /left:.*px/,
    ];

    // Check for static styles
    for (const pattern of staticStylePatterns) {
      if (pattern.test(styleContent)) {
        return 'high';
      }
    }

    // Check for dynamic styles
    for (const pattern of dynamicStylePatterns) {
      if (pattern.test(styleContent)) {
        return 'low';
      }
    }

    return 'medium';
  }

  /**
   * Generate comprehensive report
   */
  private generateReport(
    occurrences: InlineStyleOccurrence[],
    scannedFiles: Set<string>
  ): InlineStyleReport {
    const filesWithInlineStyles = new Set(occurrences.map(o => o.file));
    
    const byDirectory: Record<string, number> = {};
    const bySeverity: Record<string, number> = {
      high: 0,
      medium: 0,
      low: 0,
    };

    occurrences.forEach(occurrence => {
      const dir = path.dirname(occurrence.file);
      byDirectory[dir] = (byDirectory[dir] || 0) + 1;
      bySeverity[occurrence.severity]++;
    });

    return {
      totalFiles: scannedFiles.size,
      filesWithInlineStyles: filesWithInlineStyles.size,
      totalOccurrences: occurrences.length,
      occurrences,
      summary: {
        byDirectory,
        bySeverity,
      },
    };
  }

  /**
   * Check if path should be excluded
   */
  private shouldExclude(filePath: string): boolean {
    return this.excludePatterns.some(pattern => pattern.test(filePath));
  }

  /**
   * Check if file is relevant for scanning
   */
  private isRelevantFile(fileName: string): boolean {
    const relevantExtensions = ['.tsx', '.jsx', '.ts', '.js', '.html'];
    return relevantExtensions.some(ext => fileName.endsWith(ext));
  }

  /**
   * Format report as readable text
   */
  formatReport(report: InlineStyleReport): string {
    let output = '# Inline Style Detection Report\n\n';
    
    output += `## Summary\n`;
    output += `- Total files scanned: ${report.totalFiles}\n`;
    output += `- Files with inline styles: ${report.filesWithInlineStyles}\n`;
    output += `- Total occurrences: ${report.totalOccurrences}\n\n`;

    output += `## By Severity\n`;
    output += `- High (static styles): ${report.summary.bySeverity.high}\n`;
    output += `- Medium: ${report.summary.bySeverity.medium}\n`;
    output += `- Low (dynamic styles): ${report.summary.bySeverity.low}\n\n`;

    output += `## By Directory\n`;
    const sortedDirs = Object.entries(report.summary.byDirectory)
      .sort((a, b) => b[1] - a[1]);
    
    sortedDirs.forEach(([dir, count]) => {
      output += `- ${dir}: ${count} occurrences\n`;
    });

    output += `\n## Detailed Occurrences\n\n`;
    
    // Group by file
    const byFile = new Map<string, InlineStyleOccurrence[]>();
    report.occurrences.forEach(occ => {
      if (!byFile.has(occ.file)) {
        byFile.set(occ.file, []);
      }
      byFile.get(occ.file)!.push(occ);
    });

    byFile.forEach((occurrences, file) => {
      output += `### ${file}\n`;
      output += `Found ${occurrences.length} inline style(s)\n\n`;
      
      occurrences.forEach(occ => {
        output += `**Line ${occ.line}** (${occ.severity} severity)\n`;
        output += `\`\`\`\n${occ.code}\n\`\`\`\n`;
        output += `Style content: \`${occ.styleContent}\`\n\n`;
      });
    });

    return output;
  }

  /**
   * Export report as JSON
   */
  exportReportJSON(report: InlineStyleReport, outputPath: string): void {
    fs.writeFileSync(outputPath, JSON.stringify(report, null, 2));
  }

  /**
   * Export report as Markdown
   */
  exportReportMarkdown(report: InlineStyleReport, outputPath: string): void {
    const markdown = this.formatReport(report);
    fs.writeFileSync(outputPath, markdown);
  }
}

// CLI usage
if (require.main === module) {
  const detector = new InlineStyleDetector();
  const targetDir = process.argv[2] || './app';
  
  console.log(`Scanning ${targetDir} for inline styles...\n`);
  
  detector.scanDirectory(targetDir).then(report => {
    console.log(detector.formatReport(report));
    
    // Export reports
    detector.exportReportJSON(report, 'inline-styles-report.json');
    detector.exportReportMarkdown(report, 'inline-styles-report.md');
    
    console.log('\nReports exported:');
    console.log('- inline-styles-report.json');
    console.log('- inline-styles-report.md');
  });
}
