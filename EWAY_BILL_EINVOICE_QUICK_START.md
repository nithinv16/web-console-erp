# E-Way Bill and E-Invoice Quick Start Guide

Get started with automated e-way bill and e-invoice generation in 5 minutes.

## Prerequisites

- Node.js 20+ installed
- TypeScript configured
- GST Engine set up
- Valid GSTIN for testing

## Installation

The e-way bill and e-invoice services are already included in the AI services module:

```typescript
import { 
  ewayBillGenerator, 
  einvoiceGenerator, 
  ewayBillTracking 
} from '@/lib/services/ai';
```

## Quick Start: E-Way Bill

### Step 1: Check if E-Way Bill is Required

```typescript
import { ewayBillGenerator } from '@/lib/services/ai/eway-bill-generator';

const invoice = {
  id: 'INV001',
  invoiceNumber: 'INV-2024-001',
  invoiceDate: new Date(),
  invoiceValue: 75000, // ₹75,000
  taxableValue: 63559,
  cgst: 0,
  sgst: 0,
  igst: 11441,
  cess: 0,
  fromGSTIN: '29ABCDE1234F1Z5',
  toGSTIN: '27XYZAB5678G1Z2',
  fromPincode: '560001',
  toPincode: '400001',
  fromState: 'Karnataka',
  toState: 'Maharashtra',
  hsnCode: '8517',
  productDescription: 'Mobile Phones',
  quantity: 10,
  unit: 'NOS',
  isInterstate: true,
};

// Check if e-way bill is required
if (ewayBillGenerator.shouldGenerateEWayBill(invoice)) {
  console.log('E-way bill required for this invoice');
}
```

### Step 2: Generate E-Way Bill

```typescript
const transportDetails = {
  mode: 'road' as const,
  vehicleNumber: 'KA01AB1234',
  transporterId: 'TRANS123',
  transporterName: 'ABC Transport Co.',
};

const ewayBill = await ewayBillGenerator.generateEWayBill(
  invoice,
  transportDetails
);

console.log('E-way bill generated successfully!');
console.log('E-way bill number:', ewayBill.ewbNumber);
console.log('Valid until:', ewayBill.validUpto);
console.log('Status:', ewayBill.status);
```

### Step 3: Track Vehicle

```typescript
import { ewayBillTracking } from '@/lib/services/ai/eway-bill-tracking';

// Start tracking
const tracking = await ewayBillTracking.startTracking(
  ewayBill.ewbNumber,
  ewayBill,
  {
    vehicleNumber: 'KA01AB1234',
    transportMode: 'road',
    fromPlace: 'Bangalore',
    fromState: 'Karnataka',
    toPlace: 'Mumbai',
    toState: 'Maharashtra',
    distance: 850,
  }
);

console.log('Tracking started');
console.log('Expected arrival:', tracking.expectedArrivalDate);
```

### Step 4: Monitor Expiry

```typescript
// Check validity
const validity = await ewayBillTracking.checkValidity(ewayBill.ewbNumber);

console.log('Status:', validity.status);
console.log('Remaining hours:', validity.remainingHours);
console.log('Extension required:', validity.extensionRequired);

// Get all expiring e-way bills
const expiring = await ewayBillTracking.getExpiringEWayBills(24);

expiring.forEach((alert) => {
  console.log(`⚠️ ${alert.alertLevel.toUpperCase()}: ${alert.alertMessage}`);
  console.log(`   E-way bill: ${alert.ewbNumber}`);
  console.log(`   Vehicle: ${alert.vehicleNumber}`);
  console.log(`   Action: ${alert.suggestedAction}`);
});
```

## Quick Start: E-Invoice

### Step 1: Check if E-Invoice is Mandatory

```typescript
import { einvoiceGenerator } from '@/lib/services/ai/einvoice-generator';

const annualTurnover = 60000000; // ₹6 crores
const supplyType = 'B2B';

if (einvoiceGenerator.isEInvoiceMandatory(annualTurnover, supplyType)) {
  console.log('E-invoice is mandatory for this business');
}
```

### Step 2: Prepare Invoice Data

```typescript
const invoiceData = {
  documentType: 'INV' as const,
  documentNumber: 'INV-2024-001',
  documentDate: '15/01/2024',
  
  // Supplier
  supplierGSTIN: '29ABCDE1234F1Z5',
  supplierLegalName: 'ABC Private Limited',
  supplierTradeName: 'ABC Electronics',
  supplierAddress1: '123 MG Road',
  supplierLocation: 'Bangalore',
  supplierPincode: '560001',
  supplierStateCode: '29',
  
  // Buyer
  buyerGSTIN: '27XYZAB5678G1Z2',
  buyerLegalName: 'XYZ Corporation',
  buyerTradeName: 'XYZ Retail',
  buyerAddress1: '456 Linking Road',
  buyerLocation: 'Mumbai',
  buyerPincode: '400001',
  buyerStateCode: '27',
  
  // Items
  items: [{
    itemSerialNumber: 1,
    productDescription: 'Samsung Galaxy S24',
    isService: 'N' as const,
    hsnCode: '8517',
    quantity: 10,
    unit: 'NOS',
    unitPrice: 6355.93,
    totalAmount: 63559.30,
    assessableValue: 63559.30,
    gstRate: 18,
    igstAmount: 11440.67,
    cgstAmount: 0,
    sgstAmount: 0,
    totalItemValue: 75000,
  }],
  
  // Totals
  totalAssessableValue: 63559.30,
  totalCGST: 0,
  totalSGST: 0,
  totalIGST: 11440.67,
  totalCess: 0,
  totalOtherCharges: 0,
  totalInvoiceValue: 75000,
  roundOffAmount: 0,
  
  supplyType: 'B2B' as const,
  reverseCharge: 'N' as const,
  placeOfSupply: '27',
};
```

### Step 3: Generate E-Invoice

```typescript
const einvoice = await einvoiceGenerator.generateEInvoice(invoiceData);

console.log('E-invoice generated successfully!');
console.log('IRN:', einvoice.irn);
console.log('Acknowledgement Number:', einvoice.ackNumber);
console.log('Acknowledgement Date:', einvoice.ackDate);
console.log('Status:', einvoice.status);
```

### Step 4: Use QR Code

```typescript
// Get QR code data
const qrCode = einvoice.signedQRCode;

// Decode QR code
const qrData = einvoiceGenerator.decodeQRCode(qrCode);

console.log('QR Code contains:');
console.log('- IRN:', qrData.irn);
console.log('- Invoice Number:', qrData.docNo);
console.log('- Invoice Date:', qrData.docDt);
console.log('- Invoice Value:', qrData.invVal);

// In your UI, display this QR code on the invoice
// Use a QR code library like 'qrcode' to generate the image
```

## Combined Generation: E-Invoice + E-Way Bill

For interstate B2B transactions >₹50,000, generate both together:

```typescript
const einvoiceWithEWB = await einvoiceGenerator.generateEInvoiceWithEWayBill(
  invoiceData,
  {
    mode: 'road',
    vehicleNumber: 'KA01AB1234',
    distance: 850,
  }
);

console.log('E-invoice IRN:', einvoiceWithEWB.irn);
console.log('E-way bill number:', einvoiceWithEWB.ewbNumber);
console.log('E-way bill valid till:', einvoiceWithEWB.ewbValidTill);

// Start tracking
await ewayBillTracking.startTracking(
  einvoiceWithEWB.ewbNumber!,
  {
    ewbNumber: einvoiceWithEWB.ewbNumber!,
    ewbDate: einvoiceWithEWB.ewbDate!,
    validUpto: einvoiceWithEWB.ewbValidTill!,
    status: 'active',
    generatedBy: invoiceData.supplierGSTIN,
  },
  {
    vehicleNumber: 'KA01AB1234',
    transportMode: 'road',
    fromPlace: 'Bangalore',
    fromState: 'Karnataka',
    toPlace: 'Mumbai',
    toState: 'Maharashtra',
    distance: 850,
  }
);
```

## Common Operations

### Update Vehicle Number

```typescript
await ewayBillTracking.updateVehicleNumber({
  ewbNumber: '123456789012',
  newVehicleNumber: 'MH01CD5678',
  fromPlace: 'Pune',
  fromState: 'Maharashtra',
  reasonCode: 'TRANSHIPMENT',
  reasonRemark: 'Vehicle changed at Pune hub due to breakdown',
  transMode: 'road',
});

console.log('Vehicle number updated successfully');
```

### Cancel E-Way Bill

```typescript
await ewayBillGenerator.cancelEWayBill({
  ewbNumber: '123456789012',
  cancelReason: 'order_cancelled',
  cancelRemarks: 'Customer cancelled the order',
  cancelDate: new Date(),
});

console.log('E-way bill cancelled');
```

### Cancel E-Invoice

```typescript
await einvoiceGenerator.cancelEInvoice({
  irn: 'abc123...xyz789',
  cancelReason: 'data_entry_mistake',
  cancelRemarks: 'Wrong GSTIN entered',
});

console.log('E-invoice cancelled');
```

### Mark Delivery Complete

```typescript
await ewayBillTracking.markDelivered(
  '123456789012',
  new Date() // Actual delivery date
);

console.log('Shipment marked as delivered');
```

## Dashboard Integration

### Display Active Shipments

```typescript
const activeShipments = ewayBillTracking.getActiveShipments();

console.log(`Active shipments: ${activeShipments.length}`);

activeShipments.forEach((shipment) => {
  console.log(`E-way bill: ${shipment.ewbNumber}`);
  console.log(`Vehicle: ${shipment.vehicleNumber}`);
  console.log(`From: ${shipment.fromPlace} → To: ${shipment.toPlace}`);
  console.log(`Status: ${shipment.status}`);
  console.log(`Expected arrival: ${shipment.expectedArrivalDate}`);
});
```

### Display Expiry Alerts

```typescript
const alerts = await ewayBillTracking.getExpiringEWayBills(48);

// Group by alert level
const critical = alerts.filter(a => a.alertLevel === 'critical');
const warning = alerts.filter(a => a.alertLevel === 'warning');
const info = alerts.filter(a => a.alertLevel === 'info');

console.log(`🔴 Critical: ${critical.length}`);
console.log(`🟡 Warning: ${warning.length}`);
console.log(`🔵 Info: ${info.length}`);
```

## Error Handling

```typescript
try {
  const ewayBill = await ewayBillGenerator.generateEWayBill(invoice, transportDetails);
} catch (error) {
  if (error.message.includes('threshold')) {
    console.log('ℹ️ E-way bill not required (below ₹50,000)');
  } else if (error.message.includes('expired')) {
    console.error('❌ E-way bill has expired');
  } else if (error.message.includes('Invalid')) {
    console.error('❌ Validation error:', error.message);
  } else {
    console.error('❌ Generation failed:', error.message);
  }
}
```

## Testing

```typescript
// Clear test data before running tests
ewayBillGenerator.clearRecords();
einvoiceGenerator.clearRecords();
ewayBillTracking.clearRecords();

// Run your tests
describe('E-Way Bill System', () => {
  it('should generate e-way bill', async () => {
    const ewayBill = await ewayBillGenerator.generateEWayBill(testInvoice, testTransport);
    expect(ewayBill.ewbNumber).toBeDefined();
    expect(ewayBill.status).toBe('active');
  });
});
```

## Next Steps

1. **Set up portal credentials**: Configure GST portal and IRP credentials
2. **Implement UI components**: Create forms for invoice and transport details
3. **Set up notifications**: Configure SMS/email alerts for expiry
4. **Enable monitoring**: Set up dashboard for tracking shipments
5. **Test thoroughly**: Test with various scenarios before production

## Common Issues

### Issue: "E-way bill not required"
**Solution**: Check if invoice value >₹50,000 and is interstate

### Issue: "Invalid vehicle number format"
**Solution**: Use format XX00XX0000 (e.g., DL01AB1234)

### Issue: "Cannot update expired e-way bill"
**Solution**: E-way bills cannot be updated after expiry

### Issue: "Maximum updates exceeded"
**Solution**: Only 3 vehicle updates allowed per day

### Issue: "Cancellation window expired"
**Solution**: E-way bills can only be cancelled within 24 hours

## Support

- Documentation: `/lib/services/ai/EWAY_BILL_EINVOICE_README.md`
- GST Helpdesk: 1800-103-4786
- E-way bill portal: https://ewaybillgst.gov.in/
- E-invoice portal: https://einvoice1.gst.gov.in/

## Resources

- [GST E-Way Bill Rules](https://www.gst.gov.in/help/ewb)
- [E-Invoice Guidelines](https://einvoice1.gst.gov.in/)
- [HSN Code List](https://www.gst.gov.in/help/hsn)
- [State Codes](https://www.gst.gov.in/help/statecodes)

---

**Ready to go!** Start generating e-way bills and e-invoices automatically. 🚀
