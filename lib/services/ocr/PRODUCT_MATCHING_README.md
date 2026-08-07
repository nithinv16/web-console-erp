# Product Matching System

## Overview

The Product Matching system automatically matches extracted product descriptions from OCR to existing products in the catalog. It uses multiple matching strategies including exact matching, HSN code matching, and fuzzy text matching.

**Task:** 21.8 - Implement product matching  
**Requirements:** 22.7

## Features

- **Exact Matching**: Matches by product name, SKU, or aliases
- **HSN Code Matching**: Matches products with the same HSN code
- **Fuzzy Matching**: Uses Levenshtein distance for similar product names
- **Confidence Scoring**: Provides confidence scores for each match
- **Alternative Suggestions**: Suggests multiple possible matches
- **New Product Suggestions**: Recommends creating new products when no match found
- **Category Suggestions**: Suggests product categories based on HSN codes

## How It Works

### Matching Process

1. **Load Product Catalog**: Loads all active products from database into memory
2. **Build Indexes**: Creates HSN code index for fast lookups
3. **Try Exact Match**: Checks for exact name, SKU, or alias matches
4. **Try HSN Match**: If HSN code provided, finds products with same HSN
5. **Try Fuzzy Match**: Uses similarity algorithms to find close matches
6. **Return Results**: Returns best match with confidence score and alternatives

### Matching Strategies

#### 1. Exact Match (Confidence: 1.0)

Matches when:
- Product name exactly matches (case-insensitive, normalized)
- SKU exactly matches
- Any product alias exactly matches

```typescript
const result = await productMatcher.matchProduct('Apple iPhone 13');
// If exact match found:
// { productId: '123', matchConfidence: 1.0, matchMethod: 'exact' }
```

#### 2. HSN Code Match (Confidence: 0.85-0.95)

Matches when:
- HSN code matches a product in catalog
- If multiple products have same HSN, uses description to disambiguate
- Confidence based on description similarity

```typescript
const result = await productMatcher.matchProduct(
  'Mobile Phone',
  '8517' // HSN code for phones
);
// { productId: '123', matchConfidence: 0.9, matchMethod: 'hsn' }
```

#### 3. Fuzzy Match (Confidence: 0.6-0.9)

Matches when:
- Product name is similar (Levenshtein distance)
- Description is similar
- Aliases are similar
- Unit matches (bonus)

Similarity calculation:
- 60% weight on name similarity
- 20% weight on description similarity
- 20% weight on alias similarity
- +10% bonus if unit matches

```typescript
const result = await productMatcher.matchProduct('Appl iPhone 13'); // Typo
// { productId: '123', matchConfidence: 0.85, matchMethod: 'fuzzy' }
```

## Usage

### Basic Usage

```typescript
import { productMatcher } from '@/lib/services/ocr/product-matcher';

// Match single product
const result = await productMatcher.matchProduct(
  'Apple iPhone 13',
  '8517', // HSN code (optional)
  {
    vendorName: 'Apple Inc',
    quantity: 10,
    unit: 'PCS',
    rate: 50000
  }
);

console.log('Product ID:', result.productId);
console.log('Confidence:', result.matchConfidence);
console.log('Method:', result.matchMethod);
console.log('Alternatives:', result.alternativeMatches);
console.log('Suggest new?', result.suggestNewProduct);
```

### Batch Matching

```typescript
const lineItems = [
  { description: 'Apple iPhone 13', hsnCode: '8517', quantity: 10 },
  { description: 'Samsung Galaxy S21', hsnCode: '8517', quantity: 5 },
  { description: 'Sony Headphones', hsnCode: '8518', quantity: 20 }
];

const results = await productMatcher.matchProducts(lineItems, 'Electronics Vendor');

results.forEach((result, index) => {
  console.log(`Item ${index + 1}:`, result.productName);
  console.log('  Matched:', result.productId !== null);
  console.log('  Confidence:', result.matchConfidence);
});
```

### API Usage

#### Match Single Product

```bash
GET /api/ocr/match-products?description=Apple%20iPhone%2013&hsnCode=8517
```

Response:
```json
{
  "success": true,
  "result": {
    "productId": "123",
    "productName": "Apple iPhone 13",
    "matchConfidence": 0.95,
    "matchMethod": "exact",
    "suggestNewProduct": false,
    "alternativeMatches": [],
    "extractedData": {
      "description": "Apple iPhone 13",
      "hsnCode": "8517"
    }
  },
  "suggestion": null
}
```

#### Match Multiple Products

```bash
POST /api/ocr/match-products
Content-Type: application/json

{
  "lineItems": [
    {
      "description": "Apple iPhone 13",
      "hsnCode": "8517",
      "quantity": 10,
      "unit": "PCS"
    },
    {
      "description": "Unknown Product XYZ",
      "hsnCode": "9999"
    }
  ],
  "vendorName": "Electronics Vendor"
}
```

Response:
```json
{
  "success": true,
  "results": [...],
  "summary": {
    "total": 2,
    "matched": 1,
    "needsReview": 1,
    "suggestNew": 1
  },
  "newProductSuggestions": [
    {
      "name": "Unknown Product XYZ",
      "hsnCode": "9999",
      "suggestedCategory": "Miscellaneous Manufactured Articles"
    }
  ]
}
```

## Configuration

### Confidence Thresholds

```typescript
// Set minimum confidence for auto-matching (default: 0.75)
productMatcher.setConfidenceThreshold(0.8);

// Set minimum confidence for fuzzy matching (default: 0.6)
productMatcher.setFuzzyMatchThreshold(0.65);

// Set maximum number of alternative matches (default: 3)
productMatcher.setMaxAlternatives(5);
```

### Enable/Disable in Extractor

```typescript
import { invoiceDataExtractor } from '@/lib/services/ocr/invoice-data-extractor';

// Enable product matching (default: true)
invoiceDataExtractor.setProductMatchingEnabled(true);

// Disable product matching
invoiceDataExtractor.setProductMatchingEnabled(false);
```

## Integration with Invoice Extraction

Product matching is automatically integrated into the invoice extraction process:

```typescript
import { invoiceDataExtractor } from '@/lib/services/ocr/invoice-data-extractor';

const result = await invoiceDataExtractor.extract(ocrText);

// Each line item now has product match information
result.lineItems.forEach(item => {
  if (item.productMatch) {
    console.log('Description:', item.description);
    console.log('Matched Product:', item.productMatch.productName);
    console.log('Confidence:', item.productMatch.matchConfidence);
    
    if (item.productMatch.suggestNewProduct) {
      console.log('Suggest creating new product');
    }
  }
});
```

## UI Component

Use the `ProductMatchReview` component to review and confirm matches:

```tsx
import { ProductMatchReview } from '@/components/ocr/ProductMatchReview';

function InvoiceReviewPage() {
  const [matches, setMatches] = useState<ProductMatchResult[]>([]);

  const handleConfirm = (confirmedMatches: ProductMatchResult[]) => {
    // Save confirmed matches
    console.log('Confirmed:', confirmedMatches);
  };

  const handleCreateNew = (match: ProductMatchResult) => {
    // Open new product form
    const suggestion = productMatcher.suggestNewProduct(match);
    console.log('Create product:', suggestion);
  };

  const handleSelectAlternative = (matchIndex: number, productId: string) => {
    // Update match with selected alternative
    console.log('Selected alternative:', productId);
  };

  return (
    <ProductMatchReview
      matches={matches}
      onConfirm={handleConfirm}
      onCreateNew={handleCreateNew}
      onSelectAlternative={handleSelectAlternative}
    />
  );
}
```

## Performance

### Caching

- Product catalog is cached in memory after first load
- HSN code index is built for fast lookups
- Cache is automatically refreshed when products are added/updated

```typescript
// Clear cache to force reload
productMatcher.clearCache();

// Get cache statistics
const stats = productMatcher.getCacheStats();
console.log('Products loaded:', stats.productsLoaded);
console.log('HSN codes indexed:', stats.hsnCodesIndexed);
```

### Optimization Tips

1. **Keep product names clean**: Remove special characters, normalize spacing
2. **Use HSN codes**: Significantly improves matching accuracy
3. **Add product aliases**: Common variations of product names
4. **Batch processing**: Match multiple products at once for better performance
5. **Cache results**: Store match results to avoid re-matching same products

## Accuracy Improvement

### Learning from Corrections

When users correct matches, the system can learn:

```typescript
// Future enhancement: Track user corrections
const correction = {
  extractedDescription: 'Appl iPhone 13',
  correctedProductId: '123',
  confidence: 0.85
};

// This data can be used to:
// 1. Add aliases to products
// 2. Retrain fuzzy matching weights
// 3. Improve HSN code associations
```

### Adding Product Aliases

```sql
-- Add aliases to improve matching
UPDATE products
SET aliases = ARRAY['iPhone 13', 'Apple iPhone 13', 'iPhone13']
WHERE name = 'Apple iPhone 13 128GB';
```

## Troubleshooting

### Low Match Rates

**Problem**: Many products not matching

**Solutions**:
1. Check product names are clean and normalized
2. Ensure HSN codes are populated
3. Add product aliases for common variations
4. Lower fuzzy match threshold temporarily
5. Review OCR quality - improve extraction first

### False Matches

**Problem**: Wrong products being matched

**Solutions**:
1. Increase confidence threshold
2. Review HSN code accuracy
3. Add more specific product descriptions
4. Use vendor-specific product catalogs
5. Implement manual review for low-confidence matches

### Performance Issues

**Problem**: Matching is slow

**Solutions**:
1. Ensure product catalog is cached
2. Use batch matching instead of individual calls
3. Limit catalog size (filter by vendor, category)
4. Add database indexes on product name, HSN code
5. Consider using search engine (Elasticsearch) for large catalogs

## Future Enhancements

1. **Machine Learning**: Train ML model on historical matches
2. **Vendor-Specific Catalogs**: Maintain separate catalogs per vendor
3. **Image Matching**: Match products by packaging images
4. **Barcode Integration**: Match by barcode/UPC codes
5. **Price Validation**: Flag matches with significantly different prices
6. **Quantity Unit Conversion**: Auto-convert units (kg to grams, etc.)
7. **Multi-Language Support**: Match products in regional languages

## References

- Task 21.8: Implement product matching
- Requirement 22.7: Product matching from OCR
- Related: Task 21.2 (Invoice data extraction)
- Related: Task 21.3 (Confidence scoring)

