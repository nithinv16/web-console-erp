/**
 * Animation Auditor
 * 
 * Scans CSS files and components for animations that use layout-triggering properties
 * and identifies performance issues.
 */

export interface AnimationIssue {
  file: string;
  animationName: string;
  problematicProperties: string[];
  line?: number;
  severity: 'high' | 'medium' | 'low';
  recommendation: string;
}

export interface AnimationAuditResult {
  totalAnimations: number;
  issues: AnimationIssue[];
  optimizedCount: number;
  needsOptimization: number;
}

/**
 * Properties that trigger layout recalculation (expensive)
 */
const LAYOUT_PROPERTIES = [
  'width', 'height', 'top', 'bottom', 'left', 'right',
  'margin', 'padding', 'border', 'font-size',
  'line-height', 'position', 'display', 'float'
];

/**
 * Properties that trigger paint (moderate cost)
 */
const PAINT_PROPERTIES = [
  'color', 'background', 'background-color', 'background-image',
  'border-color', 'border-style', 'box-shadow', 'text-shadow',
  'outline', 'visibility'
];

/**
 * GPU-accelerated properties (optimal)
 */
const OPTIMIZED_PROPERTIES = ['transform', 'opacity', 'filter'];

export class AnimationAuditor {
  private issues: AnimationIssue[] = [];

  /**
   * Audit a CSS string for animation performance issues
   */
  auditCSS(cssContent: string, filename: string): AnimationIssue[] {
    const issues: AnimationIssue[] = [];
    
    // Find @keyframes blocks
    const keyframesRegex = /@keyframes\s+([^\s{]+)\s*{([^}]+)}/g;
    let match;

    while ((match = keyframesRegex.exec(cssContent)) !== null) {
      const animationName = match[1];
      const keyframesBody = match[2];
      
      const problematicProps = this.findProblematicProperties(keyframesBody);
      
      if (problematicProps.length > 0) {
        issues.push({
          file: filename,
          animationName,
          problematicProperties: problematicProps,
          severity: this.calculateSeverity(problematicProps),
          recommendation: this.generateRecommendation(problematicProps)
        });
      }
    }

    // Check for transition properties
    const transitionRegex = /transition:\s*([^;]+);/g;
    while ((match = transitionRegex.exec(cssContent)) !== null) {
      const transitionValue = match[1];
      const problematicProps = this.findProblematicPropertiesInTransition(transitionValue);
      
      if (problematicProps.length > 0) {
        issues.push({
          file: filename,
          animationName: 'transition',
          problematicProperties: problematicProps,
          severity: this.calculateSeverity(problematicProps),
          recommendation: this.generateRecommendation(problematicProps)
        });
      }
    }

    return issues;
  }

  /**
   * Find properties that trigger layout or paint
   */
  private findProblematicProperties(cssBlock: string): string[] {
    const problematic: string[] = [];
    
    LAYOUT_PROPERTIES.forEach(prop => {
      const regex = new RegExp(`\\b${prop}\\s*:`, 'i');
      if (regex.test(cssBlock)) {
        problematic.push(prop);
      }
    });

    PAINT_PROPERTIES.forEach(prop => {
      const regex = new RegExp(`\\b${prop}\\s*:`, 'i');
      if (regex.test(cssBlock)) {
        problematic.push(prop);
      }
    });

    return problematic;
  }

  /**
   * Find problematic properties in transition declarations
   */
  private findProblematicPropertiesInTransition(transitionValue: string): string[] {
    const problematic: string[] = [];
    
    LAYOUT_PROPERTIES.forEach(prop => {
      if (transitionValue.includes(prop)) {
        problematic.push(prop);
      }
    });

    PAINT_PROPERTIES.forEach(prop => {
      if (transitionValue.includes(prop)) {
        problematic.push(prop);
      }
    });

    return problematic;
  }

  /**
   * Calculate severity based on property types
   */
  private calculateSeverity(properties: string[]): 'high' | 'medium' | 'low' {
    const hasLayoutProps = properties.some(prop => LAYOUT_PROPERTIES.includes(prop));
    const hasPaintProps = properties.some(prop => PAINT_PROPERTIES.includes(prop));

    if (hasLayoutProps) return 'high';
    if (hasPaintProps) return 'medium';
    return 'low';
  }

  /**
   * Generate optimization recommendation
   */
  private generateRecommendation(properties: string[]): string {
    const recommendations: string[] = [];

    if (properties.includes('width') || properties.includes('height')) {
      recommendations.push('Use transform: scale() instead of width/height');
    }

    if (properties.includes('left') || properties.includes('right')) {
      recommendations.push('Use transform: translateX() instead of left/right');
    }

    if (properties.includes('top') || properties.includes('bottom')) {
      recommendations.push('Use transform: translateY() instead of top/bottom');
    }

    if (properties.some(p => PAINT_PROPERTIES.includes(p))) {
      recommendations.push('Consider using opacity for fade effects');
    }

    recommendations.push('Add will-change: transform, opacity for frequently animated elements');

    return recommendations.join('. ');
  }

  /**
   * Generate a full audit report
   */
  generateReport(issues: AnimationIssue[]): AnimationAuditResult {
    const highSeverity = issues.filter(i => i.severity === 'high').length;
    const mediumSeverity = issues.filter(i => i.severity === 'medium').length;

    return {
      totalAnimations: issues.length,
      issues,
      optimizedCount: 0,
      needsOptimization: issues.length
    };
  }

  /**
   * Check if a property is GPU-accelerated
   */
  isOptimized(property: string): boolean {
    return OPTIMIZED_PROPERTIES.includes(property);
  }

  /**
   * Get alternative for a layout property
   */
  getOptimizedAlternative(property: string): string {
    const alternatives: Record<string, string> = {
      'width': 'transform: scaleX()',
      'height': 'transform: scaleY()',
      'left': 'transform: translateX()',
      'right': 'transform: translateX()',
      'top': 'transform: translateY()',
      'bottom': 'transform: translateY()',
      'margin-left': 'transform: translateX()',
      'margin-right': 'transform: translateX()',
      'margin-top': 'transform: translateY()',
      'margin-bottom': 'transform: translateY()'
    };

    return alternatives[property] || 'Use transform or opacity';
  }
}

/**
 * Scan multiple CSS files for animation issues
 */
export async function auditAnimations(cssFiles: Array<{ path: string; content: string }>): Promise<AnimationAuditResult> {
  const auditor = new AnimationAuditor();
  const allIssues: AnimationIssue[] = [];

  for (const file of cssFiles) {
    const issues = auditor.auditCSS(file.content, file.path);
    allIssues.push(...issues);
  }

  return auditor.generateReport(allIssues);
}

/**
 * Export for use in build scripts
 */
export default AnimationAuditor;
