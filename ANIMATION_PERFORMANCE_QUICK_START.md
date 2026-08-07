# Animation Performance Optimization - Quick Start Guide

This guide helps you quickly implement GPU-accelerated animations in the ERP application.

## 🚀 Quick Start

### 1. Use Pre-built Animation Classes

The easiest way to add animations is using the pre-built CSS classes:

```tsx
import styles from '@/styles/animations.module.css';

function MyComponent() {
  return (
    <div className={styles.fadeIn}>
      This content fades in smoothly
    </div>
  );
}
```

### 2. Available Animation Classes

#### Fade Effects
```tsx
<div className={styles.fadeIn}>Fade in</div>
<div className={styles.fadeOut}>Fade out</div>
<div className={styles.fadeInSlow}>Slow fade in</div>
```

#### Slide Effects
```tsx
<div className={styles.slideInLeft}>Slide from left</div>
<div className={styles.slideInRight}>Slide from right</div>
<div className={styles.slideInUp}>Slide from bottom</div>
<div className={styles.slideInDown}>Slide from top</div>
```

#### Scale Effects
```tsx
<div className={styles.scaleIn}>Scale in</div>
<div className={styles.scaleUp}>Scale up</div>
<div className={styles.zoomIn}>Zoom in</div>
```

#### Rotate Effects
```tsx
<div className={styles.rotateIn}>Rotate in</div>
<div className={styles.spin}>Spinning loader</div>
```

### 3. Combine with Modifiers

```tsx
<div className={`${styles.slideInLeft} ${styles.animationSlow} ${styles.animationDelay200}`}>
  Slides in slowly with a 200ms delay
</div>
```

## 🎯 Common Use Cases

### Modal/Dialog Entrance

```tsx
import styles from '@/styles/animations.module.css';

function Modal({ isOpen, children }) {
  if (!isOpen) return null;
  
  return (
    <div className={styles.fadeIn}>
      <div className={`${styles.scaleUp} ${styles.animationFast}`}>
        {children}
      </div>
    </div>
  );
}
```

### Loading Spinner

```tsx
import styles from '@/styles/animations.module.css';

function LoadingSpinner() {
  return (
    <div className={styles.spin}>
      <svg>...</svg>
    </div>
  );
}
```

### Notification Toast

```tsx
import styles from '@/styles/animations.module.css';

function Toast({ message }) {
  return (
    <div className={`${styles.slideInRight} ${styles.animationFast}`}>
      {message}
    </div>
  );
}
```

### Button Hover Effect

```tsx
import styles from '@/styles/animations.module.css';

function Button({ children }) {
  return (
    <button className={styles.pulse}>
      {children}
    </button>
  );
}
```

## 🔧 Advanced Usage

### Using the Performance Optimizer

For dynamic animations, use the performance optimizer:

```tsx
import { useAnimationOptimization } from '@/lib/utils/animation';
import { useRef } from 'react';

function AnimatedComponent() {
  const { prepare, complete } = useAnimationOptimization();
  const elementRef = useRef<HTMLDivElement>(null);

  const handleClick = () => {
    const element = elementRef.current;
    if (!element) return;

    // Prepare for animation
    prepare(element, ['transform', 'opacity']);

    // Add animation class
    element.classList.add('my-animation');

    // Cleanup after animation
    element.addEventListener('animationend', () => {
      complete(element);
    }, { once: true });
  };

  return (
    <div ref={elementRef} onClick={handleClick}>
      Click to animate
    </div>
  );
}
```

### Creating Custom Animations

If you need a custom animation, follow this pattern:

```css
/* styles/custom-animations.module.css */

@keyframes customSlide {
  from {
    transform: translateX(-50px) scale(0.8);
    opacity: 0;
  }
  to {
    transform: translateX(0) scale(1);
    opacity: 1;
  }
}

.customSlide {
  animation: customSlide 0.4s ease-out;
  will-change: transform, opacity;
}

/* Remove will-change after animation */
.customSlide:not(:hover):not(:focus) {
  will-change: auto;
}
```

**Important Rules:**
- ✅ Only animate `transform` and `opacity`
- ✅ Add `will-change` for the animated properties
- ✅ Remove `will-change` after animation completes
- ❌ Never animate `width`, `height`, `left`, `right`, `top`, `bottom`

### Programmatic Animation

```tsx
import { applyOptimizedAnimation } from '@/lib/utils/animation';

function MyComponent() {
  const elementRef = useRef<HTMLDivElement>(null);

  const animate = () => {
    if (elementRef.current) {
      applyOptimizedAnimation(
        elementRef.current,
        'fadeIn',
        () => console.log('Animation complete!')
      );
    }
  };

  return <div ref={elementRef}>Content</div>;
}
```

## 📊 Performance Monitoring

Check animation performance in development:

```tsx
import { measureAnimationPerformance } from '@/lib/utils/animation';

async function testAnimation() {
  const metrics = await measureAnimationPerformance(() => {
    // Trigger your animation
    element.classList.add('animate');
  }, 1000);

  console.log(`FPS: ${metrics.fps}`);
  console.log(`Dropped frames: ${metrics.droppedFrames}`);
  
  if (metrics.fps < 55) {
    console.warn('Animation performance is below 60fps!');
  }
}
```

## ♿ Accessibility

All animations automatically respect user preferences:

```tsx
import { prefersReducedMotion, getSafeAnimationDuration } from '@/lib/utils/animation';

function MyComponent() {
  const duration = getSafeAnimationDuration(300); // Returns 0.01 if user prefers reduced motion
  
  return (
    <div style={{ animationDuration: `${duration}ms` }}>
      Content
    </div>
  );
}
```

## 🐛 Troubleshooting

### Animation is janky or stuttering

**Problem:** Animation drops below 60fps

**Solution:**
1. Check if you're animating layout properties (width, height, etc.)
2. Use the animation auditor to find issues:

```tsx
import { AnimationAuditor } from '@/lib/utils/animation';

const auditor = new AnimationAuditor();
const issues = auditor.auditCSS(cssContent, 'my-styles.css');

issues.forEach(issue => {
  console.log(`Issue in ${issue.animationName}:`, issue.recommendation);
});
```

### Too many elements with will-change

**Problem:** Browser performance degrades with many animated elements

**Solution:** The performance optimizer automatically manages this:

```tsx
import { getPerformanceOptimizer } from '@/lib/utils/animation';

const optimizer = getPerformanceOptimizer();
console.log(`Active hints: ${optimizer.getActiveHintsCount()}`);
// Automatically limited to 10 elements
```

### Animation doesn't work on mobile

**Problem:** Animation works on desktop but not mobile

**Solution:**
1. Ensure you're using transform and opacity only
2. Check for vendor prefixes (already handled in our CSS)
3. Test on actual devices, not just browser dev tools

## 📚 Next Steps

- Read the full documentation: `lib/utils/animation/README.md`
- Review animation examples: `styles/animations.module.css`
- Check the design document: `.kiro/specs/accessibility-performance-fixes/design.md`

## 🎓 Best Practices Summary

1. **Use pre-built animations** from `animations.module.css` when possible
2. **Only animate transform and opacity** for best performance
3. **Add will-change hints** but remove them after animation
4. **Respect reduced motion** preferences automatically
5. **Test on real devices** to ensure smooth 60fps performance
6. **Keep animations short** (150-400ms for most UI animations)
7. **Use easing functions** for natural motion (ease-out for entrances, ease-in for exits)

## 📞 Support

For questions or issues:
- Check the README: `lib/utils/animation/README.md`
- Review requirements: `.kiro/specs/accessibility-performance-fixes/requirements.md`
- See design document: `.kiro/specs/accessibility-performance-fixes/design.md`
