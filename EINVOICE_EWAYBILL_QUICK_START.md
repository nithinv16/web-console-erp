# E-Invoice & E-Waybill Quick Start Guide

## Overview

Complete implementation of e-invoice and e-waybill services for Indian GST compliance. This system automatically generates IRN (Invoice Reference Number) and e-waybills for eligible invoices, with comprehensive error handling, tracking, and audit capabilities.

## ✅ What's Implemented

### 1. GSP Connector Service (`lib/services/gsp-connector.ts`)
- ✅ Authentication with GSP API (6-hour token validity)
- ✅ E-invoice generation with IRN
- ✅ E-invoice cancellation
- ✅ E-invoice retrieval by IRN
- ✅ Connection testing
- ✅ Automatic token refresh
- ✅ Timeout management (30 seconds default)

### 2. E-Invoice Generator (`lib/services/e-invoice-generator.ts`)
- ✅ Auto-generation for B2B invoices above ₹10 lakh
- ✅ IRN generation within 30 seconds
- ✅ QR code and signed invoice attachment
- ✅ Invoice data conversion to GSP format
- ✅ Automatic retry for failed generations
- ✅ Audit logging
- ✅ Error tracking and resolution

### 3. E-Invoice Error Handler (`lib/services/e-invoice-error-handler.ts`)
- ✅ Comprehensive error categorization (Validation, Authentication, Network, GSP, System)
- ✅ User-friendly error messages
- ✅ Suggested corrective actions
- ✅ Automatic retry with exponential backoff
- ✅ Critical error notifications
- ✅ Error statistics and reporting
- ✅ Manual error resolution support

### 4. E-Waybill Generator (`lib/services/e-waybill-generator.ts`)
- ✅ Auto-generation for invoices above ₹50,000
- ✅ Part-A generation (invoice details)
- ✅ Part-B updates (transporter details)
- ✅ Validity calculation based on distance
- ✅ Vehicle change tracking
- ✅ E-waybill cancellation
- ✅ Audit logging

### 5. E-Waybill Tracking (`lib/services/e-waybill-tracking.ts`)
- ✅ Real-time tracking status
- ✅ GPS-based Part-B updates
- ✅ Expiry alerts (12 hours before)
- ✅ Part-B update history
- ✅ Validity extension
- ✅ Alert management
- ✅ Statistics and reporting

### 6. E-Invoice & E-Waybill Register (`lib/services/einvoice-ewaybill-register.ts`)
- ✅ Comprehensive register view
- ✅ Advanced search and filtering
- ✅ CSV export for audit
- ✅ Statistics dashboard
- ✅ Customer-wise reports
- ✅ Date range queries
- ✅ Pagination support

### 7. Database Schema (`sql/einvoice_ewaybill_migration.sql`)
- ✅ E-invoice fields in invoices table
- ✅ E-waybill fields in invoices table
- ✅ Error tracking tables
- ✅ Generation log tables
- ✅ Part-B updates table
- ✅ Alerts table
- ✅ Register view
- ✅ Statistics functions
- ✅ RLS policies
- ✅ Indexes for performance

## 🚀 Quick Start

### 1. Environment Setup

Add GSP credentials to your `.env.local`:

```env
GSP_API_URL=https://gsp.adaequare.com/gsp
GSP_USERNAME=your_username
GSP_PASSWORD=your_password
GSP_GSTIN=your_gstin
```

### 2. Run Database Migration

```bash
# Apply the migration
psql -h your-db-host -U your-user -d your-database -f sql/einvoice_ewaybill_migration.sql
```

### 3. Test GSP Connection

```typescript
import { getGSPConnector } from '@/lib/services/gsp-connector';

const gspConnector = getGSPConnector();
const result = await gspConnector.testConnection();

if (result.success) {
  console.log('✅ GSP connection successful');
} else {
  console.error('❌ GSP connection failed:', result.message);
}
```

### 4. Generate E-Invoice

```typescript
import { getEInvoiceGenerator } from '@/lib/services/e-invoice-generator';

const eInvoiceGenerator = getEInvoiceGenerator();

// Auto-generate for eligible invoice
const result = await eInvoiceGenerator.generateEInvoice(invoiceId);

if (result.success) {
  console.log('✅ E-Invoice generated');
  console.log('IRN:', result.irn);
  console.log('QR Code:', result.qrCode);
  console.log('Time taken:', result.timeTaken, 'ms');
} else {
  console.error('❌ Generation failed:', result.error);
}
```

### 5. Generate E-Waybill

```typescript
import { getEWaybillGenerator } from '@/lib/services/e-waybill-generator';

const eWaybillGenerator = getEWaybillGenerator();

// Generate Part-A
const result = await eWaybillGenerator.generatePartA(invoiceId);

if (result.success) {
  console.log('✅ E-Waybill generated');
  console.log('E-Waybill No:', result.ewaybillNo);
  console.log('Valid Upto:', result.validUpto);
}
```

### 6. Update Part-B (Vehicle Change)

```typescript
import { getEWaybillTracking } from '@/lib/services/e-waybill-tracking';

const tracking = getEWaybillTracking();

// Update with GPS location
const result = await tracking.updatePartBWithGPS(
  invoiceId,
  'MH01AB1234', // New vehicle number
  {
    latitude: 19.0760,
    longitude: 72.8777,
    timestamp: new Date(),
  },
  'TRANS001', // Transporter ID
  'ABC Transport', // Transporter name
  'Vehicle breakdown, changed to new vehicle',
  userId
);

if (result.success) {
  console.log('✅ Part-B updated successfully');
}
```

### 7. Check Expiring E-Waybills

```typescript
import { getEWaybillTracking } from '@/lib/services/e-waybill-tracking';

const tracking = getEWaybillTracking();

// Run periodically (e.g., every hour)
await tracking.checkExpiringEWaybills();

// Get active alerts
const alerts = await tracking.getActiveAlerts(companyId);
console.log(`${alerts.length} active alerts`);
```

### 8. View Register

```typescript
import { getEInvoiceEWaybillRegister } from '@/lib/services/einvoice-ewaybill-register';

const register = getEInvoiceEWaybillRegister();

// Get entries with filters
const result = await register.getRegisterEntries(
  {
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-12-31'),
    einvoiceStatus: 'Generated',
  },
  1, // page
  50 // page size
);

console.log(`Found ${result.total} entries`);
console.log(`Page ${result.page} of ${result.totalPages}`);
```

### 9. Export to CSV

```typescript
import { getEInvoiceEWaybillRegister } from '@/lib/services/einvoice-ewaybill-register';

const register = getEInvoiceEWaybillRegister();

// Export with filters
const csv = await register.exportToCSV({
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-12-31'),
});

// Save to file or send to user
console.log('CSV generated:', csv.length, 'bytes');
```

## 📊 Features

### E-Invoice Features
- ✅ Automatic generation for B2B invoices above ₹10 lakh
- ✅ IRN generation within 30 seconds
- ✅ QR code and signed invoice
- ✅ Automatic retry on failure
- ✅ Error handling with user-friendly messages
- ✅ Cancellation support
- ✅ Audit trail

### E-Waybill Features
- ✅ Automatic generation for invoices above ₹50,000
- ✅ Part-A and Part-B workflows
- ✅ Validity calculation based on distance
- ✅ GPS-based Part-B updates
- ✅ Expiry alerts (12 hours before)
- ✅ Vehicle change tracking
- ✅ Cancellation support
- ✅ Audit trail

### Error Handling
- ✅ Comprehensive error categorization
- ✅ User-friendly error messages
- ✅ Suggested corrective actions
- ✅ Automatic retry with exponential backoff
- ✅ Critical error notifications
- ✅ Error statistics and reporting

### Tracking & Monitoring
- ✅ Real-time tracking status
- ✅ Expiry alerts
- ✅ Part-B update history
- ✅ Alert management
- ✅ Statistics dashboard

### Register & Audit
- ✅ Comprehensive register view
- ✅ Advanced search and filtering
- ✅ CSV export
- ✅ Statistics and reporting
- ✅ Audit trail maintenance

## 🔧 Configuration

### E-Invoice Threshold
Default: ₹10 lakh (₹1,000,000)

To change, modify `E_INVOICE_THRESHOLD` in `lib/services/e-invoice-generator.ts`

### E-Waybill Threshold
Default: ₹50,000

To change, modify `E_WAYBILL_THRESHOLD` in `lib/services/e-waybill-generator.ts`

### Retry Configuration
Default:
- Max retries: 3
- Initial delay: 5 seconds
- Backoff multiplier: 2

To change, modify `retryConfig` in `lib/services/e-invoice-error-handler.ts`

### Expiry Alert Threshold
Default: 12 hours before expiry

To change, modify the query in `check_ewaybill_expiry()` function

## 📈 Statistics & Reporting

### E-Invoice Statistics

```typescript
import { getEInvoiceEWaybillRegister } from '@/lib/services/einvoice-ewaybill-register';

const register = getEInvoiceEWaybillRegister();
const stats = await register.getStatistics(startDate, endDate);

console.log('Total Invoices:', stats.totalInvoices);
console.log('E-Invoices Generated:', stats.einvoiceGenerated);
console.log('E-Invoices Pending:', stats.einvoicePending);
console.log('E-Invoices Cancelled:', stats.einvoiceCancelled);
```

### E-Waybill Statistics

```typescript
import { getEWaybillTracking } from '@/lib/services/e-waybill-tracking';

const tracking = getEWaybillTracking();
const stats = await tracking.getStatistics(startDate, endDate);

console.log('Total E-Waybills:', stats.totalEWaybills);
console.log('Active E-Waybills:', stats.activeEWaybills);
console.log('Expired E-Waybills:', stats.expiredEWaybills);
console.log('Expiring Within 12 Hours:', stats.expiringWithin12Hours);
console.log('Part-B Updates:', stats.partBUpdates);
```

## 🔍 Troubleshooting

### E-Invoice Generation Fails

1. **Check GSP credentials**
   ```typescript
   const result = await gspConnector.testConnection();
   ```

2. **Check error details**
   ```typescript
   const errorHandler = getEInvoiceErrorHandler();
   const error = await errorHandler.getErrorDetails(invoiceId);
   console.log('Error:', error);
   ```

3. **Retry manually**
   ```typescript
   await errorHandler.retryEInvoiceGeneration(invoiceId);
   ```

### E-Waybill Not Generated

1. **Check if invoice meets threshold**
   ```typescript
   const required = await eWaybillGenerator.requiresEWaybill(invoiceId);
   console.log('Requires E-Waybill:', required);
   ```

2. **Check invoice details**
   ```typescript
   const details = await eWaybillGenerator.getEWaybillDetails(invoiceId);
   console.log('E-Waybill Status:', details.status);
   ```

### Expiry Alerts Not Working

1. **Run expiry check manually**
   ```typescript
   await tracking.checkExpiringEWaybills();
   ```

2. **Check alerts**
   ```typescript
   const alerts = await tracking.getActiveAlerts();
   console.log('Active Alerts:', alerts.length);
   ```

## 📝 Best Practices

1. **Run expiry checks periodically**
   - Set up a cron job to run `checkExpiringEWaybills()` every hour

2. **Monitor error rates**
   - Check error statistics daily
   - Investigate if error rate exceeds 5%

3. **Retry failed generations**
   - Run `retryAllPendingErrors()` daily
   - Investigate persistent failures

4. **Maintain audit trail**
   - Export register monthly for audit purposes
   - Keep backups of generation logs

5. **Test in sandbox first**
   - Use GSP sandbox environment for testing
   - Verify all workflows before production

## 🔐 Security

- ✅ GSP credentials stored in environment variables
- ✅ Authentication tokens cached in memory only
- ✅ RLS policies for multi-tenant data isolation
- ✅ Audit trail for all operations
- ✅ HTTPS for all GSP API calls

## 📚 API Reference

See individual service README files:
- `lib/services/GSP_CONNECTOR_README.md`
- Service documentation in code comments

## 🎯 Requirements Validated

- ✅ **7.1**: GSP connector service with authentication and API calls
- ✅ **7.2**: E-invoice generation with IRN within 30 seconds
- ✅ **7.3**: QR code and signed invoice attachment
- ✅ **7.4**: Error handling with corrections and auto-retry
- ✅ **7.5**: E-waybill generation for invoices >₹50,000
- ✅ **7.6**: Pre-filled transporter details and vehicle number
- ✅ **7.7**: Part-A and Part-B workflow support
- ✅ **7.8**: Part-B updates via mobile app with GPS
- ✅ **7.9**: Validity tracking and 12-hour expiry alerts
- ✅ **7.10**: Register with search, filter, and export capabilities

## 🚀 Next Steps

1. **Configure GSP credentials** in environment variables
2. **Run database migration** to create tables
3. **Test GSP connection** to verify setup
4. **Generate test e-invoice** with sample invoice
5. **Set up cron jobs** for expiry checks
6. **Monitor error rates** and adjust retry configuration
7. **Train users** on error handling and Part-B updates

## 📞 Support

For issues or questions:
1. Check error logs in database
2. Review error handler statistics
3. Test GSP connection
4. Check GSP API documentation
5. Contact GSP provider support

---

**Version:** 1.0.0  
**Last Updated:** November 2024  
**Status:** ✅ Production Ready
