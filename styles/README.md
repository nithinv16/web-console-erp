# Animations Module

## Quick Start

Import the animations module and apply classes to your components:

```tsx
import styles from '@/styles/animations.module.css';

export function MyComponent() {
  return (
    <div className={styles.fadeIn}>
      This content fades in smoothly
    </div>
  );
}
```

## Available Animation Classes

### Entrance Animations

| Class | Description | Duration | Use Case |
|-------|-------------|----------|----------|
| `fadeIn` | Fade in | 300ms | General content reveal |
| `fadeInSlow` | Slow fade in | 600ms | Emphasis, hero sections |
| `fadeInFast` | Fast fade in | 150ms | Quick transitions |
| `slideInLeft` | Slide from left | 300ms | Sidebars, drawers |
| `slideInRight` | Slide from right | 300ms | Panels, notifications |
| `slideInUp` | Slide from bottom | 300ms | Bottom sheets, toasts |
| `slideInDown` | Slide from top | 300ms | Dropdowns, alerts |
| `scaleIn` | Scale from 0 | 300ms | Modals, popovers |
| `scaleUp` | Scale from 0.8 | 300ms | Dialogs, cards |
| `scaleDown` | Scale from 1.2 | 300ms | Zoom effects |
| `rotateIn` | Rotate and scale in | 400ms | Special effects |
| `bounceIn` | Bounce entrance | 500ms | Attention-grabbing |
| `flipIn` | 3D flip in | 500ms | Card reveals |
| `zoomIn` | Zoom in | 300ms | Image galleries |

### Exit Animations

| Class | Description | Duration | Use Case |
|-------|-------------|----------|----------|
| `fadeOut` | Fade out | 300ms | General content hide |
| `fadeOutSlow` | Slow fade out | 600ms | Graceful exits |
| `slideOutLeft` | Slide to left | 300ms | Dismiss panels |
| `slideOutRight` | Slide to right | 300ms | Dismiss notifications |
| `scaleOut` | Scale to 0 | 300ms | Close modals |
| `rotateOut` | Rotate and scale out | 400ms | Special effects |
| `flipOut` | 3D flip out | 500ms | Card transitions |
| `zoomOut` | Zoom out | 300ms | Image close |

### Continuous Animations

| Class | Description | Duration | Use Case |
|-------|-------------|----------|----------|
| `spin` | Rotate 360° | 1s | Loading spinners |
| `spinSlow` | Slow rotation | 2s | Background effects |
| `spinFast` | Fast rotation | 0.5s | Quick loaders |
| `bounce` | Vertical bounce | 600ms | Call-to-action |
| `pulse` | Scale pulse | 1s | Status indicators |
| `pulseGlow` | Glow pulse | 1.5s | Notifications |
| `shake` | Horizontal shake | 500ms | Error states |
| `shakeVertical` | Vertical shake | 500ms | Validation errors |

### Utility Classes

#### Duration Modifiers

| Class | Duration | Example |
|-------|----------|---------|
| `animationFast` | 150ms | `${styles.fadeIn} ${styles.animationFast}` |
| `animationNormal` | 300ms | Default |
| `animationSlow` | 600ms | `${styles.fadeIn} ${styles.animationSlow}` |
| `animationSlower` | 1000ms | `${styles.fadeIn} ${styles.animationSlower}` |

#### Delay Modifiers

| Class | Delay | Example |
|-------|-------|---------|
| `animationDelay100` | 100ms | `${styles.fadeIn} ${styles.animationDelay100}` |
| `animationDelay200` | 200ms | `${styles.fadeIn} ${styles.animationDelay200}` |
| `animationDelay300` | 300ms | `${styles.fadeIn} ${styles.animationDelay300}` |
| `animationDelay500` | 500ms | `${styles.fadeIn} ${styles.animationDelay500}` |

#### Iteration Modifiers

| Class | Iterations | Example |
|-------|-----------|---------|
| `animationOnce` | 1 | Default |
| `animationTwice` | 2 | `${styles.bounce} ${styles.animationTwice}` |
| `animationInfinite` | ∞ | `${styles.pulse} ${styles.animationInfinite}` |

#### Fill Mode Modifiers

| Class | Fill Mode | Example |
|-------|-----------|---------|
| `animationFillForwards` | forwards | `${styles.fadeIn} ${styles.animationFillForwards}` |
| `animationFillBackwards` | backwards | `${styles.fadeIn} ${styles.animationFillBackwards}` |
| `animationFillBoth` | both | `${styles.fadeIn} ${styles.animationFillBoth}` |

## Usage Examples

### Basic Animation

```tsx
import styles from '@/styles/animations.module.css';

function WelcomeMessage() {
  return (
    <div className={styles.fadeIn}>
      Welcome to the ERP System!
    </div>
  );
}
```

### Combined Classes

```tsx
function SlowSlideIn() {
  return (
    <div className={`${styles.slideInRight} ${styles.animationSlow}`}>
      This slides in slowly from the right
    </div>
  );
}
```

### Delayed Animation

```tsx
function DelayedContent() {
  return (
    <div className={`${styles.fadeIn} ${styles.animationDelay300}`}>
      This appears after 300ms
    </div>
  );
}
```

### Infinite Animation

```tsx
function LoadingSpinner() {
  return (
    <div className={`${styles.spin} ${styles.animationInfinite}`}>
      <svg>...</svg>
    </div>
  );
}
```

### Conditional Animation

```tsx
function ConditionalAnimation({ isVisible }) {
  return (
    <div className={isVisible ? styles.fadeIn : styles.fadeOut}>
      Content
    </div>
  );
}
```

### Staggered List

```tsx
function StaggeredList({ items }) {
  const delays = [
    styles.animationDelay100,
    styles.animationDelay200,
    styles.animationDelay300,
  ];
  
  return (
    <ul>
      {items.map((item, index) => (
        <li
          key={item.id}
          className={`${styles.fadeIn} ${delays[index % delays.length]}`}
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
function FormField({ error, value, onChange }) {
  const [shouldShake, setShouldShake] = useState(false);
  
  useEffect(() => {
    if (error) {
      setShouldShake(true);
      const timer = setTimeout(() => setShouldShake(false), 500);
      return () => clearTimeout(timer);
    }
  }, [error]);
  
  return (
    <input
      className={shouldShake ? styles.shake : ''}
      value={value}
      onChange={onChange}
    />
  );
}
```

### Modal with Animation

```tsx
function Modal({ isOpen, onClose, children }) {
  if (!isOpen) return null;
  
  return (
    <div className={styles.fadeIn}>
      <div className={styles.scaleUp}>
        <button onClick={onClose}>Close</button>
        {children}
      </div>
    </div>
  );
}
```

### Toast Notification

```tsx
function Toast({ message, onDismiss }) {
  const [isExiting, setIsExiting] = useState(false);
  
  const handleDismiss = () => {
    setIsExiting(true);
    setTimeout(onDismiss, 300);
  };
  
  return (
    <div className={isExiting ? styles.slideOutRight : styles.slideInRight}>
      <p>{message}</p>
      <button onClick={handleDismiss}>Dismiss</button>
    </div>
  );
}
```

### Loading Button

```tsx
function LoadingButton({ isLoading, children, ...props }) {
  return (
    <button {...props}>
      {isLoading && (
        <span className={`${styles.spin} ${styles.animationInfinite}`}>
          ⟳
        </span>
      )}
      {children}
    </button>
  );
}
```

## Performance Considerations

### ✅ Do's

- Use `transform` and `opacity` only
- Apply `will-change` to animating elements
- Remove `will-change` after animation completes
- Limit concurrent animations (max 10-15)
- Use `animationFillForwards` to retain final state
- Test with Chrome DevTools Performance tab

### ❌ Don'ts

- Don't animate `width`, `height`, `top`, `left`, `right`, `bottom`
- Don't apply `will-change` to all elements
- Don't animate during scroll
- Don't create infinite loops without user control
- Don't ignore `prefers-reduced-motion`

## Accessibility

All animations automatically respect the `prefers-reduced-motion` user preference:

```css
@media (prefers-reduced-motion: reduce) {
  /* All animations are reduced to near-instant */
  .fadeIn, .slideIn, /* ... */ {
    animation-duration: 0.01ms !important;
  }
}
```

### Testing Reduced Motion

**Windows:**
Settings → Accessibility → Visual effects → Animation effects (Off)

**macOS:**
System Preferences → Accessibility → Display → Reduce motion

**Linux:**
Settings → Universal Access → Reduce animation

**Browser DevTools:**
Chrome/Edge: DevTools → Rendering → Emulate CSS media feature prefers-reduced-motion

## Browser Support

All animations are supported in:
- Chrome/Edge 90+
- Firefox 88+
- Safari 14+
- Mobile browsers (iOS Safari 14+, Chrome Android 90+)

## Performance Metrics

Target metrics for animations:
- **Frame Rate**: 60fps (16.67ms per frame)
- **Layout Shifts**: 0 (no CLS impact)
- **Paint Operations**: Minimal (GPU-accelerated)
- **Memory**: < 5MB per animation

## Troubleshooting

### Animation Not Playing

1. Check class name is correct
2. Verify import path
3. Ensure element is visible
4. Check for conflicting CSS

### Animation Stuttering

1. Remove layout-triggering properties
2. Reduce concurrent animations
3. Check for JavaScript blocking main thread
4. Use Chrome DevTools Performance tab

### Animation Too Fast/Slow

Use duration modifiers:
```tsx
<div className={`${styles.fadeIn} ${styles.animationSlow}`}>
  Content
</div>
```

## Related Documentation

- [Animation Best Practices](./ANIMATION_BEST_PRACTICES.md) - Comprehensive guide
- [Performance Optimization](../lib/utils/animation/README.md) - Animation utilities
- [Accessibility Guidelines](../ACCESSIBILITY_QUICK_START.md) - A11y requirements

## Contributing

When adding new animations:

1. Use only `transform` and `opacity`
2. Add `will-change` hints
3. Include reduced motion support
4. Document in this README
5. Add usage examples
6. Test in all browsers

## License

Part of the ERP System - Internal Use Only
