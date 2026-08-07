# Animation Performance Optimization

This module provides GPU-accelerated animations and performance optimization utilities for the ERP application.

## Overview

All animations in this module are optimized for 60fps performance by:
- Using only `transform` and `opacity` properties (GPU-accelerated)
- Avoiding layout-triggering properties (width, height, left, right, top, bottom)
- Managing `will-change` hints intelligently
- Supporting reduced motion preferences

## Components

### 1. Animation Auditor (`animation-auditor.ts`)

Scans CSS files and components for performance issues in animations.

```typescript
import { AnimationAuditor, auditAnimations } from '@/lib/utils/animation/animation-auditor';

// Audit a single CSS file
const auditor = new AnimationAuditor();
const issues = auditor.auditCSS(cssContent, 'styles.css');

// Audit multiple files
const results = await auditAnimations([
  { path: 'file1.css', content: css1 },
  { path: 'file2.css', content: css2 }
]);

console.log(`Found ${results.needsOptimization} animations needing optimization`);
```

### 2. Animation Converter (`animation-converter.ts`)

Converts layout-based animations to GPU-accelerated transforms.

```typescript
import { AnimationConverter, createOptimizedAnimation } from '@/lib/utils/animation/animation-converter';

const converter = new AnimationConverter();

// Convert existing animation
const result = converter.convertAnimation(cssString);
console.log('Optimized:', result.optimized);
console.log('Changes:', result.changes);

// Create new optimized animation
const css = createOptimizedAnimation('slideIn', '0.3s', 'ease-out', {
  '0%': { transform: 'translateX(-100%)', opacity: '0' },
  '100%': { transform: 'translateX(0)', opacity: '1' }
});
```

### 3. Performance Optimizer (`performance-optimizer.ts`)

Manages `will-change` hints for optimal performance.

```typescript
import { PerformanceOptimizer, getPerformanceOptimizer } from '@/lib/utils/animation/performance-optimizer';

const optimizer = getPerformanceOptimizer();

// Add will-change before animation
optimizer.prepareAnimation(element, ['transform', 'opacity']);

// Remove will-change after animation
optimizer.completeAnimation(element);

// Optimize for specific animation type
optimizer.optimizeForAnimation(element, 'slide');
```

### 4. React Hook (`useAnimationOptimization`)

React hook for easy animation optimization in components.

```typescript
import { useAnimationOptimization } from '@/lib/utils/animation/performance-optimizer';

function MyComponent() {
  const { prepare, complete, optimize } = useAnimationOptimization();
  const elementRef = useRef<HTMLDivElement>(null);

  const handleAnimate = () => {
    // Prepare element for animation
    prepare(elementRef.current, ['transform', 'opacity']);
    
    // Perform animation
    // ...
    
    // Cleanup after animation
    complete(elementRef.current);
  };

  return <div ref={elementRef}>Content</div>;
}
```

## CSS Animation Module

The `styles/animations.module.css` file provides pre-built, optimized animation classes.

### Available Animations

#### Fade Animations
- `fadeIn` / `fadeOut` - Standard fade (0.3s)
- `fadeInSlow` / `fadeOutSlow` - Slow fade (0.6s)
- `fadeInFast` - Fast fade (0.15s)

#### Slide Animations
- `slideInLeft` / `slideOutLeft`
- `slideInRight` / `slideOutRight`
- `slideInUp` / `slideInDown`

#### Scale Animations
- `scaleIn` / `scaleOut`
- `scaleUp` / `scaleDown`

#### Rotate Animations
- `rotateIn` / `rotateOut`
- `spin` / `spinSlow` / `spinFast`

#### Bounce Animations
- `bounce`
- `bounceIn`

#### Pulse Animations
- `pulse`
- `pulseGlow`

#### Shake Animations
- `shake`
- `shakeVertical`

#### Flip Animations
- `flipIn` / `flipOut`

#### Zoom Animations
- `zoomIn` / `zoomOut`

### Usage Example

```tsx
import styles from '@/styles/animations.module.css';

function MyComponent() {
  return (
    <div className={styles.fadeIn}>
      This content fades in
    </div>
  );
}
```

### Utility Classes

#### Duration Modifiers
- `animationFast` - 0.15s
- `animationNormal` - 0.3s
- `animationSlow` - 0.6s
- `animationSlower` - 1s

#### Delay Modifiers
- `animationDelay100` - 0.1s delay
- `animationDelay200` - 0.2s delay
- `animationDelay300` - 0.3s delay
- `animationDelay500` - 0.5s delay

#### Iteration Modifiers
- `animationInfinite`
- `animationOnce`
- `animationTwice`

#### Fill Mode
- `animationFillForwards`
- `animationFillBackwards`
- `animationFillBoth`

### Combining Classes

```tsx
<div className={`${styles.slideInLeft} ${styles.animationSlow} ${styles.animationDelay200}`}>
  Slides in slowly with a delay
</div>
```

## Best Practices

### ✅ DO

1. **Use transform and opacity only**
   ```css
   /* Good */
   @keyframes slideIn {
     from { transform: translateX(-100%); }
     to { transform: translateX(0); }
   }
   ```

2. **Add will-change for frequently animated elements**
   ```css
   .animated-element {
     will-change: transform, opacity;
   }
   ```

3. **Remove will-change after animation**
   ```javascript
   element.addEventListener('animationend', () => {
     element.style.willChange = 'auto';
   });
   ```

4. **Respect reduced motion preferences**
   ```css
   @media (prefers-reduced-motion: reduce) {
     .animated {
       animation: none;
     }
   }
   ```

### ❌ DON'T

1. **Don't animate layout properties**
   ```css
   /* Bad - triggers layout */
   @keyframes bad {
     from { width: 0; height: 0; }
     to { width: 100px; height: 100px; }
   }
   ```

2. **Don't use will-change on too many elements**
   ```css
   /* Bad - memory intensive */
   * {
     will-change: transform, opacity;
   }
   ```

3. **Don't animate paint-heavy properties**
   ```css
   /* Bad - expensive repaints */
   @keyframes bad {
     from { box-shadow: 0 0 0 rgba(0,0,0,0); }
     to { box-shadow: 0 10px 20px rgba(0,0,0,0.5); }
   }
   ```

## Performance Monitoring

Measure animation performance:

```typescript
import { measureAnimationPerformance } from '@/lib/utils/animation/performance-optimizer';

const metrics = await measureAnimationPerformance(() => {
  // Trigger your animation
  element.classList.add('animate');
}, 1000);

console.log(`FPS: ${metrics.fps}`);
console.log(`Dropped frames: ${metrics.droppedFrames}`);
console.log(`Average frame time: ${metrics.averageFrameTime}ms`);
```

## Browser Support

All animations are tested and work in:
- Chrome/Edge 90+
- Firefox 88+
- Safari 14+
- Mobile browsers (iOS Safari, Chrome Mobile)

## Accessibility

All animations respect the `prefers-reduced-motion` media query:

```css
@media (prefers-reduced-motion: reduce) {
  .animated {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
  }
}
```

## Migration Guide

### Converting Existing Animations

If you have existing animations using layout properties:

**Before:**
```css
@keyframes slideIn {
  from {
    left: -100px;
    width: 0;
  }
  to {
    left: 0;
    width: 200px;
  }
}
```

**After:**
```css
@keyframes slideIn {
  from {
    transform: translateX(-100px) scaleX(0);
  }
  to {
    transform: translateX(0) scaleX(1);
  }
}

.slide-in {
  animation: slideIn 0.3s ease-out;
  will-change: transform;
}
```

### Using the Converter

```typescript
import { AnimationConverter } from '@/lib/utils/animation/animation-converter';

const converter = new AnimationConverter();
const result = converter.convertAnimation(oldCSS);

// Use the optimized version
console.log(result.optimized);
```

## Testing

Run animation performance tests:

```bash
npm test -- lib/utils/animation
```

## References

- [CSS Triggers](https://csstriggers.com/) - What CSS properties trigger layout/paint/composite
- [will-change MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/will-change)
- [Rendering Performance](https://web.dev/rendering-performance/)
- [FLIP Technique](https://aerotwist.com/blog/flip-your-animations/)

## Support

For issues or questions about animation performance, please refer to:
- Design document: `.kiro/specs/accessibility-performance-fixes/design.md`
- Requirements: `.kiro/specs/accessibility-performance-fixes/requirements.md`
