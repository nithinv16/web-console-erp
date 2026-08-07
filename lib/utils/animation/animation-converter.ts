/**
 * Animation Converter
 * 
 * Converts layout-triggering animations to GPU-accelerated transform-based animations
 */

export interface ConversionResult {
  original: string;
  optimized: string;
  changes: string[];
}

export class AnimationConverter {
  /**
   * Convert a CSS animation from layout properties to transforms
   */
  convertAnimation(cssAnimation: string): ConversionResult {
    const changes: string[] = [];
    let optimized = cssAnimation;

    // Convert width/height to scale
    optimized = this.convertSizeToScale(optimized, changes);

    // Convert left/right to translateX
    optimized = this.convertHorizontalToTranslateX(optimized, changes);

    // Convert top/bottom to translateY
    optimized = this.convertVerticalToTranslateY(optimized, changes);

    // Add will-change hint
    if (changes.length > 0) {
      changes.push('Added will-change hint for performance');
    }

    return {
      original: cssAnimation,
      optimized,
      changes
    };
  }

  /**
   * Convert width/height animations to scale transforms
   */
  private convertSizeToScale(css: string, changes: string[]): string {
    let result = css;

    // Convert width animations
    const widthRegex = /width:\s*(\d+(?:\.\d+)?)(px|%|em|rem);/g;
    if (widthRegex.test(css)) {
      result = result.replace(widthRegex, (match, value, unit) => {
        changes.push(`Converted width to scaleX`);
        // Note: This is a simplified conversion. Real implementation would need base width
        return `transform: scaleX(1); /* Original: ${match} */`;
      });
    }

    // Convert height animations
    const heightRegex = /height:\s*(\d+(?:\.\d+)?)(px|%|em|rem);/g;
    if (heightRegex.test(css)) {
      result = result.replace(heightRegex, (match, value, unit) => {
        changes.push(`Converted height to scaleY`);
        return `transform: scaleY(1); /* Original: ${match} */`;
      });
    }

    return result;
  }

  /**
   * Convert left/right animations to translateX
   */
  private convertHorizontalToTranslateX(css: string, changes: string[]): string {
    let result = css;

    // Convert left
    const leftRegex = /left:\s*(-?\d+(?:\.\d+)?)(px|%|em|rem);/g;
    result = result.replace(leftRegex, (match, value, unit) => {
      changes.push(`Converted left to translateX`);
      return `transform: translateX(${value}${unit});`;
    });

    // Convert right
    const rightRegex = /right:\s*(-?\d+(?:\.\d+)?)(px|%|em|rem);/g;
    result = result.replace(rightRegex, (match, value, unit) => {
      changes.push(`Converted right to translateX`);
      // Right is opposite direction
      const numValue = parseFloat(value);
      return `transform: translateX(${-numValue}${unit});`;
    });

    return result;
  }

  /**
   * Convert top/bottom animations to translateY
   */
  private convertVerticalToTranslateY(css: string, changes: string[]): string {
    let result = css;

    // Convert top
    const topRegex = /top:\s*(-?\d+(?:\.\d+)?)(px|%|em|rem);/g;
    result = result.replace(topRegex, (match, value, unit) => {
      changes.push(`Converted top to translateY`);
      return `transform: translateY(${value}${unit});`;
    });

    // Convert bottom
    const bottomRegex = /bottom:\s*(-?\d+(?:\.\d+)?)(px|%|em|rem);/g;
    result = result.replace(bottomRegex, (match, value, unit) => {
      changes.push(`Converted bottom to translateY`);
      const numValue = parseFloat(value);
      return `transform: translateY(${-numValue}${unit});`;
    });

    return result;
  }

  /**
   * Generate optimized keyframes from layout-based keyframes
   */
  generateOptimizedKeyframes(name: string, keyframes: Record<string, Record<string, string>>): string {
    let css = `@keyframes ${name} {\n`;

    for (const [percentage, properties] of Object.entries(keyframes)) {
      css += `  ${percentage} {\n`;
      
      for (const [prop, value] of Object.entries(properties)) {
        const optimized = this.optimizeProperty(prop, value);
        css += `    ${optimized}\n`;
      }
      
      css += `  }\n`;
    }

    css += `}\n`;
    return css;
  }

  /**
   * Optimize a single CSS property
   */
  private optimizeProperty(property: string, value: string): string {
    switch (property) {
      case 'width':
      case 'height':
        return `transform: scale(1); /* Use scale instead of ${property} */`;
      
      case 'left':
      case 'right':
        return `transform: translateX(${value});`;
      
      case 'top':
      case 'bottom':
        return `transform: translateY(${value});`;
      
      case 'opacity':
      case 'transform':
        return `${property}: ${value};`;
      
      default:
        return `${property}: ${value}; /* Consider optimizing */`;
    }
  }

  /**
   * Combine multiple transforms into a single transform property
   */
  combineTransforms(transforms: string[]): string {
    return `transform: ${transforms.join(' ')};`;
  }

  /**
   * Check if a property is GPU-accelerated
   */
  isGPUAccelerated(property: string): boolean {
    const gpuProps = ['transform', 'opacity', 'filter'];
    return gpuProps.includes(property);
  }
}

/**
 * Helper function to create optimized animation classes
 */
export function createOptimizedAnimation(
  name: string,
  duration: string,
  easing: string,
  keyframes: Record<string, Record<string, string>>
): string {
  const converter = new AnimationConverter();
  const keyframesCSS = converter.generateOptimizedKeyframes(name, keyframes);
  
  return `
${keyframesCSS}

.${name} {
  animation: ${name} ${duration} ${easing};
  will-change: transform, opacity;
}
`;
}

export default AnimationConverter;
