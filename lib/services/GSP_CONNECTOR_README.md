# GSP Connector Service

## Overview

The GSP (GST Suvidha Provider) Connector Service integrates with the NIC e-invoice portal via GSP API for IRN (Invoice Reference Number) generation. This service handles authentication, API calls, and error handling for e-invoice operations.

## Features

- **Authentication Management**: Automatic token management with 6-hour validity
- **E-Invoice Generation**: Generate IRN with QR code and signed invoice
- **E-Invoice Cancellation**: Cancel previously generated IRNs
- **E-Invoice Retrieval**: Fetch e-invoice details by IRN
- **Connection Testing**: Verify GSP API connectivity and credentials
- **Error Handling**: Comprehensive error handling with retry logic
- **Timeout Management**: Configurable timeouts for API calls

## Requirements

Validates: Requirements 7.1, 7.2

## Configuration

### Environment Variables

```env
GSP_API_URL=https://gsp.adaequare.com/gsp
GSP_USERNAME=your_username
GSP_PASSWORD=your_password
GSP_GSTIN=your_gstin
```

### Programmatic Configuration

```typescript
import { getGSPConnector } from '@/lib/services/gsp-connector';

const gspConnector = getGSPConnector({
  apiUrl: 'https://gsp.adaequare.com/gsp',
  username: 'your_username',
  password: 'your_password',
  gstin: 'your_gstin',
  timeout: 30000, // 30 seconds
});
```

## Usage

### 1. Test Connection

```typescript
import { getGSPConnector } from '@/lib/services/gsp-connector';

const gspConnector = getGSPConnector();

const result = await gspConnector.testConnection();
if (result.success) {
  console.log('GSP connection successful');
} else {
  console.error('GSP connection failed:', result.message);
}
```

### 2. Generate E-Invoice

```typescript
import { getGSPConnector } from '@/lib/services/gsp-connector';
import type { EInvoiceRequest } from '@/lib/services/gsp-connector';

const gspConnector = getGSPConnector();

const invoiceRequest: EInvoiceRequest = {
  version: '1.1',
  tranDtls: {
    taxSch: 'GST',
    supTyp: 'B2B',
  },
  docDtls: {
    typ: 'INV',
    no: 'INV-2024-001',
    dt: '01/01/2024',
  },
  sellerDtls: {
    gstin: '29AABCT1332L000',
    lglNm: 'ABC Company Pvt Ltd',
    addr1: '123 Main Street',
    loc: 'Bangalore',
    pin: 560001,
    stcd: '29',
  },
  buyerDtls: {
    gstin: '29AABCT1332L001',
    lglNm: 'XYZ Company Pvt Ltd',
    pos: '29',
    addr1: '456 Market Road',
    loc: 'Bangalore',
    pin: 560002,
    stcd: '29',
  },
  itemList: [
    {
      slNo: '1',
      prdDesc: 'Product 1',
      isServc: 'N',
      hsnCd: '1001',
      qty: 10,
      unit: 'PCS',
      unitPrice: 100,
      totAmt: 1000,
      assAmt: 1000,
      gstRt: 18,
      cgstAmt: 90,
      sgstAmt: 90,
      totItemVal: 1180,
    },
  ],
  valDtls: {
    assVal: 1000,
    cgstVal: 90,
    sgstVal: 90,
    totInvVal: 1180,
  },
};

const response = await gspConnector.generateEInvoice(invoiceRequest);

if (response.status === 'success') {
  console.log('IRN:', response.irn);
  console.log('Acknowledgement No:', response.ackNo);
  console.log('QR Code:', response.signedQRCode);
} else {
  console.error('Error:', response.error);
}
```

### 3. Cancel E-Invoice

```typescript
import { getGSPConnector } from '@/lib/services/gsp-connector';

const gspConnector = getGSPConnector();

const cancelRequest = {
  irn: '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
  cnlRsn: '2', // Data Entry Mistake
  cnlRem: 'Incorrect amount entered',
};

const response = await gspConnector.cancelEInvoice(cancelRequest);

if (response.status === 'success') {
  console.log('E-Invoice cancelled successfully');
  console.log('Cancellation Date:', response.cancelDate);
} else {
  console.error('Cancellation failed:', response.error);
}
```

### 4. Get E-Invoice by IRN

```typescript
import { getGSPConnector } from '@/lib/services/gsp-connector';

const gspConnector = getGSPConnector();

const irn = '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef';
const response = await gspConnector.getEInvoiceByIRN(irn);

if (response.status === 'success') {
  console.log('E-Invoice details:', response);
} else {
  console.error('Failed to retrieve e-invoice:', response.error);
}
```

## API Reference

### GSPConnectorService

#### Methods

##### `authenticate(): Promise<GSPAuthResponse>`

Authenticates with GSP API and returns an authentication token valid for 6 hours.

**Returns:**
- `GSPAuthResponse` - Authentication result with token and expiry

##### `generateEInvoice(request: EInvoiceRequest): Promise<EInvoiceResponse>`

Generates an e-invoice (IRN) by submitting invoice data to GSP.

**Parameters:**
- `request: EInvoiceRequest` - Invoice data in GSP format

**Returns:**
- `EInvoiceResponse` - IRN, acknowledgement number, QR code, and signed invoice

##### `cancelEInvoice(request: CancelEInvoiceRequest): Promise<CancelEInvoiceResponse>`

Cancels a previously generated e-invoice.

**Parameters:**
- `request: CancelEInvoiceRequest` - IRN and cancellation reason

**Returns:**
- `CancelEInvoiceResponse` - Cancellation confirmation

##### `getEInvoiceByIRN(irn: string): Promise<EInvoiceResponse>`

Retrieves e-invoice details using IRN.

**Parameters:**
- `irn: string` - Invoice Reference Number

**Returns:**
- `EInvoiceResponse` - E-invoice details

##### `testConnection(): Promise<{ success: boolean; message: string }>`

Tests GSP API connectivity and credential validity.

**Returns:**
- Object with success status and message

## Error Handling

The service provides comprehensive error handling:

### Error Types

1. **AUTH_FAILED**: Authentication with GSP failed
2. **GENERATION_FAILED**: E-invoice generation failed
3. **CANCELLATION_FAILED**: E-invoice cancellation failed
4. **RETRIEVAL_FAILED**: Failed to retrieve e-invoice
5. **SYSTEM_ERROR**: System or network error

### Error Response Format

```typescript
{
  status: 'error',
  error: {
    code: 'ERROR_CODE',
    message: 'Error message',
    details: 'Additional details (optional)'
  }
}
```

### Handling Errors

```typescript
const response = await gspConnector.generateEInvoice(request);

if (response.status === 'error') {
  switch (response.error?.code) {
    case 'AUTH_FAILED':
      // Handle authentication failure
      console.error('Authentication failed:', response.error.message);
      break;
    case 'GENERATION_FAILED':
      // Handle generation failure
      console.error('Generation failed:', response.error.message);
      // Show error to user, allow corrections
      break;
    case 'SYSTEM_ERROR':
      // Handle system error
      console.error('System error:', response.error.message);
      // Retry or queue for later
      break;
    default:
      console.error('Unknown error:', response.error);
  }
}
```

## Cancellation Reasons

When cancelling an e-invoice, use one of these reason codes:

- `1` - Duplicate
- `2` - Data Entry Mistake
- `3` - Order Cancelled
- `4` - Others

## Best Practices

1. **Token Management**: The service automatically manages authentication tokens. No need to manually refresh.

2. **Timeout Configuration**: Adjust timeout based on network conditions:
   ```typescript
   const gspConnector = getGSPConnector({ timeout: 60000 }); // 60 seconds
   ```

3. **Error Retry**: Implement retry logic for transient errors:
   ```typescript
   async function generateWithRetry(request: EInvoiceRequest, maxRetries = 3) {
     for (let i = 0; i < maxRetries; i++) {
       const response = await gspConnector.generateEInvoice(request);
       if (response.status === 'success') return response;
       if (i < maxRetries - 1) await new Promise(r => setTimeout(r, 1000 * (i + 1)));
     }
     throw new Error('Failed after retries');
   }
   ```

4. **Logging**: Log all GSP interactions for audit purposes:
   ```typescript
   const response = await gspConnector.generateEInvoice(request);
   await logGSPInteraction({
     action: 'generate_einvoice',
     request,
     response,
     timestamp: new Date(),
   });
   ```

5. **Testing**: Use GSP sandbox environment for testing:
   ```typescript
   const gspConnector = getGSPConnector({
     apiUrl: 'https://gsp-sandbox.adaequare.com/gsp',
   });
   ```

## Troubleshooting

### Common Issues

1. **Authentication Fails**
   - Verify GSP credentials in environment variables
   - Check if GSTIN is correct
   - Ensure GSP account is active

2. **Timeout Errors**
   - Increase timeout value
   - Check network connectivity
   - Verify GSP API status

3. **Invalid Invoice Data**
   - Validate all required fields
   - Check GSTIN format (15 characters)
   - Verify HSN codes
   - Ensure amounts match calculations

4. **IRN Generation Fails**
   - Check if invoice already has IRN
   - Verify invoice date is not future date
   - Ensure buyer GSTIN is valid
   - Check if invoice amount exceeds threshold

## Security Considerations

1. **Credential Storage**: Store GSP credentials securely in environment variables
2. **Token Security**: Authentication tokens are stored in memory only
3. **HTTPS**: Always use HTTPS for GSP API calls
4. **Audit Trail**: Log all GSP interactions for compliance
5. **Access Control**: Restrict GSP operations to authorized users only

## Performance

- **Token Caching**: Authentication tokens are cached for 6 hours
- **Timeout**: Default 30 seconds, configurable
- **Retry Logic**: Implement application-level retry for transient failures
- **Rate Limiting**: Respect GSP API rate limits (check GSP documentation)

## Support

For GSP-specific issues:
- Contact your GSP provider support
- Check GSP API documentation
- Verify GSP service status

For service implementation issues:
- Check error logs
- Review configuration
- Test connection using `testConnection()` method

## Related Services

- `e-invoice-generator.ts` - High-level e-invoice generation service
- `e-waybill-generator.ts` - E-waybill generation service
- `invoice.ts` - Invoice management service

## Version History

- **v1.0.0** - Initial implementation with authentication, generation, cancellation, and retrieval
