/**
 * Dynamic Style Manager
 * 
 * Manages dynamic styling using CSS custom properties (variables).
 * Replaces inline styles with CSS variables for better performance and maintainability.
 */

import { useEffect, useRef, CSSProperties } from 'react';

export interface DynamicStyle {
  [key: string]: string | number;
}

export class DynamicStyleManager {
  private static instance: DynamicStyleManager;
  private styleSheet: CSSStyleSheet | null = null;
  private variableCounter = 0;

  private constructor() {
    if (typeof window !== 'undefined') {
      this.initializeStyleSheet();
    }
  }

  static getInstance(): DynamicStyleManager {
    if (!DynamicStyleManager.instance) {
      DynamicStyleManager.instance = new DynamicStyleManager();
    }
    return DynamicStyleManager.instance;
  }

  /**
   * Initialize a dedicated stylesheet for dynamic variables
   */
  private initializeStyleSheet(): void {
    const style = document.createElement('style');
    style.setAttribute('data-dynamic-styles', 'true');
    document.head.appendChild(style);
    this.styleSheet = style.sheet as CSSStyleSheet;
  }

  /**
   * Convert style object to CSS custom properties
   */
  styleToCSSVariables(styles: DynamicStyle, prefix = 'dynamic'): {
    cssVariables: CSSProperties;
    variableNames: Record<string, string>;
  } {
    const cssVariables: Record<string, string | number> = {};
    const variableNames: Record<string, string> = {};

    Object.entries(styles).forEach(([key, value]) => {
      const varName = `--${prefix}-${this.camelToKebab(key)}`;
      cssVariables[varName] = value;
      variableNames[key] = `var(${varName})`;
    });

    return { cssVariables: cssVariables as CSSProperties, variableNames };
  }

  /**
   * Apply CSS variables to an element
   */
  applyVariablesToElement(element: HTMLElement, styles: DynamicStyle, prefix = 'dynamic'): void {
    Object.entries(styles).forEach(([key, value]) => {
      const varName = `--${prefix}-${this.camelToKebab(key)}`;
      element.style.setProperty(varName, String(value));
    });
  }

  /**
   * Remove CSS variables from an element
   */
  removeVariablesFromElement(element: HTMLElement, styles: DynamicStyle, prefix = 'dynamic'): void {
    Object.keys(styles).forEach((key) => {
      const varName = `--${prefix}-${this.camelToKebab(key)}`;
      element.style.removeProperty(varName);
    });
  }

  /**
   * Convert camelCase to kebab-case
   */
  private camelToKebab(str: string): string {
    return str.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  }

  /**
   * Generate a unique variable prefix
   */
  generateUniquePrefix(): string {
    return `dyn-${this.variableCounter++}`;
  }

  /**
   * Create a scoped CSS rule with variables
   */
  createScopedRule(selector: string, styles: DynamicStyle): void {
    if (!this.styleSheet) return;

    const cssProperties = Object.entries(styles)
      .map(([key, value]) => `${this.camelToKebab(key)}: ${value};`)
      .join(' ');

    const rule = `${selector} { ${cssProperties} }`;
    
    try {
      this.styleSheet.insertRule(rule, this.styleSheet.cssRules.length);
    } catch (error) {
      console.error('Error inserting CSS rule:', error);
    }
  }

  /**
   * Update existing CSS variables globally
   */
  updateGlobalVariables(styles: DynamicStyle, prefix = 'global'): void {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;
    Object.entries(styles).forEach(([key, value]) => {
      const varName = `--${prefix}-${this.camelToKebab(key)}`;
      root.style.setProperty(varName, String(value));
    });
  }

  /**
   * Get current value of a CSS variable
   */
  getVariableValue(varName: string, element?: HTMLElement): string {
    if (typeof window === 'undefined') return '';

    const target = element || document.documentElement;
    return getComputedStyle(target).getPropertyValue(varName).trim();
  }
}

/**
 * React Hook: useDynamicStyles
 * 
 * Hook to manage dynamic styles using CSS custom properties.
 * Replaces inline styles with CSS variables for better performance.
 */
export function useDynamicStyles(
  styles: DynamicStyle,
  prefix?: string
): CSSProperties {
  const elementRef = useRef<HTMLElement | null>(null);
  const manager = DynamicStyleManager.getInstance();
  const uniquePrefix = useRef(prefix || manager.generateUniquePrefix());

  useEffect(() => {
    if (elementRef.current) {
      manager.applyVariablesToElement(elementRef.current, styles, uniquePrefix.current);
    }

    return () => {
      if (elementRef.current) {
        manager.removeVariablesFromElement(elementRef.current, styles, uniquePrefix.current);
      }
    };
  }, [styles, manager]);

  const { cssVariables } = manager.styleToCSSVariables(styles, uniquePrefix.current);
  return cssVariables;
}

/**
 * React Hook: useThemeVariables
 * 
 * Hook to manage theme-related CSS variables.
 */
export function useThemeVariables(theme: DynamicStyle): void {
  const manager = DynamicStyleManager.getInstance();

  useEffect(() => {
    manager.updateGlobalVariables(theme, 'theme');
  }, [theme, manager]);
}

/**
 * Utility function to convert inline styles to CSS variable references
 */
export function convertToCSSVariables(
  styles: DynamicStyle,
  prefix = 'dynamic'
): { style: Record<string, string>; variables: CSSProperties } {
  const manager = DynamicStyleManager.getInstance();
  const { cssVariables, variableNames } = manager.styleToCSSVariables(styles, prefix);

  return {
    style: variableNames,
    variables: cssVariables,
  };
}

/**
 * Helper to create responsive CSS variables
 */
export function createResponsiveVariables(
  baseValue: number,
  unit = 'px',
  breakpoints?: Record<string, number>
): Record<string, string> {
  const variables: Record<string, string> = {
    base: `${baseValue}${unit}`,
  };

  if (breakpoints) {
    Object.entries(breakpoints).forEach(([key, multiplier]) => {
      variables[key] = `${baseValue * multiplier}${unit}`;
    });
  }

  return variables;
}

/**
 * Helper to interpolate between two values using CSS calc
 */
export function interpolateVariable(
  varName: string,
  min: number,
  max: number,
  minViewport = 320,
  maxViewport = 1920
): string {
  const slope = (max - min) / (maxViewport - minViewport);
  const intercept = min - slope * minViewport;
  
  return `calc(${intercept}px + ${slope * 100}vw)`;
}

// Export singleton instance
export const dynamicStyleManager = DynamicStyleManager.getInstance();
