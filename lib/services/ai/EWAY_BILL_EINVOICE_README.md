# E-Way Bill and E-Invoice System

Comprehensive automated e-way bill and e-invoice generation system for Indian GST compliance.

## Overview

This system provides end-to-end automation for:
- **E-Way Bill Generation**: Automatic generation for invoices >₹50,000 interstate
- **E-Invoice Generation**: IRN and QR code generation for B2B transactions
- **Vehicle Tracking**: Real-time tracking and Part-B updates
- **Expiry Alerts**: Proactive alerts for long-distance shipments
- **Portal Integration**: Seamless integration with government portals

## Requirements Covered

- **Requirement 10.6**: E-way bill auto-generation and distance calculation
- **Requirement 10.7**: Vehicle tracking, validity checking, and expiry alerts
- **Requirement 10.8**: E-invoice generation with IRN and QR code

## Components

### 1. E-Way Bill Generator (`eway-bill-generator.ts`)

Handles automatic e-way bill generation and management.

#### Key Features

- **Automatic Generation**: Auto-generates e-way bills for qualifying invoices
- **Distance Calculation**: Calculates distance between pincodes using Haversine formula
- **Validity Calculation**: Determines validity based on distance (24 hours per 100 km)
- **Portal Integration**: Submits to e-way bill portal API
- **Cancellation**: Supports e-way bill cancellation within 24 hours

#### Usage Example

```typescript
import { ewayBillGenerator, Invoice } from './eway-bill-generator';

// Check if e-way bill is required
const invoice: Invoice = {
  id: 'INV001',
  invoiceNumber: 'INV-2024-001',
  invoiceDate: new Date(),
  invoiceValue: 75000, // ₹75,000
  fromState: 'Delhi',
  toState: 'Maharashtra',
  isInterstate: true,
  // ... other fields
};

if (ewayBillGenerator.shouldGenerateEWayBill(invoice)) {
  // Generate e-way bill
  const ewayBill = await ewayBillGenerator.generateEWayBill(invoice, {
    mode: 'road',
    vehicleNumber: 'DL01AB1234',
    transporterId: 'TRANS123',
    transporterName: 'ABC Transport',
  });

  console.log('E-way bill generated:', ewayBill.ewbNumber);
  console.log('Valid until:', ewayBill.validUpto);
}

// Check validity
const validity = await ewayBillGenerator.checkEWayBillValidity('123456789012');
console.log('Remaining hours:', validity.remainingHours);

// Update vehicle details
await ewayBillGenerator.updateVehicleDetails({
  ewbNumber: '123456789012',
  vehicleNumber: 'MH01CD5678',
  fromPlace: 'Mumbai',
  fromState: 'Maharashtra',
  reasonCode: 'TRANSHIPMENT',
  reasonRemark: 'Changed vehicle at Mumbai hub',
  transMode: 'road',
});
```

#### E-Way Bill Thresholds

- **Interstate**: Required for invoices >₹50,000
- **Intrastate**: Required in specific states (Gujarat, Karnataka, UP, etc.) for invoices >₹50,000

#### Validity Rules

- Up to 100 km: 1 day (24 hours)
- For every additional 100 km: 1 additional day
- Over-dimensional cargo: 1 day per 20 km

### 2. E-Invoice Generator (`einvoice-generator.ts`)

Handles e-invoice generation with IRN and QR code.

#### Key Features

- **IRN Generation**: Generates 64-character Invoice Reference Number
- **QR Code**: Creates signed QR code with invoice details
- **IRP Integration**: Submits to Invoice Registration Portal
- **Validation**: Validates invoice data before submission
- **Cancellation**: Supports cancellation within 24 hours
- **Combined Generation**: Can generate e-invoice with e-way bill together

#### Usage Example

```typescript
import { einvoiceGenerator, EInvoiceData } from './einvoice-generator';

// Prepare invoice data
const invoiceData: EInvoiceData = {
  documentType: 'INV',
  documentNumber: 'INV-2024-001',
  documentDate: '15/01/2024',
  
  // Supplier details
  supplierGSTIN: '29ABCDE1234F1Z5',
  supplierLegalName: 'ABC Pvt Ltd',
  supplierTradeName: 'ABC Store',
  supplierAddress1: '123 Main Street',
  supplierLocation: 'Bangalore',
  supplierPincode: '560001',
  supplierStateCode: '29',
  
  // Buyer details
  buyerGSTIN: '27XYZAB5678G1Z2',
  buyerLegalName: 'XYZ Corp',
  buyerTradeName: 'XYZ Retail',
  buyerAddress1: '456 Park Road',
  buyerLocation: 'Mumbai',
  buyerPincode: '400001',
  buyerStateCode: '27',
  
  // Items
  items: [{
    itemSerialNumber: 1,
    productDescription: 'Product A',
    isService: 'N',
    hsnCode: '8517',
    quantity: 10,
    unit: 'NOS',
    unitPrice: 1000,
    totalAmount: 10000,
    assessableValue: 10000,
    gstRate: 18,
    igstAmount: 1800,
    cgstAmount: 0,
    sgstAmount: 0,
    totalItemValue: 11800,
  }],
  
  // Value details
  totalAssessableValue: 10000,
  totalCGST: 0,
  totalSGST: 0,
  totalIGST: 1800,
  totalCess: 0,
  totalOtherCharges: 0,
  totalInvoiceValue: 11800,
  roundOffAmount: 0,
  
  supplyType: 'B2B',
  reverseCharge: 'N',
  placeOfSupply: '27',
};

// Generate e-invoice
const einvoice = await einvoiceGenerator.generateEInvoice(invoiceData);

console.log('IRN:', einvoice.irn);
console.log('Acknowledgement Number:', einvoice.ackNumber);
console.log('QR Code:', einvoice.signedQRCode);

// Validate IRN
const validation = await einvoiceGenerator.validateIRN(einvoice.irn);
console.log('Valid:', validation.valid);
console.log('Active:', validation.active);

// Generate with e-way bill
const einvoiceWithEWB = await einvoiceGenerator.generateEInvoiceWithEWayBill(
  invoiceData,
  {
    mode: 'road',
    vehicleNumber: 'MH01AB1234',
    distance: 1500,
  }
);

console.log('E-way bill number:', einvoiceWithEWB.ewbNumber);
```

#### E-Invoice Mandatory Criteria

- Businesses with annual turnover >₹50 crores
- All B2B transactions
- All export transactions
- All SEZ supplies

#### IRN Structure

- 64-character hash generated by IRP
- SHA-256 hash of: GSTIN + DocType + DocNo + DocDate
- Unique for each invoice
- Cannot be reused

### 3. Vehicle Tracking Service (`eway-bill-tracking.ts`)

Comprehensive vehicle tracking and monitoring for e-way bills.

#### Key Features

- **Real-time Tracking**: Track vehicle location and status
- **Part-B Updates**: Update vehicle number during transit
- **Expiry Alerts**: Multi-level alerts (Info, Warning, Critical)
- **Consolidated Shipments**: Track multiple e-way bills on one vehicle
- **Update History**: Complete audit trail of vehicle changes
- **Validity Monitoring**: Continuous monitoring of e-way bill validity

#### Usage Example

```typescript
import { ewayBillTracking } from './eway-bill-tracking';

// Start tracking
const tracking = await ewayBillTracking.startTracking(
  '123456789012',
  ewayBill,
  {
    vehicleNumber: 'DL01AB1234',
    transportMode: 'road',
    fromPlace: 'Delhi',
    fromState: 'Delhi',
    toPlace: 'Mumbai',
    toState: 'Maharashtra',
    distance: 1400,
  }
);

// Update vehicle number
await ewayBillTracking.updateVehicleNumber({
  ewbNumber: '123456789012',
  newVehicleNumber: 'MH01CD5678',
  fromPlace: 'Surat',
  fromState: 'Gujarat',
  reasonCode: 'TRANSHIPMENT',
  reasonRemark: 'Vehicle changed at Surat hub',
  transMode: 'road',
});

// Check validity
const validity = await ewayBillTracking.checkValidity('123456789012');
console.log('Status:', validity.status);
console.log('Remaining hours:', validity.remainingHours);
console.log('Extension required:', validity.extensionRequired);

// Get expiring e-way bills
const expiring = await ewayBillTracking.getExpiringEWayBills(24);
expiring.forEach((alert) => {
  console.log(`Alert: ${alert.alertLevel}`);
  console.log(`E-way bill: ${alert.ewbNumber}`);
  console.log(`Remaining: ${alert.remainingHours} hours`);
  console.log(`Action: ${alert.suggestedAction}`);
});

// Mark as delivered
await ewayBillTracking.markDelivered('123456789012', new Date());

// Get tracking history
const history = ewayBillTracking.getVehicleUpdateHistory('123456789012');
history.forEach((update) => {
  console.log(`${update.updateDate}: ${update.oldVehicleNumber} → ${update.newVehicleNumber}`);
  console.log(`Reason: ${update.reasonRemark}`);
});
```

#### Alert Levels

- **Info (48 hours)**: Monitor shipment progress
- **Warning (24 hours)**: Consider extending if delayed
- **Critical (12 hours)**: Immediate action required

#### Vehicle Update Limits

- Maximum 3 updates per day per e-way bill
- Updates allowed only for valid e-way bills
- Requires reason code and remarks

## Integration with GST Engine

The e-way bill and e-invoice systems integrate seamlessly with the GST Engine:

```typescript
import { gstEngine } from './gst-engine';
import { ewayBillGenerator } from './eway-bill-generator';
import { einvoiceGenerator } from './einvoice-generator';

// Classify transaction
const classification = await gstEngine.classifyTransaction({
  type: 'sale',
  sellerGSTIN: '29ABCDE1234F1Z5',
  buyerGSTIN: '27XYZAB5678G1Z2',
  hsnCode: '8517',
  productDescription: 'Mobile Phone',
  taxableValue: 50000,
  invoiceNumber: 'INV-001',
  invoiceDate: new Date(),
  sellerState: 'Karnataka',
  buyerState: 'Maharashtra',
});

// Generate e-invoice if mandatory
if (einvoiceGenerator.isEInvoiceMandatory(annualTurnover, 'B2B')) {
  const einvoice = await einvoiceGenerator.generateEInvoice(invoiceData);
  
  // Generate e-way bill if required
  if (ewayBillGenerator.shouldGenerateEWayBill(invoice)) {
    const ewayBill = await ewayBillGenerator.generateEWayBill(invoice, transportDetails);
    
    // Start tracking
    await ewayBillTracking.startTracking(ewayBill.ewbNumber, ewayBill, vehicleDetails);
  }
}
```

## Portal Integration

### E-Way Bill Portal

- **Base URL**: `https://ewaybillgst.gov.in/`
- **Authentication**: Username, password, and OTP
- **API Endpoints**:
  - Generate e-way bill
  - Update vehicle (Part-B)
  - Cancel e-way bill
  - Check validity
  - Extend validity

### Invoice Registration Portal (IRP)

- **Base URL**: `https://einvoice1.gst.gov.in/`
- **Authentication**: GSTIN, username, password, and OTP
- **API Endpoints**:
  - Generate IRN
  - Cancel IRN
  - Get IRN details
  - Generate e-way bill from IRN

## Error Handling

All services implement comprehensive error handling:

```typescript
try {
  const ewayBill = await ewayBillGenerator.generateEWayBill(invoice, transportDetails);
} catch (error) {
  if (error.message.includes('threshold')) {
    console.log('E-way bill not required for this invoice');
  } else if (error.message.includes('expired')) {
    console.log('Cannot update expired e-way bill');
  } else {
    console.error('E-way bill generation failed:', error);
  }
}
```

## Testing

```typescript
import { ewayBillGenerator, einvoiceGenerator, ewayBillTracking } from './ai';

// Clear test data
ewayBillGenerator.clearRecords();
einvoiceGenerator.clearRecords();
ewayBillTracking.clearRecords();

// Run tests
describe('E-Way Bill Generator', () => {
  it('should generate e-way bill for interstate invoice >50k', async () => {
    const invoice = createTestInvoice({ value: 75000, interstate: true });
    const ewayBill = await ewayBillGenerator.generateEWayBill(invoice, transportDetails);
    expect(ewayBill.ewbNumber).toBeDefined();
  });

  it('should calculate distance correctly', async () => {
    const distance = await ewayBillGenerator.calculateDistance('110001', '400001');
    expect(distance).toBeGreaterThan(0);
  });
});
```

## Best Practices

1. **Always validate before generation**: Check if e-way bill/e-invoice is required
2. **Store records locally**: Maintain local copies for offline access
3. **Monitor expiry**: Set up automated alerts for expiring e-way bills
4. **Update promptly**: Update vehicle details immediately when changed
5. **Handle errors gracefully**: Implement retry logic for portal API calls
6. **Maintain audit trail**: Log all operations for compliance
7. **Test thoroughly**: Test with various scenarios before production

## Compliance Notes

- E-way bills must be generated before goods movement
- E-invoices must be generated before invoice issuance
- Both can be cancelled only within 24 hours
- Vehicle updates limited to 3 per day
- Validity cannot be extended after expiry
- IRN is permanent and cannot be changed
- QR code must be printed on invoice

## Support

For issues or questions:
- Check error messages for specific guidance
- Review portal documentation
- Contact GST helpdesk: 1800-103-4786
- Email: helpdesk@gst.gov.in

## Version History

- **v1.0.0** (2024-01-15): Initial implementation
  - E-way bill generation
  - E-invoice generation with IRN
  - Vehicle tracking
  - Expiry alerts
  - Portal integration

## License

Internal use only. Complies with Indian GST regulations.
