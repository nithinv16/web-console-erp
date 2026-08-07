# Fraud Detection System - Quick Start Guide

## Overview

The AI-powered fraud detection system helps identify suspicious transactions, employee fraud, fake GSTINs, and inventory shrinkage in real-time. This guide will help you get started quickly.

## Installation

The fraud detection system is already integrated into the ERP. No additional installation required.

## Quick Setup

### 1. Enable Fraud Detection

```typescript
// In your application configuration
import { fraudDetection } from '@/lib/services/ai/fraud-detection';

// Fraud detection is enabled by default
// Configure alert thresholds if needed
```

### 2. Integrate with Transaction Flow

```typescript
// In your transaction creation handler
import { fraudDetection } from '@/lib/services/ai/fraud-detection';

async function createTransaction(transactionData) {
  // Create transaction
  const transaction = await saveTransaction(transactionData);
  
  // Check for fraud
  const alert = await fraudDetection.analyzeTransaction(transaction);
  
  if (alert) {
    // Handle fraud alert
    if (alert.severity === 'critical') {
      // Block transaction or require approval
      await notifyManagement(alert);
    } else {
      // Log for review
      await fraudDetection.saveFraudAlert(alert);
    }
  }
  
  return transaction;
}
```

## Common Use Cases

### 1. Real-Time Transaction Monitoring

Monitor all transactions as they occur:

```typescript
import { fraudDetection } from '@/lib/services/ai/fraud-detection';

// Analyze transaction
const alert = await fraudDetection.analyzeTransaction({
  id: 'txn_123',
  type: 'sale',
  amount: 50000,
  discount: 5000,
  invoiceNumber: 'INV-001',
  timestamp: new Date(),
  employeeId: 'emp_456'
});

if (alert) {
  console.log(`⚠️ Fraud Alert: ${alert.description}`);
  console.log(`Risk: ${alert.severity} (${alert.riskScore}/100)`);
}
```

### 2. Validate GSTIN

Validate customer/supplier GSTIN before creating transactions:

```typescript
import { validateGSTIN } from '@/lib/utils/gstin-validator';

const gstin = '27AAPFU0939F1ZV';
const validation = validateGSTIN(gstin);

if (!validation.valid) {
  console.error('Invalid GSTIN:', validation.errors);
  console.error('Risk Level:', validation.riskLevel);
  // Prevent transaction or flag for review
}
```

### 3. Monitor Employee Activity

Check employee activity for fraud indicators:

```typescript
import { employeeFraudMonitor } from '@/lib/services/ai/employee-fraud-monitor';

const startDate = new Date('2024-01-01');
const endDate = new Date('2024-01-31');

const summary = await employeeFraudMonitor.monitorEmployee(
  'emp_456',
  startDate,
  endDate
);

if (summary.riskScore > 70) {
  console.log(`🚨 High-risk employee detected!`);
  console.log(`Alerts: ${summary.alerts.length}`);
  // Trigger investigation
}
```

### 4. Detect Inventory Shrinkage

Analyze inventory shrinkage for a warehouse:

```typescript
import { inventoryShrinkageService } from '@/lib/services/ai/inventory-shrinkage';

const analysis = await inventoryShrinkageService.analyzeShrinkage(
  'warehouse_123',
  new Date('2024-01-01'),
  new Date('2024-01-31')
);

console.log(`Shrinkage: ${analysis.summary.shrinkagePercentage.toFixed(2)}%`);
console.log(`Value Lost: ₹${analysis.summary.shrinkageValue.toFixed(2)}`);

if (analysis.severity === 'high' || analysis.severity === 'critical') {
  console.log('⚠️ High shrinkage detected!');
  console.log('Recommendations:', analysis.recommendations);
}
```

## Dashboard Integration

### Display Fraud Alerts

```typescript
// Get open alerts
const alerts = await fraudDetection.getOpenAlerts(10);

// Display in dashboard
alerts.forEach(alert => {
  displayAlert({
    title: alert.alertType,
    message: alert.description,
    severity: alert.severity,
    riskScore: alert.riskScore,
    evidence: alert.evidence,
    action: alert.recommendedAction
  });
});
```

### Show Employee Risk Rankings

```typescript
import { employeeFraudMonitor } from '@/lib/services/ai/employee-fraud-monitor';

const comparisons = await employeeFraudMonitor.compareEmployees(
  'Sales Associate',
  'Sales'
);

// Display top 10 high-risk employees
const highRisk = comparisons.filter(c => c.riskScore > 50).slice(0, 10);

highRisk.forEach(emp => {
  console.log(`${emp.ranking}. ${emp.employeeName} - Risk: ${emp.riskScore}`);
});
```

## Automated Monitoring

### Daily Fraud Check

```typescript
// Run daily at midnight
async function dailyFraudCheck() {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(0, 0, 0, 0);
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  // Get all transactions from yesterday
  const transactions = await getTransactions(yesterday, today);
  
  // Analyze each transaction
  for (const transaction of transactions) {
    const alert = await fraudDetection.analyzeTransaction(transaction);
    if (alert && alert.severity !== 'low') {
      await fraudDetection.saveFraudAlert(alert);
      await notifyManagement(alert);
    }
  }
}
```

### Weekly Employee Monitoring

```typescript
// Run weekly on Monday
async function weeklyEmployeeCheck() {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 7);
  
  // Monitor all employees
  const summaries = await employeeFraudMonitor.monitorAllEmployees(
    startDate,
    endDate,
    50 // Minimum risk score
  );
  
  // Send report to management
  if (summaries.length > 0) {
    await sendEmployeeFraudReport(summaries);
  }
}
```

### Monthly Shrinkage Analysis

```typescript
// Run monthly on 1st
async function monthlyShrinkageCheck() {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setMonth(startDate.getMonth() - 1);
  
  // Get all warehouses
  const warehouses = await getWarehouses();
  
  // Analyze each warehouse
  for (const warehouse of warehouses) {
    const analysis = await inventoryShrinkageService.analyzeShrinkage(
      warehouse.id,
      startDate,
      endDate
    );
    
    if (analysis.severity === 'high' || analysis.severity === 'critical') {
      await sendShrinkageAlert(warehouse, analysis);
    }
  }
}
```

## Alert Notifications

### Email Notification

```typescript
async function sendFraudAlertEmail(alert: FraudAlert) {
  await sendEmail({
    to: 'management@company.com',
    subject: `Fraud Alert: ${alert.alertType} - ${alert.severity}`,
    body: `
      Fraud Alert Detected
      
      Type: ${alert.alertType}
      Severity: ${alert.severity}
      Risk Score: ${alert.riskScore}/100
      
      Description: ${alert.description}
      
      Evidence:
      ${alert.evidence.map(e => `- ${e}`).join('\n')}
      
      Recommended Action: ${alert.recommendedAction}
      
      Transaction ID: ${alert.transactionId}
      Detected At: ${alert.createdAt}
    `
  });
}
```

### WhatsApp Notification

```typescript
async function sendFraudAlertWhatsApp(alert: FraudAlert) {
  if (alert.severity === 'critical' || alert.severity === 'high') {
    await sendWhatsAppMessage({
      to: '+919876543210',
      message: `
🚨 Fraud Alert: ${alert.alertType}

Severity: ${alert.severity}
Risk: ${alert.riskScore}/100

${alert.description}

Action: ${alert.recommendedAction}
      `
    });
  }
}
```

## Configuration

### Adjust Alert Thresholds

```typescript
// In fraud-detection.ts
private alertThresholds = {
  low: 30,      // 0-30: Low risk
  medium: 50,   // 31-50: Medium risk
  high: 70,     // 51-70: High risk
  critical: 85  // 71-100: Critical risk
};
```

### Customize Anomaly Detection

```typescript
// In employee-fraud-monitor.ts
private createDefaultProfile(employee: any): EmployeeBehaviorProfile {
  return {
    // ... other fields
    anomalyThreshold: 65, // Adjust sensitivity (lower = more sensitive)
  };
}
```

## Troubleshooting

### Issue: Too Many False Positives

**Solution:** Increase anomaly thresholds or adjust alert criteria

```typescript
// Increase threshold for specific alert types
if (alert.alertType === 'rounded_amounts' && alert.riskScore < 60) {
  // Ignore low-risk rounded amount alerts
  return null;
}
```

### Issue: Missing Alerts

**Solution:** Decrease anomaly thresholds or check behavior profiles

```typescript
// Force profile refresh
const profile = await employeeFraudMonitor.getBehaviorProfile(employeeId);
console.log('Profile:', profile);
```

### Issue: Slow Performance

**Solution:** Implement caching and batch processing

```typescript
// Cache GSTIN validations
const gstinCache = new Map<string, GSTINValidationResult>();

function validateGSTINCached(gstin: string) {
  if (gstinCache.has(gstin)) {
    return gstinCache.get(gstin);
  }
  const result = validateGSTIN(gstin);
  gstinCache.set(gstin, result);
  return result;
}
```

## Best Practices

1. **Enable Real-Time Monitoring**
   - Integrate fraud checks into all transaction workflows
   - Block or flag critical alerts immediately

2. **Regular Reviews**
   - Review open alerts daily
   - Investigate high-severity alerts within 4 hours
   - Document all investigations

3. **Profile Maintenance**
   - Allow 30-90 days for accurate behavior profiles
   - Review and adjust thresholds quarterly
   - Update profiles after role changes

4. **Alert Management**
   - Mark false positives to improve accuracy
   - Track resolution times and outcomes
   - Generate monthly fraud reports

5. **Employee Training**
   - Train staff on fraud indicators
   - Educate on proper discount/refund procedures
   - Implement dual authorization for high-risk actions

## Next Steps

1. Review the detailed [FRAUD_DETECTION_README.md](lib/services/ai/FRAUD_DETECTION_README.md)
2. Set up automated monitoring schedules
3. Configure alert notifications
4. Train your team on fraud detection procedures
5. Establish investigation and resolution workflows

## Support

For technical support or questions:
- Check the detailed README documentation
- Review code examples in the service files
- Contact the development team

## Requirements Covered

✅ **12.1** - Real-time transaction analysis and pattern detection  
✅ **12.2** - Employee behavior monitoring and fraud detection  
✅ **12.3** - GSTIN validation and fake pattern detection  
✅ **12.4** - Inventory shrinkage monitoring and analysis  
✅ **12.5** - Employee fraud monitoring and alerting
