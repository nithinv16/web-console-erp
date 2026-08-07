# Quick Actions and Keyboard Shortcuts System

## Overview

The Quick Actions system provides power users with efficient ways to perform common tasks through:
- **Quick Action Menu (FAB)** - Floating button showing 5 most-used actions
- **Keyboard Shortcuts** - Hotkeys for frequent tasks
- **Command Palette (Ctrl+K)** - Searchable action launcher
- **Recent Actions** - Quick repeat of last 10 actions
- **Bulk Operations** - Batch processing with progress tracking
- **Barcode Scanner** - Rapid product entry

**Requirements:** 26.1, 26.2, 26.3, 26.4, 26.5, 26.6, 26.7

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                  Quick Actions Layer                     │
├─────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐ │
│  │ Quick Action │  │ Keyboard     │  │ Recent       │ │
│  │ Service      │  │ Shortcuts    │  │ Actions      │ │
│  └──────────────┘  └──────────────┘  └──────────────┘ │
│  ┌──────────────┐  ┌──────────────┐                   │
│  │ Bulk         │  │ Barcode      │                   │
│  │ Operations   │  │ Scanner      │                   │
│  └──────────────┘  └──────────────┘                   │
└─────────────────────────────────────────────────────────┘
```

## Services

### 1. Quick Actions Service

**File:** `lib/services/ai/quick-actions.ts`

Manages quick actions and tracks usage frequency.

```typescript
import { quickActionsService } from '@/lib/services/ai/quick-actions';

// Initialize
await quickActionsService.initialize(userId);

// Get most used actions
const topActions = quickActionsService.getMostUsedActions(5);

// Track usage
await quickActionsService.trackActionUsage('create-invoice');

// Create custom action
await quickActionsService.createCustomAction({
  name: 'My Custom Action',
  label: 'Custom',
  icon: 'star',
  route: '/custom/route',
  category: 'custom',
});

// Set custom shortcut
await quickActionsService.setCustomShortcut('create-invoice', 'Ctrl+Shift+I');
```

**System Actions:**
- Sales: Create Invoice (Ctrl+N), Create Quotation (Ctrl+Q), View Customers (Ctrl+U)
- Finance: Record Payment (Ctrl+P), View Receivables (Ctrl+R)
- Inventory: Add Product (Ctrl+Shift+P), View Inventory (Ctrl+I)
- Reports: Sales, Inventory, Financial reports

### 2. Keyboard Shortcuts Service

**File:** `lib/services/ai/keyboard-shortcuts.ts`

Manages keyboard shortcuts and command palette.

```typescript
import { keyboardShortcutsService } from '@/lib/services/ai/keyboard-shortcuts';

// Initialize
keyboardShortcutsService.initialize();

// Register custom shortcut
keyboardShortcutsService.register({
  key: 'n',
  ctrl: true,
  shift: true,
  handler: () => {
    // Custom action
  },
  description: 'My Custom Shortcut',
  category: 'custom',
});

// Get all shortcuts
const shortcuts = keyboardShortcutsService.getAllShortcuts();

// Enable/disable
keyboardShortcutsService.setEnabled(false);
```

**Default Shortcuts:**
- `Ctrl+K` - Open Command Palette
- `Ctrl+N` - New Invoice
- `Ctrl+P` - Record Payment
- `Ctrl+Q` - New Quotation
- `Ctrl+I` - View Inventory
- `Ctrl+U` - View Customers
- `Ctrl+R` - View Receivables
- `Ctrl+?` - Show Keyboard Shortcuts Help

### 3. Recent Actions Service

**File:** `lib/services/ai/recent-actions.ts`

Tracks recent user actions for quick repeat.

```typescript
import { recentActionsService } from '@/lib/services/ai/recent-actions';

// Initialize
await recentActionsService.initialize(userId);

// Add recent action
await recentActionsService.addRecentAction(
  'create-invoice',
  'Create Invoice',
  'New Invoice',
  'receipt',
  'sales',
  '/sales/invoices/new'
);

// Get recent actions
const recent = recentActionsService.getRecentActions(10);

// Clear all
await recentActionsService.clearRecentActions();
```

### 4. Bulk Operations Service

**File:** `lib/services/ai/bulk-operations.ts`

Provides bulk operation functionality with progress tracking.

```typescript
import { bulkOperationsService } from '@/lib/services/ai/bulk-operations';

// Mark all as paid
const result = await bulkOperationsService.markAllAsPaid(
  invoiceIds,
  new Date(),
  'cash',
  'Bulk payment',
  (progress) => {
    console.log(`${progress.percentage}% complete`);
  }
);

// Send reminders
await bulkOperationsService.sendRemindersToAll(
  customerIds,
  'email',
  'payment_reminder_template'
);

// Update prices
await bulkOperationsService.updateProductPrices(
  productIds,
  { type: 'percentage', value: 10 }
);

// Bulk delete
await bulkOperationsService.bulkDelete('products', productIds);
```

## Components

### 1. Quick Actions FAB

**File:** `components/ai/QuickActionsFAB.tsx`

Floating action button showing most-used actions.

```tsx
import QuickActionsFAB from '@/components/ai/QuickActionsFAB';

<QuickActionsFAB
  userId={userId}
  position="bottom-right"
/>
```

**Props:**
- `userId` - Current user ID
- `position` - FAB position (bottom-right, bottom-left, top-right, top-left)
- `className` - Additional CSS classes

### 2. Command Palette

**File:** `components/ai/CommandPalette.tsx`

Searchable command launcher (Ctrl+K).

```tsx
import CommandPalette from '@/components/ai/CommandPalette';

<CommandPalette
  userId={userId}
  isOpen={isOpen}
  onClose={() => setIsOpen(false)}
/>
```

**Features:**
- Fuzzy search
- Keyboard navigation (↑↓ arrows, Enter)
- Shows usage frequency
- Displays shortcuts
- Categorized actions

### 3. Recent Actions Menu

**File:** `components/ai/RecentActionsMenu.tsx`

Displays recent actions for quick repeat.

```tsx
import RecentActionsMenu from '@/components/ai/RecentActionsMenu';

<RecentActionsMenu
  userId={userId}
  limit={10}
  showClearButton={true}
/>
```

### 4. Bulk Operation Dialog

**File:** `components/ai/BulkOperationDialog.tsx`

Confirmation dialog for bulk operations.

```tsx
import BulkOperationDialog from '@/components/ai/BulkOperationDialog';

<BulkOperationDialog
  isOpen={isOpen}
  onClose={() => setIsOpen(false)}
  operation="mark-paid"
  itemIds={selectedIds}
  itemType="invoices"
  onComplete={(result) => {
    console.log(result);
  }}
/>
```

**Operations:**
- `mark-paid` - Mark invoices as paid
- `send-reminders` - Send payment reminders
- `update-prices` - Update product prices
- `delete` - Delete items

### 5. Quick Barcode Scanner

**File:** `components/ai/QuickBarcodeScanner.tsx`

Rapid barcode scanning for product entry.

```tsx
import QuickBarcodeScanner from '@/components/ai/QuickBarcodeScanner';

<QuickBarcodeScanner
  companyId={companyId}
  onProductScanned={(product) => {
    console.log('Scanned:', product);
  }}
  onClose={() => setShowScanner(false)}
/>
```

**Features:**
- Auto-scan on barcode input
- Manual entry support
- Multi-product scanning
- Quantity tracking
- Success sound feedback

### 6. Shortcut Hint

**File:** `components/ai/ShortcutHint.tsx`

Displays keyboard shortcut hints in UI.

```tsx
import ShortcutHint from '@/components/ai/ShortcutHint';

<ShortcutHint shortcut="Ctrl+N" size="sm" />
```

## Hooks

### useKeyboardShortcuts

**File:** `hooks/useKeyboardShortcuts.ts`

React hook for keyboard shortcuts and command palette.

```tsx
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

function MyComponent() {
  const { isCommandPaletteOpen, openCommandPalette, closeCommandPalette } = 
    useKeyboardShortcuts(userId);

  return (
    <>
      <button onClick={openCommandPalette}>
        Open Command Palette
      </button>
      
      <CommandPalette
        userId={userId}
        isOpen={isCommandPaletteOpen}
        onClose={closeCommandPalette}
      />
    </>
  );
}
```

## Database Schema

### custom_quick_actions

```sql
CREATE TABLE custom_quick_actions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  name TEXT NOT NULL,
  label TEXT NOT NULL,
  icon TEXT NOT NULL,
  route TEXT,
  shortcut TEXT,
  category TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

### action_usage_stats

```sql
CREATE TABLE action_usage_stats (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  action_id TEXT NOT NULL,
  count INTEGER DEFAULT 0,
  last_used TIMESTAMPTZ DEFAULT NOW(),
  average_time_spent INTEGER,
  UNIQUE(user_id, action_id)
);
```

### recent_actions

```sql
CREATE TABLE recent_actions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  action_id TEXT NOT NULL,
  action_name TEXT NOT NULL,
  action_label TEXT NOT NULL,
  action_icon TEXT NOT NULL,
  action_route TEXT,
  action_category TEXT NOT NULL,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  context JSONB
);
```

### custom_shortcuts

```sql
CREATE TABLE custom_shortcuts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  action_id TEXT NOT NULL,
  shortcut TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, action_id)
);
```

## Usage Examples

### Example 1: Add Quick Actions to Layout

```tsx
'use client';

import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import QuickActionsFAB from '@/components/ai/QuickActionsFAB';
import CommandPalette from '@/components/ai/CommandPalette';

export default function Layout({ children, userId }) {
  const { isCommandPaletteOpen, closeCommandPalette } = 
    useKeyboardShortcuts(userId);

  return (
    <>
      {children}
      
      <QuickActionsFAB userId={userId} />
      
      <CommandPalette
        userId={userId}
        isOpen={isCommandPaletteOpen}
        onClose={closeCommandPalette}
      />
    </>
  );
}
```

### Example 2: Bulk Operations in Invoice List

```tsx
'use client';

import { useState } from 'react';
import BulkOperationDialog from '@/components/ai/BulkOperationDialog';

export default function InvoiceList() {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBulkDialog, setShowBulkDialog] = useState(false);

  return (
    <>
      <button
        onClick={() => setShowBulkDialog(true)}
        disabled={selectedIds.length === 0}
      >
        Mark All as Paid
      </button>

      <BulkOperationDialog
        isOpen={showBulkDialog}
        onClose={() => setShowBulkDialog(false)}
        operation="mark-paid"
        itemIds={selectedIds}
        itemType="invoices"
        onComplete={(result) => {
          if (result.success) {
            // Refresh list
          }
        }}
      />
    </>
  );
}
```

### Example 3: Barcode Scanner in Invoice Form

```tsx
'use client';

import { useState } from 'react';
import QuickBarcodeScanner from '@/components/ai/QuickBarcodeScanner';

export default function InvoiceForm() {
  const [showScanner, setShowScanner] = useState(false);
  const [lineItems, setLineItems] = useState([]);

  const handleProductScanned = (product) => {
    setLineItems(prev => [...prev, {
      product_id: product.id,
      name: product.name,
      quantity: product.quantity,
      price: product.selling_price,
    }]);
  };

  return (
    <>
      <button onClick={() => setShowScanner(true)}>
        <span className="material-icons">qr_code_scanner</span>
        Scan Barcode
      </button>

      {showScanner && (
        <QuickBarcodeScanner
          companyId={companyId}
          onProductScanned={handleProductScanned}
          onClose={() => setShowScanner(false)}
        />
      )}
    </>
  );
}
```

## Best Practices

1. **Action Tracking**: Always track action usage for better recommendations
2. **Confirmation Dialogs**: Show confirmation for destructive bulk operations
3. **Progress Feedback**: Display progress for long-running bulk operations
4. **Error Handling**: Provide clear error messages with recovery options
5. **Keyboard Accessibility**: Ensure all actions are keyboard accessible
6. **Mobile Support**: Adapt UI for touch devices (larger targets, swipe gestures)
7. **Performance**: Debounce barcode input to avoid excessive API calls
8. **Offline Support**: Cache recent actions for offline access

## Testing

```typescript
// Test quick actions service
describe('QuickActionsService', () => {
  it('should track action usage', async () => {
    await quickActionsService.initialize(userId);
    await quickActionsService.trackActionUsage('create-invoice');
    const stats = quickActionsService.getActionStats('create-invoice');
    expect(stats.count).toBe(1);
  });

  it('should return most used actions', async () => {
    const actions = quickActionsService.getMostUsedActions(5);
    expect(actions.length).toBeLessThanOrEqual(5);
  });
});

// Test bulk operations
describe('BulkOperationsService', () => {
  it('should mark all invoices as paid', async () => {
    const result = await bulkOperationsService.markAllAsPaid(
      ['inv1', 'inv2'],
      new Date(),
      'cash'
    );
    expect(result.success).toBe(true);
    expect(result.successCount).toBe(2);
  });
});
```

## Troubleshooting

### Shortcuts Not Working
- Check if shortcuts are enabled: `keyboardShortcutsService.isShortcutsEnabled()`
- Verify no input field has focus
- Check for conflicting browser shortcuts

### Barcode Scanner Not Detecting
- Ensure barcode scanner is in keyboard emulation mode
- Check minimum barcode length (8 characters)
- Verify barcode format is supported

### Bulk Operations Failing
- Check user permissions
- Verify item IDs are valid
- Review error logs in result.errors array

## Performance Optimization

1. **Lazy Loading**: Load components only when needed
2. **Debouncing**: Debounce barcode input (500ms)
3. **Caching**: Cache action metadata and usage stats
4. **Batch Updates**: Batch database updates in bulk operations
5. **Virtual Scrolling**: Use virtual scrolling for large action lists

## Security Considerations

1. **Permission Checks**: Verify user permissions before executing actions
2. **Input Validation**: Validate all user inputs
3. **Rate Limiting**: Limit bulk operation frequency
4. **Audit Logging**: Log all bulk operations for audit trail
5. **Confirmation**: Require confirmation for destructive operations

## Future Enhancements

- [ ] Voice-activated quick actions
- [ ] AI-powered action suggestions
- [ ] Gesture-based shortcuts on mobile
- [ ] Customizable FAB position and size
- [ ] Action macros (sequence of actions)
- [ ] Collaborative quick actions (team shortcuts)
- [ ] Analytics dashboard for action usage
- [ ] Export/import custom shortcuts
