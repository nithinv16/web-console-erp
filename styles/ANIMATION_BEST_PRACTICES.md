# Animation Best Practices Guide

## Overview

This guide provides best practices for creating performant, accessible animations in the ERP application. All animations should prioritize performance, user experience, and accessibility.

## Core Principles

### 1. GPU Acceleration

**Always use GPU-accelerated properties:**
- ✅ `transform` (translate, scale, rotate)
- ✅ `opacity`
- ❌ Avoid: `width`, `height`, `top`, `left`, `right`, `bottom`, `margin`, `padding`

**Why?** GPU-accelerated properties don't trigger layout recalculation or repaints, maintaining 60fps performance.

```css
/* ❌ BAD - Triggers layout thrashing */
@keyframes slideIn {
  from { left: -100px; }
  to { left: 0; }
}

/* ✅ GOOD - GPU accelerated */
@keyframes slideIn {
  from { transform: translateX(-100px); }
  to { transform: translateX(0); }
}
```

### 2. Use will-change Sparingly

The `will-change` property hints to the browser which properties will animate, allowing optimization.

**Rules:**
- Only use for properties that will actually animate
- Limit to `transform` and `opacity`
- Remove after animation completes
- Don't overuse (max 3-4 elements simultaneously)

```css
/* ✅ GOOD - Specific and temporary */
.animating {
  will-change: transform, opacity;
}

.animating:not(:hover):not(:focus) {
  will-change: auto; /* Remove when not animating */
}

/* ❌ BAD - Too broad */
* {
  will-change: transform, opacity;
}
```

### 3. Respect User Preferences

Always respect `prefers-reduced-motion` for accessibility:

```css
@media (prefers-reduced-motion: reduce) {
  .animated {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
  }
}
```

## Animation Categories

### Fade Animations

Use for subtle entrances/exits:

```tsx
import styles from '@/styles/animations.module.css';

<div className={styles.fadeIn}>
  Content appears smoothly
</div>
```

**Available classes:**
- `fadeIn` - Standard fade in (300ms)
- `fadeOut` - Standard fade out (300ms)
- `fadeInSlow` - Slow fade in (600ms)
- `fadeOutSlow` - Slow fade out (600ms)
- `fadeInFast` - Fast fade in (150ms)

### Slide Animations

Use for panels, drawers, and modals:

```tsx
<div className={styles.slideInRight}>
  Sidebar content
</div>
```

**Available classes:**
- `slideInLeft` - Slide from left
- `slideInRight` - Slide from right
- `slideInUp` - Slide from bottom
- `slideInDown` - Slide from top
- `slideOutLeft` - Slide out to left
- `slideOutRight` - Slide out to right

### Scale Animations

Use for dialogs, tooltips, and emphasis:

```tsx
<div className={styles.scaleUp}>
  Dialog content
</div>
```

**Available classes:**
- `scaleIn` - Scale from 0 to 1
- `scaleOut` - Scale from 1 to 0
- `scaleUp` - Scale from 0.8 to 1
- `scaleDown` - Scale from 1.2 to 1

### Rotate Animations

Use for loading indicators and transitions:

```tsx
<div className={styles.spin}>
  <LoadingIcon />
</div>
```

**Available classes:**
- `rotateIn` - Rotate and scale in
- `rotateOut` - Rotate and scale out
- `spin` - Continuous rotation (1s)
- `spinSlow` - Slow rotation (2s)
- `spinFast` - Fast rotation (0.5s)

### Bounce Animations

Use for attention-grabbing elements:

```tsx
<button className={styles.bounceIn}>
  Click me!
</button>
```

**Available classes:**
- `bounce` - Vertical bounce
- `bounceIn` - Bounce entrance

### Pulse Animations

Use for notifications and status indicators:

```tsx
<div className={styles.pulse}>
  <NotificationBadge />
</div>
```

**Available classes:**
- `pulse` - Subtle pulse (1s loop)
- `pulseGlow` - Glowing pulse (1.5s loop)

### Shake Animations

Use for error states and validation:

```tsx
<input className={error ? styles.shake : ''} />
```

**Available classes:**
- `shake` - Horizontal shake
- `shakeVertical` - Vertical shake

### Flip Animations

Use for card flips and reveals:

```tsx
<div className={styles.flipIn}>
  Card content
</div>
```

**Available classes:**
- `flipIn` - 3D flip entrance
- `flipOut` - 3D flip exit

### Zoom Animations

Use for image galleries and focus effects:

```tsx
<img className={styles.zoomIn} />
```

**Available classes:**
- `zoomIn` - Zoom in entrance
- `zoomOut` - Zoom out exit

## Utility Classes

### Duration Modifiers

Adjust animation speed:

```tsx
<div className={`${styles.fadeIn} ${styles.animationSlow}`}>
  Slow fade in
</div>
```

**Available modifiers:**
- `animationFast` - 150ms
- `animationNormal` - 300ms (default)
- `animationSlow` - 600ms
- `animationSlower` - 1000ms

### Delay Modifiers

Stagger animations:

```tsx
<div className={`${styles.fadeIn} ${styles.animationDelay200}`}>
  Appears after 200ms
</div>
```

**Available delays:**
- `animationDelay100` - 100ms
- `animationDelay200` - 200ms
- `animationDelay300` - 300ms
- `animationDelay500` - 500ms

### Iteration Modifiers

Control repetition:

```tsx
<div className={`${styles.pulse} ${styles.animationInfinite}`}>
  Pulses forever
</div>
```

**Available modifiers:**
- `animationOnce` - Play once (default)
- `animationTwice` - Play twice
- `animationInfinite` - Loop forever

### Fill Mode Modifiers

Control animation state:

```tsx
<div className={`${styles.fadeIn} ${styles.animationFillForwards}`}>
  Stays visible after animation
</div>
```

**Available modes:**
- `animationFillForwards` - Retain final state
- `animationFillBackwards` - Apply initial state during delay
- `animationFillBoth` - Both forwards and backwards

## Usage Examples

### Modal Dialog

```tsx
import styles from '@/styles/animations.module.css';

export function Modal({ isOpen, children }) {
  return (
    <div className={isOpen ? styles.fadeIn : styles.fadeOut}>
      <div className={styles.scaleUp}>
        {children}
      </div>
    </div>
  );
}
```

### Notification Toast

```tsx
export function Toast({ message }) {
  return (
    <div className={`${styles.slideInDown} ${styles.animationFast}`}>
      {message}
    </div>
  );
}
```

### Loading Spinner

```tsx
export function LoadingSpinner() {
  return (
    <div className={styles.spin}>
      <svg>...</svg>
    </div>
  );
}
```

### Staggered List

```tsx
export function StaggeredList({ items }) {
  return (
    <ul>
      {items.map((item, index) => (
        <li
          key={item.id}
          className={`${styles.fadeIn} ${styles[`animationDelay${index * 100}`]}`}
        >
          {item.name}
        </li>
      ))}
    </ul>
  );
}
```

### Error Shake

```tsx
export function FormField({ error, ...props }) {
  const [shake, setShake] = useState(false);
  
  useEffect(() => {
    if (error) {
      setShake(true);
      setTimeout(() => setShake(false), 500);
    }
  }, [error]);
  
  return (
    <input
      className={shake ? styles.shake : ''}
      {...props}
    />
  );
}
```

## Performance Optimization

### 1. Limit Concurrent Animations

Don't animate too many elements simultaneously:

```tsx
// ❌ BAD - Animates 100 items at once
{items.map(item => (
  <div className={styles.fadeIn}>{item}</div>
))}

// ✅ GOOD - Staggers animations
{items.map((item, i) => (
  <div 
    className={styles.fadeIn}
    style={{ animationDelay: `${i * 50}ms` }}
  >
    {item}
  </div>
))}
```

### 2. Remove will-change After Animation

```tsx
function AnimatedComponent() {
  const [animating, setAnimating] = useState(true);
  
  useEffect(() => {
    const timer = setTimeout(() => setAnimating(false), 300);
    return () => clearTimeout(timer);
  }, []);
  
  return (
    <div 
      className={styles.fadeIn}
      style={{ willChange: animating ? 'opacity' : 'auto' }}
    >
      Content
    </div>
  );
}
```

### 3. Use CSS Containment

For complex animated components:

```css
.animatedContainer {
  contain: layout style paint;
}
```

### 4. Avoid Animating During Scroll

Pause animations when scrolling:

```tsx
function useScrollPause() {
  const [isScrolling, setIsScrolling] = useState(false);
  
  useEffect(() => {
    let timeout;
    const handleScroll = () => {
      setIsScrolling(true);
      clearTimeout(timeout);
      timeout = setTimeout(() => setIsScrolling(false), 150);
    };
    
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);
  
  return isScrolling;
}
```

## Accessibility Guidelines

### 1. Always Provide Reduced Motion Alternative

```css
@media (prefers-reduced-motion: reduce) {
  .animated {
    animation: none;
    transition: none;
  }
}
```

### 2. Don't Rely Solely on Animation

Animations should enhance, not replace, information:

```tsx
// ❌ BAD - Only animation indicates state
<div className={isLoading ? styles.spin : ''} />

// ✅ GOOD - Text + animation
<div className={isLoading ? styles.spin : ''}>
  {isLoading ? 'Loading...' : 'Load'}
</div>
```

### 3. Avoid Flashing Animations

No more than 3 flashes per second to prevent seizures:

```css
/* ❌ BAD - Too fast */
.flash {
  animation: flash 0.1s infinite;
}

/* ✅ GOOD - Safe speed */
.flash {
  animation: flash 0.5s infinite;
}
```

### 4. Provide Animation Controls

For infinite animations, provide pause controls:

```tsx
function AnimatedElement() {
  const [paused, setPaused] = useState(false);
  
  return (
    <>
      <button onClick={() => setPaused(!paused)}>
        {paused ? 'Resume' : 'Pause'} Animation
      </button>
      <div 
        className={styles.pulse}
        style={{ animationPlayState: paused ? 'paused' : 'running' }}
      >
        Content
      </div>
    </>
  );
}
```

## Testing Animations

### 1. Visual Testing

Check animations in different browsers:
- Chrome/Edge (Chromium)
- Firefox
- Safari

### 2. Performance Testing

Use Chrome DevTools:
1. Open Performance tab
2. Record while animation plays
3. Check for:
   - 60fps frame rate
   - No layout thrashing
   - Minimal paint operations

### 3. Accessibility Testing

Test with:
- Screen readers (NVDA, JAWS, VoiceOver)
- Reduced motion preference enabled
- Keyboard navigation only

## Common Pitfalls

### ❌ Don't Animate Layout Properties

```css
/* BAD */
@keyframes expand {
  from { height: 0; }
  to { height: 100px; }
}
```

### ❌ Don't Overuse will-change

```css
/* BAD */
* {
  will-change: transform;
}
```

### ❌ Don't Ignore Reduced Motion

```css
/* BAD - No reduced motion support */
.animated {
  animation: spin 1s infinite;
}
```

### ❌ Don't Animate Too Many Elements

```tsx
// BAD - 1000 simultaneous animations
{items.map(item => <div className={styles.fadeIn}>{item}</div>)}
```

## Resources

- [CSS Triggers](https://csstriggers.com/) - Which properties trigger layout/paint
- [Web Animations API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API)
- [WCAG Animation Guidelines](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions.html)
- [Chrome DevTools Performance](https://developer.chrome.com/docs/devtools/performance/)

## Summary

**Key Takeaways:**
1. Use only `transform` and `opacity` for animations
2. Apply `will-change` sparingly and remove after animation
3. Always respect `prefers-reduced-motion`
4. Limit concurrent animations
5. Test performance in DevTools
6. Provide accessible alternatives
7. Use the provided animation classes for consistency
