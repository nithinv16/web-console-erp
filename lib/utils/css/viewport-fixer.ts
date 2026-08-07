/**
 * Viewport Configuration Fixer
 * 
 * Provides utilities for creating accessible viewport configurations
 * that comply with WCAG 2.1 Success Criterion 1.4.4 (Resize text)
 */

export interface ViewportConfig {
  width: string;
  initialScale: number;
  maximumScale?: number;
  minimumScale?: number;
  userScalable?: boolean;
}

export class ViewportFixer {
  /**
   * Remove maximumScale to support accessibility zoom
   * WCAG 2.1 requires users to be able to zoom up to 200%
   */
  static removeMaximumScale(config: ViewportConfig): ViewportConfig {
    const { maximumScale, ...rest } = config;
    
    return {
      ...rest,
      // Explicitly remove maximumScale to allow unlimited zoom
      // This ensures compliance with WCAG 2.1 SC 1.4.4
    };
  }

  /**
   * Ensure viewport configuration supports accessibility zoom
   */
  static ensureAccessibleZoom(config: ViewportConfig): ViewportConfig {
    return {
      ...config,
      // Remove any maximum scale restrictions
      maximumScale: undefined,
      // Ensure user can scale (default is true, but make it explicit)
      userScalable: config.userScalable !== false,
    };
  }

  /**
   * Create a WCAG-compliant viewport configuration
   */
  static createAccessibleViewport(
    width: string = 'device-width',
    initialScale: number = 1
  ): ViewportConfig {
    return {
      width,
      initialScale,
      // No maximumScale - allow users to zoom freely
      // No minimumScale restriction
      // userScalable defaults to true
    };
  }

  /**
   * Validate viewport configuration for accessibility
   */
  static validateAccessibility(config: ViewportConfig): {
    isValid: boolean;
    issues: string[];
  } {
    const issues: string[] = [];

    // Check for maximum scale restrictions
    if (config.maximumScale !== undefined && config.maximumScale < 2) {
      issues.push(
        `maximumScale is set to ${config.maximumScale}, which prevents users from zooming to 200% (WCAG 2.1 SC 1.4.4 violation)`
      );
    }

    // Check if user scaling is disabled
    if (config.userScalable === false) {
      issues.push(
        'userScalable is set to false, which prevents users from zooming (WCAG 2.1 SC 1.4.4 violation)'
      );
    }

    // Check for minimum scale restrictions
    if (config.minimumScale !== undefined && config.minimumScale > 1) {
      issues.push(
        `minimumScale is set to ${config.minimumScale}, which may cause accessibility issues`
      );
    }

    return {
      isValid: issues.length === 0,
      issues,
    };
  }

  /**
   * Get viewport meta tag content string
   */
  static getMetaContent(config: ViewportConfig): string {
    const parts: string[] = [];

    if (config.width) {
      parts.push(`width=${config.width}`);
    }

    if (config.initialScale !== undefined) {
      parts.push(`initial-scale=${config.initialScale}`);
    }

    if (config.minimumScale !== undefined) {
      parts.push(`minimum-scale=${config.minimumScale}`);
    }

    // Only include maximumScale if explicitly set (not recommended for accessibility)
    if (config.maximumScale !== undefined) {
      parts.push(`maximum-scale=${config.maximumScale}`);
    }

    if (config.userScalable !== undefined) {
      parts.push(`user-scalable=${config.userScalable ? 'yes' : 'no'}`);
    }

    return parts.join(', ');
  }
}

export default ViewportFixer;
