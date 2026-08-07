# Animation Quick Reference Card

## Import

```tsx
import styles from '@/styles/animations.module.css';
```

## Most Common Animations

| Animation | Class | Example |
|-----------|-------|---------|
| Fade In | `fadeIn` | `<div className={styles.fadeIn}>` |
| Slide In | `slideInRight` | `<div className={styles.slideInRight}>` |
| Scale Up | `scaleUp` | `<div className={styles.scaleUp}>` |
| Spin | `spin` | `<div className={styles.spin}>` |
| Shake | `shake` | `<div className={styles.shake}>` |

## Quick Modifiers

```tsx
// Slower animation
<div className={`${styles.fadeIn} ${styles.animationSlow}`}>

// Delayed animation
<div className={`${styles.fadeIn} ${styles.animationDelay200}`}>

// Infinite loop
<div className={`${styles.pulse} ${styles.animationInfinite}`}>
```

## Common Patterns

### Modal
```tsx
<div className={styles.fadeIn}>
  <div className={styles.scaleUp}>
    {/* Modal content */}
  </div>
</div>
```

### Toast
```tsx
<div className={styles.slideInDown}>
  {/* Toast message */}
</div>
```

### Loading
```tsx
<div className={`${styles.spin} ${styles.animationInfinite}`}>
  <LoadingIcon />
</div>
```

### Error
```tsx
<input className={hasError ? styles.shake : ''} />
```

## Performance Rules

✅ **DO:**
- Use `transform` and `opacity` only
- Add `will-change` to animating elements
- Respect `prefers-reduced-motion`

❌ **DON'T:**
- Animate `width`, `height`, `top`, `left`
- Apply `will-change` to everything
- Ignore accessibility

## Full Documentation

See [README.md](./README.md) and [ANIMATION_BEST_PRACTICES.md](./ANIMATION_BEST_PRACTICES.md)
