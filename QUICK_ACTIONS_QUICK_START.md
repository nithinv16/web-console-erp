# Quick Actions and Keyboard Shortcuts - Quick Start Guide

## Overview

The Quick Actions system provides power users with efficient ways to perform common tasks through keyboard shortcuts, quick action menus, and bulk operations.

## Features

✅ **Quick Action Menu (FAB)** - Floating button with 5 most-used actions  
✅ **Keyboard Shortcuts** - Hotkeys for frequent tasks (Ctrl+N, Ctrl+P, etc.)  
✅ **Command Palette** - Searchable action launcher (Ctrl+K)  
✅ **Recent Actions** - Quick repeat of last 10 actions  
✅ **Bulk Operations** - Batch processing with confirmation dialogs  
✅ **Barcode Scanner** - Rapid product entry for invoices  

## Quick Start

### 1. Enable Quick Actions in Your Layout

```tsx
// app/layout.tsx
'use client';

import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import QuickActionsFAB from '@/components/ai/QuickActionsFAB';
import CommandPalette from '@/components/ai/CommandPalette';

export default function RootLayout({ children }) {
  const userId = 'your-user-id'; // Get from auth context
  const { isCommandPaletteOpen, closeCommandPalette } = 
    useKeyboardShortcuts(userId);

  return (
    <html>
      <body>
        {children}
        
        {/* Quick Actions FAB */}
        <QuickActionsFAB userId={userId} position="bottom-right" />
        
        {/* Command Palette */}
        <CommandPalette
          userId={userId}
          isOpen={isCommandPaletteOpen}
          onClose={closeCommandPalette}
        />
      </body>
    </html>
  );
}
```

### 2. Default Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+K` | Open Command Palette |
| `Ctrl+N` | Create New Invoice |
| `Ctrl+P` | Record Payment |
| `Ctrl+Q` | Create Quotation |
| `Ctrl+I` | View Inventory |
| `Ctrl+U` | View Customers |
| `Ctrl+R` | View Receivables |
| `Ctrl+?` | Show Keyboard Shortcuts Help |

### 3. Using the Command Palette

1. Press `Ctrl+K` to open
2. Type to search for actions
3. Use ↑↓ arrows to navigate
4. Press Enter to execute
5. Press Esc to close

### 4. Add Bulk Operations to Your List

```tsx
// app/sales/invoices/page.tsx
'use client';

import { useState } from 'react';
import BulkOperationDialog from '@/components/ai/BulkOperationDialog';

export default function InvoiceList() {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBulkDialog, setShowBulkDialog] = useState(false);

  return (
    <div>
      {/* Selection UI */}
      <button
        onClick={() => setShowBulkDialog(true)}
        disabled={selectedIds.length === 0}
        className="px-4 py-2 bg-blue-600 text-white rounded-lg"
      >
        Mark All as Paid ({selectedIds.length})
      </button>

      {/* Bulk Operation Dialog */}
      <BulkOperationDialog
        isOpen={showBulkDialog}
        onClose={() => setShowBulkDialog(false)}
        operation="mark-paid"
        itemIds={selectedIds}
        itemType="invoices"
        onComplete={(result) => {
          if (result.success) {
            alert(`Successfully marked ${result.successCount} invoices as paid`);
            setSelectedIds([]);
          }
        }}
      />
    </div>
  );
}
```

### 5. Add Barcode Scanner to Invoice Form

```tsx
// app/sales/invoices/new/page.tsx
'use client';

import { useState } from 'react';
import QuickBarcodeScanner from '@/components/ai/QuickBarcodeScanner';

export default function NewInvoice() {
  const [showScanner, setShowScanner] = useState(false);
  const [lineItems, setLineItems] = useState([]);

  const handleProductScanned = (product) => {
    setLineItems(prev => {
      const existing = prev.find(item => item.product_id === product.id);
      if (existing) {
        return prev.map(item =>
          item.product_id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, {
        product_id: product.id,
        name: product.name,
        quantity: 1,
        price: product.selling_price,
      }];
    });
  };

  return (
    <div>
      <button
        onClick={() => setShowScanner(true)}
        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg"
      >
        <span className="material-icons">qr_code_scanner</span>
        Scan Barcode
      </button>

      {showScanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <QuickBarcodeScanner
            companyId={companyId}
            onProductScanned={handleProductScanned}
            onClose={() => setShowScanner(false)}
          />
        </div>
      )}

      {/* Display line items */}
      <div className="mt-4">
        {lineItems.map((item, index) => (
          <div key={index} className="p-3 bg-gray-50 rounded-lg mb-2">
            {item.name} - Qty: {item.quantity} - ₹{item.price}
          </div>
        ))}
      </div>
    </div>
  );
}
```

### 6. Display Recent Actions

```tsx
// app/dashboard/page.tsx
import RecentActionsMenu from '@/components/ai/RecentActionsMenu';

export default function Dashboard() {
  const userId = 'your-user-id';

  return (
    <div className="grid grid-cols-3 gap-6">
      <div className="col-span-2">
        {/* Main dashboard content */}
      </div>
      
      <div>
        <RecentActionsMenu
          userId={userId}
          limit={10}
          showClearButton={true}
        />
      </div>
    </div>
  );
}
```

## Database Setup

Run the following SQL to create required tables:

```sql
-- Custom quick actions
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

-- Action usage statistics
CREATE TABLE action_usage_stats (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  action_id TEXT NOT NULL,
  count INTEGER DEFAULT 0,
  last_used TIMESTAMPTZ DEFAULT NOW(),
  average_time_spent INTEGER,
  UNIQUE(user_id, action_id)
);

-- Recent actions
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

-- Custom shortcuts
CREATE TABLE custom_shortcuts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  action_id TEXT NOT NULL,
  shortcut TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, action_id)
);

-- Create indexes
CREATE INDEX idx_action_usage_stats_user ON action_usage_stats(user_id);
CREATE INDEX idx_recent_actions_user ON recent_actions(user_id);
CREATE INDEX idx_recent_actions_timestamp ON recent_actions(timestamp DESC);
CREATE INDEX idx_custom_shortcuts_user ON custom_shortcuts(user_id);
```

## API Usage

### Track Action Usage

```typescript
import { quickActionsService } from '@/lib/services/ai/quick-actions';

// Initialize service
await quickActionsService.initialize(userId);

// Track when user performs an action
await quickActionsService.trackActionUsage('create-invoice');
```

### Create Custom Action

```typescript
const customAction = await quickActionsService.createCustomAction({
  name: 'Generate Report',
  label: 'Monthly Report',
  icon: 'assessment',
  route: '/reports/monthly',
  category: 'reports',
});
```

### Set Custom Shortcut

```typescript
await quickActionsService.setCustomShortcut('create-invoice', 'Ctrl+Shift+I');
```

### Perform Bulk Operation

```typescript
import { bulkOperationsService } from '@/lib/services/ai/bulk-operations';

const result = await bulkOperationsService.markAllAsPaid(
  ['inv-1', 'inv-2', 'inv-3'],
  new Date(),
  'cash',
  'Bulk payment',
  (progress) => {
    console.log(`Progress: ${progress.percentage}%`);
  }
);

if (result.success) {
  console.log(`Marked ${result.successCount} invoices as paid`);
}
```

## Customization

### Change FAB Position

```tsx
<QuickActionsFAB
  userId={userId}
  position="bottom-left" // or "top-right", "top-left"
/>
```

### Customize Action Categories

```typescript
// Add custom category to system
const action = {
  id: 'custom-action',
  name: 'Custom Action',
  label: 'Custom',
  icon: 'star',
  route: '/custom',
  category: 'custom', // Your custom category
  frequency: 0,
  isCustom: true,
};
```

### Disable Keyboard Shortcuts Temporarily

```typescript
import { keyboardShortcutsService } from '@/lib/services/ai/keyboard-shortcuts';

// Disable
keyboardShortcutsService.setEnabled(false);

// Re-enable
keyboardShortcutsService.setEnabled(true);
```

## Tips & Best Practices

1. **Use Keyboard Shortcuts**: Learn the default shortcuts to work faster
2. **Command Palette**: Press Ctrl+K to quickly find any action
3. **Bulk Operations**: Select multiple items and use bulk actions to save time
4. **Barcode Scanner**: Use a physical barcode scanner for fastest product entry
5. **Recent Actions**: Check recent actions menu to quickly repeat common tasks
6. **Custom Shortcuts**: Create custom shortcuts for your most-used workflows

## Troubleshooting

### Shortcuts Not Working
- Make sure no input field has focus
- Check if shortcuts are enabled in settings
- Verify no browser extension is conflicting

### Barcode Scanner Not Detecting
- Ensure barcode scanner is in keyboard emulation mode
- Check that barcode is at least 8 characters
- Try manual entry if auto-scan fails

### Bulk Operations Slow
- Reduce batch size for better performance
- Check network connection
- Monitor progress indicator

## Support

For more information, see:
- [Full Documentation](./lib/services/ai/QUICK_ACTIONS_README.md)
- [Keyboard Shortcuts Reference](/help/keyboard-shortcuts)
- [Video Tutorials](/help/videos)

## Requirements Met

✅ **26.1** - Quick action menu with 5 most common actions  
✅ **26.2** - Keyboard shortcuts for frequent tasks  
✅ **26.3** - Custom shortcuts support  
✅ **26.4** - Command palette (Ctrl+K)  
✅ **26.5** - Recent actions menu  
✅ **26.6** - Barcode scanner integration  
✅ **26.7** - Bulk operations with confirmation  
