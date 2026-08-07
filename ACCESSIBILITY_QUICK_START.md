# Accessibility Features - Quick Start Guide

## 🚀 Quick Setup

### 1. Enable Accessibility Features

Navigate to **Settings > Accessibility** or visit `/settings/accessibility`

### 2. Choose Your Preferences

#### For Low Vision Users
- **Text Size:** Increase to 150-200% for better readability
- **High Contrast Mode:** Enable for maximum contrast (black/white)

#### For Screen Reader Users
- **Screen Reader Support:** Automatically enabled
- **Voice Output:** Enable for audio feedback
- Works with NVDA, JAWS, and VoiceOver

#### For Mobile Users
- **One-Handed Mode:** Enable to move controls to bottom of screen
- All buttons within thumb reach

#### For Keyboard Users
- **Keyboard Navigation:** Enabled by default
- Press `?` to view all keyboard shortcuts
- Choose focus indicator style (Default, Enhanced, or High Visibility)

## ⌨️ Essential Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Tab` | Move forward |
| `Shift + Tab` | Move backward |
| `Enter` | Activate |
| `Escape` | Close/Cancel |
| `Ctrl + K` | Command palette |
| `/` | Focus search |
| `?` | Show shortcuts |

## 🎯 Quick Actions

### Adjust Text Size
1. Go to Settings > Accessibility
2. Use the slider to adjust from 100% to 200%
3. Preview changes in real-time
4. Click "Reset" to return to default

### Enable High Contrast
1. Go to Settings > Accessibility
2. Toggle "High Contrast Mode"
3. Interface switches to black background with white text
4. All elements maintain 4.5:1 contrast ratio (WCAG AA)

### Configure Voice Output
1. Go to Settings > Accessibility
2. Toggle "Voice Output"
3. Adjust speed, pitch, and volume
4. Test with "Test Voice" button
5. Supports English, Hindi, and other Indian languages

### Enable One-Handed Mode (Mobile)
1. Go to Settings > Accessibility (on mobile device)
2. Toggle "One-Handed Mode"
3. Navigation moves to bottom of screen
4. Action buttons positioned for thumb reach

## 🔧 For Developers

### Import Components

```tsx
import { accessibilityManager } from '@/lib/services/ai/accessibility';
import TextSizeControl from '@/components/ai/TextSizeControl';
import HighContrastToggle from '@/components/ai/HighContrastToggle';
import VoiceOutputControl from '@/components/ai/VoiceOutputControl';
import ScreenReaderSupport from '@/components/ai/ScreenReaderSupport';
```

### Initialize Accessibility

```tsx
// Initialize for user
await accessibilityManager.initialize(userId);

// Get preferences
const prefs = accessibilityManager.getPreferences(userId);

// Update preferences
await accessibilityManager.updatePreferences(userId, {
  textSize: 150,
  highContrastMode: true
});
```

### Announce to Screen Reader

```tsx
// Polite announcement
accessibilityManager.announceToScreenReader('Order saved', 'polite');

// Urgent announcement
accessibilityManager.announceToScreenReader('Error occurred', 'assertive');
```

### Voice Output

```tsx
// Speak text
await accessibilityManager.speak('Welcome to the system', {
  rate: 1.0,
  language: 'en-IN'
});

// Stop speaking
accessibilityManager.stopSpeaking();
```

### Make Element Keyboard Accessible

```tsx
import { KeyboardAccessible } from '@/components/ai/KeyboardNavigationGuide';

<KeyboardAccessible
  onClick={handleClick}
  role="button"
  ariaLabel="Delete item"
>
  <TrashIcon />
</KeyboardAccessible>
```

## 📱 Mobile Accessibility

### Touch Targets
- All interactive elements are minimum 48x48px
- Adequate spacing between touch targets
- Large, clear buttons

### Gestures
- Swipe gestures for navigation
- Pinch to zoom supported
- Double-tap to activate

### Screen Readers
- VoiceOver (iOS) fully supported
- TalkBack (Android) fully supported
- All content properly labeled

## 🧪 Testing

### Quick Test Checklist

- [ ] Navigate entire app using only Tab key
- [ ] Test with screen reader (NVDA/JAWS/VoiceOver)
- [ ] Increase text size to 200% - verify layout doesn't break
- [ ] Enable high contrast mode - verify all text is readable
- [ ] Test on mobile with one-handed mode
- [ ] Try all keyboard shortcuts
- [ ] Test voice output in different languages

### Browser Testing
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## 🎨 WCAG Compliance

Our accessibility features meet **WCAG 2.1 Level AA** standards:

✅ **Perceivable**
- Text alternatives for images
- Captions for audio
- Adaptable content
- Distinguishable colors

✅ **Operable**
- Keyboard accessible
- Enough time to read
- No seizure triggers
- Navigable structure

✅ **Understandable**
- Readable text
- Predictable behavior
- Input assistance
- Error prevention

✅ **Robust**
- Compatible with assistive technologies
- Valid HTML/ARIA
- Future-proof

## 🆘 Common Issues

### Text size not changing?
- Refresh the page
- Clear browser cache
- Check if custom CSS is overriding

### Screen reader not working?
- Verify screen reader is running
- Check browser permissions
- Test with different screen reader

### Keyboard shortcuts not working?
- Check if focus is in text input
- Verify keyboard navigation is enabled
- Try different browser

### Voice output not speaking?
- Check browser supports Web Speech API
- Verify audio permissions
- Test with different voice

## 📚 Learn More

- [Full Documentation](/lib/services/ai/ACCESSIBILITY_README.md)
- [WCAG Guidelines](https://www.w3.org/WAI/WCAG21/quickref/)
- [Accessibility Settings](/settings/accessibility)

## 💬 Support

Need help with accessibility features?
- Email: accessibility@example.com
- In-app: Settings > Help > Accessibility
- Phone: 1-800-ACCESSIBLE

## 🌟 Tips

1. **Start Simple:** Enable one feature at a time
2. **Test Often:** Try different settings to find what works
3. **Provide Feedback:** Help us improve accessibility
4. **Share:** Tell others about accessibility features
5. **Stay Updated:** New features added regularly

---

**Remember:** Accessibility benefits everyone, not just users with disabilities. Features like keyboard shortcuts and voice output make the system faster and easier for all users!
