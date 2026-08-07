# GSTIN Validation for OCR

## Overview

This module provides comprehensive GSTIN (Goods and Services Tax Identification Number) validation for invoice OCR processing. It includes both local format validation and optional real-time validation against the GST portal.

**Task**: 21.7 - Add GSTIN validation  
**Requirements**: 22.6

## Features

### 1. Local Format Validation
- ✅ 15-character format validation
- ✅ State code verification (01-37)
- ✅ PAN format validation within GSTIN
- ✅ Checksum validation using official algorithm
- ✅ Fake pattern detection
- ✅ Risk level assessment

### 2. Real-Time Portal Validation
- ✅ Active/Cancelled/Suspended status check
- ✅ Business name and details retrieval
- ✅ Registration date verification
- ✅ Principal place of business
- ✅ Nature of business activities
- ✅ Intelligent caching (24-hour default)

### 3. Integration with OCR
- ✅ Automatic GSTIN extraction from invoices
- ✅ Real-time validation during extraction
- ✅ Vendor name enrichment from portal data
- ✅ Confidence scoring adjustment
- ✅ Validation flags for review workflow

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Invoice OCR Process                       │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│              Extract GSTIN from Invoice Text                 │
│                (invoice-data-extractor.ts)                   │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                  Local Format Validation                     │
│                   (gstin-validator.ts)                       │
│  • Format check • State code • PAN • Checksum • Fake detect │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                 Portal Validation (Optional)                 │
│              (gstin-portal-validator.ts)                     │
│  • Check cache • Call GST API • Update status • Cache result│
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                  Set Validation Flags                        │
│  • Invalid GSTIN • Not found • Cancelled • Suspended        │
│  • Low confidence • Missing fields                          │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    Return Enriched Data                      │
│  • Extracted invoice data • Validation results              │
│  • Business details • Confidence scores • Review flags      │
└─────────────────────────────────────────────────────────────┘
```

## Usage

### Basic Usage (Local Validation Only)

```typescript
import { invoiceDataExtractor } from '@/lib/services/ocr/invoice-data-extractor';

// Extract invoice data with GSTIN validation
const invoiceData = await invoiceDataExtractor.extract(ocrText);

// Check validation results
if (invoiceData.validationFlags.invalidGSTIN) {
  console.log('Invalid GSTIN detected');
}

// Get validation summary
const summary = invoiceDataExtractor.getValidationSummary(invoiceData);
if (summary.needsReview) {
  console.log('Issues:', summary.issues);
  console.log('Warnings:', summary.warnings);
}
```

### With Portal Validation

```typescript
import { gstinPortalValidator } from '@/lib/services/ocr/gstin-portal-validator';

// Validate single GSTIN
const result = await gstinPortalValidator.validateWithPortal('27AAPFU0939F1ZV');

console.log('Valid:', result.valid);
console.log('Portal Status:', result.portalStatus);
console.log('Business Name:', result.businessName);
console.log('State:', result.stateName);

// Batch validation
const gstins = ['27AAPFU0939F1ZV', '29AABCT1332L1ZU'];
const results = await gstinPortalValidator.validateBatch(gstins);
```

### API Endpoints

#### Single GSTIN Validation

```bash
# GET request
curl "http://localhost:3000/api/ocr/validate-gstin?gstin=27AAPFU0939F1ZV"

# POST request
curl -X POST http://localhost:3000/api/ocr/validate-gstin \
  -H "Content-Type: application/json" \
  -d '{"gstin": "27AAPFU0939F1ZV", "skipPortalValidation": false}'
```

#### Batch Validation

```bash
curl -X POST http://localhost:3000/api/ocr/validate-gstin/batch \
  -H "Content-Type: application/json" \
  -d '{
    "gstins": [
      "27AAPFU0939F1ZV",
      "29AABCT1332L1ZU",
      "24AABCT1332L1ZU"
    ]
  }'
```

## Configuration

### Environment Variables

Add to `.env.local`:

```bash
# Enable portal validation
ENABLE_GST_PORTAL_VALIDATION=true

# GST Portal API configuration
GST_PORTAL_API_ENDPOINT=https://your-gst-api-provider.com/api
GST_PORTAL_API_KEY=your_api_key_here

# Cache configuration
GSTIN_CACHE_EXPIRY_HOURS=24
```

### Portal API Options

#### Option 1: Third-Party Verification Services (Recommended)

**Karza Technologies**
- Website: https://karza.in
- Features: Real-time GSTIN verification, business details
- Pricing: Pay-per-use, ~₹2-5 per verification
- Setup: Sign up → Get API key → Configure endpoint

**Signzy**
- Website: https://signzy.com
- Features: GSTIN verification, KYC services
- Pricing: Subscription-based
- Setup: Sign up → Get API credentials → Configure

**AuthBridge**
- Website: https://authbridge.com
- Features: GSTIN verification, compliance checks
- Pricing: Enterprise plans
- Setup: Contact sales → Get API access

#### Option 2: GST Suvidha Provider (GSP)

- Authorized intermediaries for GST portal
- Examples: IRIS GST, ClearTax, Tally, etc.
- Requires GSP registration
- More complex setup but official channel

#### Option 3: Direct GST Portal API

- Requires GST credentials
- More complex authentication
- Rate limits apply
- Not recommended for high-volume usage

### Code Configuration

```typescript
// Disable portal validation (local only)
invoiceDataExtractor.setGSTINValidationEnabled(false);

// Adjust confidence threshold
invoiceDataExtractor.setConfidenceThreshold(0.80);

// Configure cache expiry
gstinPortalValidator.setCacheExpiryHours(48);

// Clear cache
gstinPortalValidator.clearCache();
```

## Validation Results

### GSTINPortalValidationResult

```typescript
interface GSTINPortalValidationResult {
  // Basic validation
  valid: boolean;
  gstin: string;
  stateCode: string;
  stateName: string;
  pan: string;
  entityNumber: string;
  checkDigit: string;
  
  // Portal validation
  portalStatus: 'active' | 'cancelled' | 'suspended' | 'not_found' | 'error';
  businessName?: string;
  businessType?: string;
  registrationDate?: Date;
  lastUpdated?: Date;
  principalPlaceOfBusiness?: string;
  additionalPlacesOfBusiness?: string[];
  natureOfBusiness?: string[];
  
  // Metadata
  portalValidated: boolean;
  portalValidationTimestamp?: Date;
  cacheHit: boolean;
  
  // Issues
  errors: string[];
  warnings: string[];
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}
```

### Validation Flags

```typescript
interface ValidationFlags {
  invalidGSTIN: boolean;          // Format or checksum invalid
  gstinNotFound: boolean;         // Not found on portal
  gstinCancelled: boolean;        // Cancelled on portal
  gstinSuspended: boolean;        // Suspended on portal
  lowConfidence: boolean;         // OCR confidence < threshold
  missingCriticalFields: string[]; // Missing required fields
}
```

## Error Handling

### Common Issues

#### 1. Portal API Not Configured

```typescript
// Result will have:
result.portalValidated = false;
result.warnings = ['GST portal validation is disabled - using local validation only'];
```

#### 2. Portal API Error

```typescript
// Result will have:
result.portalStatus = 'error';
result.warnings = ['Unable to validate against GST portal - using local validation only'];
```

#### 3. Invalid GSTIN Format

```typescript
// Result will have:
result.valid = false;
result.errors = ['Invalid GSTIN format'];
result.riskLevel = 'high';
```

#### 4. Cancelled/Suspended GSTIN

```typescript
// Result will have:
result.valid = false;
result.portalStatus = 'cancelled'; // or 'suspended'
result.errors = ['GSTIN is cancelled on GST portal'];
result.riskLevel = 'critical';
```

## Performance Optimization

### Caching Strategy

- **Cache Duration**: 24 hours (configurable)
- **Cache Key**: GSTIN
- **Cache Invalidation**: Automatic on expiry
- **Memory Usage**: ~1KB per cached GSTIN

### Batch Processing

```typescript
// Efficient batch validation
const gstins = extractedInvoices.map(inv => inv.vendorGSTIN).filter(Boolean);
const results = await gstinPortalValidator.validateBatch(gstins);

// Results include cache hit information
const cacheHitRate = results.filter(r => r.cacheHit).length / results.length;
console.log(`Cache hit rate: ${(cacheHitRate * 100).toFixed(1)}%`);
```

### Rate Limiting

When using third-party APIs:
- Implement request queuing
- Add delays between requests
- Use batch endpoints when available
- Monitor API usage and costs

## Testing

### Unit Tests

```typescript
import { validateGSTIN } from '@/lib/utils/gstin-validator';

describe('GSTIN Validation', () => {
  it('should validate correct GSTIN', () => {
    const result = validateGSTIN('27AAPFU0939F1ZV');
    expect(result.valid).toBe(true);
    expect(result.stateCode).toBe('27');
    expect(result.stateName).toBe('Maharashtra');
  });

  it('should detect invalid checksum', () => {
    const result = validateGSTIN('27AAPFU0939F1ZX'); // Wrong checksum
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Invalid checksum');
  });

  it('should detect fake patterns', () => {
    const result = validateGSTIN('00AAAAA0000A1Z5'); // Invalid state code
    expect(result.valid).toBe(false);
    expect(result.riskLevel).toBe('critical');
  });
});
```

### Integration Tests

```typescript
describe('Portal Validation', () => {
  it('should validate against portal', async () => {
    const result = await gstinPortalValidator.validateWithPortal('27AAPFU0939F1ZV');
    expect(result.portalValidated).toBe(true);
    expect(result.portalStatus).toBe('active');
    expect(result.businessName).toBeDefined();
  });

  it('should use cache on second call', async () => {
    const result1 = await gstinPortalValidator.validateWithPortal('27AAPFU0939F1ZV');
    const result2 = await gstinPortalValidator.validateWithPortal('27AAPFU0939F1ZV');
    
    expect(result1.cacheHit).toBe(false);
    expect(result2.cacheHit).toBe(true);
  });
});
```

## Best Practices

### 1. Always Validate Locally First

```typescript
// Good: Local validation before portal call
const localResult = validateGSTIN(gstin);
if (!localResult.valid) {
  return localResult; // Don't waste API call
}
const portalResult = await gstinPortalValidator.validateWithPortal(gstin);
```

### 2. Handle Portal Failures Gracefully

```typescript
try {
  const result = await gstinPortalValidator.validateWithPortal(gstin);
  // Use portal data if available
} catch (error) {
  // Fall back to local validation
  const localResult = validateGSTIN(gstin);
  // Continue processing with local validation
}
```

### 3. Use Batch Validation for Multiple GSTINs

```typescript
// Good: Batch validation
const results = await gstinPortalValidator.validateBatch(gstins);

// Bad: Sequential validation
for (const gstin of gstins) {
  await gstinPortalValidator.validateWithPortal(gstin); // Slow!
}
```

### 4. Monitor Cache Performance

```typescript
const stats = gstinPortalValidator.getCacheStats();
console.log(`Cache size: ${stats.size} entries`);

// Clear expired entries periodically
setInterval(() => {
  gstinPortalValidator.clearExpiredCache();
}, 3600000); // Every hour
```

### 5. Set Appropriate Confidence Thresholds

```typescript
// For automated processing
invoiceDataExtractor.setConfidenceThreshold(0.90);

// For manual review workflow
invoiceDataExtractor.setConfidenceThreshold(0.75);
```

## Troubleshooting

### Issue: Portal validation always returns 'error'

**Solution**: Check environment variables and API credentials

```bash
# Verify configuration
echo $ENABLE_GST_PORTAL_VALIDATION
echo $GST_PORTAL_API_ENDPOINT
echo $GST_PORTAL_API_KEY
```

### Issue: High API costs

**Solution**: Optimize caching and batch processing

```typescript
// Increase cache duration
gstinPortalValidator.setCacheExpiryHours(72);

// Use batch validation
const results = await gstinPortalValidator.validateBatch(gstins);
```

### Issue: Slow validation

**Solution**: Enable caching and use async processing

```typescript
// Process validation asynchronously
const validationPromises = invoices.map(async (invoice) => {
  if (invoice.vendorGSTIN) {
    invoice.gstinValidation = await gstinPortalValidator.validateWithPortal(
      invoice.vendorGSTIN
    );
  }
  return invoice;
});

const validatedInvoices = await Promise.all(validationPromises);
```

## Compliance Notes

- GSTIN validation helps ensure compliance with GST regulations
- Invalid/cancelled GSTINs should be flagged for review
- Maintain audit trail of validation results
- Regular validation recommended for existing vendors
- Portal status can change - revalidate periodically

## Support

For issues or questions:
1. Check this README
2. Review code comments in source files
3. Check API provider documentation
4. Contact your GST API provider support

## References

- [GST Portal](https://www.gst.gov.in/)
- [GSTIN Structure Documentation](https://tutorial.gst.gov.in/downloads/news/GSTIN_format.pdf)
- [GST Suvidha Providers](https://www.gst.gov.in/gsp)

