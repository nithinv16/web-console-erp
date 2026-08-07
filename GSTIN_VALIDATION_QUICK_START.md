# GSTIN Validation - Quick Start Guide

## What is GSTIN Validation?

GSTIN (Goods and Services Tax Identification Number) validation ensures that vendor GSTINs extracted from invoices are valid, active, and not cancelled or suspended. This helps maintain compliance and prevents transactions with invalid vendors.

## Features

✅ **Automatic validation** during invoice OCR processing  
✅ **Real-time checks** against GST portal (optional)  
✅ **Format validation** (checksum, state code, PAN)  
✅ **Fake pattern detection** (common fraudulent GSTINs)  
✅ **Business details** retrieval from portal  
✅ **Smart caching** (24-hour default)  
✅ **Batch processing** (up to 100 GSTINs)  

## Quick Setup

### Step 1: Basic Setup (Local Validation Only)

No configuration needed! Local GSTIN validation works out of the box:

```typescript
import { invoiceDataExtractor } from '@/lib/services/ocr/invoice-data-extractor';

// Extract invoice with automatic GSTIN validation
const invoiceData = await invoiceDataExtractor.extract(ocrText);

// Check if GSTIN is valid
if (invoiceData.validationFlags.invalidGSTIN) {
  console.log('⚠️ Invalid GSTIN detected');
}
```

### Step 2: Enable Portal Validation (Recommended)

For real-time validation against GST portal:

1. **Choose an API provider** (see options below)
2. **Get API credentials** from your chosen provider
3. **Add to `.env.local`**:

```bash
ENABLE_GST_PORTAL_VALIDATION=true
GST_PORTAL_API_ENDPOINT=https://your-provider.com/api
GST_PORTAL_API_KEY=your_api_key_here
```

4. **Test the setup**:

```bash
curl "http://localhost:3000/api/ocr/validate-gstin?gstin=27AAPFU0939F1ZV"
```

## API Provider Options

### Option 1: Karza Technologies (Recommended for Startups)

**Best for**: Small to medium businesses, pay-per-use

- **Website**: https://karza.in
- **Pricing**: ~₹2-5 per verification
- **Setup time**: 15 minutes
- **Features**: Real-time verification, business details

**Setup**:
1. Sign up at karza.in
2. Get API key from dashboard
3. Add to `.env.local`:
```bash
GST_PORTAL_API_ENDPOINT=https://api.karza.in/v2
GST_PORTAL_API_KEY=your_karza_api_key
```

### Option 2: Signzy (Recommended for Scale)

**Best for**: Growing businesses, subscription model

- **Website**: https://signzy.com
- **Pricing**: Subscription-based (contact sales)
- **Setup time**: 30 minutes
- **Features**: GSTIN verification, KYC, compliance

**Setup**:
1. Sign up at signzy.com
2. Get API credentials
3. Add to `.env.local`:
```bash
GST_PORTAL_API_ENDPOINT=https://api.signzy.com/api/v2
GST_PORTAL_API_KEY=your_signzy_api_key
```

### Option 3: AuthBridge (Enterprise)

**Best for**: Large enterprises, high volume

- **Website**: https://authbridge.com
- **Pricing**: Enterprise plans (contact sales)
- **Setup time**: 1-2 hours
- **Features**: Comprehensive verification suite

## Usage Examples

### 1. Validate During OCR Extraction

```typescript
import { invoiceDataExtractor } from '@/lib/services/ocr/invoice-data-extractor';

// Extract and validate
const invoiceData = await invoiceDataExtractor.extract(ocrText);

// Check validation results
const summary = invoiceDataExtractor.getValidationSummary(invoiceData);

if (summary.needsReview) {
  console.log('⚠️ Issues found:');
  summary.issues.forEach(issue => console.log(`  - ${issue}`));
  
  console.log('⚠️ Warnings:');
  summary.warnings.forEach(warning => console.log(`  - ${warning}`));
}

// Access detailed validation
if (invoiceData.vendorGSTINValidation) {
  const validation = invoiceData.vendorGSTINValidation;
  console.log('GSTIN:', validation.gstin);
  console.log('Valid:', validation.valid);
  console.log('Portal Status:', validation.portalStatus);
  console.log('Business Name:', validation.businessName);
  console.log('State:', validation.stateName);
}
```

### 2. Validate Single GSTIN

```typescript
import { gstinPortalValidator } from '@/lib/services/ocr/gstin-portal-validator';

const result = await gstinPortalValidator.validateWithPortal('27AAPFU0939F1ZV');

if (result.valid) {
  console.log('✅ Valid GSTIN');
  console.log('Business:', result.businessName);
  console.log('Status:', result.portalStatus);
} else {
  console.log('❌ Invalid GSTIN');
  console.log('Errors:', result.errors);
}
```

### 3. Batch Validate Multiple GSTINs

```typescript
const gstins = [
  '27AAPFU0939F1ZV',
  '29AABCT1332L1ZU',
  '24AABCT1332L1ZU'
];

const results = await gstinPortalValidator.validateBatch(gstins);

results.forEach(result => {
  console.log(`${result.gstin}: ${result.valid ? '✅' : '❌'}`);
  if (!result.valid) {
    console.log(`  Errors: ${result.errors.join(', ')}`);
  }
});
```

### 4. Use API Endpoints

```bash
# Validate single GSTIN
curl "http://localhost:3000/api/ocr/validate-gstin?gstin=27AAPFU0939F1ZV"

# Batch validate
curl -X POST http://localhost:3000/api/ocr/validate-gstin/batch \
  -H "Content-Type: application/json" \
  -d '{
    "gstins": [
      "27AAPFU0939F1ZV",
      "29AABCT1332L1ZU"
    ]
  }'
```

## Understanding Validation Results

### Validation Flags

```typescript
interface ValidationFlags {
  invalidGSTIN: boolean;        // ❌ Format or checksum invalid
  gstinNotFound: boolean;       // ❌ Not found on GST portal
  gstinCancelled: boolean;      // ❌ Cancelled on portal
  gstinSuspended: boolean;      // ⚠️ Suspended on portal
  lowConfidence: boolean;       // ⚠️ OCR confidence < 85%
  missingCriticalFields: string[]; // ⚠️ Missing required fields
}
```

### Portal Status

- **`active`**: ✅ GSTIN is valid and active
- **`cancelled`**: ❌ GSTIN has been cancelled
- **`suspended`**: ⚠️ GSTIN is temporarily suspended
- **`not_found`**: ❌ GSTIN not found on portal
- **`error`**: ⚠️ Unable to verify (API error)

### Risk Levels

- **`low`**: ✅ Valid GSTIN, no issues
- **`medium`**: ⚠️ Valid but has warnings
- **`high`**: ❌ Invalid format or checksum
- **`critical`**: ❌ Fake pattern or cancelled

## Common Scenarios

### Scenario 1: Valid GSTIN

```typescript
{
  valid: true,
  portalStatus: 'active',
  businessName: 'ABC Pvt Ltd',
  riskLevel: 'low',
  errors: [],
  warnings: []
}
```

**Action**: ✅ Proceed with transaction

### Scenario 2: Invalid Format

```typescript
{
  valid: false,
  errors: ['Invalid GSTIN format'],
  riskLevel: 'high'
}
```

**Action**: ❌ Reject, ask user to verify

### Scenario 3: Cancelled GSTIN

```typescript
{
  valid: false,
  portalStatus: 'cancelled',
  errors: ['GSTIN is cancelled on GST portal'],
  riskLevel: 'critical'
}
```

**Action**: ❌ Block transaction, flag for review

### Scenario 4: Low Confidence

```typescript
{
  valid: true,
  confidence: { vendorGSTIN: 0.65 },
  warnings: ['Low confidence in GSTIN extraction - verify manually']
}
```

**Action**: ⚠️ Flag for manual verification

## Best Practices

### 1. Always Check Validation Flags

```typescript
const { validationFlags } = invoiceData;

if (validationFlags.invalidGSTIN || 
    validationFlags.gstinCancelled || 
    validationFlags.gstinSuspended) {
  // Flag for review
  await flagInvoiceForReview(invoiceData);
}
```

### 2. Use Batch Validation for Multiple Invoices

```typescript
// Good: Batch validation
const gstins = invoices.map(inv => inv.vendorGSTIN).filter(Boolean);
const results = await gstinPortalValidator.validateBatch(gstins);

// Bad: Sequential validation (slow!)
for (const invoice of invoices) {
  await gstinPortalValidator.validateWithPortal(invoice.vendorGSTIN);
}
```

### 3. Handle Portal Failures Gracefully

```typescript
try {
  const result = await gstinPortalValidator.validateWithPortal(gstin);
  // Use portal data
} catch (error) {
  // Fall back to local validation
  const localResult = validateGSTIN(gstin);
  // Continue with local validation
}
```

### 4. Monitor Cache Performance

```typescript
const stats = gstinPortalValidator.getCacheStats();
console.log(`Cache: ${stats.size} entries`);

// Clear expired entries periodically
setInterval(() => {
  gstinPortalValidator.clearExpiredCache();
}, 3600000); // Every hour
```

## Troubleshooting

### Issue: "Portal validation is disabled"

**Cause**: Environment variables not set

**Solution**:
```bash
# Check .env.local
ENABLE_GST_PORTAL_VALIDATION=true
GST_PORTAL_API_ENDPOINT=https://...
GST_PORTAL_API_KEY=...
```

### Issue: "Unable to validate against GST portal"

**Cause**: API error or network issue

**Solution**: System automatically falls back to local validation. Check:
1. API credentials are correct
2. API endpoint is accessible
3. API key has sufficient credits

### Issue: High API costs

**Solution**:
```typescript
// Increase cache duration
gstinPortalValidator.setCacheExpiryHours(72); // 3 days

// Use batch validation
const results = await gstinPortalValidator.validateBatch(gstins);
```

### Issue: Slow validation

**Solution**:
```typescript
// Enable caching (default: enabled)
// Process in parallel
const validations = await Promise.all(
  gstins.map(gstin => gstinPortalValidator.validateWithPortal(gstin))
);
```

## Cost Optimization

### Free Tier (Local Validation Only)

- ✅ Format validation
- ✅ Checksum validation
- ✅ Fake pattern detection
- ❌ Portal status check
- ❌ Business details

**Cost**: FREE  
**Accuracy**: ~85%

### Paid Tier (Portal Validation)

- ✅ All local validation features
- ✅ Real-time portal status
- ✅ Business details retrieval
- ✅ Active/cancelled/suspended check

**Cost**: ~₹2-5 per verification  
**Accuracy**: ~98%

### Cost Reduction Tips

1. **Use caching**: Default 24-hour cache reduces API calls by ~80%
2. **Batch validation**: Process multiple GSTINs together
3. **Validate only new vendors**: Skip validation for known vendors
4. **Periodic revalidation**: Check existing vendors monthly, not daily

## Next Steps

1. ✅ Set up local validation (works immediately)
2. 📝 Choose API provider based on your needs
3. 🔑 Get API credentials
4. ⚙️ Configure environment variables
5. 🧪 Test with sample GSTINs
6. 📊 Monitor usage and costs
7. 🚀 Deploy to production

## Support

- **Documentation**: `lib/services/ocr/GSTIN_VALIDATION_README.md`
- **Code**: `lib/services/ocr/gstin-portal-validator.ts`
- **API**: `app/api/ocr/validate-gstin/`

## References

- [GST Portal](https://www.gst.gov.in/)
- [GSTIN Format](https://tutorial.gst.gov.in/downloads/news/GSTIN_format.pdf)
- [GST Suvidha Providers](https://www.gst.gov.in/gsp)

---

**Ready to start?** Local validation works immediately - just extract invoices and check the validation flags!

