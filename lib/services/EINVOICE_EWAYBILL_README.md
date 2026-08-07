# E-Invoice & E-Waybill Services

## Overview

Complete implementation of e-invoice and e-waybill services for Indian GST compliance. This module provides automatic IRN generation, e-waybill creation, comprehensive error handling, tracking, and audit capabilities.

## Services

### 1. GSP Connector (`gsp-connector.ts`)
**Purpose:** Low-level GSP API integration

**Key Features:**
- Authentication with 6-hour token validity
- E-invoice generation, cancellation, retrieval
- Connection testing
- Automatic token refresh
- Timeout management

**Usage:**
```typescript
import { getGSPConnector } from '@/lib/services/gsp-connector';

const gsp = getGSPConnector();
const result = await gsp.generateEInvoice(invoiceData);
```

**Documentation:** `GSP_CONNECTOR_README.md`

### 2. E-Invoice Generator (`e-invoice-generator.ts`)
**Purpose:** High-level e-invoice generation service

**Key Features:**
- Auto-generation for B2B invoices above ₹10 lakh
- IRN generation within 30 seconds
- QR code and signed invoice attachment
- Automatic retry for failures
- Audit logging

**Usage:**
```typescript
import { getEInvoiceGenerator } from '@/lib/services/e-invoice-generator';

const generator = getEInvoiceGenerator();
const result = await generator.generateEInvoice(invoiceId);
```

### 3. E-Invoice Error Handler (`e-invoice-error-handler.ts`)
**Purpose:** Comprehensive error handling and retry logic

**Key Features:**
- Error categorization (5 categories, 4 severity levels)
- User-friendly error messages
- Automatic retry with exponential backoff
- Critical error notifications
- Error statistics and reporting

**Usage:**
```typescript
import { getEInvoiceErrorHandler } from '@/lib/services/e-invoice-error-handler';

const handler = getEInvoiceErrorHandler();
const error = await handler.getErrorDetails(invoiceId);
```

### 4. E-Waybill Generator (`e-waybill-generator.ts`)
**Purpose:** E-waybill generation and management

**Key Features:**
- Auto-generation for invoices above ₹50,000
- Part-A and Part-B workflows
- Validity calculation based on distance
- Vehicle change tracking
- Cancellation support

**Usage:**
```typescript
import { getEWaybillGenerator } from '@/lib/services/e-waybill-generator';

const generator = getEWaybillGenerator();
const result = await generator.generatePartA(invoiceId);
```

### 5. E-Waybill Tracking (`e-waybill-tracking.ts`)
**Purpose:** Real-time tracking and alerts

**Key Features:**
- Real-time tracking status
- GPS-based Part-B updates
- Expiry alerts (12 hours before)
- Part-B update history
- Validity extension

**Usage:**
```typescript
import { getEWaybillTracking } from '@/lib/services/e-waybill-tracking';

const tracking = getEWaybillTracking();
const status = await tracking.getTrackingStatus(invoiceId);
```

### 6. E-Invoice & E-Waybill Register (`einvoice-ewaybill-register.ts`)
**Purpose:** Register, search, and reporting

**Key Features:**
- Comprehensive register view
- Advanced search and filtering
- CSV export
- Statistics dashboard
- Pagination support

**Usage:**
```typescript
import { getEInvoiceEWaybillRegister } from '@/lib/services/einvoice-ewaybill-register';

const register = getEInvoiceEWaybillRegister();
const entries = await register.getRegisterEntries(filter, page, pageSize);
```

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Application Layer                     │
│  (Invoice Creation, Mobile App, Admin Dashboard)        │
└─────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────┐
│                   Service Layer                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │ E-Invoice    │  │ E-Waybill    │  │ Register     │  │
│  │ Generator    │  │ Generator    │  │ Service      │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
│  ┌──────────────┐  ┌──────────────┐                     │
│  │ Error        │  │ Tracking     │                     │
│  │ Handler      │  │ Service      │                     │
│  └──────────────┘  └──────────────┘                     │
└─────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────┐
│                   Integration Layer                      │
│  ┌──────────────────────────────────────────────────┐   │
│  │           GSP Connector Service                   │   │
│  │  (Authentication, API Calls, Error Handling)     │   │
│  └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────┐
│                    GSP API (NIC Portal)                  │
│  (E-Invoice Generation, E-Waybill Generation)           │
└─────────────────────────────────────────────────────────┘
```

## Data Flow

### E-Invoice Generation Flow
```
1. Invoice Created (B2B, >₹10L)
   ↓
2. E-Invoice Generator checks eligibility
   ↓
3. Convert invoice data to GSP format
   ↓
4. GSP Connector authenticates
   ↓
5. GSP Connector calls GSP API
   ↓
6. Receive IRN, QR code, signed invoice
   ↓
7. Update invoice with e-invoice details
   ↓
8. Log generation for audit
```

### E-Waybill Generation Flow
```
1. Invoice Created (>₹50K)
   ↓
2. E-Waybill Generator checks eligibility
   ↓
3. Generate Part-A (invoice details)
   ↓
4. Calculate validity based on distance
   ↓
5. Update invoice with e-waybill details
   ↓
6. Log generation for audit
   ↓
7. Schedule expiry alert (12 hours before)
```

### Part-B Update Flow (Mobile App)
```
1. Vehicle change during transit
   ↓
2. Mobile app captures GPS location
   ↓
3. E-Waybill Tracking updates Part-B
   ↓
4. Update invoice with new vehicle details
   ↓
5. Log Part-B update with GPS
   ↓
6. Notify relevant parties
```

### Error Handling Flow
```
1. Generation fails
   ↓
2. Error Handler categorizes error
   ↓
3. Log error to database
   ↓
4. If critical, send notification
   ↓
5. If retryable, schedule retry
   ↓
6. Retry with exponential backoff
   ↓
7. If success, mark error as resolved
```

## Database Schema

### Tables
- `einvoice_generation_errors` - E-invoice error tracking
- `einvoice_generation_log` - E-invoice audit log
- `ewaybill_generation_errors` - E-waybill error tracking
- `ewaybill_generation_log` - E-waybill audit log
- `ewaybill_part_b_updates` - Part-B update history
- `ewaybill_alerts` - Expiry and event alerts

### Views
- `einvoice_ewaybill_register` - Consolidated register view

### Functions
- `check_ewaybill_expiry()` - Returns expiring e-waybills
- `get_einvoice_statistics()` - E-invoice statistics
- `get_ewaybill_statistics()` - E-waybill statistics

## Configuration

### Environment Variables
```env
GSP_API_URL=https://gsp.adaequare.com/gsp
GSP_USERNAME=your_username
GSP_PASSWORD=your_password
GSP_GSTIN=your_gstin
```

### Thresholds
- **E-Invoice:** ₹10 lakh (₹1,000,000)
- **E-Waybill:** ₹50,000

### Retry Configuration
- **Max Retries:** 3
- **Initial Delay:** 5 seconds
- **Backoff Multiplier:** 2x

### Alert Configuration
- **Expiry Alert:** 12 hours before expiry

## Error Handling

### Error Categories
1. **VALIDATION** - Invalid data (GSTIN, HSN, amounts)
2. **AUTHENTICATION** - GSP authentication issues
3. **NETWORK** - Connection and timeout errors
4. **GSP_ERROR** - GSP API errors
5. **SYSTEM_ERROR** - System and database errors

### Error Severity
1. **LOW** - Minor issues, no immediate action needed
2. **MEDIUM** - Requires attention, not urgent
3. **HIGH** - Important, needs prompt resolution
4. **CRITICAL** - Urgent, immediate action required

### Retry Logic
- Retryable errors: Network, Authentication, GSP unavailable
- Non-retryable errors: Validation, Duplicate IRN
- Exponential backoff: 5s → 10s → 20s

## Monitoring

### Key Metrics
- E-invoice generation rate
- E-invoice success rate
- E-waybill generation rate
- Error rate by category
- Average generation time
- Expiring e-waybills count
- Part-B update frequency

### Alerts
- Critical errors (immediate notification)
- E-waybill expiring within 12 hours
- Failed generations exceeding threshold
- GSP connection issues

### Audit Trail
- All generation attempts logged
- All Part-B updates logged
- All errors logged with resolution status
- All cancellations logged with reason

## Best Practices

### 1. Error Handling
- Always check error details before retrying
- Provide user-friendly error messages
- Log all errors for audit
- Notify on critical errors

### 2. Performance
- Use async generation for large batches
- Implement rate limiting for GSP API
- Cache frequently accessed data
- Use pagination for large result sets

### 3. Security
- Store GSP credentials securely
- Use HTTPS for all API calls
- Implement RLS for data isolation
- Maintain complete audit trail

### 4. Monitoring
- Run expiry checks hourly
- Monitor error rates daily
- Review statistics weekly
- Export register monthly for audit

### 5. Testing
- Test in GSP sandbox first
- Verify all workflows before production
- Test error handling scenarios
- Test Part-B updates with GPS

## Troubleshooting

### E-Invoice Generation Fails
1. Check GSP credentials
2. Test GSP connection
3. Review error details
4. Check invoice data validity
5. Retry manually if needed

### E-Waybill Not Generated
1. Check invoice amount (>₹50K)
2. Verify transporter details
3. Check distance calculation
4. Review error logs

### Expiry Alerts Not Working
1. Run expiry check manually
2. Check alert configuration
3. Verify notification settings
4. Review alert logs

### Part-B Update Fails
1. Check e-waybill status
2. Verify GPS location
3. Check vehicle number format
4. Review update history

## API Reference

See individual service files for detailed API documentation:
- `gsp-connector.ts` - GSP API integration
- `e-invoice-generator.ts` - E-invoice generation
- `e-invoice-error-handler.ts` - Error handling
- `e-waybill-generator.ts` - E-waybill generation
- `e-waybill-tracking.ts` - Tracking and alerts
- `einvoice-ewaybill-register.ts` - Register and reporting

## Quick Start

See `EINVOICE_EWAYBILL_QUICK_START.md` for detailed quick start guide.

## Requirements

**Validates Requirements:** 7.1 - 7.10

- ✅ 7.1: GSP connector service
- ✅ 7.2: E-invoice generation with IRN
- ✅ 7.3: QR code and signed invoice
- ✅ 7.4: Error handling and retry
- ✅ 7.5: E-waybill generation
- ✅ 7.6: Pre-filled transporter details
- ✅ 7.7: Part-A and Part-B workflows
- ✅ 7.8: Part-B updates with GPS
- ✅ 7.9: Validity tracking and alerts
- ✅ 7.10: Register with search and export

## Support

For issues or questions:
1. Check service documentation
2. Review error logs
3. Test GSP connection
4. Check GSP API documentation
5. Contact GSP provider support

---

**Version:** 1.0.0  
**Last Updated:** November 2024  
**Status:** ✅ Production Ready
