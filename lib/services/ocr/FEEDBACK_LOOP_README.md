## OCR Feedback Loop System

### Overview

The OCR Feedback Loop system collects user corrections on OCR extractions and uses them to continuously improve model accuracy through automated retraining. This implements a complete machine learning operations (MLOps) pipeline for OCR model improvement.

**Task:** 21.4 - Implement feedback loop  
**Requirements:** 22.3, 30.1-30.3

### Features

✅ **Correction Collection**
- Collect individual corrections via API
- Batch correction submission
- Support for multiple correction types (OCR, Classification, Matching, Field Value)
- Automatic confidence scoring

✅ **Automated Retraining**
- Trigger retraining when threshold met (100+ corrections)
- Weekly automatic retraining schedule
- Validation before deployment
- Rollback capability

✅ **Performance Tracking**
- Model version history
- Accuracy metrics over time
- Correction statistics and trends
- Field-level performance analysis

✅ **User Interface**
- Correction form component
- Feedback dashboard
- Real-time statistics
- Model performance visualization

### Architecture

```
┌─────────────────┐
│  User Interface │
│  (Correction    │
│   Form)         │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  API Routes     │
│  /api/ocr/      │
│  corrections    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ FeedbackLoop    │
│ Service         │
└────────┬────────┘
         │
         ├──────────────────┐
         │                  │
         ▼                  ▼
┌─────────────────┐  ┌─────────────────┐
│  Database       │  │  ML Pipeline    │
│  (Corrections,  │  │  (Retraining)   │
│   Models)       │  │                 │
└─────────────────┘  └─────────────────┘
```

### Database Schema

#### ocr_corrections
Stores user corrections for model training:
- `id`: UUID primary key
- `document_id`: Reference to processed document
- `user_id`: User who made the correction
- `correction_type`: OCR | CLASSIFICATION | MATCHING | FIELD_VALUE
- `field_name`: Name of the corrected field
- `original_value`: OCR extracted value
- `corrected_value`: User-corrected value
- `confidence`: Original confidence score
- `metadata`: Additional context
- `created_at`: Timestamp

#### ocr_model_versions
Tracks model versions and performance:
- `id`: UUID primary key
- `version`: Model version identifier
- `accuracy_before`: Accuracy before retraining
- `accuracy_after`: Accuracy after retraining
- `improvement`: Improvement percentage
- `trained_on_corrections`: Number of corrections used
- `trained_at`: Training timestamp
- `deployed_at`: Deployment timestamp
- `status`: trained | active | inactive | failed

#### ocr_retraining_jobs
Manages retraining job queue:
- `id`: UUID primary key
- `status`: pending | running | completed | failed
- `model_version`: Generated model version
- `corrections_count`: Number of corrections processed
- `queued_at`: When job was queued
- `started_at`: When job started
- `completed_at`: When job completed
- `error_message`: Error details if failed

#### ocr_performance_metrics
Detailed performance tracking:
- `id`: UUID primary key
- `model_version`: Model version
- `metric_type`: accuracy | precision | recall | f1_score | confidence
- `metric_value`: Metric value (0-1)
- `field_name`: Specific field (optional)
- `document_type`: Document type (optional)
- `measured_at`: Measurement timestamp

### Usage

#### 1. Collecting Corrections

**Single Correction:**
```typescript
import { feedbackLoopService } from '@/lib/services/ocr/feedback-loop';

await feedbackLoopService.collectCorrection({
  documentId: 'doc-123',
  userId: 'user-456',
  correctionType: 'OCR',
  fieldName: 'vendorGSTIN',
  originalValue: '29ABCDE1234F1Z5',
  correctedValue: '29ABCDE1234F1Z6',
  confidence: 0.75,
  metadata: {
    documentType: 'invoice',
    provider: 'google',
  },
});
```

**Batch Corrections:**
```typescript
await feedbackLoopService.collectCorrections([
  {
    documentId: 'doc-123',
    userId: 'user-456',
    correctionType: 'OCR',
    fieldName: 'vendorGSTIN',
    originalValue: '29ABCDE1234F1Z5',
    correctedValue: '29ABCDE1234F1Z6',
    confidence: 0.75,
  },
  {
    documentId: 'doc-123',
    userId: 'user-456',
    correctionType: 'FIELD_VALUE',
    fieldName: 'totalAmount',
    originalValue: 10000,
    correctedValue: 10500,
    confidence: 0.92,
  },
]);
```

#### 2. API Endpoints

**Submit Correction:**
```bash
POST /api/ocr/corrections
Content-Type: application/json

{
  "documentId": "doc-123",
  "correctionType": "OCR",
  "fieldName": "vendorGSTIN",
  "originalValue": "29ABCDE1234F1Z5",
  "correctedValue": "29ABCDE1234F1Z6",
  "confidence": 0.75
}
```

**Submit Batch Corrections:**
```bash
POST /api/ocr/corrections/batch
Content-Type: application/json

{
  "corrections": [
    {
      "documentId": "doc-123",
      "correctionType": "OCR",
      "fieldName": "vendorGSTIN",
      "originalValue": "29ABCDE1234F1Z5",
      "correctedValue": "29ABCDE1234F1Z6",
      "confidence": 0.75
    }
  ]
}
```

**Get Correction Statistics:**
```bash
GET /api/ocr/corrections?days=30
```

**Get Model History:**
```bash
GET /api/ocr/models
```

**Trigger Retraining:**
```bash
POST /api/ocr/models/retrain
Content-Type: application/json

{
  "days": 30
}
```

#### 3. Using UI Components

**Correction Form:**
```tsx
import { CorrectionForm } from '@/components/ocr/CorrectionForm';

<CorrectionForm
  documentId="doc-123"
  fieldName="vendorGSTIN"
  originalValue="29ABCDE1234F1Z5"
  confidence={0.75}
  onSubmit={() => {
    console.log('Correction submitted');
  }}
/>
```

**Feedback Dashboard:**
```tsx
import { FeedbackDashboard } from '@/components/ocr/FeedbackDashboard';

<FeedbackDashboard />
```

### Retraining Process

The retraining process is triggered automatically when:
1. **Threshold Met:** 100+ corrections collected since last training
2. **Time Interval:** 7 days since last training

**Retraining Steps:**
1. Collect feedback data from last 30 days
2. Export corrections to training format
3. Trigger ML pipeline (placeholder for actual training)
4. Validate new model on test data
5. Deploy if accuracy improved by >2%
6. Record model version and metrics

**Note:** The current implementation includes placeholders for the actual ML training pipeline. In production, this would integrate with:
- Google Cloud Vertex AI
- AWS SageMaker
- Azure Machine Learning
- Custom ML infrastructure

### Monitoring & Analytics

#### Correction Statistics

```typescript
const stats = await feedbackLoopService.getCorrectionStats(30);

console.log(stats);
// {
//   totalCorrections: 150,
//   correctionsByType: {
//     OCR: 100,
//     CLASSIFICATION: 30,
//     MATCHING: 15,
//     FIELD_VALUE: 5
//   },
//   correctionsByField: {
//     vendorGSTIN: 45,
//     invoiceNumber: 30,
//     totalAmount: 25,
//     ...
//   },
//   topCorrectedFields: [
//     { field: 'vendorGSTIN', count: 45 },
//     { field: 'invoiceNumber', count: 30 },
//     ...
//   ],
//   averageConfidence: 0.78,
//   trend: 'improving'
// }
```

#### Model Performance History

```typescript
const history = await feedbackLoopService.getModelPerformanceHistory();

console.log(history);
// [
//   {
//     version: 'v1638360000000',
//     accuracy: 0.87,
//     improvement: 0.02,
//     trainedAt: Date,
//     status: 'active'
//   },
//   ...
// ]
```

### Configuration

Set retraining thresholds in `feedback-loop.ts`:

```typescript
private readonly RETRAINING_THRESHOLD = 100; // Minimum corrections
private readonly RETRAINING_INTERVAL_DAYS = 7; // Days between retraining
private readonly MIN_IMPROVEMENT_THRESHOLD = 0.02; // 2% minimum improvement
```

### Best Practices

1. **Collect Quality Corrections**
   - Ensure users understand the correct format
   - Validate corrections before submission
   - Provide clear UI for correction entry

2. **Monitor Performance**
   - Track correction trends
   - Monitor model accuracy over time
   - Alert on performance degradation

3. **Gradual Rollout**
   - Test new models on subset of traffic
   - Monitor for regressions
   - Keep rollback capability

4. **Data Quality**
   - Filter out low-confidence corrections
   - Remove duplicate corrections
   - Validate correction format

5. **User Feedback**
   - Show users how their corrections help
   - Display model improvement metrics
   - Acknowledge contributions

### Troubleshooting

**Issue: Retraining not triggering**
- Check correction count: Need 100+ corrections
- Check time since last training: Need 7+ days
- Check retraining job queue for errors

**Issue: Model accuracy not improving**
- Review correction quality
- Check for data imbalance
- Increase training data size
- Adjust model hyperparameters

**Issue: High correction rate**
- Analyze top corrected fields
- Check image quality
- Review OCR provider performance
- Consider field-specific models

### Future Enhancements

- [ ] Active learning: Prioritize uncertain predictions for review
- [ ] A/B testing: Test new models on subset of traffic
- [ ] Explainability: Show which features influenced predictions
- [ ] Auto-labeling: Use high-confidence predictions as training data
- [ ] Field-specific models: Train specialized models for problematic fields
- [ ] Real-time retraining: Continuous model updates
- [ ] Multi-provider ensemble: Combine predictions from multiple OCR providers

### References

- [Google Cloud Document AI](https://cloud.google.com/document-ai/docs)
- [Azure Form Recognizer](https://docs.microsoft.com/en-us/azure/applied-ai-services/form-recognizer/)
- [AWS Textract](https://docs.aws.amazon.com/textract/)
- [MLOps Best Practices](https://cloud.google.com/architecture/mlops-continuous-delivery-and-automation-pipelines-in-machine-learning)

### Support

For issues or questions:
1. Check this README
2. Review correction statistics
3. Check model performance history
4. Contact ML team for training issues

---

**Last Updated:** November 2024  
**Version:** 1.0  
**Status:** ✅ Implemented
