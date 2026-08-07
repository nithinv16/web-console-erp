# Inline Style Detection Report

## Summary
- Total files scanned: 543
- Files with inline styles: 23
- Total occurrences: 41

## By Severity
- High (static styles): 18
- Medium: 23
- Low (dynamic styles): 0

## By Directory
- components\ai: 9 occurrences
- lib\utils\styles: 7 occurrences
- app\erp\accounting\invoices: 6 occurrences
- components\common: 4 occurrences
- components\barcode: 3 occurrences
- app\finance\reports\balance-sheet: 2 occurrences
- components\hr: 2 occurrences
- components\products: 2 occurrences
- app\dashboard: 1 occurrences
- app\settings\company: 1 occurrences
- app\wholesaler\notifications: 1 occurrences
- app\wholesaler\products\add: 1 occurrences
- components\examples: 1 occurrences
- components\manufacturing: 1 occurrences

## Detailed Occurrences

### app\dashboard\page.tsx
Found 1 inline style(s)

**Line 1152** (high severity)
```
style={{ display: 'none' }}
```
Style content: `display: 'none'`

### app\erp\accounting\invoices\page.tsx
Found 6 inline style(s)

**Line 454** (high severity)
```
<div style="position: fixed; top: 10px; right: 10px; background: #2196f3; color: white; padding: 10px 15px; border-radius: 5px; z-index: 9999; font-family: Arial; font-size: 14px; box-shadow: 0 2px 10px rgba(0,0,0,0.2);">
```
Style content: `position: fixed; top: 10px; right: 10px; background: #2196f3; color: white; padding: 10px 15px; border-radius: 5px; z-index: 9999; font-family: Arial; font-size: 14px; box-shadow: 0 2px 10px rgba(0,0,0,0.2);`

**Line 878** (high severity)
```
<div><strong>Status:</strong> <span style="padding: 4px 12px; border-radius: 20px; background: ${invoice.status === 'paid' ? '#4caf50' : invoice.status === 'sent' ? '#2196f3' : '#ff9800'}; color: white; font-size: 12px;">${invoice.status.toUpperCase()}</span></div>
```
Style content: `padding: 4px 12px; border-radius: 20px; background: ${invoice.status === 'paid' ? '#4caf50' : invoice.status === 'sent' ? '#2196f3' : '#ff9800'}; color: white; font-size: 12px;`

**Line 954** (high severity)
```
<span style="color: #4caf50;">${formatCurrency(invoice.paid_amount)}</span>
```
Style content: `color: #4caf50;`

**Line 958** (high severity)
```
<span style="color: ${(invoice.total_amount || 0) - (invoice.paid_amount || 0) > 0 ? '#f44336' : '#4caf50'};">${formatCurrency((invoice.total_amount || 0) - (invoice.paid_amount || 0))}</span>
```
Style content: `color: ${(invoice.total_amount || 0) - (invoice.paid_amount || 0) > 0 ? '#f44336' : '#4caf50'};`

**Line 966** (high severity)
```
<div style="padding: 15px; background: #f9f9f9; border-radius: 8px; border-left: 4px solid #667eea;">${invoice.notes}</div>
```
Style content: `padding: 15px; background: #f9f9f9; border-radius: 8px; border-left: 4px solid #667eea;`

**Line 973** (high severity)
```
${isPDF ? '<p style="margin-top: 15px; font-size: 12px; opacity: 0.8;">📄 This invoice was generated electronically and is valid without signature.</p>' : ''}
```
Style content: `margin-top: 15px; font-size: 12px; opacity: 0.8;`

### app\finance\reports\balance-sheet\page.tsx
Found 2 inline style(s)

**Line 236** (high severity)
```
<span style={{ color: 'green' }}> ✓ Balanced</span>
```
Style content: `color: 'green'`

**Line 238** (high severity)
```
<span style={{ color: 'red' }}> ✗ Not Balanced</span>
```
Style content: `color: 'red'`

### app\settings\company\page.tsx
Found 1 inline style(s)

**Line 243** (high severity)
```
style={{ display: 'none' }}
```
Style content: `display: 'none'`

### app\wholesaler\notifications\page.tsx
Found 1 inline style(s)

**Line 598** (high severity)
```
<pre style={{ fontSize: '12px', margin: 0 }}>
```
Style content: `fontSize: '12px', margin: 0`

### app\wholesaler\products\add\page.tsx
Found 1 inline style(s)

**Line 323** (high severity)
```
style={{ display: 'none' }}
```
Style content: `display: 'none'`

### components\ai\OnboardingWizard.tsx
Found 1 inline style(s)

**Line 253** (medium severity)
```
<div className="p-6 overflow-y-auto" style={{ maxHeight: 'calc(90vh - 280px)' }}>
```
Style content: `maxHeight: 'calc(90vh - 280px)'`

### components\ai\ProgressSteps.tsx
Found 1 inline style(s)

**Line 283** (medium severity)
```
<div className="flex items-center" style={{ marginTop: compact ? '20px' : '28px' }}>
```
Style content: `marginTop: compact ? '20px' : '28px'`

### components\ai\TutorialOverlay.tsx
Found 1 inline style(s)

**Line 107** (medium severity)
```
style={{ pointerEvents: 'none' }}
```
Style content: `pointerEvents: 'none'`

### components\ai\VoiceButton.tsx
Found 3 inline style(s)

**Line 251** (medium severity)
```
<div className="w-2 h-2 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
```
Style content: `animationDelay: '0ms'`

**Line 252** (medium severity)
```
<div className="w-2 h-2 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
```
Style content: `animationDelay: '150ms'`

**Line 253** (medium severity)
```
<div className="w-2 h-2 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
```
Style content: `animationDelay: '300ms'`

### components\ai\VoiceInputField.tsx
Found 3 inline style(s)

**Line 229** (medium severity)
```
<div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
```
Style content: `animationDelay: '0ms'`

**Line 230** (medium severity)
```
<div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
```
Style content: `animationDelay: '150ms'`

**Line 231** (medium severity)
```
<div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
```
Style content: `animationDelay: '300ms'`

### components\barcode\BarcodePrinter.tsx
Found 3 inline style(s)

**Line 181** (medium severity)
```
).join('<div style="page-break-after: always;"></div>');
```
Style content: `page-break-after: always;`

**Line 407** (medium severity)
```
style={{ maxWidth: '100%', height: 'auto' }}
```
Style content: `maxWidth: '100%', height: 'auto'`

**Line 414** (medium severity)
```
style={{ maxWidth: '60%', height: 'auto' }}
```
Style content: `maxWidth: '60%', height: 'auto'`

### components\common\ConsentManager.tsx
Found 1 inline style(s)

**Line 263** (medium severity)
```
<ul style={{ marginTop: 0 }}>
```
Style content: `marginTop: 0`

### components\common\DataTableWithPagination.tsx
Found 1 inline style(s)

**Line 157** (medium severity)
```
style={{ minWidth: column.minWidth }}
```
Style content: `minWidth: column.minWidth`

### components\common\PushNotificationManager.tsx
Found 1 inline style(s)

**Line 229** (medium severity)
```
<ol style={{ marginTop: 8, marginBottom: 0, paddingLeft: 20 }}>
```
Style content: `marginTop: 8, marginBottom: 0, paddingLeft: 20`

### components\common\SyncStatusIndicator.tsx
Found 1 inline style(s)

**Line 265** (medium severity)
```
<Popper open={popperOpen} anchorEl={anchorEl} placement="bottom-end" style={{ zIndex: 1300 }}>
```
Style content: `zIndex: 1300`

### components\examples\I18nExampleComponent.tsx
Found 1 inline style(s)

**Line 274** (high severity)
```
<pre style={{ overflow: 'auto', padding: '16px', background: '#fff', borderRadius: '4px' }}>
```
Style content: `overflow: 'auto', padding: '16px', background: '#fff', borderRadius: '4px'`

### components\hr\EmployeeDocuments.tsx
Found 1 inline style(s)

**Line 272** (high severity)
```
style={{ display: 'none' }}
```
Style content: `display: 'none'`

### components\hr\EmployeeForm.tsx
Found 1 inline style(s)

**Line 245** (high severity)
```
style={{ display: 'none' }}
```
Style content: `display: 'none'`

### components\manufacturing\ProductionOrderForm.tsx
Found 1 inline style(s)

**Line 270** (high severity)
```
<span style={{ color: 'red' }}>
```
Style content: `color: 'red'`

### components\products\ProductForm.tsx
Found 1 inline style(s)

**Line 645** (high severity)
```
style={{ display: 'none' }}
```
Style content: `display: 'none'`

### components\products\ProductImport.tsx
Found 1 inline style(s)

**Line 234** (high severity)
```
style={{ display: 'none' }}
```
Style content: `display: 'none'`

### lib\utils\styles\inline-style-detector.ts
Found 7 inline style(s)

**Line 109** (medium severity)
```
// Pattern 1: style={{ ... }}
```
Style content: `...`

**Line 112** (medium severity)
```
// Pattern 2: style={...}
```
Style content: `...`

**Line 115** (medium severity)
```
// Pattern 3: HTML style="..."
```
Style content: `...`

**Line 116** (medium severity)
```
const htmlStylePattern = /style="([^"]+)"/g;
```
Style content: `([^`

**Line 124** (medium severity)
```
// Pattern 1: style={{ ... }}
```
Style content: `...`

**Line 139** (medium severity)
```
// Pattern 2: style={variable}
```
Style content: `variable`

**Line 160** (medium severity)
```
// Pattern 3: HTML style="..."
```
Style content: `...`

