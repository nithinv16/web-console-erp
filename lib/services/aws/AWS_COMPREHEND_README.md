# AWS Comprehend Integration

AWS Comprehend integration for document analysis, entity extraction, sentiment analysis, and key phrase extraction in the ERP system.

## Overview

This integration provides:
- **Entity Extraction**: Automatically identify names, dates, amounts, organizations, GSTINs, and products
- **Sentiment Analysis**: Analyze customer feedback to understand satisfaction levels
- **Key Phrase Extraction**: Extract important topics and themes from documents
- **Document Analysis**: Process invoices, receipts, and feedback with structured data extraction
- **Batch Processing**: Efficiently analyze multiple documents in parallel

## Features

### 1. Entity Extraction
Extract structured information from unstructured text:
- Person names
- Organizations
- Dates and times
- Monetary amounts
- Locations
- Products and commercial items
- Custom business entities (GSTINs, invoice numbers)

### 2. Sentiment Analysis
Analyze customer feedback and reviews:
- Overall sentiment (Positive, Negative, Neutral, Mixed)
- Sentiment scores for each emotion
- Customer satisfaction levels
- Actionable insights from feedback

### 3. Document Analysis
Specialized analysis for business documents:
- **Invoices**: Extract invoice number, date, customer, GSTIN, amounts, line items
- **Receipts**: Extract transaction details and purchased items
- **Feedback**: Analyze sentiment, concerns, and satisfaction
- **General**: Extract entities and key information

### 4. Batch Processing
Process multiple documents efficiently:
- Batch entity extraction (up to 25 documents)
- Batch sentiment analysis
- Batch key phrase extraction
- Parallel processing for speed

## Installation

### 1. Install AWS SDK

```bash
npm install @aws-sdk/client-comprehend
```

### 2. Configure AWS Credentials

Add to `.env.local`:

```env
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=ap-south-1
```

### 3. Enable AWS Comprehend

Ensure AWS Comprehend is enabled in your AWS account for the Mumbai region (ap-south-1).

## Usage

### Basic Entity Extraction

```typescript
import { ComprehendClientService } from '@/lib/services/aws/comprehend-client';

const comprehend = new ComprehendClientService({
  region: 'ap-south-1',
});

const result = await comprehend.extractEntities({
  text: 'Invoice from ABC Traders (GSTIN: 27AABCU9603R1ZM) dated 15 Jan 2024 for ₹10,000',
});

console.log(result.entities);
// [
//   { text: 'ABC Traders', type: 'ORGANIZATION', score: 0.99 },
//   { text: '15 Jan 2024', type: 'DATE', score: 0.98 },
//   { text: '₹10,000', type: 'QUANTITY', score: 0.95 }
// ]
```

### Sentiment Analysis

```typescript
const sentiment = await comprehend.analyzeSentiment({
  text: 'The product quality is excellent but delivery was delayed.',
});

console.log(sentiment);
// {
//   sentiment: 'MIXED',
//   sentimentScore: {
//     positive: 0.65,
//     negative: 0.25,
//     neutral: 0.08,
//     mixed: 0.02
//   }
// }
```

### Document Analysis

```typescript
import { DocumentAnalyzerService } from '@/lib/services/aws/document-analyzer';

const analyzer = new DocumentAnalyzerService(comprehend);

// Analyze invoice
const invoiceResult = await analyzer.analyzeInvoice(invoiceText);
console.log(invoiceResult.invoiceData);
// {
//   invoiceNumber: 'INV-2024-001',
//   date: '15 January 2024',
//   customerName: 'ABC Traders',
//   gstin: '27AABCU9603R1ZM',
//   totalAmount: 10000,
//   items: [...]
// }

// Analyze feedback
const feedbackResult = await analyzer.analyzeFeedback(feedbackText);
console.log(feedbackResult.feedbackData);
// {
//   sentiment: 'POSITIVE',
//   sentimentScore: 0.85,
//   mainConcerns: ['delivery time', 'packaging'],
//   actionableItems: ['improve packaging'],
//   customerSatisfaction: 'high'
// }
```

### Batch Processing

```typescript
// Batch analyze multiple feedbacks
const feedbacks = [
  'Great product, fast delivery!',
  'Quality is good but price is high',
  'Disappointed with customer service'
];

const batchResult = await analyzer.analyzeFeedbackBatch(feedbacks);
console.log(batchResult);
// {
//   overallSentiment: 'MIXED',
//   averageSentimentScore: 0.65,
//   commonThemes: ['product quality', 'delivery', 'price', 'customer service'],
//   topConcerns: ['customer service', 'price'],
//   satisfactionRate: 66.7
// }
```

## API Endpoints

### Analyze Document
```
POST /api/aws/comprehend/analyze-document
```

Request:
```json
{
  "text": "Document text...",
  "documentType": "invoice|receipt|feedback|general",
  "languageCode": "en"
}
```

### Analyze Invoice
```
POST /api/aws/comprehend/analyze-invoice
```

Request:
```json
{
  "text": "Invoice text..."
}
```

### Analyze Feedback
```
POST /api/aws/comprehend/analyze-feedback
```

Request (single):
```json
{
  "text": "Feedback text..."
}
```

Request (batch):
```json
{
  "feedbacks": ["Feedback 1", "Feedback 2", ...]
}
```

### Batch Analyze
```
POST /api/aws/comprehend/batch-analyze
```

Request:
```json
{
  "documents": [
    {
      "id": "doc1",
      "text": "Document text...",
      "documentType": "invoice"
    }
  ],
  "languageCode": "en"
}
```

## Integration with Document Upload

### Example: Analyze Uploaded Invoice

```typescript
// In your document upload handler
import { DocumentAnalyzerService } from '@/lib/services/aws/document-analyzer';

async function handleInvoiceUpload(file: File) {
  // Extract text from file (using OCR if needed)
  const text = await extractTextFromFile(file);
  
  // Analyze with Comprehend
  const analyzer = new DocumentAnalyzerService(comprehend);
  const result = await analyzer.analyzeInvoice(text);
  
  // Auto-fill invoice form
  return {
    invoiceNumber: result.invoiceData.invoiceNumber,
    date: result.invoiceData.date,
    customerName: result.invoiceData.customerName,
    gstin: result.invoiceData.gstin,
    amount: result.invoiceData.totalAmount,
    items: result.invoiceData.items,
  };
}
```

### Example: Analyze Customer Feedback

```typescript
// In your feedback collection system
async function processFeedback(feedbackText: string) {
  const analyzer = new DocumentAnalyzerService(comprehend);
  const result = await analyzer.analyzeFeedback(feedbackText);
  
  // Store feedback with analysis
  await saveFeedback({
    text: feedbackText,
    sentiment: result.feedbackData.sentiment,
    satisfactionLevel: result.feedbackData.customerSatisfaction,
    concerns: result.feedbackData.mainConcerns,
    actionItems: result.feedbackData.actionableItems,
  });
  
  // Alert if negative feedback
  if (result.feedbackData.sentiment === 'NEGATIVE') {
    await sendAlertToSupport(result);
  }
}
```

## Supported Languages

AWS Comprehend supports:
- English (en)
- Hindi (hi)
- Spanish (es)
- French (fr)
- German (de)
- Portuguese (pt)
- Italian (it)
- Japanese (ja)
- Korean (ko)
- Chinese (zh)
- Arabic (ar)

For Indian languages, English (en) provides the best results for business documents.

## Cost Optimization

### Caching
Results are automatically cached to reduce API calls:
- Entity extraction results cached for 1 hour
- Sentiment analysis cached for 1 hour
- Document analysis cached for 24 hours

### Batch Processing
Use batch APIs when processing multiple documents:
- Up to 25 documents per batch
- Significantly reduces API calls
- Lower cost per document

### Best Practices
1. **Use batch processing** for multiple documents
2. **Cache results** for frequently analyzed documents
3. **Filter text** to remove unnecessary content before analysis
4. **Combine operations** - extract entities, sentiment, and key phrases in one call
5. **Set appropriate confidence thresholds** to filter low-quality results

## Pricing

AWS Comprehend pricing (as of 2024):
- Entity extraction: $0.0001 per unit (100 characters)
- Sentiment analysis: $0.0001 per unit
- Key phrase extraction: $0.0001 per unit
- Language detection: $0.0001 per unit

Example costs:
- Analyze 1000 invoices (500 chars each): ~$0.15
- Analyze 10,000 customer feedbacks (200 chars each): ~$0.60
- Monthly cost for 50,000 documents: ~$15

## Error Handling

```typescript
try {
  const result = await comprehend.extractEntities({ text });
} catch (error) {
  if (error.name === 'TextSizeLimitExceededException') {
    // Text is too large (max 5000 bytes)
    console.error('Text exceeds size limit');
  } else if (error.name === 'UnsupportedLanguageException') {
    // Language not supported
    console.error('Language not supported');
  } else {
    // Other errors
    console.error('Analysis failed:', error);
  }
}
```

## Testing

Test the integration at:
```
http://localhost:3000/examples/aws-comprehend
```

## Limitations

1. **Text Size**: Maximum 5000 bytes per request
2. **Batch Size**: Maximum 25 documents per batch request
3. **Rate Limits**: 20 requests per second (can be increased)
4. **Language Support**: Best results with English for business documents
5. **Custom Entities**: GSTIN and Indian-specific entities require regex extraction

## Troubleshooting

### Issue: "UnsupportedLanguageException"
**Solution**: Ensure language code is supported. Use 'en' for English or auto-detect.

### Issue: "TextSizeLimitExceededException"
**Solution**: Split large documents into smaller chunks (< 5000 bytes each).

### Issue: Low entity extraction accuracy
**Solution**: 
- Ensure text is clean and well-formatted
- Use English for business documents
- Increase confidence threshold filtering

### Issue: Incorrect sentiment for Hindi text
**Solution**: AWS Comprehend has limited Hindi support. Consider using English translation first.

## Next Steps

1. **Integrate with OCR**: Use AWS Textract for scanned documents
2. **Custom Entity Recognition**: Train custom models for industry-specific entities
3. **Real-time Processing**: Set up Lambda functions for automatic document processing
4. **Analytics Dashboard**: Build dashboards to visualize sentiment trends
5. **Automated Workflows**: Trigger actions based on sentiment (e.g., alert on negative feedback)

## Support

For issues or questions:
1. Check AWS Comprehend documentation: https://docs.aws.amazon.com/comprehend/
2. Review error logs in CloudWatch
3. Test with sample documents in the example page
4. Contact AWS support for service-specific issues

## Related Services

- **AWS Textract**: OCR for scanned documents
- **AWS Translate**: Translation for multilingual documents
- **AWS Bedrock**: Advanced NLP with LLMs
- **AWS Lambda**: Serverless document processing
