# Barcode Integration Module

## Overview

The Barcode Integration module provides comprehensive barcode and QR code functionality for the ERP system, including generation, scanning, printing, and integration with inventory operations.

## Features

### 1. Barcode Generation
- Automatic barcode generation for products
- Support for multiple formats: EAN-13, EAN-8, UPC-A, Code128
- Unique barcode validation
- Prefix support for custom numbering schemes

### 2. QR Code Generation
- Product information encoding
- Batch and expiry date inclusion
- JSON-based data structure
- Easy parsing and validation

### 3. Barcode Scanning
- Camera-based scanning using device camera
- Support for front and rear cameras
- Flashlight/torch control
- Manual entry fallback
- Real-time barcode detection
- Multiple format support

### 4. Label Printing
- Customizable label sizes (small, medium, large)
- Barcode and QR code options
- Product information inclusion
- Batch and expiry date printing
- Print preview
- Bulk printing support

### 5. Process Integration
- Goods receiving with barcode verification
- Order picking with scan confirmation
- Serial number tracking
- Batch number validation
- Inventory counting

## Components

### BarcodeScanner
Camera-based barcode scanner with manual entry option.

```typescript
import BarcodeScanner from '@/components/barcode/BarcodeScanner';

<BarcodeScanner
  open={scannerOpen}
  onClose={() => setScannerOpen(false)}
  onScan={(barcode) => handleScan(barcode)}
  title="Scan Product Barcode"
  allowManualEntry={true}
/>
```

**Props:**
- `open`: boolean - Controls scanner visibility
- `onClose`: () => void - Close callback
- `onScan`: (barcode: string) => void - Scan result callback
- `title`: string - Scanner dialog title
- `allowManualEntry`: boolean - Enable manual barcode entry

**Features:**
- Real-time camera scanning
- Camera flip (front/rear)
- Flashlight toggle
- Scanning animation
- Error handling
- Manual entry fallback

### BarcodePrinter
Label printing component with customization options.

```typescript
import BarcodePrinter from '@/components/barcode/BarcodePrinter';

<BarcodePrinter
  open={printerOpen}
  onClose={() => setPrinterOpen(false)}
  product={product}
  type="both"
/>
```

**Props:**
- `open`: boolean - Controls printer dialog visibility
- `onClose`: () => void - Close callback
- `product`: Product - Product data for label
- `type`: 'barcode' | 'qrcode' | 'both' - Label type

**Features:**
- Multiple label sizes
- Barcode and QR code options
- Product information inclusion
- Batch and expiry date printing
- Print preview
- Download as image
- Bulk printing

### GoodsReceiving
Goods receiving component with barcode scanning integration.

```typescript
import GoodsReceiving from '@/components/purchase/GoodsReceiving';

<GoodsReceiving
  purchaseOrder={purchaseOrder}
  products={products}
  onComplete={handleComplete}
  onCancel={handleCancel}
  enableBarcodeScanning={true}
/>
```

**Features:**
- Barcode verification during receiving
- Batch number entry
- Serial number tracking
- Expiry date recording
- Location assignment
- Quantity validation

### PickingList (Enhanced)
Order picking component with barcode scanning.

**Features:**
- Camera-based scanning
- Manual entry option
- Serial number tracking
- Batch validation
- Pick verification
- Quantity confirmation

## Services

### barcodeService.ts

#### generateBarcode
Generate a unique barcode for a product.

```typescript
import { generateBarcode } from '@/services/barcodeService';

const { barcode, product, error } = await generateBarcode(supabase, {
  companyId: 'company-id',
  productId: 'product-id',
  format: 'EAN-13',
  prefix: 'PRD'
});
```

#### generateProductQRData
Generate QR code data for a product.

```typescript
import { generateProductQRData } from '@/services/barcodeService';

const qrData = generateProductQRData({
  id: product.id,
  sku: product.sku,
  name: product.name,
  barcode: product.barcode,
  brand: product.brand,
  mrp: product.mrp,
  batch_number: 'BATCH001',
  expiry_date: '2025-12-31'
});
```

#### parseProductQRData
Parse scanned QR code data.

```typescript
import { parseProductQRData } from '@/services/barcodeService';

const { data, error } = parseProductQRData(qrString);
if (data) {
  console.log('Product ID:', data.id);
  console.log('SKU:', data.sku);
}
```

#### searchProductByBarcode
Search for products by barcode.

```typescript
import { searchProductByBarcode } from '@/services/barcodeService';

const { products, error } = await searchProductByBarcode(
  supabase,
  '1234567890123',
  'company-id'
);
```

## Utilities

### barcode.ts

#### validateBarcode
Validate barcode format.

```typescript
import { validateBarcode } from '@/utils/barcode';

const isValid = validateBarcode('1234567890123', 'EAN-13');
```

#### detectBarcodeFormat
Auto-detect barcode format.

```typescript
import { detectBarcodeFormat } from '@/utils/barcode';

const format = detectBarcodeFormat('1234567890123');
// Returns: 'EAN-13'
```

#### formatBarcode
Format barcode for display.

```typescript
import { formatBarcode } from '@/utils/barcode';

const formatted = formatBarcode('1234567890123', 'EAN-13');
// Returns: '1 234567 890123'
```

#### generateTestBarcode
Generate test barcodes.

```typescript
import { generateTestBarcode } from '@/utils/barcode';

const barcode = generateTestBarcode('EAN-13');
```

## Supported Barcode Formats

### EAN-13
- 13 digits
- Check digit validation
- Common for retail products
- Example: 1234567890123

### EAN-8
- 8 digits
- Check digit validation
- Compact format
- Example: 12345678

### UPC-A
- 12 digits
- Check digit validation
- North American standard
- Example: 123456789012

### UPC-E
- 8 digits
- Compressed UPC-A
- Example: 12345678

### Code128
- Alphanumeric
- Variable length
- High density
- Example: ABC123XYZ

### Code39
- Alphanumeric
- Variable length
- Widely supported
- Example: ABC-123

## Database Schema

### barcode_scan_logs
Tracks all barcode scans for analytics.

```sql
CREATE TABLE barcode_scan_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id),
  barcode TEXT NOT NULL,
  scan_type TEXT NOT NULL,
  product_id UUID REFERENCES erp_products(id),
  session_id UUID,
  scanned_by UUID REFERENCES profiles(id),
  scan_result TEXT NOT NULL,
  metadata JSONB,
  scanned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### stock_taking_sessions
Manages inventory counting sessions.

```sql
CREATE TABLE stock_taking_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id),
  session_name TEXT NOT NULL,
  warehouse_id UUID REFERENCES erp_warehouses(id),
  status TEXT NOT NULL DEFAULT 'active',
  started_by UUID REFERENCES profiles(id),
  completed_at TIMESTAMP WITH TIME ZONE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### stock_taking_items
Tracks items counted in sessions.

```sql
CREATE TABLE stock_taking_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID NOT NULL REFERENCES stock_taking_sessions(id),
  product_id UUID NOT NULL REFERENCES erp_products(id),
  warehouse_id UUID REFERENCES erp_warehouses(id),
  system_quantity DECIMAL(15, 4) NOT NULL,
  counted_quantity DECIMAL(15, 4) NOT NULL,
  barcode_scanned TEXT,
  scan_count INTEGER DEFAULT 1,
  scanned_by UUID REFERENCES profiles(id),
  notes TEXT,
  scanned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## Usage Examples

### Example 1: Generate and Print Barcode

```typescript
'use client';

import { useState } from 'react';
import { Button } from '@mui/material';
import { generateBarcode } from '@/services/barcodeService';
import BarcodePrinter from '@/components/barcode/BarcodePrinter';
import { useSupabase } from '@/lib/supabase';

export default function ProductBarcodeManager({ product }) {
  const supabase = useSupabase();
  const [printerOpen, setPrinterOpen] = useState(false);
  const [generating, setGenerating] = useState(false);

  const handleGenerate = async () => {
    setGenerating(true);
    const { barcode, error } = await generateBarcode(supabase, {
      companyId: product.company_id,
      productId: product.id,
      format: 'EAN-13'
    });
    
    if (!error) {
      // Refresh product data
      setPrinterOpen(true);
    }
    setGenerating(false);
  };

  return (
    <>
      <Button onClick={handleGenerate} disabled={generating}>
        Generate Barcode
      </Button>
      <Button onClick={() => setPrinterOpen(true)} disabled={!product.barcode}>
        Print Label
      </Button>
      
      <BarcodePrinter
        open={printerOpen}
        onClose={() => setPrinterOpen(false)}
        product={product}
        type="both"
      />
    </>
  );
}
```

### Example 2: Scan During Inventory Count

```typescript
'use client';

import { useState } from 'react';
import { Button } from '@mui/material';
import BarcodeScanner from '@/components/barcode/BarcodeScanner';
import { searchProductByBarcode } from '@/services/barcodeService';
import { useSupabase } from '@/lib/supabase';

export default function InventoryCounter({ companyId, warehouseId }) {
  const supabase = useSupabase();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [counts, setCounts] = useState({});

  const handleScan = async (barcode) => {
    const { products } = await searchProductByBarcode(
      supabase,
      barcode,
      companyId
    );
    
    if (products.length > 0) {
      const product = products[0];
      setCounts(prev => ({
        ...prev,
        [product.id]: (prev[product.id] || 0) + 1
      }));
    }
  };

  return (
    <>
      <Button onClick={() => setScannerOpen(true)}>
        Start Scanning
      </Button>
      
      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleScan}
        title="Scan Items for Count"
      />
      
      {/* Display counts */}
      <div>
        {Object.entries(counts).map(([productId, count]) => (
          <div key={productId}>
            Product {productId}: {count} units
          </div>
        ))}
      </div>
    </>
  );
}
```

### Example 3: Verify Picking with Barcode

```typescript
import PickingList from '@/components/sales/PickingList';

export default function OrderPickingPage({ salesOrder, products }) {
  const handleComplete = async (pickedItems) => {
    // Process picked items
    console.log('Picked items:', pickedItems);
    
    // Update order status
    // Create inventory transactions
    // Generate packing slip
  };

  return (
    <PickingList
      salesOrder={salesOrder}
      products={products}
      onComplete={handleComplete}
      onCancel={() => router.back()}
      enableBarcodeScanning={true}
    />
  );
}
```

## Browser Compatibility

### Camera Access
- Chrome 53+
- Firefox 36+
- Safari 11+
- Edge 79+

### Required Permissions
- Camera access
- HTTPS connection (required for camera API)

### Mobile Support
- iOS Safari 11+
- Chrome Mobile
- Samsung Internet

## Best Practices

### 1. Barcode Generation
- Use EAN-13 for retail products
- Use Code128 for internal tracking
- Always validate uniqueness
- Store multiple barcode types

### 2. Scanning
- Provide good lighting
- Use rear camera for better quality
- Offer manual entry fallback
- Validate scanned codes

### 3. Label Printing
- Use appropriate label size
- Include essential information only
- Test print before bulk printing
- Use high-quality printers

### 4. Error Handling
- Handle camera permission denials
- Provide clear error messages
- Log scan failures for analysis
- Offer alternative input methods

### 5. Performance
- Limit scan frequency (500ms intervals)
- Clean up camera resources
- Cache product lookups
- Optimize barcode validation

## Troubleshooting

### Camera Not Working
1. Check HTTPS connection
2. Verify camera permissions
3. Try different browser
4. Check device compatibility

### Barcode Not Scanning
1. Improve lighting
2. Clean camera lens
3. Try manual entry
4. Verify barcode format

### Print Quality Issues
1. Check printer settings
2. Use higher resolution
3. Adjust label size
4. Test with different paper

## Future Enhancements

- [ ] Bluetooth barcode scanner support
- [ ] Batch QR code generation
- [ ] Advanced label templates
- [ ] Barcode analytics dashboard
- [ ] Mobile app integration
- [ ] Voice confirmation
- [ ] Augmented reality scanning
- [ ] Multi-barcode scanning
- [ ] Barcode history tracking
- [ ] Integration with weighing scales

## Requirements Met

This implementation satisfies the following requirements:

- **18.1**: Barcode scanning for product identification ✓
- **18.2**: Barcode scanning for order picking verification ✓
- **18.3**: Mobile barcode scanning for stock counts ✓
- **18.4**: Barcode and QR code generation for products ✓
- **18.7**: QR code encoding of product information ✓

## Related Documentation

- [Inventory Transaction Quick Start](./INVENTORY_TRANSACTION_QUICK_START.md)
- [Batch Tracking Quick Start](./BATCH_TRACKING_QUICK_START.md)
- [Order Fulfillment Quick Start](./ORDER_FULFILLMENT_QUICK_START.md)
- [Product Module Quick Start](./PRODUCT_MODULE_QUICK_START.md)
