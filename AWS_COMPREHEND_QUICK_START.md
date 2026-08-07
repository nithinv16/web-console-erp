# AWS Comprehend Quick Start Guide

## Overview

AWS Comprehend integration enables automatic document analysis, entity extraction, sentiment analysis, and key phrase extraction for your ERP system.

## Quick Setup

### 1. Prerequisites

AWS Comprehend SDK is already installed. Ensure your AWS credentials are configured in `.env.local`:

```env
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=ap-south-1
```

### 2. Test the Integration

Visit the example page to test AWS Comprehend:

```
http://localhost:3000/examples/aws-comprehend
```

## Common Use Cases

### 1. Analyze Invoice

```typescript
import { ComprehendClientService, DocumentAnalyzerService } from '@/lib/services/aws';

const comprehend = new ComprehendClientService({ region: 'ap-south-1' });
const analyzer = new DocumentAnalyzerService(comprehend);

const result = await analyzer.analyzeInvoice(invoiceText);

console.log(result.invoiceData);
// {
//   invoiceNumber: 'INV-2024-001',
//   date: '15 January 2024',
//   customerName: 'ABC Traders',
//   gstin: '27AABCU9603R1ZM',
//   totalAmount: 3923.50,
//   items: [...]
// }
```

### 2. Analyze Customer Feedback

```typescript
const feedback = await analyzer.analyzeFeedback(feedbackText);

console.log(feedback.feedbackData);
// {
//   sentiment: 'POSITIVE',
//   sentimentScore: 0.85,
//   mainConcerns: ['delivery time', 'packaging'],
//   actionableItems: ['improve packaging'],
//   customerSatisfaction: 'high'
// }
```

### 3. Extract Entities

```typescript
const result = await comprehend.extractEntities({
  text: 'Invoice from ABC Traders (GSTIN: 27AABCU9603R1ZM) dated 15 Jan 2024',
});

console.log(result.entities);
// [
//   { text: 'ABC Traders', type: 'ORGANIZATION', score: 0.99 },
//   { text: '15 Jan 2024', type: 'DATE', score: 0.98 },
//   ...
// ]
```

### 4. Batch Process Feedbacks

```typescript
const feedbacks = [
  'Great product, fast delivery!',
  'Quality is good but price is high',
  'Disappointed with customer service'
];

const summary = await analyzer.analyzeFeedbackBatch(feedbacks);

console.log(summary);
// {
//   overallSentiment: 'MIXED',
//   averageSentimentScore: 0.65,
//   commonThemes: ['product quality', 'delivery', 'price'],
//   topConcerns: ['customer service', 'price'],
//   satisfactionRate: 66.7
// }
```

## API Endpoints

### Analyze Document
```bash
curl -X POST http://localhost:3000/api/aws/comprehend/analyze-document \
  -H "Content-Type: application/json" \
  -d '{
    "text": "Your document text here",
    "documentType": "invoice"
  }'
```

### Analyze Invoice
```bash
curl -X POST http://localhost:3000/api/aws/comprehend/analyze-invoice \
  -H "Content-Type: application/json" \
  -d '{
    "text": "Invoice #INV-001\nDate: 15 Jan 2024\nTotal: ₹10,000"
  }'
```

### Analyze Feedback
```bash
curl -X POST http://localhost:3000/api/aws/comprehend/analyze-feedback \
  -H "Content-Type: application/json" \
  -d '{
    "text": "Great product, very satisfied!"
  }'
```

### Batch Analyze
```bash
curl -X POST http://localhost:3000/api/aws/comprehend/batch-analyze \
  -H "Content-Type: application/json" \
  -d '{
    "documents": [
      {
        "id": "doc1",
        "text": "Invoice text...",
        "documentType": "invoice"
      },
      {
        "id": "doc2",
        "text": "Feedback text...",
        "documentType": "feedback"
      }
    ]
  }'
```

## Integration Examples

### Auto-fill Invoice Form

```typescript
// In your invoice upload handler
async function handleInvoiceUpload(text: string) {
  const analyzer = new DocumentAnalyzerService(comprehend);
  const result = await analyzer.analyzeInvoice(text);
  
  // Auto-fill form
  setFormData({
    invoiceNumber: result.invoiceData.invoiceNumber,
    date: result.invoiceData.date,
    customerName: result.invoiceData.customerName,
    gstin: result.invoiceData.gstin,
    amount: result.invoiceData.totalAmount,
  });
}
```

### Monitor Customer Satisfaction

```typescript
// In your feedback collection system
async function processFeedback(feedbackText: string) {
  const analyzer = new DocumentAnalyzerService(comprehend);
  const result = await analyzer.analyzeFeedback(feedbackText);
  
  // Alert if negative
  if (result.feedbackData.sentiment === 'NEGATIVE') {
    await sendAlertToSupport({
      feedback: feedbackText,
      concerns: result.feedbackData.mainConcerns,
      actionItems: result.feedbackData.actionableItems,
    });
  }
  
  // Store with analysis
  await saveFeedback({
    text: feedbackText,
    sentiment: result.feedbackData.sentiment,
    satisfaction: result.feedbackData.customerSatisfaction,
  });
}
```

### Extract Business Data

```typescript
// Extract GSTINs and amounts from any document
const businessData = await comprehend.extractBusinessEntities(documentText);

console.log(businessData);
// {
//   gstins: ['27AABCU9603R1ZM'],
//   amounts: ['₹10,000', '₹500'],
//   dates: ['15 Jan 2024'],
//   organizations: ['ABC Traders', 'XYZ Corp'],
//   products: ['Maggi Noodles', 'Britannia Biscuits']
// }
```

## Features

### Entity Types Detected
- **PERSON**: Names of people
- **ORGANIZATION**: Company names
- **DATE**: Dates and times
- **QUANTITY**: Numbers and amounts
- **LOCATION**: Places and addresses
- **COMMERCIAL_ITEM**: Product names
- **TITLE**: Document titles
- **EVENT**: Events and occasions

### Sentiment Types
- **POSITIVE**: Positive feedback
- **NEGATIVE**: Negative feedback
- **NEUTRAL**: Neutral feedback
- **MIXED**: Mixed emotions

### Document Types Supported
- **Invoice**: Structured invoice data extraction
- **Receipt**: Transaction details extraction
- **Feedback**: Sentiment and satisfaction analysis
- **General**: Entity and key phrase extraction

## Cost Optimization

### Best Practices
1. **Use batch processing** for multiple documents (up to 25 per call)
2. **Cache results** - responses are cached automatically
3. **Filter text** - remove unnecessary content before analysis
4. **Combine operations** - extract entities, sentiment, and phrases in one call

### Expected Costs
- 1,000 invoices: ~$0.15/month
- 10,000 feedbacks: ~$0.60/month
- 50,000 documents: ~$15/month

## Troubleshooting

### Issue: "Text size limit exceeded"
**Solution**: Split large documents into chunks < 5000 bytes

### Issue: Low accuracy for Hindi text
**Solution**: AWS Comprehend works best with English. Consider translating first.

### Issue: GSTIN not detected
**Solution**: GSTINs are extracted using regex, not AWS Comprehend. Check the format.

### Issue: Incorrect sentiment
**Solution**: Ensure text is clean and well-formatted. Try with English translation.

## Next Steps

1. **Test with real documents** at `/examples/aws-comprehend`
2. **Integrate with document upload** workflows
3. **Set up monitoring** for API usage and costs
4. **Build analytics dashboard** for sentiment trends
5. **Automate workflows** based on analysis results

## Support

- Full documentation: `lib/services/aws/AWS_COMPREHEND_README.md`
- AWS Comprehend docs: https://docs.aws.amazon.com/comprehend/
- Example page: http://localhost:3000/examples/aws-comprehend

## Related Services

- **AWS Textract**: OCR for scanned documents
- **AWS Translate**: Translation for multilingual documents
- **AWS Bedrock**: Advanced NLP with LLMs
