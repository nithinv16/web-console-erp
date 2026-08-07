# AWS Translate Integration - Quick Start Guide

## Overview
Real-time translation for all 22 Indian languages using AWS Translate with intelligent caching and custom terminology protection.

## Quick Setup

### 1. Enable AWS Translate
Add to your `.env.local`:
```bash
ENABLE_AWS_TRANSLATE=true
```

### 2. Verify AWS Credentials
Ensure these are set (already configured):
```bash
AWS_ACCESS_KEY_ID=your_key
AWS_SECRET_ACCESS_KEY=your_secret
AWS_REGION=ap-south-1
AWS_DYNAMODB_TABLE_NAME=erp-ai-cache
```

### 3. Test the Integration
Visit the demo page:
```
http://localhost:3000/examples/aws-translate
```

## Basic Usage

### In Your Components

```typescript
import { languageManager } from '@/lib/services/ai/language-manager';

// Translate text
const translated = await languageManager.translateText(
  'Create invoice for customer',
  'hi', // Target: Hindi
  'en'  // Source: English
);
// Result: "ग्राहक के लिए चालान बनाएं"
```

### Batch Translation

```typescript
const texts = [
  'Invoice created successfully',
  'Payment received',
  'Stock updated'
];

const translations = await languageManager.translateBatch(
  texts,
  'hi', // Target: Hindi
  'en'  // Source: English
);
```

### Document Translation

```typescript
const longText = `...your long document...`;

const translated = await languageManager.translateDocument(
  longText,
  'ta', // Target: Tamil
  'en'  // Source: English
);
```

## Supported Languages

### Directly Supported (15)
Hindi, English, Bengali, Telugu, Marathi, Tamil, Gujarati, Urdu, Kannada, Malayalam, Odia, Punjabi, Assamese, Nepali, Sindhi

### Mapped Languages (7)
Maithili→Hindi, Santali→Hindi, Kashmiri→Urdu, Dogri→Hindi, Konkani→Marathi, Manipuri→Bengali, Bodo→Hindi

## Protected Business Terms

These terms are automatically protected from translation:
- **Business**: udhar khata, baki, jama-kharch
- **Legal**: GSTIN, HSN, SAC, PAN, TDS, e-way bill
- **Technical**: SKU, ERP, CRM, POS

## API Endpoints

### Single Translation
```bash
POST /api/aws/translate
{
  "text": "Create invoice",
  "sourceLanguage": "en",
  "targetLanguage": "hi",
  "useCache": true
}
```

### Batch Translation
```bash
POST /api/aws/translate/batch
{
  "texts": ["Invoice", "Payment", "Stock"],
  "sourceLanguage": "en",
  "targetLanguage": "hi"
}
```

### Statistics
```bash
GET /api/aws/translate?action=stats
```

## Cost Optimization

### Caching Strategy
- **Memory Cache**: 1 hour (instant access)
- **DynamoDB Cache**: 30 days (fast access)
- **Target Hit Rate**: >70%

### Expected Costs
- Without caching: ~$22.50/month (1000 translations/day)
- With 70% cache: ~$6.75/month
- **Savings: 70%**

## Monitoring

### Check Translation Status
```typescript
const isEnabled = languageManager.isRealTranslationEnabled();
console.log('AWS Translate:', isEnabled ? 'Enabled' : 'Disabled');
```

### View Statistics
```typescript
const stats = await languageManager.getTranslationStatistics();
console.log('Cache hit rate:', stats.hitRate + '%');
console.log('Cost saved:', '$' + stats.totalCostSaved);
```

## Common Use Cases

### 1. Invoice Translation
```typescript
const invoiceText = `
  Invoice #INV-001
  Customer: ABC Traders
  Amount: ₹10,000
  GSTIN: 29ABCDE1234F1Z5
`;

const translated = await languageManager.translateText(
  invoiceText,
  'hi',
  'en'
);
// GSTIN will be protected from translation
```

### 2. UI Label Translation
```typescript
const labels = [
  'Dashboard',
  'Products',
  'Customers',
  'Reports'
];

const translatedLabels = await languageManager.translateBatch(
  labels,
  'ta', // Tamil
  'en'
);
```

### 3. Document Translation
```typescript
const report = `...long financial report...`;

const translatedReport = await languageManager.translateDocument(
  report,
  'gu', // Gujarati
  'en'
);
```

## Troubleshooting

### Translation Not Working
1. Check if enabled: `ENABLE_AWS_TRANSLATE=true`
2. Verify AWS credentials
3. Check DynamoDB table exists
4. View browser console for errors

### High Costs
1. Check cache hit rate (should be >70%)
2. Increase cache TTL
3. Preload common translations
4. Use batch operations

### Slow Performance
1. Check network latency
2. Verify cache is working
3. Use batch for multiple texts
4. Monitor AWS region latency

## Best Practices

1. **Always use caching** for repeated translations
2. **Batch similar requests** for better performance
3. **Protect business terms** by adding to custom terminology
4. **Monitor costs** regularly through statistics
5. **Handle errors gracefully** with fallback to original text

## Next Steps

1. Test translation in your components
2. Monitor cache hit rates
3. Add custom business terms
4. Preload common translations
5. Optimize batch sizes

## Support

- Demo: `/examples/aws-translate`
- Documentation: `lib/services/aws/AWS_TRANSLATE_README.md`
- API: `/api/aws/translate`

## Requirements Satisfied

✅ 2.4: AWS Translate for 22 Indian languages
✅ 2.5: Translation caching and custom terminology
✅ Cost optimization through multi-tier caching
✅ Batch translation support
✅ Fallback when unavailable
