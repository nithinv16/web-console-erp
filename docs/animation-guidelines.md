# Animation Guidelines

This guide provides comprehensive guidelines for creating performant, smooth animations in the ERP application. Follow these practices to ensure 60fps animations that don't degrade user experience.

## Table of Contents

- [Performance Fundamentals](#performance-fundamentals)
- [Transform-Based Animation Patterns](#transform-based-animation-patterns)
- [Performance Optimization Tips](#performance-optimization-tips)
- [Common Animation Patterns](#common-animation-patterns)
- [Accessibility Considerations](#accessibility-considerations)
- [Testing and Debugging](#testing-and-debugging)

## Performance Fundamentals

### The Browser Rendering Pipeline

Understanding the rendering pipeline is crucial for performant animations:

```
JavaScript → Style → Layout → Paint → Composite
```

**Goal**: Skip Layout and Paint, animate only Composite properties.

### Properties and Their Performance Impact

#### GPU-Accelerated (Composite Only) ✅

These properties are the fastest to animate:

- `transform` (translate, scale, rotate)
- `opacity`

```css
/* ✅ Best: Only triggers Composite */
.element {
  transform: translateX(100px);
  opacity: 0.5;
}
```

#### Paint-Triggering ⚠️

These properties trigger Paint but not Layout:

- `color`
- `background-color`
- `box-shadow`
- `border-color`

```css
/* ⚠️ Acceptable: Triggers Paint */
.element {
  background-color: blue;
}
```

#### Layout-Triggering ❌

These properties trigger the entire pipeline (slowest):

- `width`, `height`
- `top`, `left`, `right`, `bottom`
- `margin`, `padding`
- `border-width`
- `font-size`

```css
/* ❌ Bad: Triggers Layout */
.element {
  width: 200px;
  height: 100px;
  left: 50px;
}
```

### The Golden Rule

**Only animate `transform` and `opacity` for smooth 60fps animations.**

## Transform-Based Animation Patterns

### Pattern 1: Position Changes

Use `transform: translate()` instead of `top`/`left`/`right`/`bottom`.

```css
/* ❌ Bad: Triggers Layout */
@keyframes slideIn {
  from {
    left: -100%;
  }
  to {
    left: 0;
  }
}

.element {
  position: absolute;
  animation: slideIn 0.3s ease-out;
}

/* ✅ Good: GPU-accelerated */
@keyframes slideIn {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(0);
  }
}

.element {
  animation: slideIn 0.3s ease-out;
}
```

### Pattern 2: Size Changes

Use `transform: scale()` instead of `width`/`height`.

```css
/* ❌ Bad: Triggers Layout */
@keyframes grow {
  from {
    width: 100px;
    height: 100px;
  }
  to {
    width: 200px;
    height: 200px;
  }
}

/* ✅ Good: GPU-accelerated */
@keyframes grow {
  from {
    transform: scale(1);
  }
  to {
    transform: scale(2);
  }
}

/* ✅ Better: Set transform-origin if needed */
.element {
  transform-origin: center center;
  animation: grow 0.3s ease-out;
}
```

### Pattern 3: Fade Effects

Use `opacity` for fade animations.

```css
/* ✅ Good: GPU-accelerated */
@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.element {
  animation: fadeIn 0.3s ease-in;
}
```

### Pattern 4: Combined Animations

Combine `transform` and `opacity` for complex effects.

```css
/* ✅ Good: Slide and fade */
@keyframes slideAndFade {
  from {
    transform: translateY(20px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

.element {
  animation: slideAndFade 0.4s ease-out;
}
```

### Pattern 5: Rotation

Use `transform: rotate()` for rotation effects.

```css
/* ✅ Good: Smooth rotation */
@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.loading-spinner {
  animation: spin 1s linear infinite;
}
```

## Performance Optimization Tips

### Tip 1: Use will-change for Frequently Animated Elements

The `will-change` property hints to the browser that an element will be animated.

```css
/* ✅ Good: Hint for upcoming animation */
.animated-element {
  will-change: transform;
}

/* ✅ Good: Multiple properties */
.complex-animation {
  will-change: transform, opacity;
}

/* ❌ Bad: Too many properties */
.element {
  will-change: transform, opacity, color, background, width, height;
}

/* ❌ Bad: Applied to everything */
* {
  will-change: transform;
}
```

**Best Practice**: Add `will-change` only to elements that will actually animate, and remove it after animation completes.

```css
/* ✅ Best: Add/remove dynamically */
.element.will-animate {
  will-change: transform;
}

.element.animating {
  animation: slideIn 0.3s ease-out;
}

/* Remove will-change after animation */
.element.animation-complete {
  will-change: auto;
}
```

### Tip 2: Use transform3d for Hardware Acceleration

Force GPU acceleration by using 3D transforms:

```css
/* ✅ Good: Force GPU acceleration */
.element {
  transform: translate3d(0, 0, 0);
}

/* ✅ Good: 3D transform in animation */
@keyframes slideIn {
  from {
    transform: translate3d(-100%, 0, 0);
  }
  to {
    transform: translate3d(0, 0, 0);
  }
}
```

### Tip 3: Avoid Animating Multiple Elements Simultaneously

```css
/* ❌ Bad: Animates 100 elements at once */
.list-item {
  animation: fadeIn 0.3s ease-in;
}

/* ✅ Good: Stagger animations */
.list-item:nth-child(1) { animation-delay: 0s; }
.list-item:nth-child(2) { animation-delay: 0.05s; }
.list-item:nth-child(3) { animation-delay: 0.1s; }

/* ✅ Better: Use JavaScript for dynamic staggering */
```

```tsx
// Stagger animation with JavaScript
function StaggeredList({ items }) {
  return (
    <ul>
      {items.map((item, index) => (
        <li
          key={item.id}
          style={{
            animation: 'fadeIn 0.3s ease-in',
            animationDelay: `${index * 0.05}s`,
            animationFillMode: 'backwards',
          }}
        >
          {item.name}
        </li>
      ))}
    </ul>
  );
}
```

### Tip 4: Use CSS Containment

```css
/* ✅ Good: Isolate animation impact */
.animated-card {
  contain: layout style paint;
  will-change: transform;
}
```

### Tip 5: Optimize Animation Duration

```css
/* ✅ Good: Quick, snappy animations */
.fast-animation {
  animation-duration: 0.2s; /* 200ms */
}

/* ✅ Good: Standard animations */
.normal-animation {
  animation-duration: 0.3s; /* 300ms */
}

/* ⚠️ Acceptable: Slow, deliberate animations */
.slow-animation {
  animation-duration: 0.5s; /* 500ms */
}

/* ❌ Bad: Too slow */
.too-slow {
  animation-duration: 2s; /* Feels sluggish */
}
```

**Recommended Durations**:
- Micro-interactions: 100-200ms
- Standard transitions: 200-300ms
- Complex animations: 300-500ms
- Loading animations: 1000ms+ (infinite)

## Common Animation Patterns

### Pattern 1: Modal/Dialog Entry

```css
/* Modal backdrop fade in */
@keyframes backdropFadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.modal-backdrop {
  animation: backdropFadeIn 0.2s ease-out;
}

/* Modal content slide and fade */
@keyframes modalSlideIn {
  from {
    transform: translate3d(0, -20px, 0);
    opacity: 0;
  }
  to {
    transform: translate3d(0, 0, 0);
    opacity: 1;
  }
}

.modal-content {
  animation: modalSlideIn 0.3s ease-out;
}
```

### Pattern 2: Dropdown Menu

```css
@keyframes dropdownSlide {
  from {
    transform: translate3d(0, -10px, 0);
    opacity: 0;
  }
  to {
    transform: translate3d(0, 0, 0);
    opacity: 1;
  }
}

.dropdown-menu {
  animation: dropdownSlide 0.2s ease-out;
  transform-origin: top center;
}
```

### Pattern 3: Toast Notification

```css
@keyframes toastSlideIn {
  from {
    transform: translate3d(100%, 0, 0);
    opacity: 0;
  }
  to {
    transform: translate3d(0, 0, 0);
    opacity: 1;
  }
}

@keyframes toastSlideOut {
  from {
    transform: translate3d(0, 0, 0);
    opacity: 1;
  }
  to {
    transform: translate3d(100%, 0, 0);
    opacity: 0;
  }
}

.toast {
  animation: toastSlideIn 0.3s ease-out;
}

.toast.exiting {
  animation: toastSlideOut 0.3s ease-in;
}
```

### Pattern 4: Loading Spinner

```css
@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.spinner {
  animation: spin 1s linear infinite;
  will-change: transform;
}
```

### Pattern 5: Skeleton Loading

```css
@keyframes shimmer {
  0% {
    transform: translate3d(-100%, 0, 0);
  }
  100% {
    transform: translate3d(100%, 0, 0);
  }
}

.skeleton {
  position: relative;
  overflow: hidden;
  background: #f0f0f0;
}

.skeleton::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(255, 255, 255, 0.5),
    transparent
  );
  animation: shimmer 1.5s infinite;
}
```

### Pattern 6: Hover Effects

```css
/* ✅ Good: Smooth hover transition */
.button {
  transform: scale(1);
  transition: transform 0.2s ease-out;
}

.button:hover {
  transform: scale(1.05);
}

/* ✅ Good: Lift effect */
.card {
  transform: translateY(0);
  transition: transform 0.2s ease-out, box-shadow 0.2s ease-out;
}

.card:hover {
  transform: translateY(-4px);
  box-shadow: 0 8px 16px rgba(0, 0, 0, 0.1);
}
```

## Using Our Animation Utilities

### Pre-built Animation Classes

```tsx
import styles from '@/styles/animations.module.css';

function MyComponent() {
  return (
    <div className={styles.fadeIn}>
      Content fades in
    </div>
  );
}
```

Available classes:
- `fadeIn` - Fade in effect
- `fadeOut` - Fade out effect
- `slideInLeft` - Slide in from left
- `slideInRight` - Slide in from right
- `slideInUp` - Slide in from bottom
- `slideInDown` - Slide in from top
- `scaleIn` - Scale up effect
- `scaleOut` - Scale down effect
- `spin` - Rotation animation

### Animation Converter Utility

```typescript
import { AnimationConverter } from '@/lib/utils/animation/animation-converter';

const converter = new AnimationConverter();

// Convert layout-based animation to transform-based
const oldCSS = `
  @keyframes slide {
    from { left: 0; }
    to { left: 100px; }
  }
`;

const optimizedCSS = converter.convertToTransform(oldCSS);
// Result uses transform: translateX()
```

### Performance Optimizer

```typescript
import { AnimationOptimizer } from '@/lib/utils/animation/performance-optimizer';

const optimizer = new AnimationOptimizer();

// Analyze animation performance
const analysis = optimizer.analyzeAnimation(element);
console.log(analysis.performance); // 'high', 'medium', or 'low'

// Get optimization suggestions
const suggestions = optimizer.getSuggestions(element);
suggestions.forEach(suggestion => {
  console.log(suggestion.description);
  console.log(suggestion.fix);
});
```

## Accessibility Considerations

### Respect prefers-reduced-motion

**Always respect user preferences for reduced motion.**

```css
/* Default: Full animations */
.element {
  animation: slideIn 0.3s ease-out;
}

/* Reduced motion: Instant or subtle */
@media (prefers-reduced-motion: reduce) {
  .element {
    animation: none;
    /* Or use a subtle fade instead */
    animation: fadeIn 0.1s ease-out;
  }
}
```

### Global Reduced Motion Support

```css
/* app/globals.css */
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

### React Hook for Reduced Motion

```tsx
import { useEffect, useState } from 'react';

function useReducedMotion() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);

    const handleChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return prefersReducedMotion;
}

// Usage
function AnimatedComponent() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      style={{
        animation: prefersReducedMotion 
          ? 'none' 
          : 'slideIn 0.3s ease-out',
      }}
    >
      Content
    </div>
  );
}
```

## Testing and Debugging

### Performance Testing

#### Chrome DevTools

1. Open DevTools (F12)
2. Go to Performance tab
3. Click Record
4. Trigger animation
5. Stop recording
6. Look for:
   - Green bars (good - composite only)
   - Purple bars (bad - layout)
   - Orange bars (okay - paint)

#### FPS Meter

```javascript
// Enable FPS meter in Chrome DevTools
// Settings → More tools → Rendering → Frame Rendering Stats
```

### Debugging Animations

#### Check Computed Styles

```javascript
const element = document.querySelector('.animated');
const styles = window.getComputedStyle(element);
console.log(styles.animation);
console.log(styles.transform);
```

#### Check Animation State

```javascript
element.addEventListener('animationstart', (e) => {
  console.log('Animation started:', e.animationName);
});

element.addEventListener('animationend', (e) => {
  console.log('Animation ended:', e.animationName);
});

element.addEventListener('animationiteration', (e) => {
  console.log('Animation iteration:', e.animationName);
});
```

### Performance Metrics

```typescript
// Measure animation performance
function measureAnimationPerformance(element: HTMLElement) {
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      console.log('Animation frame time:', entry.duration);
    }
  });

  observer.observe({ entryTypes: ['measure'] });

  element.addEventListener('animationstart', () => {
    performance.mark('animation-start');
  });

  element.addEventListener('animationend', () => {
    performance.mark('animation-end');
    performance.measure(
      'animation-duration',
      'animation-start',
      'animation-end'
    );
  });
}
```

## Common Pitfalls

### Pitfall 1: Animating Layout Properties

```css
/* ❌ Bad: Causes layout thrashing */
@keyframes expand {
  from { width: 100px; }
  to { width: 200px; }
}

/* ✅ Good: Use scale */
@keyframes expand {
  from { transform: scaleX(1); }
  to { transform: scaleX(2); }
}
```

### Pitfall 2: Forgetting will-change

```css
/* ⚠️ Okay: Works but not optimized */
.element {
  animation: slideIn 0.3s ease-out;
}

/* ✅ Better: Hint to browser */
.element {
  will-change: transform;
  animation: slideIn 0.3s ease-out;
}
```

### Pitfall 3: Not Removing will-change

```css
/* ❌ Bad: will-change stays forever */
.element {
  will-change: transform;
}

/* ✅ Good: Remove after animation */
.element.animating {
  will-change: transform;
}

.element.animation-complete {
  will-change: auto;
}
```

### Pitfall 4: Ignoring Reduced Motion

```css
/* ❌ Bad: No reduced motion support */
.element {
  animation: spin 1s infinite;
}

/* ✅ Good: Respect user preferences */
.element {
  animation: spin 1s infinite;
}

@media (prefers-reduced-motion: reduce) {
  .element {
    animation: none;
  }
}
```

### Pitfall 5: Too Many Simultaneous Animations

```tsx
// ❌ Bad: Animates 1000 items at once
{items.map(item => (
  <div key={item.id} className="animate-in">
    {item.name}
  </div>
))}

// ✅ Good: Limit or virtualize
{items.slice(0, 50).map((item, index) => (
  <div 
    key={item.id} 
    className="animate-in"
    style={{ animationDelay: `${index * 0.05}s` }}
  >
    {item.name}
  </div>
))}
```

## Quick Reference

### GPU-Accelerated Properties

```css
/* ✅ Animate these */
transform: translate3d(x, y, z);
transform: translateX(x);
transform: translateY(y);
transform: scale(n);
transform: rotate(deg);
opacity: 0-1;
```

### Properties to Avoid Animating

```css
/* ❌ Don't animate these */
width, height
top, left, right, bottom
margin, padding
border-width
font-size
```

### Animation Timing Functions

```css
/* Linear - constant speed */
animation-timing-function: linear;

/* Ease - slow start and end */
animation-timing-function: ease;

/* Ease-in - slow start */
animation-timing-function: ease-in;

/* Ease-out - slow end (most common) */
animation-timing-function: ease-out;

/* Ease-in-out - slow start and end */
animation-timing-function: ease-in-out;

/* Custom cubic-bezier */
animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
```

### Recommended Durations

- Micro-interactions: 100-200ms
- UI transitions: 200-300ms
- Complex animations: 300-500ms
- Loading states: 1000ms+

---

**Remember**: Smooth animations enhance user experience. Always use transform and opacity, respect reduced motion preferences, and test performance across devices.
