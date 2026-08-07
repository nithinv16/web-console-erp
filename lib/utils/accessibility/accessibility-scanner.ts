// @ts-nocheck
/**
 * Accessibility Scanner
 * Scans components for accessibility violations using axe-core
 */

import type { Result, NodeResult, AxeResults } from 'axe-core';

export interface ViolationReport {
  timestamp: Date;
  totalViolations: number;
  criticalCount: number;
  seriousCount: number;
  moderateCount: number;
  minorCount: number;
  violations: ViolationDetail[];
  summary: string;
}

export interface ViolationDetail {
  id: string;
  impact: 'critical' | 'serious' | 'moderate' | 'minor';
  description: string;
  help: string;
  helpUrl: string;
  tags: string[];
  nodes: ViolationNode[];
}

export interface ViolationNode {
  html: string;
  target: string[];
  failureSummary: string;
  element?: HTMLElement;
}

/**
 * AccessibilityScanner class for scanning and reporting violations
 */
export class AccessibilityScanner {
  /**
   * Scan a container element for accessibility violations
   */
  async scanElement(element: HTMLElement): Promise<ViolationReport> {
    // Dynamic import of axe-core for browser environment
    const axe = await this.loadAxeCore();
    
    try {
      const results = await axe.run(element, {
        rules: {
          // Focus on aria-hidden violations
          'aria-hidden-focus': { enabled: true },
          'aria-allowed-attr': { enabled: true },
          'aria-required-attr': { enabled: true },
          'aria-valid-attr': { enabled: true },
          'aria-valid-attr-value': { enabled: true },
          'button-name': { enabled: true },
          'input-button-name': { enabled: true },
          'link-name': { enabled: true },
        },
      });

      return this.formatResults(results);
    } catch (error) {
      console.error('Accessibility scan failed:', error);
      throw error;
    }
  }

  /**
   * Scan all components in the document
   */
  async scanDocument(): Promise<ViolationReport> {
    const axe = await this.loadAxeCore();
    
    try {
      const results = await axe.run(document, {
        rules: {
          'aria-hidden-focus': { enabled: true },
          'aria-allowed-attr': { enabled: true },
          'aria-required-attr': { enabled: true },
          'aria-valid-attr': { enabled: true },
          'aria-valid-attr-value': { enabled: true },
          'button-name': { enabled: true },
          'input-button-name': { enabled: true },
          'link-name': { enabled: true },
        },
      });

      return this.formatResults(results);
    } catch (error) {
      console.error('Document accessibility scan failed:', error);
      throw error;
    }
  }

  /**
   * Scan for specific ARIA violations
   */
  async scanForAriaHiddenViolations(element: HTMLElement): Promise<ViolationDetail[]> {
    const axe = await this.loadAxeCore();
    
    try {
      const results = await axe.run(element, {
        rules: {
          'aria-hidden-focus': { enabled: true },
        },
      });

      return this.formatViolations(results.violations);
    } catch (error) {
      console.error('ARIA hidden scan failed:', error);
      return [];
    }
  }

  /**
   * Generate a detailed violation report
   */
  generateReport(report: ViolationReport): string {
    const lines: string[] = [];
    
    lines.push('='.repeat(80));
    lines.push('ACCESSIBILITY VIOLATION REPORT');
    lines.push('='.repeat(80));
    lines.push('');
    lines.push(`Generated: ${report.timestamp.toISOString()}`);
    lines.push(`Total Violations: ${report.totalViolations}`);
    lines.push('');
    lines.push('Severity Breakdown:');
    lines.push(`  Critical: ${report.criticalCount}`);
    lines.push(`  Serious:  ${report.seriousCount}`);
    lines.push(`  Moderate: ${report.moderateCount}`);
    lines.push(`  Minor:    ${report.minorCount}`);
    lines.push('');
    lines.push('='.repeat(80));
    lines.push('');

    report.violations.forEach((violation, index) => {
      lines.push(`${index + 1}. ${violation.description}`);
      lines.push(`   Impact: ${violation.impact.toUpperCase()}`);
      lines.push(`   Rule ID: ${violation.id}`);
      lines.push(`   Help: ${violation.help}`);
      lines.push(`   More info: ${violation.helpUrl}`);
      lines.push(`   Tags: ${violation.tags.join(', ')}`);
      lines.push('');
      lines.push(`   Affected Elements (${violation.nodes.length}):`);
      
      violation.nodes.forEach((node, nodeIndex) => {
        lines.push(`   ${nodeIndex + 1}. Target: ${node.target.join(' > ')}`);
        lines.push(`      HTML: ${node.html.substring(0, 100)}${node.html.length > 100 ? '...' : ''}`);
        lines.push(`      Issue: ${node.failureSummary}`);
        lines.push('');
      });
      
      lines.push('-'.repeat(80));
      lines.push('');
    });

    lines.push('='.repeat(80));
    lines.push('END OF REPORT');
    lines.push('='.repeat(80));

    return lines.join('\n');
  }

  /**
   * Export report to JSON
   */
  exportReportJSON(report: ViolationReport): string {
    return JSON.stringify(report, null, 2);
  }

  /**
   * Export report to CSV
   */
  exportReportCSV(report: ViolationReport): string {
    const lines: string[] = [];
    
    // Header
    lines.push('Rule ID,Impact,Description,Target,HTML,Failure Summary');
    
    // Data rows
    report.violations.forEach((violation) => {
      violation.nodes.forEach((node) => {
        const row = [
          violation.id,
          violation.impact,
          this.escapeCSV(violation.description),
          this.escapeCSV(node.target.join(' > ')),
          this.escapeCSV(node.html),
          this.escapeCSV(node.failureSummary),
        ];
        lines.push(row.join(','));
      });
    });

    return lines.join('\n');
  }

  /**
   * Load axe-core dynamically
   */
  private async loadAxeCore(): Promise<any> {
    if (typeof window === 'undefined') {
      // Server-side: use require
      return require('axe-core');
    } else {
      // Client-side: use dynamic import
      const axeModule = await import('axe-core');
      return axeModule.default || axeModule;
    }
  }

  /**
   * Format axe-core results into our report format
   */
  private formatResults(results: AxeResults): ViolationReport {
    const violations = this.formatViolations(results.violations);
    
    const criticalCount = violations.filter(v => v.impact === 'critical').length;
    const seriousCount = violations.filter(v => v.impact === 'serious').length;
    const moderateCount = violations.filter(v => v.impact === 'moderate').length;
    const minorCount = violations.filter(v => v.impact === 'minor').length;

    return {
      timestamp: new Date(),
      totalViolations: violations.length,
      criticalCount,
      seriousCount,
      moderateCount,
      minorCount,
      violations,
      summary: this.generateSummary(violations.length, criticalCount, seriousCount),
    };
  }

  /**
   * Format violations from axe-core results
   */
  private formatViolations(violations: Result[]): ViolationDetail[] {
    return violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact as 'critical' | 'serious' | 'moderate' | 'minor',
      description: violation.description,
      help: violation.help,
      helpUrl: violation.helpUrl,
      tags: violation.tags,
      nodes: violation.nodes.map((node: NodeResult) => ({
        html: node.html,
        target: node.target,
        failureSummary: node.failureSummary || 'No failure summary available',
      })),
    }));
  }

  /**
   * Generate a summary message
   */
  private generateSummary(total: number, critical: number, serious: number): string {
    if (total === 0) {
      return 'No accessibility violations found!';
    }

    const parts: string[] = [];
    if (critical > 0) {
      parts.push(`${critical} critical`);
    }
    if (serious > 0) {
      parts.push(`${serious} serious`);
    }

    return `Found ${total} violation${total > 1 ? 's' : ''}: ${parts.join(', ')}`;
  }

  /**
   * Escape CSV values
   */
  private escapeCSV(value: string): string {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }
}

/**
 * Create a singleton instance
 */
export const accessibilityScanner = new AccessibilityScanner();
