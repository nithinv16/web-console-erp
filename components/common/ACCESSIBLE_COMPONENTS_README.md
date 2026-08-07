# Accessible MUI Components

This directory contains accessible wrappers for MUI components that automatically fix aria-hidden violations.

## Problem

MUI components like Dialog, Drawer, and Modal can create accessibility violations when they place focusable elements inside containers with `aria-hidden="true"`. This violates WCAG 2.1 guidelines and creates issues for screen reader users.

## Solution

We've created wrapper components that automatically detect and fix these violations by:

1. Removing focusability from elements within aria-hidden containers
2. Adding `tabindex="-1"` to prevent keyboard navigation
3. Adding the `inert` attribute for better browser support
4. Ensuring modal content is not trapped in aria-hidden containers

## Components

### AccessibleDialog

Drop-in replacement for MUI Dialog with automatic aria-hidden fixes.

```tsx
import { AccessibleDialog } from '@/components/common/AccessibleDialog';
import { DialogTitle, DialogContent, DialogActions, Button } from '@mui/material';

function MyComponent() {
  const [open, setOpen] = useState(false);

  return (
    <AccessibleDialog open={open} onClose={() => setOpen(false)}>
      <DialogTitle>My Dialog</DialogTitle>
      <DialogContent>
        <p>This dialog automatically fixes aria-hidden violations</p>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setOpen(false)}>Close</Button>
      </DialogActions>
    </AccessibleDialog>
  );
}
```

### AccessibleDrawer

Drop-in replacement for MUI Drawer with automatic aria-hidden fixes.

```tsx
import { AccessibleDrawer } from '@/components/common/AccessibleDrawer';
import { List, ListItem, ListItemText } from '@mui/material';

function MyComponent() {
  const [open, setOpen] = useState(false);

  return (
    <AccessibleDrawer 
      open={open} 
      onClose={() => setOpen(false)}
      anchor="left"
    >
      <List>
        <ListItem button>
          <ListItemText primary="Item 1" />
        </ListItem>
      </List>
    </AccessibleDrawer>
  );
}
```

### AccessibleModal

Drop-in replacement for MUI Modal with automatic aria-hidden fixes.

```tsx
import { AccessibleModal } from '@/components/common/AccessibleModal';
import { Box } from '@mui/material';

function MyComponent() {
  const [open, setOpen] = useState(false);

  return (
    <AccessibleModal open={open} onClose={() => setOpen(false)}>
      <Box sx={{ 
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        bgcolor: 'background.paper',
        p: 4,
      }}>
        <h2>My Modal</h2>
        <p>Content here</p>
      </Box>
    </AccessibleModal>
  );
}
```

## Props

All accessible components accept the same props as their MUI counterparts, plus:

- `autoFixAriaHidden?: boolean` - Whether to automatically fix aria-hidden violations (default: `true`)

## Migration Guide

To migrate existing code:

1. Replace imports:
   ```tsx
   // Before
   import { Dialog } from '@mui/material';
   
   // After
   import { AccessibleDialog } from '@/components/common/AccessibleDialog';
   ```

2. Replace component usage:
   ```tsx
   // Before
   <Dialog open={open} onClose={handleClose}>
   
   // After
   <AccessibleDialog open={open} onClose={handleClose}>
   ```

3. No other changes needed! The components are drop-in replacements.

## Testing

To verify accessibility:

1. Run the accessibility scanner:
   ```bash
   npm run scan:accessibility
   ```

2. Use browser dev tools to check for aria-hidden violations

3. Test with a screen reader (NVDA, JAWS, or VoiceOver)

## How It Works

The components use the `focusableDetector` utility to:

1. Find all elements with `aria-hidden="true"`
2. Locate focusable elements within those containers
3. Remove focusability by:
   - Setting `tabindex="-1"`
   - Adding the `inert` attribute
   - Adding `aria-hidden="true"` to interactive elements

This happens automatically when the component opens, ensuring compliance without manual intervention.

## Related Utilities

- `lib/utils/accessibility/focusable-detector.ts` - Detects focusable elements
- `lib/utils/accessibility/aria-validator.ts` - Validates ARIA attributes
- `hooks/useAriaHiddenFix.ts` - Hook for custom components

## References

- [WCAG 2.1 - 4.1.2 Name, Role, Value](https://www.w3.org/WAI/WCAG21/Understanding/name-role-value.html)
- [aria-hidden and focusable elements](https://www.w3.org/WAI/WCAG21/Techniques/aria/ARIA24)
- [MUI Accessibility Guide](https://mui.com/material-ui/guides/accessibility/)
