/**
 * Inline Style Extractor
 * 
 * Utility to extract inline styles from components and convert them to CSS modules.
 * Automates the refactoring process from inline styles to external CSS.
 */

import * as fs from 'fs';
import * as path from 'path';

export interface InlineStyle {
  property: string;
  value: string;
}

export interface StyleExtractionResult {
  className: string;
  cssContent: string;
  updatedJSX: string;
}

export class InlineStyleExtractor {
  /**
   * Extract inline styles from JSX and generate CSS module
   */
  extractFromJSX(jsxCode: string, componentName: string): StyleExtractionResult[] {
    const results: StyleExtractionResult[] = [];
    let updatedCode = jsxCode;
    let styleCounter = 1;

    // Pattern to match style={{ ... }}
    const stylePattern = /style=\{\{([^}]+)\}\}/g;
    let match;

    while ((match = stylePattern.exec(jsxCode)) !== null) {
      const styleContent = match[1].trim();
      const styles = this.parseStyleObject(styleContent);
      
      if (styles.length > 0) {
        const className = `${this.camelToKebab(componentName)}Style${styleCounter}`;
        const cssContent = this.generateCSSFromStyles(className, styles);
        
        // Replace inline style with className
        const originalStyle = match[0];
        const replacement = `className={styles.${className}}`;
        updatedCode = updatedCode.replace(originalStyle, replacement);
        
        results.push({
          className,
          cssContent,
          updatedJSX: updatedCode,
        });
        
        styleCounter++;
      }
    }

    return results;
  }

  /**
   * Parse style object string into individual styles
   */
  private parseStyleObject(styleString: string): InlineStyle[] {
    const styles: InlineStyle[] = [];
    
    // Split by comma, but not within quotes or parentheses
    const properties = this.smartSplit(styleString, ',');
    
    for (const prop of properties) {
      const colonIndex = prop.indexOf(':');
      if (colonIndex === -1) continue;
      
      const property = prop.substring(0, colonIndex).trim();
      const value = prop.substring(colonIndex + 1).trim();
      
      // Remove quotes if present
      const cleanValue = value.replace(/^['"]|['"]$/g, '');
      
      styles.push({
        property: this.camelToKebab(property),
        value: cleanValue,
      });
    }
    
    return styles;
  }

  /**
   * Smart split that respects quotes and parentheses
   */
  private smartSplit(str: string, delimiter: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    let quoteChar = '';
    let parenDepth = 0;
    
    for (let i = 0; i < str.length; i++) {
      const char = str[i];
      
      if ((char === '"' || char === "'") && str[i - 1] !== '\\') {
        if (!inQuotes) {
          inQuotes = true;
          quoteChar = char;
        } else if (char === quoteChar) {
          inQuotes = false;
        }
      }
      
      if (!inQuotes) {
        if (char === '(') parenDepth++;
        if (char === ')') parenDepth--;
      }
      
      if (char === delimiter && !inQuotes && parenDepth === 0) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    
    if (current.trim()) {
      result.push(current.trim());
    }
    
    return result;
  }

  /**
   * Generate CSS content from styles
   */
  private generateCSSFromStyles(className: string, styles: InlineStyle[]): string {
    let css = `.${className} {\n`;
    
    for (const style of styles) {
      css += `  ${style.property}: ${style.value};\n`;
    }
    
    css += '}\n';
    
    return css;
  }

  /**
   * Convert camelCase to kebab-case
   */
  private camelToKebab(str: string): string {
    return str.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  }

  /**
   * Create CSS module file for a component
   */
  async createCSSModule(
    componentPath: string,
    cssContent: string
  ): Promise<string> {
    const dir = path.dirname(componentPath);
    const baseName = path.basename(componentPath, path.extname(componentPath));
    const cssPath = path.join(dir, `${baseName}.module.css`);
    
    // Check if CSS module already exists
    if (fs.existsSync(cssPath)) {
      // Append to existing file
      const existing = await fs.promises.readFile(cssPath, 'utf-8');
      await fs.promises.writeFile(cssPath, existing + '\n' + cssContent);
    } else {
      // Create new file
      await fs.promises.writeFile(cssPath, cssContent);
    }
    
    return cssPath;
  }

  /**
   * Update component file with CSS module import
   */
  async updateComponentWithImport(
    componentPath: string,
    cssModulePath: string
  ): Promise<void> {
    const content = await fs.promises.readFile(componentPath, 'utf-8');
    const cssFileName = path.basename(cssModulePath);
    
    // Check if import already exists
    if (content.includes(`from './${cssFileName}'`)) {
      return;
    }
    
    // Add import at the top (after other imports)
    const importStatement = `import styles from './${cssFileName}';\n`;
    
    // Find the last import statement
    const lines = content.split('\n');
    let lastImportIndex = -1;
    
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim().startsWith('import ')) {
        lastImportIndex = i;
      }
    }
    
    if (lastImportIndex >= 0) {
      lines.splice(lastImportIndex + 1, 0, importStatement);
    } else {
      // No imports found, add at the beginning
      lines.unshift(importStatement);
    }
    
    await fs.promises.writeFile(componentPath, lines.join('\n'));
  }

  /**
   * Process a component file: extract styles and create CSS module
   */
  async processComponentFile(componentPath: string): Promise<{
    cssModulePath: string;
    extractedStyles: number;
  }> {
    const content = await fs.promises.readFile(componentPath, 'utf-8');
    const componentName = path.basename(componentPath, path.extname(componentPath));
    
    const results = this.extractFromJSX(content, componentName);
    
    if (results.length === 0) {
      return { cssModulePath: '', extractedStyles: 0 };
    }
    
    // Combine all CSS content
    const allCSS = results.map(r => r.cssContent).join('\n');
    
    // Create CSS module
    const cssModulePath = await this.createCSSModule(componentPath, allCSS);
    
    // Update component with import
    await this.updateComponentWithImport(componentPath, cssModulePath);
    
    // Update component with new JSX (use the last result which has all replacements)
    const finalJSX = results[results.length - 1].updatedJSX;
    await fs.promises.writeFile(componentPath, finalJSX);
    
    return {
      cssModulePath,
      extractedStyles: results.length,
    };
  }

  /**
   * Batch process multiple component files
   */
  async processMultipleFiles(filePaths: string[]): Promise<Map<string, number>> {
    const results = new Map<string, number>();
    
    for (const filePath of filePaths) {
      try {
        const result = await this.processComponentFile(filePath);
        results.set(filePath, result.extractedStyles);
      } catch (error) {
        console.error(`Error processing ${filePath}:`, error);
        results.set(filePath, 0);
      }
    }
    
    return results;
  }
}

// Export singleton instance
export const inlineStyleExtractor = new InlineStyleExtractor();
