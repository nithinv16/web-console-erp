# Fraud Detection System

## Overview

The AI-powered fraud detection system provides comprehensive monitoring and analysis capabilities to identify suspicious transactions, employee fraud, fake GSTINs, and inventory shrinkage. The system uses behavior profiling, anomaly detection, and pattern recognition to protect your business from fraud and losses.

## Components

### 1. Fraud Detection Engine (`fraud-detection.ts`)

Core fraud detection service that analyzes transactions in real-time and identifies suspicious patterns.

**Key Features:**
- Real-time transaction analysis
- Duplicate invoice detection
- Unusual discount detection
- Irregular timing detection
- Employee behavior profiling
- GSTIN validation
- Inventory shrinkage monitoring
- Refund pattern analysis

**Requirements Covered:**
- 12.1: Real-time transaction analysis and pattern detection
- 12.2: Employee behavior monitoring
- 12.3: GSTIN validation and fake detection
- 12.4: Inventory shrinkage monitoring
- 12.5: Employee fraud detection

### 2. GSTIN Validator (`gstin-validator.ts`)

Comprehensive GSTIN validation utility with format checking, checksum validation, and fake pattern detection.

**Key Features:**
- Format validation (15-character structure)
- State code validation (01-37)
- PAN format validation
- Checksum validation using official algorithm
- Fake pattern detection
- Batch validation support
- IGST requirement checking

**Functions:**
- `validateGSTIN(gstin)` - Validate GSTIN format and structure
- `extractPAN(gstin)` - Extract PAN from GSTIN
- `extractStateCode(gstin)` - Get state code
- `getStateName(gstin)` - Get state name
- `requiresIGST(sellerGSTIN, buyerGSTIN)` - Check if IGST applies
- `formatGSTIN(gstin)` - Format for display
- `sanitizeGSTIN(input)` - Clean input

### 3. Inventory Shrinkage Service (`inventory-shrinkage.ts`)

Advanced inventory shrinkage detection and analysis system.

**Key Features:**
- Warehouse-level shrinkage analysis
- Product-level shrinkage tracking
- Pattern identification (time, location, product, employee)
- Trend analysis over time
- Location comparison
- High-risk product identification
- Automated recommendations

**Analysis Types:**
- Expected vs actual inventory comparison
- Shrinkage percentage calculation
- Value-based impact assessment
- Risk scoring and severity classification
- Pattern detection (time-based, category-based, employee-based)

### 4. Employee Fraud Monitor (`employee-fraud-monitor.ts`)

Comprehensive employee behavior monitoring and fraud detection.

**Key Features:**
- Behavior profile creation
- Deviation detection from normal patterns
- Multiple fraud indicator detection
- Employee comparison and ranking
- Alert generation and management
- Activity summary reports

**Alert Types:**
- Unusual activity levels
- Excessive refunds
- Unauthorized discounts
- After-hours activity
- High-value transactions
- Suspicious adjustments

## Usage Examples

### 1. Analyze a Transaction for Fraud

```typescript
import { fraudDetection } from '@/lib/services/ai/fraud-detection';

const transaction = {
  id: 'txn_123',
  type: 'sale',
  amount: 50000,
  discount: 30000,
  invoiceNumber: 'INV-001',
  timestamp: new Date(),
  employeeId: 'emp_456'
};

const alert = await fraudDetection.analyzeTransaction(transaction);

if (alert) {
  console.log(`Fraud Alert: ${alert.description}`);
  console.log(`Risk Score: ${alert.riskScore}`);
  console.log(`Severity: ${alert.severity}`);
  console.log(`Evidence:`, alert.evidence);
  
  // Save alert to database
  await fraudDetection.saveFraudAlert(alert);
}
```

### 2. Validate GSTIN

```typescript
import { validateGSTIN, formatGSTIN } from '@/lib/utils/gstin-validator';

const gstin = '27AAPFU0939F1ZV';
const result = validateGSTIN(gstin);

if (result.valid) {
  console.log(`Valid GSTIN: ${formatGSTIN(gstin)}`);
  console.log(`State: ${result.stateName}`);
  console.log(`PAN: ${result.pan}`);
} else {
  console.log('Invalid GSTIN');
  console.log('Errors:', result.errors);
  console.log('Risk Level:', result.riskLevel);
}
```

### 3. Detect Inventory Shrinkage

```typescript
import { inventoryShrinkageService } from '@/lib/services/ai/inventory-shrinkage';

const startDate = new Date('2024-01-01');
const endDate = new Date('2024-01-31');

const analysis = await inventoryShrinkageService.analyzeShrinkage(
  'warehouse_123',
  startDate,
  endDate
);

console.log(`Shrinkage: ${analysis.summary.shrinkagePercentage.toFixed(2)}%`);
console.log(`Value Lost: ₹${analysis.summary.shrinkageValue.toFixed(2)}`);
console.log(`Risk Score: ${analysis.riskScore}`);
console.log(`Severity: ${analysis.severity}`);

// Get affected products
analysis.products.forEach(product => {
  if (product.riskLevel === 'high' || product.riskLevel === 'critical') {
    console.log(`High Risk: ${product.productName}`);
    console.log(`  Shrinkage: ${product.shrinkage} units`);
    console.log(`  Value: ₹${product.shrinkageValue.toFixed(2)}`);
  }
});

// Review recommendations
console.log('Recommendations:');
analysis.recommendations.forEach(rec => console.log(`- ${rec}`));
```

### 4. Monitor Employee for Fraud

```typescript
import { employeeFraudMonitor } from '@/lib/services/ai/employee-fraud-monitor';

const startDate = new Date('2024-01-01');
const endDate = new Date('2024-01-31');

const summary = await employeeFraudMonitor.monitorEmployee(
  'emp_456',
  startDate,
  endDate
);

console.log(`Employee: ${summary.employeeName}`);
console.log(`Risk Score: ${summary.riskScore}`);
console.log(`Total Transactions: ${summary.metrics.totalTransactions}`);
console.log(`Refunds: ${summary.metrics.refundCount}`);
console.log(`After-Hours: ${summary.metrics.afterHoursTransactions}`);

// Review alerts
if (summary.alerts.length > 0) {
  console.log('\nFraud Alerts:');
  summary.alerts.forEach(alert => {
    console.log(`- ${alert.alertType}: ${alert.description}`);
    console.log(`  Severity: ${alert.severity}`);
    console.log(`  Risk Score: ${alert.riskScore}`);
  });
}
```

### 5. Compare Employees

```typescript
import { employeeFraudMonitor } from '@/lib/services/ai/employee-fraud-monitor';

const comparisons = await employeeFraudMonitor.compareEmployees(
  'Sales Associate', // role
  'Sales',           // department
  startDate,
  endDate
);

console.log('Employee Risk Rankings:');
comparisons.forEach(comp => {
  console.log(`${comp.ranking}. ${comp.employeeName}`);
  console.log(`   Risk Score: ${comp.riskScore}`);
  console.log(`   Transactions: ${comp.transactionCount}`);
  console.log(`   Refund Rate: ${comp.refundRate.toFixed(2)}%`);
});
```

## Risk Scoring

### Transaction Risk Scores
- **0-30**: Low risk - Normal transaction
- **31-50**: Medium risk - Review recommended
- **51-70**: High risk - Investigation required
- **71-100**: Critical risk - Immediate action needed

### Severity Levels
- **Low**: Minor deviation, routine monitoring
- **Medium**: Notable deviation, review within 24 hours
- **High**: Significant deviation, investigate within 4 hours
- **Critical**: Severe deviation, immediate investigation required

## Alert Types

### Transaction Alerts
- `duplicate_invoice` - Same invoice number used multiple times
- `unusual_discount` - Discount exceeds normal range
- `irregular_timing` - Transaction outside business hours
- `rounded_amounts` - Suspiciously rounded amounts
- `suspicious_pattern` - Behavior deviates from profile

### Employee Alerts
- `unusual_activity` - Activity level significantly above normal
- `excessive_refunds` - Refund count exceeds threshold
- `unauthorized_discounts` - Discounts beyond authorization
- `after_hours_activity` - Transactions outside normal hours
- `high_value_transactions` - Unusually large transactions
- `suspicious_adjustments` - Excessive inventory adjustments

### GSTIN Alerts
- `fake_gstin` - GSTIN matches known fake pattern
- Invalid format, state code, or checksum

### Inventory Alerts
- `inventory_shrinkage` - Discrepancy between expected and actual
- High shrinkage percentage or value
- Suspicious patterns detected

## Best Practices

1. **Regular Monitoring**
   - Run daily fraud checks on all transactions
   - Monitor employee activity weekly
   - Analyze inventory shrinkage monthly

2. **Alert Response**
   - Investigate critical alerts within 1 hour
   - Review high-severity alerts within 4 hours
   - Document all investigations and resolutions

3. **Profile Updates**
   - Behavior profiles update automatically every 24 hours
   - Manual refresh available for immediate updates
   - Review and adjust anomaly thresholds quarterly

4. **Integration**
   - Integrate fraud checks into transaction workflows
   - Automate alert notifications via email/SMS/WhatsApp
   - Export reports for compliance and auditing

5. **Data Retention**
   - Keep fraud alerts for 7 years (compliance requirement)
   - Archive resolved alerts after 1 year
   - Maintain audit trail for all investigations

## Database Schema

### fraud_alerts
```sql
CREATE TABLE fraud_alerts (
  id UUID PRIMARY KEY,
  transaction_id TEXT NOT NULL,
  alert_type TEXT NOT NULL,
  risk_score INTEGER NOT NULL,
  severity TEXT NOT NULL,
  description TEXT NOT NULL,
  evidence JSONB NOT NULL,
  recommended_action TEXT NOT NULL,
  status TEXT DEFAULT 'open',
  created_at TIMESTAMP DEFAULT NOW(),
  resolved_at TIMESTAMP,
  resolved_by UUID REFERENCES employees(id),
  resolution_notes TEXT
);
```

### employee_fraud_alerts
```sql
CREATE TABLE employee_fraud_alerts (
  id UUID PRIMARY KEY,
  employee_id UUID NOT NULL REFERENCES employees(id),
  employee_name TEXT NOT NULL,
  alert_type TEXT NOT NULL,
  severity TEXT NOT NULL,
  risk_score INTEGER NOT NULL,
  description TEXT NOT NULL,
  evidence JSONB NOT NULL,
  affected_transactions JSONB NOT NULL,
  detected_at TIMESTAMP NOT NULL,
  period_start TIMESTAMP NOT NULL,
  period_end TIMESTAMP NOT NULL,
  recommended_action TEXT NOT NULL,
  status TEXT DEFAULT 'open',
  resolved_at TIMESTAMP,
  resolved_by UUID REFERENCES employees(id),
  resolution_notes TEXT
);
```

### fake_gstins
```sql
CREATE TABLE fake_gstins (
  gstin TEXT PRIMARY KEY,
  reason TEXT NOT NULL,
  reported_at TIMESTAMP DEFAULT NOW(),
  reported_by UUID REFERENCES employees(id),
  verified BOOLEAN DEFAULT FALSE
);
```

## Performance Considerations

- Behavior profiles are cached for 24 hours
- Batch GSTIN validation for better performance
- Use indexes on transaction tables for faster queries
- Consider archiving old alerts to maintain performance

## Security

- All fraud alerts are logged with audit trail
- Access to fraud detection features requires special permissions
- Sensitive data (employee IDs, transaction details) is encrypted
- Alert notifications use secure channels

## Support

For issues or questions about the fraud detection system:
1. Check this documentation
2. Review the FRAUD_DETECTION_QUICK_START.md guide
3. Contact the development team
